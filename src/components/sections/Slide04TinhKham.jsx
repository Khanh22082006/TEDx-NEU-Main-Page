import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import NebulaEyeShowcase from './NebulaEyeShowcase';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide04TinhKham() {
  const { lang } = useLanguage();
  const { tinhKham } = slidesContent;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.12,
    phaseMode: 'phase-1',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  return (
    <section
      ref={sectionRef}
      id="slide-04"
      data-section="slide-04"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame psd-slide-8-9 scroll-mt-28 py-5 sm:py-6 lg:py-[3.5cqw] px-3 sm:px-6 lg:px-[5cqw] overflow-x-clip overflow-y-visible lg:overflow-hidden bg-[#11012B] flex flex-col justify-between"
    >
      {/* LAYER 1: Clean Re-Extracted Cosmic Background Plate (Artboard 3 — 1920x2160 proportion) */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <ResilientPicture
          webpSrc={tinhKham.assets.bgWebp}
          pngSrc={tinhKham.assets.bgPng}
          alt="Không gian bụi sao vũ trụ Tinh Khảm"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />
      </div>

      {/* LAYER 3: Foreground Selectable DOM Typography & Integrated Living Nebula Eye */}
      <div className="relative z-10 w-full max-w-[1728px] mx-auto flex flex-col justify-between gap-3 sm:gap-4 lg:gap-[1.8cqw] my-auto">
        {/* TOP HALF: PSD Rectangle 3 Translucent Glass Banner + TINH KHẢM Narrative */}
        <div className="space-y-2.5 sm:space-y-3 lg:space-y-[1.8cqw]">
          {/* PSD Rectangle 3 Translucent Glass Panel */}
          <div className={`glass-psd-panel glass-psd-panel-lg w-full max-w-[1728px] mx-auto lg:min-h-[15cqw] p-4 sm:p-5 lg:p-[2.2cqw_3cqw] flex flex-col md:flex-row items-center gap-4 sm:gap-6 lg:gap-[3.2cqw] shadow-xl ${revealUp('reveal-delay-1')}`}>
            {/* Left Block: PHASE 01: (3D Red) + KHẢI (3D White) */}
            <div className="shrink-0 text-center md:text-left flex flex-col items-center md:items-start justify-center min-w-[160px] sm:min-w-[200px] lg:min-w-[20cqw]">
              <div className="font-unbounded font-black text-xl sm:text-2xl lg:text-[clamp(18px,3.1cqw,60px)] text-3d-red tracking-wider uppercase leading-snug">
                {tinhKham.phaseLabel}
              </div>
              <div className="font-unbounded font-black text-3xl sm:text-4xl lg:text-[clamp(24px,3.6cqw,68px)] text-white tracking-tight uppercase leading-none drop-shadow-[0_2px_14px_rgba(255,255,255,0.5)]">
                {lang === 'en' && tinhKham.phaseTitleEn ? tinhKham.phaseTitleEn : tinhKham.phaseTitle}
              </div>
              <span className="sr-only">{tinhKham.phaseBadge}</span>
            </div>

            {/* Right Block: Narrative summary */}
            <div className="flex-1 text-center md:text-left">
              <p className="font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,1.72cqw,33px)] text-white leading-relaxed drop-shadow-sm">
                {lang === 'en' && tinhKham.summaryEn ? tinhKham.summaryEn : tinhKham.summary}
              </p>
            </div>
          </div>

          {/* Activity Title "TINH KHẢM" & 2 Left-Aligned Verbatim Narrative Paragraphs */}
          <div className={`max-w-[1620px] mx-auto space-y-1.5 lg:space-y-[1.2cqw] pt-0.5 ${revealUp('reveal-delay-2')}`}>
            <h2 className="text-center font-unbounded font-bold text-xl sm:text-2xl lg:text-[clamp(26px,5.2cqw,102px)] tracking-tight text-3d-red uppercase">
              {tinhKham.title}
            </h2>

            <div className="space-y-1.5 sm:space-y-2 lg:space-y-[1.1cqw] font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,1.72cqw,33px)] text-white leading-relaxed text-left">
              {(lang === 'en' && tinhKham.paragraphsEn ? tinhKham.paragraphsEn : tinhKham.paragraphs).map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </div>
        </div>

        {/* LOWER HALF: Integrated Living Interactive Nebula Eye */}
        <div className={revealScale('reveal-delay-3')}>
          <NebulaEyeShowcase />
        </div>
      </div>
    </section>
  );
}
