/**
 * Web Audio API Lo-Fi Chill & Cinematic Downtempo Synthesizer
 * Mặc định TẮT — chỉ kích hoạt khi người dùng chủ động bật nút Âm thanh.
 * Gồm vòng hòa âm 8 ô nhịp (Dm9 → Bbmaj7 → Fmaj9 → Gm7 / A7sus4),
 * Electric Piano / Rhodes rải hợp âm mềm, Sub Bass trầm ấm,
 * Lo-Fi beat ~76 BPM có swing & nhấn nhá tự nhiên, Stereo Tape Echo,
 * và giai điệu ngũ cung biến tấu theo từng Phase 1 – 2 – 3.
 */

const BPM = 76;
const STEP_SECONDS = 60 / BPM / 4; // 16th-note grid (~0.1974s)
const SWING_OFFSET = 0.017; // 17ms swing delay on even/odd off-beats for human pocket

// 8-bar progression (steps per bar = 16, total = 128 steps):
// Bars 0-1: Dm9 | Bars 2-3: Bbmaj7 | Bars 4-5: Fmaj9 | Bar 6: Gm7 | Bar 7: A7sus4 -> A7
const CHORDS = [
  { root: 73.42, bass5: 110.0, notes: [220.0, 261.63, 329.63, 349.23] }, // Dm9
  { root: 73.42, bass5: 110.0, notes: [220.0, 261.63, 329.63, 392.0] }, // Dm11 color
  { root: 58.27, bass5: 87.31, notes: [233.08, 293.66, 349.23, 440.0] }, // Bbmaj7
  { root: 58.27, bass5: 87.31, notes: [233.08, 293.66, 329.63, 440.0] }, // Bbmaj7(#11) color
  { root: 87.31, bass5: 130.81, notes: [220.0, 261.63, 329.63, 392.0] }, // Fmaj9
  { root: 87.31, bass5: 130.81, notes: [220.0, 261.63, 349.23, 440.0] }, // Fmaj7 color
  { root: 98.0, bass5: 146.83, notes: [233.08, 293.66, 349.23, 440.0] }, // Gm9
  { root: 110.0, bass5: 82.41, notes: [220.0, 277.18, 329.63, 392.0] }, // A7 turnaround
];

// Pentatonic / Lydian chill pluck pool (D4..A5)
const PHASE_MELODIES = {
  'phase-1': [587.33, 659.25, 698.46, 880.0, 523.25, 783.99],
  'phase-2': [523.25, 587.33, 698.46, 783.99, 880.0, 1046.5],
  'phase-3': [659.25, 698.46, 880.0, 932.33, 1046.5, 587.33],
};

class AmbientSoundscape {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.phaseMode = 'phase-1';

    this.masterGain = null;
    this.dryBus = null;
    this.tapeFilter = null;
    this.compressor = null;
    this.delaySend = null;
    this.delayNodes = [];
    this.crackleSource = null;
    this.crackleGain = null;
    this.noiseBuffer = null;

