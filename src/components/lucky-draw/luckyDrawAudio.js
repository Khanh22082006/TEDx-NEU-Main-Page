/**
 * TEDx NEU Event / Gala & Lounge Audio Engine for Lucky Draw.
 * Synthesizes warm Rhodes-style Gala (116 BPM) & Lounge (88 BPM) BGM with master low-pass warmth,
 * zero-latency WebAudio spin track playback, broadcast victory fanfare, and multi-burst firework pops.
 */
class TedxLuckyDrawAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmFilter = null;
    this.wheelSpinAudio = null;
    this.wheelSpinAudioUrl = null;
    this.wheelFadeTimer = null;
    this.spinBufferCache = new Map();
    this.spinBufferPromises = new Map();
    this.activeBufferSource = null;
    this.activeBufferGain = null;
    this.activeSpinTrimMode = 'from-start';
    this.tailFadeTimer = null;
    this.bgmMood = 'gala'; // 'gala' | 'lounge' | 'off'
    this.spinMusic = 'wheel'; // 'wheel' | 'pulse'
    this.masterVolume = 0.5;
    this.spinTrackVolume = 0.75;
    this.isSpinning = false;
    this.spinSig = '';
    this.activeSpinId = null;
    this.suppressedSpinId = null;
    this.activeFallbackTimer = null;
    this.pendingSpinPlayback = null;
    this.onAutoplayBlocked = null;
    this.onSpinAudioStatus = null;
    this.bgmTimer = null;
    this.spinTimer = null;
    this.duckTimer = null;
    this.ducked = false;
    this.stepIdx = 0;
  }

  isContextSuspended() {
    const ctx = this.ctx;
    return !ctx || ctx.state !== 'running';
  }

  suppressSpin(spinId) {
    this.suppressedSpinId = spinId ?? '__current__';
    this.pendingSpinPlayback = null;
    if (this.activeFallbackTimer) {
      clearTimeout(this.activeFallbackTimer);
      this.activeFallbackTimer = null;
    }
    this.isSpinning = false;
    this.spinSig = '';
    this.activeSpinId = null;
    if (this.spinTimer) {
      clearInterval(this.spinTimer);
      this.spinTimer = null;
    }
    this.stopWheelAudio(false, false);
  }

  unlock() {
    const ctx = this.getCtx();
    const resumePending = () => {
      const pending = this.pendingSpinPlayback;
      if (
        pending &&
        this.isSpinning &&
        this.spinSig === pending.nextSig &&
        !this.activeBufferSource &&
        !(pending.spinId != null && this.suppressedSpinId === pending.spinId)
      ) {
        this.pendingSpinPlayback = null;
        const elapsedSec = Math.max(0, (Date.now() - pending.startedAt) / 1000);
        pending.resumeFn(elapsedSec);
      }
    };
    if (ctx && ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            if (typeof this.onAutoplayBlocked === 'function') this.onAutoplayBlocked(false);
            resumePending();
          }
        })
        .catch(() => {});
    } else if (ctx && ctx.state === 'running') {
      if (typeof this.onAutoplayBlocked === 'function') this.onAutoplayBlocked(false);
      resumePending();
    }
  }

  setMasterVolume(vol) {
    const num = Number(vol);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0, Math.min(1, num));
    this.masterVolume = clamped;
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
      } catch {
        try {
          this.masterGain.gain.value = clamped;
        } catch {}
      }
    }
    if (this.wheelSpinAudio && !this.wheelFadeTimer) {
      try {
        this.wheelSpinAudio.volume = Math.max(0, Math.min(1, this.spinTrackVolume * clamped));
      } catch {}
    }
  }

  playTone(freq, duration = 0.05, gainVal = 0.06, type = 'triangle') {
    const ctx = this.getCtx();
    if (!ctx || !this.masterGain || this.masterVolume <= 0.001) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {}
  }

  getCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.masterVolume;
        this.masterGain.connect(this.ctx.destination);

        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmFilter.type = 'lowpass';
        this.bgmFilter.frequency.value = 2400;
        this.bgmFilter.Q.value = 0.7;
        this.bgmFilter.connect(this.masterGain);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setBgmEnabled(enabled) {
    this.setBgmMood(enabled ? (this.bgmMood === 'off' ? 'gala' : this.bgmMood) : 'off');
  }

  setBgmMood(mood) {
    const nextMood = mood || 'off';
    // Idempotent: never kill & restart an already-running BGM timer (prevents rhythmic stutter on every click)
    if (this.bgmMood === nextMood && (nextMood === 'off' || this.bgmTimer)) {
      return;
    }
    this.bgmMood = nextMood;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmMood === 'off' || typeof window === 'undefined') return;

    const isGala = this.bgmMood === 'gala';
    const stepMs = isGala ? 258 : 340;

    const galaChords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 261.63, 293.66, 349.23], // G7sus4
      [164.81, 246.94, 293.66, 392.0], // Em7
      [220.0, 293.66, 329.63, 392.0],  // A7sus4
    ];
    const galaBass = [130.81, 98.0, 110.0, 87.31, 146.83, 98.0, 123.47, 110.0];
    const galaArp = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 659.25];

    const loungeChords = [
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [196.0, 246.94, 293.66, 329.63, 440.0],  // G6/9
    ];
    const loungeBass = [130.81, 110.0, 87.31, 98.0];
    const loungeSparkle = [659.25, 587.33, 523.25, 783.99];

    const playStep = () => {
      if (this.bgmMood === 'off') return;
      // Pause synthesized BGM while spin track is playing: 0 wasted oscillator CPU & cleaner audio
      if (this.isSpinning && this.spinMusic === 'wheel' && this.wheelSpinAudioUrl) return;
      const ctx = this.getCtx();
      if (!ctx || !this.bgmFilter || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const volScale = this.ducked ? 0.18 : this.isSpinning ? 0.35 : 1.0;
      const bar = Math.floor(this.stepIdx / 8) % (isGala ? galaChords.length : loungeChords.length);
      const subStep = this.stepIdx % 8;

      try {
        if (subStep === 0 || (isGala && subStep === 5)) {
          const chord = isGala ? galaChords[bar] : loungeChords[bar];
          const dur = subStep === 0 ? (isGala ? 1.35 : 2.5) : 0.55;
          const baseAmp = (subStep === 0 ? 0.022 : 0.012) * volScale;
          chord.forEach((freq) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(baseAmp, now + 0.035);
            g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
            osc.connect(g);
            g.connect(this.bgmFilter);
            osc.start(now);
            osc.stop(now + dur + 0.03);
          });
        }

        if (subStep === 0 || (isGala && (subStep === 3 || subStep === 6)) || (!isGala && subStep === 4)) {
          const bassFreq = isGala ? galaBass[bar] : loungeBass[bar];
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(subStep === 6 ? bassFreq * 1.5 : bassFreq, now);
          const dur = isGala ? 0.32 : 0.75;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime((subStep === 0 ? 0.068 : 0.042) * volScale, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
          osc.connect(g);
          g.connect(this.bgmFilter);
          osc.start(now);
          osc.stop(now + dur + 0.02);
        }

        if (isGala && (subStep === 2 || subStep === 6)) {
          const len = Math.floor(ctx.sampleRate * 0.035);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
          }
          const noise = ctx.createBufferSource();
          noise.buffer = buf;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6500;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.022 * volScale, now);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.035);
          noise.connect(hp);
          hp.connect(g);
          g.connect(this.masterGain);
          noise.start(now);
        }

        if ((isGala && subStep % 2 === 1) || (!isGala && (subStep === 2 || subStep === 6))) {
          const freq = isGala
            ? galaArp[(this.stepIdx >> 1) % galaArp.length]
            : loungeSparkle[(bar + (subStep === 6 ? 1 : 0)) % loungeSparkle.length];
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          const dur = isGala ? 0.24 : 0.55;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime((isGala ? 0.016 : 0.012) * volScale, now + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
          osc.connect(g);
          g.connect(this.bgmFilter);
          osc.start(now);
          osc.stop(now + dur + 0.02);
        }
      } catch {}

      this.stepIdx++;
    };

    playStep();
    this.bgmTimer = setInterval(playStep, stepMs);
  }

  setSpinMusic(mode) {
    this.spinMusic = mode || 'wheel';
  }

  stopWheelAudio(fadeOut = true, allowNaturalTail = false) {
    this.pendingSpinPlayback = null;
    if (this.wheelFadeTimer) {
      clearInterval(this.wheelFadeTimer);
      this.wheelFadeTimer = null;
    }
    if (this.tailFadeTimer) {
      clearTimeout(this.tailFadeTimer);
      this.tailFadeTimer = null;
    }

    // Stop active WebAudio buffer source (smoothly or letting preset outro tail finish)
    const src = this.activeBufferSource;
    const gainNode = this.activeBufferGain;
    if (src && gainNode) {
      if (allowNaturalTail && fadeOut && this.activeSpinTrimMode === 'from-start') {
        // Built-in 5s/10s/15s/20s/30s tracks have a 2–5s natural ending chord after the countdown;
        // let it ring out naturally and gently fade after 2.6s if still playing.
        this.tailFadeTimer = setTimeout(() => {
          this.tailFadeTimer = null;
          if (this.activeBufferSource === src) {
            this.stopWheelAudio(true, false);
          }
        }, 2600);
        return;
      }
      this.activeBufferSource = null;
      this.activeBufferGain = null;
      try {
        const ctx = this.ctx;
        if (fadeOut && ctx && ctx.state === 'running') {
          const now = ctx.currentTime;
          gainNode.gain.cancelScheduledValues(now);
          gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
          gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
          setTimeout(() => {
            try { src.stop(); } catch {}
            try { src.disconnect(); } catch {}
            try { gainNode.disconnect(); } catch {}
          }, 360);
        } else {
          try { src.stop(); } catch {}
          try { src.disconnect(); } catch {}
          try { gainNode.disconnect(); } catch {}
        }
      } catch {}
    }

    const audio = this.wheelSpinAudio;
    if (!audio) return;
    if (allowNaturalTail && fadeOut && this.activeSpinTrimMode === 'from-start' && !audio.paused) {
      this.tailFadeTimer = setTimeout(() => {
        this.tailFadeTimer = null;
        this.stopWheelAudio(true, false);
      }, 2600);
      return;
    }
    if (!fadeOut || audio.paused) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
      return;
    }
    const startVol = audio.volume;
    let step = 0;
    this.wheelFadeTimer = setInterval(() => {
      step++;
      const v = Math.max(0, startVol * (1 - step / 8));
      try {
        audio.volume = v;
      } catch {}
      if (step >= 8) {
        if (this.wheelFadeTimer) {
          clearInterval(this.wheelFadeTimer);
          this.wheelFadeTimer = null;
        }
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {}
      }
    }, 35);
  }

  loadSpinBuffer(url) {
    if (typeof window === 'undefined' || !url || typeof fetch !== 'function') return Promise.resolve(null);
    if (this.spinBufferCache.has(url)) return Promise.resolve(this.spinBufferCache.get(url));
    if (this.spinBufferPromises.has(url)) return this.spinBufferPromises.get(url);

    const ctx = this.getCtx();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(null);

    const p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((decoded) => {
        if (this.spinBufferCache.size > 10) this.spinBufferCache.clear();
        this.spinBufferCache.set(url, decoded);
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        this.spinBufferPromises.delete(url);
      });

    this.spinBufferPromises.set(url, p);
    return p;
  }

  preloadSpinAudio(url) {
    if (typeof window === 'undefined' || !url) return null;
    this.wheelSpinAudioUrl = url;
    // Pre-decode into WebAudio RAM buffer for 0ms instant playback on Display
    this.loadSpinBuffer(url);
    if (this.wheelSpinAudio && this.wheelSpinAudio._srcUrl === url) {
      return this.wheelSpinAudio;
    }
    const audio = new Audio(url);
    audio.preload = 'metadata';
    audio.loop = false;
    audio._srcUrl = url;
    this.wheelSpinAudio = audio;
    return audio;
  }

  computeStartOffset(totalDur, durationSec, spinAudio) {
    const mode = spinAudio?.trimMode || 'from-start';
    if (mode === 'manual') {
      const offset = Math.max(0, Number(spinAudio?.startOffsetSec) || 0);
      return totalDur > 0 ? Math.min(offset, Math.max(0, totalDur - 0.5)) : offset;
    }
    if (mode === 'end-align' && totalDur > 0) {
      return Math.max(0, totalDur - durationSec);
    }
    return 0;
  }

  setSpinning(spinning, sfxEnabled, spinMode, options = {}) {
    if (spinMode) this.spinMusic = spinMode;
    const spinAudioOpt = options?.spinAudio || null;
    const spinId = options?.spinStartedAt ?? null;

    // If another tab (e.g. Admin backup) already owns playback for this exact spin, stay silent so switching tabs never restarts audio!
    if (spinning && spinId != null && this.suppressedSpinId === spinId) {
      return;
    }
    if (!spinning) {
      this.suppressedSpinId = null;
    }

    // Idempotent: the same spin already playing must NEVER restart (every SSE message re-invokes this).
    // Volume is excluded from the signature and applied live instead.
    const nextSig =
      spinning && sfxEnabled
        ? [
            spinId ?? '',
            this.spinMusic,
            spinAudioOpt?.url || '',
            spinAudioOpt?.trimMode || 'from-start',
            Number(spinAudioOpt?.startOffsetSec) || 0,
            Number(options?.spinDurationSeconds) || 0,
          ].join('|')
        : '';
    if (nextSig && this.isSpinning && this.spinSig === nextSig) {
      const v = Number(spinAudioOpt?.volume);
      if (Number.isFinite(v)) {
        const clamped = Math.max(0, Math.min(1, v));
        this.spinTrackVolume = clamped;
        if (this.activeBufferGain && this.ctx) {
          try {
            this.activeBufferGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.04);
          } catch {}
        }
        if (this.wheelSpinAudio && !this.wheelFadeTimer) {
          try {
            this.wheelSpinAudio.volume = Math.max(0, Math.min(1, clamped * this.masterVolume));
          } catch {}
        }
      }
      return;
    }
    this.spinSig = nextSig;
    this.activeSpinId = spinning ? spinId : null;
    this.pendingSpinPlayback = null;
    if (this.activeFallbackTimer) {
      clearTimeout(this.activeFallbackTimer);
      this.activeFallbackTimer = null;
    }

    this.isSpinning = spinning;
    if (this.spinTimer) {
      clearInterval(this.spinTimer);
      this.spinTimer = null;
    }
    if (!spinning || !sfxEnabled) {
      // Allow natural outro tail on preset 'from-start' tracks when a spin completes normally
      this.stopWheelAudio(true, Boolean(sfxEnabled && !spinning));
      return;
    }
    const spinAudio = options?.spinAudio || null;
    const durationSec = Math.max(5, Math.min(30, Number(options?.spinDurationSeconds) || 6));

    const isStillValid = () =>
      this.isSpinning &&
      this.spinSig === nextSig &&
      !(spinId != null && this.suppressedSpinId === spinId);

    if (this.spinMusic === 'wheel' && spinAudio?.url && typeof window !== 'undefined') {
      this.stopWheelAudio(false, false);
      this.activeSpinTrimMode = spinAudio.trimMode || 'from-start';
      const targetVol = Number.isFinite(Number(spinAudio.volume))
        ? Math.max(0, Math.min(1, Number(spinAudio.volume)))
        : 0.75;
      this.spinTrackVolume = targetVol;

      const spinStartedWallMs = Date.now();
      const notifyStatus = (status) => {
        if (!isStillValid() && status === 'playing') return;
        if (typeof this.onAutoplayBlocked === 'function') {
          this.onAutoplayBlocked(status === 'blocked');
        }
        if (typeof this.onSpinAudioStatus === 'function') {
          this.onSpinAudioStatus(status);
        }
      };

      const playHtmlAudioFallback = (extraElapsedSec = 0) => {
        if (!isStillValid()) return;
        try {
          const audio = this.preloadSpinAudio(spinAudio.url);
          const startPlayback = () => {
            if (!isStillValid()) return;
            const totalDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
            const baseStart = this.computeStartOffset(totalDur, durationSec, spinAudio);
            const startAt = totalDur > 0 ? Math.min(baseStart + extraElapsedSec, Math.max(0, totalDur - 0.25)) : baseStart + extraElapsedSec;
            audio.loop = totalDur > 0 && totalDur < durationSec;
            try {
              audio.currentTime = startAt;
            } catch {}
            audio.volume = Math.max(0, Math.min(1, targetVol * this.masterVolume));
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.then === 'function') {
              playPromise
                .then(() => {
                  if (!isStillValid()) {
                    try { audio.pause(); } catch {}
                    return;
                  }
                  this.pendingSpinPlayback = null;
                  notifyStatus('playing');
                })
                .catch(() => {
                  if (!isStillValid()) return;
                  this.pendingSpinPlayback = {
                    nextSig,
                    spinId,
                    startedAt: spinStartedWallMs,
                    resumeFn: (elapsedSec) => {
                      if (!isStillValid()) return;
                      const cached = this.spinBufferCache.get(spinAudio.url);
                      if (cached) startDecodedBuffer(cached, elapsedSec);
                      else playHtmlAudioFallback(elapsedSec);
                    },
                  };
                  notifyStatus('blocked');
                });
            } else {
              notifyStatus('playing');
            }
          };

          if (audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0) {
            startPlayback();
          } else {
            audio.addEventListener('loadedmetadata', startPlayback, { once: true });
            audio.load();
          }
        } catch {
          notifyStatus('blocked');
        }
      };

      const startDecodedBuffer = (buf, extraElapsedSec = 0) => {
        if (!isStillValid()) return;
        const ctx = this.getCtx();
        if (!ctx || !this.masterGain || !buf) {
          playHtmlAudioFallback(extraElapsedSec);
          return;
        }
        const launch = (elapsedOverride = extraElapsedSec) => {
          if (!isStillValid()) return;
          if (this.activeBufferSource) return;
          try {
            // Stop any HTMLAudio fallback if it was started
            if (this.wheelSpinAudio && !this.wheelSpinAudio.paused) {
              try {
                this.wheelSpinAudio.pause();
              } catch {}
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = buf.duration > 0 && buf.duration < durationSec;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(targetVol, ctx.currentTime);
            src.connect(gain);
            gain.connect(this.masterGain);
            const baseStart = this.computeStartOffset(buf.duration, durationSec, spinAudio);
            const startAt =
              buf.duration > 0
                ? Math.min(baseStart + elapsedOverride, Math.max(0, buf.duration - 0.25))
                : baseStart + elapsedOverride;
            src.onended = () => {
              if (this.activeBufferSource === src) {
                this.activeBufferSource = null;
                this.activeBufferGain = null;
              }
            };
            this.activeBufferSource = src;
            this.activeBufferGain = gain;
            this.pendingSpinPlayback = null;
            src.start(0, startAt);
            notifyStatus('playing');
          } catch {
            playHtmlAudioFallback(elapsedOverride);
          }
        };
        if (ctx.state === 'suspended') {
          // NEVER hang on Chrome's suspended ctx.resume() promise: race against 90ms timeout
          // and immediately try <audio> fallback (which often plays immediately on interacted origins)
          let settled = false;
          const fallbackTimer = setTimeout(() => {
            if (this.activeFallbackTimer === fallbackTimer) {
              this.activeFallbackTimer = null;
            }
            if (settled || !isStillValid()) return;
            settled = true;
            if (ctx.state === 'running') {
              launch(Math.max(0, (Date.now() - spinStartedWallMs) / 1000));
            } else {
              playHtmlAudioFallback(Math.max(0, (Date.now() - spinStartedWallMs) / 1000));
            }
          }, 90);
          this.activeFallbackTimer = fallbackTimer;
          ctx
            .resume()
            .then(() => {
              if (settled) return;
              settled = true;
              clearTimeout(fallbackTimer);
              if (this.activeFallbackTimer === fallbackTimer) {
                this.activeFallbackTimer = null;
              }
              if (!isStillValid()) return;
              if (ctx.state === 'running') {
                launch(Math.max(0, (Date.now() - spinStartedWallMs) / 1000));
              } else {
                playHtmlAudioFallback(Math.max(0, (Date.now() - spinStartedWallMs) / 1000));
              }
            })
            .catch(() => {
              if (settled) return;
              settled = true;
              clearTimeout(fallbackTimer);
              if (this.activeFallbackTimer === fallbackTimer) {
                this.activeFallbackTimer = null;
              }
              if (!isStillValid()) return;
              playHtmlAudioFallback(Math.max(0, (Date.now() - spinStartedWallMs) / 1000));
            });
        } else {
          launch(extraElapsedSec);
        }
      };

      const cachedBuf = this.spinBufferCache.get(spinAudio.url);
      if (cachedBuf) {
        startDecodedBuffer(cachedBuf);
      } else if (this.getCtx() && typeof this.getCtx().decodeAudioData === 'function' && typeof fetch === 'function') {
        this.loadSpinBuffer(spinAudio.url).then((buf) => {
          if (buf) startDecodedBuffer(buf);
          else playHtmlAudioFallback();
        });
      } else {
        playHtmlAudioFallback();
      }
      return;
    }
    this.stopWheelAudio(false, false);
    if (spinning && sfxEnabled) {
      let beat = 0;
      const playPulse = () => {
        const ctx = this.getCtx();
        if (!ctx || !this.masterGain) return;
        const now = ctx.currentTime;
        try {
          const freqs = [110, 110, 130.81, 146.83, 130.81, 146.83, 164.81, 196.0];
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const f = freqs[beat % freqs.length];
          osc.frequency.setValueAtTime(f * 1.15, now);
          osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + 0.12);
          gain.gain.setValueAtTime(0.075, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 0.14);

          if (beat % 2 === 1) {
            const len = Math.floor(ctx.sampleRate * 0.03);
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
              data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.3));
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 4200;
            const sg = ctx.createGain();
            sg.gain.setValueAtTime(0.03, now);
            sg.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
            src.connect(bp);
            bp.connect(sg);
            sg.connect(this.masterGain);
            src.start(now);
          }
          beat++;
        } catch {}
      };
      playPulse();
      this.spinTimer = setInterval(playPulse, 195);
    }
  }

  playCelebration(sfxEnabled) {
    if (!sfxEnabled) return;
    this.ducked = true;
    if (this.duckTimer) clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      this.ducked = false;
    }, 3600);

    const ctx = this.getCtx();
    if (!ctx || !this.masterGain) return;
    const baseTime = ctx.currentTime;

    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.24, vol: 0.11 },
      { freq: 659.25, delay: 0.11, dur: 0.24, vol: 0.11 },
      { freq: 783.99, delay: 0.22, dur: 0.26, vol: 0.12 },
      { freq: 987.77, delay: 0.34, dur: 0.28, vol: 0.11 },
      { freq: 1046.5, delay: 0.46, dur: 1.05, vol: 0.14 },
      { freq: 783.99, delay: 0.46, dur: 1.0, vol: 0.08 },
      { freq: 659.25, delay: 0.46, dur: 1.0, vol: 0.07 },
      { freq: 523.25, delay: 0.46, dur: 1.0, vol: 0.07 },
    ];

    notes.forEach(({ freq, delay, dur, vol }) => {
      try {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3200;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, baseTime + delay);
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, baseTime + delay);

        const ovGain = ctx.createGain();
        ovGain.gain.value = 0.25;

        g.gain.setValueAtTime(0.0001, baseTime + delay);
        g.gain.linearRampToValueAtTime(vol, baseTime + delay + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0008, baseTime + delay + dur);

        osc.connect(lp);
        overtone.connect(ovGain);
        ovGain.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);

        osc.start(baseTime + delay);
        overtone.start(baseTime + delay);
        osc.stop(baseTime + delay + dur + 0.04);
        overtone.stop(baseTime + delay + dur + 0.04);
      } catch {}
    });

    [140, 480, 860, 1260].forEach((delayMs, idx) => {
      setTimeout(() => {
        try {
          const now = ctx.currentTime;
          const len = Math.floor(ctx.sampleRate * 0.2);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 950 + idx * 280 + Math.random() * 350;
          filter.Q.value = 1.1;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain);
          src.start(now);
        } catch {}
      }, delayMs);
    });
  }

  stopAll() {
    this.isSpinning = false;
    this.spinSig = '';
    this.activeSpinId = null;
    this.suppressedSpinId = null;
    this.pendingSpinPlayback = null;
    if (this.activeFallbackTimer) {
      clearTimeout(this.activeFallbackTimer);
      this.activeFallbackTimer = null;
    }
    this.ducked = false;
    this.stopWheelAudio(false);
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.spinTimer) {
      clearInterval(this.spinTimer);
      this.spinTimer = null;
    }
    if (this.duckTimer) {
      clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
  }
}

export const tedxLuckyDrawAudio = new TedxLuckyDrawAudio();
