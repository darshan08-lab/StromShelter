(function (ns) {
  'use strict';

  /**
   * Procedural Web Audio API sound manager.
   * Generates atmospheric storm rain, rolling thunder, footsteps, door latches,
   * pickup chimes, and subtle UI clicks cleanly offline with zero external files.
   * Respects browser autoplay restrictions by unlocking on first user gesture.
   */
  class AudioManager {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.rainGain = null;
      this.rainFilter = null;
      this.muted = false;
      this.unlocked = false;
      this._noiseBuffer = null;
    }

    /**
     * Call from a user gesture (click / keypress) to initialize Web Audio.
     */
    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);

        this._noiseBuffer = this._createNoiseBuffer(3.0);
        this._startRainBed();
        this.unlocked = true;
      } catch (err) {
        console.warn('[AudioManager] Web Audio unavailable:', err);
      }
    }

    _createNoiseBuffer(durationSeconds) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * durationSeconds);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      // Soft pink-ish filtered noise for realistic rain texture
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.16) * 0.65));
      }
      return buffer;
    }

    _startRainBed() {
      const source = this.ctx.createBufferSource();
      source.buffer = this._noiseBuffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.55;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.08;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      source.start();

      this.rainFilter = filter;
      this.rainGain = gain;
    }

    /**
     * Dynamically modulate rain bed loudness and tone based on storm intensity
     * and whether the survivor is sheltered indoors.
     */
    setAmbience(stormIntensity, insideShelter) {
      if (!this.unlocked || !this.ctx || !this.rainGain || !this.rainFilter) return;
      const now = this.ctx.currentTime;
      const targetVolume = insideShelter
        ? 0.03 + stormIntensity * 0.04
        : 0.06 + stormIntensity * 0.12;
      const targetFreq = insideShelter ? 420 : 880 + stormIntensity * 520;

      this.rainGain.gain.setTargetAtTime(targetVolume, now, 0.28);
      this.rainFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
      }
      return this.muted;
    }

    playThunder(intensity = 0.8) {
      if (!this.unlocked || this.muted || !this.ctx || !this._noiseBuffer) return;

      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(160 + intensity * 120, now);
      lowpass.frequency.exponentialRampToValueAtTime(52, now + 2.4);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);

      src.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(this.masterGain);

      src.start(now, Math.random() * 1.2, 2.7);
    }

    playClick() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.055);

      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    playDoor(entering = true) {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      const startFreq = entering ? 130 : 175;
      const endFreq = entering ? 72 : 112;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.18);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    playPickup() {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [440, 587.33];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.065);
        gain.gain.setValueAtTime(0.001, now + i * 0.065);
        gain.gain.linearRampToValueAtTime(0.09, now + i * 0.065 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.22);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.065);
        osc.stop(now + i * 0.065 + 0.24);
      });
    }

    playFootstep() {
      if (!this.unlocked || this.muted || !this.ctx || !this._noiseBuffer) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480 + Math.random() * 140;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 2.0, 0.06);
    }
  }

  ns.AudioManager = AudioManager;
})(window.StromShelter = window.StromShelter || {});
