import React from 'react';
import { PresenceStatus } from '../types';

interface PresenceBadgeProps {
  status: PresenceStatus;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export const PresenceBadge: React.FC<PresenceBadgeProps> = ({
  status,
  size = 'md',
  showLabel = false,
  className = '',
}) => {
  const getStatusConfig = () => {
    switch (status) {
      case 'available':
        return {
          bg: 'bg-emerald-500',
          ring: 'ring-emerald-200',
          pulse: true,
          haloClass:
            'animate-ping bg-emerald-400 opacity-60 scale-110 [animation-duration:2.2s]',
          coreAnimClass:
            'transition-all duration-300 scale-100 opacity-100 group-hover:scale-110 hover:scale-125',
          label: 'Available',
          textColor: 'text-emerald-700',
        };
      case 'away':
        return {
          bg: 'bg-amber-500',
          ring: 'ring-amber-200',
          pulse: true,
          haloClass:
            'animate-pulse bg-amber-400 opacity-55 scale-125 [animation-duration:2.8s]',
          coreAnimClass:
            'animate-pulse [animation-duration:3s] transition-all duration-300 scale-100 opacity-95 group-hover:scale-110 hover:scale-125',
          label: 'Away',
          textColor: 'text-amber-700',
        };
      case 'afk':
        return {
          bg: 'bg-amber-500',
          ring: 'ring-amber-300',
          pulse: true,
          haloClass:
            'animate-pulse bg-amber-400 opacity-50 scale-125 [animation-duration:3.2s]',
          coreAnimClass:
            'animate-pulse [animation-duration:3.5s] transition-all duration-300 scale-95 opacity-90 group-hover:scale-110 hover:scale-125',
          label: 'AFK',
          textColor: 'text-amber-800',
        };
      case 'busy':
        return {
          bg: 'bg-rose-500',
          ring: 'ring-rose-200',
          pulse: true,
          haloClass:
            'animate-pulse bg-rose-400 opacity-60 scale-125 [animation-duration:2.4s]',
          coreAnimClass:
            'animate-pulse [animation-duration:2.6s] transition-all duration-300 scale-100 opacity-95 group-hover:scale-110 hover:scale-125',
          label: 'Busy',
          textColor: 'text-rose-700',
        };
      default:
        return {
          bg: 'bg-stone-400',
          ring: 'ring-stone-200',
          pulse: false,
          haloClass: '',
          coreAnimClass: 'transition-all duration-300 opacity-80',
          label: 'Offline',
          textColor: 'text-stone-600',
        };
    }
  };

  const config = getStatusConfig();

  const sizeClasses = {
    sm: 'w-2.5 h-2.5 ring-2',
    md: 'w-3 h-3 ring-2',
    lg: 'w-3.5 h-3.5 ring-2',
  };

  return (
    <div className={`inline-flex items-center gap-1.5 group ${className}`}>
      <span className="relative flex items-center justify-center">
        {config.pulse && (
          <span
            className={`absolute inline-flex h-full w-full rounded-full transition-transform duration-500 ${config.haloClass}`}
          />
        )}
        <span
          className={`relative inline-block rounded-full ${config.bg} ${config.ring} ring-white ${sizeClasses[size]} ${config.coreAnimClass}`}
          title={config.label}
        />
      </span>
      {showLabel && (
        <span className={`text-xs font-medium capitalize transition-opacity duration-300 ${config.textColor}`}>
          {config.label}
        </span>
      )}
    </div>
  );
};

