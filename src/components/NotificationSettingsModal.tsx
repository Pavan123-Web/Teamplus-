import React, { useState, useEffect } from 'react';
import {
  Bell,
  Volume2,
  VolumeX,
  Monitor,
  PhoneCall,
  MessageSquare,
  Users,
  Moon,
  Sun,
  Palette,
  X,
  Check,
  Headphones,
  Speaker,
  Smartphone,
  Play,
  Square,
  Radio,
  Leaf,
  Flame,
  Shield,
  Snowflake,
} from 'lucide-react';
import { notificationService } from '../services/notifications';
import { NotificationPreferences } from '../types';
import { useTheme } from '../context/ThemeContext';
import { soundSynthesizer, CallingSoundMode } from '../services/audio';
import { audioRoutingService, AudioOutputRoute } from '../services/audioRouting';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { theme, setTheme, availableThemes } = useTheme();
  const [prefs, setPrefs] = useState<NotificationPreferences>(notificationService.getPreferences());
  const [requestingDesktop, setRequestingDesktop] = useState(false);

  // Calling Sound Mode state with localStorage persistence
  const [callingSoundMode, setCallingSoundMode] = useState<CallingSoundMode>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('teampulse_calling_sound_mode') as CallingSoundMode) || 'call-window';
    }
    return 'call-window';
  });
  const [testingMode, setTestingMode] = useState<CallingSoundMode | null>(null);

  // Audio Route state & Bluetooth device info
  const [activeAudioRoute, setActiveAudioRoute] = useState<AudioOutputRoute>(
    audioRoutingService.getCurrentRoute()
  );
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState<string | null>(
    audioRoutingService.getConnectedBluetoothDevice()
  );

  useEffect(() => {
    if (isOpen) {
      setPrefs(notificationService.getPreferences());
      const bt = audioRoutingService.getConnectedBluetoothDevice();
      setBluetoothDeviceName(bt);
      setActiveAudioRoute(audioRoutingService.getCurrentRoute());
    } else {
      // Stop testing audio if modal is closed
      soundSynthesizer.stopCallingSound();
      setTestingMode(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      soundSynthesizer.stopCallingSound();
    };
  }, []);

  const handleSelectCallingSound = (mode: CallingSoundMode) => {
    setCallingSoundMode(mode);
    try {
      localStorage.setItem('teampulse_calling_sound_mode', mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handleToggleSoundTest = (mode: CallingSoundMode) => {
    if (testingMode === mode) {
      soundSynthesizer.stopCallingSound();
      setTestingMode(null);
    } else {
      soundSynthesizer.stopCallingSound();
      setTestingMode(mode);
      soundSynthesizer.startCallingSound(mode);
    }
  };

  const handleSelectAudioRoute = async (route: AudioOutputRoute) => {
    setActiveAudioRoute(route);
    await audioRoutingService.setRoute(route);
  };

  if (!isOpen) return null;

  const handleToggle = (key: keyof NotificationPreferences) => {
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    notificationService.savePreferences({ [key]: updated[key] });
  };

  const handleEnableDesktop = async () => {
    setRequestingDesktop(true);
    const granted = await notificationService.requestDesktopPermission();
    setRequestingDesktop(false);
    setPrefs(notificationService.getPreferences());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-slate-800">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Notification Preferences</h3>
              <p className="text-xs text-slate-500">Customize alerts, sounds, and team updates</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Do Not Disturb Banner */}
          <div
            onClick={() => handleToggle('doNotDisturb')}
            className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
              prefs.doNotDisturb
                ? 'bg-rose-50 border-rose-200 text-rose-900 shadow-xs'
                : 'bg-white border-slate-200 hover:border-indigo-400 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2 rounded-lg ${
                  prefs.doNotDisturb ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold">Do Not Disturb (DND)</p>
                <p className="text-xs text-slate-500">Mute all alert sounds and popup notifications</p>
              </div>
            </div>
            <div
              className={`w-11 h-6 flex items-center rounded-full p-1 duration-200 ${
                prefs.doNotDisturb ? 'bg-rose-500 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <div className="bg-white w-4 h-4 rounded-full shadow-md" />
            </div>
          </div>

          {/* Color Theme Selector (6 options: Slate Indigo, Deep Navy, Forest Emerald, Sunset Amber, Obsidian Black, Nordic Frost) */}
          <div className="space-y-3 p-4 rounded-xl border transition-all bg-slate-50/70 border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Color Themes</h4>
                  <p className="text-xs text-slate-500">
                    Personalize appearance for daylight focus, midnight comfort, or AMOLED efficiency
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 border border-slate-300/50">
                  Alt+T to cycle
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200">
                  {availableThemes.find((t) => t.id === theme)?.name || 'Custom'}
                </span>
              </div>
            </div>

            {/* 6 Theme Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {availableThemes.map((opt) => {
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    style={{
                      borderColor: isSelected ? opt.accentColor : undefined,
                    }}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all relative ${
                      isSelected
                        ? 'bg-indigo-500/10 ring-2 ring-indigo-500/50 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-indigo-400/50 hover:bg-slate-50/50'
                    }`}
                  >
                    <div
                      style={{
                        backgroundColor: opt.previewBg,
                        borderColor: opt.previewBorder,
                      }}
                      className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 shadow-xs"
                    >
                      {opt.iconName === 'sun' && <Sun className="w-4 h-4 text-indigo-600" />}
                      {opt.iconName === 'moon' && <Moon className="w-4 h-4 text-sky-400" />}
                      {opt.iconName === 'leaf' && <Leaf className="w-4 h-4 text-emerald-400" />}
                      {opt.iconName === 'flame' && <Flame className="w-4 h-4 text-rose-500" />}
                      {opt.iconName === 'shield' && <Shield className="w-4 h-4 text-purple-400" />}
                      {opt.iconName === 'snowflake' && <Snowflake className="w-4 h-4 text-blue-500" />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-stone-900">{opt.name}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-semibold uppercase ${
                              opt.category === 'dark'
                                ? 'bg-stone-800 text-stone-200'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {opt.category}
                          </span>
                        </div>
                        {isSelected && (
                          <div
                            style={{ backgroundColor: opt.accentColor }}
                            className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                        )}
                      </div>

                      <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">
                        {opt.tagline}
                      </p>

                      {/* Mini Swatches Preview */}
                      <div className="flex items-center gap-1 mt-1.5">
                        <span
                          style={{ backgroundColor: opt.previewBg }}
                          className="w-2.5 h-2.5 rounded-full border border-stone-400/40 inline-block shadow-2xs"
                          title="Background"
                        />
                        <span
                          style={{ backgroundColor: opt.previewSurface }}
                          className="w-2.5 h-2.5 rounded-full border border-stone-400/40 inline-block shadow-2xs"
                          title="Surface"
                        />
                        <span
                          style={{ backgroundColor: opt.accentColor }}
                          className="w-2.5 h-2.5 rounded-full inline-block shadow-2xs"
                          title="Accent"
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound Preferences & Calling Tone */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                Calling Ringback Tone
              </h4>
              <span className="text-[10px] text-stone-500 font-mono">
                {callingSoundMode === 'call-window'
                  ? 'Call Window'
                  : callingSoundMode === 'humming'
                  ? 'Humming ("hooo")'
                  : callingSoundMode === 'melodic-chime'
                  ? 'Melodic Chime'
                  : 'Muted'}
              </span>
            </div>

            <p className="text-xs text-stone-500">
              Select the ringback audio played in your ear while waiting for teammates to answer:
            </p>

            {/* 4 Sound Options Grid with Audition Test */}
            <div className="space-y-2">
              {/* Option 1: Call Window Ring */}
              <div
                onClick={() => handleSelectCallingSound('call-window')}
                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  callingSoundMode === 'call-window'
                    ? 'bg-indigo-50 border-indigo-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-700">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">Call Window Ring</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded-sm bg-indigo-100 text-indigo-800 font-semibold">
                        Default
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Standard softphone 440Hz+480Hz telephonic ringback tone
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSoundTest('call-window');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors ${
                      testingMode === 'call-window'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                    }`}
                  >
                    {testingMode === 'call-window' ? (
                      <>
                        <Square className="w-3 h-3 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" /> Test
                      </>
                    )}
                  </button>
                  {callingSoundMode === 'call-window' && (
                    <Check className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
              </div>

              {/* Option 2: Humming Tone */}
              <div
                onClick={() => handleSelectCallingSound('humming')}
                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  callingSoundMode === 'humming'
                    ? 'bg-indigo-50 border-indigo-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-700">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">Humming Tone</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded-sm bg-indigo-100 text-indigo-800 font-semibold">
                        Vocal
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Rhythmic 4-tone "hooo hooo hooo hooo" resonant pulse
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSoundTest('humming');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors ${
                      testingMode === 'humming'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                    }`}
                  >
                    {testingMode === 'humming' ? (
                      <>
                        <Square className="w-3 h-3 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" /> Test
                      </>
                    )}
                  </button>
                  {callingSoundMode === 'humming' && (
                    <Check className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
              </div>

              {/* Option 3: Melodic Chime */}
              <div
                onClick={() => handleSelectCallingSound('melodic-chime')}
                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  callingSoundMode === 'melodic-chime'
                    ? 'bg-indigo-50 border-indigo-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-700">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900">Melodic Chime</span>
                    <p className="text-[10px] text-slate-500">
                      Warm 3-note ascending chime (C5 → E5 → G5)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSoundTest('melodic-chime');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors ${
                      testingMode === 'melodic-chime'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                    }`}
                  >
                    {testingMode === 'melodic-chime' ? (
                      <>
                        <Square className="w-3 h-3 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" /> Test
                      </>
                    )}
                  </button>
                  {callingSoundMode === 'melodic-chime' && (
                    <Check className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
              </div>

              {/* Option 4: Muted */}
              <div
                onClick={() => handleSelectCallingSound('mute')}
                className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  callingSoundMode === 'mute'
                    ? 'bg-indigo-50 border-indigo-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                    <VolumeX className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900">Silent Ringback</span>
                    <p className="text-[10px] text-slate-500">
                      Visual calling animation only, no ring tone
                    </p>
                  </div>
                </div>
                {callingSoundMode === 'mute' && <Check className="w-4 h-4 text-indigo-600" />}
              </div>
            </div>

            {/* Audio Output Route Selection (Speaker, Bluetooth, Earpiece) */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Audio Output Routing
                </h4>
                {bluetoothDeviceName && (
                  <span className="text-[10px] font-medium text-sky-600 flex items-center gap-1">
                    <Headphones className="w-3 h-3" />
                    {bluetoothDeviceName}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectAudioRoute('speaker')}
                  className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                    activeAudioRoute === 'speaker'
                      ? 'bg-indigo-500/15 border-indigo-500 text-slate-900 font-bold'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Speaker className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs">Speaker</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAudioRoute('bluetooth')}
                  className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                    activeAudioRoute === 'bluetooth'
                      ? 'bg-sky-500/15 border-sky-500 text-slate-900 font-bold'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Headphones className="w-4 h-4 text-sky-600" />
                  <span className="text-xs">Bluetooth</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAudioRoute('earpiece')}
                  className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                    activeAudioRoute === 'earpiece'
                      ? 'bg-purple-500/15 border-purple-500 text-slate-900 font-bold'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-purple-600" />
                  <span className="text-xs">Earpiece</span>
                </button>
              </div>
            </div>

            {/* General Chimes */}
            <div
              onClick={() => handleToggle('soundEnabled')}
              className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors mt-3"
            >
              <div className="flex items-center gap-3">
                {prefs.soundEnabled ? (
                  <Volume2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <VolumeX className="w-5 h-5 text-slate-400" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-800">In-App Audio Chimes</p>
                  <p className="text-xs text-slate-500">Play pleasant audio tones for messages and calls</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.soundEnabled}
                onChange={() => {}}
                className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500 pointer-events-none"
              />
            </div>
          </div>

          {/* Notification Triggers */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Alert Categories</h4>
            
            {/* Incoming Calls */}
            <div
              onClick={() => handleToggle('callAlerts')}
              className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <PhoneCall className="w-5 h-5 text-indigo-600" />
                <div>
                  <p className="text-sm font-medium text-slate-800">Incoming Calls</p>
                  <p className="text-xs text-slate-500">Ringtone & visual overlay for voice/video calls</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.callAlerts}
                onChange={() => {}}
                className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500 pointer-events-none"
              />
            </div>

            {/* Chat Messages */}
            <div
              onClick={() => handleToggle('messageAlerts')}
              className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <MessageSquare className="w-5 h-5 text-emerald-600" />
                <div>
                  <p className="text-sm font-medium text-slate-800">New Messages & Files</p>
                  <p className="text-xs text-slate-500">Alerts when new chat messages or files are received</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.messageAlerts}
                onChange={() => {}}
                className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500 pointer-events-none"
              />
            </div>

            {/* Presence Changes */}
            <div
              onClick={() => handleToggle('presenceAlerts')}
              className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-teal-600" />
                <div>
                  <p className="text-sm font-medium text-slate-800">Presence Status Updates</p>
                  <p className="text-xs text-slate-500">Notify when teammates come online or switch status</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.presenceAlerts}
                onChange={() => {}}
                className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500 pointer-events-none"
              />
            </div>
          </div>

          {/* Desktop Notifications */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-start gap-3">
              <Monitor className="w-5 h-5 text-slate-600 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-800">Browser Desktop Notifications</p>
                <p className="text-xs text-slate-500">Receive alerts even when this tab is minimized or in the background</p>
              </div>
            </div>
            {typeof window !== 'undefined' && 'Notification' in window ? (
              Notification.permission === 'granted' ? (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Desktop notifications are enabled in this browser</span>
                </div>
              ) : (
                <button
                  onClick={handleEnableDesktop}
                  disabled={requestingDesktop}
                  className="w-full py-2 px-3 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                >
                  {requestingDesktop ? 'Requesting...' : 'Enable Desktop Notifications'}
                </button>
              )
            ) : (
              <p className="text-xs text-slate-400">Desktop notifications not supported in this browser.</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
