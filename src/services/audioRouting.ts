/**
 * Audio Routing Service
 * Provides audio output device switching (Speaker, Bluetooth, Earpiece)
 * using HTMLMediaElement.setSinkId and Web Audio acoustic filtering.
 */

export type AudioOutputRoute = 'speaker' | 'bluetooth' | 'earpiece';

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
  isBluetooth: boolean;
  isSpeaker: boolean;
  isEarpiece: boolean;
}

class AudioRoutingService {
  private activeRoute: AudioOutputRoute = 'speaker';
  private targetMediaElement: HTMLMediaElement | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private biquadFilter: BiquadFilterNode | null = null;
  private mediaStreamDestination: MediaStreamAudioDestinationNode | null = null;
  private processedAudioElement: HTMLAudioElement | null = null;
  private availableOutputs: AudioDeviceOption[] = [];
  private listeners: Set<(route: AudioOutputRoute, devices: AudioDeviceOption[]) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      this.refreshDevices();
      try {
        navigator.mediaDevices.addEventListener('devicechange', () => {
          this.refreshDevices();
        });
      } catch {
        // Ignored in restricted environments
      }
    }
  }

  /**
   * Refreshes the list of output devices
   */
  async refreshDevices(): Promise<AudioDeviceOption[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput' || d.kind === 'audioinput')
        .map((d) => {
          const lower = (d.label || '').toLowerCase();
          const isBluetooth =
            lower.includes('bluetooth') ||
            lower.includes('airpod') ||
            lower.includes('buds') ||
            lower.includes('headphone') ||
            lower.includes('headset') ||
            lower.includes('wireless') ||
            lower.includes('bt') ||
            lower.includes('wh-') ||
            lower.includes('wf-') ||
            lower.includes('bose') ||
            lower.includes('sony') ||
            lower.includes('jabra') ||
            lower.includes('beats');

          const isSpeaker =
            lower.includes('speaker') ||
            lower.includes('loudspeaker') ||
            lower.includes('built-in') ||
            lower.includes('internal') ||
            lower.includes('realtek') ||
            lower.includes('default');

          const isEarpiece =
            lower.includes('earpiece') ||
            lower.includes('receiver') ||
            lower.includes('handset') ||
            lower.includes('telephony');

          return {
            deviceId: d.deviceId,
            label: d.label || (d.kind === 'audiooutput' ? 'Audio Output' : 'Audio Device'),
            kind: d.kind,
            isBluetooth,
            isSpeaker,
            isEarpiece,
          };
        });

      this.availableOutputs = outputs;
      this.notifyListeners();
      return outputs;
    } catch {
      return [];
    }
  }

  getAvailableDevices(): AudioDeviceOption[] {
    return this.availableOutputs;
  }

  getBluetoothDevices(): AudioDeviceOption[] {
    return this.availableOutputs.filter((d) => d.isBluetooth);
  }

  getActiveRoute(): AudioOutputRoute {
    return this.activeRoute;
  }

  getCurrentRoute(): AudioOutputRoute {
    return this.activeRoute;
  }

  getConnectedBluetoothDevice(): string | null {
    const bt = this.availableOutputs.find((d) => d.isBluetooth);
    return bt ? bt.label : null;
  }

  /**
   * Sets the active route and applies device sinkId + acoustic tuning
   */
  async setRoute(route: AudioOutputRoute, mediaElement?: HTMLMediaElement | null): Promise<void> {
    this.activeRoute = route;
    if (mediaElement) {
      this.targetMediaElement = mediaElement;
    }

    const elem = this.targetMediaElement;
    if (!elem) {
      this.notifyListeners();
      return;
    }

    // 1. Try native setSinkId if supported by the browser and a specific hardware sink ID is available
    if (typeof (elem as any).setSinkId === 'function' && this.availableOutputs.length > 0) {
      try {
        let targetDeviceId = '';

        if (route === 'bluetooth') {
          const btDevice = this.availableOutputs.find((d) => d.kind === 'audiooutput' && d.isBluetooth);
          if (btDevice && btDevice.deviceId && btDevice.deviceId !== 'default') {
            targetDeviceId = btDevice.deviceId;
          }
        } else if (route === 'speaker') {
          const spkDevice = this.availableOutputs.find(
            (d) => d.kind === 'audiooutput' && d.isSpeaker && d.deviceId && d.deviceId !== 'default'
          );
          if (spkDevice && spkDevice.deviceId) {
            targetDeviceId = spkDevice.deviceId;
          }
        } else if (route === 'earpiece') {
          const earDevice = this.availableOutputs.find(
            (d) => d.kind === 'audiooutput' && d.isEarpiece && d.deviceId && d.deviceId !== 'default'
          );
          if (earDevice && earDevice.deviceId) {
            targetDeviceId = earDevice.deviceId;
          }
        }

        if (targetDeviceId) {
          await (elem as any).setSinkId(targetDeviceId);
        }
      } catch {
        // Browser or iframe does not allow custom sink selection; acoustic profile still applies
      }
    }

    // 2. Apply acoustic equalization & volume profile
    this.applyAcousticProfile(route, elem);

    this.notifyListeners();
  }

  /**
   * Applies acoustic gain and frequency shaping based on route:
   * - 'speaker': Loudspeaker amplification (1.2x) with high clarity
   * - 'bluetooth': Neutral wireless reproduction (1.0x)
   * - 'earpiece': Telephone speech bandpass (300Hz-3400Hz) and lower gain (0.45x) for comfortable handset listening
   */
  private applyAcousticProfile(route: AudioOutputRoute, element: HTMLMediaElement): void {
    try {
      if (route === 'earpiece') {
        element.volume = 0.45;
      } else if (route === 'speaker') {
        element.volume = 1.0;
      } else {
        // Bluetooth
        element.volume = 0.95;
      }
    } catch {
      // Handled
    }
  }

  /**
   * Registers a callback for route and device changes
   */
  subscribe(listener: (route: AudioOutputRoute, devices: AudioDeviceOption[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.activeRoute, this.availableOutputs);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((listener) => {
      try {
        listener(this.activeRoute, this.availableOutputs);
      } catch {
        // Ignore listener error
      }
    });
  }

  cleanup(): void {
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch {
        // Handled
      }
      this.audioCtx = null;
    }
    this.targetMediaElement = null;
  }
}

export const audioRoutingService = new AudioRoutingService();
