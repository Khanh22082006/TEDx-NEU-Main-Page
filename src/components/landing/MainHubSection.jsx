import React from 'react';
import { ArrowRight, Compass, Sparkles, Layers, Newspaper, BarChart3, Ticket } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const EXHIBITION_QUICK_LINKS = [
  { label: 'Tổng quan', labelEn: 'Overview', href: '#slide-01' },
  { label: 'Sơ đồ', labelEn: 'Floor Plan', href: '#slide-02' },
  { label: 'Phase 1: Khải', labelEn: 'Phase 1: Khải', href: '#slide-03' },
  { label: 'Phase 2: Ngưỡng', labelEn: 'Phase 2: Ngưỡng', href: '#slide-05' },
  { label: 'Phase 3: Rạng', labelEn: 'Phase 3: Rạng', href: '#slide-08' },
  { label: 'Ý nghĩa', labelEn: 'Meaning', href: '#triet-ly' },
];

export default function MainHubSection({ onOpenExhibition, onNavigateSection }) {
  const { lang } = useLanguage();
  return (
    <section
      id="trang-chu"
      data-testid="main-hub-section"
      className="relative overflow-hidden py-10 sm:py-16 lg:py-20 px-4 sm:px-8 max-w-7xl mx-auto"
    >
      {/* Subtle atmospheric radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[380px] rounded-full bg-radial from-[#EB0028]/18 via-[#1e3a8a]/15 to-transparent blur-3xl"
      />

      {/* Main Page Header */}
      <div className="relative z-10 text-center max-w-4xl mx-auto space-y-4 mb-10 sm:mb-14">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-unbounded tracking-wider text-[#F0DCC0]">
          <Sparkles className="w-3.5 h-3.5 text-[#EB0028]" />
          <span>
            {lang === 'vi'
              ? 'CỔNG THÔNG TIN CHÍNH THỨC • TEDx NEU 2026'
              : 'OFFICIAL HUB • TEDx NEU 2026'}
          </span>
        </div>

        <h1 className="font-unbounded font-black text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-tight">
          {lang === 'vi' ? 'Hành trình ' : 'Journey of '}
          <span className="text-[#EB0028]">RẠN</span>{' '}
          <span className="text-zinc-400 font-normal">&amp;</span>{' '}
          <span className="bg-gradient-to-r from-sky-200 via-white to-rose-200 bg-clip-text text-transparent sm:whitespace-nowrap">
            TEDx NEU 2026: APORIA
          </span>
        </h1>

        <p className="font-manrope text-sm sm:text-base lg:text-lg text-zinc-300 leading-relaxed max-w-2xl mx-auto">
          {lang === 'vi'
            ? 'Khám phá không gian Triển lãm nghệ thuật “RẠN”, cập nhật tin tức mới nhất từ Fanpage và theo dõi thông tin về Sự kiện chính Grace Amidst Rift.'
            : 'Explore the “RẠN” art exhibition, inspect multi-year TEDx NEU Fanpage analytics & milestones, and follow updates for the Main Event: Grace Amidst Rift.'}
        </p>
      </div>

      {/* Content Navigation Windows (Cửa sổ điều hướng nội dung) */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Window 1: Triển lãm nghệ thuật "RẠN" (Opens full 9-slide exhibition) */}
        <div className="glass-psd-panel rounded-3xl overflow-hidden border border-white/20 hover:border-[#EB0028]/50 transition-all shadow-2xl flex flex-col justify-between">
          <div>
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#140a12] relative">
              <img
                src="/assets/slides/slide-01/bg.webp?v=20261123"
                alt="Triển lãm nghệ thuật RẠN"
                loading="eager"
                decoding="sync"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050715] via-[#050715]/30 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#EB0028]/85 text-white font-unbounded font-bold text-[10px] tracking-wider">
                  {lang === 'vi' ? 'TRIỂN LÃM NGHỆ THUẬT' : 'ART EXHIBITION'}
                </span>
                <span className="text-[11px] font-manrope font-semibold text-zinc-200">
                  {lang === 'vi' ? '9 Slides tương tác • 3 Phases' : '9 Interactive Slides • 3 Phases'}
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-3">
              <h3 className="font-unbounded font-black text-xl sm:text-2xl text-white">
                {lang === 'vi' ? 'Triển lãm “RẠN”' : 'Exhibition “RẠN”'}
              </h3>
              <p className="font-manrope text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {lang === 'vi'
                  ? 'Trải nghiệm lại trọn vẹn sơ đồ triển lãm và hành trình nhận thức qua 3 giai đoạn: Khải – Ngưỡng – Rạng.'
                  : 'Revisit the exhibition floor plan and three-phase perceptual journey: Khải – Ngưỡng – Rạng.'}
              </p>

              {/* Quick phase pills inside the window */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {EXHIBITION_QUICK_LINKS.map((link) => (
                  <button
                    key={link.href}
                    type="button"
                    onClick={() => onOpenExhibition?.(link.href)}
                    className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-[#EB0028]/25 border border-white/15 hover:border-[#EB0028]/50 text-[11px] font-manrope font-semibold text-zinc-200 hover:text-white transition-all cursor-pointer"
                  >
                    {lang === 'vi' ? link.label : link.labelEn}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 pb-6 pt-1">
            <button
              type="button"
              data-testid="hub-open-exhibition"
              onClick={() => onOpenExhibition?.('#slide-01')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>
                {lang === 'vi' ? 'Mở không gian Triển lãm RẠN' : 'Open “RẠN” Exhibition'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Window 2: Sự kiện chính TEDx NEU 2026: APORIA */}
        <div className="glass-psd-panel rounded-3xl overflow-hidden border border-white/20 hover:border-sky-400/50 transition-all shadow-2xl flex flex-col justify-between">
          <div>
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#080d24] relative">
              <img
                src="/assets/images/aporia-banner.jpg?v=20261127"
                alt="TEDx NEU 2026: APORIA — Grace Amidst Rift"
                loading="eager"
                decoding="sync"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050715] via-[#050715]/25 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-sky-500/80 text-white font-unbounded font-bold text-[10px] tracking-wider">
                  {lang === 'vi' ? 'SỰ KIỆN CHÍNH' : 'MAIN EVENT'}
                </span>
                <span className="text-[11px] font-manrope font-semibold text-sky-100">
                  GRACE AMIDST RIFT
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-3">
              <h3 className="font-unbounded font-black text-xl sm:text-2xl text-white">
                TEDx NEU 2026: APORIA
              </h3>
              <p className="font-manrope text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {lang === 'vi'
                  ? 'Buổi diễn thuyết TEDx NEU 2026: APORIA - Grace Amidst Rift. Khám phá điểm chạm giữa giới hạn nhận thức và ánh sáng của sự nhân từ trên sân khấu Hội trường A2.'
                  : 'TEDx NEU 2026: APORIA - Grace Amidst Rift Main Conference. Where cognitive boundaries meet grace on the A2 Hall main stage.'}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-manrope font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-[#EB0028]/20 border border-[#EB0028]/45 text-red-100">
                  {lang === 'vi' ? '17h30 – 21h30 • 18/12/2026' : '17:30 – 21:30 • Dec 18, 2026'}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-100">
                  {lang === 'vi' ? 'Hội trường A2, NEU' : 'A2 Hall, NEU'}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                  {lang === 'vi' ? 'Miễn phí • 03 điểm Đoàn' : 'Free • 03 Youth Union pts'}
                </span>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 pb-6 pt-1">
            <button
              type="button"
              data-testid="hub-open-aporia"
              onClick={() => onNavigateSection?.('#su-kien-chinh')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-unbounded font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Compass className="w-4 h-4 text-sky-300" />
              <span>
                {lang === 'vi' ? 'Xem thông tin Sự kiện chính' : 'Explore Main Event Info'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Compact Sub-Page Quick Links (Tin tức, Thống kê & Vé trên các page con riêng) */}
      <div className="relative z-10 mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          data-testid="hub-open-news"
          onClick={() => onNavigateSection?.('#cap-nhat-fanpage')}
          className="glass-psd-panel rounded-2xl p-4 sm:p-5 border border-white/15 hover:border-amber-300/45 transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="font-unbounded font-bold text-sm text-white group-hover:text-amber-200 transition-colors">
                {lang === 'vi' ? 'Tin tức Fanpage' : 'Fanpage News'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {lang === 'vi'
                  ? 'Bài viết mới nhất từ Fanpage'
                  : 'Latest posts & live updates'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-amber-300 shrink-0 transition-colors" />
        </button>

        <button
          type="button"
          data-testid="hub-open-insights"
          onClick={() => onNavigateSection?.('#phan-tich-fanpage')}
          className="glass-psd-panel rounded-2xl p-4 sm:p-5 border border-white/15 hover:border-emerald-300/45 transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-400/15 border border-emerald-300/30 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <p className="font-unbounded font-bold text-sm text-white group-hover:text-emerald-200 transition-colors">
                {lang === 'vi' ? 'Thống kê (Năm 1–5)' : 'Analytics (Seasons 1–5)'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {lang === 'vi'
                  ? 'Biểu đồ, cột mốc & bài đặc sắc'
                  : 'Charts, milestones & highlights'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-emerald-300 shrink-0 transition-colors" />
        </button>

        <button
          type="button"
          data-testid="hub-open-tickets"
          onClick={() => onNavigateSection?.('#dang-ky-ve')}
          className="glass-psd-panel rounded-2xl p-4 sm:p-5 border border-white/15 hover:border-red-400/45 transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EB0028]/15 border border-[#EB0028]/35 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5 text-[#EB0028]" />
            </div>
            <div className="min-w-0">
              <p className="font-unbounded font-bold text-sm text-white group-hover:text-red-200 transition-colors">
                {lang === 'vi' ? 'Vé & thông tin' : 'Tickets & Info'}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {lang === 'vi'
                  ? 'Lịch trình, địa điểm & mở vé'
                  : 'Schedule, venue & ticket status'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-red-300 shrink-0 transition-colors" />
        </button>
      </div>
    </section>
  );
}
