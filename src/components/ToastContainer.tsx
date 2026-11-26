import React, { useEffect, useState } from 'react';
import { X, MessageSquare, Users, PhoneCall, Bell, ArrowRight } from 'lucide-react';
import { InAppNotification } from '../types';
import { notificationService } from '../services/notifications';
import { ResponsiveImage } from './ResponsiveImage';

interface ToastContainerProps {
  onOpenChannel?: (channelId: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ onOpenChannel }) => {
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);

  useEffect(() => {
    const unsub = notificationService.subscribe((items) => {
      const seen = new Set<string>();
      const uniqueItems = items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      setNotifications(uniqueItems);
    });
    return () => unsub();
  }, []);

  if (notifications.length === 0) return null;

  const getIcon = (type: InAppNotification['type']) => {
    switch (type) {
      case 'message':
        return <MessageSquare className="w-4 h-4 text-[#EA580C]" />;
      case 'presence':
        return <Users className="w-4 h-4 text-emerald-600" />;
      case 'call':
        return <PhoneCall className="w-4 h-4 text-amber-600" />;
      default:
        return <Bell className="w-4 h-4 text-stone-500" />;
    }
  };

  const handleCardClick = (n: InAppNotification) => {
    if (n.channelId && onOpenChannel) {
      onOpenChannel(n.channelId);
      notificationService.dismissNotification(n.id);
    }
  };

  return (
    <div className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-3 right-3 sm:left-auto sm:right-4 z-50 flex flex-col gap-2.5 max-w-md w-auto sm:w-96 pointer-events-none">
      {notifications.map((n) => (
        <div
          key={n.id}
          onClick={() => n.channelId && handleCardClick(n)}
          className={`pointer-events-auto bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-2xl flex items-start gap-3 animate-in slide-in-from-top-3 duration-200 transition-all backdrop-blur-md ${
            n.channelId ? 'cursor-pointer hover:border-indigo-400 hover:shadow-indigo-500/10 active:scale-98' : ''
          }`}
        >
          {n.avatar ? (
            <div className="w-9 h-9 rounded-full overflow-hidden bg-indigo-50 shrink-0 border border-slate-200 shadow-2xs mt-0.5">
              <ResponsiveImage src={n.avatar} alt="Sender" variant="avatar-sm" className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="p-2 rounded-xl bg-indigo-50 border border-indigo-100 shrink-0 mt-0.5 text-indigo-600">
              {getIcon(n.type)}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-bold text-slate-900 truncate">{n.title}</p>
              {n.isDirect && (
                <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300">
                  1-on-1
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 line-clamp-2 mt-0.5 font-medium">{n.body}</p>

            {n.channelId && (
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-indigo-600 font-semibold hover:underline">
                <span>Open conversation</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              notificationService.dismissNotification(n.id);
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 transition-colors"
            title="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};

