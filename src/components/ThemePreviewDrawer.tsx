import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Sparkles,
  Sun,
  Moon,
  Leaf,
  Shield,
  Snowflake,
  Flame,
  ShieldCheck,
  Lock,
  PhoneCall,
  Video,
  Hash,
  Send,
  BarChart2,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { ColorTheme, THEME_OPTIONS, ThemeOption, useTheme } from '../context/ThemeContext';
import { TeamPulseLogo } from './TeamPulseLogo';

interface ThemePreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ThemeVisualTokens {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  peerBubbleBg: string;
  peerBubbleText: string;
  selfBubbleBg: string;
  selfBubbleText: string;
  e2eeBadgeBg: string;
  e2eeBadgeText: string;
  callBarBg: string;
}

const THEME_VISUAL_MAP: Record<ColorTheme, ThemeVisualTokens> = {
  'slate-pro': {
    bgCanvas: '#f8fafc',
    bgSurface: '#ffffff',
    bgElevated: '#f1f5f9',
    border: '#e2e8f0',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    accent: '#4f46e5',
    accentSoft: 'rgba(79, 70, 229, 0.12)',
    accentText: '#4338ca',
    peerBubbleBg: '#f1f5f9',
    peerBubbleText: '#0f172a',
    selfBubbleBg: '#4f46e5',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.14)',
    e2eeBadgeText: '#047857',
    callBarBg: '#0f172a',
  },
  'nordic-frost': {
    bgCanvas: '#f0f9ff',
    bgSurface: '#ffffff',
    bgElevated: '#e0f2fe',
    border: '#bae6fd',
    textPrimary: '#0c4a6e',
    textSecondary: '#0369a1',
    textMuted: '#0284c7',
    accent: '#0284c7',
    accentSoft: 'rgba(2, 132, 199, 0.14)',
    accentText: '#0369a1',
    peerBubbleBg: '#e0f2fe',
    peerBubbleText: '#0c4a6e',
    selfBubbleBg: '#0284c7',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.14)',
    e2eeBadgeText: '#047857',
    callBarBg: '#082f49',
  },
  'deep-navy': {
    bgCanvas: '#0b0f19',
    bgSurface: '#131c2e',
    bgElevated: '#1a263e',
    border: '#23324e',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    accent: '#3b82f6',
    accentSoft: 'rgba(59, 130, 246, 0.2)',
    accentText: '#93c5fd',
    peerBubbleBg: '#1a263e',
    peerBubbleText: '#f8fafc',
    selfBubbleBg: '#2563eb',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.2)',
    e2eeBadgeText: '#6ee7b7',
    callBarBg: '#080c14',
  },
  'forest-emerald': {
    bgCanvas: '#09120e',
    bgSurface: '#11221b',
    bgElevated: '#172e24',
    border: '#1e3d30',
    textPrimary: '#ecfdf5',
    textSecondary: '#a7f3d0',
    textMuted: '#6ee7b7',
    accent: '#10b981',
    accentSoft: 'rgba(16, 185, 129, 0.2)',
    accentText: '#6ee7b7',
    peerBubbleBg: '#172e24',
    peerBubbleText: '#ecfdf5',
    selfBubbleBg: '#059669',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.22)',
    e2eeBadgeText: '#6ee7b7',
    callBarBg: '#050c09',
  },
  'cyber-violet': {
    bgCanvas: '#0b0813',
    bgSurface: '#140e24',
    bgElevated: '#1f1538',
    border: '#2b1d4a',
    textPrimary: '#faf5ff',
    textSecondary: '#e9d5ff',
    textMuted: '#c4b5fd',
    accent: '#8b5cf6',
    accentSoft: 'rgba(139, 92, 246, 0.22)',
    accentText: '#d8b4fe',
    peerBubbleBg: '#1f1538',
    peerBubbleText: '#faf5ff',
    selfBubbleBg: '#7c3aed',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.2)',
    e2eeBadgeText: '#6ee7b7',
    callBarBg: '#07050c',
  },
  'crimson-nebula': {
    bgCanvas: '#12090d',
    bgSurface: '#1f0f17',
    bgElevated: '#2d1521',
    border: '#3d1c2c',
    textPrimary: '#fff1f2',
    textSecondary: '#fecdd3',
    textMuted: '#fda4af',
    accent: '#f43f5e',
    accentSoft: 'rgba(244, 63, 94, 0.22)',
    accentText: '#fda4af',
    peerBubbleBg: '#2d1521',
    peerBubbleText: '#fff1f2',
    selfBubbleBg: '#e11d48',
    selfBubbleText: '#ffffff',
    e2eeBadgeBg: 'rgba(16, 185, 129, 0.2)',
    e2eeBadgeText: '#6ee7b7',
    callBarBg: '#0b0508',
  },
};

