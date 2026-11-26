export type PresenceStatus = 'available' | 'away' | 'busy' | 'afk';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  role?: string;
  department?: string;
  status: PresenceStatus;
  customStatus?: string;
  lastSeen: any;
  updatedAt?: any;
}

export interface Channel {
  id: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: any;
  isDirect: boolean;
  members?: string[];
  lastMessageSnippet?: string;
  lastMessageTime?: any;
  dmPartnerId?: string;
  dmPartnerName?: string;
  dmPartnerPhoto?: string;
}

export interface FileAttachment {
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
  isImportant?: boolean;
  importantLabel?: string;
}

export interface VoiceMessagePayload {
  audioDataUrl: string;
  duration: number; // in seconds
  mimeType?: string;
}

export interface ReplyToPayload {
  id: string;
  senderName: string;
  senderId: string;
  textSnippet: string;
  hasFile?: boolean;
  hasVoice?: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[]; // List of user IDs who voted for this option
}

export interface PollPayload {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
  isClosed?: boolean;
  totalVotes?: number;
  createdBy?: string;
  createdAt?: any;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  encryptedText: string;
  iv: string;
  plaintext?: string;
  hasFile?: boolean;
  fileAttachment?: FileAttachment;
  hasVoice?: boolean;
  voiceDuration?: number;
  voiceMessage?: VoiceMessagePayload;
  reactions?: Record<string, string[]>;
  replyTo?: ReplyToPayload;
  type?: 'text' | 'file' | 'voice' | 'poll';
  poll?: PollPayload;
  isImportant?: boolean;
  importantLabel?: string;
  isUndecryptable?: boolean;
  createdAt: any;
}

export type CallType = 'video' | 'voice';
export type CallStatus = 'ringing' | 'connected' | 'ended' | 'rejected';
export type CallLogStatus = 'completed' | 'missed' | 'rejected';

export interface CallLog {
  id: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  receiverId: string;
  receiverName: string;
  receiverPhoto?: string;
  type: CallType;
  status: CallLogStatus;
  duration: number; // in seconds
  timestamp: any;
}

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  receiverId: string;
  channelId?: string;
  type: CallType;
  status: CallStatus;
  offer?: any;
  answer?: any;
  createdAt: any;
  updatedAt?: any;
}

export interface NotificationPreferences {
  soundEnabled: boolean;
  desktopNotifications: boolean;
  callAlerts: boolean;
  messageAlerts: boolean;
  presenceAlerts: boolean;
  doNotDisturb: boolean;
}

export interface InAppNotification {
  id: string;
  type: 'call' | 'message' | 'presence' | 'system';
  title: string;
  body: string;
  timestamp: number;
  avatar?: string;
  callId?: string;
  channelId?: string;
  channelName?: string;
  isDirect?: boolean;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  channelId: string;
  channelName: string;
  isDirect?: boolean;
  snippet: string;
  read?: boolean;
  createdAt: any;
}

export type SearchCategory = 'all' | 'messages' | 'channels' | 'team';

export interface MessageSearchResult {
  type: 'message';
  id: string;
  channelId: string;
  channelName: string;
  isDirect: boolean;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  timestamp: any;
  hasFile?: boolean;
  fileName?: string;
}

export interface ChannelSearchResult {
  type: 'channel';
  id: string;
  name: string;
  description?: string;
  isDirect: boolean;
  lastMessageSnippet?: string;
  dmPartnerId?: string;
  dmPartnerName?: string;
  dmPartnerPhoto?: string;
}

export interface TeammateSearchResult {
  type: 'teammate';
  id: string;
  displayName: string;
  email: string;
  status: PresenceStatus;
  customStatus?: string;
  photoURL?: string;
  lastSeen?: any;
}

export interface GlobalSearchResults {
  messages: MessageSearchResult[];
  channels: ChannelSearchResult[];
  team: TeammateSearchResult[];
  totalCount: number;
}

export interface TypingUser {
  userId: string;
  userName: string;
  userPhoto?: string;
  channelId?: string;
  updatedAt: any;
}
