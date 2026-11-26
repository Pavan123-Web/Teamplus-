import React from 'react';
import { Phone, PhoneOff, Video, ShieldCheck } from 'lucide-react';
import { CallType } from '../types';
import { ResponsiveImage } from './ResponsiveImage';

interface IncomingCallDialogProps {
  isOpen: boolean;
  callerName: string;
  callerPhoto?: string;
  callType: CallType;
  channelName?: string;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallDialog: React.FC<IncomingCallDialogProps> = ({
  isOpen,
  callerName,
  callerPhoto,
  callType,
  channelName,
  onAccept,
  onDecline,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in zoom-in-95 duration-200">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center relative overflow-hidden">
        {/* Ambient background glow */}
        <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-indigo-500/15 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-emerald-500/15 blur-2xl pointer-events-none" />

        {/* Pulsing Avatar */}
        <div className="relative my-4">
          <div className="absolute inset-0 rounded-full bg-emerald-500/30 animate-ping" />
          <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-white shadow-xl bg-indigo-50 flex items-center justify-center relative">
            {callerPhoto ? (
              <ResponsiveImage
                src={callerPhoto}
                alt={callerName}
                variant="avatar-xl"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-3xl font-bold text-indigo-700">
                {callerName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="absolute bottom-0 right-0 p-2 rounded-full bg-emerald-600 text-white shadow-md">
            {callType === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
          </div>
        </div>

        {/* Caller Info */}
        <h3 className="text-xl font-bold text-slate-900">{callerName}</h3>
        <p className="text-xs text-slate-600 font-semibold mt-1 flex items-center justify-center gap-1.5">
          <span>Incoming {callType === 'video' ? 'Video' : 'Voice'} Call</span>
          {channelName && (
            <>
              <span>•</span>
              <span className="text-indigo-600">{channelName}</span>
            </>
          )}
        </p>

        {/* E2EE badge */}
        <div className="my-3 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5 border border-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>End-to-End Encrypted (Direct P2P)</span>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-4 w-full mt-4">
          {/* Decline */}
          <button
            onClick={onDecline}
            className="py-3 px-4 rounded-2xl bg-stone-200 hover:bg-rose-100 hover:text-rose-700 text-stone-700 font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <PhoneOff className="w-4 h-4 text-rose-600" />
            <span>Decline</span>
          </button>

          {/* Accept */}
          <button
            onClick={onAccept}
            className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all active:scale-95 animate-pulse"
          >
            <Phone className="w-4 h-4" />
            <span>Accept</span>
          </button>
        </div>
      </div>
    </div>
  );
};
