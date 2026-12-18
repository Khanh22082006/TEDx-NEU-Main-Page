import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { expect } from '@playwright/test';

export const E2E_VIEWPORTS = {
  mobileMin: { name: '320x568', width: 320, height: 568 },
  mobileSmall: { name: '375x812', width: 375, height: 812 },
  mobileStandard: { name: '390x844', width: 390, height: 844 },
  tabletPortrait: { name: '768x1024', width: 768, height: 1024 },
  tabletMaxMobile: { name: '1023x768', width: 1023, height: 768 },
  desktopNarrow: { name: '1024x768', width: 1024, height: 768 },
  desktopLaptop: { name: '1280x720', width: 1280, height: 720 },
  desktopStandard: { name: '1440x900', width: 1440, height: 900 },
  desktopFhd: { name: '1920x1080', width: 1920, height: 1080 },
  desktopQhd: { name: '2560x1440', width: 2560, height: 1440 },
  desktop4k: { name: '3840x2160', width: 3840, height: 2160 },
};

export const DESKTOP_PSD_ASPECT_RATIOS = {
  'slide-01': { expected: 1920 / 1080, min: 1.68, max: 1.88, label: '16:9' },
  'slide-02': { expected: 1920 / 1080, min: 1.68, max: 1.88, label: '16:9' },
  'slide-03': { expected: 1920 / 1080, min: 1.68, max: 1.88, label: '16:9' },
  'slide-04': { expected: 1920 / 1200, min: 0.81, max: 2.30, label: 'Flexible Height (~100vh)' },
  'slide-05': { expected: 1920 / 1080, min: 1.68, max: 1.88, label: '16:9' },
  'slide-06': { expected: 1920 / 1200, min: 0.81, max: 2.30, label: 'Flexible Height (~100vh)' },
  'slide-07': { expected: 1920 / 1080, min: 1.25, max: 2.30, label: 'Flexible Height (~100vh)' },
  'slide-08': { expected: 1920 / 1080, min: 1.68, max: 1.88, label: '16:9' },
  'slide-09': { expected: 1920 / 1400, min: 0.64, max: 2.30, label: 'Flexible Height (~100vh)' },
};

export const TARGET_DISPLAY_HEADINGS = [
  { sectionId: 'slide-01', text: 'RẠN', tag: 'h1' },
  { sectionId: 'slide-02', text: 'SƠ ĐỒ TRIỂN LÃM' },
  { sectionId: 'slide-03', text: 'KHẢI' },
  { sectionId: 'slide-04', text: 'TINH KHẢM' },
  { sectionId: 'slide-05', text: 'NGƯỠNG' },
  { sectionId: 'slide-06', text: 'GIAO RANH' },
  { sectionId: 'slide-07', text: 'RẠN SINH' },
  { sectionId: 'slide-08', text: 'RẠNG', pattern: /^RẠN(G)?$/i },
  { sectionId: 'slide-09', text: 'CHIẾU TỰ' },
  { sectionId: 'slide-09', text: 'NHÃN RẠNG' },
];

export async function getTargetDisplayHeading(sectionLocator, item) {
  if (item.tag) {
    const tagged = sectionLocator.locator(item.tag).filter({ hasText: item.pattern || item.text });
    if ((await tagged.count()) > 0) {
      return tagged.first();
    }
  }
  const escaped = item.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactRegex = item.pattern || new RegExp(`^\\s*${escaped}\\s*$`, 'i');
  for (const tag of ['h1', 'h2', 'h3']) {
    const exactLoc = sectionLocator.locator(tag).filter({ hasText: exactRegex });
    if ((await exactLoc.count()) > 0) {
      return exactLoc.first();
    }
  }
  for (const tag of ['h1', 'h2', 'h3']) {
    const partialLoc = sectionLocator.locator(tag).filter({ hasText: item.pattern || item.text });
    if ((await partialLoc.count()) > 0) {
      return partialLoc.first();
    }
  }
  return sectionLocator.locator('h1, h2, h3').filter({ hasText: item.pattern || item.text }).first();
}

export function findDisallowedDatesInAporiaText(rawText) {
  const text = normalizeText(rawText || '');
  const hits = [];

  const addMatches = (regex, kind) => {
    const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
    const re = new RegExp(regex.source, flags);
    let m;
    while ((m = re.exec(text)) !== null) {
      hits.push(`${kind}:${m[0].trim()}`);
    }
  };

  addMatches(/(?<![\p{L}\p{N}\/.-])(?:20\d{2}[/-](?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])|(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:20\d{2}|\d{2})|(?:0?[1-9]|1[0-2])[/-]20\d{2})(?![\p{L}\p{N}\/.-])/u, 'year-date');
  addMatches(/(?<![\p{L}\p{N}\/.-])(?:18|25|26)[/-](?:11|12)(?![\p{L}\p{N}\/.-])/u, 'event-date');
  addMatches(/(?<![\p{L}\p{N}])(?:tháng\s*(?:0?[1-9]|1[0-2]|một|hai|ba|tư|năm|sáu|bảy|tám|chín|mười(?:\s+một|\s+hai)?)|thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s*nhật|ngày\s+\d{1,2}(?:[/-]\d{1,2})?)(?![\p{L}\p{N}])/iu, 'vi-date-cue');

  const dmRe = /(?<![\p{L}\p{N}\/.-])(\d{1,2})([/-])(\d{1,2})(?![\p{L}\p{N}\/.-])/gu;
  let dm;
  while ((dm = dmRe.exec(text)) !== null) {
    const full = dm[0];
    const day = Number(dm[1]);
    const sep = dm[2];
    const month = Number(dm[3]);
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;

    const before = text.slice(Math.max(0, dm.index - 32), dm.index);
    const hasDateCueBefore = /(?:ngày|vào|lúc|dự\s*kiến|diễn\s*ra|tổ\s*chức|mở\s*cửa|từ|đến)\s*$/iu.test(before);
    const hasRatioCueBefore = /(?:đợt|phần|giai\s*đoạn|bước|vòng|chặng|tập|trang|mục|đánh\s*giá|điểm|t[ỉỷ]\s*lệ|hỗ\s*trợ)\s*$/iu.test(before);

    if (hasRatioCueBefore && !hasDateCueBefore) continue;
    if (full === '24/7' && !hasDateCueBefore) continue;
    if (sep === '/' && day === month && day <= 10 && !hasDateCueBefore) continue;
    if (sep === '/' && day <= 4 && month <= 4 && dm[1].length === 1 && dm[3].length === 1 && !hasDateCueBefore) continue;

    hits.push(`dm-date:${full}`);
  }

  return Array.from(new Set(hits));
}

export const FORBIDDEN_TIME_DATE_VENUE_PATTERNS = [
  { label: 'legacy 9h - 20h30', pattern: /9h\s*-\s*20h30/i },
  { label: 'legacy 18/12', pattern: /18\/12(\/2026)?/i },
  { label: 'legacy 25/12', pattern: /25\/12(\/2026)?/i },
  { label: 'legacy Toa A2', pattern: /Tòa A2/i },
  { label: 'legacy Toa nha The Ky', pattern: /Tòa nhà Thế Kỷ/i },
  { label: 'legacy du kien noi bo', pattern: /dự kiến nội bộ/i },
];

export const FORBIDDEN_DEMO_NAMING_PATTERNS = [
  { label: 'legacy TEDx NEU Talk / TEDx Talk', pattern: /TEDx\s+(?:NEU\s+)?Talk/i },
  { label: 'demo wording', pattern: /\bdemo\b/i },
  { label: 'thu nghiem wording', pattern: /thử nghiệm/i },
  { label: 'mo phong wording', pattern: /mô phỏng/i },
  { label: 'xem truoc wording', pattern: /xem trước/i },
  { label: 'Pre-production wording', pattern: /Pre-production/i },
];

export const SIMULATOR_FORBIDDEN_STRINGS = [
  'Mảnh ghép đã gom',
  'THE UNIVERSE IN YOUR EYES',
  '4 trụ cột định hình nhận thức',
  'Kéo thanh trượt để di chuyển góc đứng xem Agamograph',
  'Sunshine View',
  'Midnight View',
  'STELLAR CONSCIOUSNESS',
  'BƯỚC 01',
  'Khối đồ vật ngổn ngang',
  'Bóng đổ chữ G trên bức vách',
  'Ma trận chữ đối lập',
  'BỘ LỌC ĐANG BẬT',
];

export const SIMULATOR_FORBIDDEN_EMOJIS = ['🐟', '🦅', '📼', '♟️', '🎴', '🖊️', '💿'];

