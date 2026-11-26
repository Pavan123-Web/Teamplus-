import { collection, query as firestoreQuery, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  Channel,
  UserProfile,
  ChatMessage,
  GlobalSearchResults,
  MessageSearchResult,
  ChannelSearchResult,
  TeammateSearchResult,
} from '../types';
import { decryptText, getChannelCandidatePassphrases } from './crypto';
import { getDirectPassphrase } from './directMessages';

export interface CachedMessage {
  id: string;
  channelId: string;
  channelName: string;
  isDirect: boolean;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  plaintext: string;
  createdAt: any;
  hasFile?: boolean;
  fileName?: string;
}

interface CacheEntry {
  messages: CachedMessage[];
  fetchedAt: number;
}

// In-memory cache for decrypted messages to guarantee instantaneous search keystroke response
const channelMessagesCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000; // 1 minute TTL

/**
 * Register or update a decrypted message in cache (called when new messages arrive live)
 */
export function recordMessageInSearchCache(channelId: string, message: CachedMessage): void {
  const existing = channelMessagesCache.get(channelId);
  if (existing) {
    const list = existing.messages;
    const idx = list.findIndex((m) => m.id === message.id);
    if (idx >= 0) {
      list[idx] = message;
    } else {
      list.unshift(message);
    }
  } else {
    channelMessagesCache.set(channelId, {
      messages: [message],
      fetchedAt: Date.now(),
    });
  }
}

/**
 * Fetch and decrypt recent messages from a channel if not cached
 */
export async function getDecryptedMessagesForChannel(
  channel: Channel,
  currentUserId: string,
  defaultPassphrase: string,
  forceRefresh = false
): Promise<CachedMessage[]> {
  const cacheKey = channel.id;
  const cached = channelMessagesCache.get(cacheKey);

  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.messages;
  }

  // Determine appropriate E2EE passphrase with candidate fallbacks
  const { primary, fallbacks } = getChannelCandidatePassphrases(
    channel,
    currentUserId,
    defaultPassphrase
  );

  try {
    const messagesCol = collection(db, 'channels', channel.id, 'messages');
    const q = firestoreQuery(messagesCol, orderBy('createdAt', 'desc'), limit(50));
    const snapshot = await getDocs(q);

    const decryptedList: CachedMessage[] = [];
    for (const docSnap of snapshot.docs) {
      const raw = docSnap.data() as ChatMessage;
      raw.id = docSnap.id;

      let plaintext = '';
      try {
        plaintext = await decryptText(raw.encryptedText, raw.iv, primary, fallbacks, {
          channelId: channel.id,
          senderId: raw.senderId,
        });
      } catch {
        plaintext = '[Encrypted message]';
      }

      decryptedList.push({
        id: raw.id,
        channelId: channel.id,
        channelName: channel.name,
        isDirect: Boolean(channel.isDirect),
        senderId: raw.senderId,
        senderName: raw.senderName,
        senderPhoto: raw.senderPhoto,
        plaintext,
        createdAt: raw.createdAt,
        hasFile: raw.hasFile,
        fileName: raw.fileAttachment?.name,
      });
    }

    channelMessagesCache.set(cacheKey, {
      messages: decryptedList,
      fetchedAt: Date.now(),
    });

    return decryptedList;
  } catch (err) {
    console.warn(`Could not fetch messages for channel ${channel.id}:`, err);
    return cached ? cached.messages : [];
  }
}

/**
 * Execute global search across:
 * 1. Specific Messages (content, sender, files)
 * 2. Channels (group channels, personal DMs, topics)
 * 3. Team Members (name, email, status note)
 */
