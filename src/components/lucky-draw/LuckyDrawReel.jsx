import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { tedxLuckyDrawAudio } from './luckyDrawAudio';
import { renderTedxSafe } from '../../utils/formatTedx';

const WHEEL_FACE_H = 96;
const WHEEL_RADIUS = Math.round((WHEEL_FACE_H / 2) / Math.tan(Math.PI / 10));
const WHEEL_VIEWPORT_H = 212;
const WHEEL_PERSPECTIVE = 760;
const WHEEL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ALL_PLACE_LABELS = [
  'TRĂM NGHÌN',
  'CHỤC NGHÌN',
  'HÀNG NGHÌN',
  'HÀNG TRĂM',
  'HÀNG CHỤC',
  'HÀNG ĐƠN VỊ',
];

function getStopOrder(numCols, seed) {
  const arr = Array.from({ length: numCols }, (_, i) => i);
  for (let i = numCols - 1; i > 0; i--) {
    const j = Math.floor(seededHash01(seed + i * 97) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function playTone(freq, duration = 0.05, gainVal = 0.06, type = 'triangle') {
  tedxLuckyDrawAudio.playTone(freq, duration, gainVal, type);
}

function playCelebration() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    setTimeout(() => playTone(f, 0.28, 0.09, 'sine'), idx * 95);
  });
  try {
    confetti({
      particleCount: 95,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#E62B1E', '#F0DCC0', '#FACC15', '#FFFFFF'],
    });
  } catch {}
}

function easeOutQuint(t) {
  return 1 - Math.pow(1 - t, 5);
}

const STOP_PERMUTATIONS = [
  [0, 1, 2],
  [0, 2, 1],
  [2, 0, 1],
  [2, 1, 0],
  [1, 0, 2],
  [1, 2, 0],
];