export function normalizeText(str) {
  if (!str) return '';
  return str
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function attachErrorListeners(page, { ignoreStatusCodes = [] } = {}) {
  const pageErrors = [];
  const consoleErrors = [];
  const ignoredCodes = new Set(ignoreStatusCodes.map(Number));

  const onPageError = (err) => pageErrors.push(err?.message || String(err));
  const onConsole = (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (ignoredCodes.size > 0) {
      const statusMatch = text.match(/responded with a status of (\d{3})/i);
      if (statusMatch && ignoredCodes.has(Number(statusMatch[1]))) {
        return;
      }
    }
    consoleErrors.push(text);
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);

  return {
    pageErrors,
    consoleErrors,
    cleanup: () => {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
    },
  };
}

export async function gotoHomeAndReady(page, { reducedMotion = false, query = '' } = {}) {
  if (reducedMotion) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
  const targetUrl = query ? `/${query.startsWith('?') ? query : `?${query}`}` : '/';
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('#slide-01').waitFor({ state: 'visible', timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
}

export async function scrollInstantTo(page, targetY) {
  await page.evaluate(async (y) => {
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const clamped = Math.max(0, Math.min(y, maxY));
    window.scrollTo({ top: clamped, left: 0, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, targetY);
}

export async function waitForScrollSettle(page, timeoutMs = 4500) {
  await page.evaluate(async (timeout) => {
    await new Promise((r) => setTimeout(r, 150));
    const start = performance.now();
    let stableFrames = 0;
    let lastY = window.scrollY;
    while (performance.now() - start < timeout) {
      await new Promise((r) => requestAnimationFrame(r));
      const curY = window.scrollY;
      if (Math.abs(curY - lastY) <= 1) {
        stableFrames++;
        if (stableFrames >= 4) return;
      } else {
        stableFrames = 0;
      }
      lastY = curY;
    }
  }, timeoutMs);
}

export async function waitForSectionVisualReady(page, sectionLocator) {
  await page.evaluate(() => document.fonts.ready);
  await sectionLocator.evaluate(async (el) => {
    const imgs = Array.from(el.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        if (img.loading === 'lazy') img.loading = 'eager';
        if (!img.complete) {
          await new Promise((res) => {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 3500);
          });
        }
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
      })
    );
  });
  await expect
    .poll(
      async () =>
        sectionLocator.evaluate((el) => {
          const targets = Array.from(el.querySelectorAll('h1, h2, h3, [data-testid="anaglyph-card"]')).filter(
            (t) => t.getClientRects().length > 0
          );
          if (!targets.length) return 1;
          return Math.min(
            ...targets.map((t) => {
              let cur = t;
              let op = 1;
              while (cur && cur !== el.parentElement) {
                op *= parseFloat(getComputedStyle(cur).opacity || '1');
                cur = cur.parentElement;
              }
              return op;
            })
          );
        }),
      { timeout: 4000 }
    )
    .toBeGreaterThanOrEqual(0.95);
}

export async function scrollToSectionAndReady(page, sectionSelector) {
  const section = page.locator(sectionSelector).first();
  await section.waitFor({ state: 'attached', timeout: 10000 });
  const targetY = await section.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const header = document.querySelector('header');
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    return Math.max(0, rect.top + window.scrollY - Math.min(headerHeight, 120));
  });
  await scrollInstantTo(page, targetY);
  await waitForSectionVisualReady(page, section);
  return section;
}

/* ============================================================================
 * R4: Slide 04 Integrated Living Nebula Eye Helpers (Standalone #nebula-eye retired)
 * ========================================================================== */

export async function assertStandaloneNebulaRemoved(page) {
  await expect(
    page.locator('#nebula-eye, [data-testid="nebula-eye-runway"], [data-testid="nebula-eye-sticky"]')
  ).toHaveCount(0);
}

export async function getSlide04NebulaState(page) {
  return page.evaluate(() => {
    const slide04 = document.getElementById('slide-04');
    const eye = slide04?.querySelector('[data-testid="slide04-nebula-eye"]');
    if (!slide04 || !eye) return null;

    const slideRect = slide04.getBoundingClientRect();
    const eyeRect = eye.getBoundingClientRect();
    const eyeStyle = getComputedStyle(eye);

    const tracked = [eye, ...Array.from(eye.querySelectorAll('img, canvas, svg, [data-eye-layer], [data-eye-state], div'))]
      .slice(0, 24)
      .map((el) => {
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName,
          state: el.getAttribute('data-eye-state') || '',
          phase: el.getAttribute('data-eye-phase') || el.getAttribute('data-mode') || '',
          transform: cs.transform,
          filter: cs.filter,
          opacity: cs.opacity,
          inlineStyle: el.getAttribute('style') || '',
        };
      });

    const interactiveNodes = [
      eye,
      ...Array.from(
        eye.querySelectorAll(
          'button, [role="button"], [data-eye-state], [data-eye-mode], [data-eye-phase], [data-mode], [data-pointer-x], [data-pointer-y], [data-focal-x], [data-focal-y], [aria-pressed], [aria-label], [style*="--"]'
        )
      ),
    ];
    const seenNodes = new Set();
    const interactiveRecords = [];
    for (const el of interactiveNodes) {
      if (seenNodes.has(el)) continue;
      seenNodes.add(el);
      const nodeAttrs = {};
      for (const a of el.attributes) {
        if (
          (a.name.startsWith('data-') || a.name.startsWith('aria-')) &&
          a.name !== 'data-testid' &&
          a.name !== 'data-progress' &&
          a.name !== 'data-scale'
        ) {
          nodeAttrs[a.name] = a.value;
        }
      }
      const cssVars = {};
      if (el.style) {
        for (let i = 0; i < el.style.length; i++) {
          const prop = el.style[i];
          if (prop && prop.startsWith('--')) {
            cssVars[prop] = el.style.getPropertyValue(prop);
          }
        }
      }
      interactiveRecords.push({
        tag: el.tagName,
        attrs: nodeAttrs,
        cssVars,
        className: typeof el.className === 'string' ? el.className : '',
        text: (el.innerText || '').trim(),
      });
    }

    const imgs = Array.from(eye.querySelectorAll('img')).map((img) => ({
      src: img.currentSrc || img.getAttribute('src') || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      mixBlendMode: getComputedStyle(img).mixBlendMode,
    }));

    const canvases = Array.from(eye.querySelectorAll('canvas'));
    let canvasSignature = '';
    for (const c of canvases) {
      try {
        const ctx = c.getContext('2d');
        if (ctx && c.width > 0 && c.height > 0) {
          const cx = Math.floor(c.width / 2);
          const cy = Math.floor(c.height / 2);
          const data = ctx.getImageData(Math.max(0, cx - 2), Math.max(0, cy - 2), 4, 4).data;
          canvasSignature += Array.from(data).slice(0, 16).join(',');
        }
      } catch {
        // Ignore non-2d or cross-origin canvas
      }
    }

    const attrs = {};
    for (const a of eye.attributes) {
      if (a.name.startsWith('data-') || a.name.startsWith('aria-')) {
        attrs[a.name] = a.value;
      }
    }

    const hasNaN = tracked.some((t) => /NaN/i.test(t.transform) || /NaN/i.test(t.inlineStyle));

    return {
      slideTop: slideRect.top,
      slideBottom: slideRect.bottom,
      slideHeight: slideRect.height,
      eyeWidth: eyeRect.width,
      eyeHeight: eyeRect.height,
      eyeTop: eyeRect.top,
      eyeBottom: eyeRect.bottom,
      eyeCenterYRatio: slideRect.height > 0 ? (eyeRect.top + eyeRect.height / 2 - slideRect.top) / slideRect.height : 0,
      opacity: parseFloat(eyeStyle.opacity || '1'),
      attrs,
      imgs,
      canvasCount: canvases.length,
      canvasSignature,
      trackedSignature: JSON.stringify(tracked),
      interactiveSignature: JSON.stringify(interactiveRecords),
      text: (eye.innerText || '').trim(),
      hasNaN,
    };
  });
}

export async function sampleSlide04NebulaMotion(page, durationMs = 450) {
  const first = await getSlide04NebulaState(page);
  expect(first, '[data-testid="slide04-nebula-eye"] must exist inside #slide-04').not.toBeNull();
  const samples = [first];
  const stepMs = Math.max(120, Math.floor(durationMs / 3));
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(stepMs);
    const next = await getSlide04NebulaState(page);
    expect(next).not.toBeNull();
    samples.push(next);
  }
  const distinctSignatures = new Set(samples.map((s) => `${s.trackedSignature}|${s.canvasSignature}`));
  return {
    samples,
    changedOverTime: distinctSignatures.size > 1,
    hasNaN: samples.some((s) => s.hasNaN),
  };
}

export async function interactWithSlide04NebulaEye(page) {
  const eye = page.locator('#slide-04 [data-testid="slide04-nebula-eye"]').first();
  await expect(eye).toBeVisible();
  const box = await eye.boundingBox();
  expect(box).not.toBeNull();
  expect(box.width).toBeGreaterThan(100);
  expect(box.height).toBeGreaterThan(100);

  // Sample idle frames before interaction so continuous idle RAF motion cannot masquerade as pointer/click interactivity
  const idleSampleA = await getSlide04NebulaState(page);
  await page.waitForTimeout(90);
  const idleSampleB = await getSlide04NebulaState(page);
  const isIdleAnimating =
    idleSampleA.trackedSignature !== idleSampleB.trackedSignature ||
    idleSampleA.canvasSignature !== idleSampleB.canvasSignature;

  const beforeMove = idleSampleB;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.35, { steps: 5 });
  await page.waitForTimeout(80);
  const leftState = await getSlide04NebulaState(page);

  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.65, { steps: 5 });
  await page.waitForTimeout(80);
  const rightState = await getSlide04NebulaState(page);

  const modeBtn = eye.locator('button, [role="button"]').first();
  if ((await modeBtn.count()) > 0 && (await modeBtn.isVisible().catch(() => false))) {
    await modeBtn.click();
  } else {
    await eye.click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
  }
  await page.waitForTimeout(120);
  const afterClick = await getSlide04NebulaState(page);

  const pointerInteractiveAttrChanged = leftState.interactiveSignature !== rightState.interactiveSignature;
  const clickInteractiveAttrChanged = afterClick.interactiveSignature !== rightState.interactiveSignature;

  const pointerTransformChangedWithoutIdle =
    !isIdleAnimating &&
    (leftState.trackedSignature !== rightState.trackedSignature ||
      leftState.canvasSignature !== rightState.canvasSignature);
  const clickTransformChangedWithoutIdle =
    !isIdleAnimating &&
    (afterClick.trackedSignature !== rightState.trackedSignature ||
      afterClick.canvasSignature !== rightState.canvasSignature);

  return {
    beforeMove,
    leftState,
    rightState,
    afterClick,
    isIdleAnimating,
    pointerChanged: pointerInteractiveAttrChanged || pointerTransformChangedWithoutIdle,
    clickChanged: clickInteractiveAttrChanged || clickTransformChangedWithoutIdle,
  };
}

/* ============================================================================
 * R1 & R2: PSD Aspect Ratios, Translucent Glass Panels, Seams & Layering
 * ========================================================================== */

export async function assertDesktopSlideAspectRatio(page, sectionId, customBounds = null) {
  const bounds = customBounds || DESKTOP_PSD_ASPECT_RATIOS[sectionId];
  expect(bounds, `Missing PSD aspect ratio spec for ${sectionId}`).toBeTruthy();

  const metrics = await page.locator(`#${sectionId}`).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { width: r.width, height: r.height, ratio: r.height > 0 ? r.width / r.height : 0 };
  });

  expect(metrics.width, `#${sectionId} width must be > 0`).toBeGreaterThan(0);
  expect(metrics.height, `#${sectionId} height must be > 0`).toBeGreaterThan(0);
  expect(
    metrics.ratio,
    `#${sectionId} desktop ratio (${metrics.width.toFixed(0)}x${metrics.height.toFixed(0)} => ${metrics.ratio.toFixed(3)}) must match PSD ${bounds.label} [${bounds.min}, ${bounds.max}]`
  ).toBeGreaterThanOrEqual(bounds.min);
  expect(
    metrics.ratio,
    `#${sectionId} desktop ratio (${metrics.width.toFixed(0)}x${metrics.height.toFixed(0)} => ${metrics.ratio.toFixed(3)}) must match PSD ${bounds.label} [${bounds.min}, ${bounds.max}]`
  ).toBeLessThanOrEqual(bounds.max);
  return metrics;
}

export async function assertGlassPsdPanel(locator, label = '.glass-psd-panel') {
  const info = await locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const alphas = [];
    const extractAlphas = (str) => {
      if (!str || str === 'none' || str === 'transparent') return;
      const rgbaMatches = str.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)/gi);
      for (const m of rgbaMatches) {
        alphas.push(m[4] !== undefined ? parseFloat(m[4]) : 1);
      }
    };
    extractAlphas(cs.backgroundColor);
    extractAlphas(cs.backgroundImage);

    const maxAlpha = alphas.length > 0 ? Math.max(...alphas) : 0;
    const backdrop = cs.backdropFilter && cs.backdropFilter !== 'none' ? cs.backdropFilter : cs.webkitBackdropFilter || 'none';
    const borderTop = parseFloat(cs.borderTopWidth || '0');
    const borderRadius = parseFloat(cs.borderTopLeftRadius || '0');

    return {
      backdrop,
      maxAlpha,
      borderTop,
      borderRadius,
      boxShadow: cs.boxShadow,
      bgColor: cs.backgroundColor,
    };
  });

  expect(info.backdrop, `${label} must apply backdrop-filter blur`).toMatch(/blur\(/i);
  expect(
    info.maxAlpha,
    `${label} background must remain translucent (max alpha ${info.maxAlpha}, bg=${info.bgColor})`
  ).toBeLessThanOrEqual(0.45);
  expect(info.borderTop, `${label} must include visible glass border`).toBeGreaterThanOrEqual(1);
  expect(info.borderRadius, `${label} must preserve rounded PSD corners`).toBeGreaterThanOrEqual(16);
  return info;
}

