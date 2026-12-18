import React, { useEffect, useState, useCallback } from 'react';
import {
  Sparkles,
  Volume2,
  VolumeX,
  Compass,
  Map as MapIcon,
  Eye,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const TOUR_STEPS = [
  {
    id: 'audio',
    title: {
      vi: 'Bật nhạc nền Lo-Fi Chill theo nhịp hành trình',
      en: 'Turn on Lo-Fi Chill soundtrack along your journey',
    },
    description: {
      vi: 'Âm thanh mặc định đang TẮT để bạn chủ động lựa chọn. Hãy bấm nút Âm thanh trên thanh điều hướng (hoặc bấm nghe ngay bên dưới) để bật bản Lo-Fi Chill có nhịp điệu biến tấu theo từng Phase.',
      en: 'Audio is OFF by default so you stay in control. Click the Audio button in the navbar (or below) to start the Lo-Fi Chill soundtrack that adapts across each Phase.',
    },
    targetSelector: '[data-testid="nav-audio-toggle"]',
    scrollSelector: '#slide-01',
    scrollBlock: 'start',
    icon: Volume2,
    hint: {
      vi: 'Gợi ý: Đeo tai nghe hoặc mở loa vừa đủ để cảm nhận vòng hòa âm và tiếng chuông khi chạm trạm.',
      en: 'Tip: Use headphones or comfortable speaker volume to hear the ambient chords and station chimes.',
    },
  },
  {
    id: 'navbar',
    title: {
      vi: 'Nhảy nhanh giữa các Phase & Ý nghĩa',
      en: 'Jump quickly between Phases & Philosophy',
    },
    description: {
      vi: 'Dùng thanh menu phía trên (hoặc nút Menu 3 gạch trên điện thoại) để di chuyển tức thì giữa Sơ đồ triển lãm, Phase 1 (Khải), Phase 2 (Ngưỡng), Phase 3 (Rạng) và phần Ý nghĩa triển lãm.',
      en: 'Use the top navigation bar (or the mobile menu button) to jump directly between the Floor Plan, Phase 1 (Khai), Phase 2 (Nguong), Phase 3 (Rang), and Exhibition Philosophy.',
    },
    targetSelector: '[data-testid="nav-phase-links"]',
    scrollSelector: null,
    scrollBlock: 'nearest',
    icon: Compass,
    hint: {
      vi: 'Bạn cũng có thể cuộn trang tự nhiên để xem hiệu ứng mở lớp của từng slide.',
      en: 'You can also scroll naturally to experience each slide’s layered transitions.',
    },
  },
  {
    id: 'floorplan',
    title: {
      vi: 'Khám phá Sơ đồ mặt bằng tương tác (Slide 02)',
      en: 'Explore the Interactive Floor Plan (Slide 02)',
    },
    description: {
      vi: 'Bấm trực tiếp vào 9 điểm chạm hoặc 8 mũi tên lộ trình trên sơ đồ (hoặc danh sách trạm bên dưới trên điện thoại) để trượt thẳng tới khu vực trải nghiệm tương ứng.',
      en: 'Click any of the 9 touchpoints or 8 route arrows on the floor plan (or the station list below on mobile) to jump straight to that exhibition zone.',
    },
    targetSelector: '[data-testid="floorplan-map-canvas"]',
    scrollSelector: '#slide-02',
    scrollBlock: 'center',
    icon: MapIcon,
    hint: {
      vi: 'Mỗi trạm sẽ phát âm ngân nhẹ nếu bạn đang bật nhạc nền.',
      en: 'Each station plays a soft chime if ambient audio is enabled.',
    },
  },
  {
    id: 'nebula-eye',
    title: {
      vi: 'Tương tác cùng Mắt Tinh Vân (Slide 04)',
      en: 'Interact with the Nebula Eye (Slide 04)',
    },
    description: {
      vi: 'Di chuột (hoặc lướt ngón tay) quanh Mắt Tinh Vân để tạo hiệu ứng chiều sâu 3D, và nhấp / chạm trực tiếp vào tâm mắt để chuyển đổi giữa 3 chế độ ánh sáng khác nhau.',
      en: 'Move your cursor (or finger) around the Nebula Eye for 3D depth parallax, and click or tap its center to cycle through 3 distinct lighting modes.',
    },
    targetSelector: '[data-testid="slide04-nebula-eye"]',
    scrollSelector: '[data-testid="slide04-nebula-eye"]',
    scrollBlock: 'center',
    icon: Eye,
    hint: {
      vi: 'Mắt Tinh Vân có 3 trạng thái: Mặc định → Khai mở → Rạn Thức Tỉnh.',
      en: 'The Nebula Eye has 3 states: Default → Awakening → RẠN Awakened.',
    },
  },
  {
    id: 'viewport-effects',
    title: {
      vi: 'Đổi góc nhìn Mobile & tương tác không gian',
      en: 'Switch Mobile View & Spatial Interactions',
    },
    description: {
      vi: 'Khi xem bằng điện thoại, nút "PC Thu Nhỏ / Dạng Thẻ" ở cạnh dưới giúp bạn chuyển đổi giữa bố cục poster toàn cảnh và chế độ đọc thẻ chữ to rõ. Bạn có thể mở lại hướng dẫn này bất kỳ lúc nào qua nút "?" trên thanh trên cùng.',
      en: 'On mobile, the bottom "Compact PC / Card View" button switches between panoramic poster layout and readable cards. Reopen this guide anytime via the "?" button in the top bar.',
    },
    targetSelector: '[data-testid="mobile-view-switcher"]',
    scrollSelector: null,
    scrollBlock: 'nearest',
    icon: Smartphone,
    hint: {
      vi: 'Chúc bạn có một hành trình khám phá Triển lãm RẠN thật trọn vẹn!',
      en: 'Wishing you an inspiring journey through the RẠN Exhibition!',
    },
  },
];

export default function OnboardingTour({
  isOpen,
  onClose,
  isAudioOn = false,
  onToggleAudio,
}) {
  const { lang } = useLanguage();
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);

  const activeStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Reset to step 1 whenever reopened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const updateSpotlight = useCallback(() => {
    if (!isOpen || typeof document === 'undefined') {
      setSpotlightRect(null);
      return;
    }
    const selector = activeStep.targetSelector;
    if (!selector) {
      setSpotlightRect(null);
      return;
    }
    const el = document.querySelector(selector);
    if (!el) {
      setSpotlightRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setSpotlightRect(null);
      return;
    }
    // Skip highlight if totally outside viewport after scrolling
    const pad = 6;
    setSpotlightRect({
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
      height: rect.height + pad * 2,
    });
  }, [isOpen, activeStep]);

  // Smooth scroll to step target when advancing
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    if (activeStep.scrollSelector) {
      try {
        const target = document.querySelector(activeStep.scrollSelector);
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({
            behavior: 'smooth',
            block: activeStep.scrollBlock || 'center',
          });
        }
      } catch {}
    }

    const t1 = setTimeout(updateSpotlight, 120);
    const t2 = setTimeout(updateSpotlight, 520);

    window.addEventListener('scroll', updateSpotlight, { passive: true });
    window.addEventListener('resize', updateSpotlight, { passive: true });
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('scroll', updateSpotlight);
      window.removeEventListener('resize', updateSpotlight);
    };
  }, [isOpen, stepIndex, activeStep, updateSpotlight]);

  // Keyboard shortcuts: Esc to close, ArrowLeft / ArrowRight to navigate
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const StepIcon = activeStep.icon || Sparkles;

  return (
    <>
      {/* Non-blocking visual highlight ring around current step target */}
      {spotlightRect && (
        <div
          aria-hidden="true"
          data-testid="tour-spotlight-ring"
          className="fixed z-[55] pointer-events-none rounded-2xl border-2 border-[#F0DCC0] shadow-[0_0_0_2px_rgba(235,0,40,0.65),0_0_26px_rgba(240,220,192,0.55)] transition-all duration-300"
          style={{
            top: `${spotlightRect.top}px`,
            left: `${spotlightRect.left}px`,
            width: `${spotlightRect.width}px`,
            height: `${spotlightRect.height}px`,
          }}
        />
      )}

      {/* Compact non-intrusive bottom-right floating glassmorphic tour card */}
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={lang === 'vi' ? 'Hướng dẫn thao tác trải nghiệm Triển lãm RẠN' : 'RẠN Exhibition Interactive Guide'}
        data-testid="onboarding-tour"
        className="fixed bottom-16 lg:bottom-4 right-3 sm:right-4 z-[60] w-[calc(100vw-1.5rem)] sm:w-[390px] rounded-3xl bg-[#070d24]/92 backdrop-blur-xl border border-white/25 shadow-[0_18px_50px_rgba(0,0,0,0.72),0_0_28px_rgba(235,0,40,0.22)] p-4 sm:p-5 text-zinc-100 font-manrope"
      >
        {/* Top bar: Progress & Close */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-unbounded font-semibold text-[#F0DCC0]">
            <Sparkles className="w-3.5 h-3.5 text-[#EB0028] shrink-0" />
            <span>
              {lang === 'vi' ? 'Hướng dẫn' : 'Guide'} ({stepIndex + 1}/{TOUR_STEPS.length})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'vi' ? 'Bỏ qua hướng dẫn' : 'Skip guide'}
            data-testid="tour-close-button"
            className="min-w-[32px] min-h-[32px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step dots */}
        <div className="flex items-center gap-1.5 mb-3" aria-hidden="true">
          {TOUR_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-7 bg-gradient-to-r from-[#EB0028] to-[#F0DCC0]'
                  : idx < stepIndex
                  ? 'w-3 bg-[#F0DCC0]/60'
                  : 'w-2 bg-white/20 hover:bg-white/40'
              }`}
              aria-label={lang === 'vi' ? `Chuyển tới bước ${idx + 1}` : `Go to step ${idx + 1}`}
            />
          ))}
        </div>

        {/* Step Content */}
        <div className="space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#EB0028]/20 border border-[#EB0028]/45 flex items-center justify-center shrink-0 mt-0.5">
              <StepIcon className="w-4 h-4 text-[#F0DCC0]" />
            </div>
            <h3 className="font-unbounded font-bold text-sm sm:text-base text-white leading-snug">
              {activeStep.title[lang]}
            </h3>
          </div>

          <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
            {activeStep.description[lang]}
          </p>

          <p className="text-[11px] text-[#F0DCC0]/90 bg-white/5 border border-white/10 rounded-xl px-3 py-2 leading-relaxed">
            {activeStep.hint[lang]}
          </p>

          {/* Direct quick audio button on Step 1 */}
          {activeStep.id === 'audio' && typeof onToggleAudio === 'function' && (
            <button
              type="button"
              onClick={onToggleAudio}
              data-testid="tour-quick-audio"
              className={`w-full min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-unbounded font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                isAudioOn
                  ? 'bg-[#EB0028]/25 border-[#EB0028]/60 text-white glow-red'
                  : 'bg-white/10 hover:bg-white/20 border-white/25 text-[#F0DCC0]'
              }`}
            >
              {isAudioOn ? (
                <>
                  <Volume2 className="w-4 h-4 text-[#EB0028]" />
                  <span>
                    {lang === 'vi'
                      ? 'Đang phát Lo-Fi Chill (Bấm để tắt)'
                      : 'Playing Lo-Fi Chill (Click to mute)'}
                  </span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span>
                    {lang === 'vi'
                      ? 'Bật nhạc nền Lo-Fi Chill ngay'
                      : 'Play Lo-Fi Chill soundtrack now'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/15">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-zinc-400 hover:text-white px-2 py-1.5 transition-colors cursor-pointer"
          >
            {lang === 'vi' ? 'Bỏ qua' : 'Skip'}
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                data-testid="tour-prev-button"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Quay lại' : 'Back'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
                }
              }}
              data-testid="tour-next-button"
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-xs font-unbounded font-bold text-white flex items-center gap-1 shadow-lg transition-all cursor-pointer"
            >
              <span>
                {isLast
                  ? lang === 'vi'
                    ? 'Hoàn tất'
                    : 'Finish'
                  : lang === 'vi'
                  ? 'Tiếp theo'
                  : 'Next'}
              </span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
