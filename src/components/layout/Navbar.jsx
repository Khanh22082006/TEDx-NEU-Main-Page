import React, { useState, useEffect, useRef } from 'react';
import { Volume2, VolumeX, Menu, X, HelpCircle, ChevronDown, Globe } from 'lucide-react';
import { ambientPlayer } from '../../utils/ambientAudio';
import { useLanguage } from '../../context/LanguageContext';

const EXHIBITION_SUB_ITEMS = {
  vi: [
    { href: '#slide-01', label: 'Tổng quan & Mở đầu' },
    { href: '#slide-02', label: 'Sơ đồ triển lãm' },
    { href: '#slide-03', label: 'Phase 1: Khải' },
    { href: '#slide-05', label: 'Phase 2: Ngưỡng' },
    { href: '#slide-08', label: 'Phase 3: Rạng' },
    { href: '#triet-ly', label: 'Ý nghĩa' },
  ],
  en: [
    { href: '#slide-01', label: 'Overview & Opening' },
    { href: '#slide-02', label: 'Exhibition Floor Plan' },
    { href: '#slide-03', label: 'Phase 1: Khải' },
    { href: '#slide-05', label: 'Phase 2: Ngưỡng' },
    { href: '#slide-08', label: 'Phase 3: Rạng' },
    { href: '#triet-ly', label: 'Curatorial Meaning' },
  ],
};

const OTHER_TABS = {
  vi: [
    { id: 'main-event', href: '#su-kien-chinh', label: 'Sự kiện chính', hoverClass: 'hover:text-sky-300' },
    { id: 'news', href: '#cap-nhat-fanpage', label: 'Tin tức', hoverClass: 'hover:text-amber-300' },
    { id: 'insights', href: '#phan-tich-fanpage', label: 'Thống kê', hoverClass: 'hover:text-emerald-300' },
    { id: 'tickets', href: '#dang-ky-ve', label: 'Vé & thông tin', hoverClass: 'hover:text-red-400' },
    { id: 'lucky-draw', href: '#quay-so', label: 'Quay số', hoverClass: 'hover:text-amber-300' },
  ],
  en: [
    { id: 'main-event', href: '#su-kien-chinh', label: 'Main Event', hoverClass: 'hover:text-sky-300' },
    { id: 'news', href: '#cap-nhat-fanpage', label: 'News', hoverClass: 'hover:text-amber-300' },
    { id: 'insights', href: '#phan-tich-fanpage', label: 'Insights', hoverClass: 'hover:text-emerald-300' },
    { id: 'tickets', href: '#dang-ky-ve', label: 'Tickets & Info', hoverClass: 'hover:text-red-400' },
    { id: 'lucky-draw', href: '#quay-so', label: 'Lucky Draw', hoverClass: 'hover:text-amber-300' },
  ],
};