export async function assertNoOpaqueDarkSeamBand(sectionLocator, label = 'section') {
  const offenders = await sectionLocator.evaluate((sec) => {
    const sRect = sec.getBoundingClientRect();
    const bad = [];
    const divs = Array.from(sec.querySelectorAll('div'));
    for (const d of divs) {
      const cs = getComputedStyle(d);
      if (cs.pointerEvents !== 'none') continue;
      const r = d.getBoundingClientRect();
      if (r.width < sRect.width * 0.85 || r.height < 40) continue;

      const m = cs.backgroundColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (m) {
        const [red, green, blue] = [Number(m[1]), Number(m[2]), Number(m[3])];
        const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
        const isDark = red <= 20 && green <= 20 && blue <= 32;
        if (isDark && alpha >= 0.85 && cs.backgroundImage === 'none') {
          bad.push({ bgColor: cs.backgroundColor, height: Math.round(r.height) });
        }
      }

      if (cs.backgroundImage.includes('linear-gradient')) {
        // Detect abrupt solid #090B14 / #000000 opaque band (no transparent stop)
        const stops = Array.from(cs.backgroundImage.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)/gi));
        const hasTransparentStop = stops.some((s) => s[4] !== undefined && parseFloat(s[4]) <= 0.15) || cs.backgroundImage.includes('transparent');
        const allOpaqueDark =
          stops.length >= 2 &&
          stops.every((s) => Number(s[1]) <= 20 && Number(s[2]) <= 20 && Number(s[3]) <= 32 && (s[4] === undefined || parseFloat(s[4]) >= 0.85));
        if (!hasTransparentStop && allOpaqueDark && r.height >= sRect.height * 0.12) {
          bad.push({ gradient: cs.backgroundImage.slice(0, 120), height: Math.round(r.height) });
        }
      }
    }
    return bad;
  });

  expect(offenders, `${label} must not contain opaque dark seam/fill overlays: ${JSON.stringify(offenders)}`).toEqual([]);
}

export async function assertSlide06WaveCrestLayering(page) {
  const slide06 = page.locator('#slide-06');
  const crestImg = slide06.locator('img[src*="wave-crest"]').first();
  await expect(crestImg, '#slide-06 wave-crest foreground overlay must exist').toBeAttached();

  const audit = await slide06.evaluate(() => {
    const root = document.getElementById('slide-06');
    const crest = root?.querySelector('img[src*="wave-crest"]');
    const heading = Array.from(root?.querySelectorAll('h1, h2, h3') || []).find((h) =>
      /^\s*GIAO RANH\s*$/i.test(h.innerText)
    );
    if (!root || !crest || !heading) return { missing: true, hasCrest: !!crest, hasHeading: !!heading };

    const crestCs = getComputedStyle(crest);
    const headingCs = getComputedStyle(heading);
    const crestRect = crest.getBoundingClientRect();
    const headingRect = heading.getBoundingClientRect();

    const createsStackingContext = (el) => {
      if (!el || el === root) return el === root;
      const cs = getComputedStyle(el);
      const pos = cs.position;
      const zInt = parseInt(cs.zIndex, 10);
      const hasIntZ = cs.zIndex !== 'auto' && !Number.isNaN(zInt);
      if (pos !== 'static' && hasIntZ) return true;
      if (pos === 'fixed' || pos === 'sticky') return true;
      const parentDisplay = el.parentElement ? getComputedStyle(el.parentElement).display : '';
      if ((parentDisplay.includes('flex') || parentDisplay.includes('grid')) && hasIntZ) return true;
      if (parseFloat(cs.opacity || '1') < 1) return true;
      if (cs.transform !== 'none') return true;
      if (cs.filter !== 'none') return true;
      if (cs.isolation === 'isolate') return true;
      if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') return true;
      if (cs.clipPath && cs.clipPath !== 'none') return true;
      if ((cs.mask && cs.mask !== 'none') || (cs.webkitMaskImage && cs.webkitMaskImage !== 'none')) return true;
      if (cs.perspective && cs.perspective !== 'none') return true;
      if (cs.contain && /(layout|paint|strict|content)/.test(cs.contain)) return true;
      if (cs.willChange && /(transform|opacity|filter|z-index)/.test(cs.willChange)) return true;
      return false;
    };

    const getStackingChain = (el) => {
      const chain = [];
      let cur = el;
      while (cur && cur !== root) {
        const cs = getComputedStyle(cur);
        const zInt = parseInt(cs.zIndex, 10);
        const hasIntZ = cs.zIndex !== 'auto' && !Number.isNaN(zInt);
        const isSc = createsStackingContext(cur);
        const isPos = cs.position !== 'static';
        if (isSc || cur === el) {
          chain.push({
            el: cur,
            z: hasIntZ ? zInt : 0,
            isSc,
            isPos,
          });
        }
        cur = cur.parentElement;
      }
      chain.push({ el: root, z: 0, isSc: true, isPos: true });
      return chain.reverse();
    };

    const comparePaintingOrder = (a, b) => {
      const chainA = getStackingChain(a);
      const chainB = getStackingChain(b);
      let idx = 0;
      while (
        idx + 1 < chainA.length &&
        idx + 1 < chainB.length &&
        chainA[idx + 1].el === chainB[idx + 1].el
      ) {
        idx++;
      }
      const entryA = chainA[Math.min(idx + 1, chainA.length - 1)];
      const entryB = chainB[Math.min(idx + 1, chainB.length - 1)];

      const rank = (entry) => {
        if (entry.z < 0) return { tier: 0, z: entry.z };
        if (entry.z > 0) return { tier: 3, z: entry.z };
        if (entry.isPos || entry.isSc) return { tier: 2, z: 0 };
        return { tier: 1, z: 0 };
      };
      const rA = rank(entryA);
      const rB = rank(entryB);
      if (rB.tier !== rA.tier) return rB.tier - rA.tier;
      if (rB.z !== rA.z) return rB.z - rA.z;
      const pos = entryA.el.compareDocumentPosition(entryB.el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return 1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return -1;
      return 0;
    };

    const orderDiff = comparePaintingOrder(heading, crest);

    return {
      missing: false,
      crestLoaded: crest.complete && crest.naturalWidth > 0,
      crestNaturalWidth: crest.naturalWidth,
      crestPointerEvents: crestCs.pointerEvents,
      crestOpacity: parseFloat(crestCs.opacity || '1'),
      headingUserSelect: headingCs.userSelect,
      crestTop: crestRect.top,
      crestBottom: crestRect.bottom,
      headingTop: headingRect.top,
      headingBottom: headingRect.bottom,
      verticalOverlap: crestRect.top < headingRect.bottom && crestRect.bottom > headingRect.top,
      orderDiff,
      layeredInFront: orderDiff > 0,
    };
  });

  expect(audit.missing, `Slide 06 GIAO RANH heading and wave-crest must exist: ${JSON.stringify(audit)}`).toBe(false);
  expect(audit.crestLoaded, 'wave-crest image must load with naturalWidth > 0').toBe(true);
  expect(audit.crestOpacity, 'wave-crest overlay must be visible').toBeGreaterThan(0.5);
  expect(audit.crestPointerEvents, 'wave-crest overlay must have pointer-events: none').toBe('none');
  expect(audit.headingUserSelect, 'GIAO RANH heading must remain selectable').not.toBe('none');
  expect(audit.verticalOverlap, 'wave-crest must overlap the lower edge of GIAO RANH heading').toBe(true);
  expect(audit.layeredInFront, `wave-crest must paint in front of GIAO RANH (orderDiff=${audit.orderDiff})`).toBe(true);
  return audit;
}

const SLIDE02_STATION_SLUGS = {
  'check in': 'check-in',
  'tinh khảm': 'tinh-kham',
  'giao ranh': 'giao-ranh',
  'rạn sinh': 'ran-sinh',
  'lấy kính': 'lay-kinh',
  'chiếu tự': 'chieu-tu',
  'nhãn rạng': 'nhan-rang',
  'trả kính': 'tra-kinh',
  'check out': 'check-out',
};

export function getSlide02StationControl(slide02, stationName) {
  const normalized = stationName.trim().toLowerCase();
  const slug = SLIDE02_STATION_SLUGS[normalized];
  const escaped = stationName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(escaped.replace(/\s+/g, '\\s+'), 'i');
  const touchByText = slide02.locator('[data-testid="station-touch-control"]:visible').filter({ hasText: rx });
  const touchByAria = slide02.locator(`[data-testid="station-touch-control"][aria-label*="${stationName}" i]:visible`);
  const touchBySlug = slug
    ? slide02.locator(`[data-testid="station-touch-control"][data-station-pin="${slug}"]:visible`)
    : touchByText;
  const desktopHost = slide02.page().locator('#slide-02:not(:has([data-testid="station-touch-control"]:visible))');
  const desktopBySlug = slug
    ? desktopHost.locator(`[data-station-pin="${slug}"]:visible`)
    : desktopHost.locator('[data-station-pin]:visible').filter({ hasText: rx });
  const byText = desktopHost.locator('[data-station-pin]:visible, [data-testid="station-button"]:visible, button:visible').filter({ hasText: rx });
  const byAria = desktopHost.locator(
    `[data-station-pin][aria-label*="${stationName}" i]:visible, [data-testid="station-button"][aria-label*="${stationName}" i]:visible, button[aria-label*="${stationName}" i]:visible, a[aria-label*="${stationName}" i]:visible`
  );
  const byTitle = desktopHost.locator(
    `[data-station-pin][title*="${stationName}" i]:visible, [data-testid="station-button"][title*="${stationName}" i]:visible, button[title*="${stationName}" i]:visible, a[title*="${stationName}" i]:visible`
  );
  return touchBySlug
    .or(touchByText)
    .or(touchByAria)
    .or(desktopBySlug)
    .or(byText)
    .or(byAria)
    .or(byTitle)
    .first();
}

export function getSlide02NodeControl(slide02, nodeId) {
  const shortcut = slide02.locator(`[data-node-shortcut="${nodeId}"]:visible`);
  const canvasNode = slide02.locator(`[data-node="${nodeId}"]:visible`);
  return shortcut.or(canvasNode).first();
}

export async function assertSlide02MapPinGeometry(page) {
  const slide02 = page.locator('#slide-02');
  const mapCanvas = slide02.locator('[data-testid="floorplan-map-canvas"], img[src*="slide-02"]').first();
  await expect(mapCanvas).toBeVisible();

  const metrics = await slide02.evaluate(() => {
    const sec = document.getElementById('slide-02');
    const mapImg =
      sec?.querySelector('img[src*="slide-02"]') ||
      sec?.querySelector('img[alt*="Sơ đồ triển lãm" i]') ||
      sec?.querySelector('img[alt*="mặt bằng" i]');
    const mapContainer =
      sec?.querySelector('[data-testid="floorplan-map-canvas"]') ||
      (mapImg ? mapImg.parentElement?.parentElement || mapImg : null);
    if (!sec || !mapImg || !mapContainer) return { missing: true };

    const mapImgSrc = mapImg.currentSrc || mapImg.getAttribute('src') || '';
    const mapRect = mapContainer.getBoundingClientRect();
    const mapArea = Math.max(1, mapRect.width * mapRect.height);

    const explicitPins = Array.from(sec.querySelectorAll('[data-station-pin]')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none';
    });

    const nodes = Array.from(sec.querySelectorAll('[data-node]')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none';
    });

    const toBox = (el, kind) => {
      const r = el.getBoundingClientRect();
      const tag = (el.tagName || '').toUpperCase();
      return {
        kind,
        pinId: el.getAttribute('data-station-pin') || '',
        nodeId: el.getAttribute('data-node') || '',
        label: (
          el.innerText ||
          el.textContent ||
          el.getAttribute('aria-label') ||
          el.getAttribute('data-station-pin') ||
          el.getAttribute('data-node') ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim(),
        isInteractive:
          tag === 'BUTTON' ||
          tag === 'A' ||
          el.getAttribute('role') === 'button' ||
          el.tabIndex >= 0 ||
          !!el.closest('button, a, [role="button"]'),
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        areaRatio: (r.width * r.height) / mapArea,
        insideMap:
          r.left >= mapRect.left - 4 &&
          r.right <= mapRect.right + 4 &&
          r.top >= mapRect.top - 4 &&
          r.bottom <= mapRect.bottom + 4,
      };
    };

    const pinBoxes = explicitPins.map((el) => toBox(el, 'pin'));
    const nodeBoxes = nodes.map((el) => toBox(el, 'node'));
    const combined = [...pinBoxes, ...nodeBoxes];

    const overlaps = [];
    for (let i = 0; i < combined.length; i++) {
      for (let j = i + 1; j < combined.length; j++) {
        const a = combined[i];
        const b = combined[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 1 && oy > 1) {
          overlaps.push(`${a.kind}:${a.label} <-> ${b.kind}:${b.label} (${ox.toFixed(1)}x${oy.toFixed(1)})`);
        }
      }
    }

    const totalPinAreaRatio = pinBoxes.reduce((sum, p) => sum + p.areaRatio, 0);
    return {
      missing: false,
      mapImgSrc,
      mapLoaded: mapImg.complete && mapImg.naturalWidth > 0,
      pinIds: pinBoxes.map((p) => p.pinId),
      nodeIds: nodeBoxes.map((n) => n.nodeId),
      pinCount: pinBoxes.length,
      nodeCount: nodeBoxes.length,
      totalPinAreaRatio,
      nonInteractivePins: pinBoxes.filter((p) => !p.isInteractive).map((p) => p.pinId || p.label),
      tinyPins: pinBoxes.filter((p) => p.width < 16 || p.height < 16).map((p) => ({ label: p.label, w: p.width, h: p.height })),
      oversizedPins: pinBoxes.filter((p) => p.areaRatio > 0.14).map((p) => ({ label: p.label, ratio: p.areaRatio })),
      outOfMapPins: pinBoxes.filter((p) => !p.insideMap).map((p) => p.label),
      outOfMapNodes: nodeBoxes.filter((n) => !n.insideMap).map((n) => n.label),
      overlaps,
    };
  });

  const expectedPinIds = [
    'check-in',
    'tinh-kham',
    'giao-ranh',
    'ran-sinh',
    'lay-kinh',
    'chieu-tu',
    'nhan-rang',
    'tra-kinh',
    'check-out',
  ];
  const expectedNodeIds = ['1', '2', '3', '4', '5', '6', '7', '8'];

  expect(metrics.missing, 'Slide 02 map container and pure bg plate must exist').toBe(false);
  expect(metrics.mapLoaded, 'Slide 02 pure bg plate must load cleanly').toBe(true);
  expect(metrics.mapImgSrc, 'Slide 02 must render pure bg.{png,webp}, not legacy map-base/map-full').toMatch(/slide-02\/bg\./i);
  expect(metrics.mapImgSrc).not.toMatch(/map-base|map-full/i);
  expect(metrics.pinCount, 'Slide 02 must expose all 9 [data-station-pin] controls on desktop').toBe(9);
  expect(metrics.pinIds).toEqual(expectedPinIds);
  expect(metrics.nodeCount, 'Slide 02 must expose all 8 [data-node] controls').toBe(8);
  expect(metrics.nodeIds).toEqual(expectedNodeIds);
  expect(metrics.nonInteractivePins, `Non-interactive station pins: ${JSON.stringify(metrics.nonInteractivePins)}`).toEqual([]);
  expect(metrics.tinyPins, `Collapsed station pins (<16px): ${JSON.stringify(metrics.tinyPins)}`).toEqual([]);
  expect(metrics.oversizedPins, `Oversized pins obscuring artwork: ${JSON.stringify(metrics.oversizedPins)}`).toEqual([]);
  expect(metrics.totalPinAreaRatio, `Combined pin area (${(metrics.totalPinAreaRatio * 100).toFixed(1)}%) obscures floor plan`).toBeLessThanOrEqual(0.35);
  expect(metrics.outOfMapPins, `Pins outside map frame: ${JSON.stringify(metrics.outOfMapPins)}`).toEqual([]);
  expect(metrics.outOfMapNodes, `Nodes outside map frame: ${JSON.stringify(metrics.outOfMapNodes)}`).toEqual([]);
  expect(metrics.overlaps, `Overlapping pins/nodes detected: ${JSON.stringify(metrics.overlaps)}`).toEqual([]);
  return metrics;
}

