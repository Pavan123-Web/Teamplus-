import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  signInAnonymously,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  getDocs,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase/config';
import { PresenceStatus, UserProfile } from '../types';
import { notificationService } from '../services/notifications';
import {
  WORKSPACE_YOU_PHOTO_URL,
  WORKSPACE_YOU_DISPLAY_NAME,
  WORKSPACE_YOU_DEFAULT_ID,
  WORKSPACE_YOU_EMAIL,
  isWorkspaceYouMember,
  isRemovedWorkspaceMember,
  normalizeWorkspaceMemberProfile,
} from '../utils/workspaceMember';

function buildInitialsSvgDataUri(label: string): string {
  const clean = (label || 'TM').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="36" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface AuthContextValue {
  currentUser: User | null;
  userProfile: UserProfile | null;
  teamMembers: UserProfile[];
  loading: boolean;
  presenceStatus: PresenceStatus;
  customStatus: string;
  updatePresence: (status: PresenceStatus, customNote?: string) => Promise<void>;
  removeProfilePhoto: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  signInWithWorkspaceProfile: (displayName: string, email: string) => Promise<boolean>;
  addEmployeeContact: (
    displayName: string,
    email: string,
    role?: string,
    department?: string,
    photoURL?: string
  ) => Promise<UserProfile>;
  removeTeamMember: (memberId: string) => Promise<void>;
  syncGoogleProfile: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const WORKSPACE_SESSION_KEY = 'teampulse_workspace_session_v1';

function buildSyntheticUser(session: {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  isAnonymous?: boolean;
}): User {
  return {
    uid: session.uid,
    email: session.email,
    displayName: session.displayName,
    photoURL: session.photoURL,
    emailVerified: !session.isAnonymous,
    isAnonymous: Boolean(session.isAnonymous),
    metadata: {},
    providerData: session.isAnonymous
      ? []
      : [
          {
            providerId: 'google.com',
            uid: session.uid,
            displayName: session.displayName,
            email: session.email,
            phoneNumber: null,
            photoURL: session.photoURL,
          },
        ],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => '',
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => session,
    phoneNumber: null,
    providerId: 'firebase',
  } as unknown as User;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [teamMembers, setTeamMembers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [presenceStatus, setPresenceStatus] = useState<PresenceStatus>('available');
  const [customStatus, setCustomStatus] = useState<string>('');

  const previousStatusMap = useRef<Map<string, PresenceStatus>>(new Map());

  const syncUserToFirestoreAndBackend = useCallback(
    async (
      user: User,
      forceOverwriteFromGoogle = false,
      previousAnonUid?: string | null
    ): Promise<UserProfile | null> => {
      const userRef = doc(db, 'users', user.uid);
      try {
        if (user.isAnonymous || isRemovedWorkspaceMember(user)) {
          deleteDoc(userRef).catch(() => {});
          const guestProfile: UserProfile = {
            id: user.uid,
            email: user.email || 'guest@teampulse.local',
            displayName: user.displayName || 'Guest',
            photoURL: user.photoURL || '',
            bio: '',
            status: 'available',
            customStatus: 'Active on TeamPulse',
            lastSeen: new Date(),
            updatedAt: new Date(),
          };
          setUserProfile(guestProfile);
          return guestProfile;
        }

        const googleProviderProfile = user.providerData?.find(
          (p) => p?.providerId === 'google.com'
        );
        const authEmail =
          user.email || googleProviderProfile?.email || 'user@team.internal';
        const authDisplayName =
          user.displayName ||
          googleProviderProfile?.displayName ||
          (authEmail !== 'user@team.internal' ? authEmail.split('@')[0] : '');
        const authPhotoURL =
          user.photoURL || googleProviderProfile?.photoURL || '';

        let existingData: Partial<UserProfile> | null = null;
        try {
          const snap = await getDoc(userRef);
          existingData = snap.exists() ? (snap.data() as Partial<UserProfile>) : null;
        } catch {
          existingData = null;
        }

        const isDefaultName =
          !existingData?.displayName ||
          existingData.displayName === 'Team Member' ||
          existingData.displayName === 'Family Member' ||
          existingData.displayName === 'You (Workspace Member)' ||
          existingData.displayName === 'You' ||
          existingData.displayName === 'user';

        const isPlaceholderPhoto =
          !existingData?.photoURL ||
          existingData.photoURL.includes('api.dicebear.com') ||
          existingData.photoURL.startsWith('data:image/svg+xml');

        const resolvedDisplayName =
          forceOverwriteFromGoogle && authDisplayName
            ? authDisplayName
            : !isDefaultName && existingData?.displayName
            ? existingData.displayName
            : authDisplayName || 'Team Member';

        const resolvedPhotoURL =
          forceOverwriteFromGoogle && authPhotoURL
            ? authPhotoURL
            : !isPlaceholderPhoto && existingData?.photoURL
            ? existingData.photoURL
            : authPhotoURL && !authPhotoURL.includes('api.dicebear.com')
            ? authPhotoURL
            : buildInitialsSvgDataUri(resolvedDisplayName || authEmail || 'TM');

        const resolvedEmail =
          authEmail !== 'user@team.internal'
            ? authEmail
            : existingData?.email || 'user@team.internal';

        const resolvedStatus: PresenceStatus =
          existingData?.status === 'busy' ? 'busy' : 'available';
        const resolvedCustomStatus =
          existingData?.customStatus || 'Active on TeamPulse ✨';

        const profilePayload: Record<string, any> = {
          id: user.uid,
          email: resolvedEmail.slice(0, 150),
          displayName: resolvedDisplayName.slice(0, 100),
          photoURL: resolvedPhotoURL,
          status: resolvedStatus,
          customStatus: resolvedCustomStatus.slice(0, 120),
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (existingData?.bio) {
          profilePayload.bio = existingData.bio.slice(0, 500);
        }

        const immediateProfile: UserProfile = {
          id: user.uid,
          email: profilePayload.email,
          displayName: profilePayload.displayName,
          photoURL: profilePayload.photoURL,
          bio: existingData?.bio || '',
          status: resolvedStatus,
          customStatus: profilePayload.customStatus,
          lastSeen: new Date(),
          updatedAt: new Date(),
        };
        setUserProfile(immediateProfile);

        await setDoc(userRef, profilePayload, { merge: true }).catch(() => {});

        // Migrate any previous anonymous session DM channels and clean up ghost anonymous user doc
        if (previousAnonUid && previousAnonUid !== user.uid) {
          try {
            const channelsSnap = await getDocs(collection(db, 'channels'));
            for (const chDoc of channelsSnap.docs) {
              const chData = chDoc.data();
              if (
                Array.isArray(chData.members) &&
                chData.members.includes(previousAnonUid) &&
                !chData.members.includes(user.uid)
              ) {
                const updatedMembers = Array.from(
                  new Set([...chData.members, user.uid])
                );
                await updateDoc(doc(db, 'channels', chDoc.id), {
                  members: updatedMembers,
                }).catch(() => {});
              }
            }
            await deleteDoc(doc(db, 'users', previousAnonUid)).catch(() => {});
          } catch {
            // Non-blocking migration
          }
        }

        // Sync authenticated user with backend PostgreSQL database
        if (!user.isAnonymous && resolvedEmail && resolvedEmail !== 'user@team.internal') {
          try {
            const idToken = await user.getIdToken().catch(() => '');
            await fetch('/api/users/sync', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
              },
              body: JSON.stringify({
                uid: user.uid,
                email: resolvedEmail,
                displayName: profilePayload.displayName,
                photoUrl: profilePayload.photoURL || '',
              }),
            });
          } catch {
            // Non-blocking backend sync
          }
        }

        return immediateProfile;
      } catch {
        return null;
      }
    },
    []
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        let prevAnonUid: string | null = null;
        try {
          prevAnonUid = localStorage.getItem('teampulse_last_anon_uid');
          if (user.isAnonymous) {
            localStorage.setItem('teampulse_last_anon_uid', user.uid);
          } else if (prevAnonUid && prevAnonUid !== user.uid) {
            localStorage.removeItem('teampulse_last_anon_uid');
          }
        } catch {}

        await syncUserToFirestoreAndBackend(user, false, prevAnonUid);
        setLoading(false);
      } else {
        try {
          const savedSessionRaw = localStorage.getItem(WORKSPACE_SESSION_KEY);
          if (savedSessionRaw) {
            const parsed = JSON.parse(savedSessionRaw);
            if (isRemovedWorkspaceMember(parsed)) {
              localStorage.removeItem(WORKSPACE_SESSION_KEY);
            } else if (parsed?.uid && parsed?.email) {
              const resolvedName = String(parsed.displayName || parsed.email.split('@')[0]);
              const resolvedPhoto =
                parsed.photoURL && !String(parsed.photoURL).includes('api.dicebear.com')
                  ? String(parsed.photoURL)
                  : buildInitialsSvgDataUri(resolvedName || parsed.email);
              const syntheticUser = buildSyntheticUser({
                uid: String(parsed.uid),
                email: String(parsed.email),
                displayName: resolvedName,
                photoURL: resolvedPhoto,
                isAnonymous: Boolean(parsed.isAnonymous),
              });
              setCurrentUser(syntheticUser);
              await syncUserToFirestoreAndBackend(syntheticUser, false, null);
              setLoading(false);
              return;
            }
          }
        } catch {
          // ignore storage errors
        }

        // Remove any legacy "You" or "Sarah Chen" records from Firestore on startup
        deleteDoc(doc(db, 'users', WORKSPACE_YOU_DEFAULT_ID)).catch(() => {});
        deleteDoc(doc(db, 'users', 'emp_sarah_chen_teampulse_work')).catch(() => {});

        const fallbackUser = buildSyntheticUser({
          uid: 'guest_session_local',
          email: 'guest@teampulse.local',
          displayName: 'Guest',
          photoURL: '',
          isAnonymous: true,
        });
        setCurrentUser(fallbackUser);
        await syncUserToFirestoreAndBackend(fallbackUser, false, null);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncUserToFirestoreAndBackend]);

  // Listen to current user profile real-time
  useEffect(() => {
    if (!currentUser || currentUser.isAnonymous || isRemovedWorkspaceMember(currentUser)) return;
    const userRef = doc(db, 'users', currentUser.uid);

    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const rawData = snapshot.data() as UserProfile;
          if (isRemovedWorkspaceMember(rawData)) {
            deleteDoc(userRef).catch(() => {});
            return;
          }
          const data = normalizeWorkspaceMemberProfile({
            ...rawData,
            id: rawData.id || snapshot.id,
          });
          setUserProfile(data);
          if (data.status) setPresenceStatus(data.status);
          if (data.customStatus) setCustomStatus(data.customStatus);
        }
      },
      () => {
        // Handled silently
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  // Listen to all team members real-time for presence & last seen updates
  useEffect(() => {
    if (!currentUser) return;
    const usersCol = collection(db, 'users');

    const statusPriority: Record<string, number> = {
      available: 0,
      busy: 1,
      away: 2,
      afk: 3,
    };

    const getMillis = (ts: any): number => {
      if (!ts) return 0;
      if (typeof ts.toMillis === 'function') return ts.toMillis();
      if (ts.seconds) return ts.seconds * 1000;
      if (ts instanceof Date) return ts.getTime();
      if (typeof ts === 'number') return ts;
      return 0;
    };

    const unsubscribe = onSnapshot(
      usersCol,
      (snapshot) => {
        const rawMembers: UserProfile[] = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as UserProfile;
          const docId = raw.id || docSnap.id;

          // Actively delete and exclude "You", "You (Workspace Member)", "Sarah Chen", and anonymous guests
          if (
            isRemovedWorkspaceMember({
              id: docId,
              uid: docSnap.id,
              displayName: raw.displayName,
              email: raw.email,
            }) ||
            (raw.email === 'user@team.internal' &&
              (raw.displayName === 'Team Member' || raw.displayName === 'Guest')) ||
            raw.email === 'guest@teampulse.local'
          ) {
            deleteDoc(doc(db, 'users', docSnap.id)).catch(() => {});
            return;
          }

          const normalized = normalizeWorkspaceMemberProfile({
            ...raw,
            id: docId,
          });
          rawMembers.push(normalized);
        });

        // Deduplicate members that share the same verified email
        const dedupedByKey = new Map<string, UserProfile>();
        for (const m of rawMembers) {
          if (isRemovedWorkspaceMember(m)) continue;
          const emailKey =
            m.email && m.email !== 'user@team.internal'
              ? `email:${m.email.toLowerCase()}`
              : `id:${m.id}`;

          const existing = dedupedByKey.get(emailKey);
          if (!existing) {
            dedupedByKey.set(emailKey, m);
          } else {
            // Prefer currentUser.uid first, otherwise prefer the most recently active document
            if (m.id === currentUser.uid) {
              dedupedByKey.set(emailKey, m);
            } else if (
              existing.id !== currentUser.uid &&
              getMillis(m.lastSeen) > getMillis(existing.lastSeen)
            ) {
              dedupedByKey.set(emailKey, m);
            }
          }
        }

        const members = Array.from(dedupedByKey.values()).filter(
          (m) => !isRemovedWorkspaceMember(m)
        );

        for (const data of members) {
          if (data.id !== currentUser.uid) {
            const oldStatus = previousStatusMap.current.get(data.id);
            if (oldStatus && oldStatus !== data.status) {
              notificationService.notifyPresence(
                data.displayName,
                data.status,
                data.photoURL
              );
            }
            previousStatusMap.current.set(data.id, data.status);
          }
        }

        // Sort: current user first, then by status, then by most recently active
        members.sort((a, b) => {
          if (a.id === currentUser.uid) return -1;
          if (b.id === currentUser.uid) return 1;
          const pA = statusPriority[a.status] ?? 4;
          const pB = statusPriority[b.status] ?? 4;
          if (pA !== pB) return pA - pB;
          return getMillis(b.lastSeen) - getMillis(a.lastSeen);
        });

        setTeamMembers(members);
      },
      () => {
        // Handled silently
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  // AFK (Away From Keyboard) Auto-Detection State & Refs
  const isAutoAfkRef = useRef<boolean>(false);
  const previousStatusRef = useRef<PresenceStatus>('available');
  const lastActivityTimestampRef = useRef<number>(Date.now());
  const isWindowFocusedRef = useRef<boolean>(true);
  const unfocusTimeoutRef = useRef<number | null>(null);
  const presenceStatusRef = useRef<PresenceStatus>(presenceStatus);

  useEffect(() => {
    presenceStatusRef.current = presenceStatus;
    if (presenceStatus !== 'afk' && !isAutoAfkRef.current) {
      previousStatusRef.current = presenceStatus;
    }
  }, [presenceStatus]);

  // Update presence status in Firestore (Available / Away / Busy / AFK)
  const updatePresence = useCallback(
    async (status: PresenceStatus, customNote?: string, isAutomaticAfk = false) => {
      setPresenceStatus(status);
      presenceStatusRef.current = status;
      if (customNote !== undefined) setCustomStatus(customNote);

      if (!isAutomaticAfk) {
        isAutoAfkRef.current = false;
        if (status !== 'afk') {
          previousStatusRef.current = status;
        }
      }

      if (currentUser && !currentUser.isAnonymous && !isRemovedWorkspaceMember(currentUser)) {
        const userRef = doc(db, 'users', currentUser.uid);
        try {
          const updates: Record<string, any> = {
            id: currentUser.uid,
            email: (userProfile?.email || currentUser.email || 'user@team.internal').slice(0, 150),
            displayName: (userProfile?.displayName || currentUser.displayName || 'Team Member').slice(0, 100),
            status,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (customNote !== undefined) {
            updates.customStatus = customNote.slice(0, 120);
          }
          await setDoc(userRef, updates, { merge: true });
        } catch {
          // Handled gracefully
        }
      }
    },
    [currentUser, userProfile]
  );

  // AFK detection: Window focus changes & user inactivity monitoring
  useEffect(() => {
    if (!currentUser) return;

    const heartbeatInterval = setInterval(async () => {
      if (
        document.visibilityState === 'visible' &&
        !currentUser.isAnonymous &&
        !isRemovedWorkspaceMember(currentUser)
      ) {
        const userRef = doc(db, 'users', currentUser.uid);
        try {
          await setDoc(
            userRef,
            {
              id: currentUser.uid,
              email: (userProfile?.email || currentUser.email || 'user@team.internal').slice(0, 150),
              displayName: (userProfile?.displayName || currentUser.displayName || 'Team Member').slice(0, 100),
              status: presenceStatusRef.current || 'available',
              lastSeen: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // ignore transient heartbeat error
        }
      }
    }, 45000);

    const handleUserActivity = () => {
      lastActivityTimestampRef.current = Date.now();

      if (isAutoAfkRef.current) {
        isAutoAfkRef.current = false;
        const restoredStatus =
          previousStatusRef.current === 'afk'
            ? 'available'
            : previousStatusRef.current || 'available';
        updatePresence(restoredStatus, 'Active now', false).catch(() => {});
        notificationService.notifyDirect(
          'Welcome back! 👋',
          'Your status has been restored to Active.'
        );
      }
    };

    const handleWindowBlur = () => {
      isWindowFocusedRef.current = false;
      if (unfocusTimeoutRef.current) clearTimeout(unfocusTimeoutRef.current);

      unfocusTimeoutRef.current = window.setTimeout(() => {
        if (
          !isWindowFocusedRef.current &&
          presenceStatusRef.current !== 'afk' &&
          presenceStatusRef.current !== 'busy'
        ) {
          previousStatusRef.current = presenceStatusRef.current;
          isAutoAfkRef.current = true;
          updatePresence('afk', 'Away from keyboard (AFK)', true).catch(() => {});
        }
      }, 25000);
    };

    const handleWindowFocus = () => {
      isWindowFocusedRef.current = true;
      if (unfocusTimeoutRef.current) {
        clearTimeout(unfocusTimeoutRef.current);
        unfocusTimeoutRef.current = null;
      }
      handleUserActivity();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        isWindowFocusedRef.current = false;
        if (unfocusTimeoutRef.current) clearTimeout(unfocusTimeoutRef.current);

        unfocusTimeoutRef.current = window.setTimeout(() => {
          if (
            document.visibilityState === 'hidden' &&
            presenceStatusRef.current !== 'afk' &&
            presenceStatusRef.current !== 'busy'
          ) {
            previousStatusRef.current = presenceStatusRef.current;
            isAutoAfkRef.current = true;
            updatePresence('afk', 'Away from keyboard (AFK)', true).catch(() => {});
          }
        }, 25000);
      } else {
        isWindowFocusedRef.current = true;
        if (unfocusTimeoutRef.current) {
          clearTimeout(unfocusTimeoutRef.current);
          unfocusTimeoutRef.current = null;
        }
        handleUserActivity();
      }
    };

    const inactivityInterval = setInterval(() => {
      if (isWindowFocusedRef.current && document.visibilityState === 'visible') {
        const idleDuration = Date.now() - lastActivityTimestampRef.current;
        if (idleDuration >= 60000) {
          if (
            presenceStatusRef.current !== 'afk' &&
            presenceStatusRef.current !== 'busy'
          ) {
            previousStatusRef.current = presenceStatusRef.current;
            isAutoAfkRef.current = true;
            updatePresence('afk', 'Away from keyboard (AFK)', true).catch(() => {});
          }
        }
      }
    }, 5000);

    const activityEvents = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'wheel',
    ];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(heartbeatInterval);
      clearInterval(inactivityInterval);
      if (unfocusTimeoutRef.current) clearTimeout(unfocusTimeoutRef.current);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser, updatePresence]);

  // Remove profile photo completely from Firestore and Auth profile
  const removeProfilePhoto = useCallback(async () => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);
    try {
      await updateDoc(userRef, {
        photoURL: '',
        updatedAt: serverTimestamp(),
      });
      await updateProfile(currentUser, { photoURL: '' }).catch(() => {});
      setUserProfile((prev) => (prev ? { ...prev, photoURL: '' } : null));
      notificationService.notifyDirect(
        'Photo Removed',
        'Your uploaded profile photo has been successfully removed.'
      );
    } catch (err) {
      console.error('Failed to remove photo:', err);
      handleFirestoreError(err, OperationType.UPDATE, userRef.path);
    }
  }, [currentUser]);

  // Sign in with Google Popup and immediately synchronize profile
  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    try {
      const prevAnonUid = auth.currentUser?.isAnonymous ? auth.currentUser.uid : null;
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        try {
          localStorage.removeItem(WORKSPACE_SESSION_KEY);
        } catch {}
        setCurrentUser(cred.user);
        await syncUserToFirestoreAndBackend(cred.user, true, prevAnonUid);
        notificationService.notifyDirect(
          'Google Sign-In Synced',
          `Welcome ${
            cred.user.displayName || cred.user.email || 'back'
          }! Your Google profile, team chats, files, call history, and live presence are synced across all your devices.`
        );
      }
      return true;
    } catch (err: any) {
      const isPopupDismissed =
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request' ||
        err?.message?.includes('popup-closed-by-user') ||
        err?.message?.includes('cancelled-popup-request');

      if (isPopupDismissed) {
        return false;
      }
      throw err;
    }
  }, [syncUserToFirestoreAndBackend]);

  // Direct Workspace Profile Sign-In fallback (used when custom/published domain is not yet in Firebase Authorized Domains)
  const signInWithWorkspaceProfile = useCallback(
    async (displayNameInput: string, emailInput: string): Promise<boolean> => {
      const cleanEmail = emailInput.trim().toLowerCase();
      const cleanName =
        displayNameInput.trim() ||
        (cleanEmail.includes('@') ? cleanEmail.split('@')[0] : 'Team Member');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }

      const sanitizedSlug = cleanEmail.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const uid = `ws_${sanitizedSlug}`;
      const photoURL = buildInitialsSvgDataUri(cleanName);

      const sessionObj = {
        uid,
        email: cleanEmail,
        displayName: cleanName,
        photoURL,
      };
      try {
        localStorage.setItem(WORKSPACE_SESSION_KEY, JSON.stringify(sessionObj));
      } catch {}

      const syntheticUser = buildSyntheticUser(sessionObj);
      setCurrentUser(syntheticUser);
      await syncUserToFirestoreAndBackend(syntheticUser, true, null);
      notificationService.notifyDirect(
        'Workspace Account Synced',
        `Welcome ${cleanName}! Your profile, encrypted chats, call history, and live presence are active across devices.`
      );
      return true;
    },
    [syncUserToFirestoreAndBackend]
  );

  // One-click Google Profile Sync (uses active Google session or opens Google Sign-In if anonymous)
  const syncGoogleProfile = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      return await signInWithGoogle();
    }
    await auth.currentUser.reload().catch(() => {});
    const refreshedUser = auth.currentUser;
    if (refreshedUser) {
      const synced = await syncUserToFirestoreAndBackend(refreshedUser, true, null);
      if (synced) {
        notificationService.notifyDirect(
          'Google Profile Synced',
          `Synced name & avatar for ${synced.displayName} (${synced.email}).`
        );
        return true;
      }
    }
    return false;
  }, [signInWithGoogle, syncUserToFirestoreAndBackend]);

  // Add or update an employee in the workspace directory for personal messaging, voice notes & file sharing
  const addEmployeeContact = useCallback(
    async (
      displayNameInput: string,
      emailInput: string,
      roleInput?: string,
      departmentInput?: string,
      photoURLInput?: string
    ): Promise<UserProfile> => {
      const cleanName = displayNameInput.trim() || 'Workspace Member';
      const cleanEmail =
        emailInput.trim().toLowerCase() ||
        `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@company.com`;
      const sanitizedSlug = cleanEmail.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const empId = `emp_${sanitizedSlug}`;
      const photoURL = photoURLInput || buildInitialsSvgDataUri(cleanName);

      const roleText = roleInput?.trim() || 'Team Employee';
      const deptText = departmentInput?.trim() || 'Operations';
      const customNote = `${roleText} • Chat, Voice & File Share Ready`;

      const newEmployee: UserProfile = {
        id: empId,
        email: cleanEmail.slice(0, 150),
        displayName: cleanName.slice(0, 100),
        photoURL,
        role: roleText.slice(0, 100),
        department: deptText.slice(0, 100),
        bio: `${roleText} (${deptText}) • Full E2EE Chat, Voice Message & File Sharing enabled`,
        status: 'available',
        customStatus: customNote.slice(0, 120),
        lastSeen: new Date(),
        updatedAt: new Date(),
      };

      setTeamMembers((prev) => {
        const filtered = prev.filter(
          (m) => m.id !== empId && m.email.toLowerCase() !== cleanEmail
        );
        return [...filtered, newEmployee];
      });

      try {
        const empRef = doc(db, 'users', empId);
        await setDoc(
          empRef,
          {
            id: empId,
            email: newEmployee.email,
            displayName: newEmployee.displayName,
            photoURL: newEmployee.photoURL,
            role: newEmployee.role,
            department: newEmployee.department,
            bio: newEmployee.bio,
            status: 'available',
            customStatus: newEmployee.customStatus,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Non-blocking if offline
      }

      return newEmployee;
    },
    []
  );

  // Remove a team member from the workspace directory and clean up their user doc
  const removeTeamMember = useCallback(async (memberId: string) => {
    setTeamMembers((prev) => prev.filter((m) => m.id !== memberId));
    try {
      await deleteDoc(doc(db, 'users', memberId));
    } catch {
      // Non-blocking
    }
  }, []);

  // Sign out
  const signOut = async () => {
    try {
      localStorage.removeItem(WORKSPACE_SESSION_KEY);
    } catch {}
    if (currentUser && !currentUser.isAnonymous && !isRemovedWorkspaceMember(currentUser)) {
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        await setDoc(
          userRef,
          {
            id: currentUser.uid,
            email: (userProfile?.email || currentUser.email || 'user@team.internal').slice(0, 150),
            displayName: (userProfile?.displayName || currentUser.displayName || 'Team Member').slice(0, 100),
            status: 'away',
            lastSeen: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // ignore
      }
    }
    setCurrentUser(null);
    setUserProfile(null);
    await firebaseSignOut(auth).catch(() => {});
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        teamMembers,
        loading,
        presenceStatus,
        customStatus,
        updatePresence,
        removeProfilePhoto,
        signInWithGoogle,
        signInWithWorkspaceProfile,
        addEmployeeContact,
        removeTeamMember,
        syncGoogleProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
