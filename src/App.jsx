import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import Navbar from './components/layout/Navbar';
// Temporarily hidden: import EventBanner from './components/layout/EventBanner';
import MobileViewSwitcher from './components/layout/MobileViewSwitcher';
import Footer from './components/layout/Footer';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ambientPlayer } from './utils/ambientAudio';

// Code-split heavy sections for fast initial page loads
const MainHubSection = lazy(() => import('./components/landing/MainHubSection'));
const HeroSection = lazy(() => import('./components/landing/HeroSection'));
const OnboardingTour = lazy(() => import('./components/landing/OnboardingTour'));
const Slide02FloorPlan = lazy(() => import('./components/sections/Slide02FloorPlan'));
const Slide03Phase1Portal = lazy(() => import('./components/sections/Slide03Phase1Portal'));
const Slide04TinhKham = lazy(() => import('./components/sections/Slide04TinhKham'));
const Slide05Phase2Portal = lazy(() => import('./components/sections/Slide05Phase2Portal'));
const Slide06GiaoRanh = lazy(() => import('./components/sections/Slide06GiaoRanh'));
const Slide07RanSinh = lazy(() => import('./components/sections/Slide07RanSinh'));
const Slide08Phase3Portal = lazy(() => import('./components/sections/Slide08Phase3Portal'));
const Slide09Phase3Details = lazy(() => import('./components/sections/Slide09Phase3Details'));
const PhilosophySection = lazy(() => import('./components/landing/PhilosophySection'));
const FanpageUpdatesSection = lazy(() => import('./components/landing/FanpageUpdatesSection'));
const FanpageInsightsSection = lazy(() => import('./components/landing/FanpageInsightsSection'));
const RegistrationSection = lazy(() => import('./components/landing/RegistrationSection'));

function PageLoaderFallback() {
  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center bg-[#07070b] text-zinc-400 text-xs font-semibold">
      Đang tải...
    </div>
  );
}

const TOUR_STORAGE_KEY = 'tedx_ran_tour_seen_v1';

