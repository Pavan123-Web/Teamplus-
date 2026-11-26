import { InAppNotification, NotificationPreferences } from '../types';
import { soundSynthesizer } from './audio';

const PREFS_STORAGE_KEY = 'teampulse_notification_preferences_v1';

const defaultPreferences: NotificationPreferences = {
  soundEnabled: true,
  desktopNotifications: false,
  callAlerts: true,
  messageAlerts: true,
  presenceAlerts: true,
  doNotDisturb: false,
};

type NotificationListener = (notifications: InAppNotification[]) => void;

class NotificationService {
  private preferences: NotificationPreferences;
  private notifications: InAppNotification[] = [];
  private listeners: Set<NotificationListener> = new Set();

  constructor() {
    this.preferences = this.loadPreferences();
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        this.preferences.desktopNotifications = true;
      }
    }
  }

  getPreferences(): NotificationPreferences {
    return { ...this.preferences };
  }

  savePreferences(prefs: Partial<NotificationPreferences>): void {
    this.preferences = { ...this.preferences, ...prefs };
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.preferences));
    } catch (e) {
      console.warn('Could not save notification preferences', e);
    }
  }

  async requestDesktopPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    try {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      this.savePreferences({ desktopNotifications: granted });
      return granted;
    } catch {
      return false;
    }
  }

  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    listener([...this.notifications]);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    const list = [...this.notifications];
    this.listeners.forEach((listener) => listener(list));
  }

  dismissNotification(id: string): void {
    this.notifications = this.notifications.filter((n) => n.id !== id);
    this.notifyListeners();
  }

  notifyMessage(
    senderName: string,
    previewText: string,
    avatar?: string,
    channelId?: string,
    channelName?: string,
    isDirect?: boolean
  ): void {
    if (this.preferences.doNotDisturb || !this.preferences.messageAlerts) return;

    if (this.preferences.soundEnabled) {
      soundSynthesizer.playMessageChime();
    }

    this.addInAppNotification({
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: 'message',
      title: isDirect ? `Private message from ${senderName}` : `${senderName} in #${channelName || 'channel'}`,
      body: previewText,
      timestamp: Date.now(),
      avatar,
      channelId,
      channelName,
      isDirect,
    });

    this.sendDesktopNotification(
      isDirect ? `Private message from ${senderName}` : `New message from ${senderName}`,
      previewText
    );
  }

  notifyPresence(name: string, statusText: string, avatar?: string): void {
    if (this.preferences.doNotDisturb || !this.preferences.presenceAlerts) return;

    if (this.preferences.soundEnabled) {
      soundSynthesizer.playPresencePing();
    }

    this.addInAppNotification({
      id: `presence-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: 'presence',
      title: `${name} is now ${statusText === 'afk' ? 'AFK' : statusText}`,
      body: `Status changed in TeamPulse`,
      timestamp: Date.now(),
      avatar,
    });
  }

  notifyCall(callerName: string, callType: 'video' | 'voice', callId: string, avatar?: string): void {
    if (this.preferences.doNotDisturb || !this.preferences.callAlerts) return;

    if (this.preferences.soundEnabled) {
      soundSynthesizer.startRingtone();
    }

    this.addInAppNotification({
      id: `call-${callId}`,
      type: 'call',
      title: `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call`,
      body: `${callerName} is calling you`,
      timestamp: Date.now(),
      avatar,
      callId,
    });

    this.sendDesktopNotification(`Incoming ${callType} Call`, `${callerName} is calling you on TeamPulse`);
  }

  notifyDirect(title: string, body: string, avatar?: string): void {
    this.addInAppNotification({
      id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type: 'message',
      title,
      body,
      timestamp: Date.now(),
      avatar,
    });
  }

  private addInAppNotification(notification: InAppNotification): void {
    const deduplicated = this.notifications.filter((n) => n.id !== notification.id);
    this.notifications = [notification, ...deduplicated].slice(0, 5);
    this.notifyListeners();

    // Auto dismiss after 6 seconds for regular notifications, or 15 seconds for call notifications
    const timeoutMs = notification.type === 'call' ? 15000 : 6000;
    setTimeout(() => {
      this.dismissNotification(notification.id);
    }, timeoutMs);
  }

  private sendDesktopNotification(title: string, body: string): void {
    if (
      this.preferences.desktopNotifications &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(title, {
          body,
          icon: '/favicon.ico',
        });
      } catch {
        // Ignore desktop notification errors
      }
    }
  }

  private loadPreferences(): NotificationPreferences {
    try {
      const stored = localStorage.getItem(PREFS_STORAGE_KEY);
      if (stored) {
        return { ...defaultPreferences, ...JSON.parse(stored) };
      }
    } catch {
      // Fallback
    }
    return defaultPreferences;
  }
}

export const notificationService = new NotificationService();
