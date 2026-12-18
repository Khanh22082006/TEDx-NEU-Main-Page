import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Eye } from 'lucide-react';
import { slidesContent } from '../../data/slidesContent';
import { ambientPlayer } from '../../utils/ambientAudio';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

const EYE_MODES = [
  {
    id: 'resonance',
    label: 'Chế độ: Cộng hưởng Tinh Vân',
    labelEn: 'Mode: Nebula Resonance',
    filter: 'none',
    scaleBase: 1.0,
    auraGrad: 'radial-gradient(circle, rgba(59,130,246,0.15) 0%, rgba(147,51,234,0.1) 40%, transparent 70%)',
  },
  {
    id: 'cosmos',
    label: 'Chế độ: Thấu thị Vũ Trụ',
    labelEn: 'Mode: Cosmic Insight',
    filter: 'brightness(1.18) saturate(1.28) contrast(1.06)',
    scaleBase: 1.045,
    auraGrad: 'radial-gradient(circle, rgba(6,182,212,0.55) 0%, rgba(59,130,246,0.38) 42%, rgba(168,85,247,0.22) 65%, transparent 78%)',
  },
  {
    id: 'awakening',
    label: 'Chế độ: Khai mở Nhận Thức',
    labelEn: 'Mode: Awakened Perception',
    filter: 'brightness(1.26) saturate(1.38) drop-shadow(0 0 35px rgba(235,0,40,0.55))',
    scaleBase: 1.085,
    auraGrad: 'radial-gradient(circle, rgba(244,63,94,0.6) 0%, rgba(235,0,40,0.42) 40%, rgba(245,158,11,0.25) 65%, transparent 80%)',
  },
];

