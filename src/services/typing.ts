import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { TypingUser } from '../types';

class TypingIndicatorService {
  private typingTimeouts = new Map<string, any>();

  /**
   * Broadcast that current user is typing in a channel (debounced auto-clear after 3.5s)
   */
  async notifyTyping(
    channelId: string,
    user: { uid: string; displayName?: string | null; photoURL?: string | null }
  ): Promise<void> {
    if (!channelId || !user?.uid) return;

    const typingDocRef = doc(db, 'channels', channelId, 'typing', user.uid);

    try {
      await setDoc(typingDocRef, {
        userId: user.uid,
        userName: (user.displayName || 'Team Member').slice(0, 100),
        userPhoto: (user.photoURL || '').slice(0, 50000),
        channelId: channelId.slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      // Non-critical background status
      console.warn('Typing status update notice (handled):', err);
    }

    // Reset auto-clear timer
    const key = `${channelId}_${user.uid}`;
    if (this.typingTimeouts.has(key)) {
      clearTimeout(this.typingTimeouts.get(key));
    }

    const timeout = setTimeout(() => {
      this.clearTyping(channelId, user.uid);
      this.typingTimeouts.delete(key);
    }, 4000);

    this.typingTimeouts.set(key, timeout);
  }

  /**
   * Clears the user's active typing state immediately (e.g., when message is sent or input cleared)
   */
  async clearTyping(channelId: string, userId: string): Promise<void> {
    if (!channelId || !userId) return;

    const key = `${channelId}_${userId}`;
    if (this.typingTimeouts.has(key)) {
      clearTimeout(this.typingTimeouts.get(key));
      this.typingTimeouts.delete(key);
    }

    const typingDocRef = doc(db, 'channels', channelId, 'typing', userId);
    try {
      await deleteDoc(typingDocRef);
    } catch (err) {
      // Ignored on cleanup
    }
  }

  /**
   * Subscribes to real-time typing events from other users in the channel
   */
  subscribeToChannelTyping(
    channelId: string,
    currentUserId: string | undefined,
    callback: (activeTypingUsers: TypingUser[]) => void
  ): () => void {
    if (!channelId) {
      callback([]);
      return () => {};
    }

    const typingColRef = collection(db, 'channels', channelId, 'typing');
    let lastUsersMap = new Map<string, TypingUser>();

    const evaluateActiveUsers = () => {
      const now = Date.now();
      const active: TypingUser[] = [];

      lastUsersMap.forEach((data, id) => {
        if (data.userId === currentUserId || id === currentUserId) return;

        let timeMillis = now;
        if (data.updatedAt?.toMillis) {
          timeMillis = data.updatedAt.toMillis();
        } else if (data.updatedAt instanceof Date) {
          timeMillis = (data.updatedAt as Date).getTime();
        }

        if (now - timeMillis < 5000) {
          active.push(data);
        }
      });

      callback(active);
    };

    const unsubscribe = onSnapshot(
      typingColRef,
      (snapshot) => {
        lastUsersMap = new Map<string, TypingUser>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as TypingUser;
          lastUsersMap.set(docSnap.id, {
            ...data,
            userId: data.userId || docSnap.id,
            userName: data.userName || 'Teammate',
          });
        });
        evaluateActiveUsers();
      },
      (err) => {
        console.warn('Typing indicator listener notice (handled):', err);
      }
    );

    const interval = setInterval(evaluateActiveUsers, 1500);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }
}

export const typingService = new TypingIndicatorService();
