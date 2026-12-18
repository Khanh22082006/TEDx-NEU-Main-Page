import React, { useState, useEffect } from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide06GiaoRanh() {
  const { lang } = useLanguage();
  const { giaoRanh } = slidesContent;
  const { ref: sectionRef, isInView: isEmerged, shouldAnimate, reducedMotion } = useSlideEntrance({
    threshold: 0.14,
    rootMargin: '50px 0px 50px 0px',
    phaseMode: 'phase-2',
  });
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    onResize();
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <section
      ref={sectionRef}
      id="slide-06"
      data-section="slide-06"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame psd-slide-8-9 scroll-mt-28 overflow-x-clip overflow-y-visible lg:overflow-hidden bg-gradient-to-b from-[#e12d25] via-[#2b4a8f] to-[#283d89] flex flex-col lg:block"
    >
      {/* TOP VIEWPORT (Mobile stacks cleanly above illustration; Desktop >= 1024px overlays PSD top 4%..20%) */}
      <div
        className={`relative z-30 w-full bg-[#e12d25] lg:bg-transparent px-3 pt-4 pb-3 sm:px-6 sm:pt-5 lg:p-0 lg:absolute lg:top-[4.1%] lg:left-[5.05%] lg:w-[89.9%] ${
          shouldAnimate ? 'slide-reveal-up reveal-delay-1' : isEmerged ? '' : 'slide-reveal-idle'
        }`}
      >
        <div className="glass-psd-panel glass-psd-panel-lg w-full p-4 sm:p-5 lg:p-[2.2cqw_3.2cqw] flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-5 lg:gap-[3cqw]">
          <div className="shrink-0 text-center flex flex-col items-center justify-center lg:min-w-[24cqw]">
            <div className="font-unbounded font-black text-xl sm:text-2xl lg:text-[clamp(18px,3.1cqw,60px)] text-3d-red uppercase leading-tight tracking-wide">
              {lang === 'en' && giaoRanh.badgeLine1En ? giaoRanh.badgeLine1En : giaoRanh.badgeLine1}
            </div>
            <div className="font-unbounded font-black text-xl sm:text-2xl lg:text-[clamp(18px,3.1cqw,60px)] text-white uppercase leading-tight tracking-wide drop-shadow-[0_2px_12px_rgba(255,255,255,0.45)]">
              {giaoRanh.badgeLine2}
            </div>
            <span className="sr-only">{giaoRanh.badge}</span>
          </div>
          <div className="flex-1 text-center md:text-left">
            <p className="font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,2.05cqw,39px)] text-white leading-relaxed drop-shadow-sm">
              {lang === 'en' && giaoRanh.openingEn ? giaoRanh.openingEn : giaoRanh.opening}
            </p>
          </div>
        </div>
      </div>

      {/* ILLUSTRATED 8:9 WORLD STAGE (1920x2160 spotless static waves plate + 5 separated transparent elements + virtual waterflow) */}
      <div className="relative w-full aspect-[1920/2160] lg:absolute lg:inset-0 lg:aspect-auto lg:h-full overflow-hidden">
        {/* LAYER 1: 100% Spotless AI-Reconstructed 1920x2160 PSD Artboard 5 Plate (Static waves, zero leftover fins/cranes/text) */}
        <ResilientPicture
          webpSrc={giaoRanh.assets.bgSpotlessWebp}
          pngSrc={giaoRanh.assets.bgSpotlessPng}
          alt="Thế giới đảo ngược Giao Ranh - Cá bay giữa trời xanh và chim lặn dưới đại dương"
          pictureClassName="absolute inset-0 z-0 pointer-events-none block"
          className="w-full h-full object-fill pointer-events-none"
        />

        {/* Breathing Sunset Corona Glow above Horizon (GPU transform & opacity only) */}
        <div
          aria-hidden="true"
          className="absolute top-[34%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[48cqw] max-w-[780px] aspect-square rounded-full animate-sun-corona pointer-events-none z-[1]"
          style={{
            background: 'radial-gradient(circle, rgba(251,191,36,0.28) 0%, rgba(249,115,22,0.12) 45%, transparent 72%)',
          }}
        />

        {/* Subtle Sunset Wind Ribbons Gliding Behind Cranes (Top-Right GPU Loop 60fps) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 180"
          fill="none"
          className="absolute top-[13%] right-[2%] w-[34cqw] max-w-[620px] h-auto pointer-events-none z-[4] animate-wind-stream"
          style={{ mixBlendMode: 'screen' }}
        >
          <defs>
            <linearGradient id="s06CraneWind" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0" />
              <stop offset="45%" stopColor="#fed7aa" stopOpacity="0.40" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 20,70 C 140,42 260,82 405,36" stroke="url(#s06CraneWind)" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 70,132 C 185,104 295,138 415,102" stroke="url(#s06CraneWind)" strokeWidth="1.8" strokeLinecap="round" opacity="0.72" />
        </svg>

        {/* LAYER 2: 2 Separated Transparent White Cranes — Exact PSD Coordinates + Gentle In-Place Phase-Offset Hover */}
        {giaoRanh.assets.cranes.map((crane) => (
          <ResilientPicture
            key={crane.id}
            ariaHidden="true"
            data-slide06-element={crane.id}
            style={crane.style}
            pictureClassName={`absolute z-[6] pointer-events-none select-none block ${reducedMotion ? '' : crane.animClass}`}
            webpSrc={crane.webp}
            pngSrc={crane.png}
            alt={crane.alt}
            className="w-full h-full object-fill block pointer-events-none"
          />
        ))}

        {/* Subtle Flying Fish Ocean Specular Glint (Bottom-Left GPU Loop 60fps) */}
        <div
          aria-hidden="true"
          className="absolute top-[74%] left-[14%] w-[32cqw] max-w-[520px] aspect-square rounded-full animate-core-breath pointer-events-none z-[1]"
          style={{
            background: 'radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(14,165,233,0.08) 48%, transparent 72%)',
          }}
        />

        {/* MIDDLE HORIZON: Single-Layer Selectable DOM Heading GIAO RANH (z-10, visible glyph bottom dipping directly onto 53.2%-53.8% blue water & first wave crest) */}
        <div
          className={`absolute top-[55.0%] left-1/2 -translate-x-1/2 -translate-y-full w-full px-2 sm:px-4 text-center z-10 select-text pointer-events-auto ${
            reducedMotion
              ? ''
              : isEmerged
              ? isDesktop
                ? 'slide06-text-emerge-desktop'
                : 'slide06-text-shift-mobile'
              : 'opacity-95'
          }`}
        >
          <h2
            tabIndex={0}
            className="inline-block font-unbounded font-black uppercase tracking-[0.04em] text-[clamp(26px,7.5cqw,146px)] text-3d-giao-ranh"
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, #000 0%, #000 68%, rgba(0,0,0,0.62) 78%, rgba(0,0,0,0.16) 87%, transparent 94%)',
              maskImage:
                'linear-gradient(to bottom, #000 0%, #000 68%, rgba(0,0,0,0.62) 78%, rgba(0,0,0,0.16) 87%, transparent 94%)',
            }}
          >
            {giaoRanh.title}
          </h2>
        </div>

        {/* Soft Horizon Light Caustic Blend Behind GIAO RANH Baseline */}
        <div
          aria-hidden="true"
          className="absolute top-[50.4%] left-1/2 -translate-x-1/2 w-[92cqw] h-[6cqw] rounded-full animate-water-caustic pointer-events-none z-[5]"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(254,215,170,0.22) 0%, rgba(125,211,252,0.14) 45%, transparent 75%)',
          }}
        />

        {/* LAYER: Ethereal Horizon Mist Veil (Màn mờ ảo sương nước bồng bềnh ranh giới trời và biển) */}
        <div
          aria-hidden="true"
          className="absolute top-[47.2%] left-0 w-full h-[14cqw] pointer-events-none z-[21] animate-ethereal-mist"
          style={{
            background: 'linear-gradient(180deg, rgba(254, 215, 170, 0.10) 0%, rgba(186, 230, 253, 0.24) 42%, rgba(147, 197, 253, 0.16) 78%, transparent 100%)',
            filter: 'blur(16px)',
            mixBlendMode: 'screen',
          }}
        />

        {/* LAYER: Self-Created Water Surface Light & Wavelets Overlay (100% original wave untouched underneath) */}
        <div
          aria-hidden="true"
          className="absolute top-[49.5%] left-0 w-full h-[50.5%] pointer-events-none z-[22] overflow-hidden"
        >
          {/* Self-Created Sunlit Water Reflection Shimmer Column directly below the setting sun */}
          <svg
            className="absolute top-[1.5%] left-1/2 -translate-x-1/2 w-[48cqw] h-[28%] animate-sun-water-shimmer pointer-events-none"
            viewBox="0 0 600 180"
            fill="none"
            preserveAspectRatio="none"
            style={{ mixBlendMode: 'screen' }}
          >
            <defs>
              <linearGradient id="sunWaterGlint" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#fed7aa" stopOpacity="0" />
                <stop offset="30%" stopColor="#fef08a" stopOpacity="0.34" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="0.48" />
                <stop offset="70%" stopColor="#fef08a" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#fed7aa" stopOpacity="0" />
              </linearGradient>
              <filter id="sunGlintBlur" x="-15%" y="-30%" width="130%" height="160%">
                <feGaussianBlur stdDeviation="3.5" />
              </filter>
            </defs>
            <ellipse cx="300" cy="24" rx="220" ry="6" fill="url(#sunWaterGlint)" filter="url(#sunGlintBlur)" />
            <ellipse cx="295" cy="54" rx="185" ry="5" fill="url(#sunWaterGlint)" filter="url(#sunGlintBlur)" opacity="0.88" />
            <ellipse cx="308" cy="86" rx="150" ry="4.5" fill="url(#sunWaterGlint)" filter="url(#sunGlintBlur)" opacity="0.72" />
            <ellipse cx="292" cy="118" rx="115" ry="4" fill="url(#sunWaterGlint)" filter="url(#sunGlintBlur)" opacity="0.56" />
            <ellipse cx="304" cy="148" rx="82" ry="3.5" fill="url(#sunWaterGlint)" filter="url(#sunGlintBlur)" opacity="0.42" />
          </svg>

          {/* Self-Created Soft Surface Wavelets (Mượt, trong suốt, không viền cứng) */}
          <svg
            className="absolute top-[2%] left-[-3%] w-[106%] h-[46%] animate-water-wavelet pointer-events-none"
            viewBox="0 0 1200 320"
            fill="none"
            preserveAspectRatio="none"
            style={{ mixBlendMode: 'screen' }}
          >
            <defs>
              <linearGradient id="surfaceWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#bae6fd" stopOpacity="0" />
                <stop offset="25%" stopColor="#e0f2fe" stopOpacity="0.30" />
                <stop offset="52%" stopColor="#fef9c3" stopOpacity="0.36" />
                <stop offset="78%" stopColor="#7dd3fc" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M 40,42 Q 220,28 400,44 T 780,40 T 1160,44" stroke="url(#surfaceWaveGrad)" strokeWidth="2.8" strokeLinecap="round" opacity="0.8" />
            <path d="M 90,94 Q 300,78 520,96 T 920,90 T 1140,98" stroke="url(#surfaceWaveGrad)" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
            <path d="M 150,152 Q 360,138 610,154 T 1050,148" stroke="url(#surfaceWaveGrad)" strokeWidth="2.2" strokeLinecap="round" opacity="0.52" />
            <path d="M 220,218 Q 480,204 720,222 T 1120,214" stroke="url(#surfaceWaveGrad)" strokeWidth="2.0" strokeLinecap="round" opacity="0.42" />
          </svg>

          {/* Stream Layer 1: Warm amber & sky-blue caustics reflection gliding near horizon */}
          <svg
            className="absolute top-0 left-[-4%] w-[108%] h-[42%] animate-caustic-stream-1 pointer-events-none"
            viewBox="0 0 1200 300"
            fill="none"
            preserveAspectRatio="none"
            style={{ mixBlendMode: 'screen' }}
          >
            <defs>
              <linearGradient id="streamGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0" />
                <stop offset="22%" stopColor="#bae6fd" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#fef08a" stopOpacity="0.32" />
                <stop offset="78%" stopColor="#7dd3fc" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
              </linearGradient>
              <filter id="glowBlur1" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path
              d="M 0,55 C 240,25 460,85 700,45 C 940,15 1090,65 1200,40"
              stroke="url(#streamGrad1)"
              strokeWidth="3.5"
              strokeLinecap="round"
              filter="url(#glowBlur1)"
              opacity="0.8"
            />
            <path
              d="M -40,105 C 210,80 510,135 760,95 C 1010,55 1140,115 1240,85"
              stroke="url(#streamGrad1)"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.6"
            />
            <path
              d="M 60,165 C 310,135 610,195 860,145 C 1040,105 1170,155 1240,135"
              stroke="url(#streamGrad1)"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.45"
            />
          </svg>

          {/* Stream Layer 2: Deep blue-cyan luminous ocean currents flowing gently across mid-deep water */}
          <svg
            className="absolute top-[26%] left-[-4%] w-[108%] h-[62%] animate-caustic-stream-2 pointer-events-none"
            viewBox="0 0 1200 450"
            fill="none"
            preserveAspectRatio="none"
            style={{ mixBlendMode: 'screen' }}
          >
            <defs>
              <linearGradient id="streamGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="28%" stopColor="#7dd3fc" stopOpacity="0.30" />
                <stop offset="58%" stopColor="#e0f2fe" stopOpacity="0.36" />
                <stop offset="84%" stopColor="#38bdf8" stopOpacity="0.20" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
              </linearGradient>
              <filter id="glowBlur2" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="7" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path
              d="M -20,115 C 290,175 560,85 830,155 C 1030,205 1140,125 1220,145"
              stroke="url(#streamGrad2)"
              strokeWidth="3.6"
              strokeLinecap="round"
              filter="url(#glowBlur2)"
              opacity="0.75"
            />
            <path
              d="M 30,215 C 330,155 630,255 910,185 C 1090,135 1180,215 1240,175"
              stroke="url(#streamGrad2)"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M -10,325 C 270,375 590,285 860,345 C 1060,395 1160,315 1230,335"
              stroke="url(#streamGrad2)"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.45"
            />
          </svg>

          {/* Layer 3: Soft ambient caustic pools & specular water shimmer */}
          <div
            className="absolute top-[6%] left-[16%] w-[68cqw] h-[8cqw] rounded-full animate-water-caustic pointer-events-none"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(254, 240, 138, 0.22) 0%, rgba(125, 211, 252, 0.16) 48%, transparent 75%)',
              mixBlendMode: 'screen',
            }}
          />
          <div
            className="absolute top-[40%] right-[10%] w-[52cqw] h-[10cqw] rounded-full animate-water-glimmer pointer-events-none"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(186, 230, 253, 0.20) 0%, rgba(56, 189, 248, 0.10) 52%, transparent 80%)',
              mixBlendMode: 'screen',
            }}
          />
        </div>
        {/* Subtle Fish Ocean Specular Wake Sparkles (Gentle Ocean Glints under Fish Wings) */}
        <div
          aria-hidden="true"
          className="absolute top-[59%] left-[4%] w-[18cqw] h-[4.5cqw] rounded-full pointer-events-none z-[23] animate-fish-wake"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(186,230,253,0.34) 0%, rgba(56,189,248,0.12) 55%, transparent 80%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute top-[73%] left-[21%] w-[24cqw] h-[5.5cqw] rounded-full pointer-events-none z-[23] animate-fish-wake"
          style={{
            animationDelay: '1.6s',
            background: 'radial-gradient(ellipse at center, rgba(186,230,253,0.30) 0%, rgba(56,189,248,0.10) 55%, transparent 80%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* LAYER 2.8: Authentic PSD Ocean Water-Reflection Shadows Beneath Cranes (Synced Rippled Reflection Motion) */}
        {(giaoRanh.assets.craneShadows || []).map((shadow) => (
          <ResilientPicture
            key={shadow.id}
            ariaHidden="true"
            data-slide06-element={shadow.id}
            style={shadow.style}
            pictureClassName={`absolute z-[23] pointer-events-none select-none block ${reducedMotion ? '' : shadow.animClass}`}
            webpSrc={shadow.webp}
            pngSrc={shadow.png}
            alt={shadow.alt}
            className="w-full h-full object-fill block pointer-events-none"
          />
        ))}

        {/* LAYER 2.9: Authentic PSD Water-Reflection Shadows Beneath Flying Fish (Synced Damped Ripple Motion) */}
        {(giaoRanh.assets.fishShadows || []).map((shadow) => (
          <ResilientPicture
            key={shadow.id}
            ariaHidden="true"
            data-slide06-element={shadow.id}
            style={shadow.style}
            pictureClassName={`absolute z-[23] pointer-events-none select-none block ${reducedMotion ? '' : shadow.animClass}`}
            webpSrc={shadow.webp}
            pngSrc={shadow.png}
            alt={shadow.alt}
            className="w-full h-full object-fill block pointer-events-none"
          />
        ))}

        {/* LAYER 3: 3 Separated Transparent Flying Fish — Exact PSD Coordinates + Gentle In-Place Phase-Offset Hover */}
        {giaoRanh.assets.flyingFish.map((fish) => (
          <ResilientPicture
            key={fish.id}
            ariaHidden="true"
            data-slide06-element={fish.id}
            style={fish.style}
            pictureClassName={`absolute z-[24] pointer-events-none select-none block ${reducedMotion ? '' : fish.animClass}`}
            webpSrc={fish.webp}
            pngSrc={fish.png}
            alt={fish.alt}
            className="w-full h-full object-fill block pointer-events-none"
          />
        ))}
      </div>

      {/* LOWER RIGHT OCEAN REALM: Boxless Curatorial Narrative (Mobile stacks below artwork; Desktop overlays PSD bottom-right) */}
      <div
        className={`relative z-30 w-full bg-[#283d89] lg:bg-transparent px-4 pt-2 pb-6 sm:px-6 sm:pb-8 lg:p-0 lg:absolute lg:bottom-[5.2%] lg:right-[5.2%] lg:w-[49cqw] select-text pointer-events-auto ${
          shouldAnimate ? 'slide-reveal-up reveal-delay-3' : isEmerged ? '' : 'slide-reveal-idle'
        }`}
      >
        <div className="w-full text-left">
          {(lang === 'en' && giaoRanh.narrativeEn ? giaoRanh.narrativeEn : giaoRanh.narrative).map((paragraph, idx) => (
            <p
              key={idx}
              className="font-manrope font-medium text-xs sm:text-sm lg:text-[clamp(12px,1.88cqw,36px)] text-white leading-[1.52] drop-shadow-[0_2px_10px_rgba(12,24,68,0.65)]"
            >
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
