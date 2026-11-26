import React, { useState, useEffect, useRef } from 'react';
import {
  Hash,
  Video,
  Phone,
  Plus,
  Users,
  MessageSquare,
  Lock,
  Search,
  Sparkles,
  PhoneCall,
  UserCheck,
  ShieldCheck,
  Clock,
  ArrowRight,
  X,
  Loader2,
  Heart,
  BarChart3,
  TrendingUp,
  LogIn,
  Smartphone,
  MessageSquarePlus,
  Bookmark,
  UserPlus,
  Mic,
  Paperclip,
  User,
  Trash2,
} from 'lucide-react';
import {
  Channel,
  PresenceStatus,
  UserProfile,
  SearchCategory,
  GlobalSearchResults,
} from '../types';
import { PresenceBadge } from './PresenceBadge';
import { formatLastSeen } from '../utils/formatTime';
import { useAuth } from '../context/AuthContext';
import { performGlobalSearch } from '../services/globalSearch';
import { GlobalSearchResultsList } from './GlobalSearchResultsList';
import { ResponsiveImage } from './ResponsiveImage';
import {
  WorkspaceQuickAction,
  isRemovedWorkspaceMember,
} from '../utils/workspaceMember';
import { useLanguage } from '../context/LanguageContext';

interface SidebarProps {
  channels: Channel[];
  selectedChannelId: string;
  onSelectChannel: (channelId: string) => void;
  onSelectTeammate: (member: UserProfile, initialAction?: WorkspaceQuickAction) => void;
  onCreateChannel: (name: string, description: string) => void;
  onStartCall: (
    receiverId: string,
    peerName: string,
    type: 'video' | 'voice',
    peerPhoto?: string
  ) => void;
  onOpenCallLogs?: () => void;
  onOpenCallAnalytics?: () => void;
  onOpenSecurity?: () => void;
  onOpenAuthModal?: () => void;
  onOpenThemePreview?: () => void;
  onViewProfile?: (member: UserProfile) => void;
  onOpenNewPersonalMessage?: () => void;
  onOpenPersonalVault?: () => void;
  activeMobileTab?: 'chats' | 'team' | 'calls' | 'security';
  onSelectMobileTab?: (tab: 'chats' | 'team' | 'calls' | 'security') => void;
  className?: string;
  isMobileDrawer?: boolean;
  passphrase?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  channels,
  selectedChannelId,
  onSelectChannel,
  onSelectTeammate,
  onCreateChannel,
  onStartCall,
  onOpenCallLogs,
  onOpenCallAnalytics,
  onOpenSecurity,
  onOpenAuthModal,
  onOpenThemePreview,
  onViewProfile,
  onOpenNewPersonalMessage,
  onOpenPersonalVault,
  activeMobileTab = 'chats',
  onSelectMobileTab,
  className = '',
  isMobileDrawer = false,
  passphrase = 'TEAM_PLUS_MASTER-KEY_2026',
}) => {
  const {
    teamMembers: rawTeamMembers,
    currentUser,
    userProfile,
    presenceStatus,
    customStatus,
    updatePresence,
    removeTeamMember,
  } = useAuth();
  const { t } = useLanguage();
  const teamMembers = React.useMemo(
    () => rawTeamMembers.filter((m) => !isRemovedWorkspaceMember(m)),
    [rawTeamMembers]
  );

  // Search & Presence Filter state
  const [filterQuery, setFilterQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'away' | 'busy'>('all');
  const [, setPresenceTick] = useState(0);
  const [searchCategory, setSearchCategory] = useState<SearchCategory>('all');
  const [searchResults, setSearchResults] = useState<GlobalSearchResults>({
    messages: [],
    channels: [],
    team: [],
    totalCount: 0,
  });
  const [isSearching, setIsSearching] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Refresh relative "Last seen" times every 15 seconds automatically
  useEffect(() => {
    const interval = setInterval(() => {
      setPresenceTick((t) => t + 1);
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // Global Keyboard Shortcut: Press '/' or 'Ctrl+K' / 'Cmd+K' to focus global search, 'Esc' to clear
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing inside an input or textarea (unless it's our search input and pressing Escape)
      const target = e.target as HTMLElement;
      const isInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.key === 'Escape' && filterQuery) {
        setFilterQuery('');
        searchInputRef.current?.blur();
        return;
      }

      if ((e.key === '/' && !isInput) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filterQuery]);

  // Debounced Global Search Execution
  useEffect(() => {
    const query = filterQuery.trim();
    if (!query) {
      setSearchResults({ messages: [], channels: [], team: [], totalCount: 0 });
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await performGlobalSearch({
          queryText: query,
          channels,
          teamMembers,
          currentUserId: currentUser?.uid || '',
          defaultPassphrase: passphrase,
        });
        setSearchResults(res);
      } catch (err) {
        console.warn('Global search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [filterQuery, channels, teamMembers, currentUser?.uid, passphrase]);

  // Standard channels partition when search is empty
  const groupChannels = channels.filter((c) => !c.isDirect);

  const directChannels = channels.filter(
    (c) =>
      c.isDirect &&
      (c.members ? c.members.includes(currentUser?.uid || '') : true) &&
      !isRemovedWorkspaceMember({
        id: c.dmPartnerId,
        displayName: c.dmPartnerName || c.name,
        name: c.name,
      })
  );

  // Presence status counts across team members
  const availableCount = teamMembers.filter((m) => m.status === 'available').length;
  const awayCount = teamMembers.filter((m) => m.status === 'away' || m.status === 'afk').length;
  const busyCount = teamMembers.filter((m) => m.status === 'busy').length;

  const filteredMembers = teamMembers.filter((member) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'away') return member.status === 'away' || member.status === 'afk';
    return member.status === statusFilter;
  });

  const isSearchActive = filterQuery.trim().length > 0;

  return (
    <aside
      className={`bg-slate-50 border-r border-slate-200 flex flex-col select-none overflow-hidden ${
        isMobileDrawer ? 'w-full h-full' : 'w-72 sm:w-80 h-full shrink-0'
      } ${className}`}
    >
      {/* GLOBAL SEARCH INPUT BAR */}
      <div className="p-2.5 sm:p-3 border-b border-slate-200 shrink-0 bg-white">
        <div className="relative flex items-center">
          <Search
            className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
              isSearchActive ? 'text-indigo-600' : 'text-slate-400'
            }`}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={t('searchPlaceholder', 'Search channels or messages...')}
            className="w-full pl-9 pr-14 py-2 text-base sm:text-xs rounded-xl bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all shadow-2xs"
          />

          {/* Right Action Icons in Input: Spinner, Clear Button, or Shortcut Pill */}
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {isSearching ? (
              <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
            ) : filterQuery ? (
              <button
                onClick={() => {
                  setFilterQuery('');
                  searchInputRef.current?.focus();
                }}
                className="p-1 rounded-lg hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 transition-colors"
                title="Clear search (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[9px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-md">
                /
              </kbd>
            )}
          </div>
        </div>
      </div>

      {/* BODY CONTENT: GLOBAL SEARCH RESULTS VIEW OR REGULAR CHANNELS VIEW */}
      {isSearchActive ? (
        /* Global Search Results View */
        <GlobalSearchResultsList
          results={searchResults}
          query={filterQuery.trim()}
          activeCategory={searchCategory}
          onSelectCategory={setSearchCategory}
          isLoading={isSearching}
          onSelectChannel={(chId) => {
            onSelectChannel(chId);
          }}
          onSelectTeammate={(member) => {
            onSelectTeammate(member);
          }}
          onStartCall={onStartCall}
          teamMembers={teamMembers}
          currentUserId={currentUser?.uid}
        />
      ) : (
        /* Standard Sidebar View */
        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Google Account Multi-Device Sync Card */}
          {(!currentUser || currentUser.isAnonymous) ? (
            <div className="p-3 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-emerald-50/60 border border-indigo-200/90 shadow-2xs">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-bold text-slate-900">Google Account Sync</h4>
                  <p className="text-[10px] text-slate-600 mt-0.5 leading-relaxed">
                    Sign in with Google so your messages, files, calls & presence sync across all your devices.
                  </p>
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="mt-2 w-full py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In with Google</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between gap-2 text-[11px] text-emerald-900">
              <div className="flex items-center gap-1.5 min-w-0">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="font-semibold truncate">
                  Synced as {userProfile?.displayName || currentUser.displayName || currentUser.email}
                </span>
              </div>
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-200/70 text-emerald-800 shrink-0">
                Multi-Device
              </span>
            </div>
          )}

          {/* Team Voice & Video Quick Meeting Card */}
          {(!isMobileDrawer || activeMobileTab === 'calls') && (
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  {t('activeCalls', 'Encrypted Team Room')}
                </span>
                <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                  P2P
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mb-3 leading-relaxed">
                Open peer-to-peer audio or video huddle with your entire active workspace.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onStartCall('team-room', 'Team Room', 'video')}
                  className="py-2.5 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors active:scale-95"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>{t('videoCall', 'Video Huddle')}</span>
                </button>
                <button
                  onClick={() => onStartCall('team-room', 'Team Room', 'voice')}
                  className="py-2.5 px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors active:scale-95"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{t('voiceCall', 'Voice Call')}</span>
                </button>
              </div>

              {onOpenCallLogs && (
                <button
                  onClick={onOpenCallLogs}
                  className="mt-2.5 w-full py-2 px-2.5 rounded-xl bg-slate-50 hover:bg-white border border-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 shadow-2xs transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{t('callAnalytics', 'Call History & Logs')}</span>
                </button>
              )}
            </div>
          )}

          {/* 1. Direct Messages Section (Personal 1-on-1 Chats & Important Files) */}
          {(!isMobileDrawer || activeMobileTab === 'chats') && (
            <div>
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  {t('personalMessages', 'Direct Messages (Personal)')}
                </span>
                <div className="flex items-center gap-1">
                  {onOpenNewPersonalMessage && (
                    <button
                      type="button"
                      onClick={onOpenNewPersonalMessage}
                      className="px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-semibold flex items-center gap-1 shadow-2xs transition-all cursor-pointer active:scale-95"
                      title="Start a new personal message or share important files with an employee"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New DM</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Personal Vault & Important Files Quick Access Row */}
              {onOpenPersonalVault && (
                <button
                  type="button"
                  onClick={onOpenPersonalVault}
                  className={`w-full mb-1.5 flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer ${
                    selectedChannelId.startsWith('dm_vault_')
                      ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                      : 'bg-gradient-to-r from-indigo-50/80 to-emerald-50/60 hover:from-indigo-100/80 hover:to-emerald-100/60 text-slate-800 border border-indigo-200/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        selectedChannelId.startsWith('dm_vault_')
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold truncate">{t('importantFilesAndChats', 'Personal Vault & Files')}</p>
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded ${
                            selectedChannelId.startsWith('dm_vault_')
                              ? 'bg-white/20 text-white'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {t('important', 'Important')}
                        </span>
                      </div>
                      <p
                        className={`text-[10px] truncate ${
                          selectedChannelId.startsWith('dm_vault_')
                            ? 'text-white/80'
                            : 'text-slate-500'
                        }`}
                      >
                        Save & message important files and notes
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 ${
                      selectedChannelId.startsWith('dm_vault_') ? 'text-white' : 'text-indigo-600'
                    }`}
                  />
                </button>
              )}

              {directChannels.filter((c) => !c.id.startsWith('dm_vault_')).length === 0 ? (
                <div className="p-3 rounded-xl bg-white border border-slate-200 text-center space-y-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      {t('importantFilesAndChats', 'Message Employees & Important Files')}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Start an encrypted 1-on-1 personal chat with any employee to send important files and messages.
                    </p>
                  </div>
                  {onOpenNewPersonalMessage && (
                    <button
                      type="button"
                      onClick={onOpenNewPersonalMessage}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>{t('messageEmployee', 'Message an Employee')}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {directChannels
                    .filter((c) => !c.id.startsWith('dm_vault_'))
                    .map((dm) => {
                    const isSelected = selectedChannelId === dm.id;
                    const partnerId =
                      dm.members?.find((m) => m !== currentUser?.uid) ||
                      (dm.dmPartnerId !== currentUser?.uid ? dm.dmPartnerId : dm.createdBy);
                    const partnerMember = teamMembers.find((m) => m.id === partnerId);
                    const dmDisplayName =
                      partnerMember?.displayName ||
                      (dm.dmPartnerId !== currentUser?.uid ? dm.dmPartnerName || dm.name : dm.name);
                    const dmPhoto =
                      partnerMember?.photoURL ||
                      (dm.dmPartnerId !== currentUser?.uid ? dm.dmPartnerPhoto : '');
                    const partnerStatus = partnerMember?.status || 'available';
                    return (
                      <button
                        key={dm.id}
                        onClick={() => onSelectChannel(dm.id)}
                        className={`group w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                            : 'bg-white hover:bg-slate-100/80 text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                isSelected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {dmPhoto ? (
                                <ResponsiveImage
                                  src={dmPhoto}
                                  alt={dmDisplayName}
                                  variant="avatar-xs"
                                  className="w-full h-full object-cover rounded-full"
                                />
                              ) : (
                                dmDisplayName.charAt(0)
                              )}
                            </div>
                            <div className="absolute -bottom-0.5 -right-0.5 transition-transform duration-300 group-hover:scale-110">
                              <PresenceBadge status={partnerStatus} size="sm" />
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs truncate">{dmDisplayName}</p>
                              {partnerMember && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[9px] capitalize px-1.5 py-0.2 rounded-full transition-all duration-300 group-hover:scale-105 ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : partnerMember.status === 'available'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                      : partnerMember.status === 'busy'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                      isSelected
                                        ? 'bg-white'
                                        : partnerMember.status === 'available'
                                        ? 'bg-emerald-500'
                                        : partnerMember.status === 'busy'
                                        ? 'bg-rose-500'
                                        : 'bg-amber-500'
                                    }`}
                                  />
                                  {partnerMember.status === 'afk' ? 'AFK' : partnerMember.status}
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-[10px] truncate ${
                                isSelected ? 'text-white/80' : 'text-slate-400'
                              }`}
                            >
                              {dm.lastMessageSnippet ||
                                (partnerMember
                                  ? `Last seen ${formatLastSeen(partnerMember.lastSeen)}`
                                  : 'Private 1-on-1 DM')}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 2. Family Channel Section */}
          {(!isMobileDrawer || activeMobileTab === 'chats') && (
            <div>
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                  {t('familyChannel', 'Family Channel')}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-semibold">
                  Main
                </span>
              </div>

              <button
                onClick={() => onSelectChannel('family')}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs transition-all ${
                  selectedChannelId === 'family'
                    ? 'bg-indigo-600 text-white shadow-xs font-semibold'
                    : 'bg-white hover:bg-slate-100/80 text-slate-800 border border-slate-200 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      selectedChannelId === 'family' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-bold truncate">#family</p>
                    <p
                      className={`text-[10px] truncate ${
                        selectedChannelId === 'family' ? 'text-white/80' : 'text-slate-400'
                      }`}
                    >
                      {t('familyChannelDesc', 'Family conversations & voice notes')}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedChannelId === 'family' ? 'text-white' : 'text-slate-400'
                  }`}
                />
              </button>
            </div>
          )}

          {/* 3. Team Members Presence Section (Real-Time Status & Last Seen Time) */}
          {(!isMobileDrawer || activeMobileTab === 'team' || activeMobileTab === 'chats') && (
            <div>
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {t('teamMembers', 'Team Members')} ({teamMembers.length})
                </span>
                <div className="flex items-center gap-2">
                  {onOpenNewPersonalMessage && (
                    <button
                      type="button"
                      onClick={onOpenNewPersonalMessage}
                      className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                      title="Add or message an employee"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>+ Employee</span>
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                    <span className="relative flex h-2 w-2 items-center justify-center">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 [animation-duration:2.2s]" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500 transition-transform duration-300 scale-100" />
                    </span>
                    Live
                  </span>
                </div>
              </div>

              {/* Real-Time Presence Summary Filter Bar (Available / Away / Busy) */}
              <div className="grid grid-cols-4 gap-1 mb-2.5 p-1 rounded-xl bg-white border border-slate-200 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-semibold transition-all cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All ({teamMembers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('available')}
                  className={`group py-1 px-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    statusFilter === 'available'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-emerald-700 hover:bg-emerald-50'
                  }`}
                  title="Filter by Available teammates"
                >
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 scale-110 [animation-duration:2.2s] ${
                        statusFilter === 'available' ? 'bg-white' : 'bg-emerald-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex w-1.5 h-1.5 rounded-full transition-all duration-300 group-hover:scale-125 ${
                        statusFilter === 'available' ? 'bg-white' : 'bg-emerald-500'
                      }`}
                    />
                  </span>
                  <span>{availableCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('away')}
                  className={`group py-1 px-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    statusFilter === 'away'
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-amber-700 hover:bg-amber-50'
                  }`}
                  title="Filter by Away / AFK teammates"
                >
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    <span
                      className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-55 scale-125 [animation-duration:2.8s] ${
                        statusFilter === 'away' ? 'bg-white' : 'bg-amber-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex w-1.5 h-1.5 rounded-full animate-pulse [animation-duration:3s] transition-all duration-300 group-hover:scale-125 ${
                        statusFilter === 'away' ? 'bg-white' : 'bg-amber-500'
                      }`}
                    />
                  </span>
                  <span>{awayCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('busy')}
                  className={`group py-1 px-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    statusFilter === 'busy'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-rose-700 hover:bg-rose-50'
                  }`}
                  title="Filter by Busy teammates"
                >
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    <span
                      className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-60 scale-125 [animation-duration:2.4s] ${
                        statusFilter === 'busy' ? 'bg-white' : 'bg-rose-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex w-1.5 h-1.5 rounded-full animate-pulse [animation-duration:2.6s] transition-all duration-300 group-hover:scale-125 ${
                        statusFilter === 'busy' ? 'bg-white' : 'bg-rose-500'
                      }`}
                    />
                  </span>
                  <span>{busyCount}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {filteredMembers.length === 0 ? (
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200 text-center">
                    <Users className="w-6 h-6 text-slate-400 mx-auto mb-1.5 opacity-60" />
                    <p className="text-xs font-semibold text-slate-700">
                      {statusFilter === 'all'
                        ? 'No teammates online yet'
                        : `No teammates currently ${statusFilter}`}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {statusFilter === 'all'
                        ? 'When teammates sign in with their Google account on their phone or laptop, their live presence and last seen time will display here.'
                        : 'Switch filter back to All to view the rest of your team.'}
                    </p>
                  </div>
                ) : (
                  filteredMembers.map((member) => {
                    const isMe = currentUser?.uid === member.id;
                    const displayPhoto = member.photoURL;
                    const displayMemberName = member.displayName;
                    const statusBadgeStyle =
                      member.status === 'available'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : member.status === 'busy'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200';
                    const statusDotColor =
                      member.status === 'available'
                        ? 'bg-emerald-500'
                        : member.status === 'busy'
                        ? 'bg-rose-500'
                        : 'bg-amber-500';
                    const statusLabel =
                      member.status === 'afk'
                        ? 'AFK'
                        : member.status === 'available'
                        ? 'Available'
                        : member.status === 'busy'
                        ? 'Busy'
                        : 'Away';

                    return (
                      <div
                        key={member.id}
                        className="p-2.5 rounded-2xl bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-indigo-300 transition-all shadow-2xs group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          {/* Avatar with Presence Indicator - Click to open workspace chat */}
                          <div
                            onClick={() => onSelectTeammate(member, 'chat')}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                            title={`Open chat, voice message & file sharing with ${displayMemberName}`}
                          >
                            <div className="relative shrink-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-800 border border-white">
                                {displayPhoto ? (
                                  <ResponsiveImage
                                    src={displayPhoto}
                                    alt={displayMemberName}
                                    variant="avatar-sm"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  displayMemberName.charAt(0)
                                )}
                              </div>
                              <div className="absolute -bottom-0.5 -right-0.5 transition-transform duration-300 group-hover:scale-110">
                                <PresenceBadge status={member.status} size="sm" />
                              </div>
                            </div>

                            {/* Name, Status Pill & Real-Time Last Seen Time */}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {displayMemberName}
                                </p>
                                <span
                                  className={`inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.2 rounded-full border transition-all duration-300 group-hover:scale-105 ${statusBadgeStyle}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${statusDotColor}`}
                                  />
                                  {statusLabel}
                                </span>
                                {isMe && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-indigo-100 text-indigo-800 font-semibold">
                                    Workspace Member
                                  </span>
                                )}
                              </div>
                              {/* Real-time Last Seen Time */}
                              <div className="flex items-center gap-1 text-[10px] text-stone-500 mt-0.5">
                                <Clock className="w-2.5 h-2.5 text-stone-400 shrink-0" />
                                <span>Last seen: {formatLastSeen(member.lastSeen)}</span>
                              </div>
                            </div>
                          </div>

                          {/* Quick Call, Profile & Remove Actions */}
                          <div className="flex items-center gap-1 shrink-0">
                            {isMe && onViewProfile && (
                              <button
                                type="button"
                                onClick={() => onViewProfile(member)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-600 text-slate-600 hover:text-white transition-colors cursor-pointer"
                                title="Edit profile & avatar"
                              >
                                <User className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onStartCall(member.id, displayMemberName, 'video', displayPhoto)
                              }
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-600 text-slate-600 hover:text-white transition-colors cursor-pointer"
                              title={`Video call ${displayMemberName}`}
                            >
                              <Video className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onStartCall(member.id, displayMemberName, 'voice', displayPhoto)
                              }
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-600 text-slate-600 hover:text-white transition-colors cursor-pointer"
                              title={`Voice call ${displayMemberName}`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTeamMember(member.id)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title={`Remove ${displayMemberName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Workspace Member Feature Toolbar: Chat, Voice Message & File Sharing */}
                        <div className="mt-2 pt-2 border-t border-slate-200/70 grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectTeammate(member, 'chat')}
                            className="py-1.5 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-[10px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                            title={`Open encrypted chat with ${displayMemberName}`}
                          >
                            <MessageSquare className="w-3 h-3 shrink-0" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectTeammate(member, 'voice')}
                            className="py-1.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white text-[10px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                            title={`Record & send voice message to ${displayMemberName}`}
                          >
                            <Mic className="w-3 h-3 shrink-0" />
                            <span>Voice Msg</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectTeammate(member, 'file')}
                            className="py-1.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[10px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                            title={`Share files, photos & documents with ${displayMemberName}`}
                          >
                            <Paperclip className="w-3 h-3 shrink-0" />
                            <span>Share File</span>
                          </button>
                        </div>

                        {/* Teammate custom status note if present */}
                        {member.customStatus && (
                          <p className="text-[10px] text-slate-500 italic mt-1.5 truncate">
                            {member.customStatus}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 4. Mobile OS Calls Hub Tab */}
          {isMobileDrawer && activeMobileTab === 'calls' && (
            <div className="space-y-4">
              {/* Call Analytics Dashboard Card */}
              <div className="p-4 rounded-3xl bg-gradient-to-br from-indigo-50 to-white border border-indigo-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-indigo-600 text-white">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">Call Analytics</h4>
                      <p className="text-[10px] text-slate-500">Cloud SQL & Recharts Dashboard</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                    Live
                  </span>
                </div>
                <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                  Analyze duration distributions, daily frequency trends, and peak collaborative team hours.
                </p>
                <div className="flex gap-2">
                  {onOpenCallAnalytics && (
                    <button
                      type="button"
                      onClick={onOpenCallAnalytics}
                      className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Open Analytics</span>
                    </button>
                  )}
                  {onOpenCallLogs && (
                    <button
                      type="button"
                      onClick={onOpenCallLogs}
                      className="py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Call Logs</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Start Direct Call with Teammates */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1 mb-2 block">
                  Quick Call Teammates
                </span>
                <div className="space-y-2">
                  {filteredMembers.map((member) => {
                    const isMe = currentUser?.uid === member.id;
                    if (isMe) return null;
                    return (
                      <div
                        key={member.id}
                        className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-800">
                            {member.photoURL ? (
                              <ResponsiveImage
                                src={member.photoURL}
                                alt={member.displayName}
                                variant="avatar-sm"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              member.displayName.charAt(0)
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">{member.displayName}</p>
                            <div className="flex items-center gap-1">
                              <PresenceBadge status={member.status} size="sm" />
                              <span className="text-[10px] text-slate-400 capitalize">{member.status === 'afk' ? 'AFK' : member.status}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onStartCall(member.id, member.displayName, 'video', member.photoURL)}
                            className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white transition-colors"
                            title={`Video call ${member.displayName}`}
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onStartCall(member.id, member.displayName, 'voice', member.photoURL)}
                            className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-600 hover:text-white transition-colors"
                            title={`Voice call ${member.displayName}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 5. Mobile OS Security & Profile tab */}
          {isMobileDrawer && activeMobileTab === 'security' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                <h3 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  End-to-End Encryption
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All voice calls, video streams, screen shares, and direct 1-on-1 messages are hardware-accelerated with AES-256-GCM.
                </p>
                {onOpenSecurity && (
                  <button
                    onClick={onOpenSecurity}
                    className="mt-3 w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold text-xs border border-emerald-200 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Verify Security Fingerprint</span>
                  </button>
                )}
              </div>

              {/* Quick Status Setter for Mobile */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                <h3 className="font-bold text-slate-900 text-sm mb-2">My Presence Status</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['available', 'away', 'busy', 'afk'] as PresenceStatus[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => updatePresence(st)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize flex flex-col items-center gap-1 border transition-all ${
                        presenceStatus === st
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-900 shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <PresenceBadge status={st} size="md" />
                      <span>{st === 'afk' ? 'AFK' : st}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
