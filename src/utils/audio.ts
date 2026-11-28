import type { MusicTrackId } from '../types/game';

export interface MusicTrackMeta {
  id: MusicTrackId;
  title: string;
  genre: string;
  bpm: number;
}

export const MUSIC_TRACKS: MusicTrackMeta[] = [
  { id: 'lounge_jazz', title: 'Midnight Billiard Lounge', genre: 'Jazz Rhodes', bpm: 84 },
  { id: 'garage_synth', title: 'Garage Drift Synth', genre: 'Synthwave', bpm: 104 },
  { id: 'lofi_focus', title: 'Championship Focus', genre: 'Lo-Fi Chill', bpm: 76 },
  { id: 'funk_club', title: 'Hustler Funk Club', genre: 'Funk Groove', bpm: 98 },
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private muted = false;
  private volume = 0.72;

  private musicEnabled = true;
  private musicTrackId: MusicTrackId = 'lounge_jazz';
  private musicVolume = 0.42;
  private musicTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if (this.muted && !allowWhenMuted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (!this.ctx) return null;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.sfxGain) {
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : this.volume;
      this.sfxGain.connect(this.ctx.destination);
    }

    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted || !this.musicEnabled ? 0 : this.musicVolume * 0.45;
      this.musicGain.connect(this.ctx.destination);
    }

    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  private syncGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.02);
    }
    if (this.musicGain) {
      const target = this.muted || !this.musicEnabled ? 0 : this.musicVolume * 0.45;
      this.musicGain.gain.setTargetAtTime(target, now, 0.05);
    }
  }

  unlock(): void {
    const ctx = this.ensureContext(true);
    if (ctx && this.musicEnabled && !this.muted) {
      this.startMusicLoop();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGains();
    if (muted) {
      this.stopMusicLoop();
    } else if (this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  // ==================== PROCEDURAL MULTI-TRACK MUSIC PLAYER ====================
  setMusicConfig(enabled: boolean, trackId: MusicTrackId, vol: number): void {
    const trackChanged = this.musicTrackId !== trackId;
    this.musicEnabled = enabled;
    this.musicTrackId = trackId;
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();

    if (trackChanged) {
      this.stepIndex = 0;
    }

    if (!this.musicEnabled || this.muted) {
      this.stopMusicLoop();
    } else if (this.ctx) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext(true);
    if (!ctx || this.muted || !this.musicEnabled) return;
    if (this.musicTimer !== null) return;

    this.nextStepTime = ctx.currentTime + 0.06;
    this.musicTimer = window.setInterval(() => {
      this.scheduleMusicAhead();
    }, 55);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusicAhead(): void {
    if (!this.ctx || !this.musicGain || this.muted || !this.musicEnabled) return;
    if (this.ctx.state !== 'running') return;

    const track = MUSIC_TRACKS.find((t) => t.id === this.musicTrackId) ?? MUSIC_TRACKS[0];
    const sixteenthSec = 60 / track.bpm / 4;

    while (this.nextStepTime < this.ctx.currentTime + 0.16) {
      this.triggerMusicStep(this.musicTrackId, this.stepIndex, this.nextStepTime, sixteenthSec);
      this.nextStepTime += sixteenthSec;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private playTone(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    gainVal: number,
    cutoff = 2400
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(gainVal, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playKick(time: number, gainVal = 0.32): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playHat(time: number, gainVal = 0.07, open = false): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 5400 : 7200, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + (open ? 0.14 : 0.045));
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + (open ? 0.16 : 0.055));
  }

  private playSnare(time: number, gainVal = 0.11): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, time);
    bp.Q.value = 1.1;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.11);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.12);
  }

  private midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private triggerMusicStep(trackId: MusicTrackId, step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 16);
    const beatStep = step % 16;

    if (trackId === 'lounge_jazz') {
      // Smooth Rhodes chord progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
      const chords = [
        [53, 57, 60, 64],
        [52, 55, 59, 62],
        [50, 53, 57, 60],
        [48, 52, 55, 59],
      ];
      const bassRoots = [41, 40, 38, 36];
      const chord = chords[bar];
      const root = bassRoots[bar];

      if (beatStep === 0 || beatStep === 6 || beatStep === 12) {
        for (const note of chord) {
          this.playTone(time, this.midiToHz(note), stepDur * 5.2, 'sine', 0.085, 1600);
        }
      }
      if (beatStep % 4 === 0) {
        const walk = beatStep === 8 ? root + 7 : beatStep === 12 ? root + 5 : root;
        this.playTone(time, this.midiToHz(walk), stepDur * 3.4, 'triangle', 0.19, 480);
      }
      if (beatStep === 0 || beatStep === 10) this.playKick(time, 0.22);
      if (beatStep === 4 || beatStep === 12) this.playSnare(time, 0.055);
      if (beatStep % 2 === 0) this.playHat(time, beatStep % 4 === 2 ? 0.045 : 0.025, beatStep === 14);
      return;
    }

    if (trackId === 'garage_synth') {
      // Driving retro showroom synthwave: Am -> F -> C -> G
      const roots = [33, 29, 36, 31];
      const arps = [
        [57, 60, 64, 69],
        [53, 57, 60, 65],
        [60, 64, 67, 72],
        [55, 59, 62, 67],
      ];
      const root = roots[bar];
      const arp = arps[bar];

      if (beatStep % 2 === 0) {
        const oct = beatStep % 4 === 2 ? root + 12 : root;
        this.playTone(time, this.midiToHz(oct), stepDur * 1.6, 'sawtooth', 0.14, 620);
      }
      if (beatStep === 0) {
        for (const n of arp.slice(0, 3)) {
          this.playTone(time, this.midiToHz(n - 12), stepDur * 14, 'triangle', 0.065, 1200);
        }
      }
      const arpNote = arp[step % 4];
      this.playTone(time, this.midiToHz(arpNote), stepDur * 1.2, 'triangle', 0.08, 2200);

      if (beatStep % 4 === 0) this.playKick(time, 0.32);
      if (beatStep === 4 || beatStep === 12) this.playSnare(time, 0.13);
      if (beatStep % 2 === 1) this.playHat(time, 0.055, false);
      return;
    }

    if (trackId === 'lofi_focus') {
      // Mellow Lo-Fi chill: Dmaj9 -> Bm7 -> Gmaj7 -> A6
      const chords = [
        [50, 54, 57, 61, 64],
        [47, 50, 54, 57],
        [43, 47, 50, 54],
        [45, 49, 52, 54],
      ];
      const bass = [38, 35, 31, 33];
      if (beatStep === 0 || beatStep === 9) {
        for (const n of chords[bar]) {
          this.playTone(time, this.midiToHz(n), stepDur * 6.5, 'sine', 0.075, 1300);
        }
      }
      if (beatStep === 0 || beatStep === 6 || beatStep === 11) {
        this.playTone(time, this.midiToHz(bass[bar]), stepDur * 4.5, 'sine', 0.22, 340);
      }
      if (beatStep === 0 || beatStep === 7 || beatStep === 10) this.playKick(time, 0.26);
      if (beatStep === 4 || beatStep === 12) this.playSnare(time, 0.09);
      if (beatStep % 2 === 0) this.playHat(time, 0.032, beatStep === 14);
      return;
    }

    // 'funk_club': Groovy Em9 - A13 club groove
    const grooveRoots = [40, 40, 45, 43];
    const r = grooveRoots[bar];
    const bassPattern = [0, -1, 0, 12, -1, 7, 10, -1, 0, -1, 12, -1, 7, 5, 3, -1];
    const offset = bassPattern[beatStep];
    if (offset >= 0) {
      this.playTone(time, this.midiToHz(r + offset), stepDur * 1.4, 'sawtooth', 0.16, 880);
    }
    if (beatStep === 2 || beatStep === 6 || beatStep === 11 || beatStep === 14) {
      for (const n of [55, 59, 62, 66]) {
        this.playTone(time, this.midiToHz(n), stepDur * 1.1, 'triangle', 0.07, 1900);
      }
    }
    if (beatStep === 0 || beatStep === 6 || beatStep === 10) this.playKick(time, 0.30);
    if (beatStep === 4 || beatStep === 12) this.playSnare(time, 0.12);
    this.playHat(time, beatStep % 2 === 0 ? 0.05 : 0.025, beatStep === 14);
  }

  // ==================== SOUND EFFECTS ====================
  playCueStrike(power: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.05, Math.min(1, power));

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 + clamped * 900, now);
      filter.Q.value = 2.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14 + clamped * 0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.036);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + clamped * 130, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
    gain.gain.setValueAtTime(0.12 + clamped * 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playBallClack(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.04, Math.min(1, intensity));

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2900 + amp * 1200, now);
      filter.Q.value = 4.5;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.06 + amp * 0.34, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.028);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100 + amp * 650, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.028);
    gain.gain.setValueAtTime(0.04 + amp * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playRailThud(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.04, Math.min(1, intensity));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125 + amp * 35, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    gain.gain.setValueAtTime(0.05 + amp * 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPocketDrop(intensity = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.25, Math.min(1, intensity));

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.26 * amp, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.09);
    }

    const drops = [
      { delay: 0.01, freq: 118, endFreq: 52, dur: 0.11, vol: 0.24 },
      { delay: 0.095, freq: 155, endFreq: 74, dur: 0.085, vol: 0.14 },
      { delay: 0.165, freq: 132, endFreq: 68, dur: 0.07, vol: 0.08 },
    ];
    for (const d of drops) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(d.freq, now + d.delay);
      osc.frequency.exponentialRampToValueAtTime(d.endFreq, now + d.delay + d.dur);
      gain.gain.setValueAtTime(d.vol * amp, now + d.delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + d.delay + d.dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + d.delay);
      osc.stop(now + d.delay + d.dur + 0.01);
    }
  }

  playFoul(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playJumpStrike(power: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.08, Math.min(1, power));

    this.playCueStrike(Math.min(1, clamped * 1.1));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(760 + clamped * 280, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playJumpBounce(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.05, Math.min(1, intensity));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160 + amp * 65, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.05);
    gain.gain.setValueAtTime(0.14 * amp, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.16, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.34);
    });
  }
}

export const soundEngine = new SoundEngine();