function seededHash01(seed) {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function solvePhysicalWheelTrajectory(startDigit, targetDigit, durationMs, seed, minSpins) {
  const T = Math.max(1.5, durationMs / 1000);
  const dir = seededHash01(seed + 11) < 0.5 ? 1 : -1;
  const r1 = seededHash01(seed + 23);
  const r2 = seededHash01(seed + 41);
  const r3 = seededHash01(seed + 59);
  const r4 = seededHash01(seed + 73);
  const r5 = seededHash01(seed + 89);

  const brakeWindow = Math.min(T * 0.62, 2.35 + 0.65 * r1);
  const cruiseDuration = Math.max(0.4, T - brakeWindow);
  const cruiseSpeed = Math.max(minSpins / T, 10.5 + 3.5 * r4);

  const dt = 1 / 90;
  const raw = [0];
  let th = 0;
  let w = cruiseSpeed;
  let prevPeg = 0;

  const cruiseSteps = Math.max(1, Math.round(cruiseDuration / dt));
  for (let i = 0; i < cruiseSteps; i++) {
    const p = i / cruiseSteps;
    const rampIn = p < 0.12 ? 0.55 + 0.45 * smoothstep(p / 0.12) : 1.0;
    w = cruiseSpeed * rampIn * (1 - 0.14 * p);
    th += w * dt;
    raw.push(th);
    prevPeg = Math.floor(th + 0.5);
  }

  const viscous = 1.25 + 0.45 * r2;
  const coulomb = 1.4 + 0.8 * r1;
  const pegK = 3.2 + 4.2 * r3;
  const valleyDamping = 9.5 + 4.5 * r5;
  const maxBrakeSteps = Math.ceil((brakeWindow * 2.4) / dt);
  let restSteps = 0;

  for (let i = 0; i < maxBrakeSteps; i++) {
    const absW = Math.abs(w);
    const slowFactor = absW < 2.8 ? Math.pow(1 - absW / 2.8, 1.3) : 0;
    const pegTorque = -pegK * Math.sin(2 * Math.PI * th);
    const drag = -(viscous + valleyDamping * slowFactor) * w - coulomb * Math.tanh(w * 8);
    w += (pegTorque + drag) * dt;
    th += w * dt;
    raw.push(th);

    const peg = Math.floor(th + 0.5);
    if (peg !== prevPeg) {
      prevPeg = peg;
      w *= 0.992;
    }
    if (Math.abs(w) < 0.02 && Math.abs(th - Math.round(th)) < 0.006) {
      restSteps++;
      if (restSteps > 8) break;
    } else {
      restSteps = 0;
    }
  }

  const kNatural = Math.round(raw[raw.length - 1]);
  const natDigit = (((startDigit + dir * kNatural) % 10) + 10) % 10;
  const err = ((targetDigit - natDigit + 15) % 10) - 5;

  const n = raw.length;
  const samples = new Float32Array(n);
  const blendStart = Math.floor(n * 0.97);
  for (let i = 0; i < n; i++) {
    const p = i / Math.max(1, n - 1);
    let val = raw[i];
    if (i >= blendStart) {
      const f = (i - blendStart) / Math.max(1, n - 1 - blendStart);
      val = val * (1 - f) + kNatural * f;
    }
    const shift = err * smoothstep(p / 0.5);
    samples[i] = startDigit + shift + dir * val;
  }
  return samples;
}

export default function LuckyDrawReel({ state, soundOn = true }) {
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const rawTarget = String(state?.currentSpinTargetCode || state?.currentWinner?.code || '');
  const numCols = Math.max(
    3,
    Math.min(6, Number(state?.codeDigits) || rawTarget.length || 3)
  );
  const targetCode = rawTarget.padStart(numCols, '0').slice(-numCols);
  const targetDigits = Array.from({ length: numCols }, (_, i) => Number(targetCode[i]) || 0);
  const colLabels = ALL_PLACE_LABELS.slice(ALL_PLACE_LABELS.length - numCols);

  const [lockedCols, setLockedCols] = useState(() => Array(numCols).fill(true));
  const [revealedSpinId, setRevealedSpinId] = useState(null);

  const drumAreaRef = useRef(null);
  const [geom, setGeom] = useState({
    viewportH: WHEEL_VIEWPORT_H,
    faceH: WHEEL_FACE_H,
    radius: WHEEL_RADIUS,
    perspective: WHEEL_PERSPECTIVE,
    colW: 190,
    gap: 20,
    digitFontPx: 66,
    labelFontPx: 12,
  });
  const radiusRef = useRef(WHEEL_RADIUS);
  radiusRef.current = geom.radius;

  const drumRefs = useRef([]);
  const pointerLeftRefs = useRef([]);
  const pointerRightRefs = useRef([]);
  const animRef = useRef(null);
  const lastSpinStartRef = useRef(null);
  const localSpinOriginRef = useRef(0);
  const effectiveDurationRef = useRef(6000);
  const startDigitsRef = useRef(Array(numCols).fill(0));
  const reelPosRef = useRef(Array(numCols).fill(0));
  const lastTickRef = useRef(Array(numCols).fill(0));
  const lockedSoundRef = useRef(Array(numCols).fill(false));

  // Dynamically size 3D drum geometry to match the real stage container from 390px mobile to 4K LED
  useEffect(() => {
    const el = drumAreaRef.current;
    if (!el) return undefined;

    let rafId = null;
    const measure = () => {
      rafId = null;
      const rect = el.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      let h = Math.floor(rect.height);
      if (
        typeof window !== 'undefined' &&
        h < 220 &&
        window.innerWidth >= 1024 &&
        window.innerHeight >= 600
      ) {
        h = Math.floor(window.innerHeight * 0.56);
      }
      h = Math.max(150, h);
      const gap = Math.max(6, Math.min(36, Math.round(w * (numCols >= 6 ? 0.012 : numCols === 5 ? 0.016 : 0.024))));
      const labelReserve = Math.max(20, Math.min(34, Math.round(h * 0.08)));
      const maxColW = Math.floor((w - gap * (numCols - 1) - 8) / numCols);
      const maxVpHByH = Math.floor((h - labelReserve) * 0.90);
      const maxVpHByW = Math.floor(maxColW * (numCols >= 5 ? 1.55 : 1.38));
      const viewportH = Math.max(116, Math.min(maxVpHByH, maxVpHByW, 480));
      const faceH = Math.max(50, Math.round(viewportH * 0.455));
      const radius = Math.round((faceH / 2) / Math.tan(Math.PI / 10));
      const perspective = Math.round(viewportH * 3.6);
      const colW = Math.max(46, Math.min(maxColW, Math.round(viewportH * (numCols >= 5 ? 0.78 : 0.90))));
      const digitFontPx = Math.max(28, Math.round(Math.min(faceH * 0.74, colW * 0.62)));
      const labelFontPx = Math.max(9, Math.min(16, Math.round(colW * 0.075)));

      radiusRef.current = radius;
      setGeom((prev) =>
        Math.abs(prev.viewportH - viewportH) < 2 &&
        Math.abs(prev.colW - colW) < 2 &&
        Math.abs(prev.gap - gap) < 2
          ? prev
          : { viewportH, faceH, radius, perspective, colW, gap, digitFontPx, labelFontPx }
      );
      // Immediately keep idle drum transforms aligned to the new radius
      for (let c = 0; c < numCols; c++) {
        const dEl = drumRefs.current[c];
        if (dEl) {
          dEl.style.transform = `translateZ(-${radius}px) rotateX(${(reelPosRef.current[c] || 0) * 36}deg)`;
        }
      }
    };

    const schedule = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(measure);
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(schedule);
      ro.observe(el);
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        ro.disconnect();
      };
    }
    window.addEventListener('resize', schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedule);
    };
  }, [numCols]);

  useEffect(() => {
    if (!state) return;
    const spinStartedAt = state.spinStartedAt;
    const configuredMs = Math.max(5, Math.min(30, state.spinDurationSeconds || 6)) * 1000;

    if (state.isSpinning && spinStartedAt) {
      if (lastSpinStartRef.current !== spinStartedAt || startDigitsRef.current.length !== numCols) {
        lastSpinStartRef.current = spinStartedAt;
        startDigitsRef.current = Array.from({ length: numCols }, (_, c) =>
          Math.floor((((reelPosRef.current[c] || 0) % 10) + 10) % 10)
        );
        localSpinOriginRef.current = performance.now();
        // Sync landing wall-clock with server clock so Stage & Admin finish in lockstep and never get cut off early
        const serverNow = Number(state.serverTime) || Date.now();
        const serverEndsAt = Number(state.spinEndsAt) || 0;
        const syncedRem =
          serverEndsAt > 0
            ? Math.max(1500, Math.min(configuredMs, serverEndsAt - serverNow))
            : configuredMs;
        effectiveDurationRef.current = syncedRem;
        setLockedCols(Array(numCols).fill(false));
        lockedSoundRef.current = Array(numCols).fill(false);
      }

      const totalMs = effectiveDurationRef.current || configuredMs;

      const perm = getStopOrder(numCols, spinStartedAt);
      const lockGapMs = Math.min(1600, Math.round((totalMs * 0.34) / Math.max(1, numCols - 1)));
      const colDurations = Array(numCols).fill(totalMs);
      const colSpins = Array(numCols).fill(40);
      perm.forEach((colIdx, orderIdx) => {
        const isLast = orderIdx === numCols - 1;
        const jitter = isLast ? 0 : (((spinStartedAt >> (3 + orderIdx * 2)) % 9) - 4) * 45;
        const rawDur = isLast ? totalMs : totalMs - lockGapMs * (numCols - 1 - orderIdx) + jitter;
        const durMs = Math.max(2000, Math.min(totalMs, rawDur));
        colDurations[colIdx] = durMs;
        const baseMin = 35 + orderIdx * 12;
        colSpins[colIdx] = Math.max(baseMin, Math.round(((durMs / 1000) * 12) / 10) * 10);
      });

      const colTrajectories = Array.from({ length: numCols }, (_, c) =>
        solvePhysicalWheelTrajectory(
          startDigitsRef.current[c] || 0,
          targetDigits[c] || 0,
          colDurations[c],
          (spinStartedAt * 31 + c * 7919) | 0,
          Math.max(20, Math.floor(colSpins[c] * 0.7))
        )
      );

      const applyDrumTransforms = (positions, velocities, locked) => {
        const curRadius = radiusRef.current || WHEEL_RADIUS;
        for (let c = 0; c < numCols; c++) {
          const el = drumRefs.current[c];
          if (el) {
            el.style.transform = `translateZ(-${curRadius}px) rotateX(${positions[c] * 36}deg)`;
          }
          const pl = pointerLeftRefs.current[c];
          const pr = pointerRightRefs.current[c];
          if (pl || pr) {
            let deg = 0;
            if (!locked[c]) {
              const frac = positions[c] - Math.floor(positions[c]);
              const distToPeg = Math.abs(frac - 0.5);
              if (distToPeg < 0.24) {
                const bend = (1 - distToPeg / 0.24) * 22;
                deg = (velocities[c] >= 0 ? -1 : 1) * bend;
              }
            }
            if (pl) pl.style.transform = `translateY(-50%) rotate(${deg.toFixed(1)}deg)`;
            if (pr) pr.style.transform = `translateY(-50%) rotate(${(-deg).toFixed(1)}deg)`;
          }
        }
      };

      const prevLockedRef = Array(numCols).fill(false);
      lastTickRef.current = Array.from({ length: numCols }, (_, c) =>
        Math.floor((startDigitsRef.current[c] || 0) + 0.5)
      );

      const step = () => {
        const elapsed = Math.max(0, performance.now() - localSpinOriginRef.current);
        const nextPos = Array(numCols).fill(0);
        const nextVel = Array(numCols).fill(0);
        let lockedChanged = false;

        for (let c = 0; c < numCols; c++) {
          const p = Math.min(1, elapsed / colDurations[c]);
          const traj = colTrajectories[c];
          const maxIdx = traj.length - 1;
          const exactIdx = p * maxIdx;
          const idx0 = Math.min(maxIdx, Math.floor(exactIdx));
          const idx1 = Math.min(maxIdx, idx0 + 1);
          const frac = exactIdx - idx0;
          const pos = traj[idx0] + (traj[idx1] - traj[idx0]) * frac;
          const vel = (traj[idx1] - traj[idx0]) * 90;
          nextPos[c] = pos;
          nextVel[c] = vel;

          const pegIdx = Math.floor(pos + 0.5);
          if (soundOnRef.current && pegIdx !== lastTickRef.current[c] && p < 1) {
            lastTickRef.current[c] = pegIdx;
            const speedNorm = Math.min(1, Math.abs(vel) / 14);
            // Lighter tick density on 5–6 drums so WebAudio never saturates CPU
            const shouldTick =
              numCols >= 5
                ? p > 0.65 || Math.abs(pegIdx) % 3 === 0
                : p > 0.52 || Math.abs(pegIdx) % 2 === 0;
            if (shouldTick) {
              playTone(
                235 + (c % 4) * 75 + speedNorm * 155,
                0.025 + (1 - speedNorm) * 0.02,
                0.028 + (1 - speedNorm * 0.4) * 0.024,
                'triangle'
              );
            }
          }

          if (p >= 1) {
            nextPos[c] = traj[maxIdx];
            nextVel[c] = 0;
            if (!prevLockedRef[c]) {
              prevLockedRef[c] = true;
              lockedChanged = true;
            }
            if (!lockedSoundRef.current[c]) {
              lockedSoundRef.current[c] = true;
              if (soundOnRef.current) playTone(520 + c * 90, 0.14, 0.085, 'sine');
            }
          }
        }

        reelPosRef.current = nextPos;
        applyDrumTransforms(nextPos, nextVel, prevLockedRef);
        if (lockedChanged) {
          setLockedCols([...prevLockedRef]);
        }

        if (elapsed < totalMs) {
          animRef.current = requestAnimationFrame(step);
        } else {
          setLockedCols(Array(numCols).fill(true));
          setRevealedSpinId(spinStartedAt);
          if (soundOnRef.current) {
            playCelebration();
            tedxLuckyDrawAudio.playCelebration(true);
          }
        }
      };

      if (animRef.current) cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(step);
      return () => {
        if (animRef.current) cancelAnimationFrame(animRef.current);
      };
    }

    const landed = [...targetDigits];
    reelPosRef.current = landed;
    const curRadius = radiusRef.current || WHEEL_RADIUS;
    for (let c = 0; c < numCols; c++) {
      const el = drumRefs.current[c];
      if (el) {
        el.style.transform = `translateZ(-${curRadius}px) rotateX(${landed[c] * 36}deg)`;
      }
    }
    setLockedCols(Array(numCols).fill(true));
    setRevealedSpinId(
      state.currentWinner || state.lastTestSpinResult ? (state.spinStartedAt ?? -1) : null
    );
  }, [state?.isSpinning, state?.spinStartedAt, state?.spinDurationSeconds, targetCode, numCols]);

  const winner = state?.isTestSpin ? null : state?.currentWinner;
  const testResult = state?.isTestSpin ? state?.lastTestSpinResult : null;
  const revealed = Boolean(
    winner &&
      (state?.isSpinning
        ? Boolean(state.spinStartedAt && revealedSpinId === state.spinStartedAt)
        : !state?.spinStartedAt || revealedSpinId === state.spinStartedAt || revealedSpinId === -1)
  );
  const revealedTest = Boolean(
    testResult &&
      (state?.isSpinning
        ? Boolean(state.spinStartedAt && revealedSpinId === state.spinStartedAt)
        : !state?.spinStartedAt || revealedSpinId === state.spinStartedAt || revealedSpinId === -1)
  );

  return (
    <div className="w-full h-full flex-1 min-h-0 flex flex-col items-center justify-between gap-[clamp(8px,1.5vh,22px)]">
      {/* 3D Price-Is-Right Style Big Wheel Drums — Fluidly Scaled to Match Exact Stage Window (vMix 103+ safe) */}
      <div
        ref={drumAreaRef}
        className="w-full h-[clamp(180px,42vh,420px)] lg:h-auto lg:flex-1 min-h-[160px] flex items-center justify-center overflow-hidden"
      >
        <div
          className="flex items-center justify-center"
          style={{ gap: `${geom.gap}px` }}
        >
          {Array.from({ length: numCols }, (_, colIdx) => {
            const isLocked = lockedCols[colIdx] !== false;
            const isWinFace = isLocked && revealed;
            return (
              <div
                key={colIdx}
                className="flex flex-col items-center gap-[clamp(4px,0.8vh,10px)] shrink-0"
                style={{ width: `${geom.colW}px` }}
              >
                <span
                  className="font-bold tracking-[0.15em] text-[#F0DCC0]/75 uppercase text-center truncate w-full leading-none"
                  style={{ fontSize: `${geom.labelFontPx}px` }}
                >
                  {colLabels[colIdx]}
                </span>
                <div
                  className={`relative w-full rounded-2xl overflow-hidden border-2 transition-colors duration-300 bg-[#07070c] ${
                    isWinFace
                      ? 'border-[#E62B1E] shadow-[0_0_34px_rgba(230,43,30,0.55)]'
                      : isLocked && state?.isSpinning
                      ? 'border-[#F0DCC0] shadow-[0_0_22px_rgba(240,220,192,0.38)]'
                      : 'border-white/20'
                  }`}
                  style={{
                    height: `${geom.viewportH}px`,
                    perspective: `${geom.perspective}px`,
                  }}
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-[#F0DCC0]/30 via-white/10 to-transparent z-20" />
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-2 bg-gradient-to-l from-[#F0DCC0]/30 via-white/10 to-transparent z-20" />

                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/95 via-black/55 to-transparent z-20"
                    style={{ height: `${Math.round(geom.viewportH * 0.26)}px` }}
                  />
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/55 to-transparent z-20"
                    style={{ height: `${Math.round(geom.viewportH * 0.26)}px` }}
                  />

                  <div
                    className={`pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 rounded-lg border z-20 transition-colors duration-300 ${
                      isWinFace
                        ? 'border-[#E62B1E]/85 bg-[#E62B1E]/5'
                        : 'border-[#F0DCC0]/30 bg-white/[0.02]'
                    }`}
                    style={{ height: `${geom.faceH + 4}px` }}
                  />
                  <div
                    ref={(el) => {
                      pointerLeftRefs.current[colIdx] = el;
                    }}
                    className="pointer-events-none absolute left-0.5 top-1/2 z-30 text-[#E62B1E] leading-none drop-shadow origin-left will-change-transform"
                    style={{
                      fontSize: `${Math.max(10, Math.round(geom.faceH * 0.16))}px`,
                      transform: 'translateY(-50%) rotate(0deg)',
                    }}
                  >
                    ▶
                  </div>
                  <div
                    ref={(el) => {
                      pointerRightRefs.current[colIdx] = el;
                    }}
                    className="pointer-events-none absolute right-0.5 top-1/2 z-30 text-[#E62B1E] leading-none drop-shadow origin-right will-change-transform"
                    style={{
                      fontSize: `${Math.max(10, Math.round(geom.faceH * 0.16))}px`,
                      transform: 'translateY(-50%) rotate(0deg)',
                    }}
                  >
                    ◀
                  </div>

                  <div
                    ref={(el) => {
                      drumRefs.current[colIdx] = el;
                    }}
                    className="absolute left-0 right-0 top-1/2 will-change-transform"
                    style={{
                      height: `${geom.faceH}px`,
                      marginTop: `${-geom.faceH / 2}px`,
                      transformStyle: 'preserve-3d',
                      transform: `translateZ(-${geom.radius}px) rotateX(${(reelPosRef.current[colIdx] || 0) * 36}deg)`,
                    }}
                  >
                    {WHEEL_DIGITS.map((d) => {
                      const isTargetHighlight = isWinFace && d === targetDigits[colIdx];
                      return (
                        <div
                          key={d}
                          className={`absolute inset-0 flex items-center justify-center font-mono font-black select-none border-y ${
                            d % 2 === 0
                              ? 'bg-gradient-to-b from-[#23141c] via-[#150d13] to-[#0e090d] border-[#E62B1E]/35'
                              : 'bg-gradient-to-b from-[#291b1f] via-[#1a1116] to-[#110b0e] border-[#F0DCC0]/20'
                          }`}
                          style={{
                            height: `${geom.faceH}px`,
                            transform: `rotateX(${-d * 36}deg) translateZ(${geom.radius}px)`,
                            backfaceVisibility: 'hidden',
                            fontSize: `${geom.digitFontPx}px`,
                            lineHeight: 1,
                            color: isTargetHighlight ? '#F0DCC0' : '#FFFFFF',
                            textShadow: isTargetHighlight
                              ? '0 0 26px rgba(230,43,30,0.9)'
                              : '0 3px 10px rgba(0,0,0,0.75)',
                          }}
                        >
                          <span className="pointer-events-none absolute left-2.5 top-1.5 w-1.5 h-1.5 rounded-full bg-[#F0DCC0]/60" />
                          <span className="pointer-events-none absolute right-2.5 top-1.5 w-1.5 h-1.5 rounded-full bg-[#F0DCC0]/60" />
                          {d}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fluid Winner Banner with Dark Frosted Backdrop & MSV Pill (matches Dạng 2 identically) */}
      <div className="shrink-0 w-full max-w-[min(100%,56rem)] min-h-[clamp(62px,10vh,118px)] flex items-center justify-center">
        {revealedTest && testResult ? (
          <div className="relative overflow-hidden w-full rounded-2xl bg-[#070b14]/85 backdrop-blur-[6px] border-2 border-cyan-400/75 px-[clamp(14px,2vw,32px)] py-[clamp(8px,1.3vh,18px)] text-center shadow-[0_14px_40px_rgba(0,0,0,0.72)]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-cyan-500/18 via-cyan-500/5 to-cyan-500/18" />
            <div className="relative z-10">
              <div className="text-[clamp(0.68rem,1.2vmin,0.95rem)] font-black uppercase tracking-[0.2em] text-cyan-300">
                Quay thử — Mã {testResult.code}
              </div>
              {testResult.studentId ? (
                <div className="mt-1 space-y-1">
                  {testResult.fullName && (
                    <div className="text-[clamp(1.2rem,min(3vw,4.2vh),2.75rem)] font-black text-white leading-snug break-words">
                      {testResult.fullName}
                    </div>
                  )}
                  <div className="inline-flex items-center justify-center px-[clamp(12px,1.4vw,20px)] py-[clamp(2px,0.4vh,6px)] rounded-full bg-black/65 border border-cyan-300/35 text-[clamp(0.8rem,1.5vmin,1.25rem)] font-bold text-cyan-100 font-mono shadow-inner">
                    MSV:{' '}
                    {state?.maskStudentIdOnStage !== false
                      ? testResult.maskedStudentId || testResult.studentId
                      : testResult.studentId}{' '}
                    <span className="font-sans font-semibold text-zinc-300 ml-1.5">(không tính giải)</span>
                  </div>
                </div>
              ) : (
                <div className="text-[clamp(0.8rem,1.4vmin,1.1rem)] font-bold text-zinc-200 mt-1">
                  Sẵn sàng bắt đầu
                </div>
              )}
            </div>
          </div>
        ) : revealed && winner ? (
          <div className="relative overflow-hidden w-full rounded-2xl bg-[#070810]/82 backdrop-blur-[6px] border-2 border-[#E62B1E]/90 px-[clamp(14px,2.2vw,36px)] py-[clamp(8px,1.5vh,22px)] text-center shadow-[0_14px_44px_rgba(0,0,0,0.75),0_0_28px_rgba(230,43,30,0.36)]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#E62B1E]/22 via-[#E62B1E]/8 to-[#E62B1E]/22" />
            <div className="relative z-10">
              <div className="text-[clamp(0.68rem,1.25vmin,1.05rem)] font-bold uppercase tracking-[0.2em] text-[#F0DCC0]">
                Chúc mừng trúng {renderTedxSafe(winner.prizeName || `Giải #${winner.order}`)} · Mã {winner.code}
              </div>
              {winner.fullName ? (
                <div className="mt-[clamp(4px,0.7vh,10px)] space-y-[clamp(4px,0.7vh,8px)]">
                  <div className="text-[clamp(1.4rem,min(3.5vw,5.2vh),3.75rem)] font-black text-white leading-tight break-words">
                    {winner.fullName}
                  </div>
                  <div className="inline-flex items-center justify-center px-[clamp(12px,1.5vw,22px)] py-[clamp(3px,0.45vh,7px)] rounded-full bg-black/65 border border-[#F0DCC0]/35 text-[clamp(0.85rem,1.8vmin,1.55rem)] font-bold text-[#F0DCC0] font-mono shadow-inner">
                    MSV:{' '}
                    {state?.maskStudentIdOnStage !== false
                      ? winner.maskedStudentId || winner.studentId
                      : winner.studentId}
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <div className="inline-flex items-center justify-center px-[clamp(14px,1.8vw,26px)] py-[clamp(4px,0.6vh,10px)] rounded-full bg-black/65 border border-[#F0DCC0]/35 text-[clamp(1.35rem,min(3.2vw,4.8vh),3.25rem)] font-black text-white shadow-inner">
                    MSV:{' '}
                    <span className="text-[#F0DCC0] font-mono ml-2">
                      {state?.maskStudentIdOnStage !== false
                        ? winner.maskedStudentId || winner.studentId
                        : winner.studentId}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[clamp(0.8rem,1.35vmin,1.1rem)] text-zinc-300 text-center">
            {state?.isSpinning
              ? `Đang quay ${state?.currentWinner?.prizeName || state?.activePrize?.name || 'số'}...`
              : 'Sẵn sàng quay số.'}
          </p>
        )}
      </div>
    </div>
  );
}
