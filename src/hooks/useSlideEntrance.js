import { useState, useEffect, useRef } from 'react';
import { ambientPlayer } from '../utils/ambientAudio';

/**
 * Reusable scroll-triggered entrance choreography hook.
 * Latches visibility once-only when entering the viewport (with generous rootMargin
 * and scroll/timer safety failsafe) so tall slides never dim back to idle or flicker
 * on mobile scroll/resize, while continuing to sync Lo-Fi phase audio cleanly.
 */
export function useSlideEntrance({
  threshold = 0.03,
  rootMargin = '180px 0px 180px 0px',
  phaseMode = null,
  initialVisible = false,
} = {}) {
  const ref = useRef(null);
  const [isInView, setIsInView] = useState(initialVisible);
  const hasEnteredRef = useRef(Boolean(initialVisible));
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(Boolean(mq.matches));
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const el = ref.current;
    if (!el) return undefined;

    const latchVisible = () => {
      if (!hasEnteredRef.current) {
        hasEnteredRef.current = true;
        setIsInView(true);
      }
    };

    const checkRectVisibility = () => {
      if (hasEnteredRef.current || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement?.clientHeight || 800;
      // Reveal once element is in, near, or already scrolled past the viewport
      if (rect.height > 0 && rect.top <= vh + 240) {
        latchVisible();
      }
    };

    if (typeof IntersectionObserver !== 'function') {
      latchVisible();
      return undefined;
    }

    const safeThreshold = Math.min(threshold, 0.03);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            latchVisible();
            if (phaseMode) {
              ambientPlayer.setPhaseMode(phaseMode);
            }
          }
        });
      },
      { threshold: safeThreshold, rootMargin }
    );

    observer.observe(el);

    // Passive scroll/resize & mount check so fast flings or viewport resizes never miss an entrance
    const rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(checkRectVisibility) : null;
    const fallbackTimer = setTimeout(latchVisible, 2200);
    window.addEventListener('scroll', checkRectVisibility, { passive: true });
    window.addEventListener('resize', checkRectVisibility, { passive: true });

    return () => {
      observer.disconnect();
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      clearTimeout(fallbackTimer);
      window.removeEventListener('scroll', checkRectVisibility);
      window.removeEventListener('resize', checkRectVisibility);
    };
  }, [threshold, rootMargin, phaseMode]);

  const shouldAnimate = isInView && !reducedMotion;

  return {
    ref,
    isInView: reducedMotion ? true : isInView,
    shouldAnimate,
    reducedMotion,
  };
}

export default useSlideEntrance;
