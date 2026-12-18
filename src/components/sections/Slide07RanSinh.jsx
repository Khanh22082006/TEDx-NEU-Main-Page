import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide07RanSinh() {
  const { lang } = useLanguage();
  const { ranSinh } = slidesContent;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.16,
    phaseMode: 'phase-2',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealRule = shouldAnimate ? 'slide-reveal-rule reveal-delay-2' : isInView ? '' : 'opacity-20';

  return (
    <section
      ref={sectionRef}
      id="slide-07"
      data-section="slide-07"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame psd-slide-1920-1325 scroll-mt-28 overflow-x-clip overflow-y-visible lg:overflow-hidden bg-[#1B407B] flex flex-col items-center justify-start pt-6 sm:pt-8 lg:pt-[5cqw] pb-6 lg:pb-[4cqw] px-4 sm:px-6 lg:px-[7cqw]"
    >
      {/* LAYER 1: Clean Deep Space Background Plate (Artboard 6 — 1920x1325, Zero Baked Text) */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <ResilientPicture
          webpSrc={ranSinh.assets.bgWebp}
          pngSrc={ranSinh.assets.bgPng}
          alt="Không gian tinh cầu Rạn Sinh"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />

        {/* Dynamic Seamless Nebula Glow & Floating Core Aurora (Zero hard border lines, pure Gaussian rolloff) */}
        <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center overflow-hidden">
          <div
            className="w-[78cqw] max-w-[1150px] aspect-square rounded-full animate-sphere-float"
            style={{
              background:
                'radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(99,102,241,0.12) 28%, rgba(37,99,235,0.04) 48%, transparent 66%)',
              mixBlendMode: 'screen',
            }}
          />
        </div>

        {/* Dynamic Continuous Prism Dispersion & Multi-Color Nebula Aurora (100% continuous cycle, zero dead-time & zero hard edges) */}
        <div
          aria-hidden="true"
          className="absolute top-[12%] right-[2%] w-[56cqw] max-w-[820px] aspect-square rounded-full pointer-events-none z-12 animate-prism-scan"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.32) 0%, rgba(168,85,247,0.20) 28%, rgba(235,0,40,0.08) 48%, transparent 66%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute bottom-[4%] left-[2%] w-[54cqw] max-w-[780px] aspect-square rounded-full pointer-events-none z-12 animate-prism-aurora"
          style={{
            background:
              'radial-gradient(circle, rgba(125,211,252,0.26) 0%, rgba(192,132,252,0.14) 30%, rgba(56,189,248,0.04) 50%, transparent 67%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* Continuous Seamless Elliptical Light Clouds (Fade strictly to transparent by 64% so NO box edges ever show) */}
        <div
          aria-hidden="true"
          className="absolute -top-[18%] left-0 w-[68cqw] h-[136%] pointer-events-none z-12 animate-prism-continuous"
          style={{
            background:
              'radial-gradient(ellipse 48% 46% at center, rgba(186,230,253,0.22) 0%, rgba(125,211,252,0.14) 26%, rgba(192,132,252,0.06) 46%, transparent 64%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -top-[18%] left-0 w-[68cqw] h-[136%] pointer-events-none z-12 animate-prism-continuous"
          style={{
            animationDelay: '-6.5s',
            background:
              'radial-gradient(ellipse 48% 46% at center, rgba(254,240,138,0.16) 0%, rgba(56,189,248,0.12) 28%, rgba(244,63,94,0.06) 48%, transparent 64%)',
            mixBlendMode: 'screen',
          }}
        />
      </div>

      {/* LAYER 2: Boxless White Foreground Selectable DOM Typography (Synchronized with 7-RẠN SINH.png + Staggered Bloom) */}
      <div className="relative z-20 w-full max-w-[1600px] mx-auto space-y-3 lg:space-y-[2.1cqw] my-auto">
        {/* Title, Philosophical Quote & PSD Line 1 Divider Rule */}
        <div className="text-center max-w-[1600px] mx-auto space-y-2 sm:space-y-2.5 lg:space-y-[1.4cqw]">
          <h2 className={`font-unbounded font-bold text-3xl sm:text-4xl lg:text-[clamp(28px,5.4cqw,106px)] tracking-tight text-3d-red uppercase ${revealScale('reveal-delay-1')}`}>
            {ranSinh.title}
          </h2>

          <blockquote className={`font-manrope font-semibold text-sm sm:text-base lg:text-[clamp(13px,1.72cqw,33px)] text-white italic leading-snug px-2 drop-shadow ${revealUp('reveal-delay-2')}`}>
            {lang === 'en' && ranSinh.quoteEn ? ranSinh.quoteEn : ranSinh.quote}
          </blockquote>

          {/* PSD Vector Shape Line 1 (1117 x 1 px) */}
          <hr className={`w-full max-w-[58.2cqw] mx-auto border-t border-white/65 ${revealRule}`} />
        </div>

        {/* Boxless Verbatim Stellar Evolution Overview & 3 Sphere Descriptions */}
        <div className="space-y-2.5 sm:space-y-3 lg:space-y-[1.8cqw] text-left max-w-[1580px] mx-auto">
          <p className={`font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,1.65cqw,32px)] text-white leading-relaxed drop-shadow ${revealUp('reveal-delay-2')}`}>
            {lang === 'en' && ranSinh.introEn ? ranSinh.introEn : ranSinh.intro}
          </p>

          <div className="space-y-2 sm:space-y-2.5 lg:space-y-[1.5cqw]">
            {ranSinh.spheres.map((sphere, idx) => (
              <p
                key={sphere.id}
                className={`font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,1.65cqw,32px)] text-white leading-relaxed drop-shadow ${revealUp(
                  idx === 0 ? 'reveal-delay-3' : idx === 1 ? 'reveal-delay-4' : 'reveal-delay-5'
                )}`}
              >
                {lang === 'en' && sphere.verbatimEn ? sphere.verbatimEn : sphere.verbatim}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