export default function NebulaEyeShowcase() {
  const { lang } = useLanguage();
  const { tinhKham } = slidesContent;
  const containerRef = useRef(null);
  const parallaxWrapperRef = useRef(null);
  const irisCoreRef = useRef(null);
  const flareLayerRef = useRef(null);

  const [modeIndex, setModeIndex] = useState(0);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const currentMode = EYE_MODES[modeIndex] || EYE_MODES[0];

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(Boolean(mq.matches));
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  // Smooth pointer parallax on outer wrapper without interfering with inner CSS keyframe pulse
  useEffect(() => {
    const wrapEl = parallaxWrapperRef.current;
    const flareEl = flareLayerRef.current;
    if (!wrapEl) return;

    const tx = pointer.x * 12;
    const ty = pointer.y * 8;

    if (reducedMotion) {
      wrapEl.style.transform = 'translate3d(0px, 0px, 0px)';
      if (flareEl) {
        flareEl.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      return;
    }

    wrapEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px)`;
    if (flareEl) {
      flareEl.style.transform = `translate3d(${(tx * 1.35).toFixed(2)}px, ${(ty * 1.35).toFixed(2)}px, 0px)`;
    }
  }, [reducedMotion, pointer.x, pointer.y]);

  const handlePointerMove = (e) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const rawX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const rawY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const nx = Number.isFinite(rawX) ? Math.max(-1, Math.min(1, rawX)) : 0;
    const ny = Number.isFinite(rawY) ? Math.max(-1, Math.min(1, rawY)) : 0;
    setPointer({ x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
  };

  const handlePointerLeave = () => {
    setPointer({ x: 0, y: 0 });
  };

  const handleCycleMode = (e) => {
    if (e) e.stopPropagation();
    ambientPlayer.playChime(659.25);
    setModeIndex((prev) => (prev + 1) % EYE_MODES.length);
  };

  return (
    <div
      ref={containerRef}
      data-testid="slide04-nebula-eye"
      data-eye-state={currentMode.id}
      data-eye-mode={currentMode.id}
      data-eye-phase={String(modeIndex + 1)}
      data-pointer-x={pointer.x.toFixed(3)}
      data-pointer-y={pointer.y.toFixed(3)}
      data-focal-x={pointer.x.toFixed(3)}
      data-focal-y={pointer.y.toFixed(3)}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      onClick={handleCycleMode}
      className="relative w-full flex flex-col items-center justify-center select-none cursor-pointer overflow-visible mt-1 sm:mt-2 lg:mt-3"
    >
      {/* LAYER 0: Ambient Cosmic Radial Light Bloom (GPU-accelerated, pure optical radiance) */}
      <div
        data-eye-aura={currentMode.id}
        className={`absolute inset-4 sm:inset-12 lg:inset-16 m-auto max-w-[860px] max-h-[580px] rounded-full pointer-events-none -z-10 blur-3xl transition-all duration-700 ${
          reducedMotion ? 'opacity-50' : 'animate-nebula-aura'
        }`}
        style={{
          background: currentMode.auraGrad,
          mixBlendMode: 'screen',
        }}
      />

      {/* Parallax Mouse Floating Wrapper (Smooth 0.25s glide in & 0.25s return ease-out, zero snap cut) */}
      <div
        ref={parallaxWrapperRef}
        style={{
          transition: reducedMotion ? 'none' : 'transform 250ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative w-full max-w-[700px] lg:max-w-[76cqw] flex items-center justify-center will-change-transform"
      >
        {/* LAYER 1: Living Halo-Free Nebula Eye Iris Layer with GPU Cosmic Pulse (zero rotation, pure expansive scale & light) */}
        <div
          ref={irisCoreRef}
          data-eye-layer="iris-core"
          data-eye-state={currentMode.id}
          data-mode={currentMode.id}
          style={{
            filter: currentMode.filter,
          }}
          className={`relative w-full flex items-center justify-center will-change-transform transition-[filter] duration-500 ${
            reducedMotion ? '' : 'animate-cosmic-pulse'
          }`}
        >
          <ResilientPicture
            webpSrc={tinhKham.assets.nebulaEyeWebp}
            pngSrc={tinhKham.assets.nebulaEyePng}
            alt="Mắt Tinh Vân Xanh Tím Rực Rỡ - Tác phẩm Tinh Khảm"
            pictureClassName="w-full flex items-center justify-center pointer-events-none"
            className="w-full h-auto max-h-[260px] sm:max-h-[320px] lg:max-h-[42cqw] object-contain pointer-events-none"
          />

          {/* LAYER 1B: Living Pupil Dilation & Contraction Core Fill (Centered precisely on Nebula Pupil, zero hard borders) */}
          <div
            aria-hidden="true"
            className="absolute top-[50%] left-[49.5%] -translate-x-1/2 -translate-y-1/2 w-[36%] aspect-square pointer-events-none flex items-center justify-center"
          >
            <div
              className={`w-[58%] aspect-square rounded-full pointer-events-none ${
                reducedMotion ? 'opacity-50' : 'animate-pupil-breathe'
              }`}
              style={{
                background:
                  'radial-gradient(circle, rgba(56,189,248,0.36) 0%, rgba(168,85,247,0.24) 55%, rgba(56,189,248,0.08) 80%, transparent 100%)',
                mixBlendMode: 'screen',
              }}
            />
            {!reducedMotion && (
              <div
                className="absolute inset-0 rounded-full pointer-events-none animate-iris-fill-spread"
                style={{
                  background:
                    'radial-gradient(circle, rgba(125,211,252,0.30) 0%, rgba(168,85,247,0.16) 55%, transparent 94%)',
                  mixBlendMode: 'screen',
                }}
              />
            )}
          </div>

          {/* LAYER 1C: Slow Rotating Soft Radial Nebula Aura (Zero Dashed Lines) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 360"
            className={`absolute top-[50%] left-[49.5%] w-[48%] aspect-square pointer-events-none ${
              reducedMotion ? 'opacity-25' : 'animate-iris-fibers'
            }`}
            style={{ mixBlendMode: 'screen' }}
          >
            <defs>
              <radialGradient id="nebulaIrisFiber" cx="50%" cy="50%" r="50%">
                <stop offset="20%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="52%" stopColor="#7dd3fc" stopOpacity="0.32" />
                <stop offset="76%" stopColor="#f43f5e" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="180" cy="180" r="118" fill="url(#nebulaIrisFiber)" opacity="0.72" />
          </svg>

          {/* LAYER 1E: Subtle Floating Stardust Motes around Iris Rim */}
          {!reducedMotion && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              <span className="absolute top-[22%] left-[26%] w-1.5 h-1.5 rounded-full bg-sky-200/80 animate-stardust-mote" />
              <span className="absolute top-[18%] right-[28%] w-2 h-2 rounded-full bg-rose-200/75 animate-stardust-mote" style={{ animationDelay: '1.3s' }} />
              <span className="absolute bottom-[24%] left-[22%] w-1.5 h-1.5 rounded-full bg-violet-200/80 animate-stardust-mote" style={{ animationDelay: '2.4s' }} />
              <span className="absolute bottom-[20%] right-[24%] w-1.5 h-1.5 rounded-full bg-amber-100/80 animate-stardust-mote" style={{ animationDelay: '3.6s' }} />
            </div>
          )}

          {/* LAYER 2: LENS FLARE at PSD Glint Position (Outer ref = 0.25s smooth cursor glide/return; inner = continuous shimmer) */}
          <div
            ref={flareLayerRef}
            data-eye-layer="pupil-flare"
            style={{
              transition: reducedMotion ? 'none' : 'transform 250ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="absolute left-[44.1%] top-[11.8%] w-[21.1%] max-w-[220px] pointer-events-none will-change-transform"
          >
            <div className={reducedMotion ? 'opacity-90' : 'animate-flare-shimmer'}>
              <ResilientPicture
                webpSrc={tinhKham.assets.lensFlareWebp}
                pngSrc={tinhKham.assets.lensFlarePng}
                alt="Ánh sáng khúc xạ tinh vân Tinh Khảm"
                className="w-full h-auto object-contain glow-flare"
              />
            </div>
          </div>
        </div>
      </div>

      {/* LAYER 3: Interactive Mode Pill Control with Cosmic Radiance Accent */}
      <div className="relative z-20 mt-2 sm:mt-3 flex items-center justify-center">
        <button
          type="button"
          onClick={handleCycleMode}
          aria-pressed={modeIndex > 0 ? 'true' : 'false'}
          data-eye-mode={currentMode.id}
          className="min-h-[40px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/35 text-xs sm:text-sm font-manrope font-semibold text-[#F0DCC0] flex items-center gap-2 shadow-xl hover:shadow-2xl transition-all cursor-pointer hover:scale-105 btn-shimmer-effect"
        >
          <Eye className="w-4 h-4 text-[#EB0028] shrink-0" />
          <span>{lang === 'en' ? currentMode.labelEn : currentMode.label}</span>
          <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
        </button>
      </div>
    </div>
  );
}
