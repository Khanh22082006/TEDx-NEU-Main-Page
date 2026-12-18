import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';

function detectIsMobile() {
  if (typeof window === 'undefined') return false;
  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const screenW = window.screen?.width || 0;
  const isNarrow = (screenW > 0 && screenW < 1024) || window.innerWidth < 1024;
  return Boolean(isTouch || isNarrow);
}

/**
 * MobileViewSwitcher Component
 * Mặc định khởi chạy trên thiết bị di động ở chế độ 'immersive' (Dạng Thẻ Responsive, khớp 1:1
 * với viewport gốc `width=device-width` của HTML nên hoàn toàn không gây giật/nhấp nháy lúc mới vào).
 * Người dùng có thể chủ động bấm nút nổi góc dưới để chuyển sang 'panoramic' (PC Thu Nhỏ 1280px).
 */
export default function MobileViewSwitcher() {
  const { lang } = useLanguage();
  const [isMobileDevice, setIsMobileDevice] = useState(detectIsMobile);
  const [mode, setMode] = useState('immersive'); // 'immersive' (default) | 'panoramic'
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleResize = () => {
      // Avoid disabling mobile state when panoramic-pc-mode itself expands innerWidth to 1280px
      if (modeRef.current === 'panoramic') return;
      setIsMobileDevice(detectIsMobile());
    };

    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Synchronize viewport meta tag and document classes cleanly based on user-selected mode
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    let viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) {
      viewportMeta = document.createElement('meta');
      viewportMeta.name = 'viewport';
      document.head.appendChild(viewportMeta);
    }

    const html = document.documentElement;
    const body = document.body;

    if (isMobileDevice && mode === 'panoramic') {
      const targetContent = 'width=1280, user-scalable=yes';
      if (viewportMeta.getAttribute('content') !== targetContent) {
        viewportMeta.setAttribute('content', targetContent);
      }
      html.classList.add('panoramic-pc-mode');
      body.classList.add('panoramic-pc-mode');
      html.classList.remove('immersive-card-mode');
      body.classList.remove('immersive-card-mode');
    } else {
      const targetContent = 'width=device-width, initial-scale=1.0';
      if (viewportMeta.getAttribute('content') !== targetContent) {
        viewportMeta.setAttribute('content', targetContent);
      }
      html.classList.remove('panoramic-pc-mode');
      body.classList.remove('panoramic-pc-mode');
      if (isMobileDevice) {
        html.classList.add('immersive-card-mode');
        body.classList.add('immersive-card-mode');
      } else {
        html.classList.remove('immersive-card-mode');
        body.classList.remove('immersive-card-mode');
      }
    }

    return () => {
      html.classList.remove('panoramic-pc-mode', 'immersive-card-mode');
      body.classList.remove('panoramic-pc-mode', 'immersive-card-mode');
    };
  }, [mode, isMobileDevice]);

  const toggleMode = () => {
    setMode((prev) => (prev === 'immersive' ? 'panoramic' : 'immersive'));
  };

  if (!isMobileDevice) return null;

  return (
    <aside
      aria-label={lang === 'vi' ? 'Chuyển đổi chế độ hiển thị mobile' : 'Switch mobile display mode'}
      className="fixed bottom-4 right-4 z-50 pointer-events-auto"
    >
      <button
        type="button"
        onClick={toggleMode}
        aria-label={
          lang === 'vi'
            ? 'Bấm để chuyển giữa chế độ PC Thu Nhỏ và Dạng Thẻ Toàn Màn Hình'
            : 'Tap to switch between Compact PC and Full-Screen Card View'
        }
        className="flex items-center gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-full border border-white/25 bg-slate-950/85 hover:bg-slate-900 text-white shadow-2xl backdrop-blur-md active:scale-95 transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#EB0028]/60"
        title={
          lang === 'vi'
            ? 'Bấm để chuyển giữa chế độ PC Thu Nhỏ và Dạng Thẻ Toàn Màn Hình'
            : 'Tap to switch between Compact PC and Full-Screen Card View'
        }
      >
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#EB0028] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#EB0028]" />
        </span>

        {mode === 'panoramic' ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide font-manrope">
            <svg
              className="w-4 h-4 text-sky-400 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <rect x="2" y="3" width="20" height="14" rx="2" strokeWidth="2" />
              <line x1="8" y1="21" x2="16" y2="21" strokeWidth="2" />
              <line x1="12" y1="17" x2="12" y2="21" strokeWidth="2" />
            </svg>
            <span>{lang === 'vi' ? 'PC Thu Nhỏ' : 'Compact PC'}</span>
            <span className="text-[10px] text-zinc-400 hidden xs:inline">
              ({lang === 'vi' ? 'Đổi mode' : 'Switch'})
            </span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide font-manrope">
            <svg
              className="w-4 h-4 text-amber-400 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <rect x="5" y="2" width="14" height="20" rx="3" strokeWidth="2" />
              <line x1="10" y1="18" x2="14" y2="18" strokeWidth="2" />
            </svg>
            <span>{lang === 'vi' ? 'Dạng Thẻ' : 'Card View'}</span>
            <span className="text-[10px] text-zinc-400 hidden xs:inline">
              ({lang === 'vi' ? 'Đổi mode' : 'Switch'})
            </span>
          </span>
        )}
      </button>
    </aside>
  );
}