export async function assertSlide02PureBackground(page) {
  const slide02 = page.locator('#slide-02');
  const renderedInfo = await slide02.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('#slide-02 img'));
    const bgImg = imgs.find((img) => /slide-02\/bg\./i.test(img.currentSrc || img.getAttribute('src') || ''));
    const legacyImg = imgs.find((img) => /map-base|map-full|legend-full|map-routes/i.test(img.currentSrc || img.getAttribute('src') || ''));
    return {
      hasBg: !!bgImg,
      bgSrc: bgImg ? bgImg.currentSrc || bgImg.getAttribute('src') || '' : '',
      bgComplete: !!(bgImg && bgImg.complete && bgImg.naturalWidth > 0),
      hasLegacyImg: !!legacyImg,
      legacySrc: legacyImg ? legacyImg.currentSrc || legacyImg.getAttribute('src') || '' : '',
    };
  });

  expect(renderedInfo.hasLegacyImg, `Legacy Slide 02 baked map asset found: ${renderedInfo.legacySrc}`).toBe(false);
  expect(renderedInfo.hasBg && renderedInfo.bgComplete, `Slide 02 pure bg image must load: ${JSON.stringify(renderedInfo)}`).toBe(true);
  expect(renderedInfo.bgSrc, 'Slide 02 bg asset must use ?v=20261124 cache bust').toContain('v=20261124');

  const urls = ['/assets/slides/slide-02/bg.webp?v=20261124', '/assets/slides/slide-02/bg.png?v=20261124'];
  const audits = await page.evaluate(async (assetUrls) => {
    const out = [];
    for (const url of assetUrls) {
      const img = new Image();
      img.decoding = 'sync';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error(`Failed to load ${url}`));
        img.src = url;
      });
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }

      const w = 480;
      const h = 270;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;

      let brightWhiteCount = 0;
      let legendWhiteCount = 0;
      let legendPixels = 0;
      let sharpEdgeCount = 0;
      let interiorPixels = 0;
      let titleSharpCount = 0;
      let titlePixels = 0;
      let topBottomIntensitySum = 0;
      let topBottomCount = 0;

      const x0 = Math.floor(w * 0.05);
      const x1 = Math.floor(w * 0.95);
      const y0 = Math.floor(h * 0.22);
      const y1 = Math.floor(h * 0.92);

      const lx0 = Math.floor(w * 0.72);
      const lx1 = Math.floor(w * 0.92);
      const ly0 = Math.floor(h * 0.24);
      const ly1 = Math.floor(h * 0.34);

      const tx0 = Math.floor(w * 0.28);
      const tx1 = Math.floor(w * 0.72);
      const ty0 = Math.floor(h * 0.04);
      const ty1 = Math.floor(h * 0.22);

      const stripRows = Math.max(2, Math.floor(h * 0.015));

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          if (r > 225 && g > 225 && b > 225) brightWhiteCount++;

          if (x >= lx0 && x <= lx1 && y >= ly0 && y <= ly1) {
            legendPixels++;
            if (r > 210 && g > 210 && b > 210) legendWhiteCount++;
          }

          if (y < stripRows || y >= h - stripRows) {
            topBottomIntensitySum += (r + g + b) / 3;
            topBottomCount++;
          }

          if (x > 0) {
            const pIdx = (y * w + (x - 1)) * 4;
            const maxDiff = Math.max(
              Math.abs(r - data[pIdx]),
              Math.abs(g - data[pIdx + 1]),
              Math.abs(b - data[pIdx + 2])
            );

            if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
              interiorPixels++;
              if (maxDiff > 35) sharpEdgeCount++;
            }

            if (x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1) {
              titlePixels++;
              if (maxDiff > 40 && (r > 200 || g > 200 || b > 200)) titleSharpCount++;
            }
          }
        }
      }

      out.push({
        url,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        brightWhiteRatio: brightWhiteCount / (w * h),
        legendHeaderWhiteRatio: legendPixels > 0 ? legendWhiteCount / legendPixels : 0,
        interiorSharpEdgeRatio: interiorPixels > 0 ? sharpEdgeCount / interiorPixels : 0,
        titleSlotSharpEdgeRatio: titlePixels > 0 ? titleSharpCount / titlePixels : 0,
        topBottomAvgIntensity: topBottomCount > 0 ? topBottomIntensitySum / topBottomCount : 0,
      });
    }
    return out;
  }, urls);

  for (const a of audits) {
    expect(a.naturalWidth, `${a.url} naturalWidth`).toBe(1920);
    expect(a.naturalHeight, `${a.url} naturalHeight`).toBe(1080);
    expect(a.brightWhiteRatio, `${a.url} brightWhiteRatio=${a.brightWhiteRatio.toFixed(5)}`).toBeLessThanOrEqual(0.0015);
    expect(a.legendHeaderWhiteRatio, `${a.url} legendHeaderWhiteRatio=${a.legendHeaderWhiteRatio.toFixed(5)}`).toBeLessThanOrEqual(0.005);
    expect(a.interiorSharpEdgeRatio, `${a.url} interiorSharpEdgeRatio=${a.interiorSharpEdgeRatio.toFixed(5)}`).toBeLessThanOrEqual(0.005);
    expect(a.titleSlotSharpEdgeRatio, `${a.url} titleSlotSharpEdgeRatio=${a.titleSlotSharpEdgeRatio.toFixed(5)}`).toBeLessThanOrEqual(0.008);
    expect(a.topBottomAvgIntensity, `${a.url} top/bottom dark bar detected`).toBeGreaterThanOrEqual(15);
  }
  return audits;
}

export async function assertSlide02FloorPlanCompleteness(page) {
  const slide02 = page.locator('#slide-02');
  await expect(slide02.getByRole('heading', { name: /SƠ ĐỒ TRIỂN LÃM/i }).first()).toBeVisible();

  const subtitle = slide02.locator('[data-testid="floorplan-venue-subtitle"]').first();
  await expect(subtitle).toBeVisible();
  expect(normalizeText(await subtitle.innerText())).toBe(
    'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân'
  );

  const queueLine = slide02.locator('[data-testid="floorplan-queue-line"]').first();
  await expect(queueLine).toBeVisible();
  const queueText = await queueLine.evaluate((el) => (el.textContent || '').replace(/\s+/g, ' ').trim());
  expect(queueText).toContain('X');
  expect(queueText).toMatch(/Line\s*check-in/i);

  const walls = slide02.locator('[data-testid="floorplan-walls"]').first();
  await expect(walls).toBeVisible();
  const wallsBox = await walls.boundingBox();
  const isDesktop = (page.viewportSize()?.width || 1280) >= 1024;
  expect(wallsBox.width).toBeGreaterThan(isDesktop ? 100 : 20);
  expect(wallsBox.height).toBeGreaterThan(isDesktop ? 100 : 20);

  const divider = slide02.locator('[data-testid="floorplan-a2-divider"]').first();
  await expect(divider).toBeVisible();
  const divInfo = await divider.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const hasDashedChild = Array.from(el.querySelectorAll('*')).some((c) => {
      const ccs = getComputedStyle(c);
      return !!(c.getAttribute('stroke-dasharray') || ccs.strokeDasharray !== 'none' || ccs.borderLeftStyle === 'dashed' || ccs.borderRightStyle === 'dashed' || ccs.borderStyle === 'dashed');
    });
    return {
      height: r.height,
      isDashed: !!(
        el.getAttribute('stroke-dasharray') ||
        (cs.strokeDasharray && cs.strokeDasharray !== 'none') ||
        cs.borderStyle === 'dashed' ||
        cs.borderLeftStyle === 'dashed' ||
        cs.borderRightStyle === 'dashed' ||
        hasDashedChild
      ),
    };
  });
  expect(divInfo.height).toBeGreaterThan(isDesktop ? 80 : 20);
  expect(divInfo.isDashed, 'floorplan-a2-divider must use dashed styling').toBe(true);

  const hallA2 = slide02.locator('[data-testid="floorplan-hall-a2"]').first();
  await expect(hallA2).toBeVisible();
  expect(await hallA2.evaluate((el) => (el.textContent || '').trim())).toContain('Hội trường A2');

  const legend = slide02.locator('[data-testid="floorplan-legend"]').first();
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('BẢNG CHÚ THÍCH');
  for (const item of [
    'Trạm trải nghiệm',
    'Điểm điều phối',
    'Hàng chờ Line check-in',
    'Lộ trình (1) – (8)',
    'Ranh giới Hội trường A2',
  ]) {
    await expect(legend).toContainText(item);
  }

  if (isDesktop) {
    expect(await slide02.locator('[data-station-pin]:visible').count()).toBe(9);
    expect(await slide02.locator('[data-node]:visible').count()).toBe(8);
  } else {
    expect(await slide02.locator('[data-testid="station-touch-control"]:visible').count()).toBe(9);
    const mobileArrowCount =
      (await slide02.locator('[data-node-shortcut]:visible').count()) ||
      (await slide02.locator('[data-node]:visible').count());
    expect(mobileArrowCount).toBe(8);
  }

  const slide02Text = await slide02.innerText();
  expect(slide02Text).not.toMatch(/BÀN 1|BÀN 2|KỸ THUẬT|Điều hành|Bàn phát kính|Bàn thu kính/i);
}

