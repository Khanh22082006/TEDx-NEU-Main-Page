import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide03Phase1Portal() {
  const { lang } = useLanguage();
  const { phase1Intro } = slidesContent;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.22,
    phaseMode: 'phase-1',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  return (
    <section
      ref={sectionRef}
      id="slide-03"
      data-section="slide-03"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame aspect-[1920/1080] psd-slide-16-9 scroll-mt-28 flex items-center justify-center overflow-hidden bg-[#110D22] px-4 sm:px-6 lg:px-10 py-6 lg:py-6"
    >
      {/* LAYER 1: Clean Text-Free PSD Artboard 2 Plate (1920x1080 Cosmic Iris Backdrop) + Living Iris Optics */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <ResilientPicture
          webpSrc={phase1Intro.assets.bgWebp}
          pngSrc={phase1Intro.assets.bgPng}
          alt="Cổng chuyển giao Giai đoạn 01: Khải - Hoạt động Tinh Khảm"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />

        {/* Living Cosmic Iris Centered at Exact PSD Pupil Coordinates (left: 12.8%, top: 63.4%) — Seamless Volumetric Fills, Zero Hard/Dashed Edges */}
        <div
          aria-hidden="true"
          className="absolute top-[63.4%] left-[12.8%] -translate-x-1/2 -translate-y-1/2 w-[58cqw] max-w-[1080px] aspect-square pointer-events-none flex items-center justify-center"
        >
          {/* Outer Spreading Fill Wave 1 (Fades smoothly to transparent at 66% so edge is completely invisible) */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none animate-iris-fill-spread"
            style={{
              background:
                'radial-gradient(circle, rgba(125,211,252,0.40) 0%, rgba(99,102,241,0.28) 24%, rgba(168,85,247,0.13) 44%, rgba(56,189,248,0.03) 58%, transparent 68%)',
              mixBlendMode: 'screen',
            }}
          />

          {/* Outer Spreading Fill Wave 2 (Staggered phase-offset for continuous unbroken luminescence) */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none animate-iris-fill-spread"
            style={{
              animationDelay: '-3.4s',
              background:
                'radial-gradient(circle, rgba(168,85,247,0.34) 0%, rgba(56,189,248,0.22) 26%, rgba(99,102,241,0.09) 46%, rgba(56,189,248,0.02) 60%, transparent 69%)',
              mixBlendMode: 'screen',
            }}
          />

          {/* Mid-Iris Dilation Glow Fill */}
          <div
            className={`absolute w-[84%] aspect-square rounded-full pointer-events-none transition-opacity duration-1000 animate-iris-dilate ${
              isInView ? 'opacity-95' : 'opacity-60'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(96,165,250,0.38) 0%, rgba(139,92,246,0.22) 30%, rgba(56,189,248,0.08) 50%, transparent 68%)',
              mixBlendMode: 'screen',
            }}
          />

          {/* Core Pupil Full-Region Luminous Fill (Gradual Gaussian-like rolloff into iris fibers with zero rim line) */}
          <div
            className="absolute w-[64%] aspect-square rounded-full pointer-events-none animate-pupil-breathe"
            style={{
              background:
                'radial-gradient(circle, rgba(147,197,253,0.46) 0%, rgba(99,102,241,0.34) 26%, rgba(56,189,248,0.18) 44%, rgba(168,85,247,0.05) 58%, transparent 70%)',
              mixBlendMode: 'screen',
            }}
          />
        </div>

        {/* Breathing Optical Aura across 3D Title (GPU transform & opacity only) */}
        <div
          aria-hidden="true"
          className="absolute top-[50%] left-[50%] -translate-x-1/2 -translate-y-1/2 w-[44cqw] max-w-[600px] aspect-square rounded-full animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(235,0,40,0.20) 0%, rgba(56,189,248,0.10) 45%, transparent 72%)',
          }}
        />
      </div>

      {/* LAYER 3: Single-Layer Selectable DOM Typography (Synchronized with PSD AB 2 + Staggered Entrance Bloom) */}
      <div className="relative z-20 max-w-[90cqw] mx-auto text-center space-y-1 sm:space-y-2 lg:space-y-[0.8cqw] select-text pointer-events-auto">
        <div className={revealUp('reveal-delay-1')}>
          <span className="font-unbounded font-normal text-[clamp(15px,5.2cqw,96px)] lg:text-[clamp(24px,4.8cqw,92px)] text-white tracking-wider drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]">
            {phase1Intro.phase}
          </span>
          <span className="sr-only">Giai đoạn 01</span>
        </div>

        <h2 className={`font-unbounded font-black text-[clamp(44px,13cqw,240px)] lg:text-[clamp(64px,12.5cqw,240px)] tracking-tight uppercase text-3d-red leading-none ${revealScale('reveal-delay-2')}`}>
          {lang === 'en' && phase1Intro.titleEn ? phase1Intro.titleEn : phase1Intro.title}
        </h2>

        <p className={`font-manrope font-semibold text-[clamp(11px,3.4cqw,64px)] lg:text-[clamp(18px,3.2cqw,62px)] text-white uppercase tracking-[0.12em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] ${revealUp('reveal-delay-3')}`}>
          {lang === 'en' && phase1Intro.activityEn ? phase1Intro.activityEn : phase1Intro.activity}
        </p>
      </div>
    </section>
  );
}
