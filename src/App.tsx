/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import {
  MessageSquare,
  Users,
  PhoneCall,
  ShieldCheck,
  Phone,
  Video,
  Sparkles,
  Lock,
  Trash2,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { db, handleFirestoreError, OperationType } from './firebase/config';
import { Channel, CallType, CallSession, UserProfile, NotificationRecord } from './types';
import { webrtcService } from './services/webrtc';
import { soundSynthesizer } from './services/audio';
import { notificationService } from './services/notifications';
import {
  getDirectChannelId,
  openOrCreateDirectChannel,
  openOrCreatePersonalVaultChannel,
} from './services/directMessages';
import {
  encryptText,
  getChannelCandidatePassphrases,
  DEFAULT_MASTER_KEY,
  saveToKeyHistory,
  autoRecoverAllKeys,
} from './services/crypto';
import { sanitizeChannelId } from './utils/channelId';
import { authFetch, hasFirebaseSession } from './utils/authFetch';

import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/ChatArea';
import { CallModal } from './components/CallModal';
import { IncomingCallDialog } from './components/IncomingCallDialog';
import { NotificationSettingsModal } from './components/NotificationSettingsModal';
import { E2EESecurityModal } from './components/E2EESecurityModal';
import { AuthModal } from './components/AuthModal';
import { ToastContainer } from './components/ToastContainer';
import { CallLogsModal } from './components/CallLogsModal';
import { CallAnalyticsModal } from './components/CallAnalyticsModal';
import { UserProfileModal } from './components/UserProfileModal';
import { ThemePreviewDrawer } from './components/ThemePreviewDrawer';
import { NewPersonalMessageModal } from './components/NewPersonalMessageModal';
import { LanguageSettingsModal } from './components/LanguageSettingsModal';
import { createCallLog } from './services/callLogs';
import {
  WorkspaceQuickAction,
  WORKSPACE_YOU_PHOTO_URL,
  isRemovedWorkspaceMember,
  normalizeWorkspaceMemberProfile,
} from './utils/workspaceMember';

const DEFAULT_CHANNELS: Channel[] = [
  {
    id: 'family',
    name: 'family',
    description: 'Family private conversations, voice notes, photos & video calls',
    createdBy: 'system',
    createdAt: new Date(),
    isDirect: false,
  },
];

function MainApp() {
  const { currentUser, userProfile, teamMembers, removeProfilePhoto } = useAuth();

  // Channels & Active Conversation State
  const [channels, setChannels] = useState<Channel[]>(DEFAULT_CHANNELS);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('family');
  const [passphrase, setPassphrase] = useState<string>(() => {
    try {
      const stored = localStorage.getItem('teampulse_master_passphrase');
      if (!stored || stored === 'TeamPulse-Master-Key-2026') {
        localStorage.setItem('teampulse_master_passphrase', DEFAULT_MASTER_KEY);
        return DEFAULT_MASTER_KEY;
      }
      return stored;
    } catch {
      return DEFAULT_MASTER_KEY;
    }
  });
  const [selectedTeammate, setSelectedTeammate] = useState<UserProfile | null>(null);
  const [pendingChatAction, setPendingChatAction] = useState<{
    action: WorkspaceQuickAction;
    id: number;
  } | null>(null);

  // Mobile OS Navigation State ('list' = browsing chats/team/calls, 'chat' = active full-screen conversation)
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [mobileTab, setMobileTab] = useState<'chats' | 'team' | 'calls' | 'security'>('chats');

  // Modals state
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showCallLogs, setShowCallLogs] = useState(false);
  const [showCallAnalytics, setShowCallAnalytics] = useState(false);
  const [showThemePreview, setShowThemePreview] = useState(false);
  const [profileModalTarget, setProfileModalTarget] = useState<UserProfile | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showNewPersonalMessageModal, setShowNewPersonalMessageModal] = useState(false);
  const [showLanguageSettings, setShowLanguageSettings] = useState(false);

  // Active call state
  const [activeCall, setActiveCall] = useState<{
    isOpen: boolean;
    peerId: string;
    peerName: string;
    peerPhoto?: string;
    callType: CallType;
    isCaller: boolean;
  }>({
    isOpen: false,
    peerId: '',
    peerName: '',
    callType: 'video',
    isCaller: false,
  });

  // Incoming call state
  const [incomingCall, setIncomingCall] = useState<{
    callId: string;
    callerId?: string;
    callerName: string;
    callerPhoto?: string;
    callType: CallType;
    channelName?: string;
  } | null>(null);
  const activeIncomingCallIdRef = useRef<string | null>(null);

  // Recover locally persisted E2EE key history on boot (passphrases stay strictly on-device)
  useEffect(() => {
    autoRecoverAllKeys();
  }, []);

  // Sync channels from Firestore when signed in with Firebase Auth
  useEffect(() => {
    if (!currentUser || !hasFirebaseSession()) return;

    const channelsRef = collection(db, 'channels');
    const unsubscribe = onSnapshot(
      channelsRef,
      async (snapshot) => {
        let hasFamilyChannel = false;
        const list: Channel[] = [];

        for (const d of snapshot.docs) {
          const data = d.data() as Channel;

          // Remove any direct message channel belonging to "You", "You (Workspace Member)", or "Sarah Chen"
          if (data.isDirect && !d.id.startsWith('dm_vault_')) {
            const hasRemovedMemberId =
              Array.isArray(data.members) &&
              data.members.some((m) => isRemovedWorkspaceMember({ id: m }));
            if (
              hasRemovedMemberId ||
              isRemovedWorkspaceMember({
                id: data.dmPartnerId,
                displayName: data.dmPartnerName || data.name,
                name: data.name,
              })
            ) {
              deleteDoc(doc(db, 'channels', d.id)).catch(() => {});
              continue;
            }
          }

          if (d.id === 'family') {
            hasFamilyChannel = true;
          }
          list.push({ ...data, id: d.id });
        }

        // If family channel does not exist in Firestore yet, create it
        if (!hasFamilyChannel) {
          const familyChannel: Channel = {
            id: 'family',
            name: 'family',
            description: 'Family private conversations, voice notes, photos & video calls',
            createdBy: currentUser.uid,
            createdAt: serverTimestamp(),
            isDirect: false,
          };
          setDoc(doc(db, 'channels', 'family'), familyChannel).catch(() => {});
          list.unshift(familyChannel);
        }

        setChannels((prev) => {
          const map = new Map<string, Channel>();
          for (const ch of list) {
            map.set(ch.id, ch);
          }
          for (const localCh of prev) {
            if (
              localCh.isDirect &&
              !map.has(localCh.id) &&
              !isRemovedWorkspaceMember({
                id: localCh.dmPartnerId,
                displayName: localCh.dmPartnerName || localCh.name,
                name: localCh.name,
              })
            ) {
              map.set(localCh.id, localCh);
            }
          }
          return Array.from(map.values());
        });
      },
      () => {
        // Handled silently
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  // WebRTC Signaling: Listen for incoming calls via both Firestore and Server Active Call Discovery
  useEffect(() => {
    if (!currentUser || !hasFirebaseSession()) return;

    const myClientId = webrtcService.getClientId();
    let firestoreCalls: Array<any> = [];
    let serverCalls: Array<any> = [];
    let isJoiningGlare = false;

    const evaluateRingingCalls = () => {
      const mergedMap = new Map<string, any>();

      for (const sc of serverCalls) {
        if (sc && sc.callId && sc.status === 'ringing') {
          mergedMap.set(sc.callId, sc);
        }
      }
      for (const fc of firestoreCalls) {
        if (fc && fc.callId && fc.status === 'ringing') {
          mergedMap.set(fc.callId, { ...mergedMap.get(fc.callId), ...fc });
        }
      }

      let candidateCall: {
        callId: string;
        callerId?: string;
        callerClientId?: string;
        callerName: string;
        callerPhoto?: string;
        callType: CallType;
        channelName?: string;
      } | null = null;

      for (const item of mergedMap.values()) {
        const callId = item.callId || item.id;
        if (!callId) continue;

        // Never ring this specific browser tab/instance for its own outgoing call
        if (webrtcService.getCallId() === callId) continue;
        const itemClientId = item.callerClientId || item.offer?.clientId;
        if (itemClientId && itemClientId === myClientId) continue;
        if (!itemClientId && item.callerId === currentUser.uid) continue;

        let label = 'Direct Call';
        if (item.receiverId === 'team-room' || item.receiverId === 'all') {
          label = 'Team Room Huddle';
        } else if (item.receiverId === 'family' || item.channelId === 'family') {
          label = '#family';
        }

        candidateCall = {
          callId,
          callerId: item.callerId,
          callerClientId: itemClientId,
          callerName: item.callerName || 'Team Member',
          callerPhoto: item.callerPhoto,
          callType: item.type || 'video',
          channelName: label,
        };
        break;
      }

      // Automatic Glare Resolution: If both devices clicked "Call" simultaneously,
      // deterministically merge into a single call by having one side answer the other's call!
      const myCurrentCallId = webrtcService.getCallId();
      if (
        candidateCall &&
        activeCall.isOpen &&
        activeCall.isCaller &&
        myCurrentCallId &&
        myCurrentCallId !== candidateCall.callId &&
        !isJoiningGlare
      ) {
        if (myCurrentCallId < candidateCall.callId) {
          isJoiningGlare = true;
          const targetJoin = candidateCall;
          webrtcService
            .answerCall(targetJoin.callId, targetJoin.callType)
            .then(() => {
              setActiveCall((prev) => ({
                ...prev,
                isOpen: true,
                peerId: targetJoin.callerId || targetJoin.callId,
                peerName: targetJoin.callerName || prev.peerName,
                peerPhoto: targetJoin.callerPhoto || prev.peerPhoto,
                isCaller: false,
              }));
            })
            .catch(() => {})
            .finally(() => {
              isJoiningGlare = false;
            });
        }
        return;
      }

      if (activeCall.isOpen) {
        return;
      }

      if (candidateCall) {
        if (activeIncomingCallIdRef.current !== candidateCall.callId) {
          activeIncomingCallIdRef.current = candidateCall.callId;
          setIncomingCall(candidateCall);
          soundSynthesizer.startRingtone();
          notificationService.notifyCall(
            candidateCall.callerName,
            candidateCall.callType,
            candidateCall.callId,
            candidateCall.callerPhoto
          );
        }
      } else {
        if (activeIncomingCallIdRef.current) {
          const endedCallId = activeIncomingCallIdRef.current;
          activeIncomingCallIdRef.current = null;
          soundSynthesizer.stopRingtone();
          notificationService.dismissNotification(`call-${endedCallId}`);
          setIncomingCall(null);
        }
      }
    };

    const callsRef = collection(db, 'calls');
    const q = query(callsRef, where('status', '==', 'ringing'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const now = Date.now();
        const list: Array<any> = [];
        snapshot.docs.forEach((docSnap) => {
          const callData = docSnap.data() as CallSession;
          if (!callData) return;

          // Clock-skew tolerant freshness check (5 minutes window)
          const createdAtMillis = (callData.createdAt as any)?.toMillis
            ? (callData.createdAt as any).toMillis()
            : now;
          if (now - createdAtMillis > 300000) return;

          list.push({
            ...callData,
            id: docSnap.id,
            callId: docSnap.id,
          });
        });
        firestoreCalls = list;
        evaluateRingingCalls();
      },
      () => {}
    );

    const pollServerCalls = async () => {
      if (!hasFirebaseSession()) return;
      try {
        const res = await authFetch('/api/calls/active');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.calls)) {
          serverCalls = data.calls;
          evaluateRingingCalls();
        }
      } catch {}
    };

    pollServerCalls();
    const pollTimer = setInterval(pollServerCalls, 1200);

    return () => {
      unsubscribe();
      clearInterval(pollTimer);
      soundSynthesizer.stopRingtone();
    };
  }, [currentUser, channels, activeCall.isOpen, activeCall.isCaller]);

  // Real-time Cross-Device Message Notifications Listener
  useEffect(() => {
    if (!currentUser || !hasFirebaseSession()) return;

    const sessionMountTime = Date.now();
    const notifsRef = collection(db, 'notifications');
    const q = query(
      notifsRef,
      where('recipientId', 'in', [currentUser.uid, 'all'])
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const notif = change.doc.data() as NotificationRecord;

            // Never notify user on their own outgoing messages
            if (notif.senderId === currentUser.uid) return;

            // Only trigger for notifications created within the last 5 minutes
            const notifTime = notif.createdAt?.toMillis ? notif.createdAt.toMillis() : Date.now();
            if (notifTime < sessionMountTime - 300000) {
              return;
            }

            // Display in-app animated pop-up banner, play audio chime, and trigger desktop notification
            notificationService.notifyMessage(
              notif.senderName,
              notif.snippet,
              notif.senderPhoto,
              notif.channelId,
              notif.channelName,
              notif.isDirect
            );
          }
        });
      },
      () => {
        // Handled silently
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  // Current active channel
  const currentChannel = useMemo(() => {
    const found = channels.find((c) => c.id === selectedChannelId);
    if (found) return found;
    if (selectedChannelId.startsWith('dm_') && selectedTeammate) {
      return {
        id: selectedChannelId,
        name: selectedTeammate.displayName,
        description: `Private 1-on-1 direct chat, voice messages & file sharing with ${selectedTeammate.displayName}`,
        createdBy: currentUser?.uid || 'ws_employee_primary',
        createdAt: new Date(),
        isDirect: true,
        members: [currentUser?.uid || 'ws_employee_primary', selectedTeammate.id],
        dmPartnerId: selectedTeammate.id,
        dmPartnerName: selectedTeammate.displayName,
        dmPartnerPhoto: selectedTeammate.photoURL || '',
      };
    }
    return channels[0] || DEFAULT_CHANNELS[0];
  }, [channels, selectedChannelId, selectedTeammate, currentUser?.uid]);

  // Calculate isolated E2EE passphrase and full fallback candidates
  const { primary: activePassphrase, fallbacks: channelFallbacks } = useMemo(() => {
    return getChannelCandidatePassphrases(currentChannel, currentUser?.uid, passphrase);
  }, [currentChannel, currentUser?.uid, passphrase]);

  // Open User Profile Modal (for self or team member)
  const handleOpenProfile = (
    member?: UserProfile | { id: string; displayName: string; photoURL?: string; email?: string; bio?: string } | null
  ) => {
    if (member) {
      const full = teamMembers.find((m) => m.id === member.id) || (member as UserProfile);
      setProfileModalTarget(full);
    } else if (currentUser) {
      setProfileModalTarget(
        userProfile || {
          id: currentUser.uid,
          email: currentUser.email || '',
          displayName: currentUser.displayName || 'You',
          photoURL: currentUser.photoURL || '',
          status: 'available',
          lastSeen: new Date(),
        }
      );
    }
    setShowProfileModal(true);
  };

  // Start outgoing call (or automatically join/answer if another device is already ringing!)
  const handleStartCall = async (
    receiverId: string,
    peerName: string,
    type: CallType,
    peerPhoto?: string
  ) => {
    if (!currentUser) {
      setShowAuthModal(true);
      return;
    }

    // 1. If there is already an incoming ringing call on screen, answer it directly!
    if (incomingCall) {
      await handleAcceptCall();
      return;
    }

    // 2. Check if another device just started a ringing call in the last 90s; if so, auto-join it!
    try {
      const activeRes = await authFetch('/api/calls/active');
      if (activeRes.ok) {
        const activeJson = await activeRes.json();
        const myClientId = webrtcService.getClientId();
        const existingRinging = (activeJson?.calls || []).find(
          (c: any) =>
            c.status === 'ringing' &&
            c.callId &&
            c.callerClientId !== myClientId &&
            (c.callerClientId ? true : c.callerId !== currentUser.uid)
        );
        if (existingRinging) {
          soundSynthesizer.stopRingtone();
          activeIncomingCallIdRef.current = null;
          setIncomingCall(null);
          setActiveCall({
            isOpen: true,
            peerId: existingRinging.callerId || existingRinging.callId,
            peerName: existingRinging.callerName || peerName,
            peerPhoto: existingRinging.callerPhoto || peerPhoto,
            callType: existingRinging.type || type,
            isCaller: false,
          });
          await webrtcService.answerCall(
            existingRinging.callId,
            existingRinging.type || type
          );
          return;
        }
      }
    } catch {}

    try {
      setActiveCall({
        isOpen: true,
        peerId: receiverId,
        peerName,
        peerPhoto,
        callType: type,
        isCaller: true,
      });

      const myName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Team Member';
      const myPhoto = currentUser.photoURL || '';

      await webrtcService.startCall(
        currentUser.uid,
        myName,
        receiverId,
        type,
        selectedChannelId,
        myPhoto
      );
    } catch {
      setActiveCall((prev) => ({ ...prev, isOpen: false }));
      notificationService.notifyPresence(
        'Call Alert',
        'Could not start call. Please verify your camera & microphone access.'
      );
    }
  };

  // Answer Incoming Call
  const handleAcceptCall = async () => {
    if (!incomingCall) return;
    soundSynthesizer.stopRingtone();

    const { callId, callerId, callerName, callerPhoto, callType } = incomingCall;
    activeIncomingCallIdRef.current = null;
    notificationService.dismissNotification(`call-${callId}`);
    setIncomingCall(null);

    try {
      setActiveCall({
        isOpen: true,
        peerId: callerId || callId,
        peerName: callerName,
        peerPhoto: callerPhoto,
        callType,
        isCaller: false,
      });

      await webrtcService.answerCall(callId, callType);
    } catch {
      setActiveCall((prev) => ({ ...prev, isOpen: false }));
      notificationService.notifyPresence(
        'Call Alert',
        'Could not connect to incoming call. Please try calling back.'
      );
    }
  };

  // Decline Incoming Call
  const handleDeclineCall = async () => {
    if (!incomingCall) return;
    soundSynthesizer.stopRingtone();
    const { callId, callerName, callerPhoto, callType } = incomingCall;
    activeIncomingCallIdRef.current = null;
    notificationService.dismissNotification(`call-${callId}`);
    setIncomingCall(null);

    if (currentUser) {
      try {
        await createCallLog({
          callerId: 'peer',
          callerName,
          callerPhoto,
          receiverId: currentUser.uid,
          receiverName: currentUser.displayName || currentUser.email?.split('@')[0] || 'You',
          receiverPhoto: currentUser.photoURL || '',
          type: callType,
          status: 'rejected',
          duration: 0,
        });
      } catch {
        // Handled silently
      }
    }

    await webrtcService.rejectCall(callId);
  };

  const handleCloseCall = useCallback(() => {
    setActiveCall((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Record call completed log
  const handleCallEnded = useCallback(async (duration: number) => {
    if (currentUser && activeCall.peerName) {
      try {
        const myName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Team Member';
        const myPhoto = currentUser.photoURL || '';

        await createCallLog({
          callerId: activeCall.isCaller ? currentUser.uid : activeCall.peerId,
          callerName: activeCall.isCaller ? myName : activeCall.peerName,
          callerPhoto: activeCall.isCaller ? myPhoto : (activeCall.peerPhoto || ''),
          receiverId: activeCall.isCaller ? activeCall.peerId : currentUser.uid,
          receiverName: activeCall.isCaller ? activeCall.peerName : myName,
          receiverPhoto: activeCall.isCaller ? (activeCall.peerPhoto || '') : myPhoto,
          type: activeCall.callType,
          status: duration > 0 ? 'completed' : 'missed',
          duration,
        });
      } catch {
        // Handled silently
      }
    }
  }, [currentUser, activeCall]);

  // Post AI-generated post-call summary directly into the active encrypted chat channel for quick reference
  const handleShareCallSummaryToChat = useCallback(
    async (summaryText: string) => {
      if (!currentUser || !currentChannel?.id) return;
      const { primary } = getChannelCandidatePassphrases(
        currentChannel,
        currentUser.uid,
        passphrase
      );
      const { encryptedText, iv } = await encryptText(summaryText, primary);
      const messagesRef = collection(db, 'channels', currentChannel.id, 'messages');
      const newMsgDoc = doc(messagesRef);
      const myName =
        currentUser.displayName || currentUser.email?.split('@')[0] || 'Team Member';

      await setDoc(newMsgDoc, {
        id: newMsgDoc.id,
        channelId: currentChannel.id,
        senderId: currentUser.uid,
        senderName: myName,
        senderPhoto: currentUser.photoURL || '',
        encryptedText,
        iv,
        hasFile: false,
        type: 'text',
        createdAt: serverTimestamp(),
      });

      try {
        const channelDocRef = doc(db, 'channels', currentChannel.id);
        await updateDoc(channelDocRef, {
          lastMessageSnippet: summaryText.split('\n')[0].slice(0, 100),
          lastMessageTime: serverTimestamp(),
        });
      } catch {
        // Optional channel metadata update
      }
    },
    [currentUser, currentChannel, passphrase]
  );

  // Handle selecting or creating a Personal 1-on-1 Direct Message with a teammate (Synchronous 0ms UI transition)
  const handleSelectTeammate = async (
    rawMember: UserProfile,
    initialAction?: WorkspaceQuickAction
  ) => {
    const member = normalizeWorkspaceMemberProfile(rawMember);
    const myUid = currentUser?.uid || 'ws_employee_primary';
    const myName =
      currentUser?.displayName || currentUser?.email?.split('@')[0] || 'You';
    const dmId = getDirectChannelId(myUid, member.id);

    const immediateChannel: Channel = {
      id: dmId,
      name: member.displayName,
      description: `Private 1-on-1 direct chat, voice messages & file sharing with ${member.displayName}`,
      createdBy: myUid,
      createdAt: new Date(),
      isDirect: true,
      members: [myUid, member.id],
      dmPartnerId: member.id,
      dmPartnerName: member.displayName,
      dmPartnerPhoto: member.photoURL || '',
    };

    // Immediately update UI state without waiting for Firestore round-trip
    setChannels((prev) => {
      const idx = prev.findIndex((c) => c.id === dmId);
      if (idx === -1) {
        return [immediateChannel, ...prev];
      }
      const next = [...prev];
      next[idx] = { ...next[idx], ...immediateChannel };
      return next;
    });

    setSelectedChannelId(dmId);
    setSelectedTeammate(member);
    if (initialAction) {
      setPendingChatAction({ action: initialAction, id: Date.now() });
    }
    setMobileView('chat'); // Immediately switch to mobile chat view on phones

    // Sync channel document with Firestore in background
    openOrCreateDirectChannel(myUid, myName, member)
      .then((syncedChannel) => {
        setChannels((prev) => {
          const idx = prev.findIndex((c) => c.id === syncedChannel.id);
          if (idx === -1) return [syncedChannel, ...prev];
          const next = [...prev];
          next[idx] = { ...next[idx], ...syncedChannel };
          return next;
        });
      })
      .catch(() => {});
  };

  // Open or create Personal Vault & Saved Files channel
  const handleOpenPersonalVault = async () => {
    const myUid = currentUser?.uid || 'ws_employee_primary';
    const myName =
      currentUser?.displayName || currentUser?.email?.split('@')[0] || 'You';
    const cleanId = myUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const vaultId = `dm_vault_${cleanId}`;

    const immediateVault: Channel = {
      id: vaultId,
      name: 'Personal Vault & Files',
      description: `Encrypted personal file vault & important notes for ${myName}`,
      createdBy: myUid,
      createdAt: new Date(),
      isDirect: true,
      members: [myUid],
      dmPartnerId: myUid,
      dmPartnerName: 'Personal Vault & Files',
      dmPartnerPhoto: currentUser?.photoURL || WORKSPACE_YOU_PHOTO_URL,
    };

    setChannels((prev) => {
      if (!prev.some((c) => c.id === immediateVault.id)) {
        return [immediateVault, ...prev];
      }
      return prev;
    });

    setSelectedChannelId(immediateVault.id);
    setSelectedTeammate(
      userProfile || {
        id: myUid,
        email: currentUser?.email || 'employee@teampulse.workspace',
        displayName: 'You',
        photoURL: WORKSPACE_YOU_PHOTO_URL,
        status: 'available',
        lastSeen: new Date(),
      }
    );
    setMobileView('chat');

    openOrCreatePersonalVaultChannel(
      myUid,
      myName,
      currentUser?.photoURL || WORKSPACE_YOU_PHOTO_URL
    ).catch(() => {});
  };

  // Select channel from list or from incoming notification pop-up
  const handleSelectChannel = (channelId: string) => {
    setSelectedChannelId(channelId);
    const targetChannel = channels.find((c) => c.id === channelId);
    if (targetChannel?.isDirect) {
      const partnerId =
        targetChannel.members?.find((m) => m !== currentUser?.uid) ||
        (targetChannel.dmPartnerId !== currentUser?.uid ? targetChannel.dmPartnerId : null) ||
        (targetChannel.createdBy !== currentUser?.uid ? targetChannel.createdBy : null) ||
        targetChannel.dmPartnerId;
      const partner = teamMembers.find((m) => m.id === partnerId);
      if (partner) {
        setSelectedTeammate(normalizeWorkspaceMemberProfile(partner));
      } else if (partnerId) {
        setSelectedTeammate(
          normalizeWorkspaceMemberProfile({
            id: partnerId,
            email: '',
            displayName: targetChannel.dmPartnerName || targetChannel.name,
            photoURL: targetChannel.dmPartnerPhoto || '',
            status: 'available',
            lastSeen: new Date(),
          })
        );
      } else {
        setSelectedTeammate(null);
      }
    } else {
      setSelectedTeammate(null);
    }
    setMobileView('chat'); // Open conversation on mobile
  };

  // Create Channel handler
  const handleCreateChannel = async (name: string, description: string) => {
    if (!currentUser || !hasFirebaseSession()) {
      setShowAuthModal(true);
      return;
    }

    const cleanName = name.trim().slice(0, 100);
    if (!cleanName) return;

    const channelId = sanitizeChannelId(cleanName);
    const channelRef = doc(db, 'channels', channelId);

    try {
      await setDoc(channelRef, {
        id: channelId,
        name: cleanName,
        description: (description || '').trim().slice(0, 300),
        createdBy: currentUser.uid,
        createdAt: serverTimestamp(),
        isDirect: false,
      });
      setSelectedChannelId(channelId);
      setMobileView('chat');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, channelRef.path);
    }
  };

  return (
    <div className="h-screen h-[100dvh] max-h-[100dvh] bg-slate-50 text-slate-900 flex flex-col font-sans select-none overflow-hidden">
      {/* Toast Notification Container with Click-to-Open conversation */}
      <ToastContainer onOpenChannel={handleSelectChannel} />

      {/* Main Top Navigation Header (Desktop / Tablet view, or Mobile Hub view) */}
      <div className={`shrink-0 ${mobileView === 'chat' ? 'hidden md:block' : 'block'}`}>
        <Navbar
          onOpenNotifications={() => setShowNotifications(true)}
          onOpenSecurity={() => setShowSecurity(true)}
          onOpenAuthModal={() => setShowAuthModal(true)}
          onOpenCallLogs={() => setShowCallLogs(true)}
          onOpenCallAnalytics={() => setShowCallAnalytics(true)}
          onStartRoomCall={(type) => handleStartCall('team-room', 'Team Room', type)}
          onOpenProfile={() => handleOpenProfile()}
          onOpenThemePreview={() => setShowThemePreview(true)}
          onOpenLanguageSettings={() => setShowLanguageSettings(true)}
        />
      </div>

      {/* MAIN BODY: Responsive Split for Big Screen vs Mobile OS */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* DESKTOP & TABLET: Left Sidebar (Persistent multi-column layout) */}
        <div className="hidden md:flex shrink-0 h-full">
          <Sidebar
            channels={channels}
            selectedChannelId={selectedChannelId}
            onSelectChannel={handleSelectChannel}
            onSelectTeammate={handleSelectTeammate}
            onCreateChannel={handleCreateChannel}
            onStartCall={(receiverId, peerName, type, photo) =>
              handleStartCall(receiverId, peerName, type, photo)
            }
            onOpenCallLogs={() => setShowCallLogs(true)}
            onOpenCallAnalytics={() => setShowCallAnalytics(true)}
            onOpenSecurity={() => setShowSecurity(true)}
            onOpenAuthModal={() => setShowAuthModal(true)}
            onOpenThemePreview={() => setShowThemePreview(true)}
            onViewProfile={handleOpenProfile}
            onOpenNewPersonalMessage={() => setShowNewPersonalMessageModal(true)}
            onOpenPersonalVault={handleOpenPersonalVault}
            passphrase={passphrase}
          />
        </div>

        {/* DESKTOP & TABLET: Right Chat Area (Always visible on big screens) */}
        <div className="hidden md:flex flex-1 overflow-hidden">
          <ChatArea
            channel={currentChannel}
            allChannels={channels}
            passphrase={activePassphrase}
            fallbackPassphrases={channelFallbacks}
            partnerProfile={selectedTeammate}
            pendingAction={pendingChatAction}
            onClearPendingAction={() => setPendingChatAction(null)}
            onOpenSecurity={() => setShowSecurity(true)}
            onViewProfile={handleOpenProfile}
            onSelectChannel={handleSelectChannel}
            onOpenNewPersonalMessage={() => setShowNewPersonalMessageModal(true)}
            onOpenLanguageSettings={() => setShowLanguageSettings(true)}
            onStartCall={(receiverId, peerName, type, photo) =>
              handleStartCall(receiverId, peerName, type, photo)
            }
          />
        </div>

        {/* MOBILE PHONE OS: Dynamic Single-Screen Viewport (< md screens) */}
        <div className="flex md:hidden flex-1 flex-col overflow-hidden w-full h-full">
          {mobileView === 'list' ? (
            /* Mobile OS Hub: Tabs for Chats, Team, Calls, Security */
            <div className="flex-1 flex flex-col overflow-hidden w-full">
              <div className="flex-1 overflow-hidden">
                <Sidebar
                  channels={channels}
                  selectedChannelId={selectedChannelId}
                  onSelectChannel={handleSelectChannel}
                  onSelectTeammate={handleSelectTeammate}
                  onCreateChannel={handleCreateChannel}
                  onStartCall={(receiverId, peerName, type, photo) =>
                    handleStartCall(receiverId, peerName, type, photo)
                  }
                  onOpenCallLogs={() => setShowCallLogs(true)}
                  onOpenCallAnalytics={() => setShowCallAnalytics(true)}
                  onOpenSecurity={() => setShowSecurity(true)}
                  onOpenAuthModal={() => setShowAuthModal(true)}
                  onOpenThemePreview={() => setShowThemePreview(true)}
                  onViewProfile={handleOpenProfile}
                  onOpenNewPersonalMessage={() => setShowNewPersonalMessageModal(true)}
                  onOpenPersonalVault={handleOpenPersonalVault}
                  activeMobileTab={mobileTab}
                  onSelectMobileTab={setMobileTab}
                  isMobileDrawer={true}
                  passphrase={passphrase}
                />
              </div>

              {/* Native-feel Mobile Bottom Navigation Bar */}
              <nav
                aria-label="Mobile Primary Navigation"
                className="pb-safe bg-white border-t border-slate-200 shrink-0 z-20"
              >
                <div className="h-[54px] grid grid-cols-4 items-center px-1">
                  <button
                    type="button"
                    onClick={() => setMobileTab('chats')}
                    className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer ${
                      mobileTab === 'chats'
                        ? 'text-indigo-600 font-bold'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="w-5 h-5 shrink-0" />
                    <span className="text-[10px] leading-tight mt-0.5 whitespace-nowrap">Chats</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('team')}
                    className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer ${
                      mobileTab === 'team'
                        ? 'text-indigo-600 font-bold'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-5 h-5 shrink-0" />
                    <span className="text-[10px] leading-tight mt-0.5 whitespace-nowrap">Team</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('calls')}
                    className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer ${
                      mobileTab === 'calls'
                        ? 'text-indigo-600 font-bold'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <PhoneCall className="w-5 h-5 shrink-0" />
                    <span className="text-[10px] leading-tight mt-0.5 whitespace-nowrap">Calls</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('security')}
                    className={`min-h-[44px] flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer ${
                      mobileTab === 'security'
                        ? 'text-indigo-600 font-bold'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span className="text-[10px] leading-tight mt-0.5 whitespace-nowrap">Security</span>
                  </button>
                </div>
              </nav>
            </div>
          ) : (
            /* Mobile OS Full-Screen Chat View with Back Arrow */
            <div className="flex-1 flex flex-col overflow-hidden w-full h-full">
              <ChatArea
                channel={currentChannel}
                allChannels={channels}
                passphrase={activePassphrase}
                fallbackPassphrases={channelFallbacks}
                partnerProfile={selectedTeammate}
                pendingAction={pendingChatAction}
                onClearPendingAction={() => setPendingChatAction(null)}
                onBack={() => setMobileView('list')}
                onOpenSecurity={() => setShowSecurity(true)}
                onViewProfile={handleOpenProfile}
                onSelectChannel={handleSelectChannel}
                onOpenNewPersonalMessage={() => setShowNewPersonalMessageModal(true)}
                onOpenLanguageSettings={() => setShowLanguageSettings(true)}
                onStartCall={(receiverId, peerName, type, photo) =>
                  handleStartCall(receiverId, peerName, type, photo)
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Active Call Modal (Optimized for both Desktop & Mobile PIP) */}
      <CallModal
        isOpen={activeCall.isOpen}
        onClose={handleCloseCall}
        peerName={activeCall.peerName}
        peerPhoto={activeCall.peerPhoto}
        callType={activeCall.callType}
        isCaller={activeCall.isCaller}
        callerName={
          currentUser?.displayName || currentUser?.email?.split('@')[0] || 'You'
        }
        channelName={currentChannel?.name}
        onCallEnded={handleCallEnded}
        onShareSummaryToChat={handleShareCallSummaryToChat}
      />

      {/* Incoming Call Ringing Dialog */}
      <IncomingCallDialog
        isOpen={Boolean(incomingCall)}
        callerName={incomingCall?.callerName || 'Unknown Peer'}
        callerPhoto={incomingCall?.callerPhoto}
        callType={incomingCall?.callType || 'video'}
        channelName={incomingCall?.channelName}
        onAccept={handleAcceptCall}
        onDecline={handleDeclineCall}
      />

      {/* Notification Preferences Modal */}
      <NotificationSettingsModal
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
      />

      {/* Call History & Logs Modal */}
      <CallLogsModal
        isOpen={showCallLogs}
        onClose={() => setShowCallLogs(false)}
        onOpenAnalytics={() => {
          setShowCallLogs(false);
          setShowCallAnalytics(true);
        }}
        onStartCall={(receiverId, peerName, type, photo) => {
          setShowCallLogs(false);
          handleStartCall(receiverId, peerName, type, photo);
        }}
      />

      {/* Team Call Analytics & Activity Dashboard (Recharts & Cloud SQL) */}
      <CallAnalyticsModal
        isOpen={showCallAnalytics}
        onClose={() => setShowCallAnalytics(false)}
        onOpenLogs={() => {
          setShowCallAnalytics(false);
          setShowCallLogs(true);
        }}
      />

      {/* E2EE Cryptographic Safety Numbers & Security Modal */}
      <E2EESecurityModal
        isOpen={showSecurity}
        onClose={() => setShowSecurity(false)}
        channelId={currentChannel.id}
        channelName={
          currentChannel.isDirect
            ? currentChannel.name
            : `#${currentChannel.name}`
        }
        currentPassphrase={passphrase}
        onUpdatePassphrase={async (newKey) => {
          const cleanKey = newKey.trim();
          if (!cleanKey) return;
          setPassphrase(cleanKey);
          try {
            localStorage.setItem('teampulse_master_passphrase', cleanKey);
            saveToKeyHistory(cleanKey);
          } catch {}
        }}
      />

      {/* Google Authentication & Multi-Device Sync Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />

      {/* User Profile & Avatar Settings Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        targetUser={profileModalTarget}
        onStartCall={(receiverId, peerName, type, photo) => {
          setShowProfileModal(false);
          handleStartCall(receiverId, peerName, type, photo);
        }}
        onStartDirectMessage={(partner) => {
          setShowProfileModal(false);
          handleSelectTeammate(partner);
        }}
      />

      {/* Interactive Theme Preview Studio Drawer */}
      <ThemePreviewDrawer
        isOpen={showThemePreview}
        onClose={() => setShowThemePreview(false)}
      />

      {/* Personal Messaging & Employee Directory Modal */}
      <NewPersonalMessageModal
        isOpen={showNewPersonalMessageModal}
        onClose={() => setShowNewPersonalMessageModal(false)}
        onSelectEmployee={handleSelectTeammate}
        onOpenPersonalVault={handleOpenPersonalVault}
      />

      {/* Language & Real-Time Translation Settings Modal */}
      <LanguageSettingsModal
        isOpen={showLanguageSettings}
        onClose={() => setShowLanguageSettings(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <MainApp />
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