export async function assertSlide01PreservedFixes(page) {
  const slide01 = page.locator('#slide-01');
  const audit = await slide01.evaluate(async () => {
    const sec = document.getElementById('slide-01');
    if (!sec) return { missing: true };
    const secRect = sec.getBoundingClientRect();
    const bgImg = Array.from(sec.querySelectorAll('img')).find((img) =>
      /slide-01\/bg\./i.test(img.currentSrc || img.getAttribute('src') || '')
    );
    const bgRect = bgImg ? bgImg.getBoundingClientRect() : null;

    const isVisibleEl = (el) => {
      if (!el) return false;
      let cur = el;
      while (cur && cur !== document.body) {
        if (getComputedStyle(cur).display === 'none' || getComputedStyle(cur).visibility === 'hidden') return false;
        cur = cur.parentElement;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const effectiveZ = (img) => {
      let cur = img;
      while (cur && cur !== sec) {
        const z = parseInt(getComputedStyle(cur).zIndex, 10);
        if (!Number.isNaN(z)) return z;
        cur = cur.parentElement;
      }
      return 0;
    };

    const imgs = Array.from(sec.querySelectorAll('img'));
    const findVisible = (rx) => imgs.find((i) => rx.test(i.currentSrc || i.getAttribute('src') || '') && isVisibleEl(i));
    const kvFigure = findVisible(/kv-figure/i);
    const flare = findVisible(/flare/i);
    const kvHands = findVisible(/kv-hands/i);

    let flareBorderDarkRatio = null;
    if (flare && flare.complete && flare.naturalWidth > 0) {
      const fImg = new Image();
      fImg.decoding = 'sync';
      await new Promise((res, rej) => {
        fImg.onload = res;
        fImg.onerror = rej;
        fImg.src = '/assets/slides/slide-01/flare.png?v=20261123';
      });
      const c = document.createElement('canvas');
      c.width = fImg.naturalWidth;
      c.height = fImg.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(fImg, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let borderTotal = 0;
      let borderDark = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (x >= 2 && x < c.width - 2 && y >= 2 && y < c.height - 2) continue;
          const idx = (y * c.width + x) * 4;
          borderTotal++;
          if (d[idx + 3] > 25 && d[idx] < 40 && d[idx + 1] < 40 && d[idx + 2] < 40) {
            borderDark++;
          }
        }
      }
      flareBorderDarkRatio = borderTotal > 0 ? borderDark / borderTotal : 0;
    }

    let kvColor = null;
    if (kvFigure && kvFigure.complete && kvFigure.naturalWidth > 0) {
      const kImg = new Image();
      kImg.decoding = 'sync';
      await new Promise((res, rej) => {
        kImg.onload = res;
        kImg.onerror = rej;
        kImg.src = '/assets/slides/slide-01/kv-figure.png?v=20261123';
      });
      const w = 280;
      const h = 270;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(kImg, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 128) {
          sumR += d[i];
          sumG += d[i + 1];
          sumB += d[i + 2];
          count++;
        }
      }
      if (count > 0) {
        kvColor = { meanR: sumR / count, meanG: sumG / count, meanB: sumB / count, opaquePixels: count };
      }
    }

    return {
      missing: false,
      hasFrameClass: sec.classList.contains('psd-slide-frame'),
      secWidth: secRect.width,
      innerWidth: window.innerWidth,
      bgWidthRatio: bgRect && secRect.width > 0 ? bgRect.width / secRect.width : 0,
      bgHeightRatio: bgRect && secRect.height > 0 ? bgRect.height / secRect.height : 0,
      hasKvFigure: !!kvFigure,
      hasFlare: !!flare,
      hasKvHands: !!kvHands,
      zFigure: kvFigure ? effectiveZ(kvFigure) : -1,
      zFlare: flare ? effectiveZ(flare) : -1,
      zHands: kvHands ? effectiveZ(kvHands) : -1,
      flareBlend: flare ? getComputedStyle(flare).mixBlendMode : '',
      flarePointer: flare ? getComputedStyle(flare).pointerEvents : '',
      flareBorderDarkRatio,
      kvBlend: kvFigure ? getComputedStyle(kvFigure).mixBlendMode : '',
      kvColor,
    };
  });

  expect(audit.missing).toBe(false);
  expect(audit.hasFrameClass, '#slide-01 must retain .psd-slide-frame').toBe(true);
  expect(audit.secWidth, '#slide-01 must be full-bleed with zero side bars').toBeGreaterThanOrEqual(audit.innerWidth - 1);
  expect(audit.bgWidthRatio).toBeGreaterThanOrEqual(0.98);
  expect(audit.bgHeightRatio).toBeGreaterThanOrEqual(0.98);
  expect(audit.hasKvFigure && audit.hasFlare && audit.hasKvHands, 'All 3 Slide 01 KV layers must be visible').toBe(true);
  expect(audit.zHands, 'kv-hands must layer above flare').toBeGreaterThan(audit.zFlare);
  expect(audit.zFlare, 'flare must layer above kv-figure').toBeGreaterThan(audit.zFigure);
  expect(audit.flareBlend).toBe('screen');
  expect(audit.flarePointer).toBe('none');
  expect(audit.flareBorderDarkRatio, `flare.png outer border has dark fringe: ${audit.flareBorderDarkRatio}`).toBeLessThanOrEqual(0.005);
  expect(audit.kvBlend).toBe('normal');
  expect(audit.kvColor).not.toBeNull();
  expect(audit.kvColor.meanR - audit.kvColor.meanG, 'kv-figure must stay warm peach-gold (R > G)').toBeGreaterThanOrEqual(15);
  expect(audit.kvColor.meanG - audit.kvColor.meanB, 'kv-figure must stay warm gold-cream (G > B)').toBeGreaterThanOrEqual(20);
  return audit;
}

export async function assertSlide06PreservedFixes(page) {
  const slide06 = page.locator('#slide-06');
  const styleAudit = await slide06.evaluate(() => {
    const h2 = Array.from(document.querySelectorAll('#slide-06 h2')).find((el) => /GIAO RANH/i.test(el.innerText));
    if (!h2) return { found: false };
    const cs = getComputedStyle(h2);
    const stops = Array.from((cs.backgroundImage || '').matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)).map((m) => ({
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
    }));
    return {
      found: true,
      hasClass: h2.classList.contains('text-3d-giao-ranh'),
      bgImage: cs.backgroundImage,
      bgClip: cs.backgroundClip,
      webkitBgClip: cs.webkitBackgroundClip,
      stops,
    };
  });

  expect(styleAudit.found, '#slide-06 GIAO RANH h2 must exist').toBe(true);
  expect(styleAudit.hasClass, '#slide-06 GIAO RANH h2 must retain .text-3d-giao-ranh').toBe(true);
  expect(styleAudit.bgImage).toMatch(/linear-gradient\(/i);
  expect(styleAudit.bgClip === 'text' || styleAudit.webkitBgClip === 'text').toBe(true);
  expect(styleAudit.stops.length).toBeGreaterThanOrEqual(2);
  expect(styleAudit.stops[0].r, 'Top stop of GIAO RANH must be bright red/peach').toBeGreaterThan(200);
  const lastStop = styleAudit.stops[styleAudit.stops.length - 1];
  expect(lastStop.r, 'Bottom stop of GIAO RANH must darken into crimson-black').toBeLessThanOrEqual(140);
  expect(lastStop.g).toBeLessThanOrEqual(25);
  expect(lastStop.b).toBeLessThanOrEqual(25);

  await assertSlide06WaveCrestLayering(page);
  return styleAudit;
}

