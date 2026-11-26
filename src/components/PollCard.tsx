import React, { useState } from 'react';
import {
  BarChart2,
  CheckCircle2,
  Circle,
  CheckSquare,
  Square,
  Lock,
  Unlock,
  Users,
  Check,
} from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { PollPayload } from '../types';

interface PollCardProps {
  poll: PollPayload;
  messageId: string;
  channelId: string;
  currentUserId: string;
  isMe?: boolean;
}

export const PollCard: React.FC<PollCardProps> = ({
  poll,
  messageId,
  channelId,
  currentUserId,
  isMe,
}) => {
  const [isUpdating, setIsUpdating] = useState(false);

  // Compute vote metrics
  const totalVotesAcrossOptions = poll.options.reduce(
    (sum, opt) => sum + (opt.votes?.length || 0),
    0
  );
  const uniqueVotersSet = new Set(
    poll.options.flatMap((opt) => opt.votes || [])
  );
  const uniqueVotersCount = uniqueVotersSet.size;
  const hasUserVotedAny = uniqueVotersSet.has(currentUserId);
  const isCreator = poll.createdBy === currentUserId || isMe;
  const isClosed = Boolean(poll.isClosed);

  const handleVote = async (optionId: string) => {
    if (isClosed || isUpdating || !currentUserId) return;

    setIsUpdating(true);

    try {
      const updatedOptions = poll.options.map((opt) => {
        const votes = Array.isArray(opt.votes) ? [...opt.votes] : [];
        const hasVotedForThis = votes.includes(currentUserId);

        if (opt.id === optionId) {
          if (hasVotedForThis) {
            // Remove vote
            return {
              ...opt,
              votes: votes.filter((uid) => uid !== currentUserId),
            };
          } else {
            // Add vote
            return {
              ...opt,
              votes: [...votes, currentUserId],
            };
          }
        } else {
          // If not allowMultiple, remove vote from all other options
          if (!poll.allowMultiple && hasVotedForThis) {
            return {
              ...opt,
              votes: votes.filter((uid) => uid !== currentUserId),
            };
          }
          return opt;
        }
      });

      const newTotalVotes = updatedOptions.reduce(
        (sum, opt) => sum + opt.votes.length,
        0
      );

      const msgRef = doc(db, 'channels', channelId, 'messages', messageId);
      await updateDoc(msgRef, {
        poll: {
          ...poll,
          options: updatedOptions,
          totalVotes: newTotalVotes,
        },
      });
    } catch (err) {
      console.error('Error voting on poll:', err);
      handleFirestoreError(err, OperationType.UPDATE, `channels/${channelId}/messages/${messageId}`);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleClose = async () => {
    if (!isCreator || isUpdating) return;

    setIsUpdating(true);
    try {
      const msgRef = doc(db, 'channels', channelId, 'messages', messageId);
      await updateDoc(msgRef, {
        poll: {
          ...poll,
          isClosed: !isClosed,
        },
      });
    } catch (err) {
      console.error('Error toggling poll status:', err);
      handleFirestoreError(err, OperationType.UPDATE, `channels/${channelId}/messages/${messageId}`);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="bg-white text-slate-800 rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 my-1 min-w-[260px] sm:min-w-[320px] max-w-md select-none transition-all">
      {/* Header Badge & Question */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold tracking-wide uppercase">
            <BarChart2 className="w-3 h-3 text-indigo-600" />
            <span>Poll</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
              isClosed
                ? 'bg-slate-100 text-slate-600 border border-slate-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isClosed ? 'bg-slate-400' : 'bg-emerald-500 animate-pulse'
              }`}
            />
            <span>{isClosed ? 'Closed' : 'Active'}</span>
          </span>
        </div>

        {/* Creator Close/Reopen Action */}
        {isCreator && (
          <button
            type="button"
            onClick={handleToggleClose}
            disabled={isUpdating}
            className="text-[11px] font-medium text-slate-500 hover:text-indigo-600 flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            title={isClosed ? 'Reopen voting' : 'Close poll to end voting'}
          >
            {isClosed ? (
              <>
                <Unlock className="w-3 h-3 text-emerald-600" />
                <span className="hidden sm:inline">Reopen</span>
              </>
            ) : (
              <>
                <Lock className="w-3 h-3 text-slate-500" />
                <span className="hidden sm:inline">Close</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Question */}
      <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug mb-3">
        {poll.question}
      </h3>

      {/* Options List */}
      <div className="space-y-2 mb-3">
        {poll.options.map((option) => {
          const voteCount = option.votes?.length || 0;
          const isUserVoted = option.votes?.includes(currentUserId);
          const percentage =
            totalVotesAcrossOptions > 0
              ? Math.round((voteCount / totalVotesAcrossOptions) * 100)
              : 0;

          return (
            <button
              key={option.id}
              type="button"
              disabled={isClosed || isUpdating}
              onClick={() => handleVote(option.id)}
              className={`w-full relative overflow-hidden rounded-xl border text-left p-2.5 sm:p-3 transition-all cursor-pointer group disabled:cursor-default ${
                isUserVoted
                  ? 'border-indigo-500/80 bg-indigo-50/40 ring-1 ring-indigo-500/30 shadow-2xs'
                  : 'border-slate-200/90 bg-slate-50/70 hover:bg-slate-100/70 hover:border-slate-300'
              }`}
            >
              {/* Animated Progress Bar Fill */}
              {totalVotesAcrossOptions > 0 && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ease-out ${
                    isUserVoted ? 'bg-indigo-200/50' : 'bg-slate-200/40'
                  }`}
                  style={{ width: `${percentage}%` }}
                />
              )}

              {/* Option Content Overlay */}
              <div className="relative z-10 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Radio / Checkbox Icon */}
                  <span className="shrink-0 text-slate-500 group-hover:text-indigo-600 transition-colors">
                    {poll.allowMultiple ? (
                      isUserVoted ? (
                        <CheckSquare className="w-4 h-4 text-indigo-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )
                    ) : isUserVoted ? (
                      <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400" />
                    )}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-medium truncate ${
                      isUserVoted ? 'text-indigo-950 font-semibold' : 'text-slate-800'
                    }`}
                  >
                    {option.text}
                  </span>
                </div>

                {/* Vote Percentage and Count */}
                <div className="flex items-center gap-1.5 shrink-0 text-right font-mono">
                  {isUserVoted && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-1 py-0.2 rounded">
                      <Check className="w-2.5 h-2.5" />
                      <span>Voted</span>
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-700">
                    {percentage}%
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({voteCount})
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer Metrics */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>
            {uniqueVotersCount} {uniqueVotersCount === 1 ? 'participant' : 'participants'} •{' '}
            {totalVotesAcrossOptions} {totalVotesAcrossOptions === 1 ? 'vote' : 'votes'}
          </span>
        </div>
        <span className="text-[10px] text-slate-400">
          {poll.allowMultiple ? 'Multiple choices' : 'Single choice'}
        </span>
      </div>

      {!isClosed && (
        <p className="mt-1.5 text-[10px] text-slate-400 text-center italic">
          {hasUserVotedAny
            ? 'Click again to change or toggle your vote'
            : 'Select an option to cast your vote'}
        </p>
      )}
    </div>
  );
};
