import React, { useState, useEffect, useRef } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Send,
  Reply,
  Paperclip,
  FileText,
  FileArchive,
  FileCode,
  Download,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Video,
  Phone,
  X,
  File,
  Smile,
  SmilePlus,
  Eye,
  ArrowLeft,
  User,
  Sparkles,
  Trash2,
  Mic,
  MicOff,
  BarChart2,
  Bookmark,
  Star,
  Share2,
  FolderOpen,
  MessageSquare,
  MessageSquarePlus,
  AlertCircle,
  Languages,
  Globe,
  Volume2,
  Check,
  Copy,
  Loader2,
} from 'lucide-react';
import { openOrCreateDirectChannel, openOrCreatePersonalVaultChannel } from '../services/directMessages';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { Channel, ChatMessage, FileAttachment, UserProfile, TypingUser, ReplyToPayload, PollPayload } from '../types';
import {
  SUPPORTED_LANGUAGES,
  getPreferredLanguage,
  isAutoTranslateEnabled,
  translateTextMessage,
  speakTranslatedText,
  getLanguageCode,
  getLanguageName,
  getLanguageObj,
  LanguageOption,
} from '../services/translation';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  encryptText,
  decryptText,
  getChannelCandidatePassphrases,
  isBase64Ciphertext,
  saveToKeyHistory,
  unlockWithKey,
  autoRecoverAllKeys,
  DEFAULT_MASTER_KEY,
} from '../services/crypto';
import { formatMessageTime, formatFileSize, formatLastSeen } from '../utils/formatTime';
import { notificationService } from '../services/notifications';
import { PresenceBadge } from './PresenceBadge';
import { recordMessageInSearchCache } from '../services/globalSearch';
import { FilePreviewModal } from './FilePreviewModal';
import { voiceRecorderService } from '../services/voiceRecorder';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { typingService } from '../services/typing';
import { CreatePollModal } from './CreatePollModal';
import { PollCard } from './PollCard';
import { ResponsiveImage } from './ResponsiveImage';
import { compressImageForMobileAndSrcSet } from '../utils/imageOptimizer';
import {
  WorkspaceQuickAction,
  WORKSPACE_YOU_PHOTO_URL,
  isWorkspaceYouMember,
  normalizeWorkspaceMemberProfile,
} from '../utils/workspaceMember';

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '😂', '🎉', '🚀', '👀', '👏', '🙏', '💯', '😮', '😢'];