export async function assertSlide09PreservedFixes(page) {
  const slide09 = page.locator('#slide-09');
  const audit = await slide09.evaluate(async () => {
    const sec = document.getElementById('slide-09');
    if (!sec) return { missing: true };

    const cardImgs = Array.from(sec.querySelectorAll('[data-testid="anaglyph-card"] img'));
    const badgeNames = ['badge-chess', 'badge-card', 'badge-pen', 'badge-cassette', 'badge-cd'];
    const badgeReports = [];

    for (const img of cardImgs) {
      const src = img.currentSrc || img.getAttribute('src') || '';
      const rawSrc = img.getAttribute('src') || src;
      const cs = getComputedStyle(img);
      const r = img.getBoundingClientRect();

      let clippedAncestor = null;
      let anc = img.parentElement;
      while (anc && anc !== sec) {
        const acs = getComputedStyle(anc);
        if (acs.overflow === 'hidden' || acs.overflowY === 'hidden' || acs.overflowX === 'hidden') {
          const ar = anc.getBoundingClientRect();
          if (r.left < ar.left - 1 || r.right > ar.right + 1 || r.top < ar.top - 1 || r.bottom > ar.bottom + 1) {
            clippedAncestor = { tag: anc.tagName, className: anc.className.slice(0, 60) };
            break;
          }
        }
        anc = anc.parentElement;
      }

      const inspectBitmap = async (bitmapUrl) => {
        const probe = new Image();
        probe.decoding = 'sync';
        await new Promise((res, rej) => {
          probe.onload = res;
          probe.onerror = rej;
          probe.src = bitmapUrl;
        });
        const w = Math.min(200, probe.naturalWidth || 200);
        const h = Math.max(1, Math.round((w * (probe.naturalHeight || 200)) / (probe.naturalWidth || 200)));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(probe, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        let maxAlpha = 0;
        let opaque255Count = 0;
        const total = w * h;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] > maxAlpha) maxAlpha = d[i];
          if (d[i] === 255) opaque255Count++;
        }
        return { maxAlpha, opaqueRatio: total > 0 ? opaque255Count / total : 0 };
      };

      const pngAlpha = img.complete && img.naturalWidth > 0 ? await inspectBitmap(rawSrc) : { maxAlpha: 0, opaqueRatio: 0 };
      const activeAlpha = img.complete && img.naturalWidth > 0 ? await inspectBitmap(src) : { maxAlpha: 0, opaqueRatio: 0 };

      badgeReports.push({
        src,
        rawSrc,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        opacity: cs.opacity,
        mixBlendMode: cs.mixBlendMode,
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
        clippedAncestor,
        pngMaxAlpha: pngAlpha.maxAlpha,
        pngOpaqueRatio: pngAlpha.opaqueRatio,
        activeMaxAlpha: activeAlpha.maxAlpha,
      });
    }

    const card1 = sec.querySelector('[data-testid="anaglyph-card"][data-card="1"] p[aria-hidden="true"]');
    const spans = card1 ? Array.from(card1.querySelectorAll('span')) : [];
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const redJoined = norm(
      spans
        .filter((s) => getComputedStyle(s).color === 'rgb(235, 0, 40)')
        .map((s) => s.textContent)
        .join(' ')
    );
    const greenJoined = norm(
      spans
        .filter((s) => getComputedStyle(s).color === 'rgb(52, 211, 153)')
        .map((s) => s.textContent)
        .join(' ')
    );

    const ranEl = sec.querySelector('[data-testid="ran-g-physical"]');
    const gEl = sec.querySelector('[data-testid="ran-g-shadow"]');
    const ranCs = ranEl ? getComputedStyle(ranEl) : null;
    const gCs = gEl ? getComputedStyle(gEl) : null;
    const ranRect = ranEl ? ranEl.getBoundingClientRect() : null;
    const gRect = gEl ? gEl.getBoundingClientRect() : null;

    return {
      missing: false,
      innerWidth: window.innerWidth,
      badgeNamesPresent: badgeNames.every((b) => badgeReports.some((r) => r.src.includes(b) || r.rawSrc.includes(b))),
      badgeReports,
      redJoined,
      greenJoined,
      hasRanG: !!(sec.querySelector('[data-testid="ran-g-artwork"]') && ranEl && gEl),
      projectedGCount: sec.querySelectorAll('[data-testid="projected-g"]').length,
      buttonCount: sec.querySelectorAll('button').length,
      ranBgClip: ranCs ? ranCs.backgroundClip || ranCs.webkitBackgroundClip : '',
      ranStroke: ranCs ? ranCs.webkitTextStrokeWidth : '',
      gBlend: gCs ? gCs.mixBlendMode : '',
      gRightOfRan: !!(ranRect && gRect && gRect.x > ranRect.x + ranRect.width * 0.7),
    };
  });

  expect(audit.missing).toBe(false);
  expect(audit.badgeReports).toHaveLength(5);
  expect(audit.badgeNamesPresent, 'All 5 Slide 09 badge artworks must render inside anaglyph cards').toBe(true);
  for (const b of audit.badgeReports) {
    expect(b.complete && b.naturalWidth > 0, `Badge ${b.src} must load`).toBe(true);
    expect(b.opacity).toBe('1');
    expect(b.mixBlendMode).toBe('normal');
    expect(b.pngMaxAlpha, `Badge ${b.rawSrc} must be fully opaque (alpha=255)`).toBe(255);
    expect(b.pngOpaqueRatio, `Badge ${b.rawSrc} opaque ratio=${b.pngOpaqueRatio}`).toBeGreaterThanOrEqual(0.1);
    expect(b.activeMaxAlpha, `Badge ${b.src} active source must be opaque`).toBeGreaterThanOrEqual(254);
    expect(b.clippedAncestor, `Badge ${b.src} clipped by ancestor: ${JSON.stringify(b.clippedAncestor)}`).toBeNull();
    expect(b.left, `Badge ${b.src} left clipped`).toBeGreaterThanOrEqual(-1);
    expect(b.right, `Badge ${b.src} right clipped past ${audit.innerWidth}`).toBeLessThanOrEqual(audit.innerWidth + 1);
  }

  for (const redPhrase of [
    'ĐỪNG ĐỂ',
    'CUỘC SỐNG',
    'TRỞ THÀNH MỘT BÀN CỜ',
    'CHỈ CÓ THẮNG VÀ THUA.',
    'HÃY HỌC CÁCH NHÌN XA',
  ]) {
    expect(audit.redJoined, `Card 1 Red (#EB0028) must contain "${redPhrase}"`).toContain(redPhrase);
  }
  for (const greenPhrase of [
    'ĐỪNG CỐ',
    'TRỞ THÀNH QUÂN BÀI',
    'MẠNH NHẤT TRONG MỌI CUỘC CHƠI',
  ]) {
    expect(audit.greenJoined, `Card 1 Green (#34D399) must contain "${greenPhrase}"`).toContain(greenPhrase);
  }
  expect(audit.redJoined).not.toContain('TRỞ THÀNH QUÂN BÀI');
  expect(audit.redJoined).not.toContain('MẠNH NHẤT TRONG MỌI CUỘC CHƠI');
  expect(audit.greenJoined).not.toContain('TRỞ THÀNH MỘT BÀN CỜ');
  expect(audit.greenJoined).not.toContain('CHỈ CÓ THẮNG VÀ THUA');

  expect(audit.hasRanG).toBe(true);
  expect(audit.projectedGCount).toBe(0);
  expect(audit.buttonCount).toBe(0);
  expect(audit.ranBgClip).toBe('text');
  expect(audit.ranStroke === '0px' || audit.ranStroke === '').toBe(true);
  expect(audit.gBlend).toBe('multiply');
  expect(audit.gRightOfRan).toBe(true);
  return audit;
}

export async function assertEventBannerNoClipping(page) {
  const result = await page.evaluate(() => {
    const header = document.querySelector('header');
    if (!header) return { missing: true, bad: [] };
    const vw = window.innerWidth;
    const bad = [];
    const items = Array.from(header.querySelectorAll('span, a, button'));
    for (const el of items) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.left < -1 || r.right > vw + 1) {
        bad.push({
          tag: el.tagName,
          text: (el.innerText || '').trim().slice(0, 40),
          left: Math.round(r.left),
          right: Math.round(r.right),
          vw,
        });
      }
    }
    const clippedContainers = [];
    for (const container of [header, ...Array.from(header.querySelectorAll('div'))]) {
      const cs = getComputedStyle(container);
      if ((cs.overflowX === 'clip' || cs.overflowX === 'hidden') && container.scrollWidth > container.clientWidth + 2) {
        clippedContainers.push({
          tag: container.tagName,
          scrollWidth: container.scrollWidth,
          clientWidth: container.clientWidth,
        });
      }
    }
    return { missing: false, bad, clippedContainers };
  });

  expect(result.missing, '<header> must exist').toBe(false);
  expect(result.bad, `Header/EventBanner elements clipped outside viewport: ${JSON.stringify(result.bad)}`).toEqual([]);
  expect(result.clippedContainers, `Header/EventBanner overflow-x container clipped content: ${JSON.stringify(result.clippedContainers)}`).toEqual([]);
}

export async function assertMainClearsHeaderAtTop(page) {
  await scrollInstantTo(page, 0);
  const res = await page.evaluate(() => {
    const header = document.querySelector('header');
    const main = document.querySelector('main');
    const slide01 = document.getElementById('slide-01');
    if (!header || !main || !slide01) return { missing: true };
    const hRect = header.getBoundingClientRect();
    const mRect = main.getBoundingClientRect();
    const mStyle = getComputedStyle(main);
    const s1Rect = slide01.getBoundingClientRect();
    const padTop = parseFloat(mStyle.paddingTop || '0');
    return {
      missing: false,
      headerHeight: hRect.height,
      headerBottom: hRect.bottom,
      mainTop: mRect.top,
      padTop,
      effectiveMainStart: mRect.top + padTop,
      slide01Top: s1Rect.top,
    };
  });

  expect(res.missing).toBe(false);
  expect(
    res.effectiveMainStart,
    `<main> top (${res.mainTop}px) + paddingTop (${res.padTop}px) must clear <header> height (${res.headerHeight}px)`
  ).toBeGreaterThanOrEqual(res.headerHeight - 1);
  expect(
    res.slide01Top,
    `#slide-01 top (${res.slide01Top}px) must clear fixed <header> bottom (${res.headerBottom}px) at scrollY=0`
  ).toBeGreaterThanOrEqual(res.headerBottom - 1);
}

export async function assertSlide04NoScrollOverflow(page) {
  const res = await page.locator('#slide-04').evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(
    res.scrollWidth,
    `#slide-04 scrollWidth (${res.scrollWidth}px) must be <= clientWidth (${res.clientWidth}px)`
  ).toBeLessThanOrEqual(res.clientWidth);
}

export async function assertSectionTextNoOverlap(page, sectionSelector) {
  const overlaps = await page.evaluate((sel) => {
    const sec = document.querySelector(sel);
    if (!sec) return { missing: true, items: [] };

    const isVisible = (el) => {
      if (!el || el.classList.contains('sr-only') || el.closest('.sr-only')) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };

    const textNodes = Array.from(sec.querySelectorAll('h1, h2, h3, p, blockquote, li')).filter(isVisible);
    const items = textNodes.map((el, i) => {
      const r = el.getBoundingClientRect();
      return {
        idx: i,
        tag: el.tagName,
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 35),
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        el,
      };
    });

    const found = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) {
          found.push(`${a.tag}("${a.text}") <-> ${b.tag}("${b.text}") [${ox.toFixed(1)}x${oy.toFixed(1)}]`);
        }
      }
    }

    const panels = Array.from(sec.querySelectorAll('.glass-psd-panel')).filter(isVisible);
    const outerEls = Array.from(sec.querySelectorAll('h1, h2, h3, p, blockquote, button')).filter(
      (el) => isVisible(el) && !el.closest('.glass-psd-panel')
    );
    for (const panel of panels) {
      const pr = panel.getBoundingClientRect();
      for (const o of outerEls) {
        if (panel.contains(o) || o.contains(panel)) continue;
        const or = o.getBoundingClientRect();
        const ox = Math.min(pr.right, or.right) - Math.max(pr.left, or.left);
        const oy = Math.min(pr.bottom, or.bottom) - Math.max(pr.top, or.top);
        if (ox > 2 && oy > 2) {
          found.push(`.glass-psd-panel <-> ${o.tagName}("${(o.innerText || '').trim().slice(0, 30)}") [${ox.toFixed(1)}x${oy.toFixed(1)}]`);
        }
      }
    }

    return { missing: false, items: found };
  }, sectionSelector);

  expect(overlaps.missing, `${sectionSelector} must exist`).toBe(false);
  expect(overlaps.items, `Overlapping text/panel elements in ${sectionSelector}: ${JSON.stringify(overlaps.items)}`).toEqual([]);
}

/* ============================================================================
 * Sticky, Layout, Typography, Image & Anchor Utilities
 * ========================================================================== */

export async function assertStickyAncestorsValid(page, selector) {
  const result = await page.evaluate((sel) => {
    const target = document.querySelector(sel);
    if (!target) return { found: false, bad: [] };
    let el = target.parentElement;
    const bad = [];
    while (el) {
      const cs = getComputedStyle(el);
      if (
        cs.overflowX === 'hidden' ||
        (el !== document.documentElement &&
          el !== document.body &&
          ['hidden', 'auto', 'scroll'].includes(cs.overflowY))
      ) {
        bad.push({ tag: el.tagName, id: el.id, overflowX: cs.overflowX, overflowY: cs.overflowY });
      }
      el = el.parentElement;
    }
    return { found: true, bad };
  }, selector);
  expect(result.found, `Sticky element ${selector} must exist`).toBe(true);
  expect(result.bad, `Ancestors breaking sticky for ${selector}: ${JSON.stringify(result.bad)}`).toEqual([]);
}

