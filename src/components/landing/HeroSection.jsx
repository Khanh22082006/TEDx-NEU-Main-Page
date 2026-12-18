import React, { useState, useEffect } from 'react';
import { Calendar, MapPin, Award, Compass, Ticket, ExternalLink } from 'lucide-react';
import { slidesContent } from '../../data/slidesContent';
import { EXHIBITION_DATA } from '../../data/exhibitionData';
import CosmicParticlesCanvas from '../effects/CosmicParticlesCanvas';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function HeroSection() {
  const { lang } = useLanguage();
  const { opening } = slidesContent;
  const [mouseParallax, setMouseParallax] = useState({ x: 0, y: 0 });
  const { ref: sectionRef, shouldAnimate, isInView } = useSlideEntrance({
    threshold: 0.15,
    initialVisible: true,
  });

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (window.innerWidth < 1024) return;
      const x = (e.clientX / window.innerWidth - 0.5) * 16;
      const y = (e.clientY / window.innerHeight - 0.5) * 12;
      setMouseParallax({ x, y });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  return (
    <section
      ref={sectionRef}
      id="slide-01"
      data-section="slide-01"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame psd-slide-16-9 flex flex-col justify-between overflow-x-clip overflow-y-visible lg:overflow-hidden bg-[#21100D] py-4 sm:py-5 lg:py-3 xl:py-4 px-4 sm:px-6 lg:px-8"
    >
      {/* Dynamic Cosmic Star Dust & Floating Fire Embers Canvas (Living 60fps) */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
        <CosmicParticlesCanvas
          particleCount={48}
          interactive={true}
          className="w-full h-full pointer-events-none"
        />
      </div>

      {/* LAYER 1 (Desktop & Mobile): Clean Atmospheric Cosmic Background + Living Aura (Zero Baked Text/Logos) */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
        <div
          className="w-full h-full transition-transform duration-700 ease-out will-change-transform"
          style={{
            transform: `translate3d(${mouseParallax.x * 0.35}px, ${mouseParallax.y * 0.35}px, 0) scale(1.03)`,
          }}
        >
          <ResilientPicture
            webpSrc={opening.assets.bgWebp}
            pngSrc={opening.assets.bgPng}
            alt="Không gian vũ trụ nền triển lãm RẠN"
            pictureClassName="w-full h-full block"
            className="w-full h-full object-cover object-center pointer-events-none"
          />
        </div>

        {/* Living Core Aura Optical Glow (Hào quang nhịp thở 60fps êm ái, GPU transform+opacity only) */}
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-[46%] left-[27%] -translate-x-1/2 -translate-y-1/2 w-[34vw] max-w-[460px] aspect-square rounded-full bg-radial from-amber-200/30 via-red-500/12 to-transparent blur-3xl animate-core-breath pointer-events-none"
        />
      </div>

      {/* LAYER 2 (Desktop >= 1024px): Clean 3-Layer Transparent PSD Key Visual (kv-figure -> flare [screen] -> kv-hands) */}
      <div
        className="hidden lg:block absolute left-0 bottom-0 h-full w-[58.3333%] max-w-[1120px] pointer-events-none select-none overflow-hidden transition-transform duration-700 ease-out"
        style={{
          transform: `translate3d(${mouseParallax.x * 0.55}px, ${mouseParallax.y * 0.45}px, 0)`,
        }}
      >
        <ResilientPicture
          webpSrc={opening.assets.kvWebp}
          pngSrc={opening.assets.kvPng}
          alt="TEDx NEU 2026 Key Visual - Nhân vật triển lãm RẠN"
          pictureClassName="absolute inset-0 pointer-events-none z-10 block"
          className="w-full h-full object-contain object-left-bottom pointer-events-none relative z-10"
        />

        <ResilientPicture
          webpSrc={opening.assets.flareWebp}
          pngSrc={opening.assets.flarePng}
          alt="Ánh sáng bùng nổ nhân vật RẠN"
          pictureClassName="absolute inset-0 pointer-events-none z-20 animate-core-breath block"
          className="w-full h-full object-contain object-left-bottom mix-blend-screen pointer-events-none relative z-20"
        />

        <ResilientPicture
          webpSrc={opening.assets.kvHandsWebp}
          pngSrc={opening.assets.kvHandsPng}
          alt="Đôi tay che chở ánh sáng RẠN"
          pictureClassName="absolute inset-0 pointer-events-none z-[25] animate-hand-light-wrap block"
          className="w-full h-full object-contain object-left-bottom pointer-events-none relative z-[25]"
        />
      </div>

      {/* Top Partner / Organizer Watermark Lockup — Rendered cleanly ONCE at prominent scale */}
      <div className="relative z-30 w-full max-w-7xl mx-auto flex flex-col items-center justify-center pt-1 pb-1.5">
        <ResilientPicture
          webpSrc={opening.assets.watermarkWebp}
          pngSrc={opening.assets.watermarkPng}
          alt="Đoàn TNCS Hồ Chí Minh • Biểu trưng 70 năm Trường Đại học Kinh tế Quốc dân (1956-2026) • Hội Sinh viên Việt Nam"
          className="h-11 sm:h-12 lg:h-[clamp(48px,3.4cqw,64px)] w-auto block drop-shadow-[0_0_16px_rgba(255,255,255,0.28)] drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
        />
        <span className="sr-only">{opening.partners.join(' • ')}</span>
      </div>

      {/* Main PSD Artboard 0 Composition */}
      <div className="relative z-30 w-full max-w-7xl mx-auto my-auto flex flex-col lg:flex-row items-center lg:justify-end gap-4 py-1">
        {/* LAYER 2 (Mobile < 1024px): Clean 3-Layer Transparent PSD Key Visual (Zero Baked Text Edges) */}
        <div className="lg:hidden relative w-full max-w-[290px] sm:max-w-[370px] aspect-[1120/1080] mx-auto order-2 pointer-events-none select-none my-1 overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute top-[46%] left-[48%] -translate-x-1/2 -translate-y-1/2 w-[70%] aspect-square rounded-full bg-radial from-amber-200/30 via-red-500/15 to-transparent blur-2xl animate-core-breath pointer-events-none"
          />
          <ResilientPicture
            webpSrc={opening.assets.kvWebp}
            pngSrc={opening.assets.kvPng}
            alt="TEDx NEU 2026 Key Visual - Nhân vật triển lãm RẠN"
            pictureClassName="absolute inset-0 z-10 pointer-events-none block"
            className="w-full h-full object-contain pointer-events-none relative z-10"
          />
          <ResilientPicture
            webpSrc={opening.assets.flareWebp}
            pngSrc={opening.assets.flarePng}
            alt="Ánh sáng bùng nổ nhân vật RẠN"
            pictureClassName="absolute inset-0 z-20 pointer-events-none animate-core-breath block"
            className="w-full h-full object-contain mix-blend-screen pointer-events-none relative z-20"
          />
          <ResilientPicture
            webpSrc={opening.assets.kvHandsWebp}
            pngSrc={opening.assets.kvHandsPng}
            alt="Đôi tay che chở ánh sáng RẠN"
            pictureClassName="absolute inset-0 z-[25] pointer-events-none animate-hand-light-wrap block"
            className="w-full h-full object-contain pointer-events-none relative z-[25]"
          />
        </div>

        {/* LAYER 3: Foreground Selectable DOM Typography (Centered & Balanced Inward Column) */}
        <div className="w-full lg:w-[54%] xl:w-[52%] lg:mr-[2.5%] xl:mr-[4.5%] flex flex-col items-center text-center space-y-2 sm:space-y-2.5 lg:space-y-[clamp(8px,0.85cqw,16px)] order-1 lg:order-2">
          {/* PSD Header & Subheader */}
          <div className={`space-y-0.5 ${revealUp('reveal-delay-1')}`}>
            <p className="font-unbounded font-bold text-sm sm:text-base lg:text-[clamp(15px,1.25cqw,24px)] tracking-wider text-white uppercase drop-shadow">
              {lang === 'vi' ? opening.header : 'REGISTRATION OFFICIALLY OPEN'}
            </p>
            <h2 className="font-unbounded font-bold text-base sm:text-xl lg:text-[clamp(18px,1.55cqw,30px)] tracking-[0.22em] text-red-100 uppercase">
              {lang === 'vi' ? opening.subheader : 'EXHIBITION'}
            </h2>
          </div>

          {/* Giant 3D Title "RẠN" — Unclipped Vietnamese Diacritics with Crisp White-to-Red 3D Glow */}
          <div className={`relative flex flex-col items-center -my-[0.22em] ${revealScale('reveal-delay-2')}`}>
            <h1
              data-text={opening.title}
              className="hero-ran-3d font-unbounded font-black whitespace-nowrap text-[clamp(4.4rem,20cqw,6.5rem)] lg:text-[clamp(5.2rem,11.4cqw,13.6rem)] tracking-tight"
            >
              {opening.title}
            </h1>
          </div>

          {/* PSD Rectangle 3: Authentic Translucent Glassmorphism Event Metadata Pill (Centered box, left-aligned rows) */}
          <div className={`w-full max-w-[540px] mx-auto glass-psd-panel p-3.5 sm:p-4 lg:p-4 text-left space-y-1.5 transition-shadow hover:shadow-2xl ${revealUp('reveal-delay-3')}`}>
            <div className="flex items-start gap-2.5 text-xs sm:text-sm lg:text-[clamp(12px,0.92cqw,16px)] text-white font-manrope font-semibold">
              <Calendar className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
              <span>
                {lang === 'vi'
                  ? opening.info.time
                  : 'Time: 17:30 – 20:45, November 26, 2026'}
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-xs sm:text-sm lg:text-[clamp(12px,0.92cqw,16px)] text-white font-manrope font-semibold">
              <MapPin className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>
                {lang === 'vi'
                  ? opening.info.location
                  : 'Venue: Foyer outside Seminar Rooms B101–102, Basement B1, NEU'}
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-xs sm:text-sm lg:text-[clamp(12px,0.92cqw,16px)] text-[#F0DCC0] font-manrope font-bold">
              <Award className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                {lang === 'vi' ? opening.info.benefit : 'Benefit: 3 Youth Union points'}
              </span>
            </div>
          </div>

          {/* Tagline */}
          <p className={`max-w-[520px] mx-auto text-center text-xs sm:text-sm lg:text-[clamp(12px,0.88cqw,15px)] text-zinc-100 font-manrope leading-snug ${revealUp('reveal-delay-4')}`}>
            {lang === 'vi' ? EXHIBITION_DATA.meta.tagline : EXHIBITION_DATA.meta.taglineEn}
          </p>

          {/* Official Navigation Links (min-h-[44px]) */}
          <div className={`w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 ${revealUp('reveal-delay-4')}`}>
            <a
              href="#slide-02"
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/35 text-white font-manrope font-bold text-xs sm:text-sm lg:text-xs xl:text-sm flex items-center justify-center gap-2 transition-all"
            >
              <Compass className="w-4 h-4 text-[#F0DCC0] shrink-0" />
              <span>
                {lang === 'vi' ? 'Khám phá sơ đồ triển lãm' : 'Explore Exhibition Floor Plan'}
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Official TEDx NEU White Logo */}
      <div className="relative z-30 w-full max-w-7xl mx-auto flex flex-col items-center justify-center pt-1">
        <ResilientPicture
          webpSrc={opening.assets.logoWhiteWebp}
          pngSrc={opening.assets.logoWhitePng}
          alt="TEDx NEU Official White Logo"
          className="h-5 sm:h-6 lg:h-[clamp(22px,1.45cqw,28px)] w-auto block opacity-95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
        />
      </div>
    </section>
  );
}
