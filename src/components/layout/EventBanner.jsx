import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import defaultFeed from '../../data/fanpageUpdates.json';
import { useLanguage } from '../../context/LanguageContext';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const PROTECTED_TOKEN_RE = /(https?:\/\/\S+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

function getInitialTicker() {
  const live = typeof window !== 'undefined' ? window.__TEDX_BOOTSTRAP__?.updates?.ticker : null;
  return Array.isArray(live) && live.length > 0 ? live : defaultFeed.ticker || [];
}

// "TEDx" luôn có chữ x thường; chấp nhận mọi biến thể đầu vào (TEDX, TEDxNEU, TED x NEU...) và luôn có dấu cách sau x (không phá email/URL).
export function normalizeTedx(text) {
  const parts = String(text || '').split(PROTECTED_TOKEN_RE);
  return parts
    .map((part, idx) =>
      idx % 2 === 1
        ? part
        : part
            .replace(/\bTED\s?x\s?(?=[A-Za-zÀ-ỹ0-9])/gi, 'TEDx ')
            .replace(/\bTEDX\b/g, 'TEDx')
    )
    .join('')
    .replace(/\s{2,}/g, ' ');
}

// Nhãn ô đỏ: viết hoa toàn bộ nhưng giữ "TEDx " (x thường, có dấu cách).
export function formatTickerTag(tag) {
  return normalizeTedx(String(tag || '').toLocaleUpperCase('vi-VN')).trim();
}

export default function EventBanner() {
  const { lang } = useLanguage();
  const [items, setItems] = useState(getInitialTicker);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [desktopScaleX, setDesktopScaleX] = useState(1);
  const [tagScaleX, setTagScaleX] = useState(1);
  const desktopWrapRef = useRef(null);
  const desktopTextRef = useRef(null);
  const tagWrapRef = useRef(null);
  const tagTextRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return undefined;

    const loadTicker = () => {
      fetch('/api/fanpage-updates', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && Array.isArray(data?.ticker) && data.ticker.length > 0) {
            setItems(data.ticker);
          }
        })
        .catch(() => {});
    };

    loadTicker();
    let lastFetchAt = Date.now();
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchAt > 60_000) {
        lastFetchAt = Date.now();
        loadTicker();
      }
    };
    const refreshTimer = setInterval(() => {
      lastFetchAt = Date.now();
      loadTicker();
    }, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshIfStale);
    window.addEventListener('focus', refreshIfStale);
    return () => {
      active = false;
      clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', refreshIfStale);
      window.removeEventListener('focus', refreshIfStale);
    };
  }, []);

  useEffect(() => {
    if (isPaused || items.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [isPaused, items.length]);

  const safeIndex = items.length > 0 ? activeIndex % items.length : 0;
  const currentItem = items[safeIndex] || null;
  const itemKey = currentItem?.id || `idx-${safeIndex}`;
  const displayTag = formatTickerTag(
    (lang === 'en' ? currentItem?.tagEn : currentItem?.tag) || currentItem?.tag || 'TIN TỨC'
  );
  const displayText = normalizeTedx(
    (lang === 'en' ? currentItem?.textEn : currentItem?.text) || currentItem?.text || ''
  );
  const isExternal = Boolean(currentItem?.href && currentItem.href.startsWith('http'));

  // Nhãn dài: thu hẹp chiều ngang (scaleX), giữ nguyên chiều dọc và kích thước ô đỏ.
  const updateTagScale = useCallback(() => {
    const wrap = tagWrapRef.current;
    const textEl = tagTextRef.current;
    if (!wrap || !textEl) return;
    const availW = wrap.clientWidth;
    const naturalW = textEl.scrollWidth;
    if (availW > 0 && naturalW > availW) {
      setTagScaleX(Math.max(0.5, Number((availW / naturalW).toFixed(4))));
    } else {
      setTagScaleX(1);
    }
  }, []);

  const updateDesktopScale = useCallback(() => {
    const wrap = desktopWrapRef.current;
    const textEl = desktopTextRef.current;
    if (!wrap || !textEl) return;
    const availW = wrap.clientWidth;
    const naturalW = textEl.scrollWidth;
    if (availW > 0 && naturalW > availW) {
      setDesktopScaleX(Math.max(0.45, Number((availW / naturalW).toFixed(4))));
    } else {
      setDesktopScaleX(1);
    }
  }, []);

  useIsoLayoutEffect(() => {
    updateTagScale();
    updateDesktopScale();
    const onResize = () => {
      updateTagScale();
      updateDesktopScale();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [displayTag, displayText, itemKey, updateTagScale, updateDesktopScale]);

  return (
    <div
      className="w-full overflow-x-clip bg-[#050715] border-b border-white/15 py-1 px-2 sm:px-6 font-manrope"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="max-w-7xl mx-auto">
        {currentItem && (
          <a
            href={currentItem.href || '#cap-nhat-fanpage'}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            data-testid="event-banner-ticker"
            className="group relative flex items-center h-6 sm:h-8 rounded-md overflow-hidden bg-white shadow-md min-w-0"
          >
            {/* Ô trái cố định kích thước: Mobile hẹp hơn (82px) để mở rộng vùng trắng, PC giữ nguyên 138px */}
            <div
              data-testid="vtv-ticker-category"
              className="relative z-10 w-[82px] sm:w-[138px] h-full flex items-center justify-center pl-2 pr-3 sm:pl-3 sm:pr-5 shrink-0"
              style={{
                background: 'linear-gradient(135deg, #EB0028 0%, #B71C1C 100%)',
                clipPath: 'polygon(0 0, calc(100% - 11px) 0, 100% 100%, 0 100%)',
              }}
            >
              <div ref={tagWrapRef} className="w-full min-w-0 overflow-hidden flex items-center justify-center">
                <span
                  ref={tagTextRef}
                  data-testid="vtv-ticker-category-text"
                  style={{ transform: `scaleX(${tagScaleX})`, transformOrigin: 'center center' }}
                  className="inline-block font-unbounded font-black text-[8.5px] sm:text-[11px] text-white tracking-wider whitespace-nowrap drop-shadow-sm"
                >
                  {displayTag}
                </span>
              </div>
            </div>

            {/* Khu vực phải: Mobile chạy ngang marquee, PC trượt dọc mỗi 6s */}
            <div className="relative flex-1 h-full overflow-hidden flex items-center min-w-0 pl-2 sm:pl-3.5 pr-1.5 sm:pr-2">
              <div
                data-testid="vtv-ticker-mobile-marquee"
                className="flex sm:hidden flex-1 overflow-hidden items-center min-w-0"
              >
                <div
                  key={`m-${itemKey}`}
                  className="inline-flex w-max items-center whitespace-nowrap animate-[vtv-marquee_14s_linear_infinite]"
                >
                  <span className="font-manrope font-bold text-[10.5px] text-[#0f172a] pr-10">
                    {displayText}
                  </span>
                  <span
                    aria-hidden="true"
                    className="font-manrope font-bold text-[10.5px] text-[#0f172a] pr-10"
                  >
                    {displayText}
                  </span>
                </div>
              </div>

              <div
                ref={desktopWrapRef}
                className="hidden sm:flex flex-1 min-w-0 items-center overflow-hidden"
              >
                <div
                  key={`d-${itemKey}`}
                  className="w-full min-w-0 overflow-hidden flex items-center animate-[vtv-slide-up_0.45s_cubic-bezier(0.16,1,0.3,1)_both]"
                >
                  <span
                    ref={desktopTextRef}
                    data-testid="vtv-ticker-desktop-text"
                    style={{
                      transform: `scaleX(${desktopScaleX})`,
                      transformOrigin: 'left center',
                    }}
                    className="inline-block whitespace-nowrap font-manrope font-bold text-xs text-[#0f172a]"
                  >
                    {displayText}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 group-hover:text-[#EB0028] group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
            </div>
          </a>
        )}
      </div>
    </div>
  );
}