export default function Navbar({
  isAudioOn: controlledAudioOn,
  onToggleAudio: controlledToggleAudio,
  onOpenTour,
  activeView = 'home',
  onSelectExhibition,
  onSelectSection,
  onGoHome,
} = {}) {
  const { lang, toggleLang } = useLanguage();
  const exhibitionSubItems = EXHIBITION_SUB_ITEMS[lang] || EXHIBITION_SUB_ITEMS.vi;
  const otherTabs = OTHER_TABS[lang] || OTHER_TABS.vi;

  const [internalAudioOn, setInternalAudioOn] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isExhibitionOpen, setIsExhibitionOpen] = useState(false);
  const [isMobileExhibitionOpen, setIsMobileExhibitionOpen] = useState(false);
  const dropdownRef = useRef(null);

  const isAudioOn =
    typeof controlledAudioOn === 'boolean' ? controlledAudioOn : internalAudioOn;

  const handleToggleAudio = () => {
    if (typeof controlledToggleAudio === 'function') {
      controlledToggleAudio();
      return;
    }
    const playing = ambientPlayer.toggle();
    setInternalAudioOn(playing);
  };

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileMenuOpen(false);
      }
    };
    const onDocClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsExhibitionOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('mousedown', onDocClick);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('mousedown', onDocClick);
    };
  }, []);

  const handlePhaseClick = (e, href) => {
    setIsExhibitionOpen(false);
    setIsMobileMenuOpen(false);
    if (typeof onSelectExhibition === 'function') {
      e.preventDefault();
      onSelectExhibition(href);
    }
  };

  const handleSectionClick = (e, href) => {
    setIsMobileMenuOpen(false);
    if (typeof onSelectSection === 'function') {
      e.preventDefault();
      onSelectSection(href);
    }
  };

  return (
    <>
      <nav className="w-full py-2.5 px-3 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 lg:gap-4">
          {/* Official TEDx NEU Logo -> Returns to Main Page */}
          <a
            href="#trang-chu"
            onClick={(e) => {
              if (typeof onGoHome === 'function') {
                e.preventDefault();
                onGoHome();
              }
            }}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap group"
          >
            <img
              src="/assets/images/LOGO%20TEDx%20NEU%20(TR%E1%BA%AENG).png"
              alt="TEDx NEU Logo"
              className="h-5 sm:h-6 lg:h-7 w-auto shrink-0 block"
            />
            <span className="hidden xl:inline-block h-4 w-px bg-white/20" />
            <span className="hidden xl:inline-block font-unbounded text-xs tracking-wider text-[#EB0028] font-bold whitespace-nowrap">
              RẠN • APORIA
            </span>
          </a>

          {/* Single-Line Desktop Navigation (>= 1024px) */}
          <div
            data-testid="nav-phase-links"
            className="hidden lg:flex items-center gap-4 xl:gap-7 text-xs xl:text-sm font-manrope font-semibold text-zinc-200"
          >
            {/* Unified Triển lãm Dropdown (Hover or Click to reveal Phases) */}
            <div
              ref={dropdownRef}
              className="relative"
              onMouseEnter={() => setIsExhibitionOpen(true)}
              onMouseLeave={() => setIsExhibitionOpen(false)}
            >
              <button
                type="button"
                data-testid="nav-exhibition-trigger"
                aria-expanded={isExhibitionOpen ? 'true' : 'false'}
                aria-haspopup="menu"
                onClick={() => setIsExhibitionOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeView === 'exhibition' ? 'text-[#EB0028]' : 'hover:text-red-400'
                }`}
              >
                <span>{lang === 'vi' ? 'Triển lãm' : 'Exhibition'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    isExhibitionOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isExhibitionOpen && (
                <div
                  role="menu"
                  data-testid="nav-exhibition-menu"
                  className="absolute left-0 top-full pt-2 z-50 min-w-[210px]"
                >
                  <div className="rounded-2xl bg-[#070d24]/98 backdrop-blur-xl border border-white/20 shadow-2xl p-1.5 space-y-0.5">
                    {exhibitionSubItems.map((sub) => (
                      <a
                        key={sub.href}
                        href={sub.href}
                        role="menuitem"
                        onClick={(e) => handlePhaseClick(e, sub.href)}
                        className="block px-3 py-2 rounded-xl text-xs font-manrope font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
                      >
                        {sub.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {otherTabs.map((item) => {
              const isActive =
                (item.id === 'main-event' && activeView === 'main-event') ||
                (item.id === 'news' && activeView === 'news') ||
                (item.id === 'insights' && activeView === 'insights') ||
                (item.id === 'tickets' && activeView === 'tickets');
              const activeTextClass =
                item.id === 'insights'
                  ? 'text-emerald-300'
                  : item.id === 'news'
                    ? 'text-amber-300'
                    : item.id === 'main-event'
                      ? 'text-sky-300'
                      : item.id === 'tickets'
                        ? 'text-red-400'
                        : '';
              return (
                <a
                  key={item.href}
                  href={item.href}
                  data-testid={`nav-tab-${item.id}`}
                  onClick={(e) => handleSectionClick(e, item.href)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors ${item.hoverClass} ${
                    isActive ? activeTextClass : ''
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          {/* Right Controls: Language Toggle (VI/EN), Audio Toggle, Tour Guide (?) & Mobile Menu Button (< 1024px) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="nav-lang-toggle"
              onClick={toggleLang}
              aria-label={lang === 'vi' ? 'Switch language to English' : 'Chuyển sang Tiếng Việt'}
              title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
              className="min-w-[40px] min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] font-unbounded font-bold flex items-center justify-center gap-1.5 transition-all border border-white/15 bg-[#0a122e]/90 text-zinc-200 hover:text-white hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
            </button>

            <button
              type="button"
              data-testid="nav-audio-toggle"
              onClick={handleToggleAudio}
              aria-pressed={isAudioOn ? 'true' : 'false'}
              aria-label={
                lang === 'vi'
                  ? (isAudioOn ? 'Tắt nhạc nền chill' : 'Bật nhạc nền chill')
                  : (isAudioOn ? 'Mute ambient audio' : 'Play ambient audio')
              }
              title={
                lang === 'vi'
                  ? (isAudioOn ? 'Tắt nhạc nền chill' : 'Bật nhạc nền chill')
                  : (isAudioOn ? 'Mute ambient audio' : 'Play ambient audio')
              }
              className={`min-w-[40px] min-h-[40px] px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-manrope font-semibold flex items-center justify-center gap-1.5 transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
                isAudioOn
                  ? 'bg-[#EB0028]/25 text-white border-[#EB0028]/60 glow-red'
                  : 'bg-[#0a122e]/90 text-zinc-300 border-white/15 hover:text-white hover:border-white/35'
              }`}
            >
              {isAudioOn ? (
                <>
                  <div className="flex items-end gap-0.5 h-4 w-4 shrink-0 px-0.5" aria-hidden="true">
                    <span className="w-1 h-4 bg-[#EB0028] rounded-full animate-eq-1" />
                    <span className="w-1 h-4 bg-[#EB0028] rounded-full animate-eq-2" />
                    <span className="w-1 h-4 bg-[#EB0028] rounded-full animate-eq-3" />
                  </div>
                  <span className="hidden sm:inline text-[11px]">
                    {lang === 'vi' ? 'Âm thanh: Bật' : 'Audio: On'}
                  </span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline text-[11px]">
                    {lang === 'vi' ? 'Âm thanh: Tắt' : 'Audio: Off'}
                  </span>
                </>
              )}
            </button>

            {activeView === 'exhibition' && (
              <button
                type="button"
                data-testid="nav-tour-toggle"
                onClick={() => typeof onOpenTour === 'function' && onOpenTour()}
                aria-label={lang === 'vi' ? 'Mở hướng dẫn thao tác' : 'Open interactive guide'}
                title={lang === 'vi' ? 'Hướng dẫn thao tác trên trang' : 'Page navigation guide'}
                className="min-w-[40px] min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-manrope font-semibold flex items-center justify-center gap-1.5 transition-all border border-white/15 bg-[#0a122e]/90 text-[#F0DCC0] hover:text-white hover:border-white/35 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-[11px]">
                  {lang === 'vi' ? 'Hướng dẫn' : 'Guide'}
                </span>
              </button>
            )}

            {/* Responsive Mobile Menu Toggle (< 1024px) */}
            <button
              type="button"
              data-testid="mobile-menu-toggle"
              aria-label={lang === 'vi' ? 'Menu điều hướng' : 'Navigation menu'}
              aria-expanded={isMobileMenuOpen ? 'true' : 'false'}
              aria-controls="mobile-menu-drawer"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="lg:hidden min-w-[42px] min-h-[42px] p-2 rounded-xl bg-[#0a122e] border border-white/20 text-white flex items-center justify-center hover:border-white/40 transition-colors cursor-pointer shrink-0"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Responsive Mobile Navigation Drawer (< 1024px) */}
      {isMobileMenuOpen && (
        <div
          id="mobile-menu-drawer"
          data-testid="mobile-menu"
          className="lg:hidden mx-3 sm:mx-6 mb-2.5 pt-3 pb-2 px-2 rounded-2xl bg-[#070d24]/98 border border-white/15 shadow-2xl space-y-1 max-h-[calc(100dvh-6.5rem)] overflow-y-auto"
        >
          <button
            type="button"
            onClick={() => setIsMobileExhibitionOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-manrope font-semibold text-sm text-zinc-100 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span>{lang === 'vi' ? 'Triển lãm' : 'Exhibition'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isMobileExhibitionOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isMobileExhibitionOpen && (
            <div className="pl-3 space-y-0.5 pb-1">
              {exhibitionSubItems.map((sub) => (
                <a
                  key={sub.href}
                  href={sub.href}
                  onClick={(e) => handlePhaseClick(e, sub.href)}
                  className="block w-full px-3.5 py-2 rounded-xl font-manrope font-medium text-xs text-zinc-300 hover:bg-white/10 hover:text-white transition-colors"
                >
                  {sub.label}
                </a>
              ))}
            </div>
          )}

          {otherTabs.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleSectionClick(e, item.href)}
              className="block w-full px-3.5 py-2.5 rounded-xl font-manrope font-semibold text-sm text-zinc-100 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