function LuckyDrawArchiveNotice({ onGoHome, onOpenNews, lang }) {
  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#050715] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl rounded-3xl border border-[#EB0028]/45 bg-[#0b1024]/90 p-7 sm:p-10 text-center shadow-2xl space-y-5">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EB0028]/20 border border-[#EB0028]/45 text-[#F0DCC0] text-[11px] font-unbounded font-bold tracking-widest uppercase">
          TEDx NEU 2026: APORIA
        </div>
        <h1 className="text-2xl sm:text-3xl font-black font-unbounded text-white leading-tight">
          {lang === 'vi'
            ? 'Chương trình Quay Số May Mắn đã khép lại'
            : 'Lucky Draw Program Has Concluded'}
        </h1>
        <p className="text-sm text-zinc-300 leading-relaxed font-manrope">
          {lang === 'vi'
            ? 'Sự kiện diễn thuyết TEDx NEU 2026: APORIA — Grace Amidst Rift đã diễn ra thành công tốt đẹp. Cảm ơn toàn thể khán giả đã đồng hành cùng chương trình! Các bài viết, hình ảnh và tin tức mới nhất từ Fanpage TEDx NEU vẫn tiếp tục được cập nhật tự động tại website.'
            : 'TEDx NEU 2026: APORIA — Grace Amidst Rift has successfully concluded. Thank you for being part of our journey! Latest posts, photos, and updates from the TEDx NEU Fanpage continue to be updated automatically on this website.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="px-5 py-3 rounded-xl bg-[#EB0028] hover:bg-[#ff2b4d] text-white text-xs sm:text-sm font-unbounded font-bold transition cursor-pointer shadow-lg"
          >
            {lang === 'vi' ? 'Về Trang chủ' : 'Back to Home'}
          </button>
          <button
            type="button"
            onClick={onOpenNews}
            className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-[#F0DCC0] text-xs sm:text-sm font-unbounded font-bold transition cursor-pointer"
          >
            {lang === 'vi' ? 'Xem Tin tức Fanpage' : 'View Fanpage News'}
          </button>
        </div>
      </div>
    </div>
  );
}

const VIEW_TO_PATH = {
  home: '/home',
  exhibition: '/exhibition',
  'main-event': '/main-event',
  news: '/news',
  insights: '/insights',
  tickets: '/tickets',
  'lucky-draw': '/lucky-draw',
  'lucky-draw-stage': '/lucky-draw/stage',
  'lucky-draw-admin': '/lucky-draw/admin',
};

function resolveInitialView() {
  if (typeof window === 'undefined') return 'home';
  const path = (window.location.pathname || '').toLowerCase();
  const hash = (window.location.hash || '').toLowerCase();
  if (path.includes('/lucky-draw/admin') || path.includes('/quay-so/admin') || path === '/admin' || path === '/admin/') {
    return 'lucky-draw-admin';
  }
  if (path.includes('/lucky-draw/stage') || path.includes('/quay-so/stage')) {
    return 'lucky-draw-stage';
  }
  if (path.includes('/lucky-draw') || path.includes('/quay-so')) {
    return 'lucky-draw';
  }
  if (path.includes('/insights') || path.includes('/thong-ke') || hash.includes('phan-tich-fanpage') || hash.includes('thong-ke')) {
    return 'insights';
  }
  if (path.includes('/news') || path.includes('/tin-tuc') || hash.includes('cap-nhat-fanpage') || hash.includes('tin-tuc')) {
    return 'news';
  }
  if (path.includes('/main-event') || path.includes('/su-kien-chinh') || hash.includes('su-kien-chinh')) {
    return 'main-event';
  }
  if (path.includes('/tickets') || path.includes('/ve') || hash.includes('dang-ky-ve')) {
    return 'tickets';
  }
  if (path.includes('/exhibition') || path.includes('/trien-lam') || hash.startsWith('#slide-') || hash.includes('trien-lam') || hash.includes('triet-ly')) {
    return 'exhibition';
  }
  return 'home';
}

function SubpageBackBar({ onGoHome, label, accentClass = 'text-zinc-400' }) {
  const { lang } = useLanguage();
  return (
    <div className="bg-[#070d24]/90 border-b border-white/15 px-4 sm:px-8 py-2.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="back-to-home-btn"
          onClick={onGoHome}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-unbounded font-bold text-[#F0DCC0] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Quay lại Trang chủ' : 'Back to Home'}</span>
        </button>
        <span className={`text-xs font-manrope ${accentClass}`}>{label}</span>
      </div>
    </div>
  );
}

function AppContent() {
  const { lang } = useLanguage();
  const [isAudioOn, setIsAudioOn] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [activeView, setActiveView] = useState(resolveInitialView); // 'home' | 'exhibition' | 'news' | 'insights'

  const handleToggleAudio = useCallback(() => {
    const playing = ambientPlayer.toggle();
    setIsAudioOn(playing);
  }, []);

  const handleCloseTour = useCallback(() => {
    setIsTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {}
  }, []);

  const handleOpenTour = useCallback(() => {
    if (activeView === 'exhibition') {
      setIsTourOpen(true);
    }
  }, [activeView]);

  const scrollToHash = useCallback((href) => {
    if (!href) return;
    requestAnimationFrame(() => {
      const target = document.querySelector(href);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }, []);

  const pushViewUrl = useCallback((view, hash = '') => {
    try {
      const targetPath = VIEW_TO_PATH[view] || '/home';
      const nextUrl = `${targetPath}${hash || ''}`;
      if (`${window.location.pathname}${window.location.hash}` !== nextUrl) {
        window.history.pushState({ view }, '', nextUrl);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (window.location.pathname === '/' && !window.location.hash) {
      try {
        window.history.replaceState({ view: 'home' }, '', '/home');
      } catch {}
    }
    const onPopState = () => {
      setActiveView(resolveInitialView());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const titles = {
      home:
        lang === 'vi'
          ? 'TEDx NEU 2026 | Triển lãm “RẠN” & Sự kiện chính APORIA'
          : 'TEDx NEU 2026 | “RẠN” Exhibition & APORIA Main Event',
      exhibition:
        lang === 'vi'
          ? 'Triển lãm “RẠN” | TEDx NEU 2026'
          : '“RẠN” Exhibition | TEDx NEU 2026',
      'main-event':
        lang === 'vi'
          ? 'Sự kiện chính APORIA | TEDx NEU 2026'
          : 'Main Event: APORIA | TEDx NEU 2026',
      news:
        lang === 'vi'
          ? 'Tin tức Fanpage | TEDx NEU 2026'
          : 'Fanpage News | TEDx NEU 2026',
      insights:
        lang === 'vi'
          ? 'Thống kê Fanpage (2022–2026) | TEDx NEU'
          : 'Fanpage Insights (2022–2026) | TEDx NEU',
      tickets:
        lang === 'vi'
          ? 'Vé & Thông tin sự kiện | TEDx NEU 2026: APORIA'
          : 'Tickets & Event Info | TEDx NEU 2026: APORIA',
      'lucky-draw':
        lang === 'vi'
          ? 'Quay Số May Mắn | TEDx NEU 2026'
          : 'Lucky Number Draw | TEDx NEU 2026',
      'lucky-draw-stage':
        lang === 'vi'
          ? 'Sân khấu Quay Số May Mắn | TEDx NEU 2026'
          : 'Lucky Draw Stage | TEDx NEU 2026',
      'lucky-draw-admin':
        lang === 'vi'
          ? 'Quản trị BTC — Quay Số May Mắn | TEDx NEU 2026'
          : 'BTC Admin — Lucky Draw | TEDx NEU 2026',
    };
    document.title = titles[activeView] || titles.home;
  }, [activeView, lang]);

  const handleSelectExhibition = useCallback(
    (href = '#slide-01') => {
      setActiveView('exhibition');
      pushViewUrl('exhibition', href === '#slide-01' ? '' : href);
      setTimeout(() => scrollToHash(href), 60);
    },
    [pushViewUrl, scrollToHash]
  );

  const handleSelectSection = useCallback(
    (href) => {
      setIsTourOpen(false);
      if (href === '#phan-tich-fanpage') {
        setActiveView('insights');
        pushViewUrl('insights');
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
        return;
      }
      if (href === '#cap-nhat-fanpage') {
        setActiveView('news');
        pushViewUrl('news');
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
        return;
      }
      if (href === '#su-kien-chinh') {
        setActiveView('main-event');
        pushViewUrl('main-event');
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
        return;
      }
      if (href === '#dang-ky-ve') {
        setActiveView('tickets');
        pushViewUrl('tickets');
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
        return;
      }
      if (href === '#quay-so') {
        setActiveView('lucky-draw');
        pushViewUrl('lucky-draw');
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
        return;
      }
      setActiveView('home');
      pushViewUrl('home');
      setTimeout(() => scrollToHash(href), 60);
    },
    [pushViewUrl, scrollToHash]
  );

  const handleGoHome = useCallback(() => {
    setActiveView('home');
    pushViewUrl('home');
    setIsTourOpen(false);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }, [pushViewUrl]);

  // Sync chill soundtrack arrangement subtly across Phases 1 -> 2 -> 3
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const sectionIds = ['slide-03', 'slide-04', 'slide-05', 'slide-06', 'slide-07', 'slide-08', 'slide-09'];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target?.id) {
            ambientPlayer.setPhaseMode(entry.target.id);
          }
        });
      },
      { threshold: 0.35 }
    );
    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [activeView]);

  if (activeView === 'lucky-draw-admin' || activeView === 'lucky-draw-stage') {
    return (
      <LuckyDrawArchiveNotice
        lang={lang}
        onGoHome={handleGoHome}
        onOpenNews={() => handleSelectSection('#cap-nhat-fanpage')}
      />
    );
  }

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-clip bg-[#050715] text-zinc-100 font-manrope">
      {/* Pinned Top Bar (News Ticker temporarily hidden) */}
      <header className="fixed top-0 inset-x-0 z-50 w-full bg-[#050715]/95 backdrop-blur-md border-b border-white/15 shadow-xl">
        <Navbar
          isAudioOn={isAudioOn}
          onToggleAudio={handleToggleAudio}
          onOpenTour={handleOpenTour}
          activeView={activeView}
          onSelectExhibition={handleSelectExhibition}
          onSelectSection={handleSelectSection}
          onGoHome={handleGoHome}
        />
      </header>

      <main className="w-full overflow-x-clip pt-[4.25rem] sm:pt-[4rem] lg:pt-[3.875rem]">
        {activeView === 'lucky-draw' ? (
          <div data-testid="subpage-lucky-draw">
            <LuckyDrawArchiveNotice
              lang={lang}
              onGoHome={handleGoHome}
              onOpenNews={() => handleSelectSection('#cap-nhat-fanpage')}
            />
          </div>
        ) : activeView === 'home' ? (
          <MainHubSection
            onOpenExhibition={handleSelectExhibition}
            onNavigateSection={handleSelectSection}
          />
        ) : activeView === 'main-event' ? (
          <div data-testid="subpage-main-event">
            <SubpageBackBar
              onGoHome={handleGoHome}
              accentClass="text-sky-200"
              label={
                lang === 'vi'
                  ? 'Sự kiện chính: TEDx NEU 2026: APORIA'
                  : 'Main Event: TEDx NEU 2026: APORIA'
              }
            />
            <RegistrationSection viewMode="main-event" />
          </div>
        ) : activeView === 'news' ? (
          <div data-testid="subpage-news">
            <SubpageBackBar
              onGoHome={handleGoHome}
              accentClass="text-amber-200"
              label={lang === 'vi' ? 'Tin tức & Cập nhật Fanpage' : 'Fanpage News & Updates'}
            />
            <FanpageUpdatesSection />
          </div>
        ) : activeView === 'insights' ? (
          <div data-testid="subpage-insights">
            <SubpageBackBar
              onGoHome={handleGoHome}
              accentClass="text-emerald-200"
              label={
                lang === 'vi'
                  ? 'Thống kê, Cột mốc & Nội dung đặc sắc'
                  : 'Analytics, Milestones & Highlights'
              }
            />
            <FanpageInsightsSection />
          </div>
        ) : activeView === 'tickets' ? (
          <div data-testid="subpage-tickets">
            <SubpageBackBar
              onGoHome={handleGoHome}
              accentClass="text-red-200"
              label={lang === 'vi' ? 'Vé & thông tin sự kiện' : 'Tickets & Event Info'}
            />
            <RegistrationSection viewMode="tickets" />
          </div>
        ) : (
          <>
            <SubpageBackBar
              onGoHome={handleGoHome}
              label={
                lang === 'vi'
                  ? 'Không gian Triển lãm nghệ thuật “RẠN”'
                  : 'Interactive Art Exhibition “RẠN”'
              }
            />

            {/* SLIDE 01: OPENING / HERO (16:9) */}
            <HeroSection />

            {/* SLIDE 02: SƠ ĐỒ TRIỂN LÃM (16:9 INTERACTIVE FLOOR PLAN) */}
            <div id="khong-gian-trien-lam">
              <Slide02FloorPlan />
            </div>

            {/* SLIDE 03: OPENING PHASE 1 — KHẢI (16:9) */}
            <Slide03Phase1Portal />

            {/* SLIDE 04: PHASE 1 — TINH KHẢM & INTEGRATED LIVING NEBULA EYE (8:9 TALL) */}
            <div id="tac-pham-tuong-tac">
              <Slide04TinhKham />
            </div>

            {/* SLIDE 05: OPENING PHASE 2 — NGƯỠNG (16:9) */}
            <Slide05Phase2Portal />

            {/* SLIDE 06: PHASE 2 — GIAO RANH (8:9 TALL, WATER-WAVE EMERGENCE) */}
            <Slide06GiaoRanh />

            {/* SLIDE 07: PHASE 2 — RẠN SINH (1920:1325 TALL, BOXLESS PRISM SPHERES) */}
            <Slide07RanSinh />

            {/* SLIDE 08: OPENING PHASE 3 — RẠNG (16:9) */}
            <Slide08Phase3Portal />

            {/* SLIDE 09: PHASE 3 — CHIẾU TỰ & NHÃN RẠNG (1920:2700 TALL) */}
            <Slide09Phase3Details />

            {/* Supplemental Curatorial Philosophy */}
            <PhilosophySection />
          </>
        )}
      </main>

      {/* Interactive Onboarding Guided Tour (Exhibition tab only, manual trigger) */}
      {activeView === 'exhibition' && isTourOpen && (
        <OnboardingTour
          isOpen={true}
          onClose={handleCloseTour}
          isAudioOn={isAudioOn}
          onToggleAudio={handleToggleAudio}
        />
      )}

      {/* Mobile Panoramic / Immersive Viewport Switcher Pill */}
      <MobileViewSwitcher />

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Suspense fallback={<PageLoaderFallback />}>
        <AppContent />
      </Suspense>
    </LanguageProvider>
  );
}
