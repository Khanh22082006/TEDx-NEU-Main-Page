import React, { useEffect, useRef } from 'react';

const PALETTES = [
  ['#E62B1E', '#F0DCC0', '#fbbf24', '#ffffff'],
  ['#fde047', '#f59e0b', '#fb923c', '#ffffff'],
  ['#38bdf8', '#22d3ee', '#F0DCC0', '#ffffff'],
  ['#fb7185', '#E62B1E', '#fde047', '#ffffff'],
];

export default function FireworksOverlay({
  triggerKey,
  positionClass = 'fixed inset-0',
  burstCount = 7,
}) {
  const canvasRef = useRef(null);
  const lastTriggerRef = useRef(null);

  useEffect(() => {
    if (!triggerKey || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      const w = positionClass.includes('fixed')
        ? window.innerWidth
        : parent?.clientWidth || window.innerWidth;
      const h = positionClass.includes('fixed')
        ? window.innerHeight
        : parent?.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
    };
    resize();

    const particles = [];
    const timeouts = [];
    let rafId = null;
    let active = true;

    const spawnBurst = (cx, cy) => {
      const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      const count = 48 + Math.floor(Math.random() * 22);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = 2.2 + Math.random() * 5.2;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.011,
          color: palette[Math.floor(Math.random() * palette.length)],
          size: 1.8 + Math.random() * 2.2,
          trail: [],
        });
      }
    };

    for (let b = 0; b < burstCount; b++) {
      const delay = b === 0 ? 0 : b * 290 + Math.floor(Math.random() * 140);
      timeouts.push(
        setTimeout(() => {
          if (!active) return;
          spawnBurst(
            canvas.width * (0.16 + Math.random() * 0.68),
            canvas.height * (0.15 + Math.random() * 0.45)
          );
        }, delay)
      );
    }

    const render = () => {
      if (!active) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();

        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.075;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let t = 1; t < p.trail.length; t++) {
            ctx.lineTo(p.trail[t].x, p.trail[t].y);
          }
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.45;
          ctx.lineWidth = p.size * 0.7;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (particles.length > 0 || timeouts.length > 0) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    timeouts.push(
      setTimeout(() => {
        timeouts.length = 0;
      }, burstCount * 350 + 2500)
    );

    rafId = requestAnimationFrame(render);

    return () => {
      active = false;
      timeouts.forEach(clearTimeout);
      if (rafId !== null) cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [triggerKey, positionClass, burstCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none ${positionClass} z-40 w-full h-full`}
    />
  );
}