export async function assertAnchorTargetClearOfHeader(page, targetId) {
  const res = await page.evaluate((id) => {
    const target = document.getElementById(id);
    if (!target) return { exists: false };
    const header = document.querySelector('header');
    const hRectHeader = header ? header.getBoundingClientRect() : { top: 0, bottom: 0, height: 0 };
    const visibleHeadings = Array.from(target.querySelectorAll('h1, h2, h3')).filter((h) => {
      const r = h.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !h.closest('.sr-only');
    });
    const heading = visibleHeadings[0] || target;
    const hRect = heading.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const sampleX = Math.min(Math.max(hRect.left + hRect.width / 2, 1), window.innerWidth - 1);
    const topSampleY = Math.min(Math.max(hRect.top + 4, 1), window.innerHeight - 1);
    const midSampleY = Math.min(Math.max(hRect.top + hRect.height / 2, 1), window.innerHeight - 1);
    const hitTopEl = document.elementFromPoint(sampleX, topSampleY);
    const hitMidEl = document.elementFromPoint(sampleX, midSampleY);
    const headerVisibleAtTop = !!(header && hRectHeader.height > 0 && hRectHeader.bottom > 0 && hRectHeader.top <= 8);
    return {
      exists: true,
      headingTop: Math.round(hRect.top),
      headerBottom: Math.round(hRectHeader.bottom),
      topClearOfHeader: !headerVisibleAtTop || hRect.top >= hRectHeader.bottom - 2,
      occludedAtTopPoint: !!(header && hitTopEl && header.contains(hitTopEl)),
      occludedAtMidPoint: !!(header && hitMidEl && header.contains(hitMidEl)),
      inViewport: tRect.top < window.innerHeight && tRect.bottom > hRectHeader.bottom,
    };
  }, targetId);
  expect(res.exists, `Target #${targetId} must exist`).toBe(true);
  expect(res.inViewport, `Target #${targetId} must be visible below header`).toBe(true);
  expect(
    res.topClearOfHeader,
    `Target #${targetId} heading top (${res.headingTop}px) must clear sticky <header> bottom (${res.headerBottom}px)`
  ).toBe(true);
  expect(
    res.occludedAtTopPoint || res.occludedAtMidPoint,
    `Target #${targetId} heading must not be occluded by sticky <header> (top=${res.occludedAtTopPoint}, mid=${res.occludedAtMidPoint})`
  ).toBe(false);
}

export async function assertSingleLineElement(locator, label = 'element') {
  const info = await locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const elRect = el.getBoundingClientRect();
    const fontSize = parseFloat(cs.fontSize) || 14;
    const rawLineHeight = cs.lineHeight === 'normal' ? fontSize * 1.2 : parseFloat(cs.lineHeight) || fontSize * 1.3;

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const textRects = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
      for (const r of rects) {
        textRects.push({ top: r.top, bottom: r.bottom, height: r.height });
      }
    }

    const distinctLines = [];
    for (const r of textRects) {
      if (!distinctLines.some((top) => Math.abs(top - r.top) <= 3)) {
        distinctLines.push(r.top);
      }
    }

    return {
      text: el.innerText.trim(),
      textRectsCount: textRects.length,
      distinctLineCount: distinctLines.length,
      elHeight: elRect.height,
      lineHeight: rawLineHeight,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    };
  });

  expect(info.textRectsCount, `${label} ("${info.text}") must have visible text`).toBeGreaterThan(0);
  expect(info.distinctLineCount, `${label} ("${info.text}") wrapped onto ${info.distinctLineCount} lines`).toBe(1);
  expect(
    info.elHeight,
    `${label} ("${info.text}") height ${info.elHeight}px exceeds single-line threshold (${info.lineHeight * 2.2}px)`
  ).toBeLessThanOrEqual(info.lineHeight * 2.2);
}

export async function assertNoPairwiseOverlap(locators, label = 'elements', tolerancePx = 1) {
  const boxes = [];
  const count = await locators.count();
  for (let i = 0; i < count; i++) {
    const item = locators.nth(i);
    if (!(await item.isVisible().catch(() => false))) continue;
    const box = await item.boundingBox();
    if (!box || box.width <= 0 || box.height <= 0) continue;
    const text = await item.evaluate((el) => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('alt') || el.tagName).trim().slice(0, 40));
    boxes.push({ index: i, text, ...box, right: box.x + box.width, bottom: box.y + box.height });
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlapX = Math.min(a.right, b.right) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
      expect(
        overlapX > tolerancePx && overlapY > tolerancePx,
        `${label} overlap detected between [${a.index}] "${a.text}" and [${b.index}] "${b.text}" (overlapX=${overlapX.toFixed(1)}, overlapY=${overlapY.toFixed(1)})`
      ).toBe(false);
    }
  }
}

export async function assertNoDiacriticClipping(locator, label = 'heading') {
  const info = await locator.evaluate((el) => {
    if (el.classList.contains('sr-only') || el.closest('.sr-only')) {
      return { skipped: true };
    }
    const cs = getComputedStyle(el);
    const fontSize = parseFloat(cs.fontSize) || 16;
    const lineHeight = cs.lineHeight === 'normal' ? fontSize * 1.2 : parseFloat(cs.lineHeight) || fontSize * 1.2;
    const elRect = el.getBoundingClientRect();

    const range = document.createRange();
    range.selectNodeContents(el);
    const rangeRect = range.getBoundingClientRect();

    const clippingAncestors = [];
    let anc = el.parentElement;
    while (anc && anc !== document.body) {
      const acs = getComputedStyle(anc);
      if (acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
        const aRect = anc.getBoundingClientRect();
        if (rangeRect.top < aRect.top - 2 || rangeRect.bottom > aRect.bottom + 2) {
          clippingAncestors.push({
            tag: anc.tagName,
            id: anc.id,
            rangeTop: Math.round(rangeRect.top),
            ancTop: Math.round(aRect.top),
            rangeBottom: Math.round(rangeRect.bottom),
            ancBottom: Math.round(aRect.bottom),
          });
        }
      }
      if (anc.tagName === 'SECTION') break;
      anc = anc.parentElement;
    }

    return {
      text: el.innerText.trim(),
      fontSize,
      lineHeight,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      textOverflow: cs.textOverflow,
      rangeTop: rangeRect.top,
      rangeBottom: rangeRect.bottom,
      elTop: elRect.top,
      elBottom: elRect.bottom,
      clippingAncestors,
    };
  });

  if (info.skipped) return;

  expect(info.lineHeight, `${label} ("${info.text}") lineHeight (${info.lineHeight}) must be >= 0.92 * fontSize (${info.fontSize})`).toBeGreaterThanOrEqual(info.fontSize * 0.92);
  expect(info.scrollHeight, `${label} ("${info.text}") vertical overflow scrollHeight=${info.scrollHeight} > clientHeight=${info.clientHeight}`).toBeLessThanOrEqual(info.clientHeight + 4);
  expect(info.textOverflow, `${label} ("${info.text}") must not ellipsis-truncate`).not.toBe('ellipsis');
  expect(info.rangeTop, `${label} ("${info.text}") top diacritics extend above element box`).toBeGreaterThanOrEqual(info.elTop - 4);
  expect(info.rangeBottom, `${label} ("${info.text}") bottom diacritics extend below element box`).toBeLessThanOrEqual(info.elBottom + 4);
  expect(info.clippingAncestors, `${label} ("${info.text}") clipped by overflow ancestor: ${JSON.stringify(info.clippingAncestors)}`).toEqual([]);
}

export async function assertImageRatioPreserved(imgLocator, maxDelta = 0.08, label = 'image') {
  const info = await imgLocator.evaluate((img) => {
    const rect = img.getBoundingClientRect();
    return {
      src: img.currentSrc || img.getAttribute('src') || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      width: rect.width,
      height: rect.height,
    };
  });
  expect(info.complete, `${label} (${info.src}) must finish loading`).toBe(true);
  expect(info.naturalWidth, `${label} (${info.src}) naturalWidth must be > 0`).toBeGreaterThan(0);
  expect(info.naturalHeight, `${label} (${info.src}) naturalHeight must be > 0`).toBeGreaterThan(0);
  expect(info.width, `${label} rendered width must be > 0`).toBeGreaterThan(0);
  expect(info.height, `${label} rendered height must be > 0`).toBeGreaterThan(0);

  const naturalRatio = info.naturalWidth / info.naturalHeight;
  const renderedRatio = info.width / info.height;
  const relativeDiff = Math.abs(renderedRatio - naturalRatio) / naturalRatio;
  expect(
    relativeDiff,
    `${label} aspect ratio distorted: natural=${naturalRatio.toFixed(3)} (${info.naturalWidth}x${info.naturalHeight}), rendered=${renderedRatio.toFixed(3)} (${info.width.toFixed(1)}x${info.height.toFixed(1)})`
  ).toBeLessThanOrEqual(maxDelta);
}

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
      if (rect.width > 0 && rect.height > 0 && rect.right > docWidth + 1) {
        bad.push({
          tagName: el.tagName,
          id: el.id || '',
          className: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
          right: Math.round(rect.right),
          expectedMax: docWidth,
        });
      }
      if (bad.length >= 5) break;
    }
    return { hasOverflow: true, overflow, badElements: bad };
  });
  expect(
    result.hasOverflow,
    `Horizontal overflow detected (${result.overflow}px): ${JSON.stringify(result.badElements)}`
  ).toBe(false);
}

export async function collectPageVisibleText(page) {
  const raw = await page.evaluate(() => document.body.innerText || '');
  return normalizeText(raw);
}

export function getMobileMenuToggle(page) {
  return page
    .locator(
      'header nav button[aria-expanded], header nav button[aria-controls], header nav button[aria-label*="menu" i], header nav button[aria-label*="điều hướng" i], header nav button[data-testid="mobile-menu-toggle"]'
    )
    .first();
}

export function getDrawerNavLinks(page) {
  return page
    .locator('header a[href^="#"]:visible, [role="dialog"] a[href^="#"]:visible, [data-testid="mobile-menu"] a[href^="#"]:visible')
    .filter({ hasText: /Sơ đồ|Phase|Triết lý|Vé/i });
}

export async function openMobileDrawer(page) {
  const toggle = getMobileMenuToggle(page);
  await expect(toggle, 'Mobile menu toggle button must be visible on < lg viewports').toBeVisible();
  const expanded = await toggle.getAttribute('aria-expanded');
  if (expanded !== 'true') {
    await toggle.click();
  }
  const drawerLinks = getDrawerNavLinks(page);
  await expect(drawerLinks.first(), 'Mobile drawer navigation links must become visible when opened').toBeVisible();
  return toggle;
}

export async function getRegistrationCards(page) {
  const section = page.locator('#dang-ky-ve');
  await section.waitFor({ state: 'attached', timeout: 10000 });

  const indices = await section.evaluate(() => {
    const sec = document.getElementById('dang-ky-ve');
    if (!sec) return { trienLamIdx: -1, aporiaIdx: -1 };
    const headings = Array.from(sec.querySelectorAll('h3'));
    const trienLamIdx = headings.findIndex((h) => /Triển lãm/i.test(h.innerText) && !/Aporia/i.test(h.innerText));
    const aporiaIdx = headings.findIndex((h) => /Aporia/i.test(h.innerText));

    const markCard = (hIdx, attr) => {
      if (hIdx < 0) return;
      const targetH = headings[hIdx];
      const otherHeadings = headings.filter((_, idx) => idx !== hIdx);
      let node = targetH.parentElement;
      let candidate = targetH.parentElement;
      while (node && node !== sec) {
        if (otherHeadings.some((oh) => node.contains(oh))) break;
        candidate = node;
        node = node.parentElement;
      }
      if (candidate) candidate.setAttribute('data-e2e-reg-card', attr);
    };

    sec.querySelectorAll('[data-e2e-reg-card]').forEach((el) => el.removeAttribute('data-e2e-reg-card'));
    markCard(trienLamIdx, 'trien-lam');
    markCard(aporiaIdx, 'aporia');
    return { trienLamIdx, aporiaIdx };
  });

  expect(indices.trienLamIdx, 'Triển lãm card heading <h3> must exist in #dang-ky-ve').toBeGreaterThanOrEqual(0);
  expect(indices.aporiaIdx, 'TEDx NEU: Aporia card heading <h3> must exist in #dang-ky-ve').toBeGreaterThanOrEqual(0);

  return {
    trienLamCard: section.locator('[data-e2e-reg-card="trien-lam"]').first(),
    aporiaCard: section.locator('[data-e2e-reg-card="aporia"]').first(),
  };
}

