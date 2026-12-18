/**
 * Authoritative Test Helpers for TEDx NEU Exhibition Landing Page
 * Provides cross-tier verification routines for overflow, typography, accessibility, and interactions.
 */

/**
 * Normalizes strings by replacing carriage returns, standardizing whitespace and quotes.
 * Preserves 100% of Vietnamese characters and diacritics.
 */
export function normalizeText(str) {
  if (!str) return '';
  return str
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Asserts zero horizontal overflow on the current page state.
 * Throws an explicit error with offending element selectors if overflow > 0.
 */
export async function assertZeroHorizontalOverflow(page) {
  const result = await page.evaluate(() => {
    const docWidth = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const overflow = scrollWidth - docWidth;

    if (overflow <= 0) {
      return { hasOverflow: false, overflow: 0, badElements: [] };
    }

    const bad = [];
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      const rect = el.getBoundingClientRect();
      if (rect.right > docWidth + 1) { // 1px threshold for sub-pixel antialiasing
        bad.push({
          tagName: el.tagName,
          id: el.id || '',
          className: (el.className && typeof el.className === 'string') ? el.className.slice(0, 80) : '',
          right: Math.round(rect.right),
          expectedMax: docWidth,
        });
      }
      if (bad.length >= 5) break;
    }

    return { hasOverflow: true, overflow, badElements: bad };
  });

  if (result.hasOverflow) {
    throw new Error(
      `Horizontal overflow detected: ${result.overflow}px exceeding viewport width. Offending elements: ${JSON.stringify(result.badElements)}`
    );
  }
}

/**
 * Asserts that all interactive buttons or links meet the minimum touch target requirement (44x44px).
 * Per WCAG 2.1 Success Criterion 2.5.5 / 2.5.8.
 */
export async function assertMinimumTouchTargets(page, selector, minWidth = 44, minHeight = 44) {
  const locators = page.locator(selector);
  const count = await locators.count();

  for (let i = 0; i < count; i++) {
    const el = locators.nth(i);
    const isVis = await el.isVisible().catch(() => false);
    if (!isVis) continue;

    const box = await el.boundingBox();
    if (box) {
      if (box.width < minWidth || box.height < minHeight) {
        throw new Error(
          `Touch target too small on ${selector} index ${i}: width=${box.width}px, height=${box.height}px (minimum is ${minWidth}x${minHeight}px)`
        );
      }
    }
  }
}

/**
 * Asserts that a text element is selectable by the user (computed user-select !== 'none').
 */
export async function assertTextSelectable(page, selector) {
  const isSelectable = await page.locator(selector).first().evaluate((el) => {
    const style = window.getComputedStyle(el);
    return style.userSelect !== 'none' && style.webkitUserSelect !== 'none';
  });

  if (!isSelectable) {
    throw new Error(`Element matching ${selector} has user-select: none, violating DOM text separation requirement.`);
  }
}

/**
 * Measures animation smoothness and frame durations during scrolling.
 */
export async function measureScrollPerformance(page, totalScrollDistance = 2000, steps = 10) {
  return await page.evaluate(async ({ totalScrollDistance, steps }) => {
    return new Promise((resolve) => {
      const frameTimes = [];
      let lastTime = performance.now();
      let currentStep = 0;
      const stepDistance = totalScrollDistance / steps;

      function onFrame() {
        const now = performance.now();
        if (currentStep > 0) {
          frameTimes.push(now - lastTime);
        }
        lastTime = now;

        if (currentStep < steps) {
          window.scrollBy({ top: stepDistance, left: 0, behavior: 'instant' });
          currentStep++;
          requestAnimationFrame(onFrame);
        } else {
          const validFrames = frameTimes.length > 0 ? frameTimes : [16.6];
          const avgFrameTime = validFrames.reduce((a, b) => a + b, 0) / validFrames.length;
          const slowFrames = validFrames.filter((t) => t > 33.3).length; // slower than 30fps
          resolve({
            avgFrameTime,
            fps: Math.round(1000 / Math.max(avgFrameTime, 1)),
            slowFrames,
            totalFrames: validFrames.length,
          });
        }
      }

      requestAnimationFrame(() => {
        lastTime = performance.now();
        requestAnimationFrame(onFrame);
      });
    });
  }, { totalScrollDistance, steps });
}
