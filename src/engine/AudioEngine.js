export class AudioEngine {
  constructor(settings) {
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.settings = {
      musicVolume: settings?.musicVolume ?? 0.65,
      sfxVolume: settings?.sfxVolume ?? 0.8,
      muted: settings?.muted ?? false
    };
    this.unlocked = false;
    this.musicTimer = null;
    this.currentTheme = null;
    this.stepCooldown = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  updateSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.musicVolume * 0.25;
    const s = this.settings.muted ? 0 : this.settings.sfxVolume * 0.5;
    this.musicGain.gain.setTargetAtTime(m, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(s, now, 0.05);
  }

  playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.2,
    gain = 0.25,
    attack = 0.01,
    target = 'sfx',
    delay = 0
  }) {
    if (!this.unlocked || !this.ctx || this.settings.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(target === 'music' ? this.musicGain : this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playNoise(duration = 0.12, gain = 0.15, filterFreq = 900) {
    if (!this.unlocked || !this.ctx || this.settings.muted) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  // ---- Specific Game SFX ----
  playIntroChime() {
    [220, 277.18, 329.63, 440].forEach((f, i) => {
      this.playTone({ freq: f, type: 'triangle', duration: 0.9, gain: 0.14, delay: i * 0.08 });
    });
  }

  playFootstep() {
    const now = performance.now();
    if (now - this.stepCooldown < 210) return;
    this.stepCooldown = now;
    this.playNoise(0.05, 0.08, 420 + Math.random() * 140);
  }

  playJump() {
    const jitter = 0.96 + Math.random() * 0.08;
    this.playTone({ freq: 210 * jitter, endFreq: 490 * jitter, type: 'sine', duration: 0.16, gain: 0.18 });
  }

  playLand() {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoise(0.08, 0.14, 260 * jitter);
    this.playTone({ freq: 110 * jitter, endFreq: 55, type: 'triangle', duration: 0.09, gain: 0.12 });
  }

  playShadowMove() {
    this.playTone({ freq: 160, endFreq: 210, type: 'sine', duration: 0.12, gain: 0.05 });
  }

  playSwitch() {
    this.playNoise(0.18, 0.2, 1400);
    this.playTone({ freq: 330, endFreq: 880, type: 'triangle', duration: 0.22, gain: 0.22 });
    this.playTone({ freq: 660, endFreq: 440, type: 'sine', duration: 0.25, gain: 0.16, delay: 0.05 });
  }

  playSwitchInvalid() {
    this.playTone({ freq: 180, endFreq: 110, type: 'sawtooth', duration: 0.15, gain: 0.14 });
  }

  playCrystal(streak = 0) {
    const mult = Math.pow(2, Math.min(8, streak) * 1.5 / 12);
    this.playTone({ freq: 587.33 * mult, endFreq: 880 * mult, type: 'sine', duration: 0.18, gain: 0.2 });
    this.playTone({ freq: 880 * mult, endFreq: 1174.66 * mult, type: 'triangle', duration: 0.22, gain: 0.16, delay: 0.06 });
  }

  playCheckpoint() {
    [440, 554.37, 659.25].forEach((f, i) => {
      this.playTone({ freq: f, type: 'sine', duration: 0.28, gain: 0.14, delay: i * 0.07 });
    });
  }

  playPlateRelease() {
    this.playTone({ freq: 180, endFreq: 115, type: 'triangle', duration: 0.14, gain: 0.09 });
  }

  playUiClick() {
    this.playTone({ freq: 520, endFreq: 680, type: 'sine', duration: 0.06, gain: 0.08 });
  }

  playEcho() {
    this.playTone({ freq: 290, endFreq: 580, type: 'sine', duration: 0.24, gain: 0.16 });
  }

  playPossess() {
    this.playTone({ freq: 140, endFreq: 310, type: 'sawtooth', duration: 0.28, gain: 0.14 });
  }

  playSplit() {
    this.playTone({ freq: 440, endFreq: 660, type: 'triangle', duration: 0.2, gain: 0.16 });
    this.playTone({ freq: 330, endFreq: 495, type: 'triangle', duration: 0.2, gain: 0.14, delay: 0.04 });
  }

  playRift() {
    this.playNoise(0.16, 0.14, 1100);
    this.playTone({ freq: 240, endFreq: 720, type: 'sine', duration: 0.3, gain: 0.18 });
  }

  playEnergyRecharge() {
    this.playTone({ freq: 320, endFreq: 640, type: 'sine', duration: 0.24, gain: 0.18 });
    this.playTone({ freq: 480, endFreq: 960, type: 'triangle', duration: 0.24, gain: 0.14, delay: 0.06 });
  }

  playDoor() {
    this.playNoise(0.22, 0.16, 300);
    this.playTone({ freq: 140, endFreq: 220, type: 'sawtooth', duration: 0.24, gain: 0.12 });
  }

  playTrap() {
    this.playTone({ freq: 240, endFreq: 120, type: 'square', duration: 0.12, gain: 0.09 });
  }

  playDamage() {
    this.playNoise(0.2, 0.26, 520);
    this.playTone({ freq: 190, endFreq: 65, type: 'sawtooth', duration: 0.26, gain: 0.24 });
  }

  playVictory() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      this.playTone({ freq: f, type: 'triangle', duration: 0.45, gain: 0.22, delay: i * 0.11 });
    });
  }

  playFailure() {
    const notes = [293.66, 261.63, 220, 164.81];
    notes.forEach((f, i) => {
      this.playTone({ freq: f, type: 'sawtooth', duration: 0.3, gain: 0.16, delay: i * 0.12 });
    });
  }

  // ---- Ambient Procedural Music (Web Audio Lookahead Scheduler) ----
  startMusic(theme = 'menu') {
    if (this.currentTheme === theme && this.musicTimer) return;
    this.stopMusic();
    this.currentTheme = theme;

    const scales = {
      menu: [146.83, 174.61, 220.0, 261.63, 293.66],
      ruins: [130.81, 155.56, 196.0, 233.08, 261.63],
      temple: [110.0, 130.81, 164.81, 196.0, 220.0],
      underground: [98.0, 116.54, 146.83, 174.61, 196.0],
      fortress: [110.0, 138.59, 164.81, 207.65, 220.0]
    };

    const pool = scales[theme] || scales.menu;
    let step = 0;
    let nextNoteTime = this.ctx ? this.ctx.currentTime + 0.05 : 0;
    const stepDur = 1.4;

    const schedule = () => {
      if (!this.unlocked || !this.ctx || this.settings.muted || this.ctx.state !== 'running') {
        if (this.ctx) nextNoteTime = this.ctx.currentTime + 0.05;
        return;
      }
      if (nextNoteTime < this.ctx.currentTime - 0.5) {
        nextNoteTime = this.ctx.currentTime + 0.05;
      }
      while (nextNoteTime < this.ctx.currentTime + 0.35) {
        const delay = Math.max(0, nextNoteTime - this.ctx.currentTime);
        const note = pool[(step * 3 + (step % 2)) % pool.length];
        this.playTone({
          freq: note,
          type: 'sine',
          duration: 1.55,
          gain: 0.16,
          attack: 0.25,
          target: 'music',
          delay
        });
        if (step % 2 === 0) {
          this.playTone({
            freq: note * 0.5,
            type: 'triangle',
            duration: 2.1,
            gain: 0.12,
            attack: 0.35,
            target: 'music',
            delay
          });
        }
        nextNoteTime += stepDur;
        step++;
      }
    };

    schedule();
    this.musicTimer = setInterval(schedule, 150);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.currentTheme = null;
  }
}