export async function performGlobalSearch({
  queryText,
  channels,
  teamMembers,
  currentUserId,
  defaultPassphrase,
}: {
  queryText: string;
  channels: Channel[];
  teamMembers: UserProfile[];
  currentUserId: string;
  defaultPassphrase: string;
}): Promise<GlobalSearchResults> {
  const cleanQuery = queryText.trim().toLowerCase();

  if (!cleanQuery) {
    return {
      messages: [],
      channels: [],
      team: [],
      totalCount: 0,
    };
  }

  // 1. Search Channels & Direct Messages
  const matchedChannels: ChannelSearchResult[] = channels
    .filter((ch) => {
      // For private DMs, only include if user is a member
      if (ch.isDirect && ch.members && !ch.members.includes(currentUserId)) {
        return false;
      }

      const matchName = ch.name.toLowerCase().includes(cleanQuery);
      const matchDesc = ch.description?.toLowerCase().includes(cleanQuery);
      const matchSnippet = ch.lastMessageSnippet?.toLowerCase().includes(cleanQuery);
      const matchPartner = ch.dmPartnerName?.toLowerCase().includes(cleanQuery);

      return matchName || matchDesc || matchSnippet || matchPartner;
    })
    .map((ch) => ({
      type: 'channel' as const,
      id: ch.id,
      name: ch.name,
      description: ch.description,
      isDirect: Boolean(ch.isDirect),
      lastMessageSnippet: ch.lastMessageSnippet,
      dmPartnerId: ch.dmPartnerId,
      dmPartnerName: ch.dmPartnerName,
      dmPartnerPhoto: ch.dmPartnerPhoto,
    }));

  // 2. Search Team Members
  const matchedTeammates: TeammateSearchResult[] = teamMembers
    .filter((member) => {
      const matchName = member.displayName.toLowerCase().includes(cleanQuery);
      const matchEmail = member.email.toLowerCase().includes(cleanQuery);
      const matchStatus = member.customStatus?.toLowerCase().includes(cleanQuery);
      const matchPresence = member.status.toLowerCase().includes(cleanQuery);

      return matchName || matchEmail || matchStatus || matchPresence;
    })
    .map((member) => ({
      type: 'teammate' as const,
      id: member.id,
      displayName: member.displayName,
      email: member.email,
      status: member.status,
      customStatus: member.customStatus,
      photoURL: member.photoURL,
      lastSeen: member.lastSeen,
    }));

  // 3. Search Messages Across Accessible Channels
  // Only query channels the current user is a part of
  const accessibleChannels = channels.filter((ch) =>
    !ch.isDirect || (ch.members ? ch.members.includes(currentUserId) : true)
  );

  // Fetch or get from cache concurrently
  const channelMessagesResults = await Promise.all(
    accessibleChannels.map((ch) =>
      getDecryptedMessagesForChannel(ch, currentUserId, defaultPassphrase)
    )
  );

  const matchedMessages: MessageSearchResult[] = [];

  for (let i = 0; i < accessibleChannels.length; i++) {
    const ch = accessibleChannels[i];
    const messages = channelMessagesResults[i] || [];

    for (const msg of messages) {
      const textMatch = msg.plaintext.toLowerCase().includes(cleanQuery);
      const senderMatch = msg.senderName.toLowerCase().includes(cleanQuery);
      const fileMatch = msg.fileName?.toLowerCase().includes(cleanQuery);

      if (textMatch || senderMatch || fileMatch) {
        matchedMessages.push({
          type: 'message',
          id: msg.id,
          channelId: ch.id,
          channelName: ch.name,
          isDirect: Boolean(ch.isDirect),
          senderId: msg.senderId,
          senderName: msg.senderName,
          senderPhoto: msg.senderPhoto,
          text: msg.plaintext,
          timestamp: msg.createdAt,
          hasFile: msg.hasFile,
          fileName: msg.fileName,
        });
      }
    }
  }

  // Sort messages with latest first
  matchedMessages.sort((a, b) => {
    const timeA = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp || 0);
    const timeB = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp || 0);
    return timeB - timeA;
  });

  const totalCount =
    matchedChannels.length + matchedTeammates.length + matchedMessages.length;

  return {
    messages: matchedMessages,
    channels: matchedChannels,
    team: matchedTeammates,
    totalCount,
  };
}
