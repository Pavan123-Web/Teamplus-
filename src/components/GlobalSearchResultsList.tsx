import React from 'react';
import {
  Hash,
  Lock,
  MessageSquare,
  Users,
  Video,
  Phone,
  File,
  ArrowRight,
  Sparkles,
  SearchX,
  Clock,
} from 'lucide-react';
import {
  GlobalSearchResults,
  SearchCategory,
  UserProfile,
  MessageSearchResult,
  ChannelSearchResult,
  TeammateSearchResult,
} from '../types';
import { HighlightedText } from './HighlightedText';
import { PresenceBadge } from './PresenceBadge';
import { formatMessageTime, formatLastSeen } from '../utils/formatTime';
import { ResponsiveImage } from './ResponsiveImage';

interface GlobalSearchResultsListProps {
  results: GlobalSearchResults;
  query: string;
  activeCategory: SearchCategory;
  onSelectCategory: (cat: SearchCategory) => void;
  isLoading: boolean;
  onSelectChannel: (channelId: string) => void;
  onSelectTeammate: (member: UserProfile) => void;
  onStartCall: (
    receiverId: string,
    peerName: string,
    type: 'video' | 'voice',
    peerPhoto?: string
  ) => void;
  teamMembers: UserProfile[];
  currentUserId?: string;
}

