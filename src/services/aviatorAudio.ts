type SoundListener = (state: { enabled: boolean; volume: number }) => void;

const STORAGE_ENABLED_KEY = "aviator-sound-enabled";
const STORAGE_VOLUME_KEY = "aviator-sound-volume";

class AviatorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientStarted = false;
  private enabled = false;
  private volume = 0.45;
  private listeners = new Set<SoundListener>();
  private lastFlybyAt = 0;
  private unlockBound = false;
  private visibilityBound = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.enabled = localStorage.getItem(STORAGE_ENABLED_KEY) === "true";
        const savedVol = Number(localStorage.getItem(STORAGE_VOLUME_KEY));
        if (!Number.isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) {
          this.volume = savedVol;
        }
      } catch {
        // Ignore storage restrictions
      }
      if (this.enabled) {
        this.bindUnlockOnFirstGesture();
      }
      this.bindVisibility();
    }
  }

  private emit() {
    const snapshot = { enabled: this.enabled, volume: this.volume };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public subscribe(listener: SoundListener): () => void {
    this.listeners.add(listener);
    listener({ enabled: this.enabled, volume: this.volume });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  private bindUnlockOnFirstGesture() {
    if (this.unlockBound || typeof window === "undefined") return;
    this.unlockBound = true;
    const unlock = () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      this.unlockBound = false;
      if (this.enabled && !document.hidden) {
        void this.ensureStarted();
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  private bindVisibility() {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx || !this.ambientGain || !this.enabled) return;
      const now = this.ctx.currentTime;
      if (document.hidden) {
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.25);
      } else {
        void this.ctx.resume();
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setTargetAtTime(0.28, now, 0.45);
      }
    });
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.0001;
      this.ambientGain.connect(this.masterGain);
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const duration = 4;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Warm pink/brown hybrid noise for smooth jet turbine & high-altitude wind
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        const brown = (lastOut + 0.02 * white) / 1.02;
        lastOut = brown;
        const pink = (b0 + b1 + b2 + white * 0.015) * 2.2;
        data[i] = Math.max(-1, Math.min(1, brown * 1.45 + pink * 0.25));
      }
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private startAmbientLayers() {
    const ctx = this.getContext();
    if (!ctx || !this.ambientGain || this.ambientStarted) return;
    this.ambientStarted = true;

    const buffer = this.getNoiseBuffer(ctx);

    // Layer 1: Deep twin-engine cruise rumble (low-pass filtered noise)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = buffer;
    rumbleSrc.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 175;
    rumbleFilter.Q.value = 1.1;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.65;

    // Gentle LFO breathing on turbine cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(rumbleFilter.frequency);
    lfo.start();

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.ambientGain);
    rumbleSrc.start();

    // Layer 2: Soft high-altitude cabin air / slipstream
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = buffer;
    airSrc.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = "bandpass";
    airFilter.frequency.value = 460;
    airFilter.Q.value = 0.85;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.16;

    const airLfo = ctx.createOscillator();
    const airLfoGain = ctx.createGain();
    airLfo.type = "sine";
    airLfo.frequency.value = 0.09;
    airLfoGain.gain.value = 95;
    airLfo.connect(airLfoGain);
    airLfoGain.connect(airFilter.frequency);
    airLfo.start();

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(this.ambientGain);
    airSrc.start();

    // Layer 3: Subtle twin-turbine harmonic drone
    const turbineFreqs = [73.42, 110.0, 146.83];
    turbineFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.value = freq;
      osc.detune.value = idx === 1 ? 6 : idx === 2 ? -5 : 0;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.045 : idx === 1 ? 0.024 : 0.014;

      const oscFilter = ctx.createBiquadFilter();
      oscFilter.type = "lowpass";
      oscFilter.frequency.value = 260;

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(this.ambientGain!);
      osc.start();
    });
  }

  private async ensureStarted() {
    const ctx = this.getContext();
    if (!ctx || !this.ambientGain) return;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }
    this.startAmbientLayers();
    const now = ctx.currentTime;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(0.28, now, 0.5);
  }

  public async setEnabled(next: boolean, withFlyby = true) {
    this.enabled = next;
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    this.emit();

    if (next) {
      await this.ensureStarted();
      if (withFlyby) {
        this.playChime();
        this.playFlyby(0.85);
      }
    } else if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.18);
    }
  }

  public toggle() {
    void this.setEnabled(!this.enabled, true);
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.06);
    }
    this.emit();
  }

  public playChime() {
    if (!this.enabled) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain || ctx.state !== "running") return;

    const now = ctx.currentTime;
    // Soft two-note cockpit avionics chime
    [659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.38);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.42);
    });
  }

  public playFlyby(intensity = 0.65) {
    if (!this.enabled) return;
    const perfNow = performance.now();
    if (perfNow - this.lastFlybyAt < 700) return;
    this.lastFlybyAt = perfNow;

    const ctx = this.getContext();
    if (!ctx || !this.masterGain || ctx.state !== "running") return;

    const now = ctx.currentTime;
    const dur = 1.65;
    const level = Math.max(0.1, Math.min(1, intensity));

    // Jet roar whoosh with Doppler filter sweep
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.35;
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + dur * 0.38);
    filter.frequency.exponentialRampToValueAtTime(140, now + dur);

    const lowBoost = ctx.createBiquadFilter();
    lowBoost.type = "lowshelf";
    lowBoost.frequency.value = 210;
    lowBoost.gain.value = 7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.42 * level, now + dur * 0.36);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(lowBoost);
    lowBoost.connect(gain);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.75, now);
      panner.pan.linearRampToValueAtTime(0.75, now + dur);
      gain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gain.connect(this.masterGain);
    }

    src.start(now);
    src.stop(now + dur + 0.08);

    // Subtle turbine whistle Doppler bend
    const whistle = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    whistle.type = "sine";
    whistle.frequency.setValueAtTime(420, now);
    whistle.frequency.exponentialRampToValueAtTime(520, now + dur * 0.32);
    whistle.frequency.exponentialRampToValueAtTime(245, now + dur);

    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.exponentialRampToValueAtTime(0.042 * level, now + dur * 0.36);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.92);

    whistle.connect(whistleGain);
    whistleGain.connect(this.masterGain);
    whistle.start(now);
    whistle.stop(now + dur + 0.05);
  }
}

export const aviatorAudio = new AviatorAudioEngine();
