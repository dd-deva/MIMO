import type { MimiExpression, SleepSoundscape } from '../types/mimo';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private soundEnabled = true;
  private volume = 0.75; // 0..1
  private activeNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
  private alarmLoopId: number | null = null;
  private sleepStopFn: (() => void) | null = null;

  public configure(soundEnabled: boolean, volumePercent: number) {
    this.soundEnabled = soundEnabled;
    this.volume = Math.max(0, Math.min(1, volumePercent / 100));
    if (!soundEnabled) {
      this.stopAll();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', baseGain = 0.14, rampTo?: number) {
    if (!this.soundEnabled || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (rampTo) {
      osc.frequency.exponentialRampToValueAtTime(rampTo, t0 + duration);
    }
    const peak = Math.max(0.001, baseGain * this.volume);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);

    this.activeNodes.push(osc, gain);
    osc.onended = () => {
      this.activeNodes = this.activeNodes.filter((n) => n !== osc && n !== gain);
    };
  }

  public playExpressionSfx(expression: MimiExpression) {
    if (!this.soundEnabled) return;
    switch (expression) {
      case 'idle':
        this.playTone(660, 0.02, 0.12, 'sine', 0.08, 880);
        break;
      case 'happy':
        [523, 659, 784].forEach((f, i) => this.playTone(f, 0.03 + i * 0.1, 0.25, 'sine', 0.13));
        break;
      case 'sleepy':
        this.playTone(520, 0.02, 0.85, 'sine', 0.09, 240);
        this.playTone(525, 0.04, 0.85, 'triangle', 0.04, 245);
        break;
      case 'sleeping':
        this.playTone(190, 0.03, 1.0, 'triangle', 0.11, 150);
        this.playTone(135, 1.05, 0.9, 'triangle', 0.09, 100);
        this.playTone(720, 1.05, 0.75, 'sine', 0.03, 640);
        break;
      case 'waking_up':
        this.playTone(300, 0.03, 0.35, 'sine', 0.12, 620);
        this.playTone(700, 0.45, 0.12, 'sine', 0.1, 350);
        break;
      case 'talking':
        this.playTone(600, 0.02, 0.08, 'sine', 0.09, 800);
        this.playTone(800, 0.12, 0.08, 'sine', 0.09, 1000);
        break;
      case 'excited':
        [784, 988, 1175, 1568].forEach((f, i) => this.playTone(f, 0.03 + i * 0.07, 0.2, 'triangle', 0.12));
        break;
      case 'caring':
        this.playTone(440, 0.03, 0.75, 'sine', 0.09);
        this.playTone(554, 0.22, 0.9, 'sine', 0.09);
        break;
      case 'concerned':
        this.playTone(440, 0.03, 0.3, 'sine', 0.11, 380);
        this.playTone(370, 0.34, 0.45, 'sine', 0.11, 300);
        break;
      case 'strict':
        this.playTone(480, 0.02, 0.14, 'square', 0.07);
        this.playTone(480, 0.2, 0.18, 'square', 0.08);
        break;
    }
  }

  public playMicActivate() {
    if (!this.soundEnabled) return;
    this.playTone(740, 0.01, 0.08, 'sine', 0.06);
  }

  public playNotificationChime() {
    [587.33, 880].forEach((f, i) => this.playTone(f, 0.02 + i * 0.11, 0.28, 'sine', 0.12));
  }

  public startWakeChimeLoop(strictMode = false) {
    this.stopWakeChimeLoop();
    if (!this.soundEnabled) return;

    const triggerChime = () => {
      if (strictMode) {
        [660, 880, 660, 880].forEach((f, i) => this.playTone(f, i * 0.18, 0.14, 'triangle', 0.16));
      } else {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.playTone(f, i * 0.18, 0.45, 'sine', 0.14));
      }
    };

    triggerChime();
    this.alarmLoopId = window.setInterval(triggerChime, strictMode ? 2400 : 3800);
  }

  public stopWakeChimeLoop() {
    if (this.alarmLoopId !== null) {
      window.clearInterval(this.alarmLoopId);
      this.alarmLoopId = null;
    }
  }

  public startSleepSoundscape(kind: SleepSoundscape) {
    this.stopSleepSoundscape();
    if (!this.soundEnabled || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (kind === 'rain' || kind === 'ocean') {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Pink/brownish gentle noise
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = lastOut * (kind === 'ocean' ? 2.8 : 1.8);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'ocean' ? 420 : 1200;

      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.02, 0.18 * this.volume);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.sleepStopFn = () => {
        try {
          source.stop();
          source.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      return;
    }

    // Soft music gentle ambient pad
    const freqs = [261.63, 329.63, 392.0];
    const oscs = freqs.map((f) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.value = 0.03 * this.volume;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      return { o, g };
    });

    this.sleepStopFn = () => {
      oscs.forEach(({ o, g }) => {
        try {
          o.stop();
          o.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      });
    };
  }

  public stopSleepSoundscape() {
    if (this.sleepStopFn) {
      this.sleepStopFn();
      this.sleepStopFn = null;
    }
  }

  public stopAll() {
    this.stopWakeChimeLoop();
    this.stopSleepSoundscape();
    this.activeNodes.forEach((node) => {
      try {
        node.stop?.();
        node.disconnect();
      } catch {
        // ignore
      }
    });
    this.activeNodes = [];
  }
}

export const soundEngine = new SoundEngine();
