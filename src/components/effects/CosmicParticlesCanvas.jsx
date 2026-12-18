import React, { useEffect, useRef } from 'react';

/**
 * CosmicParticlesCanvas
 * Canvas 2D siêu nhẹ mô phỏng bụi sao vũ trụ và tàn lửa lơ lửng quanh nhân vật Key Visual
 * Tối ưu 60fps, hỗ trợ tương tác chuột và tự ngắt khi tab ẩn.
 */
export default function CosmicParticlesCanvas({
  particleCount = 45,
  interactive = true,
  className = 'absolute inset-0 pointer-events-none z-10',
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.clearRect !== 'function') return undefined;

    let animId = null;
    let width = 0;
    let height = 0;
    let mouse = { x: -9999, y: -9999, active: false };
    let particles = [];

    // Kiểm tra prefers-reduced-motion
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    // Bảng màu bụi sao vũ trụ và tàn lửa TEDx NEU
    const colors = [
      { r: 245, g: 208, b: 97 },  // Vàng sao ấm (#F5D061)
      { r: 232, g: 107, b: 99 },  // San hô hoàng hôn (#E86B63)
      { r: 235, g: 0, b: 40 },    // Đỏ TEDx rực rỡ (#EB0028)
      { r: 254, g: 240, b: 138 }, // Vàng kim sáng (#FEF08A)
      { r: 147, g: 197, b: 253 }, // Xanh vũ trụ dịu (#93C5FD)
      { r: 255, g: 255, b: 255 }, // Trắng tinh thể
    ];

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const prevWidth = width;
      const prevHeight = height;
      width = rect.width;
      height = rect.height;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else if (typeof ctx.scale === 'function') {
        ctx.scale(dpr, dpr);
      }

      if (prevWidth > 0 && prevHeight > 0 && (prevWidth !== width || prevHeight !== height)) {
        const scaleX = width / prevWidth;
        const scaleY = height / prevHeight;
        for (let i = 0; i < particles.length; i += 1) {
          particles[i].x *= scaleX;
          particles[i].y *= scaleY;
        }
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        resize();
      });
      resizeObserver.observe(canvas.parentElement || canvas);
    }

    // Khởi tạo các hạt bụi sao
    const count = reducedMotion ? 15 : particleCount;
    particles = Array.from({ length: count }, () => {
      const color = colors[Math.floor(Math.random() * colors.length)];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.2 - Math.random() * 0.45, // Bay nhẹ nhàng lên trên như tàn lửa
        radius: Math.random() * 1.8 + 0.8,
        color,
        baseAlpha: Math.random() * 0.55 + 0.25,
        alpha: Math.random() * 0.55 + 0.25,
        alphaSpeed: (Math.random() * 0.015 + 0.005) * (Math.random() > 0.5 ? 1 : -1),
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: Math.random() * 0.03 + 0.01,
      };
    });

    const handleMouseMove = (e) => {
      if (!interactive || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    // Vòng lặp render mượt mà
    let lastTime = performance.now();

    const loop = (time) => {
      // Giới hạn delta time để tránh giật khi chuyển tab
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;

          // Hiệu ứng tương tác chuột nhẹ nhàng
          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 120 && dist > 1) {
              const force = (120 - dist) / 120;
              p.x += (dx / dist) * force * 1.5;
              p.y += (dy / dist) * force * 1.5;
            }
          }

          // Nhấp nháy ánh sáng (twinkle)
          p.pulse += p.pulseSpeed;
          p.alpha = p.baseAlpha + Math.sin(p.pulse) * 0.22;
          p.alpha = Math.max(0.1, Math.min(0.9, p.alpha));

          // Vòng lặp biên giới (wrap around)
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          } else if (p.y > height + 10) {
            p.y = -10;
          }
          if (p.x < -10) {
            p.x = width + 10;
          } else if (p.x > width + 10) {
            p.x = -10;
          }
        }

        // Vẽ hạt bụi sao với quầng phát sáng mềm (radial glow)
        const rad = p.radius;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 2.5);
        grad.addColorStop(0, `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${p.alpha})`);
        grad.addColorStop(0.4, `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, ${p.alpha * 0.6})`);
        grad.addColorStop(1, `rgba(${p.color.r}, ${p.color.g}, ${p.color.b}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(loop);
    };

    // Tự động tạm dừng khi tab bị ẩn để tiết kiệm pin/CPU
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animId) cancelAnimationFrame(animId);
        animId = null;
      } else {
        lastTime = performance.now();
        if (!animId) animId = requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    animId = requestAnimationFrame(loop);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [particleCount, interactive]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full h-full ${className}`}
      style={{ willChange: 'transform' }}
    />
  );
}