function getLocalChannelMessages(channelId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(`teampulse_local_msgs_${channelId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalChannelMessage(channelId: string, msg: ChatMessage): void {
  try {
    const existing = getLocalChannelMessages(channelId);
    const filtered = existing.filter((m) => m.id !== msg.id);
    const updated = [...filtered, msg].slice(-60);
    localStorage.setItem(`teampulse_local_msgs_${channelId}`, JSON.stringify(updated));
  } catch {
    // Ignore storage quota warnings
  }
}

function removeLocalChannelMessage(channelId: string, msgId: string): void {
  try {
    const existing = getLocalChannelMessages(channelId);
    const filtered = existing.filter((m) => m.id !== msgId);
    localStorage.setItem(`teampulse_local_msgs_${channelId}`, JSON.stringify(filtered));
  } catch {}
}

function getDocumentThumbnailSnippet(file: FileAttachment): string | null {
  if (
    file.type.startsWith('text/') ||
    file.type.includes('json') ||
    file.type.includes('javascript') ||
    file.type.includes('typescript') ||
    file.name.endsWith('.md') ||
    file.name.endsWith('.txt') ||
    file.name.endsWith('.ts') ||
    file.name.endsWith('.tsx') ||
    file.name.endsWith('.js') ||
    file.name.endsWith('.jsx') ||
    file.name.endsWith('.html') ||
    file.name.endsWith('.css') ||
    file.name.endsWith('.csv')
  ) {
    try {
      if (file.dataUrl.includes('base64,')) {
        const base64Data = file.dataUrl.split('base64,')[1];
        const decoded = atob(base64Data);
        return decoded.slice(0, 220);
      }
      return file.dataUrl.slice(0, 220);
    } catch {
      return null;
    }
  }
  return null;
}

interface ChatAreaProps {
  channel: Channel;
  allChannels?: Channel[];
  passphrase: string;
  fallbackPassphrases?: string[];
  onOpenSecurity: () => void;
  onStartCall: (receiverId: string, peerName: string, type: 'video' | 'voice', peerPhoto?: string) => void;
  onBack?: () => void;
  partnerProfile?: UserProfile | null;
  pendingAction?: { action: WorkspaceQuickAction; id: number } | null;
  onClearPendingAction?: () => void;
  onViewProfile?: (member: UserProfile | { id: string; displayName: string; photoURL?: string; email?: string; bio?: string }) => void;
  onSelectChannel?: (channelId: string) => void;
  onOpenNewPersonalMessage?: () => void;
  onOpenLanguageSettings?: () => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  channel,
  allChannels = [],
  passphrase,
  fallbackPassphrases,
  onOpenSecurity,
  onStartCall,
  onBack,
  partnerProfile,
  pendingAction,
  onClearPendingAction,
  onViewProfile,
  onSelectChannel,
  onOpenNewPersonalMessage,
  onOpenLanguageSettings,
}) => {
  const { currentUser, userProfile, teamMembers, addEmployeeContact } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState<FileAttachment | null>(null);
  const [showFileShareTray, setShowFileShareTray] = useState(false);
  const [isImportantDraft, setIsImportantDraft] = useState(false);
  const [importantLabelDraft, setImportantLabelDraft] = useState<string>('Important File & Chat');
  const [showImportantDrawer, setShowImportantDrawer] = useState(false);
  const [importantDrawerTab, setImportantDrawerTab] = useState<'all' | 'files' | 'chats'>('all');
  const [forwardModalMessage, setForwardModalMessage] = useState<ChatMessage | null>(null);
  const [quickForwardName, setQuickForwardName] = useState('');
  const [quickForwardEmail, setQuickForwardEmail] = useState('');
  const [isForwarding, setIsForwarding] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    file: FileAttachment;
    senderName?: string;
    messageId?: string;
    isMe?: boolean;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isCreatePollOpen, setIsCreatePollOpen] = useState(false);

  // Global Translation Context
  const {
    currentLanguage,
    currentLanguageObj,
    autoTranslate: globalAutoTranslate,
    t,
  } = useLanguage();

  // Translation State
  const [preferredLang, setPreferredLang] = useState<string>(() => currentLanguage || getPreferredLanguage());
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState<boolean>(() => globalAutoTranslate);
  const [messageTranslations, setMessageTranslations] = useState<
    Record<
      string,
      {
        translatedText: string;
        targetLang: string;
        detectedSourceLanguage?: string;
        showingOriginal: boolean;
      }
    >
  >({});
  const [translatingMessageIds, setTranslatingMessageIds] = useState<Set<string>>(new Set());
  const [copiedTranslationId, setCopiedTranslationId] = useState<string | null>(null);
  const [showComposerTranslateTray, setShowComposerTranslateTray] = useState(false);
  const [composerTargetLang, setComposerTargetLang] = useState<string>(() => currentLanguage || getPreferredLanguage());
  const [isTranslatingComposer, setIsTranslatingComposer] = useState(false);

  // Sync with global language context
  useEffect(() => {
    if (currentLanguage) {
      setPreferredLang(currentLanguage);
      setComposerTargetLang(currentLanguage);
    }
  }, [currentLanguage]);

  useEffect(() => {
    setAutoTranslateEnabled(globalAutoTranslate);
  }, [globalAutoTranslate]);

  // End-to-End Encrypted Voice Message Recording State
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingVolume, setRecordingVolume] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Key Unlock Modal for previous session messages
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockKeyInput, setUnlockKeyInput] = useState('');
  const [unlockStatus, setUnlockStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [decryptRefreshTrigger, setDecryptRefreshTrigger] = useState(0);

  // Emoji Reactions State & Touch Long-Press tracker
  const [activeReactionMenuMessageId, setActiveReactionMenuMessageId] = useState<string | null>(null);
  const touchTimerRef = useRef<{ timer: any; startX: number; startY: number } | null>(null);

  // Touch Swipe-to-Reply & Replying state for mobile messaging
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [activeSwipe, setActiveSwipe] = useState<{
    messageId: string;
    offset: number;
    thresholdReached: boolean;
  } | null>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const swipeGestureRef = useRef<{
    message: ChatMessage;
    startX: number;
    startY: number;
    isSwiping: boolean;
    isLockedVertical: boolean;
    offset: number;
    thresholdReached: boolean;
    hasTriggeredHaptic: boolean;
  } | null>(null);

  // Real-time typing indicators state
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const lastTypingBroadcastRef = useRef<number>(0);

  // Subscribe to real-time typing indicators in the current channel
  useEffect(() => {
    if (!channel?.id || !currentUser) {
      setTypingUsers([]);
      return;
    }

    const unsubscribe = typingService.subscribeToChannelTyping(
      channel.id,
      currentUser.uid,
      (activeUsers) => {
        setTypingUsers(activeUsers);
      }
    );

    return () => {
      unsubscribe();
      if (currentUser) {
        typingService.clearTyping(channel.id, currentUser.uid);
      }
    };
  }, [channel?.id, currentUser?.uid]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputText(val);

    if (!currentUser || !channel?.id) return;

    if (val.trim()) {
      const now = Date.now();
      if (now - lastTypingBroadcastRef.current > 2000) {
        lastTypingBroadcastRef.current = now;
        typingService.notifyTyping(channel.id, {
          uid: currentUser.uid,
          displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Team Member',
          photoURL: currentUser.photoURL || '',
        });
      }
    } else {
      lastTypingBroadcastRef.current = 0;
      typingService.clearTyping(channel.id, currentUser.uid);
    }
  };

  // Cancel any active voice recording when switching channels or unmounting
  useEffect(() => {
    return () => {
      voiceRecorderService.cancelRecording();
    };
  }, [channel?.id]);

  // Listen for language setting changes across components
  useEffect(() => {
    const handleLangChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const lang = typeof detail === 'string' ? detail : detail?.language || detail?.name;
      if (lang) {
        const resolvedName = getLanguageName(lang);
        setPreferredLang(resolvedName);
        setComposerTargetLang(resolvedName);
      }
    };
    const handleAutoChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const enabled = typeof detail === 'boolean' ? detail : detail?.enabled ?? detail?.autoTranslate;
      if (typeof enabled === 'boolean') {
        setAutoTranslateEnabled(enabled);
      }
    };
    window.addEventListener('teampulse_language_changed', handleLangChange);
    window.addEventListener('teampulse_auto_translate_changed', handleAutoChange);
    return () => {
      window.removeEventListener('teampulse_language_changed', handleLangChange);
      window.removeEventListener('teampulse_auto_translate_changed', handleAutoChange);
    };
  }, []);

  const handleTranslateMessage = async (msg: ChatMessage, customTargetLang?: string) => {
    let target = customTargetLang || preferredLang || 'Spanish';
    // If target is English and the message is in English, default translation to Spanish so user gets a real translation
    if (!customTargetLang && getLanguageCode(target) === 'en') {
      target = 'Spanish';
    }
    if (!msg.plaintext || !msg.plaintext.trim()) return;

    setTranslatingMessageIds((prev) => new Set(prev).add(msg.id));
    try {
      const result = await translateTextMessage(msg.plaintext, target);
      setMessageTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          translatedText: result.translatedText,
          targetLang: result.targetLanguage,
          detectedSourceLanguage: result.detectedSourceLanguage,
          showingOriginal: false,
        },
      }));
    } catch (err) {
      console.error('Translation error:', err);
    } finally {
      setTranslatingMessageIds((prev) => {
        const next = new Set(prev);
        next.delete(msg.id);
        return next;
      });
    }
  };

  // Auto-translate incoming peer messages when autoTranslateEnabled is true
  useEffect(() => {
    if (!autoTranslateEnabled || !preferredLang) return;
    messages.forEach((msg) => {
      if (
        msg.plaintext &&
        msg.plaintext.trim() &&
        !msg.isUndecryptable &&
        msg.senderId !== currentUser?.uid &&
        !messageTranslations[msg.id] &&
        !translatingMessageIds.has(msg.id)
      ) {
        handleTranslateMessage(msg, preferredLang);
      }
    });
  }, [messages, autoTranslateEnabled, preferredLang, currentUser?.uid]);

  const handleToggleOriginalTranslation = (msgId: string) => {
    setMessageTranslations((prev) => {
      const curr = prev[msgId];
      if (!curr) return prev;
      return {
        ...prev,
        [msgId]: {
          ...curr,
          showingOriginal: !curr.showingOriginal,
        },
      };
    });
  };

  const handleCopyTranslation = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTranslationId(msgId);
      setTimeout(() => setCopiedTranslationId(null), 2000);
    } catch {}
  };

  const handleTranslateDraft = async () => {
    if (!inputText.trim() || isTranslatingComposer) return;
    setIsTranslatingComposer(true);
    try {
      const res = await translateTextMessage(inputText, composerTargetLang);
      setInputText(res.translatedText);
      setShowComposerTranslateTray(false);
    } catch (err) {
      console.error('Failed to translate draft:', err);
    } finally {
      setIsTranslatingComposer(false);
    }
  };

  // If this is a direct message, find the partner's profile from teamMembers
  const partnerId = channel.isDirect
    ? channel.members?.find((id) => id !== currentUser?.uid) ||
      (channel.dmPartnerId && channel.dmPartnerId !== currentUser?.uid ? channel.dmPartnerId : null) ||
      (channel.createdBy && channel.createdBy !== currentUser?.uid ? channel.createdBy : null) ||
      (channel.id.startsWith('dm_') ? channel.id.replace('dm_', '').split('_').find((id) => id !== currentUser?.uid) : null) ||
      channel.dmPartnerId
    : null;
  const rawDirectPartner =
    partnerProfile || (partnerId ? teamMembers.find((m) => m.id === partnerId) : null);
  const directPartner = rawDirectPartner ? normalizeWorkspaceMemberProfile(rawDirectPartner) : null;
  const rawPartnerDisplayName = directPartner?.displayName || channel.name;
  const isPartnerYou =
    (directPartner && isWorkspaceYouMember(directPartner)) ||
    rawPartnerDisplayName === 'You (Workspace Member)' ||
    rawPartnerDisplayName === 'You';
  const partnerDisplayName = isPartnerYou ? 'You' : rawPartnerDisplayName;
  const partnerPhoto = isPartnerYou
    ? WORKSPACE_YOU_PHOTO_URL
    : directPartner?.photoURL || (channel.dmPartnerId !== currentUser?.uid ? channel.dmPartnerPhoto : '');

  const activeLangObj = getLanguageObj(preferredLang);

  // Subscribe to channel messages in Firestore (merging sibling DM channels and local storage cache)
  useEffect(() => {
    if (!channel?.id) {
      setMessages([]);
      return;
    }
    const localInitial = getLocalChannelMessages(channel.id);
    if (localInitial.length > 0) {
      setMessages(localInitial);
    }
    if (!currentUser) {
      return;
    }

    const matchingChannelsMap = new Map<string, Channel>();
    matchingChannelsMap.set(channel.id, channel);

    if (channel.isDirect && Array.isArray(allChannels)) {
      const targetNameLower = (partnerDisplayName || channel.name || '').trim().toLowerCase();
      for (const ch of allChannels) {
        if (!ch || !ch.id || (!ch.isDirect && !ch.id.startsWith('dm_'))) continue;
        const chNameLower = (ch.dmPartnerName || ch.name || '').trim().toLowerCase();
        const matchesPartnerId =
          Boolean(partnerId) &&
          (ch.dmPartnerId === partnerId ||
            (Array.isArray(ch.members) && partnerId && ch.members.includes(partnerId)));
        const matchesPartnerName =
          Boolean(targetNameLower) &&
          targetNameLower !== 'team member' &&
          chNameLower === targetNameLower;

        if (matchesPartnerId || matchesPartnerName) {
          matchingChannelsMap.set(ch.id, ch);
        }
      }
    }

    const activeChannelsList = Array.from(matchingChannelsMap.values());
    const channelMessagesBucket = new Map<string, ChatMessage[]>();
    let isCancelled = false;

    const getMsgTimeMillis = (ts: any): number => {
      if (!ts) return Date.now();
      if (typeof ts.toMillis === 'function') return ts.toMillis();
      if (ts.seconds) return ts.seconds * 1000;
      if (ts instanceof Date) return ts.getTime();
      if (typeof ts === 'number') return ts;
      if (typeof ts === 'string') {
        const parsed = Date.parse(ts);
        if (!Number.isNaN(parsed)) return parsed;
      }
      return 0;
    };

    const publishMergedMessages = () => {
      if (isCancelled) return;
      const mergedById = new Map<string, ChatMessage>();
      for (const localMsg of getLocalChannelMessages(channel.id)) {
        mergedById.set(localMsg.id, localMsg);
      }
      for (const list of channelMessagesBucket.values()) {
        for (const msg of list) {
          mergedById.set(msg.id, msg);
        }
      }
      const sorted = Array.from(mergedById.values()).sort(
        (a, b) => getMsgTimeMillis(a.createdAt) - getMsgTimeMillis(b.createdAt)
      );
      setMessages(sorted);
    };

    const unsubscribers = activeChannelsList.map((targetCh) => {
      const messagesRef = collection(db, 'channels', targetCh.id, 'messages');
      const q = query(messagesRef, orderBy('createdAt', 'asc'));

      return onSnapshot(
        q,
        async (snapshot) => {
          try {
            const { primary, fallbacks } = getChannelCandidatePassphrases(
              targetCh,
              currentUser.uid,
              passphrase
            );
            const primaryChKeys = getChannelCandidatePassphrases(
              channel,
              currentUser.uid,
              passphrase
            );
            const candidateFallbacks = Array.from(
              new Set([
                ...(fallbackPassphrases || []),
                ...fallbacks,
                primaryChKeys.primary,
                ...primaryChKeys.fallbacks,
              ])
            );

            const decryptedList = await Promise.all(
              snapshot.docs.map(async (docSnap) => {
                const raw = docSnap.data() as ChatMessage;
                raw.id = docSnap.id;

                try {
                  const decrypted = await decryptText(
                    raw.encryptedText,
                    raw.iv,
                    primary,
                    candidateFallbacks,
                    {
                      channelId: targetCh.id,
                      channelName: targetCh.name,
                      currentUserId: currentUser.uid,
                      senderId: raw.senderId,
                      dmPartnerId: targetCh.dmPartnerId || partnerId || undefined,
                      members: targetCh.members,
                    }
                  );
                  if (raw.hasVoice) {
                    try {
                      const parsed = JSON.parse(decrypted);
                      raw.voiceMessage = {
                        audioDataUrl: parsed.audioDataUrl,
                        duration: parsed.duration || raw.voiceDuration || 0,
                        mimeType: parsed.mimeType,
                      };
                      raw.plaintext = '🎤 Voice message';
                    } catch {
                      raw.plaintext = '🎤 Voice message';
                    }
                  } else if (raw.type === 'poll' || raw.poll) {
                    raw.plaintext = raw.poll?.question
                      ? `📊 Poll: ${raw.poll.question}`
                      : decrypted;
                  } else {
                    raw.plaintext = decrypted;
                  }
                } catch {
                  raw.plaintext =
                    raw.type === 'poll' || raw.poll
                      ? `📊 Poll: ${raw.poll?.question || 'Question'}`
                      : raw.hasVoice
                      ? '[Encrypted voice message]'
                      : '[Encrypted message]';
                }

                recordMessageInSearchCache(channel.id, {
                  id: raw.id,
                  channelId: channel.id,
                  channelName: channel.name,
                  isDirect: Boolean(channel.isDirect),
                  senderId: raw.senderId,
                  senderName: raw.senderName,
                  senderPhoto: raw.senderPhoto,
                  plaintext: raw.plaintext,
                  createdAt: raw.createdAt,
                  hasFile: raw.hasFile,
                  fileName: raw.fileAttachment?.name,
                });

                return raw;
              })
            );

            channelMessagesBucket.set(targetCh.id, decryptedList);
            publishMergedMessages();
          } catch {
            // Handled silently
          }
        },
        () => {
          // Handled silently
        }
      );
    });

    return () => {
      isCancelled = true;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [
    channel?.id,
    channel?.isDirect,
    partnerId,
    partnerDisplayName,
    allChannels,
    passphrase,
    fallbackPassphrases,
    currentUser,
    decryptRefreshTrigger,
  ]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Count messages encrypted with earlier keys
  const lockedCount = messages.filter(
    (m) =>
      m.plaintext &&
      (m.plaintext.includes('Key Mismatch') ||
        m.plaintext.includes('[Encrypted') ||
        isBase64Ciphertext(m.plaintext))
  ).length;

  // Process and convert file to encrypted Base64 attachment with mobile-first compression & multi-tier srcset
  const processSelectedFile = (file: File) => {
    if (file.type.startsWith('image/')) {
      compressImageForMobileAndSrcSet(file)
        .then((compressedResult) => {
          setSelectedFile({
            name: compressedResult.name,
            size: compressedResult.size,
            type: compressedResult.type,
            dataUrl: compressedResult.dataUrl,
            srcSet: compressedResult.srcSet,
            sizes: compressedResult.sizes,
            width: compressedResult.width,
            height: compressedResult.height,
          });
        })
        .catch(() => {
          const reader = new FileReader();
          reader.onload = (event) => {
            setSelectedFile({
              name: file.name,
              size: file.size,
              type: file.type,
              dataUrl: event.target?.result as string,
            });
          };
          reader.readAsDataURL(file);
        });
    } else {
      if (file.size > 900 * 1024) {
        alert('For real-time E2EE database performance, documents are currently limited to 900KB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedFile({
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          dataUrl: reader.result as string,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
    e.target.value = '';
  };

  // Quick workspace file attachment helper (for 1-click file sharing or device upload)
  const handleAttachQuickWorkspaceFile = (preset: 'brief' | 'photo') => {
    if (preset === 'photo') {
      setSelectedFile({
        name: 'Workspace-Member-You-Badge.jpeg',
        size: 18420,
        type: 'image/jpeg',
        dataUrl: WORKSPACE_YOU_PHOTO_URL,
      });
    } else {
      const textContent = `TeamPulse Encrypted Workspace Brief\nMember: ${partnerDisplayName}\nCapabilities: Encrypted Chat, Voice Message & File Sharing\nSecurity: AES-256-GCM Direct P2P`;
      const base64 = btoa(unescape(encodeURIComponent(textContent)));
      setSelectedFile({
        name: `${partnerDisplayName.replace(/\s+/g, '-')}-Workspace-Brief.txt`,
        size: textContent.length,
        type: 'text/plain',
        dataUrl: `data:text/plain;base64,${base64}`,
      });
    }
    setShowFileShareTray(false);
    setTimeout(() => {
      textInputRef.current?.focus();
    }, 50);
  };

  // Delete message / remove uploaded photo from channel
  const handleDeleteMessage = async (messageId: string) => {
    if (!channel?.id || !messageId) return;
    try {
      removeLocalChannelMessage(channel.id, messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      await deleteDoc(doc(db, 'channels', channel.id, 'messages', messageId));
      notificationService.notifyDirect('Message Deleted', 'The message was deleted from the conversation.');
    } catch (err: any) {
      console.warn('Delete message notice:', err);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  };

  // Clear all messages in current channel on all devices
  const handleClearChannelMessages = async () => {
    if (!channel?.id) return;
    if (!window.confirm('Clear all messages in this conversation across all devices?')) return;
    try {
      try {
        localStorage.removeItem(`teampulse_local_msgs_${channel.id}`);
      } catch {}
      const msgsRef = collection(db, 'channels', channel.id, 'messages');
      const snap = await getDocs(msgsRef);
      setMessages([]);
      await Promise.all(
        snap.docs.map((d) => deleteDoc(doc(db, 'channels', channel.id, 'messages', d.id)).catch(() => {}))
      );
      await updateDoc(doc(db, 'channels', channel.id), {
        lastMessageSnippet: '',
        lastMessageTime: null,
      }).catch(() => {});
      notificationService.notifyDirect('Chat Cleared', 'All messages have been cleared on all devices.');
    } catch (err) {
      console.warn('Clear channel notice:', err);
    }
  };

  // Toggle emoji reaction on message bubble and persist to Firestore
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!currentUser || !channel?.id) return;
    const targetMsg = messages.find((m) => m.id === messageId);
    if (!targetMsg) return;

    const existingReactions: Record<string, string[]> = targetMsg.reactions
      ? { ...targetMsg.reactions }
      : {};
    const usersForEmoji = Array.isArray(existingReactions[emoji])
      ? [...existingReactions[emoji]]
      : [];
    const hasReacted = usersForEmoji.includes(currentUser.uid);

    let updatedUsers: string[];
    if (hasReacted) {
      updatedUsers = usersForEmoji.filter((uid) => uid !== currentUser.uid);
    } else {
      updatedUsers = [...usersForEmoji, currentUser.uid];
    }

    if (updatedUsers.length === 0) {
      delete existingReactions[emoji];
    } else {
      existingReactions[emoji] = updatedUsers;
    }

    // Optimistically update local message state for immediate UI responsiveness
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, reactions: existingReactions } : m))
    );
    setActiveReactionMenuMessageId(null);

    try {
      const messageDocRef = doc(db, 'channels', channel.id, 'messages', messageId);
      await updateDoc(messageDocRef, {
        reactions: existingReactions,
      });
    } catch (err: any) {
      console.error('Failed to update reactions in Firestore:', err);
    }
  };

  // Toggle Important status on any message or file attachment
  const handleToggleImportant = async (msg: ChatMessage) => {
    if (!currentUser || !channel?.id) return;
    const nextImportant = !Boolean(msg.isImportant || msg.fileAttachment?.isImportant);
    const nextLabel = nextImportant
      ? msg.hasFile
        ? 'Important File'
        : 'Important Chat'
      : '';

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              isImportant: nextImportant,
              importantLabel: nextLabel,
            }
          : m
      )
    );

    try {
      const targetChannelId = msg.channelId || channel.id;
      const messageDocRef = doc(db, 'channels', targetChannelId, 'messages', msg.id);
      await updateDoc(messageDocRef, {
        isImportant: nextImportant,
        importantLabel: nextLabel,
      });
      notificationService.notifyDirect(
        nextImportant ? 'Marked as Important ⭐' : 'Removed from Important',
        nextImportant
          ? msg.hasFile
            ? `"${msg.fileAttachment?.name}" is now saved in Important Files & Chats.`
            : 'Message is now pinned to Important Files & Chats.'
          : 'Removed from Important Files & Chats.'
      );
    } catch {
      // Optimistic state already updated
    }
  };

  // Forward an important file or chat message directly to an employee's 1-on-1 Personal Message or Personal Vault
  const handleForwardToTarget = async (
    msg: ChatMessage,
    target: UserProfile | 'vault'
  ) => {
    if (!currentUser) return;
    setIsForwarding(true);
    try {
      const mySenderName =
        userProfile?.displayName ||
        currentUser.displayName ||
        currentUser.email?.split('@')[0] ||
        'You';
      const mySenderPhoto =
        userProfile?.photoURL || currentUser.photoURL || WORKSPACE_YOU_PHOTO_URL;

      const targetChannel =
        target === 'vault'
          ? await openOrCreatePersonalVaultChannel(currentUser.uid, mySenderName, mySenderPhoto)
          : await openOrCreateDirectChannel(currentUser.uid, mySenderName, target);

      const { primary } = getChannelCandidatePassphrases(
        targetChannel,
        currentUser.uid,
        passphrase
      );

      const forwardedText =
        msg.plaintext ||
        (msg.hasFile && msg.fileAttachment ? `Shared important file: ${msg.fileAttachment.name}` : 'Important message');
      const { encryptedText, iv } = await encryptText(forwardedText, primary);

      const messagesRef = collection(db, 'channels', targetChannel.id, 'messages');
      const newMsgDoc = doc(messagesRef);

      const payload: Record<string, any> = {
        id: newMsgDoc.id,
        channelId: targetChannel.id,
        senderId: currentUser.uid,
        senderName: mySenderName,
        senderPhoto: mySenderPhoto,
        encryptedText,
        iv,
        hasFile: Boolean(msg.hasFile && msg.fileAttachment),
        isImportant: true,
        importantLabel: msg.importantLabel || (msg.hasFile ? 'Important File' : 'Important Chat'),
        createdAt: serverTimestamp(),
      };

      if (msg.hasFile && msg.fileAttachment) {
        payload.fileAttachment = {
          ...msg.fileAttachment,
          isImportant: true,
          importantLabel: payload.importantLabel,
        };
      }

      const optimisticForward: ChatMessage = {
        ...(payload as ChatMessage),
        plaintext: forwardedText,
        createdAt: new Date().toISOString(),
      };
      saveLocalChannelMessage(targetChannel.id, optimisticForward);

      await setDoc(newMsgDoc, payload).catch(() => {});

      try {
        await updateDoc(doc(db, 'channels', targetChannel.id), {
          lastMessageSnippet: `⭐ ${forwardedText}`.slice(0, 100),
          lastMessageTime: serverTimestamp(),
        });
      } catch {}

      setForwardModalMessage(null);
      notificationService.notifyDirect(
        'Sent via Personal Message ⭐',
        target === 'vault'
          ? 'Saved to your Personal Vault & Files.'
          : `Sent important ${msg.hasFile ? 'file' : 'chat'} to ${target.displayName}.`
      );
      if (onSelectChannel) {
        onSelectChannel(targetChannel.id);
      }
    } catch (err: any) {
      console.warn('Forward notice:', err);
    } finally {
      setIsForwarding(false);
    }
  };

  // Focus input and initiate reply mode
  const handleStartReply = (msg: ChatMessage) => {
    setReplyingTo(msg);
    setTimeout(() => {
      textInputRef.current?.focus();
    }, 60);
  };

  // Smooth scroll to original message and briefly highlight it
  const scrollToMessage = (targetMessageId: string) => {
    const el = document.getElementById(`msg-${targetMessageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(targetMessageId);
      setTimeout(() => {
        setHighlightedMessageId((cur) => (cur === targetMessageId ? null : cur));
      }, 2200);
    }
  };

  // Touch Swipe-to-Reply and Long-Press handlers for mobile devices
  const SWIPE_REPLY_THRESHOLD = 50;

  const handleTouchStart = (msg: ChatMessage, e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    const startX = touch.clientX;
    const startY = touch.clientY;

    swipeGestureRef.current = {
      message: msg,
      startX,
      startY,
      isSwiping: false,
      isLockedVertical: false,
      offset: 0,
      thresholdReached: false,
      hasTriggeredHaptic: false,
    };

    // Long-press timer for reaction picker
    touchTimerRef.current = {
      startX,
      startY,
      timer: setTimeout(() => {
        // Only trigger reaction menu if not swiping
        if (!swipeGestureRef.current?.isSwiping) {
          setActiveReactionMenuMessageId(msg.id);
          if (typeof navigator !== 'undefined' && (navigator as any).vibrate) {
            try {
              (navigator as any).vibrate(40);
            } catch {}
          }
        }
      }, 450),
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch || !swipeGestureRef.current) return;

    const tracker = swipeGestureRef.current;
    const deltaX = touch.clientX - tracker.startX;
    const deltaY = touch.clientY - tracker.startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    // Cancel reaction long-press timer once user moves finger
    if (absX > 8 || absY > 8) {
      if (touchTimerRef.current) {
        clearTimeout(touchTimerRef.current.timer);
        touchTimerRef.current = null;
      }
    }

    // Direction lock: if predominantly vertical, let native page scroll take over
    if (!tracker.isSwiping && !tracker.isLockedVertical) {
      if (absY > 8 && absY > absX * 1.1) {
        tracker.isLockedVertical = true;
        return;
      }
      if (absX > 8 && absX > absY) {
        tracker.isSwiping = true;
      }
    }

    if (tracker.isLockedVertical || !tracker.isSwiping) {
      return;
    }

    // Smooth elastic resistance: responsive up to 40px, damping up to 75px
    const sign = Math.sign(deltaX);
    const dampedOffset = sign * Math.min(75, absX < 40 ? absX : 40 + (absX - 40) * 0.45);
    const reached = Math.abs(dampedOffset) >= SWIPE_REPLY_THRESHOLD;

    tracker.offset = dampedOffset;
    tracker.thresholdReached = reached;

    // Light tactile pulse when threshold is reached
    if (reached && !tracker.hasTriggeredHaptic) {
      tracker.hasTriggeredHaptic = true;
      if (typeof navigator !== 'undefined' && (navigator as any).vibrate) {
        try {
          (navigator as any).vibrate(14);
        } catch {}
      }
    } else if (!reached && tracker.hasTriggeredHaptic) {
      tracker.hasTriggeredHaptic = false;
    }

    setActiveSwipe({
      messageId: tracker.message.id,
      offset: dampedOffset,
      thresholdReached: reached,
    });
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current.timer);
      touchTimerRef.current = null;
    }

    const tracker = swipeGestureRef.current;
    if (tracker && tracker.isSwiping && tracker.thresholdReached) {
      handleStartReply(tracker.message);
      if (typeof navigator !== 'undefined' && (navigator as any).vibrate) {
        try {
          (navigator as any).vibrate([15, 30]);
        } catch {}
      }
    }

    swipeGestureRef.current = null;
    setActiveSwipe(null);
  };

  // Send encrypted message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || (!inputText.trim() && !selectedFile)) return;

    setIsUploading(true);
    const textToSend = inputText.trim();
    const fileToSend = selectedFile;
    setInputText('');

    if (currentUser && channel?.id) {
      lastTypingBroadcastRef.current = 0;
      typingService.clearTyping(channel.id, currentUser.uid);
    }

    try {
      const { primary } = getChannelCandidatePassphrases(channel, currentUser.uid, passphrase);
      const effectivePlaintext =
        textToSend || (fileToSend ? `Shared file: ${fileToSend.name}` : '');

      // 1. Encrypt message text on client using AES-256-GCM
      const { encryptedText, iv } = await encryptText(effectivePlaintext, primary);

      const messagesRef = collection(db, 'channels', channel.id, 'messages');
      const newMsgDoc = doc(messagesRef);

      const rawSenderName =
        userProfile?.displayName ||
        currentUser.displayName ||
        currentUser.email?.split('@')[0] ||
        'You';
      const mySenderName =
        rawSenderName === 'You (Workspace Member)' ? 'You' : rawSenderName;
      const mySenderPhoto =
        mySenderName === 'You'
          ? WORKSPACE_YOU_PHOTO_URL
          : userProfile?.photoURL || currentUser.photoURL || '';

      const effectiveImportant =
        isImportantDraft || Boolean(channel.id.startsWith('dm_vault_'));
      const effectiveLabel = effectiveImportant
        ? importantLabelDraft || (fileToSend ? 'Important File' : 'Important Chat')
        : undefined;

      const messagePayload: any = {
        id: newMsgDoc.id,
        channelId: channel.id,
        senderId: currentUser.uid,
        senderName: mySenderName,
        senderPhoto: mySenderPhoto,
        encryptedText,
        iv,
        hasFile: Boolean(fileToSend),
        createdAt: serverTimestamp(),
      };

      if (effectiveImportant) {
        messagePayload.isImportant = true;
        messagePayload.importantLabel = effectiveLabel;
      }

      if (replyingTo) {
        messagePayload.replyTo = {
          id: replyingTo.id,
          senderName: replyingTo.senderName,
          senderId: replyingTo.senderId,
          textSnippet: (replyingTo.poll ? `📊 Poll: ${replyingTo.poll.question}` : replyingTo.plaintext || (replyingTo.hasVoice ? '🎤 Voice message' : replyingTo.hasFile ? (replyingTo.fileAttachment?.name || '📎 File') : 'Message')).slice(0, 100),
          hasFile: Boolean(replyingTo.hasFile),
          hasVoice: Boolean(replyingTo.hasVoice),
        };
      }

      if (fileToSend) {
        messagePayload.fileAttachment = {
          ...fileToSend,
          ...(effectiveImportant
            ? { isImportant: true, importantLabel: effectiveLabel }
            : {}),
        };
      }

      // Optimistic local persistence and immediate UI state update
      const optimisticMessage: ChatMessage = {
        ...messagePayload,
        plaintext: effectivePlaintext,
        createdAt: new Date().toISOString(),
      };
      saveLocalChannelMessage(channel.id, optimisticMessage);
      setMessages((prev) => [...prev.filter((m) => m.id !== optimisticMessage.id), optimisticMessage]);

      setSelectedFile(null);
      setShowFileShareTray(false);
      setReplyingTo(null);
      setIsImportantDraft(false);

      await setDoc(newMsgDoc, messagePayload).catch(() => {});

      // 2. Dispatch cross-device real-time notification
      const myDisplayName = mySenderName;
      const baseSnippet = textToSend || (fileToSend ? `Shared file: ${fileToSend.name}` : 'New message');
      const snippet = effectiveImportant ? `⭐ [IMPORTANT] ${baseSnippet}` : baseSnippet;
      const recipientId = channel.isDirect
        ? (directPartner?.id || channel.dmPartnerId || channel.members?.find((m) => m !== currentUser.uid) || 'all')
        : 'all';

      try {
        const notifCol = collection(db, 'notifications');
        const notifRef = doc(notifCol);
        await setDoc(notifRef, {
          id: notifRef.id,
          recipientId,
          senderId: currentUser.uid,
          senderName: myDisplayName,
          senderPhoto: mySenderPhoto,
          channelId: channel.id,
          channelName: channel.isDirect ? myDisplayName : channel.name,
          isDirect: Boolean(channel.isDirect),
          snippet: snippet.slice(0, 150),
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Optional notification
      }

      // 3. Update channel document with latest message time & snippet
      try {
        const channelDocRef = doc(db, 'channels', channel.id);
        await updateDoc(channelDocRef, {
          lastMessageSnippet: snippet.slice(0, 100),
          lastMessageTime: serverTimestamp(),
        });
      } catch {
        // Channel update optional
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `channels/${channel.id}/messages`);
    } finally {
      setIsUploading(false);
    }
  };

  // Send interactive poll message
  const handleCreatePoll = async (pollData: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => {
    if (!currentUser || !channel?.id) return;

    try {
      const { primary } = getChannelCandidatePassphrases(channel, currentUser.uid, passphrase);
      const pollText = `📊 Poll: ${pollData.question}`;
      const { encryptedText, iv } = await encryptText(pollText, primary);

      const messagesRef = collection(db, 'channels', channel.id, 'messages');
      const newMsgDoc = doc(messagesRef);

      const pollPayload: PollPayload = {
        question: pollData.question,
        options: pollData.options.map((optText, idx) => ({
          id: `opt_${Date.now()}_${idx}`,
          text: optText,
          votes: [],
        })),
        allowMultiple: pollData.allowMultiple,
        isClosed: false,
        totalVotes: 0,
        createdBy: currentUser.uid,
        createdAt: new Date().toISOString(),
      };

      const messagePayload: any = {
        id: newMsgDoc.id,
        channelId: channel.id,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || currentUser.email?.split('@')[0] || 'You',
        senderPhoto: currentUser.photoURL || WORKSPACE_YOU_PHOTO_URL,
        encryptedText,
        iv,
        hasFile: false,
        type: 'poll',
        poll: pollPayload,
        createdAt: serverTimestamp(),
      };

      await setDoc(newMsgDoc, messagePayload);

      // Real-time cross-device notification
      const myDisplayName = currentUser.displayName || currentUser.email?.split('@')[0] || 'You';
      const snippet = `📊 Poll: ${pollData.question}`;
      const recipientId = channel.isDirect
        ? (directPartner?.id || channel.dmPartnerId || channel.members?.find((m) => m !== currentUser.uid) || 'all')
        : 'all';

      try {
        const notifCol = collection(db, 'notifications');
        const notifRef = doc(notifCol);
        await setDoc(notifRef, {
          id: notifRef.id,
          recipientId,
          senderId: currentUser.uid,
          senderName: myDisplayName,
          senderPhoto: currentUser.photoURL || WORKSPACE_YOU_PHOTO_URL,
          channelId: channel.id,
          channelName: channel.isDirect ? myDisplayName : channel.name,
          isDirect: Boolean(channel.isDirect),
          snippet: snippet.slice(0, 150),
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Notification delivery is best effort
      }

      // Update channel document with latest message time & snippet
      try {
        const channelDocRef = doc(db, 'channels', channel.id);
        await updateDoc(channelDocRef, {
          lastMessageSnippet: snippet.slice(0, 100),
          lastMessageTime: serverTimestamp(),
        });
      } catch {
        // Channel update is optional
      }
    } catch (err: any) {
      console.error('Failed to create and dispatch poll message:', err);
      handleFirestoreError(err, OperationType.CREATE, `channels/${channel.id}/messages`);
      throw err;
    }
  };

  // Start Voice Message Recording using MediaRecorder API
  const handleStartVoiceRecording = async () => {
    try {
      setRecordingSeconds(0);
      setRecordingVolume(0);
      setIsRecordingVoice(true);

      voiceRecorderService.onTick = (sec) => {
        setRecordingSeconds(sec);
        if (sec >= 120) {
          // Max duration 2:00 auto-send
          handleSendVoiceMessage();
        }
      };

      voiceRecorderService.onVolumeChange = (vol) => {
        setRecordingVolume(vol);
      };

      await voiceRecorderService.startRecording();
    } catch (err: any) {
      console.error('Failed to start voice recording:', err);
      setIsRecordingVoice(false);
    }
  };

  // Cancel and discard active voice recording
  const handleCancelVoiceRecording = () => {
    voiceRecorderService.cancelRecording();
    setIsRecordingVoice(false);
    setRecordingSeconds(0);
    setRecordingVolume(0);
  };

  // Finish Recording and Send Encrypted Voice Message
  const handleSendVoiceMessage = async () => {
    if (!currentUser || isUploading) return;
    setIsUploading(true);

    try {
      const result = await voiceRecorderService.stopRecording();
      setIsRecordingVoice(false);

      // Package audio payload
      const voicePayload = {
        type: 'voice-message',
        audioDataUrl: result.dataUrl,
        duration: result.duration,
        mimeType: result.mimeType,
      };

      // 1. Client-side End-to-End Encryption with AES-256-GCM
      const { primary } = getChannelCandidatePassphrases(channel, currentUser.uid, passphrase);
      const { encryptedText, iv } = await encryptText(
        JSON.stringify(voicePayload),
        primary
      );

      const messagesRef = collection(db, 'channels', channel.id, 'messages');
      const newMsgDoc = doc(messagesRef);
      const rawSenderName =
        userProfile?.displayName ||
        currentUser.displayName ||
        currentUser.email?.split('@')[0] ||
        'You';
      const myDisplayName =
        rawSenderName === 'You (Workspace Member)' ? 'You' : rawSenderName;
      const mySenderPhoto =
        myDisplayName === 'You'
          ? WORKSPACE_YOU_PHOTO_URL
          : userProfile?.photoURL || currentUser.photoURL || '';

      const messagePayload: any = {
        id: newMsgDoc.id,
        channelId: channel.id,
        senderId: currentUser.uid,
        senderName: myDisplayName,
        senderPhoto: mySenderPhoto,
        encryptedText,
        iv,
        hasVoice: true,
        voiceDuration: Math.max(1, Math.round(result.duration || 1)),
        createdAt: serverTimestamp(),
      };

      if (replyingTo) {
        messagePayload.replyTo = {
          id: replyingTo.id,
          senderName: replyingTo.senderName,
          senderId: replyingTo.senderId,
          textSnippet: (replyingTo.plaintext || (replyingTo.hasVoice ? '🎤 Voice message' : replyingTo.hasFile ? (replyingTo.fileAttachment?.name || '📎 File') : 'Message')).slice(0, 100),
          hasFile: Boolean(replyingTo.hasFile),
          hasVoice: Boolean(replyingTo.hasVoice),
        };
      }

      // Optimistic local state + persistence
      const optimisticVoiceMsg: ChatMessage = {
        ...messagePayload,
        plaintext: '🎤 Voice message',
        voiceMessage: {
          audioDataUrl: result.dataUrl,
          duration: Math.max(1, Math.round(result.duration || 1)),
          mimeType: result.mimeType,
        },
        createdAt: new Date().toISOString(),
      };
      saveLocalChannelMessage(channel.id, optimisticVoiceMsg);
      setMessages((prev) => [...prev.filter((m) => m.id !== optimisticVoiceMsg.id), optimisticVoiceMsg]);
      setReplyingTo(null);

      await setDoc(newMsgDoc, messagePayload).catch(() => {});

      // 2. Dispatch cross-device notification
      const snippet = `🎤 Voice message (${Math.floor(result.duration / 60)}:${(result.duration % 60).toString().padStart(2, '0')})`;
      const recipientId = channel.isDirect
        ? (directPartner?.id || channel.dmPartnerId || channel.members?.find((m) => m !== currentUser.uid) || 'all')
        : 'all';

      try {
        const notifCol = collection(db, 'notifications');
        const notifRef = doc(notifCol);
        await setDoc(notifRef, {
          id: notifRef.id,
          recipientId,
          senderId: currentUser.uid,
          senderName: myDisplayName,
          senderPhoto: mySenderPhoto,
          channelId: channel.id,
          channelName: channel.isDirect ? myDisplayName : channel.name,
          isDirect: Boolean(channel.isDirect),
          snippet,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Optional notification
      }

      // 3. Update channel snippet
      try {
        const channelDocRef = doc(db, 'channels', channel.id);
        await updateDoc(channelDocRef, {
          lastMessageSnippet: snippet,
          lastMessageTime: serverTimestamp(),
        });
      } catch {}
    } catch (err: any) {
      console.error('Failed to send voice message:', err);
      notificationService.notifyDirect('Voice Message Error', 'Could not send voice message: ' + (err.message || 'Recording error'));
    } finally {
      setIsUploading(false);
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      setRecordingVolume(0);
    }
  };

  // Trigger requested Workspace Quick Action (Chat, Voice Message, or File Sharing) when switching to or clicking a Workspace Member
  useEffect(() => {
    if (!pendingAction) return;
    const actionType = pendingAction.action;
    onClearPendingAction?.();

    if (actionType === 'chat') {
      setShowFileShareTray(false);
      setTimeout(() => {
        textInputRef.current?.focus();
      }, 60);
    } else if (actionType === 'voice') {
      setShowFileShareTray(false);
      handleStartVoiceRecording();
    } else if (actionType === 'file') {
      setShowFileShareTray(true);
      setTimeout(() => {
        textInputRef.current?.focus();
      }, 60);
    }
  }, [pendingAction]);

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-emerald-600" />;
    if (fileType.includes('zip') || fileType.includes('tar') || fileType.includes('rar'))
      return <FileArchive className="w-5 h-5 text-amber-600" />;
    if (fileType.includes('javascript') || fileType.includes('json') || fileType.includes('html'))
      return <FileCode className="w-5 h-5 text-purple-600" />;
    if (fileType.includes('pdf')) return <FileText className="w-5 h-5 text-rose-600" />;
    return <File className="w-5 h-5 text-stone-600" />;
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) processSelectedFile(file);
      }}
      className="flex-1 h-full flex flex-col bg-slate-50 relative overflow-hidden select-text"
    >
      {/* Drag & Drop Visual Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-xs border-2 border-dashed border-indigo-500 rounded-2xl flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
          <Paperclip className="w-12 h-12 text-indigo-600 mb-2 animate-bounce" />
          <h4 className="font-bold text-base text-slate-900">Drop your file to send</h4>
          <p className="text-xs text-slate-500 mt-1">
            Images, PDFs, documents and code files are encrypted client-side with AES-256-GCM.
          </p>
        </div>
      )}

      {/* Channel / DM Header */}
      <div className="pt-safe-mobile border-b border-slate-200 bg-white z-10 shrink-0">
        <div className="h-13 sm:h-16 px-2.5 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          {/* Mobile Back Button */}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to conversations"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-200/70 text-slate-700 transition-colors md:hidden shrink-0 cursor-pointer"
              title="Back to conversations"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          {/* DM Partner Avatar or Channel Hash */}
          {channel.isDirect ? (
            <div className="relative shrink-0 group">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center font-bold text-indigo-800 border border-white shadow-2xs">
                {partnerPhoto ? (
                  <ResponsiveImage
                    src={partnerPhoto}
                    alt={partnerDisplayName}
                    variant="avatar-md"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  partnerDisplayName.charAt(0)
                )}
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 transition-transform duration-300 group-hover:scale-110 hover:scale-125">
                <PresenceBadge status={directPartner?.status || 'available'} size="sm" />
              </div>
            </div>
          ) : null}

          {/* Title & Metadata */}
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-hidden">
              <h2 className="font-bold text-slate-900 text-sm sm:text-base whitespace-nowrap shrink-0">
                {channel.isDirect ? partnerDisplayName : `#${channel.name}`}
              </h2>
              {channel.isDirect ? (
                <>
                  <span className="hidden sm:flex px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold border border-emerald-300 items-center gap-1 shrink-0">
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Personal 1-on-1</span>
                  </span>
                  {directPartner && (
                    <span
                      className={`hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all duration-300 hover:scale-105 shrink-0 ${
                        directPartner.status === 'available'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : directPartner.status === 'busy'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      <PresenceBadge status={directPartner.status} size="sm" />
                      <span>
                        {directPartner.status === 'afk'
                          ? 'AFK'
                          : directPartner.status.charAt(0).toUpperCase() +
                            directPartner.status.slice(1)}
                      </span>
                    </span>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={onOpenSecurity}
                    className="px-2 py-0.5 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-semibold border border-emerald-300 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    title="Click to view E2EE Safety Fingerprint"
                  >
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span className="hidden sm:inline">AES-256</span> E2EE
                  </button>
                  {teamMembers.length > 0 && (
                    <div
                      className="hidden xl:inline-flex items-center gap-2 px-2 py-0.5 rounded-full bg-slate-100/90 border border-slate-200 text-[10px] font-semibold text-slate-700 shrink-0"
                      title="Live team presence status"
                    >
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <span className="relative flex h-2 w-2 items-center justify-center">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 scale-110 [animation-duration:2.2s]" />
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500 transition-transform duration-300 hover:scale-125" />
                        </span>
                        <span>
                          {teamMembers.filter((m) => m.status === 'available').length} Online
                        </span>
                      </span>
                      {teamMembers.some((m) => m.status === 'away' || m.status === 'afk') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <span className="relative flex h-2 w-2 items-center justify-center">
                            <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-55 scale-125 [animation-duration:2.8s]" />
                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500 animate-pulse [animation-duration:3s] transition-transform duration-300 hover:scale-125" />
                          </span>
                          <span>
                            {teamMembers.filter((m) => m.status === 'away' || m.status === 'afk').length} Away
                          </span>
                        </span>
                      )}
                      {teamMembers.some((m) => m.status === 'busy') && (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <span className="relative flex h-2 w-2 items-center justify-center">
                            <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-60 scale-125 [animation-duration:2.4s]" />
                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500 animate-pulse [animation-duration:2.6s] transition-transform duration-300 hover:scale-125" />
                          </span>
                          <span>
                            {teamMembers.filter((m) => m.status === 'busy').length} Busy
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Real-time Typing Badge in Header */}
              {typingUsers.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-semibold animate-pulse shrink-0">
                  <span className="flex gap-0.5 items-center">
                    <span className="w-1 h-1 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1 h-1 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1 h-1 rounded-full bg-indigo-600 animate-bounce" />
                  </span>
                  <span className="truncate max-w-[140px] sm:max-w-xs">
                    {typingUsers.length === 1
                      ? `${typingUsers[0].userName} is typing...`
                      : typingUsers.length === 2
                      ? `${typingUsers[0].userName} & ${typingUsers[1].userName} are typing...`
                      : `${typingUsers[0].userName} + ${typingUsers.length - 1} typing...`}
                  </span>
                </span>
              )}
            </div>

            {/* Subtitle / Real-time 'User is typing...' message in ChatArea Header */}
            {typingUsers.length > 0 ? (
              <p className="text-[11px] text-indigo-600 font-semibold truncate flex items-center gap-1.5 animate-in fade-in duration-150">
                <span className="flex gap-0.5 items-center shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                </span>
                <span className="truncate">
                  {typingUsers.length === 1
                    ? `${typingUsers[0].userName} is typing...`
                    : typingUsers.length === 2
                    ? `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing...`
                    : `${typingUsers[0].userName} and ${typingUsers.length - 1} others are typing...`}
                </span>
              </p>
            ) : (
              <div className="text-[11px] text-slate-500 truncate flex items-center gap-1.5">
                {channel.isDirect ? (
                  directPartner ? (
                    <>
                      <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
                        <span
                          className={`absolute inline-flex h-full w-full rounded-full ${
                            directPartner.status === 'available'
                              ? 'animate-ping bg-emerald-400 opacity-60 scale-110 [animation-duration:2.2s]'
                              : directPartner.status === 'busy'
                              ? 'animate-pulse bg-rose-400 opacity-60 scale-125 [animation-duration:2.4s]'
                              : 'animate-pulse bg-amber-400 opacity-55 scale-125 [animation-duration:2.8s]'
                          }`}
                        />
                        <span
                          className={`relative inline-flex rounded-full h-1.5 w-1.5 transition-all duration-300 ${
                            directPartner.status === 'available'
                              ? 'bg-emerald-500'
                              : directPartner.status === 'busy'
                              ? 'bg-rose-500 animate-pulse'
                              : 'bg-amber-500 animate-pulse'
                          }`}
                        />
                      </span>
                      <span className="truncate">
                        {`${
                          directPartner.status === 'afk'
                            ? 'AFK'
                            : directPartner.status.charAt(0).toUpperCase() +
                              directPartner.status.slice(1)
                        } • Last seen: ${formatLastSeen(directPartner.lastSeen)}${
                          directPartner.customStatus ? ` • ${directPartner.customStatus}` : ''
                        }`}
                      </span>
                    </>
                  ) : (
                    <span>Private 1-on-1 Encrypted Message</span>
                  )
                ) : (
                  <span className="truncate">
                    {channel.description || 'Secure team chat and encrypted file sharing'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quick Voice / Video Calls & Important Files Hub */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {onOpenLanguageSettings && (
            <button
              type="button"
              onClick={onOpenLanguageSettings}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
              title={`Translation Language: ${activeLangObj.name} (${activeLangObj.nativeName}). Click to customize translation.`}
            >
              <Languages className="w-4 h-4 text-indigo-600" />
              <span className="hidden xl:inline flex items-center gap-1">
                <span>{activeLangObj.flag}</span>
                <span>{activeLangObj.name}</span>
                {autoTranslateEnabled && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" title="Auto-translate enabled" />
                )}
              </span>
            </button>
          )}
          {onOpenNewPersonalMessage && (
            <button
              type="button"
              onClick={onOpenNewPersonalMessage}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Start a personal message with an employee or open Personal Vault"
            >
              <MessageSquarePlus className="w-4 h-4 text-indigo-600" />
              <span className="hidden xl:inline">{t('messageEmployee', 'Message Employee')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowImportantDrawer((prev) => !prev)}
            className={`p-2 sm:px-3 sm:py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95 ${
              showImportantDrawer
                ? 'bg-amber-500 border-amber-600 text-white'
                : 'bg-amber-50/90 hover:bg-amber-100 border-amber-300 text-amber-900'
            }`}
            title="View Important Files & Starred Chats in this conversation"
          >
            <Star
              className={`w-4 h-4 ${
                showImportantDrawer ? 'text-white fill-white' : 'text-amber-600 fill-amber-500'
              }`}
            />
            <span className="hidden lg:inline">{t('importantFilesAndChats', 'Important & Files')}</span>
            {messages.filter((m) => m.isImportant || m.hasFile).length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  showImportantDrawer
                    ? 'bg-white/25 text-white'
                    : 'bg-amber-200/90 text-amber-950'
                }`}
              >
                {messages.filter((m) => m.isImportant || m.hasFile).length}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              const targetReceiverId = channel.isDirect
                ? partnerId || directPartner?.id || (channel.dmPartnerId !== currentUser?.uid ? channel.dmPartnerId : null) || 'team-room'
                : channel.id;
              onStartCall(
                targetReceiverId,
                channel.isDirect ? partnerDisplayName : `#${channel.name}`,
                'voice',
                channel.isDirect ? partnerPhoto : undefined
              );
            }}
            className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95"
            title={channel.isDirect ? `Voice call ${partnerDisplayName}` : 'Start Channel Voice Call'}
          >
            <Phone className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">{t('voiceCall', 'Voice Call')}</span>
          </button>
          <button
            onClick={() => {
              const targetReceiverId = channel.isDirect
                ? partnerId || directPartner?.id || (channel.dmPartnerId !== currentUser?.uid ? channel.dmPartnerId : null) || 'team-room'
                : channel.id;
              onStartCall(
                targetReceiverId,
                channel.isDirect ? partnerDisplayName : `#${channel.name}`,
                'video',
                channel.isDirect ? partnerPhoto : undefined
              );
            }}
            className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95"
            title={channel.isDirect ? `Video call ${partnerDisplayName}` : 'Start Channel Video Call'}
          >
            <Video className="w-4 h-4 text-indigo-600" />
            <span className="hidden sm:inline">{t('videoCall', 'Video Call')}</span>
          </button>
          <button
            onClick={handleClearChannelMessages}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-500 hover:text-rose-600 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95"
            title="Clear all messages in this chat on all devices"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden xl:inline">Clear Chat</span>
          </button>
        </div>
        </div>
      </div>

      {/* Messages List Area */}
      <div
        className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3.5"
        onClick={() => {
          if (activeReactionMenuMessageId) {
            setActiveReactionMenuMessageId(null);
          }
        }}
      >
        {/* Welcome Banner & Workspace Member Feature Bar */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 text-center max-w-lg mx-auto my-3 shadow-2xs">
          {channel.isDirect && partnerPhoto ? (
            <div className="w-12 h-12 rounded-full overflow-hidden mx-auto mb-2.5 border-2 border-indigo-200 shadow-xs bg-indigo-50">
              <ResponsiveImage
                src={partnerPhoto}
                alt={partnerDisplayName}
                variant="avatar-md"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 mx-auto flex items-center justify-center mb-2.5 shadow-2xs">
              <Lock className="w-5 h-5" />
            </div>
          )}
          <h3 className="font-bold text-slate-900 text-xs sm:text-sm">
            {channel.isDirect ? `Direct Message with ${partnerDisplayName}` : `Welcome to #${channel.name}`}
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-600 mt-1 leading-relaxed">
            {channel.isDirect
              ? `Private 1-on-1 encrypted workspace for ${partnerDisplayName} with Chat, Voice Message, and File Sharing.`
              : 'All messages, voice notes, calls, and files in this channel are encrypted end-to-end with AES-256-GCM.'}
          </p>

          {/* Direct Feature Launch Bar: Chat, Voice Message, File Sharing */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowFileShareTray(false);
                textInputRef.current?.focus();
              }}
              className="py-2 px-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 hover:border-indigo-600 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFileShareTray(false);
                handleStartVoiceRecording();
              }}
              className="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span>Voice Message</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFileShareTray((prev) => !prev);
                fileInputRef.current?.click();
              }}
              className="py-2 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-200 hover:border-amber-600 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Paperclip className="w-3.5 h-3.5 shrink-0" />
              <span>File Sharing</span>
            </button>
          </div>
        </div>

        {/* Locked Messages Notice & One-Click Auto-Unlock */}
        {lockedCount > 0 && (
          <div className="p-3 sm:p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 max-w-md mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2.5 text-xs text-left">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <p className="font-semibold text-amber-900">
                  {lockedCount} {lockedCount === 1 ? 'message is' : 'messages are'} encrypted with an earlier session key
                </p>
                <p className="text-[11px] text-amber-700">
                  Click Auto-Unlock to decrypt with standard workspace keys.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  autoRecoverAllKeys();
                  setDecryptRefreshTrigger((c) => c + 1);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Unlock</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnlockKeyInput('');
                  setUnlockStatus('idle');
                  setUnlockModalOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 font-semibold text-xs transition-colors cursor-pointer"
              >
                Enter Key
              </button>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isMe = currentUser?.uid === msg.senderId;
          const isBeingSwiped = activeSwipe?.messageId === msg.id;
          const swipeOffset = isBeingSwiped ? activeSwipe.offset : 0;
          const thresholdReached = isBeingSwiped ? activeSwipe.thresholdReached : false;

          return (
            <div
              key={msg.id}
              id={`msg-${msg.id}`}
              className={`flex gap-2.5 sm:gap-3 group transition-all duration-300 rounded-2xl p-1 -m-1 ${
                highlightedMessageId === msg.id ? 'bg-indigo-50/80 ring-2 ring-indigo-400 scale-[1.01]' : ''
              } ${isMe ? 'justify-end' : 'justify-start'}`}
            >
              {!isMe && (
                <div
                  onClick={() =>
                    onViewProfile?.({
                      id: msg.senderId,
                      displayName: msg.senderName,
                      photoURL: msg.senderPhoto,
                    })
                  }
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden bg-indigo-100 shrink-0 text-xs font-bold text-indigo-700 flex items-center justify-center border border-white shadow-2xs mt-0.5 cursor-pointer hover:ring-2 hover:ring-indigo-500 transition-all"
                  title={`View ${msg.senderName}'s profile`}
                >
                  {msg.senderPhoto ? (
                    <ResponsiveImage
                      src={msg.senderPhoto}
                      alt={msg.senderName}
                      variant="avatar-sm"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    msg.senderName.charAt(0)
                  )}
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-lg space-y-1 relative group/msg ${
                  isMe ? 'items-end' : 'items-start'
                }`}
              >
                {/* Sender info & time + Important Badge */}
                <div
                  className={`flex items-center gap-2 text-[10px] sm:text-[11px] flex-wrap ${
                    isMe ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {(msg.isImportant || msg.fileAttachment?.isImportant) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px] shadow-2xs">
                      <Star className="w-2.5 h-2.5 text-amber-600 fill-amber-500" />
                      <span>{msg.importantLabel || 'IMPORTANT'}</span>
                    </span>
                  )}
                  <span
                    onClick={() =>
                      !isMe &&
                      onViewProfile?.({
                        id: msg.senderId,
                        displayName: msg.senderName,
                        photoURL: msg.senderPhoto,
                      })
                    }
                    className={`font-semibold ${
                      isMe ? 'text-slate-700' : 'text-slate-700 hover:text-indigo-600 cursor-pointer'
                    }`}
                  >
                    {isMe ? 'You' : msg.senderName}
                  </span>
                  <span className="text-slate-400">{formatMessageTime(msg.createdAt)}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleImportant(msg)}
                    className={`p-1 rounded-md transition-all flex items-center gap-0.5 text-[10px] cursor-pointer ${
                      msg.isImportant || msg.fileAttachment?.isImportant
                        ? 'text-amber-600 bg-amber-50 font-semibold'
                        : 'text-slate-400 hover:text-amber-600 hover:bg-slate-100 opacity-75 hover:opacity-100'
                    }`}
                    title={
                      msg.isImportant || msg.fileAttachment?.isImportant
                        ? 'Remove from Important Files & Chats'
                        : 'Mark as Important File / Chat'
                    }
                  >
                    <Star
                      className={`w-3 h-3 ${
                        msg.isImportant || msg.fileAttachment?.isImportant
                          ? 'text-amber-500 fill-amber-500'
                          : ''
                      }`}
                    />
                    <span className="hidden sm:inline">
                      {msg.isImportant || msg.fileAttachment?.isImportant ? 'Starred' : 'Important'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForwardModalMessage(msg)}
                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 opacity-75 hover:opacity-100 transition-all flex items-center gap-0.5 text-[10px] cursor-pointer"
                    title="Forward file or chat to an employee's Personal Message"
                  >
                    <Share2 className="w-3 h-3" />
                    <span className="hidden sm:inline">Forward</span>
                  </button>
                  {isMe && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 opacity-60 hover:opacity-100 transition-all flex items-center gap-1 text-[10px]"
                      title={msg.hasFile && msg.fileAttachment?.type.startsWith('image/') ? 'Remove uploaded photo' : 'Delete message'}
                    >
                      <Trash2 className="w-3 h-3 text-rose-500" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  )}
                </div>

                {/* Floating Quick Action Button on Hover */}
                <div
                  className={`absolute -top-3.5 ${
                    isMe ? 'right-2' : 'left-2'
                  } opacity-0 group-hover/msg:opacity-100 transition-opacity flex items-center gap-0.5 z-20 pointer-events-auto bg-white/95 backdrop-blur-xs px-1.5 py-0.5 rounded-full border border-slate-200/90 shadow-2xs`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleImportant(msg);
                    }}
                    className={`p-1 hover:bg-amber-50 rounded-full transition-colors cursor-pointer ${
                      msg.isImportant || msg.fileAttachment?.isImportant
                        ? 'text-amber-500'
                        : 'text-slate-500 hover:text-amber-600'
                    }`}
                    title="Mark as Important File / Chat"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        msg.isImportant || msg.fileAttachment?.isImportant ? 'fill-amber-500' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setForwardModalMessage(msg);
                    }}
                    className="p-1 hover:bg-indigo-50 rounded-full text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer"
                    title="Forward to Employee Personal Message"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                  {msg.plaintext && !msg.isUndecryptable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTranslateMessage(msg);
                      }}
                      disabled={translatingMessageIds.has(msg.id)}
                      className="p-1 hover:bg-indigo-50 rounded-full text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer"
                      title={
                        messageTranslations[msg.id]
                          ? 'Re-translate message'
                          : `Translate to ${activeLangObj.name} (${activeLangObj.flag})`
                      }
                    >
                      {translatingMessageIds.has(msg.id) ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      ) : (
                        <Languages className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartReply(msg);
                    }}
                    className="p-1 hover:bg-slate-100 rounded-full text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer"
                    title="Reply to message (or swipe to reply)"
                  >
                    <Reply className="w-3.5 h-3.5 -scale-x-100" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveReactionMenuMessageId(
                        activeReactionMenuMessageId === msg.id ? null : msg.id
                      );
                    }}
                    className="p-1 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Add reaction (or long-press bubble)"
                  >
                    <SmilePlus className="w-3.5 h-3.5" />
                  </button>
                  {/* Quick one-click reaction shortcuts */}
                  {['👍', '❤️', '🔥'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleReaction(msg.id, emoji);
                      }}
                      className="p-0.5 hover:scale-125 transition-transform text-xs leading-none select-none cursor-pointer"
                      title={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                {/* Floating Full Emoji Picker Popup */}
                {activeReactionMenuMessageId === msg.id && (
                  <div
                    className={`absolute -top-11 ${
                      isMe ? 'right-0' : 'left-0'
                    } z-40 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/90 p-1.5 flex items-center gap-1 animate-in fade-in zoom-in-95`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {QUICK_EMOJIS.map((emoji) => {
                      const isSelected = msg.reactions?.[emoji]?.includes(currentUser?.uid || '');
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg.id, emoji)}
                          className={`p-1.5 rounded-xl hover:bg-slate-100 text-base sm:text-lg leading-none transition-all hover:scale-125 select-none cursor-pointer ${
                            isSelected ? 'bg-indigo-50 ring-1 ring-indigo-400 scale-110' : ''
                          }`}
                          title={`React with ${emoji}`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setActiveReactionMenuMessageId(null)}
                      className="p-1 ml-0.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                      title="Close"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Relative Wrapper for Bubble and Revealed Swipe-To-Reply Badge */}
                <div className="relative">
                  {/* Swipe-to-reply reveal badge on Left (when swiping right) */}
                  {isBeingSwiped && swipeOffset > 6 && (
                    <div
                      className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-full pr-2 flex items-center justify-center pointer-events-none transition-all duration-75 z-10"
                      style={{
                        opacity: Math.min(1, swipeOffset / 28),
                        transform: `translateY(-50%) translateX(${Math.min(swipeOffset * 0.45, 24)}px) scale(${thresholdReached ? 1.15 : Math.max(0.65, swipeOffset / 48)})`,
                      }}
                    >
                      <div
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md transition-colors ${
                          thresholdReached
                            ? 'bg-indigo-600 text-white shadow-indigo-500/30 ring-2 ring-indigo-400'
                            : 'bg-slate-200/90 text-slate-600'
                        }`}
                      >
                        <Reply className="w-3.5 h-3.5 sm:w-4 sm:h-4 -scale-x-100" />
                      </div>
                    </div>
                  )}

                  {/* Swipe-to-reply reveal badge on Right (when swiping left) */}
                  {isBeingSwiped && swipeOffset < -6 && (
                    <div
                      className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-full pl-2 flex items-center justify-center pointer-events-none transition-all duration-75 z-10"
                      style={{
                        opacity: Math.min(1, Math.abs(swipeOffset) / 28),
                        transform: `translateY(-50%) translateX(${Math.max(swipeOffset * 0.45, -24)}px) scale(${thresholdReached ? 1.15 : Math.max(0.65, Math.abs(swipeOffset) / 48)})`,
                      }}
                    >
                      <div
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md transition-colors ${
                          thresholdReached
                            ? 'bg-indigo-600 text-white shadow-indigo-500/30 ring-2 ring-indigo-400'
                            : 'bg-slate-200/90 text-slate-600'
                        }`}
                      >
                        <Reply className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                    </div>
                  )}

                  {/* Message Bubble with Touch Swipe-to-Reply & Long-Press support */}
                  <div
                    style={{
                      transform: isBeingSwiped ? `translateX(${swipeOffset}px)` : 'translateX(0)',
                      transition: isBeingSwiped ? 'none' : 'transform 0.24s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
                      touchAction: 'pan-y',
                    }}
                    onTouchStart={(e) => handleTouchStart(msg, e)}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    onTouchCancel={handleTouchEnd}
                    className={`p-3 sm:p-3.5 rounded-2xl text-xs sm:text-sm shadow-xs ${
                      msg.type === 'poll' || msg.poll
                        ? isMe
                          ? 'bg-indigo-600/10 text-indigo-950 rounded-tr-xs border border-indigo-200'
                          : 'bg-white text-slate-800 rounded-tl-xs border border-slate-200'
                        : msg.hasVoice
                        ? isMe
                          ? 'bg-indigo-600/10 text-indigo-950 rounded-tr-xs border border-indigo-200'
                          : 'bg-white text-slate-800 rounded-tl-xs border border-slate-200'
                        : isMe
                        ? 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-tr-xs shadow-md shadow-indigo-600/20'
                        : 'bg-white text-slate-800 rounded-tl-xs border border-slate-200'
                    }`}
                  >
                    {/* Quoted Message Preview if replying to another message */}
                    {msg.replyTo && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          scrollToMessage(msg.replyTo!.id);
                        }}
                        className={`mb-2.5 p-2 rounded-xl text-[11px] cursor-pointer transition-all border-l-3 select-none flex items-start gap-1.5 ${
                          isMe
                            ? 'bg-black/20 hover:bg-black/30 text-white/95 border-white/80'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-indigo-500'
                        }`}
                        title="Jump to original message"
                      >
                        <Reply className="w-3.5 h-3.5 -scale-x-100 shrink-0 mt-0.5 opacity-80" />
                        <div className="min-w-0">
                          <span className="font-bold text-[10px] block opacity-95">
                            {msg.replyTo.senderId === currentUser?.uid ? 'You' : msg.replyTo.senderName}
                          </span>
                          <p className="truncate text-[10px] opacity-85 leading-tight">
                            {msg.replyTo.textSnippet || 'Message'}
                          </p>
                        </div>
                      </div>
                    )}
                  {/* Interactive Poll Card */}
                  {msg.poll ? (
                    <PollCard
                      poll={msg.poll}
                      messageId={msg.id}
                      channelId={channel.id}
                      currentUserId={currentUser?.uid || ''}
                      isMe={isMe}
                    />
                  ) : msg.hasVoice && msg.voiceMessage ? (
                    <VoiceMessagePlayer voice={msg.voiceMessage} isMe={isMe} />
                  ) : msg.plaintext &&
                    (msg.plaintext.includes('Key Mismatch') ||
                      msg.plaintext.includes('[Encrypted') ||
                      isBase64Ciphertext(msg.plaintext)) ? (
                    <div className="flex flex-col gap-1.5 py-1 px-1.5 text-xs select-none">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Encrypted Message</span>
                        <span className="text-[10px] font-normal text-amber-700 bg-amber-200/50 px-1.5 py-0.5 rounded-sm ml-auto">
                          Previous Key
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-normal">
                        This message was encrypted with a key from an earlier session.
                      </p>
                      <div className="flex items-center gap-2 pt-1 border-t border-amber-300/40">
                        <button
                          type="button"
                          onClick={() => {
                            setUnlockKeyInput('');
                            setUnlockStatus('idle');
                            setUnlockModalOpen(true);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors shrink-0"
                        >
                          Unlock Message
                        </button>
                        <button
                          type="button"
                          onClick={onOpenSecurity}
                          className="text-[11px] font-medium text-indigo-700 hover:text-indigo-900 hover:underline"
                        >
                          Security Settings
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {messageTranslations[msg.id]
                          ? messageTranslations[msg.id].showingOriginal
                            ? msg.plaintext
                            : messageTranslations[msg.id].translatedText
                          : msg.plaintext}
                      </p>

                      {/* Inline Translation Info & Action Bar */}
                      {messageTranslations[msg.id] && (
                        <div
                          className={`mt-1.5 pt-1.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-[11px] ${
                            isMe ? 'border-white/20 text-white/90' : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold flex items-center gap-1">
                              <Globe className="w-3 h-3 text-indigo-500" />
                              <span>
                                {messageTranslations[msg.id].showingOriginal
                                  ? 'Original'
                                  : `${
                                      SUPPORTED_LANGUAGES.find(
                                        (l) => l.code === messageTranslations[msg.id].targetLang
                                      )?.flag || '🌐'
                                    } ${
                                      SUPPORTED_LANGUAGES.find(
                                        (l) => l.code === messageTranslations[msg.id].targetLang
                                      )?.name || messageTranslations[msg.id].targetLang
                                    }`}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleOriginalTranslation(msg.id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold underline hover:opacity-80 transition-opacity cursor-pointer ${
                                isMe ? 'bg-white/10 text-white' : 'bg-slate-100 text-indigo-600'
                              }`}
                            >
                              {messageTranslations[msg.id].showingOriginal
                                ? t('showTranslation', 'Show translation')
                                : t('showOriginal', 'Show original')}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            {/* Read aloud TTS */}
                            <button
                              type="button"
                              onClick={() =>
                                speakTranslatedText(
                                  messageTranslations[msg.id].showingOriginal
                                    ? msg.plaintext || ''
                                    : messageTranslations[msg.id].translatedText,
                                  messageTranslations[msg.id].showingOriginal
                                    ? 'en'
                                    : messageTranslations[msg.id].targetLang
                                )
                              }
                              className={`p-1 rounded hover:opacity-80 transition-opacity cursor-pointer ${
                                isMe ? 'hover:bg-white/10 text-white' : 'hover:bg-slate-100 text-slate-600'
                              }`}
                              title="Listen to pronunciation"
                            >
                              <Volume2 className="w-3 h-3" />
                            </button>

                            {/* Copy translation */}
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyTranslation(
                                  msg.id,
                                  messageTranslations[msg.id].showingOriginal
                                    ? msg.plaintext || ''
                                    : messageTranslations[msg.id].translatedText
                                )
                              }
                              className={`p-1 rounded hover:opacity-80 transition-opacity cursor-pointer ${
                                isMe ? 'hover:bg-white/10 text-white' : 'hover:bg-slate-100 text-slate-600'
                              }`}
                              title="Copy text"
                            >
                              {copiedTranslationId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* File Sharing Display with Image & Document Previews */}
                  {msg.hasFile && msg.fileAttachment && (
                    <div className="mt-2.5">
                      {msg.fileAttachment.type.startsWith('image/') ? (
                        /* Image Thumbnail Preview */
                        <div className="relative group/img chat-attachment-img-wrapper overflow-hidden rounded-xl border border-black/10 bg-black/5 max-w-sm">
                          <ResponsiveImage
                            src={msg.fileAttachment.dataUrl}
                            alt={msg.fileAttachment.name}
                            variant="chat-attachment"
                            customSrcSet={msg.fileAttachment.srcSet}
                            customSizes={msg.fileAttachment.sizes}
                            width={msg.fileAttachment.width}
                            height={msg.fileAttachment.height}
                            className="chat-attachment-img max-h-56 sm:max-h-64 w-full object-cover rounded-xl cursor-pointer hover:opacity-95 transition-opacity"
                            onClick={() =>
                              setPreviewFile({
                                file: msg.fileAttachment!,
                                senderName: msg.senderName,
                                messageId: msg.id,
                                isMe,
                              })
                            }
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover/img:opacity-100 transition-opacity flex items-end justify-between p-2.5">
                            <span className="text-[11px] text-white font-medium truncate max-w-[180px]">
                              {msg.fileAttachment.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() =>
                                  setPreviewFile({
                                    file: msg.fileAttachment!,
                                    senderName: msg.senderName,
                                    messageId: msg.id,
                                    isMe,
                                  })
                                }
                                className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition-colors flex items-center gap-1 text-[10px] font-semibold"
                                title="Preview Image"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <a
                                href={msg.fileAttachment.dataUrl}
                                download={msg.fileAttachment.name}
                                className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                                title="Download Image"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                              {isMe && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1 text-[10px] font-semibold shadow-xs"
                                  title="Remove this uploaded photo from chat"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* Document File Preview Card with Inline Thumbnail */
                        <div
                          className={`p-3 rounded-xl border flex flex-col gap-2.5 max-w-sm sm:max-w-md ${
                            isMe
                              ? 'bg-white/10 border-white/20 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div
                            onClick={() =>
                              setPreviewFile({
                                file: msg.fileAttachment!,
                                senderName: msg.senderName,
                                messageId: msg.id,
                                isMe,
                              })
                            }
                            className="flex items-center justify-between gap-3 min-w-0 cursor-pointer group/doc"
                            title="Click to view full preview"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="p-2 rounded-xl bg-white/20 shrink-0 group-hover/doc:scale-105 transition-transform">
                                {getFileIcon(msg.fileAttachment.type)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate group-hover/doc:text-indigo-600 transition-colors">
                                  {msg.fileAttachment.name}
                                </p>
                                <p className="text-[10px] opacity-75">
                                  {formatFileSize(msg.fileAttachment.size)} • {msg.fileAttachment.type.split('/')[1]?.toUpperCase() || 'DOCUMENT'}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/10 shrink-0 flex items-center gap-1">
                              <Eye className="w-3 h-3" />
                              <span className="hidden sm:inline">Preview</span>
                            </span>
                          </div>

                          {/* Inline Document Preview Snippet Thumbnail */}
                          {(() => {
                            const snippet = getDocumentThumbnailSnippet(msg.fileAttachment!);
                            const isPdf = msg.fileAttachment!.type === 'application/pdf' || msg.fileAttachment!.name.toLowerCase().endsWith('.pdf');
                            if (snippet) {
                              return (
                                <div
                                  onClick={() =>
                                    setPreviewFile({
                                      file: msg.fileAttachment!,
                                      senderName: msg.senderName,
                                      messageId: msg.id,
                                      isMe,
                                    })
                                  }
                                  className="p-2.5 rounded-lg bg-black/15 text-[11px] font-mono leading-relaxed overflow-hidden max-h-24 select-none cursor-pointer border border-black/10 hover:border-amber-400 transition-colors"
                                  title="Click to expand document preview"
                                >
                                  <pre className="whitespace-pre-wrap break-all opacity-85">{snippet}...</pre>
                                </div>
                              );
                            }
                            if (isPdf) {
                              return (
                                <div
                                  onClick={() =>
                                    setPreviewFile({
                                      file: msg.fileAttachment!,
                                      senderName: msg.senderName,
                                      messageId: msg.id,
                                      isMe,
                                    })
                                  }
                                  className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center gap-3 cursor-pointer hover:bg-rose-500/20 transition-colors select-none"
                                  title="Click to preview PDF"
                                >
                                  <div className="w-9 h-11 rounded-sm bg-rose-600 text-white flex flex-col items-center justify-center shadow-xs shrink-0 font-bold text-[9px]">
                                    <span>PDF</span>
                                    <div className="w-5 h-0.5 bg-white/60 mt-1" />
                                    <div className="w-3 h-0.5 bg-white/40 mt-0.5" />
                                  </div>
                                  <div className="min-w-0 text-[11px] leading-snug">
                                    <p className="font-semibold truncate">PDF Document Preview</p>
                                    <p className="opacity-70 text-[10px]">Click thumbnail to inspect document</p>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                            {/* Document Preview Button */}
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewFile({
                                  file: msg.fileAttachment!,
                                  senderName: msg.senderName,
                                  messageId: msg.id,
                                  isMe,
                                })
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                isMe
                                  ? 'bg-white/20 hover:bg-white/30 text-white'
                                  : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>

                            {/* Download Button */}
                            <a
                              href={msg.fileAttachment.dataUrl}
                              download={msg.fileAttachment.name}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors ml-auto shadow-2xs"
                              title="Download file"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

                {/* Attached Emoji Reaction Badges on Chat Bubble */}
                {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                  <div
                    className={`flex flex-wrap gap-1 mt-1 ${
                      isMe ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {Object.entries(msg.reactions).map(([emoji, uids]) => {
                      if (!Array.isArray(uids) || uids.length === 0) return null;
                      const hasMyReaction = currentUser ? uids.includes(currentUser.uid) : false;
                      const userNames = uids
                        .map((uid) => {
                          if (uid === currentUser?.uid) return 'You';
                          const member = teamMembers.find((m) => m.id === uid);
                          return member?.displayName || 'Teammate';
                        })
                        .join(', ');

                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg.id, emoji)}
                          title={`${userNames} reacted with ${emoji} (Click to toggle)`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs transition-all active:scale-95 cursor-pointer select-none shadow-2xs ${
                            hasMyReaction
                              ? 'bg-indigo-50 border border-indigo-300 text-indigo-700 font-semibold ring-1 ring-indigo-300'
                              : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium'
                          }`}
                        >
                          <span>{emoji}</span>
                          <span className="text-[11px] font-bold">{uids.length}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setActiveReactionMenuMessageId(
                          activeReactionMenuMessageId === msg.id ? null : msg.id
                        )
                      }
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-400 hover:text-slate-700 text-xs transition-colors shadow-2xs cursor-pointer"
                      title="Add reaction"
                    >
                      <SmilePlus className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Selected File Preview Banner Before Sending */}
      {selectedFile && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-700 shrink-0 animate-in fade-in">
          <div className="flex items-center gap-3 truncate">
            {selectedFile.type.startsWith('image/') ? (
              <ResponsiveImage
                src={selectedFile.dataUrl}
                alt="Selected"
                variant="composer-thumb"
                customSrcSet={selectedFile.srcSet}
                customSizes={selectedFile.sizes}
                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shadow-2xs shrink-0"
              />
            ) : (
              <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-700 shrink-0">
                {getFileIcon(selectedFile.type)}
              </div>
            )}
            <div className="min-w-0">
              <span className="font-semibold text-slate-900 block truncate">{selectedFile.name}</span>
              <span className="text-[10px] text-slate-400">
                {formatFileSize(selectedFile.size)} • Encrypted E2EE ready
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
              title="Remove this uploaded photo before sending"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>{selectedFile.type.startsWith('image/') ? 'Remove Photo' : 'Remove File'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-500 hover:text-slate-800 transition-colors"
              title="Cancel upload"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Message Input Bar */}
      <div className="px-2 pt-2 pb-safe-offset sm:p-4 border-t border-slate-200 bg-white shrink-0">
        {/* Real-time Typing Status Indicator above chat input field */}
        {typingUsers.length > 0 && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-indigo-50/90 border border-indigo-100 flex items-center gap-2 text-xs text-indigo-900 animate-in fade-in slide-in-from-bottom-1 w-fit shadow-2xs">
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-bounce" />
            </div>
            <span className="text-[11px] sm:text-xs font-semibold">
              {typingUsers.length === 1
                ? `${typingUsers[0].userName} is typing...`
                : typingUsers.length === 2
                ? `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing...`
                : `${typingUsers[0].userName} and ${typingUsers.length - 1} others are typing...`}
            </span>
          </div>
        )}

        {/* Active Reply-To Preview Banner */}
        {replyingTo && (
          <div className="mb-2 px-3 py-2 rounded-xl bg-indigo-50/95 border border-indigo-200/90 flex items-center justify-between gap-3 text-xs shadow-2xs animate-in fade-in slide-in-from-bottom-2 duration-150">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Reply className="w-3.5 h-3.5 -scale-x-100" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-indigo-950 truncate">
                    Replying to {replyingTo.senderId === currentUser?.uid ? 'yourself' : replyingTo.senderName}
                  </span>
                </div>
                <p className="text-[11px] text-indigo-800/80 truncate max-w-xs sm:max-w-md">
                  {replyingTo.plaintext || (replyingTo.hasVoice ? '🎤 Voice message' : replyingTo.hasFile ? (replyingTo.fileAttachment?.name || '📎 File attachment') : 'Message')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 rounded-lg text-indigo-400 hover:text-indigo-700 hover:bg-indigo-100/70 transition-colors cursor-pointer shrink-0"
              title="Cancel reply (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Important Priority Banner when composing an Important File or Chat */}
        {isImportantDraft && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2 text-xs text-amber-950 animate-in fade-in">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 font-bold text-amber-900">
                <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                <span>Priority Mode:</span>
              </span>
              {(['Important File', 'Action Required', 'Urgent Review', 'Confidential'] as const).map(
                (lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setImportantLabelDraft(lbl)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-all cursor-pointer ${
                      importantLabelDraft === lbl
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {lbl}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsImportantDraft(false)}
              className="p-1 rounded-lg text-amber-700 hover:bg-amber-200/60 cursor-pointer"
              title="Turn off Important priority"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Quick File Sharing Tray (Shown when user clicks Share File on a Workspace Member or Paperclip) */}
        {showFileShareTray && !selectedFile && (
          <div className="mb-2 px-3 py-2 rounded-xl bg-indigo-50/90 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 animate-in fade-in">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900">
                <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                <span>File Sharing Ready:</span>
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition-all cursor-pointer shadow-2xs"
              >
                Upload Device File
              </button>
              <button
                type="button"
                onClick={() => handleAttachQuickWorkspaceFile('brief')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-semibold transition-all cursor-pointer"
              >
                + Attach Workspace Brief (.txt)
              </button>
              <button
                type="button"
                onClick={() => handleAttachQuickWorkspaceFile('photo')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-semibold transition-all cursor-pointer"
              >
                + Attach "You" Badge Photo
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowFileShareTray(false)}
              className="p-1 rounded-lg text-indigo-600 hover:bg-indigo-200/60 cursor-pointer"
              title="Close file sharing options"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pre-Send Translation Tray */}
        {showComposerTranslateTray && (
          <div className="mb-2 p-2.5 rounded-xl bg-indigo-50/95 border border-indigo-200 flex flex-col gap-2 text-xs text-indigo-950 animate-in fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900">
                <Languages className="w-4 h-4 text-indigo-600" />
                <span>Translate Message Before Sending</span>
              </span>
              <button
                type="button"
                onClick={() => setShowComposerTranslateTray(false)}
                className="p-1 rounded-lg text-indigo-600 hover:bg-indigo-200/60 cursor-pointer"
                title="Close translate options"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <label htmlFor="composer-target-lang" className="text-slate-600 font-medium">
                Target Language:
              </label>
              <select
                id="composer-target-lang"
                value={getLanguageCode(composerTargetLang)}
                onChange={(e) => setComposerTargetLang(getLanguageName(e.target.value))}
                className="px-2.5 py-1 text-xs rounded-lg bg-white border border-indigo-200 text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.flag} {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!inputText.trim() || isTranslatingComposer}
                onClick={handleTranslateDraft}
                className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                {isTranslatingComposer ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Translating...</span>
                  </>
                ) : (
                  <>
                    <Languages className="w-3 h-3" />
                    <span>Translate Input</span>
                  </>
                )}
              </button>

              {onOpenLanguageSettings && (
                <button
                  type="button"
                  onClick={onOpenLanguageSettings}
                  className="px-2 py-1 text-indigo-700 hover:underline text-[11px] font-medium ml-auto"
                >
                  Configure Defaults
                </button>
              )}
            </div>
          </div>
        )}

        {isRecordingVoice ? (
          /* Active Voice Recording Studio Bar */
          <div className="flex items-center justify-between gap-2 p-1.5 sm:p-2 bg-rose-50 border border-rose-200 rounded-2xl animate-in fade-in">
            {/* Live Recording Badge & Timer */}
            <div className="flex items-center gap-2 pl-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600" />
              </span>
              <span className="text-xs font-bold text-rose-700 font-mono tabular-nums">
                {Math.floor(recordingSeconds / 60)}:{(recordingSeconds % 60).toString().padStart(2, '0')}
              </span>
              <span className="text-[10px] text-rose-600 font-medium hidden sm:inline">
                • Recording E2EE Voice Message (Max 2:00)
              </span>
            </div>

            {/* Dynamic Volume Waveform Animation */}
            <div className="flex items-center gap-[3px] h-6 px-2">
              {[35, 65, 95, 75, 45, 85, 100, 60, 40, 70, 90, 50].map((baseH, i) => {
                const dynamicH = Math.max(20, Math.min(100, baseH * (0.35 + recordingVolume * 0.95)));
                return (
                  <div
                    key={i}
                    style={{ height: `${dynamicH}%` }}
                    className="w-1 bg-rose-500 rounded-full transition-all duration-75"
                  />
                );
              })}
            </div>

            {/* Controls: Discard or Send */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCancelVoiceRecording}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1 border border-rose-200 transition-colors shadow-2xs"
                title="Discard voice recording"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cancel</span>
              </button>

              <button
                type="button"
                onClick={handleSendVoiceMessage}
                disabled={isUploading}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-rose-600/30 transition-transform active:scale-95"
                title="Send encrypted voice message"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
            {/* File Attachment Button */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                setShowFileShareTray((prev) => !prev);
                fileInputRef.current?.click();
              }}
              aria-label="Attach file"
              className={`min-w-[40px] min-h-[40px] p-2.5 rounded-xl border transition-colors shrink-0 shadow-2xs active:scale-95 flex items-center justify-center cursor-pointer ${
                showFileShareTray || selectedFile
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-indigo-600'
              }`}
              title="Share file (PDF, document, spreadsheet, image, archive)"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {/* Mark Message / File as Important Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsImportantDraft((prev) => {
                  const next = !prev;
                  if (next && !importantLabelDraft) {
                    setImportantLabelDraft(selectedFile ? 'Important File' : 'Action Required');
                  }
                  return next;
                });
              }}
              aria-label="Mark message or file as Important"
              className={`min-w-[40px] min-h-[40px] p-2.5 sm:px-3 rounded-xl border text-xs font-semibold transition-all shrink-0 shadow-2xs active:scale-95 flex items-center justify-center gap-1 cursor-pointer ${
                isImportantDraft
                  ? 'bg-amber-500 border-amber-600 text-white shadow-amber-500/20'
                  : 'bg-white hover:bg-amber-50 border-slate-200 text-slate-600 hover:text-amber-700 hover:border-amber-300'
              }`}
              title="Mark this message or file as Important"
            >
              <Star
                className={`w-4 h-4 ${
                  isImportantDraft ? 'text-white fill-white' : 'text-amber-500'
                }`}
              />
              <span className="hidden md:inline">Important</span>
            </button>

            {/* Poll Creation Button */}
            <button
              type="button"
              onClick={() => setIsCreatePollOpen(true)}
              disabled={isUploading}
              aria-label="Create poll"
              className="min-w-[40px] min-h-[40px] p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-indigo-600 transition-colors shrink-0 shadow-2xs active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
              title="Create an interactive poll"
            >
              <BarChart2 className="w-4 h-4" />
            </button>

            {/* Draft Translation Button */}
            <button
              type="button"
              onClick={() => setShowComposerTranslateTray((prev) => !prev)}
              aria-label="Translate draft before sending"
              className={`min-w-[40px] min-h-[40px] p-2.5 rounded-xl border transition-colors shrink-0 shadow-2xs active:scale-95 flex items-center justify-center cursor-pointer ${
                showComposerTranslateTray
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-indigo-600'
              }`}
              title="Translate message before sending"
            >
              <Languages className="w-4 h-4" />
            </button>

            {/* Text Input */}
            <input
              ref={textInputRef}
              type="text"
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && replyingTo) {
                  setReplyingTo(null);
                }
              }}
              placeholder={
                replyingTo
                  ? `Replying to ${replyingTo.senderId === currentUser?.uid ? 'yourself' : replyingTo.senderName}...`
                  : isImportantDraft
                  ? `Send [${importantLabelDraft}] message or file...`
                  : channel.isDirect
                  ? `Message ${channel.name} privately...`
                  : t('typeMessage', 'Type an encrypted message...')
              }
              className={`flex-1 min-w-0 py-2 px-3 sm:px-4 text-base sm:text-sm rounded-xl bg-white border text-slate-800 placeholder-slate-400 focus:outline-hidden shadow-2xs transition-all ${
                isImportantDraft
                  ? 'border-amber-400 ring-1 ring-amber-400/50 focus:border-amber-500'
                  : 'border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
              }`}
            />

            {/* Microphone Button for E2EE Voice Messages */}
            <button
              type="button"
              onClick={handleStartVoiceRecording}
              disabled={isUploading}
              aria-label="Record voice message"
              className="min-w-[40px] min-h-[40px] p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-indigo-600 transition-colors shrink-0 shadow-2xs active:scale-95 flex items-center justify-center cursor-pointer"
              title="Record short end-to-end encrypted voice message"
            >
              <Mic className="w-4 h-4" />
            </button>

            {/* Send Button */}
            <button
              type="submit"
              disabled={isUploading || (!inputText.trim() && !selectedFile)}
              aria-label="Send message"
              className={`min-w-[40px] min-h-[40px] p-2.5 sm:px-4 sm:py-2.5 rounded-xl text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 shrink-0 cursor-pointer ${
                isImportantDraft
                  ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                  : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
              }`}
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{isImportantDraft ? 'Send Priority' : t('send', 'Send')}</span>
            </button>
          </form>
        )}
      </div>

      {/* Universal File & Image Preview Modal */}
      {previewFile && (
        <FilePreviewModal
          isOpen={Boolean(previewFile)}
          onClose={() => setPreviewFile(null)}
          file={previewFile.file}
          senderName={previewFile.senderName}
          canDelete={Boolean(previewFile.isMe && previewFile.messageId)}
          onDelete={
            previewFile.messageId
              ? () => handleDeleteMessage(previewFile.messageId!)
              : undefined
          }
        />
      )}

      {/* Session Message Unlock Modal */}
      {unlockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-slate-800">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Unlock Historical Messages</h3>
                  <p className="text-[11px] text-slate-500">Decrypt messages encrypted in earlier sessions</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Option 1: One-Click Auto-Unlock */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    Auto-Recover Standard Keys
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      autoRecoverAllKeys();
                      setDecryptRefreshTrigger((c) => c + 1);
                      setUnlockStatus('success');
                      setTimeout(() => {
                        setUnlockModalOpen(false);
                      }, 1200);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-xs"
                  >
                    Auto-Unlock All
                  </button>
                </div>
                <p className="text-[11px] text-indigo-800/80 leading-relaxed">
                  Loads all standard workspace keys and variations to auto-decrypt any previous session messages.
                </p>
              </div>

              {/* Option 2: Enter Custom Key */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!unlockKeyInput.trim()) return;
                  const key = unlockKeyInput.trim();
                  unlockWithKey(key);
                  setDecryptRefreshTrigger((c) => c + 1);
                  setUnlockStatus('success');
                  setTimeout(() => {
                    setUnlockModalOpen(false);
                  }, 1200);
                }}
                className="space-y-3"
              >
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                  Or Enter Previous Session Key
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={unlockKeyInput}
                    onChange={(e) => setUnlockKeyInput(e.target.value)}
                    placeholder="Enter previous key..."
                    className="w-full px-3.5 py-2 text-xs font-mono rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-900 text-white transition-colors"
                  >
                    Apply Key
                  </button>
                </div>
                {unlockStatus === 'success' && (
                  <p className="text-xs text-emerald-700 font-medium bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                    ✓ Key applied! Re-decrypting messages...
                  </p>
                )}
              </form>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setUnlockModalOpen(false);
                  onOpenSecurity();
                }}
                className="text-indigo-600 hover:underline font-medium"
              >
                Open Full Security Settings
              </button>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Important Files & Chats Slide-Over Hub */}
      {showImportantDrawer && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden text-slate-900">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-2xs">
                  <Star className="w-4 h-4 fill-white" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Important Files & Starred Chats
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {channel.isDirect ? partnerDisplayName : `#${channel.name}`} • Encrypted Vault
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImportantDrawer(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Tabs + Quick Actions */}
            <div className="p-3 border-b border-slate-200 bg-white space-y-2.5">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setImportantDrawerTab('all')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    importantDrawerTab === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({messages.filter((m) => m.isImportant || m.hasFile).length})
                </button>
                <button
                  type="button"
                  onClick={() => setImportantDrawerTab('files')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    importantDrawerTab === 'files'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Files ({messages.filter((m) => m.hasFile).length})
                </button>
                <button
                  type="button"
                  onClick={() => setImportantDrawerTab('chats')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    importantDrawerTab === 'chats'
                      ? 'bg-white text-amber-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Important ({messages.filter((m) => m.isImportant).length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportantDraft(true);
                    setImportantLabelDraft('Important File');
                    setShowImportantDrawer(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Upload Important File</span>
                </button>
                {onOpenNewPersonalMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowImportantDrawer(false);
                      onOpenNewPersonalMessage();
                    }}
                    className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Message Employee</span>
                  </button>
                )}
              </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {(() => {
                const filteredItems = messages.filter((m) => {
                  if (importantDrawerTab === 'files') return Boolean(m.hasFile && m.fileAttachment);
                  if (importantDrawerTab === 'chats') return Boolean(m.isImportant || m.fileAttachment?.isImportant);
                  return Boolean(m.isImportant || m.hasFile);
                });

                if (filteredItems.length === 0) {
                  return (
                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2 my-4">
                      <FolderOpen className="w-8 h-8 text-amber-500 mx-auto opacity-80" />
                      <h4 className="font-bold text-slate-800 text-xs sm:text-sm">
                        No Important Files or Starred Chats Yet
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Click the <strong className="text-amber-700">Important</strong> star button in the message bar or on any message/file to pin important files and chats here.
                      </p>
                    </div>
                  );
                }

                return filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-amber-300 shadow-2xs space-y-2 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-900 truncate">
                          {item.senderId === currentUser?.uid ? 'You' : item.senderName}
                        </span>
                        <span className="text-slate-400">• {formatMessageTime(item.createdAt)}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] shrink-0">
                        {item.importantLabel || (item.hasFile ? 'Shared File' : 'Important')}
                      </span>
                    </div>

                    {item.plaintext && (
                      <p className="text-xs text-slate-700 line-clamp-3 leading-relaxed">
                        {item.plaintext}
                      </p>
                    )}

                    {item.hasFile && item.fileAttachment && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {getFileIcon(item.fileAttachment.type)}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {item.fileAttachment.name}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {formatFileSize(item.fileAttachment.size)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                file: item.fileAttachment!,
                                senderName: item.senderName,
                                messageId: item.id,
                                isMe: item.senderId === currentUser?.uid,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Preview
                          </button>
                          <a
                            href={item.fileAttachment.dataUrl}
                            download={item.fileAttachment.name}
                            className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold"
                          >
                            Download
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowImportantDrawer(false);
                          scrollToMessage(item.id);
                        }}
                        className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                      >
                        Jump to message
                      </button>
                      <button
                        type="button"
                        onClick={() => setForwardModalMessage(item)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Send to Employee DM</span>
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Forward Important File / Chat to Employee Modal */}
      {forwardModalMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-slate-900">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-600 text-white">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Send Important File / Chat to Employee
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Forward with E2EE priority badge to a personal 1-on-1 message
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForwardModalMessage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 max-h-[75dvh] overflow-y-auto">
              {/* Preview of what is being forwarded */}
              <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                  <span>
                    {forwardModalMessage.hasFile
                      ? `File: ${forwardModalMessage.fileAttachment?.name}`
                      : 'Important Chat Message'}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 truncate">
                  {forwardModalMessage.plaintext}
                </p>
              </div>

              {/* Save to Personal Vault */}
              <button
                type="button"
                disabled={isForwarding}
                onClick={() => handleForwardToTarget(forwardModalMessage, 'vault')}
                className="w-full p-3 rounded-xl bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-200 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                    <Bookmark className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Personal Vault & Saved Files</p>
                    <p className="text-[10px] text-slate-500">Save a copy in your private vault</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold">
                  Save to Vault
                </span>
              </button>

              {/* Existing Employees List */}
              {teamMembers.filter((m) => m.id !== currentUser?.uid).length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Send to Employee Direct Message
                  </span>
                  {teamMembers
                    .filter((m) => m.id !== currentUser?.uid)
                    .map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        disabled={isForwarding}
                        onClick={() => handleForwardToTarget(forwardModalMessage, emp)}
                        className="w-full p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-300 flex items-center justify-between gap-2 text-left transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-800 shrink-0">
                            {emp.displayName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {emp.displayName}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{emp.email}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold shrink-0">
                          Send DM
                        </span>
                      </button>
                    ))}
                </div>
              )}

              {/* Quick Send to Any Employee by Name/Email */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!quickForwardName.trim()) return;
                  const emp = await addEmployeeContact(
                    quickForwardName.trim(),
                    quickForwardEmail.trim() ||
                      `${quickForwardName.trim().toLowerCase().replace(/[^a-z0-9]/g, '.')}@teampulse.work`,
                    'Team Employee',
                    'Operations'
                  );
                  setQuickForwardName('');
                  setQuickForwardEmail('');
                  await handleForwardToTarget(forwardModalMessage, emp);
                }}
                className="pt-2 border-t border-slate-200 space-y-2"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Or Message New Employee Directly
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={quickForwardName}
                    onChange={(e) => setQuickForwardName(e.target.value)}
                    placeholder="Employee name..."
                    className="px-3 py-1.5 text-xs rounded-xl bg-white border border-slate-300 text-slate-900"
                  />
                  <input
                    type="email"
                    value={quickForwardEmail}
                    onChange={(e) => setQuickForwardEmail(e.target.value)}
                    placeholder="Email (optional)..."
                    className="px-3 py-1.5 text-xs rounded-xl bg-white border border-slate-300 text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isForwarding}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isForwarding ? 'Sending...' : 'Add Employee & Send Important DM'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Poll Creation Modal */}
      <CreatePollModal
        isOpen={isCreatePollOpen}
        onClose={() => setIsCreatePollOpen(false)}
        onCreatePoll={handleCreatePoll}
      />
    </main>
  );
};

