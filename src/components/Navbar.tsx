import React, { useState } from 'react';
import {
  ShieldCheck,
  Bell,
  LogIn,
  LogOut,
  ChevronDown,
  Sparkles,
  Smartphone,
  Lock,
  Edit3,
  Check,
  PhoneCall,
  BarChart3,
  User,
  Trash2,
  Sun,
  Moon,
  Leaf,
  Flame,
  Shield,
  Snowflake,
  Palette,
  Languages,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PresenceStatus } from '../types';
import { PresenceBadge } from './PresenceBadge';
import { notificationService } from '../services/notifications';
import { TeamPulseLogo } from './TeamPulseLogo';
import { ResponsiveImage } from './ResponsiveImage';
import { useLanguage } from '../context/LanguageContext';

interface NavbarProps {
  onOpenNotifications: () => void;
  onOpenSecurity: () => void;
  onOpenAuthModal: () => void;
  onOpenCallLogs: () => void;
  onOpenCallAnalytics?: () => void;
  onStartRoomCall: (type: 'video' | 'voice') => void;
  onOpenProfile?: () => void;
  onOpenThemePreview?: () => void;
  onOpenLanguageSettings?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenNotifications,
  onOpenSecurity,
  onOpenAuthModal,
  onOpenCallLogs,
  onOpenCallAnalytics,
  onStartRoomCall,
  onOpenProfile,
  onOpenThemePreview,
  onOpenLanguageSettings,
}) => {
  const {
    currentUser,
    userProfile,
    presenceStatus,
    customStatus,
    updatePresence,
    removeProfilePhoto,
    signOut,
  } = useAuth();
  const { theme, setTheme, toggleTheme, availableThemes } = useTheme();
  const {
    currentLanguage,
    currentLanguageObj,
    setLanguage,
    autoTranslate,
    setAutoTranslate,
    t,
    supportedLanguages,
  } = useLanguage();
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [editingCustomStatus, setEditingCustomStatus] = useState(false);
  const [customInput, setCustomInput] = useState(customStatus || '');

  const prefs = notificationService.getPreferences();

  const handleSelectStatus = async (status: PresenceStatus) => {
    await updatePresence(status);
    setShowStatusMenu(false);
  };

  const handleSaveCustomStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePresence(presenceStatus, customInput.trim());
    setEditingCustomStatus(false);
    setShowStatusMenu(false);
  };

  const handleQuickRemovePhoto = async () => {
    setShowProfileMenu(false);
    try {
      await removeProfilePhoto();
    } catch (err: any) {
      notificationService.notifyDirect('Photo Update Error', 'Could not remove photo: ' + (err.message || 'Permission denied'));
    }
  };

  return (
    <header className="pt-safe px-2.5 sm:px-5 lg:px-6 bg-white border-b border-slate-200 sticky top-0 z-30 select-none shrink-0 overflow-visible">
      <div className="h-13 sm:h-16 w-full flex items-center justify-between gap-2 lg:gap-4">
        {/* Brand & Logo */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
        <TeamPulseLogo className="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 shrink-0 cursor-pointer hover:scale-105 transition-transform" />
        <div className="min-w-0 overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-hidden">
            <h1 className="font-bold text-slate-900 tracking-tight text-sm sm:text-base lg:text-lg shrink-0 whitespace-nowrap">
              TeamPulse
            </h1>
            <span className="hidden 2xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              Live Team Room
            </span>
          </div>
          <p className="text-[11px] text-slate-500 hidden xl:block truncate max-w-[200px] 2xl:max-w-[260px]">
            AV1/VP9 SVC • Edge SFU • SFrame E2EE
          </p>
        </div>
      </div>

      {/* Middle: E2EE & Edge SFU Security Pill */}
      <div className="hidden lg:flex items-center shrink-0 mx-auto">
        <button
          onClick={onOpenSecurity}
          className="group px-3 py-1.5 rounded-full bg-slate-50 hover:bg-white border border-slate-200 hover:border-emerald-400 shadow-xs flex items-center gap-1.5 xl:gap-2 transition-all cursor-pointer whitespace-nowrap"
          title="Configure Video Quality Mode (Data Saver, HD, Auto, 4K Studio), SFU Edge Routing, TURN/TLS:443 & SFrame E2EE"
        >
          <div className="w-2 h-2 rounded-full bg-emerald-500 group-hover:animate-ping shrink-0" />
          <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 group-hover:text-emerald-800">
            SFU + SFrame E2EE (TURN:443 • No VPN)
          </span>
          <span className="hidden 2xl:inline-block text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
            AV1/VP9 SVC
          </span>
        </button>
      </div>

      {/* Right Controls: Presence, Notifications & Profile */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Presence Selector Pill */}
        <div className="relative">
          <button
            onClick={() => {
              setShowStatusMenu(!showStatusMenu);
              setShowThemeMenu(false);
              setShowProfileMenu(false);
            }}
            aria-label="Set Presence Status"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-white border border-slate-200 hover:border-indigo-400 shadow-xs transition-all text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap"
            title="Set Presence Status"
          >
            <PresenceBadge status={presenceStatus} size="sm" />
            <span className="capitalize hidden sm:inline">{presenceStatus === 'afk' ? 'AFK' : presenceStatus}</span>
            <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
          </button>

          {/* Status Dropdown */}
          {showStatusMenu && (
            <>
              <div
                className="fixed inset-0 z-30 bg-black/10 sm:bg-transparent"
                onClick={() => setShowStatusMenu(false)}
              />
              <div className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 max-w-sm mx-auto sm:max-w-none bg-white border border-slate-200 rounded-2xl shadow-xl p-2.5 sm:p-2 z-40 animate-in fade-in-50 duration-150 text-slate-800">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Set Presence Status
                </div>

              {/* Status options */}
              <div className="space-y-1">
                {(['available', 'away', 'busy', 'afk'] as PresenceStatus[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => handleSelectStatus(st)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                      presenceStatus === st
                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <PresenceBadge status={st} size="sm" />
                      <span className="capitalize">{st === 'afk' ? 'AFK' : st}</span>
                    </div>
                    {presenceStatus === st && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </button>
                ))}
              </div>

              {/* Custom Status Note */}
              <div className="mt-2 pt-2 border-t border-slate-200">
                {editingCustomStatus ? (
                  <form onSubmit={handleSaveCustomStatus} className="p-1">
                    <input
                      type="text"
                      maxLength={80}
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="e.g., In meeting, Focusing..."
                      className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
                      autoFocus
                    />
                    <div className="flex items-center justify-end gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={() => setEditingCustomStatus(false)}
                        className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    onClick={() => {
                      setCustomInput(customStatus || '');
                      setEditingCustomStatus(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-slate-50 text-xs text-slate-600 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">
                      {customStatus ? `"${customStatus}"` : 'Set custom status note...'}
                    </span>
                  </button>
                )}
              </div>
            </div>
            </>
          )}
        </div>

        {/* Call Logs History Button (Desktop & Tablet only; mobile users have bottom nav Calls tab) */}
        {/* Call Logs History Button */}
        <button
          onClick={onOpenCallLogs}
          className="hidden md:flex relative p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-slate-600 hover:text-slate-900 transition-colors shadow-xs items-center gap-1.5"
          title="Call History & Logs"
        >
          <PhoneCall className="w-4 h-4 text-indigo-600" />
          <span className="text-xs font-semibold">Call Logs</span>
        </button>

        {/* Call Analytics Dashboard Button (Powered by Cloud SQL & Recharts) */}
        {onOpenCallAnalytics && (
          <button
            onClick={onOpenCallAnalytics}
            className="hidden sm:flex relative p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 hover:border-indigo-400 text-indigo-700 transition-colors shadow-xs items-center gap-1.5"
            title="Team Call Analytics & Activity Dashboard"
          >
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold">{t('callAnalytics', 'Call Analytics')}</span>
          </button>
        )}

        {/* Interactive Language Dropdown & Quick Switcher */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowLanguageMenu(!showLanguageMenu);
              setShowStatusMenu(false);
              setShowProfileMenu(false);
              setShowThemeMenu(false);
            }}
            className="relative p-1.5 sm:p-2 rounded-xl bg-slate-50 hover:bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 hover:text-indigo-600 transition-colors shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
            title={`${t('language', 'Language')}: ${currentLanguage}${autoTranslate ? ' (' + t('autoTranslateOn', 'Auto-Translate ON') + ')' : ''}`}
          >
            <span className="text-sm select-none">{currentLanguageObj.flag}</span>
            <span className="hidden xl:inline text-xs font-semibold text-slate-800">
              {currentLanguage}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
            {autoTranslate && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                title={t('autoTranslateOn', 'Auto-translate is enabled')}
              />
            )}
          </button>

          {showLanguageMenu && (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/10 sm:bg-transparent"
                onClick={() => setShowLanguageMenu(false)}
              />
              <div className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 max-w-sm mx-auto sm:max-w-none bg-white border border-slate-200 rounded-2xl shadow-xl p-2.5 sm:p-2 z-50 text-slate-800 animate-in fade-in zoom-in-95">
                <div className="px-2.5 py-1.5 border-b border-slate-100 flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {t('language', 'Language')}
                  </span>
                  <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoTranslate}
                      onChange={(e) => setAutoTranslate(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span>{t('autoTranslate', 'Auto-Translate')}</span>
                  </label>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-0.5">
                  {supportedLanguages.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => {
                        setLanguage(l.name);
                        setShowLanguageMenu(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs text-left transition-colors cursor-pointer ${
                        currentLanguage.toLowerCase() === l.name.toLowerCase()
                          ? 'bg-indigo-50 text-indigo-700 font-bold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{l.flag}</span>
                        <span>{l.name}</span>
                      </span>
                      <span className="text-[10px] text-slate-400">{l.nativeName}</span>
                    </button>
                  ))}
                </div>

                {onOpenLanguageSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowLanguageMenu(false);
                      onOpenLanguageSettings();
                    }}
                    className="w-full mt-1.5 pt-1.5 border-t border-slate-100 text-center text-xs font-semibold text-indigo-600 hover:text-indigo-800 py-1 transition-colors cursor-pointer"
                  >
                    {t('aiTranslation', 'More languages & test...')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Notifications Button */}
        <button
          onClick={onOpenNotifications}
          className="relative p-1.5 sm:p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-slate-600 hover:text-slate-900 transition-colors shadow-xs shrink-0"
          title="Notification Preferences & Color Theme"
        >
          <Bell className="w-4 h-4" />
          {prefs.doNotDisturb && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
          )}
        </button>

        {/* Quick Theme Selector Pill & Dropdown */}
        <div className="relative shrink-0">
          <button
            onClick={() => {
              setShowThemeMenu(!showThemeMenu);
              setShowStatusMenu(false);
              setShowProfileMenu(false);
            }}
            className="relative p-1.5 sm:p-2 rounded-xl bg-slate-50 hover:bg-white border border-slate-200 hover:border-indigo-400 text-slate-600 hover:text-slate-900 transition-colors shadow-xs flex items-center gap-1"
            title={`Color Theme: ${availableThemes.find((t) => t.id === theme)?.name || theme} (Click to switch or Alt+T)`}
          >
            {theme === 'deep-navy' ? (
              <Moon className="w-4 h-4 text-sky-400" />
            ) : theme === 'forest-emerald' ? (
              <Leaf className="w-4 h-4 text-emerald-500" />
            ) : theme === 'cyber-violet' ? (
              <Shield className="w-4 h-4 text-purple-400" />
            ) : theme === 'crimson-nebula' ? (
              <Flame className="w-4 h-4 text-rose-500" />
            ) : theme === 'nordic-frost' ? (
              <Snowflake className="w-4 h-4 text-blue-500" />
            ) : (
              <Sun className="w-4 h-4 text-indigo-600" />
            )}
            <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
          </button>

          {/* Theme Dropdown Menu */}
          {showThemeMenu && (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/10 sm:bg-transparent"
                onClick={() => setShowThemeMenu(false)}
              />
              <div className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 max-w-sm mx-auto sm:max-w-none bg-white border border-slate-200 rounded-2xl shadow-2xl p-2.5 sm:p-2 z-50 animate-in fade-in-50 duration-150 text-slate-800">
                <div className="px-3 py-1.5 flex items-center justify-between border-b border-slate-200 pb-2 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Select Color Theme
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                    Alt+T
                  </span>
                </div>

                {/* 6 Theme Options */}
                <div className="space-y-1">
                  {availableThemes.map((opt) => {
                    const isSelected = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setTheme(opt.id);
                          setShowThemeMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                          isSelected
                            ? 'bg-indigo-50 text-indigo-700 font-bold'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            style={{ backgroundColor: opt.previewBg, borderColor: opt.previewBorder }}
                            className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 shadow-2xs"
                          >
                            {opt.iconName === 'sun' && <Sun className="w-3 h-3 text-indigo-600" />}
                            {opt.iconName === 'moon' && <Moon className="w-3 h-3 text-sky-400" />}
                            {opt.iconName === 'leaf' && <Leaf className="w-3 h-3 text-emerald-400" />}
                            {opt.iconName === 'flame' && <Flame className="w-3 h-3 text-rose-500" />}
                            {opt.iconName === 'shield' && <Shield className="w-3 h-3 text-purple-400" />}
                            {opt.iconName === 'snowflake' && <Snowflake className="w-3 h-3 text-blue-500" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span>{opt.name}</span>
                              <span className="text-[9px] text-slate-400 capitalize font-normal">
                                • {opt.category}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Open Theme Preview Drawer + Quick Cycle Buttons */}
                <div className="mt-2 pt-2 border-t border-slate-200 space-y-1">
                  {onOpenThemePreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowThemeMenu(false);
                        onOpenThemePreview();
                      }}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Open Theme Preview Drawer</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      toggleTheme();
                      setShowThemeMenu(false);
                    }}
                    className="w-full text-center py-1.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Cycle Next Theme (Alt+T)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Direct Theme Preview Drawer Button (Desktop / Tablet) */}
        {onOpenThemePreview && (
          <button
            type="button"
            onClick={onOpenThemePreview}
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-400 text-slate-700 hover:text-slate-900 transition-colors shadow-xs shrink-0 cursor-pointer"
            title="Open Theme Preview Studio Drawer"
          >
            <Palette className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden 2xl:inline text-xs font-semibold">Theme Preview</span>
          </button>
        )}

        {/* Prominent Google Sign-In Button when not signed in with a Google Account */}
        {(!currentUser || currentUser.isAnonymous) && (
          <button
            onClick={onOpenAuthModal}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
            title="Sign in with your Google Account to sync chats, calls & presence across all devices"
          >
            <svg className="w-3.5 h-3.5 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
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
            <span className="hidden sm:inline">Google Sign In</span>
            <span className="sm:hidden">Sign In</span>
          </button>
        )}

        {/* User Account / Profile Menu */}
        {currentUser && !currentUser.isAnonymous && (
          <div className="relative shrink-0">
            <button
              onClick={() => {
                setShowProfileMenu(!showProfileMenu);
                setShowStatusMenu(false);
                setShowThemeMenu(false);
              }}
              className="flex items-center gap-1.5 sm:gap-2 p-1 pl-1.5 sm:pl-2 sm:pr-2.5 rounded-full bg-slate-50 hover:bg-white border border-slate-200 hover:border-indigo-400 transition-all shadow-xs cursor-pointer"
              title={`${userProfile?.displayName || currentUser.displayName || 'Profile'} • Click to view or edit profile`}
            >
              <div className="relative w-7 h-7 rounded-full overflow-hidden bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-800 shrink-0">
                {(userProfile?.photoURL || currentUser.photoURL) ? (
                  <ResponsiveImage
                    src={userProfile?.photoURL || currentUser.photoURL || ''}
                    alt={userProfile?.displayName || currentUser.displayName || 'Profile'}
                    variant="avatar-xs"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (userProfile?.displayName || currentUser.displayName || currentUser.email || 'U')
                    .charAt(0)
                    .toUpperCase()
                )}
              </div>
              <span className="text-xs font-semibold text-slate-800 hidden md:inline truncate max-w-[110px]">
                {userProfile?.displayName || currentUser.displayName || 'Profile'}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:inline shrink-0" />
            </button>

            {/* Profile Dropdown */}
            {showProfileMenu && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/10 sm:bg-transparent"
                  onClick={() => setShowProfileMenu(false)}
                />
                <div className="fixed inset-x-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 max-w-sm mx-auto sm:max-w-none bg-white border border-slate-200 rounded-2xl shadow-xl p-3 z-50 animate-in fade-in-50 text-slate-800">
                  <div className="pb-3 border-b border-slate-200">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {userProfile?.displayName || currentUser.displayName || 'Team Member'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {currentUser.isAnonymous
                        ? 'Guest Session (Local device only)'
                        : currentUser.email}
                    </p>
                    {currentUser.isAnonymous ? (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenAuthModal();
                        }}
                        className="mt-2.5 w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign In with Google</span>
                      </button>
                    ) : (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                        <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Multi-device Google sync active</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 space-y-1">
                    {onOpenProfile && (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenProfile();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <User className="w-4 h-4 text-indigo-600" />
                        <span>Edit Profile & Avatar</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenCallLogs();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <PhoneCall className="w-4 h-4 text-indigo-600" />
                      <span>View Call Logs</span>
                    </button>

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenSecurity();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>View Security Fingerprint</span>
                    </button>

                    {!currentUser.isAnonymous && (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          signOut();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-600" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      </div>
    </header>
  );
};
