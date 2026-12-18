import React, { useEffect, useMemo, useRef, useState } from 'react';
import { tedxLuckyDrawAudio } from './luckyDrawAudio';
import { renderTedxSafe } from '../../utils/formatTedx';

const PLACE_LABELS_BY_DIGITS = {
  3: ['HÀNG TRĂM', 'HÀNG CHỤC', 'HÀNG ĐƠN VỊ'],
  4: ['HÀNG NGHÌN', 'HÀNG TRĂM', 'HÀNG CHỤC', 'HÀNG ĐƠN VỊ'],
  5: ['CHỤC NGHÌN', 'HÀNG NGHÌN', 'HÀNG TRĂM', 'HÀNG CHỤC', 'HÀNG ĐƠN VỊ'],
  6: ['TRĂM NGHÌN', 'CHỤC NGHÌN', 'HÀNG NGHÌN', 'HÀNG TRĂM', 'HÀNG CHỤC', 'HÀNG ĐƠN VỊ'],
};

// High-contrast Vietlott / TEDx broadcast ball colors for digits 0–9
const BALL_PALETTE = [
  { main: '#E62B1E', dark: '#7A0E07', light: '#FF8A80' }, // 0 - TEDx Crimson
  { main: '#F59E0B', dark: '#92400E', light: '#FDE68A' }, // 1 - Royal Gold
  { main: '#2563EB', dark: '#172E78', light: '#93C5FD' }, // 2 - Electric Blue
  { main: '#10B981', dark: '#065F46', light: '#6EE7B7' }, // 3 - Emerald
  { main: '#8B5CF6', dark: '#4C1D95', light: '#C4B5FD' }, // 4 - Violet
  { main: '#F97316', dark: '#9A3412', light: '#FDBA74' }, // 5 - Vivid Orange
  { main: '#06B6D4', dark: '#155E75', light: '#67E8F9' }, // 6 - Cyan
  { main: '#EC4899', dark: '#831843', light: '#F9A8D4' }, // 7 - Rose Pink
  { main: '#EAB308', dark: '#713F12', light: '#FEF08A' }, // 8 - Warm Amber
  { main: '#14B8A6', dark: '#115E59', light: '#5EEAD4' }, // 9 - Teal
];

const BALL_FONT_FAMILY = '"Manrope", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const BALL_RADIUS_RATIO = 0.2; // Exact ball radius relative to sphere R (same inside & outside)
const APERTURE_HALF_ANGLE = 0.27; // Clean bottom aperture wider than a single ball

// Universal Canvas 2D rounded rectangle path (works on Chromium 50+ / vMix CEF without relying on ctx.roundRect)
function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function computeCageGeometry(w, h, cols) {
  const safeCols = Math.max(1, cols || 3);
  const gapRatio = safeCols >= 6 ? 0.014 : safeCols === 5 ? 0.018 : safeCols === 4 ? 0.024 : 0.032;
  const gap = Math.max(8, Math.min(54, Math.round(w * gapRatio)));
  const headerH = Math.max(18, Math.min(38, Math.round(h * 0.068)));
  const standH = Math.max(5, Math.min(10, Math.round(h * 0.016)));
  // Exact vertical footprint of sphere + collar + acrylic chute + U-cup + bottom glow = headerH + 1.38 * sphereD + standH + 10
  const maxSphereByW = (w - gap * (safeCols + 1)) / safeCols;
  const maxSphereByH = (h - headerH - standH - 18) / 1.38;
  const sphereD = Math.max(66, Math.min(maxSphereByW, maxSphereByH));
  const R = sphereD / 2;
  const ballR = Math.max(8, R * BALL_RADIUS_RATIO); // Identical size inside sphere & in catch cup!
  const innerR = Math.max(ballR, R - ballR - 4);
  const innerRatio = innerR / R;
  const totalRowW = safeCols * sphereD + (safeCols - 1) * gap;
  const startX = (w - totalRowW) / 2 + R;
  const apertureHalfW = Math.sin(APERTURE_HALF_ANGLE) * R;
  // Tube is visibly WIDER than the ball so the ball physically fits down the glass chute!
  const tubeHalfW = Math.max(apertureHalfW * 0.98, ballR * 1.24);
  const chuteDropLen = Math.max(14, ballR * 1.15);
  const cupRadius = tubeHalfW;
  const assemblyH =
    headerH +
    R +
    Math.cos(APERTURE_HALF_ANGLE) * R +
    chuteDropLen +
    ballR +
    cupRadius +
    standH +
    6;
  const topOffset = Math.max(2, Math.floor((h - assemblyH) / 2));
  const labelY = topOffset + headerH * 0.45;
  const sphereCenterY = topOffset + headerH + R;
  const collarY = sphereCenterY + Math.cos(APERTURE_HALF_ANGLE) * R;
  const cupCenterY = collarY + chuteDropLen + ballR;
  const labelFontPx = Math.max(9.5, Math.min(18, Math.round(sphereD * (safeCols >= 5 ? 0.068 : 0.056))));

  // Resolution-independent physics coordinates normalized to sphere radius R (origin at sphere center)
  const collarNorm = (collarY - sphereCenterY) / R;
  const cupNorm = (cupCenterY - sphereCenterY) / R;
  const maxTubeX = Math.max(0.015, (tubeHalfW - ballR - 1.5) / R);

  return {
    gap,
    headerH,
    standH,
    sphereD,
    R,
    ballR,
    innerR,
    innerRatio,
    startX,
    apertureHalfW,
    tubeHalfW,
    chuteDropLen,
    cupRadius,
    labelY,
    sphereCenterY,
    collarY,
    cupCenterY,
    labelFontPx,
    collarNorm,
    cupNorm,
    maxTubeX,
  };
}

function getCodeDigits(state) {
  const fromState = Number(state?.codeDigits);
  if (Number.isFinite(fromState) && fromState >= 3 && fromState <= 6) {
    return Math.round(fromState);
  }
  const sample = String(state?.currentSpinTargetCode || state?.currentWinner?.code || '');
  if (sample.length >= 3 && sample.length <= 6) return sample.length;
  return 3;
}

function parseDigits(code, numCols) {
  const raw = String(code ?? '').replace(/\D/g, '');
  const s = (raw ? raw.slice(-numCols) : '').padStart(numCols, '0');
  return Array.from({ length: numCols }, (_, i) => Number(s[i]) || 0);
}

/**
 * Pre-render 10 glossy Vietlott-style lottery ball sprites (0-9) onto offscreen canvases ONCE.
 * Uses Manrope ExtraBold (round slash-free 0 + crisp orientation bar under 6 & 9).
 */
