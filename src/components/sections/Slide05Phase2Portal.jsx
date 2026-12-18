import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide05Phase2Portal() {
  const { lang } = useLanguage();
  const { phase2Intro } = slidesContent;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.22,
    phaseMode: 'phase-2',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  return (
    <section
      ref={sectionRef}
      id="slide-05"
      data-section="slide-05"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame aspect-[1920/1080] psd-slide-16-9 scroll-mt-28 flex items-center justify-center overflow-hidden bg-[#181029] px-4 sm:px-6 lg:px-10 py-6 lg:py-6"
    >
      {/* LAYER 1: Clean Text-Free PSD Artboard 4 Plate (1920x1080 Cranes & Flying Fish) + Clipped Ambient Glows */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <ResilientPicture
          webpSrc={phase2Intro.assets.bgWebp}
          pngSrc={phase2Intro.assets.bgPng}
          alt="Cổng chuyển giao Giai đoạn 02: Ngưỡng - Hoạt động Giao Ranh & Rạn Sinh"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />

        {/* Subtle Crane Aura Glow & Wind Ribbon Stream (Top-Left GPU Loop 60fps) */}
        <div
          aria-hidden="true"
          className="absolute top-[24%] left-[26%] -translate-x-1/2 -translate-y-1/2 w-[26cqw] max-w-[360px] aspect-square rounded-full animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(99,102,241,0.10) 48%, transparent 72%)',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 360 120"
          fill="none"
          className="absolute top-[14%] left-[8%] w-[32cqw] max-w-[440px] h-auto pointer-events-none animate-wind-stream"
          style={{ mixBlendMode: 'screen' }}
        >
          <defs>
            <linearGradient id="s05WindGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0" />
              <stop offset="48%" stopColor="#e0f2fe" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 10,72 C 95,40 190,82 340,28" stroke="url(#s05WindGrad)" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 45,98 C 145,68 235,96 350,58" stroke="url(#s05WindGrad)" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </svg>

        {/* Subtle Flying Fish Ocean Horizon Caustic, Virtual Flow Stream & Water Ripples (Bottom-Right GPU Loop 60fps) */}
        <div
          aria-hidden="true"
          className="absolute bottom-[6%] right-[6%] w-[36cqw] max-w-[520px] h-[14cqw] max-h-[180px] rounded-full animate-water-caustic pointer-events-none"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(251,146,60,0.18) 0%, rgba(56,189,248,0.14) 48%, transparent 74%)',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 420 120"
          fill="none"
          className="absolute bottom-[8%] right-[2%] w-[38cqw] max-w-[540px] h-auto pointer-events-none animate-caustic-stream-1"
          style={{ mixBlendMode: 'screen' }}
        >
          <defs>
            <linearGradient id="s05WaterGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
              <stop offset="45%" stopColor="#bae6fd" stopOpacity="0.42" />
              <stop offset="85%" stopColor="#fb923c" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 10,58 C 120,30 230,85 410,46" stroke="url(#s05WaterGrad)" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M 40,86 C 160,64 270,104 405,76" stroke="url(#s05WaterGrad)" strokeWidth="1.8" strokeLinecap="round" opacity="0.72" />
        </svg>
        <div
          aria-hidden="true"
          className="absolute bottom-[12%] right-[14%] w-[18cqw] max-w-[260px] h-[5cqw] max-h-[70px] rounded-full border border-sky-200/35 animate-water-ripple pointer-events-none"
        />

        {/* Breathing Optical Shimmer across 3D Title NGƯỠNG (GPU Loop 60fps) */}
        <div
          aria-hidden="true"
          className="absolute top-[50%] left-[50%] -translate-x-1/2 -translate-y-1/2 w-[48cqw] max-w-[640px] aspect-square rounded-full animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(244,63,94,0.22) 0%, rgba(245,158,11,0.10) 48%, transparent 72%)',
          }}
        />
      </div>

      {/* LAYER 3: Single-Layer Selectable DOM Typography (Synchronized with PSD AB 4 + Staggered Entrance Bloom) */}
      <div className="relative z-20 max-w-[92cqw] mx-auto text-center space-y-1 sm:space-y-2 lg:space-y-[0.8cqw] select-text pointer-events-auto">
        <div className={revealUp('reveal-delay-1')}>
          <span className="font-unbounded font-normal text-[clamp(15px,5.2cqw,96px)] lg:text-[clamp(24px,4.8cqw,92px)] text-white tracking-wider drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]">
            {phase2Intro.phase}
          </span>
          <span className="sr-only">Giai đoạn 02</span>
        </div>

        <h2 className={`font-unbounded font-black text-[clamp(36px,11.8cqw,220px)] lg:text-[clamp(56px,11.6cqw,220px)] tracking-tight uppercase text-3d-red leading-none ${revealScale('reveal-delay-2')}`}>
          {lang === 'en' && phase2Intro.titleEn ? phase2Intro.titleEn : phase2Intro.title}
        </h2>

        <p className={`font-manrope font-semibold text-[clamp(10px,3.2cqw,62px)] lg:text-[clamp(17px,3.1cqw,60px)] text-white uppercase tracking-[0.1em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] ${revealUp('reveal-delay-3')}`}>
          {lang === 'en' && phase2Intro.activityEn ? phase2Intro.activityEn : phase2Intro.activity}
        </p>
      </div>
    </section>
  );
}