export const ThemePreviewDrawer: React.FC<ThemePreviewDrawerProps> = ({ isOpen, onClose }) => {
  const { theme, setTheme } = useTheme();
  const [committedThemeId, setCommittedThemeId] = useState<ColorTheme>(theme);
  const [stagedThemeId, setStagedThemeId] = useState<ColorTheme>(theme);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [liveSyncWorkspace, setLiveSyncWorkspace] = useState<boolean>(false);
  const [previewTab, setPreviewTab] = useState<'workspace' | 'call'>('workspace');
  const [justApplied, setJustApplied] = useState<boolean>(false);

  // Sync staged & committed theme when drawer opens
  useEffect(() => {
    if (isOpen) {
      setCommittedThemeId(theme);
      setStagedThemeId(theme);
      setJustApplied(false);
    }
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (liveSyncWorkspace && theme !== committedThemeId) {
          setTheme(committedThemeId);
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, liveSyncWorkspace, theme, committedThemeId, setTheme, onClose]);

  if (!isOpen) return null;

  const stagedOption: ThemeOption =
    THEME_OPTIONS.find((t) => t.id === stagedThemeId) || THEME_OPTIONS[0];
  const visual = THEME_VISUAL_MAP[stagedThemeId] || THEME_VISUAL_MAP['slate-pro'];
  // Use the active workspace theme for the drawer shell itself so contrast is always 100% crisp
  const shell = THEME_VISUAL_MAP[theme] || THEME_VISUAL_MAP['slate-pro'];

  const filteredThemes = THEME_OPTIONS.filter((opt) =>
    categoryFilter === 'all' ? true : opt.category === categoryFilter
  );

  const renderThemeIcon = (iconName: ThemeOption['iconName'], className = 'w-4 h-4') => {
    switch (iconName) {
      case 'sun':
        return <Sun className={className} />;
      case 'moon':
        return <Moon className={className} />;
      case 'leaf':
        return <Leaf className={className} />;
      case 'shield':
        return <Shield className={className} />;
      case 'snowflake':
        return <Snowflake className={className} />;
      case 'flame':
        return <Flame className={className} />;
    }
  };

  const handleSelectStagedTheme = (id: ColorTheme) => {
    setStagedThemeId(id);
    setJustApplied(false);
    if (liveSyncWorkspace) {
      setTheme(id);
    }
  };

  const handleToggleLiveSync = () => {
    const next = !liveSyncWorkspace;
    setLiveSyncWorkspace(next);
    if (next) {
      setTheme(stagedThemeId);
    } else {
      setTheme(committedThemeId);
    }
  };

  const handleApplyTheme = () => {
    setTheme(stagedThemeId);
    setCommittedThemeId(stagedThemeId);
    setJustApplied(true);
    setTimeout(() => {
      setJustApplied(false);
    }, 2200);
  };

  const handleCancelAndRevert = () => {
    if (theme !== committedThemeId) {
      setTheme(committedThemeId);
    }
    setStagedThemeId(committedThemeId);
    onClose();
  };

  const hasUnappliedChanges = stagedThemeId !== committedThemeId;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Backdrop click */}
      <div className="flex-1" onClick={handleCancelAndRevert} />

      {/* Slide-over Drawer Panel */}
      <aside
        role="dialog"
        aria-label="Theme Preview Drawer"
        className="relative w-full max-w-2xl border-l h-full flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200"
        style={{
          backgroundColor: shell.bgCanvas,
          borderColor: shell.border,
          color: shell.textPrimary,
        }}
      >
        {/* Top Drawer Header */}
        <div
          className="px-4 sm:px-6 py-3.5 sm:py-4 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: shell.bgSurface,
            borderColor: shell.border,
          }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <TeamPulseLogo className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2
                  className="text-sm sm:text-base font-bold tracking-tight truncate"
                  style={{ color: shell.textPrimary }}
                >
                  Theme Preview Studio
                </h2>
                <span
                  className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0"
                  style={{
                    backgroundColor: shell.accentSoft,
                    color: shell.accentText,
                    borderColor: shell.accent,
                  }}
                >
                  6 Curated Palettes
                </span>
              </div>
              <p className="text-[11px] sm:text-xs truncate" style={{ color: shell.textSecondary }}>
                Inspect a live visual demonstration of each theme before applying it.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancelAndRevert}
            className="p-2 rounded-xl transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: shell.bgElevated,
              color: shell.textSecondary,
            }}
            title="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Interactive Visual Demonstration Stage */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: shell.textSecondary }}
                >
                  Visual Demonstration:
                </span>
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-md border"
                  style={{
                    backgroundColor: visual.accentSoft,
                    color: visual.accentText,
                    borderColor: visual.accent,
                  }}
                >
                  {renderThemeIcon(stagedOption.iconName, 'w-3.5 h-3.5')}
                  {stagedOption.name}
                </span>
                {stagedThemeId === committedThemeId && (
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: shell.e2eeBadgeBg,
                      color: shell.e2eeBadgeText,
                    }}
                  >
                    Active Workspace Theme
                  </span>
                )}
              </div>

              {/* View Mode Switcher (Chat Workspace vs E2EE Video Call View) */}
              <div
                className="inline-flex rounded-xl p-1 border text-xs"
                style={{
                  backgroundColor: shell.bgSurface,
                  borderColor: shell.border,
                }}
              >
                <button
                  type="button"
                  onClick={() => setPreviewTab('workspace')}
                  className="px-3 py-1 rounded-lg font-semibold transition-all text-[11px] cursor-pointer"
                  style={
                    previewTab === 'workspace'
                      ? {
                          backgroundColor: shell.accent,
                          color: '#ffffff',
                        }
                      : {
                          color: shell.textSecondary,
                        }
                  }
                >
                  Chat & Channels
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('call')}
                  className="px-3 py-1 rounded-lg font-semibold transition-all text-[11px] cursor-pointer"
                  style={
                    previewTab === 'call'
                      ? {
                          backgroundColor: shell.accent,
                          color: '#ffffff',
                        }
                      : {
                          color: shell.textSecondary,
                        }
                  }
                >
                  E2EE Call Stage
                </button>
              </div>
            </div>

            {/* Miniature Live Workspace Demonstration Window */}
            <div
              className="rounded-2xl overflow-hidden border shadow-xl transition-colors duration-300"
              style={{
                backgroundColor: visual.bgCanvas,
                borderColor: visual.border,
                color: visual.textPrimary,
              }}
            >
              {/* Mock Top Navbar */}
              <div
                className="px-3 sm:px-4 py-2.5 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: visual.bgSurface,
                  borderColor: visual.border,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TeamPulseLogo className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg shrink-0" />
                  <span className="text-xs font-bold tracking-tight truncate" style={{ color: visual.textPrimary }}>
                    TeamPulse Workspace
                  </span>
                  <span
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold shrink-0"
                    style={{
                      backgroundColor: visual.e2eeBadgeBg,
                      color: visual.e2eeBadgeText,
                    }}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    AES-256-GCM E2EE
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: visual.bgElevated,
                      color: visual.textSecondary,
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Available
                  </span>
                </div>
              </div>

              {previewTab === 'workspace' ? (
                /* Workspace Split View (Sidebar + Encrypted Chat Area) */
                <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[250px]">
                  {/* Mock Sidebar */}
                  <div
                    className="sm:col-span-4 border-b sm:border-b-0 sm:border-r p-3 flex flex-col justify-between"
                    style={{
                      backgroundColor: visual.bgSurface,
                      borderColor: visual.border,
                    }}
                  >
                    <div className="space-y-3">
                      <div>
                        <div
                          className="text-[10px] font-bold uppercase tracking-wider mb-1.5"
                          style={{ color: visual.textMuted }}
                        >
                          Encrypted Channels
                        </div>
                        <div className="space-y-1">
                          <div
                            className="px-2 py-1.5 rounded-lg flex items-center justify-between text-xs font-semibold"
                            style={{
                              backgroundColor: visual.accentSoft,
                              color: visual.accentText,
                            }}
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Hash className="w-3 h-3" />
                              family
                            </span>
                            <Lock className="w-2.5 h-2.5 shrink-0" />
                          </div>
                          <div
                            className="px-2 py-1 rounded-lg flex items-center justify-between text-xs"
                            style={{ color: visual.textSecondary }}
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Hash className="w-3 h-3" />
                              security-ops
                            </span>
                            <span
                              className="text-[10px] font-mono px-1.5 rounded"
                              style={{
                                backgroundColor: visual.bgElevated,
                                color: visual.textPrimary,
                              }}
                            >
                              2
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div
                          className="text-[10px] font-bold uppercase tracking-wider mb-1.5"
                          style={{ color: visual.textMuted }}
                        >
                          Team Presence
                        </div>
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="truncate font-medium" style={{ color: visual.textPrimary }}>
                              Anu (You)
                            </span>
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="truncate" style={{ color: visual.textSecondary }}>
                              Mantra G.
                            </span>
                            <span className="w-2 h-2 rounded-full bg-amber-400" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Active Voice/Video Call Mini Bar */}
                    <div
                      className="p-2 rounded-xl flex items-center justify-between text-white mt-2"
                      style={{ backgroundColor: visual.callBarBg }}
                    >
                      <div className="flex items-center gap-1.5">
                        <PhoneCall className="w-3 h-3 text-emerald-400" />
                        <span className="text-[10px] font-semibold">E2EE Voice</span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-300 tabular-nums">
                        04:18
                      </span>
                    </div>
                  </div>

                  {/* Mock Chat Area */}
                  <div
                    className="sm:col-span-8 p-3.5 flex flex-col justify-between"
                    style={{ backgroundColor: visual.bgCanvas }}
                  >
                    <div className="space-y-2.5">
                      {/* Incoming Encrypted Message */}
                      <div className="flex items-start gap-2">
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                          style={{
                            backgroundColor: visual.accentSoft,
                            color: visual.accentText,
                          }}
                        >
                          MG
                        </div>
                        <div
                          className="p-2.5 rounded-2xl rounded-tl-xs max-w-[85%] text-xs border"
                          style={{
                            backgroundColor: visual.peerBubbleBg,
                            color: visual.peerBubbleText,
                            borderColor: visual.border,
                          }}
                        >
                          <div className="flex items-center justify-between gap-3 mb-0.5">
                            <span className="font-bold text-[10px]">Mantra Gondaliya</span>
                            <span className="text-[9px] font-mono opacity-75 tabular-nums">
                              14:20 • AES-256
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug">
                            Voice & video streams are locked with DTLS-SRTP + AES-256-GCM. Ready for the design review?
                          </p>
                        </div>
                      </div>

                      {/* Outgoing Encrypted Message */}
                      <div className="flex justify-end">
                        <div
                          className="p-2.5 rounded-2xl rounded-tr-xs max-w-[82%] text-xs shadow-xs"
                          style={{
                            backgroundColor: visual.selfBubbleBg,
                            color: visual.selfBubbleText,
                          }}
                        >
                          <p className="text-[11px] leading-snug">
                            Previewing the <strong>{stagedOption.name}</strong> theme right now—contrast and E2EE badges look crisp!
                          </p>
                          <div className="flex items-center justify-end gap-1 mt-1 text-[9px] opacity-85 font-mono tabular-nums">
                            <Lock className="w-2.5 h-2.5" />
                            <span>GCM Tag Verified • 14:21</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mock Message Composer */}
                    <div
                      className="mt-3 p-1.5 rounded-xl border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: visual.bgSurface,
                        borderColor: visual.border,
                      }}
                    >
                      <div className="flex items-center gap-1.5 pl-1.5">
                        <BarChart2 className="w-3.5 h-3.5" style={{ color: visual.textMuted }} />
                        <span className="text-[11px]" style={{ color: visual.textMuted }}>
                          Encrypted message in #family...
                        </span>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white inline-flex items-center gap-1"
                        style={{ backgroundColor: visual.accent }}
                      >
                        <Send className="w-2.5 h-2.5" />
                        Send
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                /* E2EE Video & Voice Call Stage Demonstration */
                <div
                  className="p-4 min-h-[250px] flex flex-col justify-between"
                  style={{ backgroundColor: visual.callBarBg }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                        DTLS-SRTP + AES-256-GCM Call
                      </span>
                      <span className="text-xs font-mono text-slate-300 tabular-nums">08:42</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      Safety Code: 4829 1044 9921
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 my-3">
                    <div
                      className="rounded-xl p-4 border flex flex-col items-center justify-center gap-2"
                      style={{
                        backgroundColor: visual.bgSurface,
                        borderColor: visual.border,
                      }}
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white"
                        style={{ backgroundColor: visual.accent }}
                      >
                        AN
                      </div>
                      <span className="text-xs font-semibold" style={{ color: visual.textPrimary }}>
                        Anu (Local Camera)
                      </span>
                      <span className="text-[10px] font-mono text-emerald-500">
                        E2EE Outbound Stream
                      </span>
                    </div>

                    <div
                      className="rounded-xl p-4 border flex flex-col items-center justify-center gap-2"
                      style={{
                        backgroundColor: visual.bgElevated,
                        borderColor: visual.accent,
                      }}
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm"
                        style={{
                          backgroundColor: visual.accentSoft,
                          color: visual.accentText,
                        }}
                      >
                        MG
                      </div>
                      <span className="text-xs font-semibold" style={{ color: visual.textPrimary }}>
                        Mantra G. (Peer)
                      </span>
                      <span className="text-[10px] font-mono text-emerald-500">
                        Verified DTLS Fingerprint
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <span
                      className="px-3 py-1 rounded-lg text-[10px] font-bold text-white inline-flex items-center gap-1"
                      style={{ backgroundColor: visual.accent }}
                    >
                      <Video className="w-3 h-3" /> HD Video E2EE
                    </span>
                    <span className="px-3 py-1 rounded-lg text-[10px] font-bold bg-rose-600 text-white">
                      End Call
                    </span>
                  </div>
                </div>
              )}

              {/* Color Token Bar Footer */}
              <div
                className="px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums"
                style={{
                  backgroundColor: visual.bgSurface,
                  borderColor: visual.border,
                  color: visual.textMuted,
                }}
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-white/20"
                      style={{ backgroundColor: visual.bgCanvas }}
                    />
                    BG {visual.bgCanvas}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-white/20"
                      style={{ backgroundColor: visual.bgSurface }}
                    />
                    Surface {visual.bgSurface}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-white/20"
                      style={{ backgroundColor: visual.accent }}
                    />
                    Accent {visual.accent}
                  </span>
                </div>
                <span className="uppercase font-semibold">{stagedOption.category} theme</span>
              </div>
            </div>

            {/* Optional Live Full-Workspace Sync Switch */}
            <div
              className="flex items-center justify-between px-4 py-3 rounded-xl border"
              style={{
                backgroundColor: shell.bgSurface,
                borderColor: shell.border,
              }}
            >
              <div className="flex items-center gap-2.5">
                <Eye className="w-4 h-4 shrink-0" style={{ color: shell.accent }} />
                <div>
                  <span
                    className="text-xs font-semibold block"
                    style={{ color: shell.textPrimary }}
                  >
                    Live Full-Workspace Preview
                  </span>
                  <span className="text-[11px]" style={{ color: shell.textSecondary }}>
                    Temporarily reflect staged theme across the entire app behind this drawer before saving.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleLiveSync}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer"
                style={
                  liveSyncWorkspace
                    ? {
                        backgroundColor: shell.accent,
                        color: '#ffffff',
                        borderColor: shell.accent,
                      }
                    : {
                        backgroundColor: shell.bgElevated,
                        color: shell.textPrimary,
                        borderColor: shell.border,
                      }
                }
              >
                {liveSyncWorkspace ? 'Live Sync: ON' : 'Live Sync: OFF'}
              </button>
            </div>
          </div>

          {/* Theme Gallery Selection Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: shell.textSecondary }}
              >
                Select a Theme to Preview ({filteredThemes.length})
              </h3>
              <div
                className="inline-flex rounded-xl p-1 border text-[11px]"
                style={{
                  backgroundColor: shell.bgSurface,
                  borderColor: shell.border,
                }}
              >
                {(['all', 'light', 'dark'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className="px-2.5 py-1 rounded-lg font-semibold capitalize transition-all cursor-pointer"
                    style={
                      categoryFilter === cat
                        ? {
                            backgroundColor: shell.accent,
                            color: '#ffffff',
                          }
                        : {
                            color: shell.textSecondary,
                          }
                    }
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredThemes.map((opt) => {
                const isStaged = opt.id === stagedThemeId;
                const isCommitted = opt.id === committedThemeId;
                const optTokens = THEME_VISUAL_MAP[opt.id];

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectStagedTheme(opt.id)}
                    className="group text-left p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 cursor-pointer"
                    style={{
                      backgroundColor: isStaged ? shell.bgElevated : shell.bgSurface,
                      borderColor: isStaged ? opt.accentColor : shell.border,
                      boxShadow: isStaged ? `0 0 0 2px ${opt.accentColor}40` : undefined,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                          style={{ backgroundColor: opt.accentColor }}
                        >
                          {renderThemeIcon(opt.iconName, 'w-4 h-4')}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="text-xs font-bold"
                              style={{ color: shell.textPrimary }}
                            >
                              {opt.name}
                            </span>
                            {isCommitted && (
                              <span
                                className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: shell.e2eeBadgeBg,
                                  color: shell.e2eeBadgeText,
                                }}
                              >
                                Applied
                              </span>
                            )}
                          </div>
                          <p className="text-[11px]" style={{ color: shell.textSecondary }}>
                            {opt.tagline}
                          </p>
                        </div>
                      </div>
                      <div
                        className="w-5 h-5 rounded-full flex items-center justify-center border shrink-0"
                        style={
                          isStaged
                            ? {
                                backgroundColor: opt.accentColor,
                                borderColor: opt.accentColor,
                                color: '#ffffff',
                              }
                            : {
                                borderColor: shell.border,
                                color: 'transparent',
                              }
                        }
                      >
                        <Check className="w-3 h-3" />
                      </div>
                    </div>

                    {/* Mini UI Swatch Strip */}
                    <div
                      className="rounded-xl p-2 border flex items-center justify-between"
                      style={{
                        backgroundColor: optTokens.bgCanvas,
                        borderColor: optTokens.border,
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded-md border border-white/20"
                          style={{ backgroundColor: optTokens.bgSurface }}
                          title={`Surface: ${optTokens.bgSurface}`}
                        />
                        <span
                          className="w-4 h-4 rounded-md border border-white/20"
                          style={{ backgroundColor: optTokens.bgElevated }}
                          title={`Elevated: ${optTokens.bgElevated}`}
                        />
                        <span
                          className="w-4 h-4 rounded-md"
                          style={{ backgroundColor: optTokens.accent }}
                          title={`Accent: ${optTokens.accent}`}
                        />
                      </div>
                      <span
                        className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded"
                        style={{
                          backgroundColor: optTokens.selfBubbleBg,
                          color: optTokens.selfBubbleText,
                        }}
                      >
                        {opt.category.toUpperCase()}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Drawer Footer with Apply & Revert Actions */}
        <div
          className="px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: shell.bgSurface,
            borderColor: shell.border,
          }}
        >
          <div className="text-xs" style={{ color: shell.textSecondary }}>
            {justApplied ? (
              <span
                className="inline-flex items-center gap-1.5 font-semibold"
                style={{ color: shell.e2eeBadgeText }}
              >
                <Check className="w-4 h-4" />
                {stagedOption.name} applied to your workspace!
              </span>
            ) : hasUnappliedChanges ? (
              <span>
                Previewing <strong style={{ color: shell.textPrimary }}>{stagedOption.name}</strong> (not yet applied)
              </span>
            ) : (
              <span>
                Currently using <strong style={{ color: shell.textPrimary }}>{stagedOption.name}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {hasUnappliedChanges && (
              <button
                type="button"
                onClick={() => {
                  setStagedThemeId(committedThemeId);
                  if (liveSyncWorkspace) {
                    setTheme(committedThemeId);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
                style={{
                  backgroundColor: shell.bgElevated,
                  color: shell.textPrimary,
                  borderColor: shell.border,
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={handleCancelAndRevert}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: shell.bgElevated,
                color: shell.textPrimary,
              }}
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleApplyTheme}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              style={{ backgroundColor: stagedOption.accentColor }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {stagedThemeId === committedThemeId ? 'Theme Applied' : `Apply ${stagedOption.name}`}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