function buildBallSprites(ballR, dpr, frosted = false) {
  const sprites = [];
  const size = Math.max(20, Math.ceil(ballR * 2.2 * dpr));
  const half = size / 2;
  const r = ballR * dpr;

  for (let d = 0; d <= 9; d++) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) {
      sprites.push(c);
      continue;
    }
    const pal = BALL_PALETTE[d % BALL_PALETTE.length];

    // Pre-bake subtle frosted-glass optical softening ONCE onto offscreen interior sprites (0ms per-frame cost!)
    if (frosted && typeof ctx.filter === 'string') {
      ctx.filter = `blur(${Math.max(0.55, r * 0.028).toFixed(2)}px) saturate(0.76)`;
    }

    // 1. Rich 3D glossy lottery sphere shading (center-balanced so rotating sprites keep realistic lighting)
    const grad = ctx.createRadialGradient(
      half,
      half,
      r * 0.14,
      half,
      half,
      r
    );
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.55, pal.main);
    grad.addColorStop(0.92, pal.dark);
    grad.addColorStop(1, '#12080a');

    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp rim highlight
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.strokeStyle = frosted ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.36)';
    ctx.stroke();

    // 2. Classic white center medallion (muted cool-tint inside frosted dome vs bright pure white for winning hero)
    const medR = r * 0.61;
    const medGrad = ctx.createRadialGradient(
      half - medR * 0.25,
      half - medR * 0.25,
      medR * 0.1,
      half,
      half,
      medR
    );
    if (frosted) {
      medGrad.addColorStop(0, '#D4DCEB');
      medGrad.addColorStop(0.84, '#B9C4D8');
      medGrad.addColorStop(1, '#98A4BC');
    } else {
      medGrad.addColorStop(0, '#FFFFFF');
      medGrad.addColorStop(0.84, '#F7F8FA');
      medGrad.addColorStop(1, '#DCE1EA');
    }

    ctx.beginPath();
    ctx.arc(half, half, medR, 0, Math.PI * 2);
    ctx.fillStyle = medGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, r * 0.032);
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.stroke();

    // 3. Bold round Manrope numeral (clean 0 without slash)
    const needsUnderline = d === 6 || d === 9;
    const fontPx = Math.round(r * (needsUnderline ? 0.88 : 0.96));
    ctx.fillStyle = frosted ? '#1E2536' : '#090A12';
    ctx.font = `800 ${fontPx}px ${BALL_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textY = half + (needsUnderline ? -r * 0.035 : r * 0.035);
    ctx.fillText(String(d), half, textY);

    // 4. Vietlott orientation bar under 6 & 9
    if (needsUnderline) {
      const barW = r * 0.35;
      const barY = half + r * 0.41;
      ctx.beginPath();
      ctx.moveTo(half - barW / 2, barY);
      ctx.lineTo(half + barW / 2, barY);
      ctx.lineWidth = Math.max(1.5, r * 0.085);
      ctx.lineCap = 'round';
      ctx.strokeStyle = frosted ? '#1E2536' : '#090A12';
      ctx.stroke();
    }

    // Note: Fixed stage-ceiling specular gloss is drawn unrotated over the hero ball in drawFrame
    // so overhead lighting stays physically anchored while the ball spins!
    if (frosted) {
      ctx.beginPath();
      ctx.arc(half, half, r * 0.9, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(0.8, r * 0.04);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.stroke();
    }

    sprites.push(c);
  }
  return sprites;
}

function createInitialCageBalls(numCols) {
  const cages = [];
  // Non-overlapping 3-4-3 natural gravity stack (all pairwise distances >= 0.525, all r <= 0.89)
  const restPositions = [
    [-0.53, 0.71], [0.0, 0.75], [0.53, 0.71],
    [-0.78, 0.24], [-0.26, 0.26], [0.26, 0.26], [0.78, 0.24],
    [-0.52, -0.22], [0.0, -0.24], [0.52, -0.22],
  ];
  for (let c = 0; c < numCols; c++) {
    const balls = [];
    for (let d = 0; d <= 9; d++) {
      const pos = restPositions[(d + c * 3) % 10];
      const naturalDeg = (d * 57 + c * 83 + 28) % 360;
      balls.push({
        digit: d,
        x: pos[0],
        y: pos[1],
        vx: 0,
        vy: 0,
        angle: (naturalDeg * Math.PI) / 180,
        va: 0,
      });
    }
    const tiltSign = c % 2 === 0 ? 1 : -1;
    cages.push({
      balls,
      locked: false,
      lockedDigit: 0,
      lockProgress: 0,
      dropPhase: 'idle', // 'idle' | 'dropping' | 'landed'
      dropElapsed: 0,
      dropX: 0,
      dropY: 0,
      dropVx: 0,
      dropVy: 0,
      dropAngle: 0,
      dropVa: 0,
      bounceCount: 0,
      landedPinged: false,
      gateOpen: 0,
      gateTarget: 0,
      dimAmount: 0, // 0 = lively tumbling through glass, 1 = frosted/dimmed after lock so winning ball pops
      flashAlpha: 0,
      landAngle: tiltSign * (0.048 + (c % 3) * 0.018), // subtle natural ±3°–5.5° tilt in catch cup
      swirlPhase: c * 1.1,
    });
  }
  return cages;
}

export default function LuckyDrawLotteryCage({ state, soundOn = true, isPreview = false }) {
  const numCols = getCodeDigits(state);
  const colLabels = PLACE_LABELS_BY_DIGITS[numCols] || PLACE_LABELS_BY_DIGITS[3];
  const targetCode =
    state?.currentSpinTargetCode ||
    state?.currentWinner?.code ||
    state?.lastTestSpinResult?.code ||
    '0'.repeat(numCols);
  const targetDigits = useMemo(() => parseDigits(targetCode, numCols), [targetCode, numCols]);

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const spritesRef = useRef({ ballR: 0, dpr: 1, fontRev: 0, balls: [], cageBalls: [] });
  const fontRevRef = useRef(0);
  const cagesRef = useRef(createInitialCageBalls(numCols));
  const layoutRef = useRef({ w: 780, h: 390, dpr: 1 });
  const rafRef = useRef(null);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const spinMetaRef = useRef({
    active: false,
    spinId: null,
    startedWallMs: 0,
    stopTimesMs: [],
    targetDigits: targetDigits,
    celebrated: false,
    settleFramesLeft: 0,
  });

  const [revealedSpinId, setRevealedSpinId] = useState(() =>
    state?.isSpinning ? null : state?.currentWinner || state?.lastTestSpinResult ? (state?.spinStartedAt ?? -1) : null
  );
  const [lockedDigitsUi, setLockedDigitsUi] = useState(() =>
    state?.isSpinning ? Array(numCols).fill(null) : targetDigits
  );

  // Rebuild offscreen ball sprites once Google Font Manrope finishes loading
  useEffect(() => {
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (cancelled) return;
        fontRevRef.current += 1;
        drawFrameRef.current?.();
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset cages cleanly when numCols changes (3..6 digits)
  useEffect(() => {
    cagesRef.current = createInitialCageBalls(numCols);
    if (!state?.isSpinning) {
      const hasResult = Boolean(state?.currentWinner || state?.lastTestSpinResult);
      cagesRef.current.forEach((cg, idx) => {
        cg.locked = hasResult;
        cg.lockedDigit = targetDigits[idx] ?? 0;
        cg.lockProgress = hasResult ? 1 : 0;
        cg.dropPhase = hasResult ? 'landed' : 'idle';
        cg.dropElapsed = 0;
        cg.dropX = 0;
        cg.dropVx = 0;
        cg.dropVy = 0;
        cg.dropVa = 0;
        cg.bounceCount = 0;
        cg.landedPinged = hasResult;
        cg.gateOpen = 0;
        cg.gateTarget = 0;
        cg.dimAmount = hasResult ? 1 : 0;
      });
      setLockedDigitsUi(hasResult ? targetDigits : Array(numCols).fill(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numCols]);

  // Draw one frame onto the unified 2D canvas
  const drawFrameRef = useRef(null);
  drawFrameRef.current = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h, dpr } = layoutRef.current;
    const cages = cagesRef.current;
    const cols = cages.length;
    if (cols === 0 || w <= 0 || h <= 0) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Fluid viewport-adaptive broadcast layout shared identically with physics tick()
    const geom = computeCageGeometry(w, h, cols);
    const {
      gap,
      standH,
      sphereD,
      R,
      ballR,
      innerR,
      startX,
      apertureHalfW,
      tubeHalfW,
      cupRadius,
      labelY,
      sphereCenterY,
      collarY,
      cupCenterY,
      labelFontPx,
      collarNorm,
    } = geom;

    // Rebuild cached offscreen ball sprites ONLY when radius, DPR, or font readiness changes
    if (
      Math.abs(spritesRef.current.ballR - ballR) > 0.6 ||
      spritesRef.current.dpr !== dpr ||
      spritesRef.current.fontRev !== fontRevRef.current ||
      spritesRef.current.balls.length !== 10 ||
      spritesRef.current.cageBalls.length !== 10
    ) {
      spritesRef.current = {
        ballR,
        dpr,
        fontRev: fontRevRef.current,
        balls: buildBallSprites(ballR, dpr, false),
        cageBalls: buildBallSprites(ballR, dpr, true),
      };
    }

    const isSpinningNow = spinMetaRef.current.active;

    for (let c = 0; c < cols; c++) {
      const cg = cages[c];
      const cx = startX + c * (sphereD + gap);
      const cy = sphereCenterY;
      const isWinnerLanded = cg.locked && (cg.landedPinged || cg.dropPhase === 'landed');

      // 1. Place label above each cage (fluidly scaled to sphere size)
      ctx.fillStyle = isWinnerLanded ? '#F0DCC0' : 'rgba(240, 220, 192, 0.78)';
      ctx.font = `800 ${labelFontPx}px ${BALL_FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(colLabels[c] || `#${c + 1}`, cx, labelY);

      // 2. Soft ambient aura behind sphere
      const outerGlow = ctx.createRadialGradient(cx, cy, R * 0.45, cx, cy, R * 1.14);
      if (isWinnerLanded) {
        outerGlow.addColorStop(0, 'rgba(230, 43, 30, 0.30)');
        outerGlow.addColorStop(1, 'rgba(230, 43, 30, 0)');
      } else if (cg.gateOpen > 0.08) {
        outerGlow.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
        outerGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      } else if (isSpinningNow && !cg.locked) {
        outerGlow.addColorStop(0, 'rgba(240, 220, 192, 0.22)');
        outerGlow.addColorStop(1, 'rgba(240, 220, 192, 0)');
      } else {
        outerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
        outerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.14, 0, Math.PI * 2);
      ctx.fillStyle = outerGlow;
      ctx.fill();

      // 3. Unified Glass Drop Tube + U-Shaped Glass Catch Cup (BACK layer, behind dropping ball)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - tubeHalfW, collarY + 2);
      ctx.lineTo(cx - tubeHalfW, cupCenterY);
      ctx.arc(cx, cupCenterY, cupRadius, Math.PI, 0, true);
      ctx.lineTo(cx + tubeHalfW, collarY + 2);
      ctx.closePath();

      const tubeBg = ctx.createLinearGradient(cx - tubeHalfW, 0, cx + tubeHalfW, 0);
      tubeBg.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
      tubeBg.addColorStop(0.22, 'rgba(12, 15, 28, 0.68)');
      tubeBg.addColorStop(0.78, 'rgba(12, 15, 28, 0.68)');
      tubeBg.addColorStop(1, 'rgba(255, 255, 255, 0.10)');
      ctx.fillStyle = tubeBg;
      ctx.fill();

      // Golden extraction light inside tube while bottom trapdoor is open
      if (cg.gateOpen > 0.05) {
        ctx.clip();
        const beamGrad = ctx.createLinearGradient(cx, collarY, cx, cupCenterY + cupRadius);
        beamGrad.addColorStop(0, `rgba(251, 191, 36, ${(0.55 * cg.gateOpen).toFixed(3)})`);
        beamGrad.addColorStop(1, 'rgba(230, 43, 30, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx - tubeHalfW, collarY, tubeHalfW * 2, cupCenterY + cupRadius - collarY);
      }
      ctx.restore();

      // 2-layer amber + warm-white spotlight behind catch cup once winning ball lands
      if (isWinnerLanded) {
        const cupOuterGlow = ctx.createRadialGradient(
          cx,
          cupCenterY,
          ballR * 0.35,
          cx,
          cupCenterY,
          cupRadius * 2.15
        );
        cupOuterGlow.addColorStop(0, 'rgba(255, 250, 228, 0.52)');
        cupOuterGlow.addColorStop(0.42, 'rgba(251, 191, 36, 0.38)');
        cupOuterGlow.addColorStop(0.75, 'rgba(230, 43, 30, 0.16)');
        cupOuterGlow.addColorStop(1, 'rgba(230, 43, 30, 0)');
        ctx.beginPath();
        ctx.arc(cx, cupCenterY, cupRadius * 2.15, 0, Math.PI * 2);
        ctx.fillStyle = cupOuterGlow;
        ctx.fill();
      }

      // Slim rounded dark-gold pedestal stand supporting the bottom of the U-cup
      const standY = cupCenterY + cupRadius + 1;
      const standW = cupRadius * 1.45;
      const standGrad = ctx.createLinearGradient(cx - standW, standY, cx + standW, standY);
      standGrad.addColorStop(0, 'rgba(30, 34, 50, 0.2)');
      standGrad.addColorStop(0.25, isWinnerLanded ? 'rgba(240, 220, 192, 0.72)' : 'rgba(148, 163, 184, 0.45)');
      standGrad.addColorStop(0.5, isWinnerLanded ? '#FACC15' : 'rgba(240, 220, 192, 0.55)');
      standGrad.addColorStop(0.75, isWinnerLanded ? 'rgba(240, 220, 192, 0.72)' : 'rgba(148, 163, 184, 0.45)');
      standGrad.addColorStop(1, 'rgba(30, 34, 50, 0.2)');
      ctx.beginPath();
      drawRoundedRectPath(ctx, cx - standW, standY, standW * 2, standH, 4);
      ctx.fillStyle = standGrad;
      ctx.fill();

      // 4. Dark Glass Sphere Interior
      const bgGrad = ctx.createRadialGradient(cx - R * 0.28, cy - R * 0.32, R * 0.08, cx, cy, R);
      bgGrad.addColorStop(0, 'rgba(46, 52, 78, 0.70)');
      bgGrad.addColorStop(0.68, 'rgba(12, 14, 26, 0.88)');
      bgGrad.addColorStop(1, 'rgba(6, 7, 14, 0.96)');
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Air-jet swirl arcs inside sphere while actively blowing
      if (isSpinningNow && !cg.locked) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(240, 220, 192, 0.16)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 2; k++) {
          const a = cg.swirlPhase + k * Math.PI;
          ctx.beginPath();
          ctx.arc(cx, cy, R * (0.56 + k * 0.2), a, a + 1.35);
          ctx.stroke();
        }
        const jetGrad = ctx.createRadialGradient(cx, collarY, 2, cx, cy + R * 0.55, R * 0.55);
        jetGrad.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
        jetGrad.addColorStop(1, 'rgba(230, 43, 30, 0)');
        ctx.fillStyle = jetGrad;
        ctx.fillRect(cx - R, cy, R * 2, R);
        ctx.restore();
      }

      // 5. Remaining balls inside the sphere (recessed behind 3D smoked glass dome)
      const dim = Math.max(0, Math.min(1, cg.dimAmount ?? (cg.locked ? 1 : 0)));
      const interiorBallAlpha = 0.80 - 0.36 * dim; // 80% while spinning -> 44% calm when locked

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R - 2.5, 0, Math.PI * 2);
      ctx.clip();

      ctx.globalAlpha = interiorBallAlpha;
      const drawSize = ballR * 2.2;
      const drawHalf = ballR * 1.1;
      for (const b of cg.balls) {
        if (cg.locked && b.digit === cg.lockedDigit) continue;
        const bx = cx + b.x * innerR;
        const by = cy + b.y * innerR;
        const spr = spritesRef.current.cageBalls[b.digit] || spritesRef.current.balls[b.digit];
        if (spr) {
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(b.angle || 0);
          ctx.drawImage(spr, -drawHalf, -drawHalf, drawSize, drawSize);
          ctx.restore();
        }
      }

      // While winning ball is still passing out through the bottom neck, render its upper portion
      // authentically BEHIND the smoked glass dome (zero "floating in front of glass" artifact!)
      if (cg.locked && cg.dropPhase === 'dropping' && cg.dropY < collarNorm + BALL_RADIUS_RATIO + 0.08) {
        const bx = cx + cg.dropX * R;
        const by = cy + cg.dropY * R;
        const sprIn = spritesRef.current.cageBalls[cg.lockedDigit] || spritesRef.current.balls[cg.lockedDigit];
        if (sprIn) {
          ctx.globalAlpha = 0.94;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(cg.dropAngle || 0);
          ctx.drawImage(sprIn, -drawHalf, -drawHalf, drawSize, drawSize);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;

      // 5b. Front 3D Smoked/Frosted Glass Dome Cover over the interior balls
      const domeTint = ctx.createRadialGradient(
        cx - R * 0.32,
        cy - R * 0.36,
        R * 0.12,
        cx,
        cy,
        R
      );
      domeTint.addColorStop(0, `rgba(185, 205, 238, ${(0.14 + 0.05 * dim).toFixed(3)})`);
      domeTint.addColorStop(0.48, `rgba(15, 20, 38, ${(0.16 + 0.24 * dim).toFixed(3)})`);
      domeTint.addColorStop(0.84, `rgba(8, 11, 24, ${(0.34 + 0.26 * dim).toFixed(3)})`);
      domeTint.addColorStop(1, `rgba(4, 6, 15, ${(0.52 + 0.22 * dim).toFixed(3)})`);
      ctx.fillStyle = domeTint;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Soft curved overhead glass reflection sheen across upper dome
      const upperSheen = ctx.createRadialGradient(
        cx - R * 0.26,
        cy - R * 0.48,
        R * 0.04,
        cx - R * 0.16,
        cy - R * 0.34,
        R * 0.72
      );
      upperSheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      upperSheen.addColorStop(0.55, 'rgba(220, 235, 255, 0.08)');
      upperSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = upperSheen;
      ctx.beginPath();
      ctx.ellipse(cx - R * 0.14, cy - R * 0.38, R * 0.68, R * 0.42, -0.32, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner Fresnel glass rim reflection
      ctx.beginPath();
      ctx.arc(cx, cy, R - 4.5, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, R * 0.032);
      ctx.strokeStyle = 'rgba(215, 230, 255, 0.13)';
      ctx.stroke();
      ctx.restore();

      // 6. Real Physical Bottom Aperture Hole (visible opening into the acrylic chute!)
      const holeH = Math.max(9, R * 0.11);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(
        cx,
        collarY,
        apertureHalfW * (0.45 + 0.55 * cg.gateOpen),
        holeH * 0.52,
        0,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#04050a';
      ctx.fill();
      if (cg.gateOpen > 0.05) {
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.88 * cg.gateOpen).toFixed(3)})`;
        ctx.stroke();
      }
      ctx.restore();

      // 7. Extracted Winning Ball (real gravity drop inside acrylic chute + physical U-cup bounce)
      // Clipped strictly to the clear drop tube & U-cup below the aperture plane so the ball
      // genuinely emerges OUT of the open bottom trapdoor rather than floating in front of the sphere!
      if (cg.locked) {
        const isSettled = cg.dropPhase === 'landed';
        const bx = isSettled ? cx : cx + cg.dropX * R;
        const by = isSettled ? cupCenterY : cy + cg.dropY * R;
        const ballAngle = isSettled ? (cg.landAngle ?? 0) : (cg.dropAngle ?? 0);

        const spr = spritesRef.current.balls[cg.lockedDigit];
        if (spr && by + ballR > collarY - 2) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cx - tubeHalfW, collarY - 1);
          ctx.lineTo(cx - tubeHalfW, cupCenterY);
          ctx.arc(cx, cupCenterY, cupRadius, Math.PI, 0, true);
          ctx.lineTo(cx + tubeHalfW, collarY - 1);
          ctx.closePath();
          ctx.clip();

          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(ballAngle);
          ctx.drawImage(spr, -ballR * 1.1, -ballR * 1.1, ballR * 2.2, ballR * 2.2);
          ctx.restore();

          // Fixed stage-ceiling 3D specular gloss anchored at top-left (never spins with ball!)
          ctx.beginPath();
          ctx.ellipse(
            bx - ballR * 0.30,
            by - ballR * 0.42,
            ballR * 0.28,
            ballR * 0.14,
            -0.52,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Subtle indicator in empty glass catch cup
        ctx.fillStyle = 'rgba(240, 220, 192, 0.30)';
        ctx.font = `800 ${Math.round(ballR * 0.9)}px ${BALL_FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSpinningNow ? '•' : '?', cx, cupCenterY + 1);
      }

      // 8. Glass Drop Tube & Catch Cup FRONT Outline + Luminous Spotlight Rim (drawn OVER the ball!)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - tubeHalfW, collarY + 2);
      ctx.lineTo(cx - tubeHalfW, cupCenterY);
      ctx.arc(cx, cupCenterY, cupRadius, Math.PI, 0, true);
      ctx.lineTo(cx + tubeHalfW, collarY + 2);
      if (isWinnerLanded) {
        ctx.shadowColor = 'rgba(251, 191, 36, 0.78)';
        ctx.shadowBlur = 14;
      }
      ctx.lineWidth = isWinnerLanded ? 2.8 : 1.7;
      ctx.strokeStyle = isWinnerLanded
        ? '#FDE68A'
        : cg.gateOpen > 0.08
        ? 'rgba(251, 191, 36, 0.75)'
        : 'rgba(255, 255, 255, 0.34)';
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Glossy vertical acrylic highlight streak along left tube wall
      const shineGrad = ctx.createLinearGradient(cx - tubeHalfW, 0, cx - tubeHalfW * 0.2, 0);
      shineGrad.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
      shineGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shineGrad;
      ctx.fillRect(cx - tubeHalfW + 2, collarY + 5, tubeHalfW * 0.45, cupCenterY - collarY - 4);
      ctx.restore();

      // 9. Sleek Flush Dual-Leaf Sliding Trapdoor Shutters inside the Collar Ring
      const shutterH = Math.max(6, R * 0.068);
      const shutterY = collarY - shutterH / 2;
      const slidePx = cg.gateOpen * (apertureHalfW * 0.96);
      const leafW = apertureHalfW + 2;

      ctx.save();
      // Clip cleanly inside the collar span so no clunky rectangles protrude outside
      ctx.beginPath();
      drawRoundedRectPath(ctx, cx - tubeHalfW - 4, shutterY - 2, (tubeHalfW + 4) * 2, shutterH + 4, 4);
      ctx.clip();

      const bladeGrad = ctx.createLinearGradient(cx, shutterY, cx, shutterY + shutterH);
      bladeGrad.addColorStop(0, '#d6dce6');
      bladeGrad.addColorStop(0.5, '#64748b');
      bladeGrad.addColorStop(1, '#1e293b');

      // Left sliding blade
      const leftBladeX = cx - leafW - slidePx;
      ctx.fillStyle = bladeGrad;
      ctx.fillRect(leftBladeX, shutterY, leafW - 0.5, shutterH);

      // Right sliding blade
      const rightBladeX = cx + 0.5 + slidePx;
      ctx.fillStyle = bladeGrad;
      ctx.fillRect(rightBladeX, shutterY, leafW - 0.5, shutterH);

      // Subtle glowing seam indicator at blade tips
      ctx.fillStyle = cg.gateOpen > 0.08 ? '#FACC15' : '#E62B1E';
      ctx.fillRect(leftBladeX + leafW - 3, shutterY + 1, 2, shutterH - 2);
      ctx.fillRect(rightBladeX + 0.5, shutterY + 1, 2, shutterH - 2);
      ctx.restore();

      // Slim rounded metallic collar lip framing left & right of aperture
      const lipW = Math.max(5.5, R * 0.065);
      const lipH = shutterH + 3.5;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = 'rgba(240, 220, 192, 0.58)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      drawRoundedRectPath(ctx, cx - tubeHalfW - lipW + 2, shutterY - 1.75, lipW, lipH, 3);
      drawRoundedRectPath(ctx, cx + tubeHalfW - 2, shutterY - 1.75, lipW, lipH, 3);
      ctx.fill();
      ctx.stroke();

      // 10. Open-Bottom Glass Sphere Rim (cleanly stops at the collar lips!)
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        R - 1.5,
        Math.PI / 2 + APERTURE_HALF_ANGLE,
        Math.PI / 2 - APERTURE_HALF_ANGLE + Math.PI * 2
      );
      ctx.lineWidth = isWinnerLanded ? 3 : 2.4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = isWinnerLanded
        ? '#E62B1E'
        : cg.gateOpen > 0.08
        ? '#FACC15'
        : isSpinningNow && !cg.locked
        ? '#F0DCC0'
        : 'rgba(240, 220, 192, 0.5)';
      ctx.stroke();

      // Glossy top-left glass reflection crescent on sphere
      ctx.beginPath();
      ctx.arc(cx, cy, R - 7, -Math.PI * 0.82, -Math.PI * 0.36);
      ctx.lineWidth = Math.max(2.5, R * 0.045);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.stroke();

      // 11. Expanding golden shockwave ring when winning ball hits catch cup
      if (cg.flashAlpha > 0.01) {
        const ringR = cupRadius + 4 + (1 - cg.flashAlpha) * 24;
        ctx.beginPath();
        ctx.arc(cx, cupCenterY, ringR, 0, Math.PI * 2);
        ctx.lineWidth = 3 * cg.flashAlpha;
        ctx.strokeStyle = `rgba(251, 191, 36, ${cg.flashAlpha.toFixed(3)})`;
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  // ResizeObserver on decoupled flex wrapper (canvas is absolute inset-0 -> ZERO ResizeObserver layout loops!)
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return undefined;

    let rafResize = null;
    const applyResize = () => {
      rafResize = null;
      const rect = el.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      let h = Math.floor(rect.height);
      // Bulletproof fallback for older embedded browsers (e.g. vMix CEF v103):
      // never allow the desktop canvas to collapse to a tiny floor if flex height wasn't resolved
      if (
        typeof window !== 'undefined' &&
        h < 220 &&
        window.innerWidth >= 1024 &&
        window.innerHeight >= 600
      ) {
        h = Math.floor(window.innerHeight * 0.58);
        el.style.minHeight = `${h}px`;
      } else if (el.style.minHeight) {
        el.style.minHeight = '';
      }
      h = Math.max(180, h);
      // Smart GPU cap: crisp up to 1.5x DPR while preventing excessive VRAM on 4K displays
      const rawDpr = isPreview ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      const maxEdgeScale = Math.min(1, 2400 / Math.max(w * rawDpr, h * rawDpr, 1));
      const dpr = Math.max(1, rawDpr * maxEdgeScale);
      const prev = layoutRef.current;
      if (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 && Math.abs(prev.dpr - dpr) < 0.02) {
        return;
      }
      layoutRef.current = { w, h, dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      drawFrameRef.current?.();
    };

    const scheduleResize = () => {
      if (rafResize) return;
      rafResize = requestAnimationFrame(applyResize);
    };

    applyResize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleResize);
      ro.observe(el);
      return () => {
        if (rafResize) cancelAnimationFrame(rafResize);
        ro.disconnect();
      };
    }
    window.addEventListener('resize', scheduleResize);
    return () => {
      if (rafResize) cancelAnimationFrame(rafResize);
      window.removeEventListener('resize', scheduleResize);
    };
  }, [numCols, isPreview]);

  // Physics loop (only runs while spinning, gate moving, or settling -> 0% GPU when idle!)
  const startLoop = () => {
    if (rafRef.current) return;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    const minFrameGapMs = isPreview ? 66 : 0;

    const tick = (now) => {
      const dt = Math.min(0.032, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const meta = spinMetaRef.current;
      const cages = cagesRef.current;
      let stillNeedsAnim = false;

      const elapsedMs = meta.active ? now - meta.startedWallMs : 0;
      // Exact normalized non-overlapping separation distance for BALL_RADIUS_RATIO = 0.20 inside innerR ≈ 0.77*R
      const minDist = 0.525;
      const geom = computeCageGeometry(layoutRef.current.w, layoutRef.current.h, cages.length);

      for (let c = 0; c < cages.length; c++) {
        const cg = cages[c];
        const stopAt = meta.stopTimesMs[c] ?? 0;
        const targetDigit = meta.targetDigits[c] ?? 0;
        const FUNNEL_WINDOW_MS = 680;
        const isFunneling = meta.active && !cg.locked && elapsedMs >= stopAt - FUNNEL_WINDOW_MS;
        const funnelT = isFunneling
          ? Math.max(0, Math.min(1, (elapsedMs - (stopAt - FUNNEL_WINDOW_MS)) / FUNNEL_WINDOW_MS))
          : 0;

        // Pre-open dual-leaf bottom trapdoor ~220ms before releasing winning ball
        if (meta.active && !cg.locked && elapsedMs >= stopAt - 220) {
          cg.gateTarget = 1;
        }

        // Seamless physical handoff into open bottom aperture on schedule (zero teleportation!)
        if (meta.active && !cg.locked && elapsedMs >= stopAt) {
          cg.locked = true;
          cg.lockedDigit = targetDigit;
          cg.lockProgress = 0;
          cg.dropPhase = 'dropping';
          cg.dropElapsed = 0;
          cg.bounceCount = 0;
          cg.landedPinged = false;
          cg.gateTarget = 1;
          const winBall = cg.balls.find((b) => b.digit === cg.lockedDigit);
          const rawDropX = winBall ? winBall.x * geom.innerRatio : 0;
          const rawDropY = winBall ? Math.max(0.58, winBall.y) * geom.innerRatio : 0.74;
          cg.dropX = Math.max(-geom.maxTubeX * 1.8, Math.min(geom.maxTubeX * 1.8, rawDropX));
          cg.dropY = Math.min(geom.collarNorm - 0.04, rawDropY);
          cg.dropVx = winBall ? Math.max(-1.1, Math.min(1.1, winBall.vx * geom.innerRatio * 0.42)) : 0;
          cg.dropVy = winBall ? Math.max(0.45, Math.min(2.0, winBall.vy * geom.innerRatio * 0.45)) : 0.55;
          cg.dropAngle = winBall ? winBall.angle || 0 : 0;
          cg.dropVa = winBall ? Math.max(-4.2, Math.min(4.2, (winBall.va || 0) * 0.35)) : 0;
          const tiltSign = (c + cg.lockedDigit) % 2 === 0 ? 1 : -1;
          cg.landAngle = tiltSign * (0.04 + ((cg.lockedDigit * 13 + c * 7) % 5) * 0.013);
          setLockedDigitsUi((prev) => {
            const next = [...prev];
            next[c] = cg.lockedDigit;
            return next;
          });
        }

        // Real rigid-body gravity drop, acrylic wall graze, shortest-arc settle & U-cup bounce
        if (cg.locked && cg.dropPhase === 'dropping') {
          cg.dropElapsed += dt;
          const GRAVITY = 11.2; // R / s^2 -> ~0.31s crisp natural drop
          cg.dropVy += GRAVITY * dt;

          // Funnel neck guidance right at the aperture opening vs vertical tube drag
          if (cg.dropY < geom.collarNorm + 0.04) {
            const neckHalf = Math.max(geom.maxTubeX, (geom.apertureHalfW - geom.ballR) / geom.R);
            cg.dropVx += -cg.dropX * 28 * dt;
            cg.dropVx *= Math.pow(0.18, dt);
            if (Math.abs(cg.dropX) > neckHalf) {
              cg.dropX = Math.sign(cg.dropX) * neckHalf;
              cg.dropVx = -cg.dropVx * 0.25;
            }
          } else {
            if (cg.dropY > geom.cupNorm - 0.16) {
              // Curved bottom U-cup cradle naturally centers ball horizontally
              cg.dropVx += -cg.dropX * 40 * dt;
            }
            cg.dropVx *= Math.pow(0.28, dt);
          }

          cg.dropX += cg.dropVx * dt;
          cg.dropY += cg.dropVy * dt;

          // Gentle physical bounce off inner acrylic tube walls
          if (cg.dropY >= geom.collarNorm - 0.02 && Math.abs(cg.dropX) > geom.maxTubeX) {
            const wallSign = Math.sign(cg.dropX);
            cg.dropX = wallSign * geom.maxTubeX;
            if (cg.dropVx * wallSign > 0) {
              cg.dropVx = -cg.dropVx * 0.34;
              cg.dropVa += wallSign * Math.min(1.1, Math.abs(cg.dropVy) * 0.2);
            }
          }

          // Close mechanical shutters right after the ball's top clears the trapdoor plane
          if (cg.dropY - BALL_RADIUS_RATIO > geom.collarNorm + 0.03) {
            cg.gateTarget = 0;
          }

          // Shortest-arc natural angular settle (STRICTLY in [-PI, +PI], zero fake 360° spin!)
          const targetTilt = cg.landAngle ?? 0;
          const angErr = Math.atan2(
            Math.sin(targetTilt - cg.dropAngle),
            Math.cos(targetTilt - cg.dropAngle)
          );
          const springK = cg.landedPinged ? 44 : 18;
          const angDamp = cg.landedPinged ? 0.04 : 0.15;
          cg.dropVa += angErr * springK * dt;
          cg.dropVa *= Math.pow(angDamp, dt);
          if (Math.abs(cg.dropVa) > 5.2) cg.dropVa = Math.sign(cg.dropVa) * 5.2;
          cg.dropAngle += cg.dropVa * dt;

          // Physical impact & 2-bounce damped restitution on U-cup floor
          if (cg.dropY >= geom.cupNorm) {
            cg.dropY = geom.cupNorm;
            if (!cg.landedPinged) {
              cg.landedPinged = true;
              cg.flashAlpha = 1;
              cg.dropVx += (c % 2 === 0 ? 1 : -1) * 0.12;
              if (soundOnRef.current && !isPreview) {
                tedxLuckyDrawAudio.playTone(540 + c * 115, 0.16, 0.09, 'triangle');
              }
            }
            if (Math.abs(cg.dropVy) > 0.42 && cg.bounceCount < 3) {
              cg.dropVy = -Math.abs(cg.dropVy) * 0.36;
              cg.bounceCount += 1;
            } else {
              cg.dropVy = 0;
              cg.dropY = geom.cupNorm;
            }
          }

          const settledVert =
            cg.landedPinged && cg.dropY >= geom.cupNorm - 0.002 && Math.abs(cg.dropVy) < 0.05;
          const settledHoriz = Math.abs(cg.dropX) < 0.008 && Math.abs(cg.dropVx) < 0.06;
          const settledAng = Math.abs(angErr) < 0.018 && Math.abs(cg.dropVa) < 0.14;

          if ((settledVert && settledHoriz && settledAng) || cg.dropElapsed >= 1.12) {
            cg.dropX = 0;
            cg.dropY = geom.cupNorm;
            cg.dropVx = 0;
            cg.dropVy = 0;
            cg.dropAngle = targetTilt;
            cg.dropVa = 0;
            cg.dropPhase = 'landed';
            cg.lockProgress = 1;
            cg.gateTarget = 0;
            if (!cg.landedPinged) {
              cg.landedPinged = true;
              cg.flashAlpha = 1;
              if (soundOnRef.current && !isPreview) {
                tedxLuckyDrawAudio.playTone(540 + c * 115, 0.16, 0.09, 'triangle');
              }
            }
          } else {
            cg.lockProgress = cg.landedPinged
              ? 0.85
              : Math.min(0.75, Math.max(0, (cg.dropY - 0.72) / Math.max(0.1, geom.cupNorm - 0.72)) * 0.75);
            stillNeedsAnim = true;
          }
        } else if (cg.locked && cg.dropPhase === 'landed') {
          cg.gateTarget = 0;
        }

        // Animate dual-leaf sliding shutter smoothly toward gateTarget
        const gateDiff = cg.gateTarget - cg.gateOpen;
        if (Math.abs(gateDiff) > 0.005) {
          const gateSpeed = cg.gateTarget > cg.gateOpen ? 5.8 : 4.8;
          cg.gateOpen = Math.max(
            0,
            Math.min(1, cg.gateOpen + Math.sign(gateDiff) * Math.min(Math.abs(gateDiff), dt * gateSpeed))
          );
          stillNeedsAnim = true;
        } else {
          cg.gateOpen = cg.gateTarget;
        }

        // Smoothly dim/frost interior balls once this cage locks so the winning ball below pops immediately
        const dimTarget = cg.locked ? 1 : 0;
        const dimDiff = dimTarget - (cg.dimAmount ?? 0);
        if (Math.abs(dimDiff) > 0.005) {
          cg.dimAmount = Math.max(
            0,
            Math.min(1, (cg.dimAmount ?? 0) + Math.sign(dimDiff) * Math.min(Math.abs(dimDiff), dt * 2.8))
          );
          stillNeedsAnim = true;
        } else {
          cg.dimAmount = dimTarget;
        }

        const blowing = meta.active && !cg.locked;
        if (blowing) {
          cg.swirlPhase += dt * 7.5;
          stillNeedsAnim = true;
        }

        if (cg.flashAlpha > 0.01) {
          cg.flashAlpha = Math.max(0, cg.flashAlpha - dt * 2.0);
          stillNeedsAnim = true;
        }

        // Update ball linear & angular physics inside unit sphere
        const balls = cg.balls;
        let maxSpeed = 0;
        let maxAngSpeed = 0;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (cg.locked && b.digit === cg.lockedDigit) continue;

          if (blowing) {
            if (isFunneling && b.digit === targetDigit) {
              // Pre-capture physical suction: draw the winning ball down into the bottom funnel mouth
              // while it STILL stays inside the glass dome and collides physically with the other 9 balls!
              const airFade = Math.max(0, 1 - funnelT * 1.15);
              const pull = 16 + 38 * funnelT;
              b.vx += (0 - b.x) * pull * dt - b.y * 2.2 * airFade * dt;
              b.vy += (0.91 - b.y) * pull * dt + 2.4 * dt;
              const damp = Math.pow(0.05, dt * (0.55 + 1.45 * funnelT));
              b.vx *= damp;
              b.vy *= damp;
              b.va = (b.va || 0) * Math.pow(0.24, dt);
            } else {
              const distFromBottomCenter = Math.hypot(b.x, b.y - 0.85);
              if (distFromBottomCenter < 0.72) {
                b.vy -= (14.5 + (i % 3) * 2.2) * dt;
                b.vx += (Math.random() - 0.5) * 16 * dt;
                b.va = (b.va || 0) + (Math.random() - 0.5) * 24 * dt;
              }
              // Clear obstructing balls gently out of the bottom neck during pre-capture funneling
              if (isFunneling && funnelT > 0.12 && distFromBottomCenter < 0.64) {
                b.vy -= 13 * funnelT * dt;
                b.vx += (b.x >= 0 ? 1 : -1) * 9.5 * funnelT * dt;
              }
              b.vx += -b.y * 5.2 * dt;
              b.vy += (b.x * 5.2 + 5.8) * dt;
              b.vx *= 0.985;
              b.vy *= 0.985;
              // Air turbulence & vortex torque keeps balls naturally tumbling 0-360°
              b.va = ((b.va || 0) + (b.vx * 1.6 - b.vy * 1.1) * dt) * 0.982;
              if (Math.abs(b.va) > 10.5) b.va = Math.sign(b.va) * 10.5;
              const spd = Math.hypot(b.vx, b.vy);
              if (spd > 4.6) {
                b.vx = (b.vx / spd) * 4.6;
                b.vy = (b.vy / spd) * 4.6;
              } else if (spd < 1.3) {
                const a = Math.random() * Math.PI * 2;
                b.vx += Math.cos(a) * 1.4;
                b.vy += Math.sin(a) * 1.4;
              }
            }
          } else {
            b.vy += 8.5 * dt;
            b.vx *= 0.88;
            b.vy *= 0.88;
            // Rolling friction decelerates ball spin cleanly to a natural resting tilt
            b.va = (b.va || 0) * 0.90 + b.vx * 1.4 * dt;
          }

          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.angle = (b.angle || 0) + (b.va || 0) * dt;
          maxSpeed = Math.max(maxSpeed, Math.hypot(b.vx, b.vy));
          maxAngSpeed = Math.max(maxAngSpeed, Math.abs(b.va || 0));
        }

        // 2-pass non-overlapping rigid-sphere constraint + boundary projection + wall-spin torque
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < balls.length; i++) {
            const bi = balls[i];
            if (cg.locked && bi.digit === cg.lockedDigit) continue;
            for (let j = i + 1; j < balls.length; j++) {
              const bj = balls[j];
              if (cg.locked && bj.digit === cg.lockedDigit) continue;
              const dx = bj.x - bi.x;
              const dy = bj.y - bi.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 0.0001 && dist < minDist) {
                const overlap = (minDist - dist) * 1.04;
                const nx = dx / dist;
                const ny = dy / dist;
                // During funneling, let the drawn ball gently nudge obstructing balls aside
                const wi = isFunneling && bi.digit === targetDigit ? 0.22 : isFunneling && bj.digit === targetDigit ? 0.78 : 0.5;
                const wj = 1 - wi;
                bi.x -= nx * overlap * wi;
                bi.y -= ny * overlap * wi;
                bj.x += nx * overlap * wj;
                bj.y += ny * overlap * wj;
                if (pass === 0 && blowing) {
                  // Tangential collision induces realistic counter-spin between colliding balls
                  const tang = (bj.vx - bi.vx) * -ny + (bj.vy - bi.vy) * nx;
                  bi.va = Math.max(-10.5, Math.min(10.5, (bi.va || 0) + tang * 0.85));
                  bj.va = Math.max(-10.5, Math.min(10.5, (bj.va || 0) - tang * 0.85));
                }
              }
            }
            const r = Math.hypot(bi.x, bi.y);
            if (r > 0.96) {
              const nx = bi.x / r;
              const ny = bi.y / r;
              bi.x = nx * 0.96;
              bi.y = ny * 0.96;
              if (pass === 0) {
                const dot = bi.vx * nx + bi.vy * ny;
                if (dot > 0) {
                  const bounce = blowing ? 1.65 : 1.15;
                  bi.vx -= bounce * dot * nx;
                  bi.vy -= bounce * dot * ny;
                  const wallTang = bi.vx * -ny + bi.vy * nx;
                  bi.va = Math.max(-10.5, Math.min(10.5, (bi.va || 0) + wallTang * 0.65));
                }
              }
            }
          }
        }

        if (maxSpeed > 0.06 || maxAngSpeed > 0.08) {
          stillNeedsAnim = true;
        }
      }

      if (meta.active && cages.every((cg) => cg.locked && cg.dropPhase === 'landed')) {
        meta.active = false;
        meta.settleFramesLeft = 45;
        if (!meta.celebrated) {
          meta.celebrated = true;
          setRevealedSpinId(meta.spinId);
          if (soundOnRef.current && !isPreview) {
            tedxLuckyDrawAudio.playCelebration(true);
          }
        }
      }

      if (meta.settleFramesLeft > 0) {
        meta.settleFramesLeft--;
        stillNeedsAnim = true;
      }

      if (minFrameGapMs === 0 || now - lastDrawTs >= minFrameGapMs || !stillNeedsAnim) {
        lastDrawTs = now;
        drawFrameRef.current?.();
      }

      if (stillNeedsAnim) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // React to server spin state changes
  useEffect(() => {
    if (!state) return;
    const spinStartedAt = state.spinStartedAt;

    if (state.isSpinning && spinStartedAt) {
      if (spinMetaRef.current.spinId !== spinStartedAt || cagesRef.current.length !== numCols) {
        const totalMs = Math.max(5, Math.min(30, Number(state.spinDurationSeconds) || 6)) * 1000;
        const firstStopMs = totalMs * 0.52;
        const lastStopMs = Math.max(firstStopMs + 480, totalMs - 480);
        const stopTimesMs = Array.from({ length: numCols }, (_, c) =>
          numCols <= 1
            ? lastStopMs
            : firstStopMs + (c / (numCols - 1)) * (lastStopMs - firstStopMs)
        );

        cagesRef.current.forEach((cg) => {
          cg.locked = false;
          cg.lockProgress = 0;
          cg.dropPhase = 'idle';
          cg.dropElapsed = 0;
          cg.dropX = 0;
          cg.dropY = 0;
          cg.dropVx = 0;
          cg.dropVy = 0;
          cg.dropAngle = 0;
          cg.dropVa = 0;
          cg.bounceCount = 0;
          cg.landedPinged = false;
          cg.gateOpen = 0;
          cg.gateTarget = 0;
          cg.dimAmount = 0;
          cg.flashAlpha = 0;
          cg.balls.forEach((b) => {
            b.vx = (Math.random() - 0.5) * 4.2;
            b.vy = -(2.2 + Math.random() * 2.5);
            b.va = (Math.random() - 0.5) * 14;
          });
        });

        spinMetaRef.current = {
          active: true,
          spinId: spinStartedAt,
          startedWallMs: performance.now(),
          stopTimesMs,
          targetDigits,
          celebrated: false,
          settleFramesLeft: 0,
        };
        setRevealedSpinId(null);
        setLockedDigitsUi(Array(numCols).fill(null));
        startLoop();
      }
      return;
    }

    // Idle / post-spin state
    const hasResult = Boolean(state.currentWinner || state.lastTestSpinResult);
    if (!spinMetaRef.current.active) {
      cagesRef.current.forEach((cg, idx) => {
        cg.locked = hasResult;
        cg.lockedDigit = targetDigits[idx] ?? 0;
        cg.lockProgress = hasResult ? 1 : 0;
        cg.dropPhase = hasResult ? 'landed' : 'idle';
        cg.dropElapsed = 0;
        cg.dropX = 0;
        cg.dropVx = 0;
        cg.dropVy = 0;
        cg.dropVa = 0;
        cg.bounceCount = 0;
        cg.landedPinged = hasResult;
        cg.gateOpen = 0;
        cg.gateTarget = 0;
        cg.dimAmount = hasResult ? 1 : 0;
        cg.flashAlpha = 0;
      });
      setLockedDigitsUi(hasResult ? targetDigits : Array(numCols).fill(null));
      setRevealedSpinId(hasResult ? (state.spinStartedAt ?? -1) : null);
      drawFrameRef.current?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.isSpinning, state?.spinStartedAt, state?.spinDurationSeconds, targetCode, numCols]);

  const winner = !state?.isTestSpin ? state?.currentWinner : null;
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
    <div className="w-full h-full flex-1 min-h-0 flex flex-col items-center justify-between gap-[clamp(6px,1.4vh,18px)]">
      {/* Unified 60fps Canvas 2D Lottery Ball Cages — Fluidly Scales to Fill Exact Stage Area (vMix Chromium 103+ safe) */}
      <div
        ref={containerRef}
        className="relative w-full h-[clamp(220px,46vh,420px)] lg:h-auto lg:flex-1 min-h-[190px] min-w-0"
      >
        <canvas
          ref={canvasRef}
          aria-label={`Lồng bóng xổ số ${lockedDigitsUi.map((d) => (d == null ? '?' : d)).join('')}`}
          className="absolute inset-0 block w-full h-full select-none"
        />
      </div>

      {/* Fluid MC-Readable Winner Banner with Dark Frosted Backdrop & MSV Pill (vMix 103+ & 60fps safe) */}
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
              ? `Đang thổi bóng quay ${state?.currentWinner?.prizeName || state?.activePrize?.name || 'số'}...`
              : 'Sẵn sàng quay số.'}
          </p>
        )}
      </div>
    </div>
  );
}