export function getSlide09StreamLocators(page) {
  const slide09 = page.locator('#slide-09');
  const cardStream = (cardId, streamKey, fallbackPhrase) => {
    const card = slide09.locator(`[data-testid="anaglyph-card"][data-card="${cardId}"]`);
    const explicit = card.locator(`[data-stream="${streamKey}"]`);
    const fallback = card.locator('div', { has: card.locator('p', { hasText: fallbackPhrase }) }).last();
    return explicit.or(fallback).first();
  };

  return {
    red: cardStream(1, 'red', 'bàn cờ chỉ có thắng và thua'),
    green: cardStream(1, 'green', 'quân bài mạnh nhất'),
    orange: cardStream(2, 'orange', 'nhấn nút dừng khi cần thiết'),
    bluePen: cardStream(2, 'blue', 'trang giấy không tì vết'),
    bluePage: cardStream(3, 'blue', 'trang giấy không tì vết'),
    yellow: cardStream(3, 'yellow', 'vết xước có thể làm gián đoạn'),
  };
}

export async function captureScreenshotToFile(page, filePath, locator = null) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (locator) {
    await waitForSectionVisualReady(page, locator);
    await locator.screenshot({ path: filePath, animations: 'disabled' });
  } else {
    await page.screenshot({ path: filePath, animations: 'disabled' });
  }
}

export async function getSlide01VisualAudit(slide01Locator) {
  return slide01Locator.evaluate((sec) => {
    const sRect = sec.getBoundingClientRect();
    const h1 = sec.querySelector('h1');
    const h1Rect = h1 ? h1.getBoundingClientRect() : null;
    const kvRegex = /kv|key.?visual|figure|nhan.?vat|nhân.?vật/i;
    const flareRegex = /flare|hao.?quang|hào.?quang/i;

    const allImgs = Array.from(sec.querySelectorAll('img')).map((img) => {
      const r = img.getBoundingClientRect();
      const cs = getComputedStyle(img);
      const src = img.currentSrc || img.getAttribute('src') || '';
      const alt = img.alt || '';
      const label = `${alt} ${src}`;
      const isHidden = cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 10 || r.height <= 10;
      const isFullBleedBg = r.width >= sRect.width * 0.85 && r.height >= sRect.height * 0.85;
      const isScreenOptical = cs.mixBlendMode === 'screen' || flareRegex.test(label);
      const isKvCenterpiece = kvRegex.test(label) && !isScreenOptical;
      return {
        src,
        alt,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        top: r.top - sRect.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        mixBlendMode: cs.mixBlendMode,
        isHidden,
        isFullBleedBg,
        isScreenOptical,
        isKvCenterpiece,
      };
    });

    const visibleImgs = allImgs.filter((item) => !item.isHidden && !item.isFullBleedBg);
    const topLogos = visibleImgs.filter((item) => {
      if (item.isScreenOptical || item.isKvCenterpiece) return false;
      if (item.height > 140) return false;
      const inTopBand = item.top < Math.min(sRect.height * 0.25, 220);
      const aboveH1 = h1Rect ? item.bottom <= h1Rect.top + 4 : false;
      return inTopBand || aboveH1;
    });

    const kvImgs = visibleImgs.filter((item) => item.isKvCenterpiece);

    return {
      sectionRect: { top: sRect.top, width: sRect.width, height: sRect.height },
      h1Rect: h1Rect ? { top: h1Rect.top, left: h1Rect.left, right: h1Rect.right, bottom: h1Rect.bottom } : null,
      topLogos,
      kvImgs,
    };
  });
}

/* ============================================================================
 * R5: Zero-Mock Security API, Isolation, WebCrypto PoW & Outbox OTP Helpers
 * ========================================================================== */

export function createIsolatedClientId(tag = 'e2e', testInfo = null) {
  const proj = String(testInfo?.project?.name || 'ch')
    .replace(/[^a-z0-9_-]/gi, '-')
    .toLowerCase()
    .slice(0, 14);
  const ts = Date.now().toString(36);
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  const suffix = `-${proj}-${ts}-${rand}`;
  const maxTagLen = Math.max(1, 64 - suffix.length);
  const safeTag = (String(tag).replace(/[^a-z0-9_-]/gi, '-').toLowerCase() || 'e2e').slice(0, maxTagLen);
  return `${safeTag}${suffix}`.slice(0, 64);
}

export function uniqueTestEmail(tag = 'visitor', testInfo = null) {
  const proj = (testInfo?.project?.name || 'ch').replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
  const safeTag = String(tag).replace(/[^a-z0-9]/gi, '').slice(0, 18).toLowerCase();
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `e2e.${safeTag}.${proj}.${rand}@neu.edu.vn`;
}

/**
 * Attaches `x-test-client-id` ONLY to same-origin `/api/notify/**` requests
 * using `route.continue({ headers })`. NEVER stubs or fulfills responses, and
 * NEVER modifies third-party requests (such as Google Fonts).
 */
export async function attachTestClientId(page, clientId) {
  await page.route('**/api/notify/**', async (route) => {
    const req = route.request();
    const headers = {
      ...req.headers(),
      'x-test-client-id': clientId,
    };
    await route.continue({ headers });
  });
}

/**
 * Genuine SHA-256 Proof-of-Work solver matching WebCrypto `crypto.subtle.digest('SHA-256', ...)`.
 * Solves for `solution` where SHA-256(`${challenge.challengeId}:${challenge.nonce}:${solution}`)
 * starts with `'0'.repeat(targetZeros)` hex nibbles (matching `server/registrationApi.js`).
 */
export async function solvePowChallenge(challenge) {
  const { challengeId, nonce, difficulty } = challenge;
  const parsed = Number(difficulty);
  const targetZeros = Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 3;
  if (targetZeros === 0) return '0';
  if (targetZeros > 64) {
    throw new Error(`Invalid PoW difficulty ${targetZeros}`);
  }
  const encoder = new TextEncoder();

  for (let counter = 0; counter < 5_000_000; counter++) {
    const solution = counter.toString(36);
    const data = encoder.encode(`${challengeId}:${nonce}:${solution}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);

    let ok = true;
    for (let i = 0; i < targetZeros; i++) {
      const byte = bytes[i >> 1];
      const nibble = (i & 1) === 0 ? byte >> 4 : byte & 0x0f;
      if (nibble !== 0) {
        ok = false;
        break;
      }
    }
    if (ok) return solution;
  }
  throw new Error(`Unable to solve PoW challenge ${challengeId} at difficulty ${targetZeros}`);
}

export async function waitForTestOutboxMessage(request, email, clientId, { minCount = 1, timeoutMs = 8000 } = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const deadline = Date.now() + timeoutMs;
  let lastBody = null;

  while (Date.now() < deadline) {
    const res = await request.get(`/api/notify/test-outbox?email=${encodeURIComponent(normalizedEmail)}`, {
      headers: clientId ? { 'x-test-client-id': clientId } : {},
    });
    if (res.status() === 200) {
      const body = await res.json();
      lastBody = body;
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (messages.length >= minCount) {
        return messages[messages.length - 1];
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  throw new Error(
    `Timed out waiting for test-outbox message for ${normalizedEmail} (lastBody=${JSON.stringify(lastBody)})`
  );
}

export async function triggerAporiaNotificationCta(page) {
  const { aporiaCard } = await getRegistrationCards(page);
  const ctaBtn = aporiaCard
    .locator('button')
    .filter({ hasText: /Đăng ký nhận thông báo mở cổng TEDx NEU: Aporia/i })
    .first();
  await expect(ctaBtn).toBeVisible();
  await expect(ctaBtn).toBeEnabled();
  await ctaBtn.click();
  const emailInput = page.locator('#dang-ky-ve input[type="email"]:visible').first();
  await expect(emailInput).toBeVisible();
  return { aporiaCard, ctaBtn, emailInput };
}

export async function completeAporiaVerificationFlow(
  page,
  request,
  {
    name = 'Nguyễn Hoàng Phương Thảo',
    email,
    interest = 'aporia',
    clientId,
    wrongOtpFirst = false,
  }
) {
  await scrollToSectionAndReady(page, '#dang-ky-ve');
  const { emailInput } = await triggerAporiaNotificationCta(page);

  if (interest) {
    const labelRegex =
      interest === 'exhibition'
        ? /1\.\s*Triển lãm RẠN|Triển lãm RẠN/i
        : interest === 'aporia'
          ? /2\.\s*TEDx NEU:\s*Aporia|TEDx NEU:\s*Aporia/i
          : /3\.\s*Cả hai|Cả hai/i;
    const interestBtn = page
      .locator('#dang-ky-ve form button, #dang-ky-ve form [role="radio"]')
      .filter({ hasText: labelRegex })
      .first();
    await expect(interestBtn, `Interest option "${interest}" inside #dang-ky-ve form must be visible`).toBeVisible();
    await interestBtn.click();
  }

  const nameInput = page
    .locator('#dang-ky-ve input[type="text"]:not([name="website"]):not([tabindex="-1"]):visible')
    .first();
  if ((await nameInput.count()) > 0) {
    await nameInput.fill(name);
  }
  await emailInput.fill(email);

  // Allow human timing threshold >= 600ms to pass cleanly
  await page.waitForTimeout(700);

  const reqPromise = page.waitForResponse(
    (res) => res.url().includes('/api/notify/request-verification') && res.request().method() === 'POST'
  );
  const step1Submit = page.locator('#dang-ky-ve form button[type="submit"]:visible').first();
  await step1Submit.click();
  const reqRes = await reqPromise;
  expect(reqRes.status(), 'POST /api/notify/request-verification must succeed with 202').toBe(202);
  const reqBody = await reqRes.json();
  expect(reqBody.status).toBe('verification_required');

  const outboxMsg = await waitForTestOutboxMessage(request, email, clientId);
  expect(outboxMsg.code).toMatch(/^\d{6}$/);

  const otpInput = page
    .locator(
      '#dang-ky-ve input[data-testid="otp-input"]:visible, #dang-ky-ve input[name="code"]:visible, #dang-ky-ve input[name="otp"]:visible, #dang-ky-ve input[inputmode="numeric"]:visible'
    )
    .first();
  await expect(otpInput).toBeVisible();

  const verifySubmit = page
    .locator('#dang-ky-ve form button[type="submit"]:visible, #dang-ky-ve button[data-testid="verify-otp-submit"]:visible')
    .first();

  if (wrongOtpFirst) {
    const badCode = outboxMsg.code === '000000' ? '111111' : '000000';
    await otpInput.fill(badCode);
    const badVerifyPromise = page.waitForResponse(
      (res) => res.url().includes('/api/notify/verify') && res.request().method() === 'POST'
    );
    await verifySubmit.click();
    const badVerifyRes = await badVerifyPromise;
    expect(badVerifyRes.status()).toBe(401);
  }

  await otpInput.fill(outboxMsg.code);
  const verifyPromise = page.waitForResponse(
    (res) => res.url().includes('/api/notify/verify') && res.request().method() === 'POST'
  );
  await verifySubmit.click();
  const verifyRes = await verifyPromise;
  expect(verifyRes.status(), 'POST /api/notify/verify must return 200').toBe(200);
  const verifyBody = await verifyRes.json();
  expect(verifyBody.status).toBe('confirmed');

  await expect(page.locator('#dang-ky-ve')).toContainText(email.trim().toLowerCase());
  return { reqBody, outboxMsg, verifyBody };
}
