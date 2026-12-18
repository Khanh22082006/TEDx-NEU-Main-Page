import React from 'react';
import { slidesContent } from '../../data/slidesContent';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

export default function Slide09Phase3Details() {
  const { lang } = useLanguage();
  const { phase3Details } = slidesContent;
  const { chieuTu, anaglyphCards, nhanRang } = phase3Details;
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.08,
    phaseMode: 'phase-3',
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealRule = shouldAnimate ? 'slide-reveal-rule reveal-delay-2' : isInView ? '' : 'opacity-20';

  return (
    <section
      ref={sectionRef}
      id="slide-09"
      data-section="slide-09"
      style={{ containerType: 'inline-size' }}
      className="relative w-full psd-slide-frame psd-slide-1920-2700 scroll-mt-28 py-6 sm:py-8 lg:py-[3.6cqw] px-4 sm:px-6 lg:px-[2.6cqw] overflow-x-clip overflow-y-visible lg:overflow-hidden bg-[#281D20] flex flex-col justify-between gap-4 sm:gap-6 lg:gap-[1.6cqw]"
    >
      {/* LAYER 1: Clean 1920x2700 Tall Background Plate */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <ResilientPicture
          webpSrc={phase3Details.assets.bgWebp}
          pngSrc={phase3Details.assets.bgPng}
          alt="Nền không gian Giai đoạn 03: Chiếu Tự và Nhãn Rạng"
          pictureClassName="w-full h-full block"
          className="w-full h-full object-cover object-center"
        />
      </div>

      {/* LAYER 2: Ambient Floating Ghost Badges matching PSD */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        {phase3Details.assets.ghosts.map((ghost, idx) => (
          <ResilientPicture
            key={idx}
            webpSrc={ghost.src}
            pngSrc={ghost.fallback || ghost.src.replace(/\.webp(\?|$)/i, '.png$1')}
            alt={ghost.alt}
            pictureClassName="contents"
            className={`absolute floating-badge object-contain ${ghost.className}`}
          />
        ))}
      </div>

      {/* LAYER 3: Foreground Verbatim Narratives & 2 Authentic Dashed PSD Frames */}
      <div className="relative z-10 w-full max-w-[1780px] lg:max-w-[94cqw] xl:max-w-[1780px] mx-auto flex-1 flex flex-col justify-between gap-5 lg:gap-[2.2cqw]">
        {/* ===================================================================
            PART 1: CHIẾU TỰ (BOXLESS NARRATIVE OVER CRIMSON BACKDROP)
        =================================================================== */}
        <div id="chieu-tu" className="scroll-mt-24 space-y-3 lg:space-y-[1.1cqw] max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto w-full">
          <div className="text-center max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto space-y-2 lg:space-y-[0.75cqw]">
            <h2 className={`font-unbounded font-bold text-4xl sm:text-5xl lg:text-[clamp(32px,4.5cqw,88px)] tracking-tight text-3d-red uppercase ${revealScale('reveal-delay-1')}`}>
              {chieuTu.title}
            </h2>

            <blockquote className={`font-manrope font-semibold text-sm sm:text-base lg:text-[clamp(14px,1.48cqw,29px)] text-[#FCE7F3] italic leading-snug px-2 max-w-5xl lg:max-w-[82cqw] mx-auto ${revealUp('reveal-delay-2')}`}>
              {lang === 'en' && chieuTu.quoteEn ? chieuTu.quoteEn : chieuTu.quote}
            </blockquote>

            <hr className={`w-full max-w-[1117px] lg:max-w-[58.2cqw] mx-auto border-t border-white/60 my-2 lg:my-[0.7cqw] ${revealRule}`} />
          </div>

          {/* 3 Verbatim Boxless Narrative Paragraphs for Chiếu Tự */}
          <div className={`max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto space-y-2.5 lg:space-y-[0.95cqw] font-manrope font-medium text-sm sm:text-base lg:text-[clamp(13.5px,1.42cqw,27.5px)] text-zinc-100 leading-relaxed lg:leading-[1.52] text-justify lg:text-left ${revealUp('reveal-delay-2')}`}>
            {(lang === 'en' && chieuTu.paragraphsEn ? chieuTu.paragraphsEn : chieuTu.paragraphs).map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </div>

        {/* ===================================================================
            PART 2: TWO DASHED WHITE PSD FRAMES (LEFT = SOI CHỮ, RIGHT = RẠN G)
            Proportional PSD Artboard 8 frames (674 / 2700 ≈ 25% of slide height)
        =================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-[1.4cqw] items-stretch max-w-[1780px] mx-auto w-full my-2 lg:my-[0.5cqw]">
          {/* LEFT DASHED FRAME: SOI CHỮ — 3 Authentic #080507 Cards with Interleaved Dual-Color Typography */}
          <div className="lg:col-span-7 psd-dashed-frame relative overflow-visible px-6 sm:px-10 lg:px-[3cqw] py-5 sm:py-6 lg:py-[1.4cqw] flex flex-col justify-center gap-4 lg:gap-[1cqw] border-2 border-dashed border-white/60 rounded-3xl shadow-xl bg-black/30">
            {/* 3 Verbatim #080507 Cards with authentic badges breaking out of cards and overlapping the outer dashed border */}
            <div className="space-y-4 lg:space-y-[1cqw] flex flex-col justify-center">
              {anaglyphCards.map((card) => {
                const hasLeftBadge = card.badges.length > 1;
                const leftBadge = hasLeftBadge ? card.badges[0] : null;
                const rightBadge = hasLeftBadge ? card.badges[1] : card.badges[0];

                return (
                  <div
                    key={card.id}
                    data-card={card.id}
                    data-testid="anaglyph-card"
                    className={`anaglyph-decoder-card relative rounded-2xl overflow-visible border border-white/25 bg-[#080507] shadow-2xl flex items-center transition-transform duration-300 hover:scale-[1.01] ${revealUp(
                      card.id === 1 ? 'reveal-delay-2' : card.id === 2 ? 'reveal-delay-3' : 'reveal-delay-4'
                    )} ${
                      card.id === 1
                        ? 'min-h-[145px] sm:min-h-[160px] lg:min-h-[9.2cqw] xl:min-h-[185px]'
                        : card.id === 2
                        ? 'min-h-[125px] sm:min-h-[135px] lg:min-h-[7.6cqw] xl:min-h-[150px]'
                        : 'min-h-[140px] sm:min-h-[155px] lg:min-h-[8.8cqw] xl:min-h-[175px]'
                    } ${
                      card.id === 3
                        ? 'pl-7 sm:pl-9 lg:pl-[2.4cqw] pr-[60px] sm:pr-20 lg:pr-[clamp(62px,6.1cqw,112px)] py-3 sm:py-4 lg:py-[0.9cqw]'
                        : 'pl-9 sm:pl-12 lg:pl-[3.2cqw] pr-12 sm:pr-16 lg:pr-[clamp(52px,5.1cqw,96px)] py-3 sm:py-4 lg:py-[0.9cqw]'
                    }`}
                  >
                    {/* Soft Edge-Localized Chromatic Dispersion (Calm peripheral bokeh glow — avoids sweeping bars across dense dual-color copy) */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none z-[5]"
                    >
                      <div
                        className="absolute -top-8 -left-8 w-44 h-44 rounded-full blur-2xl animate-prism-aurora"
                        style={{
                          animationDelay: `${(card.id - 1) * 1.8}s`,
                          background:
                            card.id === 1
                              ? 'radial-gradient(circle, rgba(235,0,40,0.18) 0%, transparent 68%)'
                              : card.id === 2
                              ? 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, transparent 68%)'
                              : 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, transparent 68%)',
                          mixBlendMode: 'screen',
                        }}
                      />
                      <div
                        className="absolute -bottom-8 -right-8 w-48 h-48 rounded-full blur-2xl animate-prism-aurora"
                        style={{
                          animationDelay: `${(card.id - 1) * 1.8 + 2.7}s`,
                          background:
                            card.id === 1
                              ? 'radial-gradient(circle, rgba(52,211,153,0.16) 0%, transparent 68%)'
                              : card.id === 2
                              ? 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, transparent 68%)'
                              : 'radial-gradient(circle, rgba(250,204,21,0.16) 0%, transparent 68%)',
                          mixBlendMode: 'screen',
                        }}
                      />
                    </div>
                    {/* Left floating badge sprite: overlaps left card edge & touches dashed frame */}
                    {leftBadge && (
                      <ResilientPicture
                        webpSrc={leftBadge.src}
                        pngSrc={leftBadge.fallback}
                        alt={leftBadge.alt}
                        pictureClassName={`absolute z-20 pointer-events-none drop-shadow-[0_6px_20px_rgba(0,0,0,0.7)] block ${
                          card.id === 1
                            ? '-left-6 sm:-left-8 lg:left-[max(-36px,-1.9cqw)] -bottom-2 sm:-bottom-1 animate-badge-float-1'
                            : '-left-5 sm:-left-7 lg:left-[max(-32px,-1.7cqw)] top-1/2 -translate-y-1/2 animate-badge-float-2'
                        }`}
                        className={`${
                          card.id === 2
                            ? 'h-18 sm:h-22 lg:h-[5.2cqw] lg:max-h-[110px]'
                            : 'h-16 sm:h-20 lg:h-[4.6cqw] lg:max-h-[96px]'
                        } w-auto object-contain filter drop-shadow-lg`}
                      />
                    )}

                    {/* Interleaved Dual-Color Typography (Lẫn lộn như thiết kế gốc Photoshop) */}
                    <div className="flex-1 font-manrope text-xs sm:text-sm lg:text-[clamp(11px,0.92cqw,15px)] leading-relaxed lg:leading-[1.48] text-left select-text relative z-10 font-bold">
                      {/* Accessible Full Readable Sentences for Screen Readers */}
                      <span className="sr-only">
                        {card.streamA.text} {card.streamB.text}
                      </span>

                      {card.id === 1 && (
                        <p className="font-bold tracking-tight" aria-hidden="true">
                          <span className="text-[#EB0028]">ĐỪNG ĐỂ </span>
                          <span className="text-[#34D399]">ĐỪNG CỐ </span>
                          <span className="text-[#EB0028]">CUỘC SỐNG </span>
                          <span className="text-[#34D399]">TRỞ THÀNH QUÂN BÀI </span>
                          <span className="text-[#EB0028]">TRỞ THÀNH MỘT BÀN CỜ </span>
                          <span className="text-[#34D399]">MẠNH NHẤT TRONG MỌI CUỘC CHƠI </span>
                          <span className="text-[#EB0028]">CHỈ CÓ THẮNG VÀ THUA. HÃY HỌC CÁCH NHÌN XA </span>
                          <span className="text-[#34D399]">HÃY TÌM KIẾM MÔI TRƯỜNG </span>
                          <span className="text-[#EB0028]">HƠN NHỮNG RANH GIỚI ĐỐI LẬP, </span>
                          <span className="text-[#34D399]">VÀ HỆ QUY CHIẾU PHÙ HỢP </span>
                          <span className="text-[#EB0028]">BỞI GIÁ TRỊ CỦA MỘT HÀNH TRÌNH KHÔNG CHỈ NẰM Ở VIỆC </span>
                          <span className="text-[#34D399]">ĐỂ GIÁ TRỊ CỦA MÌNH </span>
                          <span className="text-[#EB0028]">AI LÀ NGƯỜI CHIẾN THẮNG </span>
                          <span className="text-[#34D399]">ĐƯỢC NHÌN NHẬN ĐÚNG ĐẮN HƠN.</span>
                        </p>
                      )}

                      {card.id === 2 && (
                        <p className="font-bold tracking-tight" aria-hidden="true">
                          <span className="text-[#F59E0B]">HÃY ĐỦ CAN ĐẢM </span>
                          <span className="text-[#38BDF8]">SỰ HOÀN THIỆN </span>
                          <span className="text-[#F59E0B]">ĐỂ NHẤN NÚT DỪNG </span>
                          <span className="text-[#38BDF8]">KHÔNG ĐẾN TỪ MỘT TRANG GIẤY </span>
                          <span className="text-[#F59E0B]">KHI CẦN THIẾT </span>
                          <span className="text-[#38BDF8]">KHÔNG TÌ VẾT. </span>
                          <span className="text-[#F59E0B]">ĐÔI KHI, MỘT KHOẢNG LẶNG </span>
                          <span className="text-[#38BDF8]">MÀ TỪ CÁCH BẠN GẠCH ĐI </span>
                          <span className="text-[#F59E0B]">CẦN THIẾT CÒN GIÁ TRỊ </span>
                          <span className="text-[#38BDF8]">NÉT CHỮ SAI </span>
                          <span className="text-[#F59E0B]">HƠN VIỆC TIẾP TỤC LẶP LẠI </span>
                          <span className="text-[#38BDF8]">VÀ ĐIỀM TĨNH VIẾT LẠI </span>
                          <span className="text-[#F59E0B]">MỘT GIAI ĐIỆU ĐÃ MÉO MÓ </span>
                          <span className="text-[#38BDF8]">NHỮNG DÒNG MỚI RÀNH MẠCH HƠN.</span>
                        </p>
                      )}

                      {card.id === 3 && (
                        <p className="font-bold tracking-tight" aria-hidden="true">
                          <span className="text-[#38BDF8]">SỰ HOÀN THIỆN </span>
                          <span className="text-[#FACC15]">ĐỪNG ĐỂ </span>
                          <span className="text-[#38BDF8]">KHÔNG ĐẾN TỪ MỘT TRANG GIẤY </span>
                          <span className="text-[#FACC15]">MỘT KHIẾM KHUYẾT NHỎ </span>
                          <span className="text-[#38BDF8]">KHÔNG TÌ VẾT </span>
                          <span className="text-[#FACC15]">PHỦ NHẬN GIÁ TRỊ CỦA CẢ HÀNH TRÌNH </span>
                          <span className="text-[#38BDF8]">MÀ TỪ CÁCH BẠN GẠCH ĐI. </span>
                          <span className="text-[#FACC15]">MỘT VẾT XƯỚC </span>
                          <span className="text-[#38BDF8]">NÉT CHỮ SAI </span>
                          <span className="text-[#FACC15]">CÓ THỂ LÀM GIÁN ĐOẠN GIAI ĐIỆU, </span>
                          <span className="text-[#38BDF8]">VÀ ĐIỀM TĨNH VIẾT LẠI </span>
                          <span className="text-[#FACC15]">NHƯNG KHÔNG THỂ XÓA ĐI </span>
                          <span className="text-[#38BDF8]">NHỮNG DÒNG MỚI RÀNH MẠCH HƠN </span>
                          <span className="text-[#FACC15]">TOÀN BỘ BẢN NHẠC.</span>
                        </p>
                      )}
                    </div>

                    {/* Right floating badge sprite: overlaps right card edge & touches dashed frame */}
                    {rightBadge && (
                      <ResilientPicture
                        webpSrc={rightBadge.src}
                        pngSrc={rightBadge.fallback}
                        alt={rightBadge.alt}
                        pictureClassName={`absolute z-20 pointer-events-none drop-shadow-[0_6px_20px_rgba(0,0,0,0.7)] block ${
                          card.id === 3
                            ? '-right-6 sm:-right-8 lg:right-[max(-40px,-2.1cqw)] -bottom-3 sm:-bottom-4 animate-badge-float-3'
                            : card.id === 2
                            ? '-right-6 sm:-right-8 lg:right-[max(-40px,-2.1cqw)] top-1/2 -translate-y-1/2 animate-badge-float-1'
                            : '-right-6 sm:-right-8 lg:right-[max(-40px,-2.1cqw)] bottom-0.5 sm:bottom-1 animate-badge-float-2'
                        }`}
                        className={`${
                          card.id === 3
                            ? 'h-14 sm:h-20 lg:h-[5.4cqw] lg:max-h-[104px]'
                            : card.id === 2
                            ? 'h-12 sm:h-[60px] lg:h-[4.2cqw] lg:max-h-[80px]'
                            : 'h-12 sm:h-16 lg:h-[4.6cqw] lg:max-h-[88px]'
                        } w-auto object-contain filter drop-shadow-lg`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT DASHED FRAME: Horizontal RẠN + atmospheric cast-shadow G matching Master PSD */}
          <div className={`lg:col-span-5 psd-dashed-frame relative overflow-hidden p-6 sm:p-8 lg:p-[2.2cqw] flex items-center justify-center border-2 border-dashed border-white/60 rounded-3xl shadow-xl min-h-[240px] lg:min-h-[12.5cqw] bg-black/30 ${revealScale('reveal-delay-3')}`}>
            {/* Soft Dispersive Crimson-Peach Optical Mist (No hard diagonal beam edges) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none animate-prism-aurora"
              style={{
                background: 'radial-gradient(ellipse 68% 58% at 44% 52%, rgba(244,63,94,0.16) 0%, rgba(255,228,230,0.08) 38%, transparent 66%)',
                mixBlendMode: 'screen',
              }}
            />
            <div
              data-testid="ran-g-artwork"
              className="relative w-full py-6 lg:py-[1.2cqw] flex flex-row items-center justify-center gap-2 sm:gap-3 select-none overflow-visible"
            >
              {/* Living Crimson Light Aura */}
              <div
                aria-hidden="true"
                className="absolute inset-0 m-auto w-[80%] h-[70%] bg-radial from-rose-500/20 via-red-900/10 to-transparent blur-2xl animate-core-breath pointer-events-none"
              />
              {/* RẠN — deep crimson-to-pink-white 3D metallic gradient with pure exterior glow & soft drop shadow (zero internal stroke seams & full diacritics buffer) */}
              <span
                data-testid="ran-g-physical"
                className="inline-block font-unbounded font-black text-6xl sm:text-7xl lg:text-[clamp(48px,6.2cqw,120px)] tracking-tight uppercase overflow-visible animate-shimmer-ran"
                style={{
                  display: 'inline-block',
                  lineHeight: 1.25,
                  paddingTop: '0.2em',
                  paddingBottom: '0.35em',
                  overflow: 'visible',
                  background: 'linear-gradient(180deg, #BE000E 0%, #E21B28 42%, #F6949B 76%, #FFEEEE 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                  filter: 'drop-shadow(0 0 14px rgba(255,185,195,0.45)) drop-shadow(0 12px 22px rgba(15,0,4,0.75))',
                }}
              >
                RẠN
              </span>

              {/* G — top-aligned translucent dark-crimson atmospheric cast shadow to the right of RẠN (zero clipping box) */}
              <span
                data-testid="ran-g-shadow"
                aria-hidden="true"
                className="inline-block font-unbounded font-black text-6xl sm:text-7xl lg:text-[clamp(48px,6.2cqw,120px)] tracking-tight uppercase pointer-events-none overflow-visible"
                style={{
                  display: 'inline-block',
                  lineHeight: 1.25,
                  paddingTop: '0.2em',
                  paddingBottom: '0.35em',
                  overflow: 'visible',
                  color: 'rgba(38, 2, 8, 0.65)',
                  mixBlendMode: 'multiply',
                  filter: 'drop-shadow(0 6px 14px rgba(18, 0, 4, 0.45))',
                }}
              >
                G
              </span>

              <span className="sr-only">RẠN + G = RẠNG (GRACE)</span>
            </div>
          </div>
        </div>

        {/* ===================================================================
            PART 3: NHÃN RẠNG (BOXLESS NARRATIVE OVER BURGUNDY BACKDROP — Scaled cleanly to fill full height)
        =================================================================== */}
        <div id="nhan-rang" className="scroll-mt-24 space-y-3 lg:space-y-[1.2cqw] max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto w-full pt-3 lg:pt-[1.2cqw] pb-1 lg:pb-[1.2cqw]">
          <div className="text-center max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto space-y-2 lg:space-y-[0.8cqw]">
            <h2 className={`font-unbounded font-bold text-4xl sm:text-5xl lg:text-[clamp(34px,4.8cqw,94px)] tracking-tight text-3d-red uppercase ${revealScale('reveal-delay-3')}`}>
              {nhanRang.title}
            </h2>

            <blockquote className={`font-manrope font-semibold text-sm sm:text-base lg:text-[clamp(14px,1.52cqw,30px)] text-[#FCE7F3] italic leading-snug px-2 max-w-5xl lg:max-w-[82cqw] mx-auto ${revealUp('reveal-delay-4')}`}>
              {lang === 'en' && nhanRang.quoteEn ? nhanRang.quoteEn : nhanRang.quote}
            </blockquote>

            <hr className={`w-full max-w-[1117px] lg:max-w-[58.2cqw] mx-auto border-t border-white/60 my-2 lg:my-[0.75cqw] ${revealRule}`} />
          </div>

          {/* 3 Verbatim Boxless Narrative Paragraphs for Nhãn Rạng */}
          <div className={`max-w-5xl lg:max-w-[91cqw] xl:max-w-[1720px] mx-auto space-y-2.5 lg:space-y-[1.1cqw] font-manrope font-medium text-sm sm:text-base lg:text-[clamp(13.5px,1.48cqw,28.5px)] text-zinc-100 leading-relaxed lg:leading-[1.56] text-justify lg:text-left ${revealUp('reveal-delay-4')}`}>
            {(lang === 'en' && nhanRang.paragraphsEn ? nhanRang.paragraphsEn : nhanRang.paragraphs).map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
