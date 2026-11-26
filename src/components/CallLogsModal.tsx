import React, { useState, useEffect } from 'react';
import {
  Phone,
  Video,
  PhoneCall,
  PhoneMissed,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneOff,
  Trash2,
  Clock,
  X,
  ShieldCheck,
  Search,
  Filter,
  BarChart3,
} from 'lucide-react';
import { CallLog, CallType } from '../types';
import { subscribeCallLogs, deleteCallLog } from '../services/callLogs';
import { formatCallDuration, formatCallTimestamp } from '../utils/formatTime';
import { useAuth } from '../context/AuthContext';
import { ResponsiveImage } from './ResponsiveImage';

interface CallLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartCall: (receiverId: string, peerName: string, type: CallType, peerPhoto?: string) => void;
  onOpenAnalytics?: () => void;
}

export const CallLogsModal: React.FC<CallLogsModalProps> = ({
  isOpen,
  onClose,
  onStartCall,
  onOpenAnalytics,
}) => {
  const { currentUser } = useAuth();
  const [logs, setLogs] = useState<CallLog[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'missed' | 'incoming' | 'outgoing'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen || !currentUser) return;

    const unsubscribe = subscribeCallLogs((fetchedLogs) => {
      setLogs(fetchedLogs);
    });

    return () => unsubscribe();
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  // Filter logs
  const filteredLogs = logs.filter((log) => {
    const isOutgoing = currentUser ? log.callerId === currentUser.uid : log.callerId === 'me';
    const isIncoming = !isOutgoing;

    if (filterType === 'missed' && log.status !== 'missed') return false;
    if (filterType === 'incoming' && !isIncoming) return false;
    if (filterType === 'outgoing' && !isOutgoing) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const peerName = isOutgoing ? log.receiverName : log.callerName;
      return peerName.toLowerCase().includes(q) || log.type.includes(q);
    }

    return true;
  });

  const handleDelete = async (e: React.MouseEvent, logId: string) => {
    e.stopPropagation();
    try {
      await deleteCallLog(logId);
      setLogs((prev) => prev.filter((l) => l.id !== logId));
    } catch (err) {
      console.warn('Could not delete log:', err);
    }
  };

  // Stats calculation
  const totalCalls = logs.length;
  const missedCalls = logs.filter((l) => l.status === 'missed').length;
  const totalSeconds = logs.reduce((acc, l) => acc + (l.duration || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-800 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">Call Logs</h3>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  E2EE Direct
                </span>
              </div>
              <p className="text-xs text-slate-500">History of voice and video calls</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenAnalytics && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold border border-indigo-200 transition-colors shadow-2xs"
                title="Open Call Analytics Dashboard"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Call Analytics</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Stats Banner */}
        <div className="px-6 py-3 bg-slate-50/50 border-b border-slate-200 grid grid-cols-3 gap-3 text-center">
          <div className="p-2 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Calls</p>
            <p className="text-base font-extrabold text-slate-800">{totalCalls}</p>
          </div>
          <div className="p-2 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">Missed Calls</p>
            <p className="text-base font-extrabold text-rose-700">{missedCalls}</p>
          </div>
          <div className="p-2 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Total Talk Time</p>
            <p className="text-base font-extrabold text-emerald-800">
              {formatCallDuration(totalSeconds)}
            </p>
          </div>
        </div>

        {/* Search & Filter Tabs */}
        <div className="px-6 py-3 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
          {/* Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'missed', label: 'Missed' },
                { id: 'incoming', label: 'Incoming' },
                { id: 'outgoing', label: 'Outgoing' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id)}
                className={`flex-1 sm:flex-initial px-3 py-1 text-xs font-semibold rounded-lg transition-colors capitalize ${
                  filterType === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search bar */}
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search peer or call..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Logs List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <PhoneOff className="w-10 h-10 mx-auto mb-2 opacity-50 text-slate-400" />
              <p className="text-sm font-semibold text-slate-600">No call logs found</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {filterType === 'all'
                  ? 'Your direct voice and video call records will appear here.'
                  : `No ${filterType} calls matching your filter.`}
              </p>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isOutgoing = currentUser ? log.callerId === currentUser.uid : log.callerId === 'me';
              const peerName = isOutgoing ? log.receiverName : log.callerName;
              const peerPhoto = isOutgoing ? log.receiverPhoto : log.callerPhoto;
              const peerId = isOutgoing ? log.receiverId : log.callerId;

              const isMissed = log.status === 'missed';
              const isRejected = log.status === 'rejected';

              return (
                <div
                  key={log.id}
                  className="p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 shadow-2xs flex items-center justify-between gap-3 transition-colors group"
                >
                  {/* Left: Avatar & Call details */}
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Peer avatar */}
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-indigo-50 border border-slate-200 shrink-0 flex items-center justify-center font-bold text-indigo-700 text-sm">
                      {peerPhoto ? (
                        <ResponsiveImage
                          src={peerPhoto}
                          alt={peerName}
                          variant="avatar-md"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        peerName.charAt(0).toUpperCase()
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-sm font-bold truncate ${
                            isMissed ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {peerName}
                        </p>
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
                          {log.type === 'video' ? (
                            <Video className="w-3 h-3 text-indigo-600" />
                          ) : (
                            <Phone className="w-3 h-3 text-emerald-600" />
                          )}
                          <span>{log.type}</span>
                        </span>
                      </div>

                      {/* Direction & Status info */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        {isOutgoing ? (
                          <span className="flex items-center gap-1 text-emerald-700 font-medium">
                            <PhoneOutgoing className="w-3.5 h-3.5" />
                            <span>Outgoing</span>
                          </span>
                        ) : isMissed ? (
                          <span className="flex items-center gap-1 text-rose-600 font-medium">
                            <PhoneMissed className="w-3.5 h-3.5" />
                            <span>Missed</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-teal-700 font-medium">
                            <PhoneIncoming className="w-3.5 h-3.5" />
                            <span>Incoming</span>
                          </span>
                        )}

                        <span>•</span>
                        <span>{formatCallTimestamp(log.timestamp)}</span>

                        {log.duration > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-slate-700 font-semibold flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {formatCallDuration(log.duration)}
                            </span>
                          </>
                        )}

                        {isRejected && (
                          <>
                            <span>•</span>
                            <span className="text-amber-700 font-medium">Declined</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Call Back & Delete */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Call Back Button */}
                    <button
                      onClick={() => onStartCall(peerId, peerName, log.type, peerPhoto)}
                      className="py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                      title={`Call back ${peerName}`}
                    >
                      {log.type === 'video' ? (
                        <Video className="w-3.5 h-3.5" />
                      ) : (
                        <Phone className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden sm:inline">Call Back</span>
                    </button>

                    {/* Delete log entry */}
                    <button
                      onClick={(e) => handleDelete(e, log.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors opacity-70 group-hover:opacity-100"
                      title="Delete log record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Call logs synced across devices</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
