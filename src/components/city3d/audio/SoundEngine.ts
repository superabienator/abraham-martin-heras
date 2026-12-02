import { LAKE_CENTER_X, LAKE_CENTER_Z } from "../level/map-grid";

export type SurfaceKind = "stone" | "wood" | "grass" | "sand";
export type AnimalAudioKind = "dog" | "cat" | "duck" | "deer";
export type UrbanAudioKind = "scooter" | "mailbox" | "clock" | "lamp";

class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private ambienceStarted = false;
  private ambienceNodes: AudioNode[] = [];
  private ambienceSources: AudioScheduledSourceNode[] = [];
  private natureTimer: number | null = null;

  private _muted = false;
  private _volume = 0.72;
  private lastNightFactor = 0;
  private lastIndoors = false;
  private lastPaused = false;
  private lastX = 0;
  private lastZ = 4.5;

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean) {
    this._muted = muted;
    this.syncMasterGain();
  }

  toggleMuted(): boolean {
    this.setMuted(!this._muted);
    if (!this._muted) {
      this.unlock();
    }
    return this._muted;
  }

  setVolume(vol: number) {
    this._volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  private syncMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const target = this._muted || this.lastPaused ? 0 : this._volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._muted ? 0 : this._volume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildPinkNoiseBuffer(this.ctx, 2.5);
    }
    return this.ctx;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().then(() => this.startAmbience());
    } else {
      this.startAmbience();
    }
    this.syncMasterGain();
  }

  private startAmbience() {
    if (this.ambienceStarted || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    this.ambienceStarted = true;
    const ctx = this.ctx;

    // 1. Soft Breeze / City Air (filtered pink noise + slow LFO sweep)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.7;

    const windLfo = ctx.createOscillator();
    windLfo.type = "sine";
    windLfo.frequency.value = 0.12;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 180;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.value = 0.032;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);

    windSrc.start();
    windLfo.start();
    this.windGain = windGain;
    this.ambienceSources.push(windSrc, windLfo);
    this.ambienceNodes.push(windFilter, windLfoGain, windGain);

    // 2. Lakeside Gentle Water Lapping (bandpass noise + wave swell LFO)
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuffer;
    waterSrc.loop = true;

    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = "bandpass";
    waterFilter.frequency.value = 520;
    waterFilter.Q.value = 1.2;

    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.0;

    const waterLfo = ctx.createOscillator();
    waterLfo.type = "sine";
    waterLfo.frequency.value = 0.28;
    const waterLfoGain = ctx.createGain();
    waterLfoGain.gain.value = 140;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterFilter.frequency);

    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(this.masterGain);

    waterSrc.start();
    waterLfo.start();
    this.waterGain = waterGain;
    this.ambienceSources.push(waterSrc, waterLfo);
    this.ambienceNodes.push(waterFilter, waterLfoGain, waterGain);

    // 3. Periodic Birdsong / Night Crickets
    const scheduleNextNature = () => {
      const delayMs = 3800 + Math.random() * 4800;
      this.natureTimer = window.setTimeout(() => {
        if (!this._muted && !this.lastPaused && this.ctx?.state === "running") {
          if (this.lastNightFactor > 0.45) {
            this.playCricketChirp();
          } else if (!this.lastIndoors || Math.random() < 0.35) {
            this.playBirdChirp();
          }
        }
        scheduleNextNature();
      }, delayMs);
    };
    scheduleNextNature();
  }

  updateAmbience(opts: {
    x: number;
    z: number;
    nightFactor: number;
    paused: boolean;
  }) {
    this.lastX = opts.x;
    this.lastZ = opts.z;
    this.lastNightFactor = opts.nightFactor;
    const wasPaused = this.lastPaused;
    this.lastPaused = opts.paused;

    // Rough indoor bounds (Cafetería, Tech Hub, Lounge, Academy, Contact)
    const inCafe = opts.x < -10 && opts.z < -10;
    const inTech = opts.x > -7 && opts.x < 7 && opts.z < -10;
    const inLounge = opts.x < -10 && opts.z > -5 && opts.z < 5;
    const inAcademy = opts.x > 10 && opts.z > -15 && opts.z < -5;
    const inContact = opts.x > -5 && opts.x < 5 && opts.z > 10;
    this.lastIndoors = inCafe || inTech || inLounge || inAcademy || inContact;

    if (!this.ctx || !this.masterGain) return;
    if (wasPaused !== opts.paused) {
      this.syncMasterGain();
    }

    const now = this.ctx.currentTime;
    const windTarget = this.lastIndoors ? 0.012 : 0.036;
    this.windGain?.gain.setTargetAtTime(windTarget, now, 0.25);

    const distToLake = Math.hypot(opts.x - LAKE_CENTER_X, opts.z - LAKE_CENTER_Z);
    const lakeProx = Math.max(0, 1 - Math.max(0, distToLake - 5) / 18);
    const waterTarget = this.lastIndoors ? 0.002 : lakeProx * 0.068;
    this.waterGain?.gain.setTargetAtTime(waterTarget, now, 0.25);
  }

  private playBirdChirp() {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = 2 + (Math.random() > 0.5 ? 1 : 0);
    const base = 1850 + Math.random() * 850;
    const vol = this.lastIndoors ? 0.014 : 0.032;

    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base + i * 180, start);
      osc.frequency.exponentialRampToValueAtTime(base + 520 + i * 120, start + 0.065);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.095);
    }
  }

  private playCricketChirp() {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = this.lastIndoors ? 0.008 : 0.02;

    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(4150 + (i % 2) * 140, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.05);
    }
  }

  playFootstep(surface: SurfaceKind, isSprint = false) {
    if (this._muted) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || !this.masterGain || !this.noiseBuffer) {
      return;
    }

    const now = ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.22;
    const volMult = isSprint ? 1.25 : 1.0;

    // Noise transient
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    let dur = 0.075;
    if (surface === "stone") {
      filter.type = "bandpass";
      filter.frequency.value = 1150 * jitter;
      filter.Q.value = 1.6;
      dur = 0.055;
      gain.gain.setValueAtTime(0.08 * volMult, now);
    } else if (surface === "wood") {
      filter.type = "bandpass";
      filter.frequency.value = 340 * jitter;
      filter.Q.value = 2.4;
      dur = 0.095;
      gain.gain.setValueAtTime(0.11 * volMult, now);

      // Hollow wood body thump
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = "triangle";
      thump.frequency.setValueAtTime(145 * jitter, now);
      thump.frequency.exponentialRampToValueAtTime(68, now + 0.07);
      tGain.gain.setValueAtTime(0.085 * volMult, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      thump.connect(tGain);
      tGain.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.09);
    } else if (surface === "sand") {
      filter.type = "highpass";
      filter.frequency.value = 1600 * jitter;
      filter.Q.value = 0.8;
      dur = 0.11;
      gain.gain.setValueAtTime(0.065 * volMult, now);
    } else {
      // grass
      filter.type = "bandpass";
      filter.frequency.value = 780 * jitter;
      filter.Q.value = 0.9;
      dur = 0.09;
      gain.gain.setValueAtTime(0.06 * volMult, now);
    }

    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.6, dur + 0.02);
  }

  playJump() {
    if (this._muted || !this.ctx || this.ctx.state !== "running" || !this.masterGain) {
      return;
    }
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.11);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playLand(surface: SurfaceKind) {
    this.playFootstep(surface, true);
  }

  playLaserBolt() {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2200;

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playBugFixed(isAllDone: boolean) {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = isAllDone ? [523.25, 659.25, 783.99, 1046.5] : [520, 880];

    freqs.forEach((f, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  playUiOpen() {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [440, 660].forEach((f, i) => {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.065, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  playUiClose() {
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playTeleport() {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.16);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playAnimal(kind: AnimalAudioKind) {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === "dog") {
      [0, 0.13].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(340, now + offset);
        osc.frequency.exponentialRampToValueAtTime(540, now + offset + 0.04);
        osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.09);
        gain.gain.setValueAtTime(0.09, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });
    } else if (kind === "cat") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(760, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === "duck") {
      [0, 0.14].forEach((offset) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(380, now + offset);
        osc.frequency.exponentialRampToValueAtTime(260, now + offset + 0.09);
        filter.type = "bandpass";
        filter.frequency.value = 950;
        filter.Q.value = 3;
        gain.gain.setValueAtTime(0.08, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });
    } else {
      // deer: soft woodland chime
      [587.33, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.07);
        gain.gain.setValueAtTime(0.065, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.24);
      });
    }
  }

  playUrbanObject(kind: UrbanAudioKind) {
    this.unlock();
    if (this._muted || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === "scooter") {
      [0, 0.12].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(520, now + offset);
        gain.gain.setValueAtTime(0.04, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.08);
      });
    } else if (kind === "clock") {
      // Resonant bell chime
      [784, 1174.66].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + idx * 0.14);
        gain.gain.setValueAtTime(0.08, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.36);
      });
    } else if (kind === "lamp") {
      // Crisp mechanical switch click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.035);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.055);
    } else {
      this.playUiOpen();
    }
  }

  dispose() {
    if (this.natureTimer !== null) {
      window.clearTimeout(this.natureTimer);
      this.natureTimer = null;
    }
    for (const s of this.ambienceSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // Ignore stopped sources
      }
    }
    for (const n of this.ambienceNodes) {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    }
    this.ambienceSources = [];
    this.ambienceNodes = [];
    this.ambienceStarted = false;
    this.windGain = null;
    this.waterGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}

export const soundEngine = new ProceduralSoundEngine();
