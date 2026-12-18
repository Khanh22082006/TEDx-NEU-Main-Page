import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide08Phase3Portal() {
  const { lang } = useLanguage();
  const { phase3Intro } = slidesContent;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.22,
    phaseMode: 'phase-3',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  return (
    <section
      ref={sectionRef}
      id="slide-08"
      data-section="slide-08"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame aspect-[1920/1080] psd-slide-16-9 scroll-mt-28 flex items-center justify-center overflow-hidden bg-[#190B1A] px-4 sm:px-6 lg:px-10 py-6 lg:py-6"
    >
      {/* LAYER 1: Clean Text-Free PSD Artboard 7 Plate (1920x1080 Knight, Cassette & Cards) + Multi-Element Ambient Optics */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <ResilientPicture
          webpSrc={phase3Intro.assets.bgWebp}
          pngSrc={phase3Intro.assets.bgPng}
          alt="Cổng chuyển giao Giai đoạn 03: Rạng - Hoạt động Chiếu Tự & Nhãn Rạng"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />

        {/* Multi-Element 1: Chess Knight Soft Dispersive Nebula Halo (Zero hard edges, wide Gaussian fade) */}
        <div
          aria-hidden="true"
          className="absolute top-[28%] left-[53%] -translate-x-1/2 -translate-y-1/2 w-[44cqw] max-w-[740px] aspect-square rounded-full blur-2xl animate-prism-aurora pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(236,72,153,0.20) 0%, rgba(147,51,234,0.10) 36%, transparent 62%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* Multi-Element 2: Cassette Tape Soft Diffused Optical Blooms + Subtle Dispersive Stardust (Zero hard SVG strokes) */}
        <div
          aria-hidden="true"
          className="absolute top-[20%] left-[86%] -translate-x-1/2 -translate-y-1/2 w-[40cqw] max-w-[580px] aspect-square rounded-full blur-2xl animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(244,63,94,0.20) 0%, rgba(220,38,38,0.08) 38%, transparent 62%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute top-[19%] right-[13.5%] w-[8cqw] max-w-[140px] aspect-square rounded-full blur-xl animate-prism-scan pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(255,228,230,0.24) 0%, rgba(244,63,94,0.10) 45%, transparent 72%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute top-[26.5%] right-[5.5%] w-[7cqw] max-w-[125px] aspect-square rounded-full blur-xl animate-prism-scan pointer-events-none"
          style={{
            animationDelay: '-3.5s',
            background: 'radial-gradient(circle, rgba(254,205,211,0.22) 0%, rgba(251,146,60,0.09) 45%, transparent 72%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* Multi-Element 3: Playing Cards Seamless Warm Dispersive Mist & Floating Bokeh Particles (No rectangular clip!) */}
        <div
          aria-hidden="true"
          className="absolute top-[82%] left-[84%] -translate-x-1/2 -translate-y-1/2 w-[48cqw] max-w-[700px] aspect-square rounded-full blur-3xl animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(251,191,36,0.18) 0%, rgba(244,63,94,0.10) 36%, transparent 60%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute top-[74%] right-[14%] w-[26cqw] max-w-[380px] aspect-square rounded-full blur-2xl animate-prism-aurora pointer-events-none"
          style={{
            animationDelay: '-4.2s',
            background: 'radial-gradient(circle, rgba(254,240,138,0.16) 0%, rgba(251,113,133,0.08) 40%, transparent 64%)',
            mixBlendMode: 'screen',
          }}
        />
        <span aria-hidden="true" className="absolute bottom-[22%] right-[18%] w-2 h-2 rounded-full bg-amber-200/75 blur-[1px] animate-stardust-mote pointer-events-none" />
        <span aria-hidden="true" className="absolute bottom-[14%] right-[24%] w-1.5 h-1.5 rounded-full bg-rose-200/75 blur-[1px] animate-stardust-mote pointer-events-none" style={{ animationDelay: '-2.1s' }} />
        <span aria-hidden="true" className="absolute top-[30%] right-[18%] w-1.5 h-1.5 rounded-full bg-pink-200/70 blur-[1px] animate-stardust-mote pointer-events-none" style={{ animationDelay: '-1.4s' }} />

        {/* Wide Soft Dispersive Optical Bloom behind 3D Title RẠNG */}
        <div
          aria-hidden="true"
          className="absolute top-[52%] left-[50%] -translate-x-1/2 -translate-y-1/2 w-[62cqw] max-w-[920px] aspect-square rounded-full blur-3xl animate-core-breath pointer-events-none"
          style={{
            background: 'radial-gradient(circle, rgba(220,38,38,0.22) 0%, rgba(219,39,119,0.09) 38%, transparent 62%)',
            mixBlendMode: 'screen',
          }}
        />
      </div>

      {/* LAYER 3: Single-Layer Selectable DOM Typography (Synchronized with PSD AB 7 + Staggered Entrance Bloom) */}
      <div className="relative z-20 max-w-[92cqw] mx-auto text-center space-y-1 sm:space-y-2 lg:space-y-[0.8cqw] select-text pointer-events-auto">
        <div className={revealUp('reveal-delay-1')}>
          <span className="font-unbounded font-normal text-[clamp(15px,5.2cqw,96px)] lg:text-[clamp(24px,4.8cqw,92px)] text-white tracking-wider drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]">
            {phase3Intro.phase}
          </span>
          <span className="sr-only">Giai đoạn 03</span>
        </div>

        <h2 className={`font-unbounded font-black text-[clamp(44px,13cqw,240px)] lg:text-[clamp(64px,12.5cqw,240px)] tracking-tight uppercase text-3d-red leading-none ${revealScale('reveal-delay-2')}`}>
          {lang === 'en' && phase3Intro.titleEn ? phase3Intro.titleEn : phase3Intro.title}
        </h2>

        <p className={`font-manrope font-semibold text-[clamp(10px,3.2cqw,62px)] lg:text-[clamp(17px,3.1cqw,60px)] text-white uppercase tracking-[0.1em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] ${revealUp('reveal-delay-3')}`}>
          {lang === 'en' && phase3Intro.activityEn ? phase3Intro.activityEn : phase3Intro.activity}
        </p>
      </div>
    </section>
  );
}
