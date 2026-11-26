/**
 * Web Audio API Sound Synthesizer
 * Generates custom chime and ringtone alerts without external asset dependencies.
 */

export type CallingSoundMode = 'call-window' | 'melodic-chime' | 'humming' | 'mute';

class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  private ringtoneInterval: number | null = null;
  private callingSoundInterval: number | null = null;
  private activeCallingNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];

  private getContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Subtle pleasant chime for new chat message
   */
  playMessageChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Two-tone bell chime: E5 (659.25Hz) -> A5 (880Hz)
    const notes = [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  /**
   * Soft ping when a team member changes presence or comes online
   */
  playPresencePing(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.15); // E5

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.26);
  }

  /**
   * Melodic ringtone for incoming voice/video calls
   */
  startRingtone(): void {
    this.stopRingtone();

    const playBurst = () => {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const melody = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5
      melody.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);

        gain.gain.setValueAtTime(0, now + i * 0.12);
        gain.gain.linearRampToValueAtTime(0.15, now + i * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.24);
      });
    };

    playBurst();
    this.ringtoneInterval = window.setInterval(playBurst, 2200);
  }

  stopRingtone(): void {
    if (this.ringtoneInterval !== null) {
      clearInterval(this.ringtoneInterval);
      this.ringtoneInterval = null;
    }
  }

  /**
   * Descending tone when a call is disconnected
   */
  playCallEndTone(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(293.66, now + 0.3); // D4

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.36);
  }

  /**
   * Starts calling sound based on selected mode ('call-window' | 'melodic-chime' | 'humming' | 'mute')
   * 'call-window': Authentic telephone PBX / softphone ringback tone (440Hz + 480Hz dual-frequency chime)
   * 'melodic-chime': Bright modern 3-tone chime (C5 -> E5 -> G5)
   * 'humming': The resonant vocal "hooo hooo hooo hooo" tone
   */
  startCallingSound(mode: CallingSoundMode = 'call-window'): void {
    this.stopCallingSound();
    if (mode === 'mute') return;

    const ctx = this.getContext();
    if (!ctx) return;

    if (mode === 'call-window') {
      // Classic professional Call Window Ringback Tone (Dual Tone 440Hz + 480Hz)
      const playCallWindowRing = () => {
        const audioContext = this.getContext();
        if (!audioContext) return;

        const now = audioContext.currentTime;
        // Two simultaneous frequencies: A4 (440Hz) and B4 (480Hz) creating standard telephonic acoustic beat
        const freqs = [440, 480];
        freqs.forEach((freq) => {
          const osc = audioContext.createOscillator();
          const gain = audioContext.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);

          // Gentle smooth attack and 1.35s tone duration
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.09, now + 0.06);
          gain.gain.setValueAtTime(0.09, now + 1.25);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);

          osc.connect(gain);
          gain.connect(audioContext.destination);

          osc.start(now);
          osc.stop(now + 1.4);

          this.activeCallingNodes.push({ osc, gain });
        });
      };

      playCallWindowRing();
      this.callingSoundInterval = window.setInterval(playCallWindowRing, 3600);
    } else if (mode === 'melodic-chime') {
      // Modern 3-tone video call chime (C5 -> E5 -> G5)
      const playChimeSequence = () => {
        const audioContext = this.getContext();
        if (!audioContext) return;

        const now = audioContext.currentTime;
        const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
        notes.forEach((freq, idx) => {
          const osc = audioContext.createOscillator();
          const gain = audioContext.createGain();
          const noteTime = now + idx * 0.16;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);

          gain.gain.setValueAtTime(0, noteTime);
          gain.gain.linearRampToValueAtTime(0.14, noteTime + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.38);

          osc.connect(gain);
          gain.connect(audioContext.destination);

          osc.start(noteTime);
          osc.stop(noteTime + 0.4);

          this.activeCallingNodes.push({ osc, gain });
        });
      };

      playChimeSequence();
      this.callingSoundInterval = window.setInterval(playChimeSequence, 2800);
    } else if (mode === 'humming') {
      // Rhythmic 4-tone "hooo hooo hooo hooo" humming tone
      const playHoooSequence = () => {
        const audioContext = this.getContext();
        if (!audioContext) return;

        const now = audioContext.currentTime;
        const pulses = [0, 0.44, 0.88, 1.32];

        pulses.forEach((offset) => {
          const startTime = now + offset;
          const osc = audioContext.createOscillator();
          const gain = audioContext.createGain();
          const filter = audioContext.createBiquadFilter();

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(650, startTime);
          filter.Q.setValueAtTime(3.2, startTime);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(360, startTime);
          osc.frequency.exponentialRampToValueAtTime(310, startTime + 0.32);

          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.24, startTime + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(audioContext.destination);

          osc.start(startTime);
          osc.stop(startTime + 0.36);

          this.activeCallingNodes.push({ osc, gain });
        });
      };

      playHoooSequence();
      this.callingSoundInterval = window.setInterval(playHoooSequence, 2900);
    }
  }

  /**
   * Immediately stops any active calling sound
   */
  stopCallingSound(): void {
    if (this.callingSoundInterval !== null) {
      clearInterval(this.callingSoundInterval);
      this.callingSoundInterval = null;
    }
    try {
      this.activeCallingNodes.forEach(({ osc, gain }) => {
        try {
          gain.gain.setValueAtTime(0, 0);
          osc.stop();
        } catch {}
      });
    } catch {}
    this.activeCallingNodes = [];
  }

  /**
   * Legacy alias for stopping humming calling sound
   */
  stopHoooCallingSound(): void {
    this.stopCallingSound();
  }

  /**
   * Legacy alias for starting humming calling sound
   */
  startHoooCallingSound(): void {
    this.startCallingSound('humming');
  }

  /**
   * Speaks vocal announcement via browser SpeechSynthesis
   */
  speakVoice(text: string): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('Speech synthesis notice (handled):', err);
      }
    }
  }
}

export const soundSynthesizer = new SoundSynthesizer();