export const GlobalSearchResultsList: React.FC<GlobalSearchResultsListProps> = ({
  results,
  query,
  activeCategory,
  onSelectCategory,
  isLoading,
  onSelectChannel,
  onSelectTeammate,
  onStartCall,
  teamMembers,
  currentUserId,
}) => {
  const { messages, channels, team, totalCount } = results;

  const showMessages = activeCategory === 'all' || activeCategory === 'messages';
  const showChannels = activeCategory === 'all' || activeCategory === 'channels';
  const showTeam = activeCategory === 'all' || activeCategory === 'team';

  const visibleCount =
    (showMessages ? messages.length : 0) +
    (showChannels ? channels.length : 0) +
    (showTeam ? team.length : 0);

  return (
    <div className="flex-1 flex flex-col overflow-hidden animate-in fade-in duration-150">
      {/* Search Scope Filter Pills */}
      <div className="px-3 pt-2 pb-2.5 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-slate-50/80">
        <button
          onClick={() => onSelectCategory('all')}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all ${
            activeCategory === 'all'
              ? 'bg-indigo-600 text-white shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
          }`}
        >
          All ({totalCount})
        </button>

        <button
          onClick={() => onSelectCategory('messages')}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-all ${
            activeCategory === 'messages'
              ? 'bg-indigo-600 text-white shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
          }`}
        >
          <MessageSquare className="w-3 h-3" />
          <span>Messages ({messages.length})</span>
        </button>

        <button
          onClick={() => onSelectCategory('channels')}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-all ${
            activeCategory === 'channels'
              ? 'bg-indigo-600 text-white shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
          }`}
        >
          <Hash className="w-3 h-3" />
          <span>Channels ({channels.length})</span>
        </button>

        <button
          onClick={() => onSelectCategory('team')}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-all ${
            activeCategory === 'team'
              ? 'bg-indigo-600 text-white shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
          }`}
        >
          <Users className="w-3 h-3" />
          <span>Team ({team.length})</span>
        </button>
      </div>

      {/* Results Content List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {isLoading && totalCount === 0 ? (
          <div className="py-8 text-center space-y-2">
            <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 font-medium">Searching messages, channels, and team...</p>
          </div>
        ) : visibleCount === 0 ? (
          /* Empty Search State */
          <div className="py-8 px-4 text-center rounded-2xl bg-white border border-slate-200 my-2">
            <SearchX className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-70" />
            <h4 className="text-xs font-bold text-slate-800">No results found</h4>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              No matching messages, channels, or teammates for &quot;<span className="font-semibold text-slate-700">{query}</span>&quot;.
            </p>
            <div className="mt-3 pt-3 border-t border-slate-200 text-[10px] text-slate-400 space-y-1">
              <p>Search tips:</p>
              <p>• Check spelling of names or message keywords</p>
              <p>• Try broader terms like &quot;video&quot;, &quot;sprint&quot;, &quot;call&quot;, or teammate names</p>
            </div>
          </div>
        ) : (
          <>
            {/* 1. SPECIFIC MESSAGES SECTION */}
            {showMessages && messages.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                    Messages ({messages.length})
                  </span>
                </div>

                <div className="space-y-1.5">
                  {messages.map((msg) => (
                    <button
                      key={`${msg.channelId}-${msg.id}`}
                      onClick={() => onSelectChannel(msg.channelId)}
                      className="w-full p-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-left transition-all shadow-2xs group hover:shadow-xs"
                    >
                      {/* Message Source & Meta */}
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 truncate flex items-center gap-1">
                            {msg.isDirect ? (
                              <Lock className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Hash className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                            )}
                            <span className="truncate">{msg.channelName}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-slate-900 truncate">
                            {msg.senderName}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {formatMessageTime(msg.timestamp)}
                        </span>
                      </div>

                      {/* Message Content Preview with Highlighting */}
                      <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                        <HighlightedText text={msg.text} query={query} />
                      </p>

                      {/* File attachment preview if present */}
                      {msg.hasFile && msg.fileName && (
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-[10px] font-medium text-indigo-900 border border-indigo-200">
                          <File className="w-3 h-3 text-indigo-600" />
                          <span className="truncate max-w-[180px]">
                            <HighlightedText text={msg.fileName} query={query} />
                          </span>
                        </div>
                      )}

                      <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-indigo-600 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                        <span>Jump to conversation</span>
                        <ArrowRight className="w-3 h-3" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. CHANNELS SECTION */}
            {showChannels && channels.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-indigo-600" />
                    Channels & Direct Chats ({channels.length})
                  </span>
                </div>

                <div className="space-y-1">
                  {channels.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => onSelectChannel(ch.id)}
                      className="w-full flex items-center justify-between p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-left transition-all shadow-2xs group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 text-indigo-700">
                          {ch.isDirect ? (
                            <Lock className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Hash className="w-3.5 h-3.5 text-indigo-700" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            <HighlightedText text={ch.name} query={query} />
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {ch.description ? (
                              <HighlightedText text={ch.description} query={query} />
                            ) : ch.lastMessageSnippet ? (
                              <HighlightedText text={ch.lastMessageSnippet} query={query} />
                            ) : ch.isDirect ? (
                              'Private 1-on-1 direct conversation'
                            ) : (
                              'Team discussion channel'
                            )}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. TEAM MEMBERS SECTION */}
            {showTeam && team.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1 mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    Team Members ({team.length})
                  </span>
                </div>

                <div className="space-y-1.5">
                  {team.map((member) => {
                    const isMe = currentUserId === member.id;
                    const fullMember = teamMembers.find((m) => m.id === member.id) || {
                      id: member.id,
                      displayName: member.displayName,
                      email: member.email,
                      status: member.status,
                      customStatus: member.customStatus,
                      photoURL: member.photoURL,
                      lastSeen: member.lastSeen,
                    };

                    return (
                      <div
                        key={member.id}
                        className="p-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 transition-all shadow-2xs group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          {/* Teammate Identity */}
                          <div
                            onClick={() => !isMe && onSelectTeammate(fullMember)}
                            className={`flex items-center gap-2.5 min-w-0 ${
                              !isMe ? 'cursor-pointer' : ''
                            }`}
                            title={!isMe ? `Open direct message with ${member.displayName}` : ''}
                          >
                            <div className="relative shrink-0">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-50 flex items-center justify-center text-xs font-bold text-indigo-700 border border-slate-200">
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
                              <div className="absolute -bottom-0.5 -right-0.5">
                                <PresenceBadge status={member.status} size="sm" />
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  <HighlightedText text={member.displayName} query={query} />
                                </p>
                                {isMe && (
                                  <span className="text-[9px] px-1 py-0.2 rounded-sm bg-slate-200 text-slate-700 font-medium">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 truncate">
                                <span className="capitalize font-medium">{member.status === 'afk' ? 'AFK' : member.status}</span>
                                {member.customStatus ? (
                                  <span>
                                    {' '}
                                    •{' '}
                                    <HighlightedText
                                      text={member.customStatus}
                                      query={query}
                                    />
                                  </span>
                                ) : member.lastSeen ? (
                                  <span> • {formatLastSeen(member.lastSeen)}</span>
                                ) : null}
                              </p>
                            </div>
                          </div>

                          {/* Quick Actions */}
                          {!isMe && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => onSelectTeammate(fullMember)}
                                className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white transition-colors"
                                title={`Message ${member.displayName}`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  onStartCall(
                                    member.id,
                                    member.displayName,
                                    'video',
                                    member.photoURL
                                  )
                                }
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-800 transition-colors"
                                title={`Video call ${member.displayName}`}
                              >
                                <Video className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  onStartCall(
                                    member.id,
                                    member.displayName,
                                    'voice',
                                    member.photoURL
                                  )
                                }
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 transition-colors"
                                title={`Voice call ${member.displayName}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
