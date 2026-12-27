'use client';

/**
 * Web Audio API Procedural Sound Synthesizer & Chiptune Synthwave Loop.
 * Extends the SoundFX oscillator synthesis pattern from Hero3DCanvas.tsx.
 * Strictly gated behind user gesture (unlock()) and respects soundEnabled + volume.
 */
class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private volume = 0.6;
  private unlocked = false;

  // Background synthwave chiptune loop state
  private loopTimer: number | null = null;
  private loopPlaying = false;
  private stepIndex = 0;

  // Ambient rain noise generator state
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainLevel = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.ctx && this.masterGain) {
      const target = enabled ? this.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
    if (!enabled) {
      this.stopMusic();
    }
  }

  public setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public playHover() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {}
  }

  public playClick() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  public playStart() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      try {
        const start = ctx.currentTime + i * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.15);
      } catch {}
    });
  }

  public playFootstep() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {}
  }

  public playCollect() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      try {
        const start = ctx.currentTime + idx * 0.05;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.1, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.24);
      } catch {}
    });
  }

  public playModalOpen() {
    if (!this.enabled || !this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {}
  }

  public startMusic() {
    if (!this.enabled || !this.unlocked || this.loopPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.loopPlaying = true;
    // 16-step A-minor synthwave bassline + arpeggio (120 BPM -> 125ms per 16th note)
    const bassPattern = [
      110, 110, 110, 110, // A2
      87.31, 87.31, 87.31, 87.31, // F2
      65.41, 65.41, 65.41, 65.41, // C2
      98.0, 98.0, 110.0, 98.0, // G2 -> A2 -> G2
    ];
    const arpPattern = [
      440, 523.25, 659.25, 523.25,
      349.23, 440, 523.25, 440,
      261.63, 329.63, 392.0, 329.63,
      392.0, 493.88, 587.33, 493.88,
    ];

    const tick = () => {
      if (!this.loopPlaying || !this.enabled || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') return;

      const step = this.stepIndex % 16;
      const now = this.ctx.currentTime;

      // Rolling synthwave bass
      try {
        const bassOsc = this.ctx.createOscillator();
        const bassFilter = this.ctx.createBiquadFilter();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'sawtooth';
        bassOsc.frequency.setValueAtTime(bassPattern[step], now);
        bassFilter.type = 'lowpass';
        bassFilter.frequency.setValueAtTime(420, now);
        bassGain.gain.setValueAtTime(0.055, now);
        bassGain.gain.exponentialRampToValueAtTime(0.005, now + 0.11);
        bassOsc.connect(bassFilter);
        bassFilter.connect(bassGain);
        bassGain.connect(this.masterGain);
        bassOsc.start(now);
        bassOsc.stop(now + 0.12);
      } catch {}

      // Soft chiptune arp on every 2nd step
      if (step % 2 === 0) {
        try {
          const arpOsc = this.ctx.createOscillator();
          const arpGain = this.ctx.createGain();
          arpOsc.type = 'square';
          arpOsc.frequency.setValueAtTime(arpPattern[step], now);
          arpGain.gain.setValueAtTime(0.025, now);
          arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          arpOsc.connect(arpGain);
          arpGain.connect(this.masterGain);
          arpOsc.start(now);
          arpOsc.stop(now + 0.19);
        } catch {}
      }

      // Kick pulse on beats 0, 4, 8, 12
      if (step % 4 === 0) {
        try {
          const kickOsc = this.ctx.createOscillator();
          const kickGain = this.ctx.createGain();
          kickOsc.type = 'sine';
          kickOsc.frequency.setValueAtTime(115, now);
          kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
          kickGain.gain.setValueAtTime(0.09, now);
          kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          kickOsc.connect(kickGain);
          kickGain.connect(this.masterGain);
          kickOsc.start(now);
          kickOsc.stop(now + 0.11);
        } catch {}
      }

      this.stepIndex = (this.stepIndex + 1) % 16;
    };

    tick();
    this.loopTimer = window.setInterval(tick, 130);
  }

  public stopMusic() {
    this.loopPlaying = false;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.setRainIntensity(0);
  }

  public setRainIntensity(intensity: number) {
    this.rainLevel = Math.max(0, Math.min(1, intensity));
    if (typeof window === 'undefined') return;

    if (!this.enabled || !this.unlocked || this.rainLevel <= 0.02) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.rainSource) {
      try {
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150, ctx.currentTime);
        filter.Q.setValueAtTime(0.6, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, ctx.currentTime);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        source.start();

        this.rainSource = source;
        this.rainGain = gain;
      } catch {}
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(this.rainLevel * 0.24, ctx.currentTime, 0.35);
    }
  }
}

export const arcadeAudio = new ArcadeSoundEngine();