    this.schedulerId = null;
    this.stopTimer = null;
    this.nextStepTime = 0;
    this.currentStep = 0;
    this.lastPluckFreq = 659.25;
  }

  initContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        // Softened pink-ish spectrum for brushed percussion & tape texture
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + white * 0.18) * 0.32));
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  setupAudioGraph() {
    if (!this.ctx) return false;
    const t = this.ctx.currentTime;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0008, t);
    this.masterGain.gain.exponentialRampToValueAtTime(0.46, t + 1.1);

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-16, t);
    this.compressor.knee.setValueAtTime(14, t);
    this.compressor.ratio.setValueAtTime(3.2, t);
    this.compressor.attack.setValueAtTime(0.015, t);
    this.compressor.release.setValueAtTime(0.22, t);

    this.tapeFilter = this.ctx.createBiquadFilter();
    this.tapeFilter.type = 'lowpass';
    this.tapeFilter.frequency.setValueAtTime(this.getTargetCutoff(), t);
    this.tapeFilter.Q.setValueAtTime(0.9, t);

    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.setValueAtTime(1.0, t);

    // Stereo ping-pong-inspired tape echo send
    this.delaySend = this.ctx.createGain();
    this.delaySend.gain.setValueAtTime(0.32, t);

    const delayL = this.ctx.createDelay(1.0);
    const delayR = this.ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(STEP_SECONDS * 1.5, t); // dotted 8th (~0.296s)
    delayR.delayTime.setValueAtTime(STEP_SECONDS * 2.25, t); // ~0.444s

    const fbL = this.ctx.createGain();
    const fbR = this.ctx.createGain();
    fbL.gain.setValueAtTime(0.26, t);
    fbR.gain.setValueAtTime(0.24, t);

    const wetFilter = this.ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.setValueAtTime(1550, t);

    const wetMix = this.ctx.createGain();
    wetMix.gain.setValueAtTime(0.42, t);

    this.dryBus.connect(this.tapeFilter);
    this.dryBus.connect(this.delaySend);

    this.delaySend.connect(delayL);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    delayL.connect(wetFilter);
    delayR.connect(wetFilter);
    wetFilter.connect(wetMix);
    wetMix.connect(this.tapeFilter);

    this.tapeFilter.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.delayNodes = [delayL, delayR, fbL, fbR, wetFilter, wetMix];

    // Subtle warm vinyl/air noise layer (extremely soft analog breath)
    if (this.noiseBuffer) {
      const crackle = this.ctx.createBufferSource();
      crackle.buffer = this.noiseBuffer;
      crackle.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1800, t);
      bp.Q.setValueAtTime(0.7, t);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.012, t);

      crackle.connect(bp);
      bp.connect(cGain);
      cGain.connect(this.dryBus);
      crackle.start(t);

      this.crackleSource = crackle;
      this.crackleGain = cGain;
    }

    return true;
  }

  getTargetCutoff() {
    if (this.phaseMode === 'phase-2') return 2550;
    if (this.phaseMode === 'phase-3') return 2250;
    return 1950;
  }

  // Warm Rhodes / Electric Piano note (fundamental + subtle tine harmonic + gentle pitch drift)
  triggerRhodesNote(freq, time, duration, velocity = 0.085, sendEcho = false) {
    if (!this.ctx || !this.dryBus) return;
    const bodyOsc = this.ctx.createOscillator();
    const tineOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    const tineGain = this.ctx.createGain();
    const voiceFilter = this.ctx.createBiquadFilter();

    bodyOsc.type = 'sine';
    tineOsc.type = 'triangle';
    const microDetune = (Math.random() - 0.5) * 3.5; // +/- ~2 cents tape wobble
    bodyOsc.frequency.setValueAtTime(freq, time);
    bodyOsc.detune.setValueAtTime(microDetune, time);
    tineOsc.frequency.setValueAtTime(freq * 2, time);
    tineOsc.detune.setValueAtTime(-microDetune, time);

    voiceFilter.type = 'lowpass';
    voiceFilter.frequency.setValueAtTime(1750, time);
    voiceFilter.frequency.exponentialRampToValueAtTime(720, time + duration);

    bodyGain.gain.setValueAtTime(0.0005, time);
    bodyGain.gain.linearRampToValueAtTime(velocity, time + 0.022);
    bodyGain.gain.exponentialRampToValueAtTime(velocity * 0.45, time + duration * 0.45);
    bodyGain.gain.exponentialRampToValueAtTime(0.0004, time + duration);

    // Subtle bell tine attack on first 90ms
    tineGain.gain.setValueAtTime(0.0003, time);
    tineGain.gain.linearRampToValueAtTime(velocity * 0.24, time + 0.008);
    tineGain.gain.exponentialRampToValueAtTime(0.0002, time + 0.22);

    bodyOsc.connect(bodyGain);
    tineOsc.connect(tineGain);
    bodyGain.connect(voiceFilter);
    tineGain.connect(voiceFilter);
    voiceFilter.connect(this.dryBus);
    if (sendEcho && this.delaySend) {
      voiceFilter.connect(this.delaySend);
    }

    bodyOsc.start(time);
    tineOsc.start(time);
    bodyOsc.stop(time + duration + 0.05);
    tineOsc.stop(time + 0.28);
  }

  // Deep warm rounded sub-bass
  triggerSubBass(freq, time, duration, velocity = 0.22) {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const subFilter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(220, time);

    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(velocity, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(velocity * 0.65, time + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);

    osc.connect(subFilter);
    subFilter.connect(gain);
    gain.connect(this.dryBus);

    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  // Warm punchy downtempo kick
  triggerKick(time, velocity = 0.36) {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.095);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(velocity, time + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.34);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.dryBus);

    osc.start(time);
    osc.stop(time + 0.36);
  }

  // Warm brushed snare + wood rimshot click
  triggerSnareRim(time, velocity = 0.14, isGhost = false) {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;

    const scale = isGhost ? 0.38 : 1.0;

    // Brushed noise layer
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isGhost ? 1450 : 1900, time);
    bp.Q.setValueAtTime(1.1, time);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0005, time);
    nGain.gain.linearRampToValueAtTime(velocity * scale, time + 0.006);
    nGain.gain.exponentialRampToValueAtTime(0.0004, time + (isGhost ? 0.09 : 0.16));

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.dryBus);

    noise.start(time, Math.random() * 0.5, 0.2);

    // Warm rimshot wood transient on main backbeats
    if (!isGhost) {
      const rim = this.ctx.createOscillator();
      const rimGain = this.ctx.createGain();
      rim.type = 'triangle';
      rim.frequency.setValueAtTime(360, time);
      rim.frequency.exponentialRampToValueAtTime(175, time + 0.032);

      rimGain.gain.setValueAtTime(velocity * 0.55, time);
      rimGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.045);

      rim.connect(rimGain);
      rimGain.connect(this.dryBus);

      rim.start(time);
      rim.stop(time + 0.055);
    }
  }

  // Soft swinging hi-hat / shaker
  triggerHat(time, velocity = 0.045, isOpen = false) {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(isOpen ? 5600 : 6800, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(10500, time);

    const gain = this.ctx.createGain();
    const len = isOpen ? 0.19 : 0.055;
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(velocity, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0003, time + len);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.dryBus);

    src.start(time, Math.random() * 0.8, len + 0.02);
  }

  // Organic chill melody pluck with echo tail
  triggerPluck(freq, time, velocity = 0.055) {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 4, time);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, time);
    lp.frequency.exponentialRampToValueAtTime(900, time + 0.9);

    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(velocity, time + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0003, time + 1.05);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.dryBus);
    if (this.delaySend) gain.connect(this.delaySend);

    osc.start(time);
    osc.stop(time + 1.1);
  }

  scheduleStep(stepIndex, stepTime) {
    const bar = Math.floor(stepIndex / 16) % CHORDS.length;
    const step = stepIndex % 16;
    const chord = CHORDS[bar];

    // Apply natural Lo-Fi swing on odd 16th subdivisions + slight human timing variance
    const swing = step % 2 === 1 ? SWING_OFFSET : 0;
    const humanJitter = (Math.random() - 0.5) * 0.005;
    const t = Math.max(this.ctx.currentTime + 0.01, stepTime + swing + humanJitter);

    // 1. Chord voicings: main rolled chord on beat 1 (step 0) + syncopated warm Rhodes comping
    if (step === 0) {
      chord.notes.forEach((nFreq, idx) => {
        const strumDelay = idx * 0.022;
        this.triggerRhodesNote(nFreq, t + strumDelay, STEP_SECONDS * 9.5, 0.088, idx === chord.notes.length - 1);
      });
    } else if (step === 10 || (bar % 2 === 1 && step === 6)) {
      // Gentle syncopated Rhodes push for groove (never repetitive static chord)
      const pick = chord.notes.slice(1, 4);
      pick.forEach((nFreq, idx) => {
        this.triggerRhodesNote(nFreq, t + idx * 0.016, STEP_SECONDS * 4.5, 0.048, false);
      });
    }

    // 2. Sub bass pocket (step 0 root, step 7 anticipation pickup on alternating bars, step 10/14 turnaround)
    if (step === 0) {
      this.triggerSubBass(chord.root, t, STEP_SECONDS * 6.8, 0.24);
    } else if (step === 7 && bar % 2 === 0) {
      this.triggerSubBass(chord.bass5, t, STEP_SECONDS * 2.6, 0.14);
    } else if (step === 10) {
      this.triggerSubBass(chord.root, t, STEP_SECONDS * 4.5, 0.2);
    } else if (step === 14 && (bar === 3 || bar === 7)) {
      this.triggerSubBass(chord.bass5, t, STEP_SECONDS * 1.8, 0.16);
    }

    // 3. Lo-Fi Beat Pocket (~76 BPM groove with ghost notes & bar fills)
    if (step === 0 || step === 10 || (bar % 2 === 1 && step === 7) || (bar === 7 && step === 14)) {
      const kickVel = step === 0 ? 0.36 : step === 10 ? 0.31 : 0.21;
      this.triggerKick(t, kickVel);
    }

    if (step === 4 || step === 12) {
      this.triggerSnareRim(t, 0.145, false);
    } else if (step === 15 && bar % 2 === 1) {
      this.triggerSnareRim(t, 0.11, true); // soft ghost brush leading into next bar
    } else if (step === 9 && this.phaseMode === 'phase-2') {
      this.triggerSnareRim(t, 0.09, true);
    }

    // Swung shakers / hats (every 2 steps with accents + occasional 16th flutter + open hat on step 14)
    if (step % 2 === 0) {
      const isDownbeat = step % 4 === 0;
      const isOpen = bar % 2 === 1 && step === 14;
      const vel = isOpen ? 0.052 : isDownbeat ? 0.046 : 0.028;
      this.triggerHat(t, vel, isOpen);
    } else if ((step === 11 && bar % 2 === 0) || (step === 13 && this.phaseMode !== 'phase-1')) {
      this.triggerHat(t, 0.022, false);
    }

    // 4. Organic Chill Melody Plucks (sparse, melodic contour, breathes cleanly)
    const melodySteps = bar % 2 === 0 ? [2, 6, 12] : [3, 8, 14];
    if (melodySteps.includes(step) && Math.random() < (this.phaseMode === 'phase-2' ? 0.72 : 0.58)) {
      const pool = PHASE_MELODIES[this.phaseMode] || PHASE_MELODIES['phase-1'];
      // Step-wise tendency toward nearby notes so melody sings smoothly rather than random jumps
      const candidates = pool.filter((f) => Math.abs(f - this.lastPluckFreq) < 320);
      const chosen =
        candidates.length > 0
          ? candidates[Math.floor(Math.random() * candidates.length)]
          : pool[Math.floor(Math.random() * pool.length)];
      this.lastPluckFreq = chosen;
      this.triggerPluck(chosen, t, 0.048 + Math.random() * 0.02);
    }
  }

  runScheduler() {
    if (!this.isPlaying || !this.ctx) return;
    const lookahead = 0.12;
    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += STEP_SECONDS;
      this.currentStep = (this.currentStep + 1) % (CHORDS.length * 16);
    }
  }

  play() {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.isPlaying) return true;
    this.isPlaying = true;

    try {
      this.initContext();
      if (!this.ctx) return true;

      this.setupAudioGraph();
      this.nextStepTime = this.ctx.currentTime + 0.05;
      this.currentStep = 0;

      // Kick off immediate first measure + 25ms precision lookahead scheduler
      this.runScheduler();
      this.schedulerId = setInterval(() => this.runScheduler(), 25);
      return true;
    } catch {
      return true;
    }
  }

  stop() {
    if (!this.isPlaying) return false;
    this.isPlaying = false;

    if (this.schedulerId) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    try {
      if (this.masterGain && this.ctx) {
        const t = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(t);
        this.masterGain.gain.setValueAtTime(Math.max(0.0005, this.masterGain.gain.value), t);
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      }

      const oldCrackle = this.crackleSource;
      const nodesToDisconnect = [
        this.masterGain,
        this.dryBus,
        this.tapeFilter,
        this.compressor,
        this.delaySend,
        this.crackleGain,
        ...this.delayNodes,
      ];
      this.masterGain = null;
      this.dryBus = null;
      this.tapeFilter = null;
      this.compressor = null;
      this.delaySend = null;
      this.delayNodes = [];
      this.crackleSource = null;
      this.crackleGain = null;

      this.stopTimer = setTimeout(() => {
        if (oldCrackle) {
          try {
            oldCrackle.stop();
            oldCrackle.disconnect();
          } catch {}
        }
        nodesToDisconnect.forEach((node) => {
          if (!node) return;
          try {
            node.disconnect();
          } catch {}
        });
      }, 420);
      return false;
    } catch {
      return false;
    }
  }

  toggle() {
    if (this.isPlaying) {
      return this.stop();
    }
    return this.play();
  }

  /**
   * Điều biến sắc thái âm nhạc mượt mà theo từng Phase triển lãm
   * @param {'phase-1' | 'phase-2' | 'phase-3' | string} phaseId
   */
  setPhaseMode(phaseId) {
    if (phaseId === 'phase-2' || phaseId === 'slide-05' || phaseId === 'slide-06' || phaseId === 'slide-07') {
      this.phaseMode = 'phase-2';
    } else if (phaseId === 'phase-3' || phaseId === 'slide-08' || phaseId === 'slide-09') {
      this.phaseMode = 'phase-3';
    } else {
      this.phaseMode = 'phase-1';
    }

    if (!this.isPlaying || !this.ctx || !this.tapeFilter) return;
    try {
      this.tapeFilter.frequency.setTargetAtTime(this.getTargetCutoff(), this.ctx.currentTime, 0.8);
    } catch {}
  }

  /**
   * Phát tiếng ngân chuông pha lê (crystal chime) hài hòa với hợp âm khi tương tác trạm
   */
  playChime(noteFreq = 587.33) {
    if (!this.isPlaying) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overGain = this.ctx.createGain();

      osc.type = 'sine';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq, t);
      overtone.frequency.setValueAtTime(noteFreq * 2, t);

      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);

      overGain.gain.setValueAtTime(0.012, t);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);

      if (this.dryBus) {
        gain.connect(this.dryBus);
        if (this.delaySend) gain.connect(this.delaySend);
      } else {
        gain.connect(this.ctx.destination);
      }

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 1.2);
      overtone.stop(t + 0.55);
    } catch {}
  }
}

export const ambientPlayer = new AmbientSoundscape();
