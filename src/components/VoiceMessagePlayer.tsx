import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Lock, Volume2, RotateCcw } from 'lucide-react';
import { VoiceMessagePayload } from '../types';

interface VoiceMessagePlayerProps {
  voice: VoiceMessagePayload;
  isMe?: boolean;
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({ voice, isMe }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(voice.duration || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 24 visual waveform bars with organic heights
  const waveformHeights = useRef<number[]>([
    28, 45, 75, 55, 35, 65, 90, 60, 40, 80, 100, 70, 50, 85, 60, 45, 75, 90, 55, 35, 65, 45, 30, 20
  ]).current;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(Math.round(audio.duration));
      }
    };

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => {
        setIsPlaying(true);
      }).catch((e) => {
        console.warn('Playback error:', e);
        setIsPlaying(false);
      });
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = ratio * duration;
    audio.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const cycleSpeed = () => {
    const rates = [1, 1.5, 2];
    const nextRate = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const formatSecs = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div
      className={`p-3 rounded-2xl flex flex-col gap-2 max-w-[280px] sm:max-w-[320px] transition-all select-none ${
        isMe
          ? 'bg-indigo-700/20 border border-indigo-400/30 text-indigo-950 dark:text-white'
          : 'bg-slate-100/90 border border-slate-200/90 text-slate-800'
      }`}
    >
      <audio ref={audioRef} src={voice.audioDataUrl} preload="metadata" />

      {/* Main Player Row */}
      <div className="flex items-center gap-3">
        {/* Play / Pause Circular Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm transition-transform active:scale-95 ${
            isMe
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : 'bg-slate-800 hover:bg-slate-900 text-white'
          }`}
          title={isPlaying ? 'Pause voice message' : 'Play voice message'}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        {/* Waveform Scrubber Bars */}
        <div
          onClick={handleSeek}
          className="flex-1 flex items-center gap-[3px] h-8 cursor-pointer relative py-1"
          title="Click to seek"
        >
          {waveformHeights.map((h, i) => {
            const barRatio = i / waveformHeights.length;
            const isPlayed = barRatio <= progressRatio;
            return (
              <div
                key={i}
                style={{ height: `${h}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  isPlayed
                    ? isMe
                      ? 'bg-indigo-600'
                      : 'bg-slate-800'
                    : isMe
                    ? 'bg-indigo-300/40'
                    : 'bg-slate-300'
                }`}
              />
            );
          })}
        </div>

        {/* Speed Toggle Button */}
        <button
          type="button"
          onClick={cycleSpeed}
          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 transition-colors ${
            isMe
              ? 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-50'
              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
          title="Change playback speed"
        >
          {playbackRate}x
        </button>
      </div>

      {/* Footer Info Row */}
      <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium px-0.5">
        <div className="flex items-center gap-1">
          <Lock className="w-3 h-3 text-emerald-600" />
          <span>E2EE Voice Note</span>
        </div>
        <span className="font-mono">
          {isPlaying ? formatSecs(currentTime) : formatSecs(duration)}
        </span>
      </div>
    </div>
  );
};
