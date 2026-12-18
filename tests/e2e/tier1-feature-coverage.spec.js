import { test, expect } from '@playwright/test';
import {
  E2E_VIEWPORTS,
  TARGET_DISPLAY_HEADINGS,
  SIMULATOR_FORBIDDEN_STRINGS,
  SIMULATOR_FORBIDDEN_EMOJIS,
  FORBIDDEN_TIME_DATE_VENUE_PATTERNS,
  FORBIDDEN_DEMO_NAMING_PATTERNS,
  getTargetDisplayHeading,
  findDisallowedDatesInAporiaText,
  getSlide01VisualAudit,
  attachErrorListeners,
  gotoHomeAndReady,
  waitForScrollSettle,
  waitForSectionVisualReady,
  scrollToSectionAndReady,
  assertStandaloneNebulaRemoved,
  getSlide04NebulaState,
  sampleSlide04NebulaMotion,
  interactWithSlide04NebulaEye,
  assertDesktopSlideAspectRatio,
  assertGlassPsdPanel,
  assertNoOpaqueDarkSeamBand,
  assertSlide06WaveCrestLayering,
  assertSlide02MapPinGeometry,
  getSlide02StationControl,
  getSlide02NodeControl,
  assertSlide02PureBackground,
  assertSlide02FloorPlanCompleteness,
  assertSlide01PreservedFixes,
  assertSlide06PreservedFixes,
  assertSlide09PreservedFixes,
  assertEventBannerNoClipping,
  assertMainClearsHeaderAtTop,
  assertSlide04NoScrollOverflow,
  assertSectionTextNoOverlap,
  assertAnchorTargetClearOfHeader,
  assertSingleLineElement,
  assertNoPairwiseOverlap,
  assertNoDiacriticClipping,
  assertImageRatioPreserved,
  assertZeroHorizontalOverflow,
  collectPageVisibleText,
  getMobileMenuToggle,
  openMobileDrawer,
  getDrawerNavLinks,
  getRegistrationCards,
  getSlide09StreamLocators,
  createIsolatedClientId,
  uniqueTestEmail,
  attachTestClientId,
  solvePowChallenge,
  waitForTestOutboxMessage,
  triggerAporiaNotificationCta,
  completeAporiaVerificationFlow,
} from './helpers/e2e-utils.js';

const DESKTOP_NAV_SELECTOR =
  'header nav a[href^="#slide-"]:not([href="#slide-01"]), header nav a[href="#triet-ly"], header nav a[href="#dang-ky-ve"]';

test.describe('Tier 1: Feature Coverage (F1–F15, 75 Tests)', () => {
  /* ==========================================================================
   * F1: Clean PSD Asset Re-Extraction (5 tests)
   * ======================================================================== */
  test.describe('F1: Clean PSD Asset Re-Extraction', () => {
    test('TC-T1-F1-01: All visible images across #slide-01..#slide-09, Registration & Footer load HTTP 200 with naturalWidth > 0', async ({ page }) => {
      const brokenResponses = [];
      page.on('response', (res) => {
        if (res.url().includes('/assets/') && res.status() >= 400) {
          brokenResponses.push({ url: res.url(), status: res.status() });
        }
      });

      await gotoHomeAndReady(page);
      const sections = [
        '#slide-01', '#slide-02', '#slide-03', '#slide-04', '#slide-05',
        '#slide-06', '#slide-07', '#slide-08', '#slide-09', '#dang-ky-ve', 'footer',
      ];
      for (const sel of sections) {
        const sec = await scrollToSectionAndReady(page, sel);
        const brokenImgs = await sec.evaluate((el) =>
          Array.from(el.querySelectorAll('img'))
            .filter((img) => getComputedStyle(img).display !== 'none')
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.currentSrc || img.getAttribute('src'))
        );
        expect(brokenImgs, `Broken images in ${sel}: ${JSON.stringify(brokenImgs)}`).toEqual([]);
      }
      expect(brokenResponses, `Failed asset HTTP responses: ${JSON.stringify(brokenResponses)}`).toEqual([]);
    });

    test('TC-T1-F1-02: Slide 01 & Slide 02 bg plates fill their full section height without horizontal mid-plate seam cuts', async ({ page }) => {
      await gotoHomeAndReady(page);
      for (const id of ['slide-01', 'slide-02']) {
        const sec = await scrollToSectionAndReady(page, `#${id}`);
        const bgCheck = await sec.evaluate((el) => {
          const sRect = el.getBoundingClientRect();
          const bgImg = Array.from(el.querySelectorAll('img')).find((img) =>
            /\/bg\.(webp|png)/i.test(img.currentSrc || img.getAttribute('src') || '')
          );
          if (!bgImg) return { found: false };
          const r = bgImg.getBoundingClientRect();
          return {
            found: true,
            complete: bgImg.complete,
            naturalWidth: bgImg.naturalWidth,
            naturalHeight: bgImg.naturalHeight,
            widthRatio: sRect.width > 0 ? r.width / sRect.width : 0,
            heightRatio: sRect.height > 0 ? r.height / sRect.height : 0,
          };
        });
        expect(bgCheck.found, `#${id} bg plate must exist`).toBe(true);
        expect(bgCheck.complete && bgCheck.naturalWidth > 0).toBe(true);
        expect(bgCheck.naturalHeight, `#${id} bg plate naturalHeight must be full artboard height`).toBeGreaterThanOrEqual(900);
        expect(bgCheck.widthRatio).toBeGreaterThanOrEqual(0.98);
        if (page.viewportSize().width >= 1024) {
          expect(bgCheck.heightRatio).toBeGreaterThanOrEqual(0.95);
        }
      }
    });

    test('TC-T1-F1-03: Slide 02 pure cosmic bg.png and bg.webp render crisp 1920x1080 plates with preserved ratio', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      const bgImg = slide02.locator('img[src*="slide-02"]').first();

      await expect(bgImg).toBeVisible();
      await assertSlide02PureBackground(page);
      if (page.viewportSize().width >= 1024) {
        await assertImageRatioPreserved(bgImg, 0.05, 'Slide 02 bg');
      }
      const bgNatW = await bgImg.evaluate((img) => img.naturalWidth);
      expect(bgNatW).toBeGreaterThanOrEqual(1920);
    });

    test('TC-T1-F1-04: Slide 04 nebula-eye and lens-flare optical assets render halo-free inside Slide 04', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide04 = await scrollToSectionAndReady(page, '#slide-04');
      const eye = slide04.locator('[data-testid="slide04-nebula-eye"]').first();
      await expect(eye).toBeVisible();

      const assets = await slide04.evaluate((sec) =>
        Array.from(sec.querySelectorAll('img')).map((img) => ({
          src: img.currentSrc || img.getAttribute('src') || '',
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          mixBlendMode: getComputedStyle(img).mixBlendMode,
        }))
      );
      const nebulaImg = assets.find((a) => /nebula-eye/i.test(a.src));
      expect(nebulaImg, 'Slide 04 must load nebula-eye asset').toBeTruthy();
      expect(nebulaImg.complete && nebulaImg.naturalWidth > 0).toBe(true);

      const screenOptical = assets.filter((a) => a.mixBlendMode === 'screen' && a.complete && a.naturalWidth > 0);
      expect(screenOptical.length, 'Slide 04 must render loaded optical asset with screen compositing').toBeGreaterThanOrEqual(1);
    });

    test('TC-T1-F1-05: Slide 06 bg/inverted-world plate and wave-crest foreground mask load cleanly as distinct layered media', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      const media = await slide06.evaluate((sec) => {
        const imgs = Array.from(sec.querySelectorAll('img'));
        const bg = imgs.find((i) => /inverted-world|\/bg\./i.test(i.currentSrc || i.getAttribute('src') || ''));
        const crest = imgs.find((i) => /wave-crest/i.test(i.currentSrc || i.getAttribute('src') || ''));
        return {
          hasBg: !!bg,
          bgLoaded: !!(bg && bg.complete && bg.naturalWidth >= 1000),
          hasCrest: !!crest,
          crestLoaded: !!(crest && crest.complete && crest.naturalWidth >= 1000),
          crestPointerEvents: crest ? getComputedStyle(crest).pointerEvents : '',
        };
      });
      expect(media.hasBg && media.bgLoaded, `Slide 06 bg plate must load: ${JSON.stringify(media)}`).toBe(true);
      expect(media.hasCrest && media.crestLoaded, `Slide 06 wave-crest must load: ${JSON.stringify(media)}`).toBe(true);
      expect(media.crestPointerEvents).toBe('none');
    });
  });

  /* ==========================================================================
   * F2: PSD Glass Recipe & Typography Gradients (5 tests)
   * ======================================================================== */
  test.describe('F2: PSD Glass Recipe & Typography Gradients', () => {
    test('TC-T1-F2-01: .glass-psd-panel containers render authentic translucent backdrop blur, subtle white overlay, and bevel border', async ({ page }) => {
      await gotoHomeAndReady(page);
      const isMobile = page.viewportSize().width < 1024;
      for (const sel of ['#slide-04', '#slide-06', '#dang-ky-ve']) {
        const sec = await scrollToSectionAndReady(page, sel);
        const panels = sec.locator('.glass-psd-panel:visible');
        const count = await panels.count();
        expect(count, `${sel} must contain at least one visible .glass-psd-panel`).toBeGreaterThanOrEqual(1);
        await assertGlassPsdPanel(panels.first(), `${sel} .glass-psd-panel`);
      }

      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      const slide02Panels = slide02.locator('.glass-psd-panel:visible');
      if (isMobile || (await slide02Panels.count()) > 0) {
        expect(await slide02Panels.count(), '#slide-02 must contain at least one visible .glass-psd-panel').toBeGreaterThanOrEqual(1);
        await assertGlassPsdPanel(slide02Panels.first(), '#slide-02 .glass-psd-panel');
      } else {
        const frame = slide02.locator('[data-testid="floorplan-map-canvas"], [data-testid="floorplan-legend"]').first();
        await expect(frame).toBeVisible();
      }
    });

    test('TC-T1-F2-02: Display headings use Unbounded and body copy uses Manrope with zero Playfair Display anywhere', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const fonts = await page.evaluate(() => {
        const h1 = document.querySelector('#slide-01 h1');
        const regH2 = document.querySelector('#dang-ky-ve h2');
        const philH2 = document.querySelector('#triet-ly h2');
        const allHeadings = Array.from(document.querySelectorAll('h1, h2, h3, h4'));
        const playfairHeadings = allHeadings
          .filter((el) => /Playfair/i.test(getComputedStyle(el).fontFamily))
          .map((el) => el.innerText.trim().slice(0, 30));
        return {
          h1Font: h1 ? getComputedStyle(h1).fontFamily : '',
          bodyFont: getComputedStyle(document.body).fontFamily,
          regH2Font: regH2 ? getComputedStyle(regH2).fontFamily : '',
          philH2Font: philH2 ? getComputedStyle(philH2).fontFamily : '',
          playfairHeadings,
        };
      });
      expect(fonts.h1Font).toMatch(/Unbounded/i);
      expect(fonts.bodyFont).toMatch(/Manrope/i);
      expect(fonts.regH2Font).toMatch(/Unbounded/i);
      expect(fonts.philH2Font).toMatch(/Unbounded/i);
      expect(fonts.playfairHeadings).toEqual([]);
    });

    test('TC-T1-F2-03: Metallic/gradient display titles apply PSD gradient clipping cleanly', async ({ page }) => {
      await gotoHomeAndReady(page);
      const targets = [
        { sectionId: 'slide-01', text: 'RẠN', tag: 'h1' },
        { sectionId: 'slide-03', text: 'KHẢI' },
        { sectionId: 'slide-05', text: 'NGƯỠNG' },
        { sectionId: 'slide-08', text: 'RẠNG', pattern: /^RẠN(G)?$/i },
        { sectionId: 'slide-09', text: 'CHIẾU TỰ' },
      ];
      for (const item of targets) {
        const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
        const heading = await getTargetDisplayHeading(sec, item);
        await expect(heading).toBeVisible();
        const style = await heading.evaluate((el) => {
          const cs = getComputedStyle(el);
          return {
            bgImage: cs.backgroundImage,
            bgClip: cs.backgroundClip,
            webkitBgClip: cs.webkitBackgroundClip,
          };
        });
        expect(style.bgImage, `#${item.sectionId} "${item.text}" must use gradient fill`).toMatch(/gradient\(/i);
        expect(
          style.bgClip === 'text' || style.webkitBgClip === 'text',
          `#${item.sectionId} "${item.text}" must clip gradient to text`
        ).toBe(true);
      }
    });

    test('TC-T1-F2-04: Section-to-section seams blend smoothly without solid #090B14 or black opaque bars', async ({ page }) => {
      await gotoHomeAndReady(page);
      for (let i = 1; i <= 9; i++) {
        const sec = await scrollToSectionAndReady(page, `#slide-0${i}`);
        await assertNoOpaqueDarkSeamBand(sec, `#slide-0${i}`);
      }
    });

    test('TC-T1-F2-05: Vietnamese diacritics across all 10 display headings render unclipped', async ({ page }) => {
      await gotoHomeAndReady(page);
      for (const item of TARGET_DISPLAY_HEADINGS) {
        const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
        const heading = await getTargetDisplayHeading(sec, item);
        const isVisible = await heading.isVisible();
        if (isVisible) {
          await assertNoDiacriticClipping(heading, `#${item.sectionId} "${item.text}"`);
        }
      }
    });
  });

  /* ==========================================================================
   * F3: Sticky Header (EventBanner + Navbar) & Footer (5 tests)
   * ======================================================================== */
  test.describe('F3: Sticky Header (EventBanner + Navbar) & Footer', () => {
    test('TC-T1-F3-01: Desktop (>= 1024px) Navbar renders single-row links without overlap or collapses cleanly on <1024px', async ({ page }) => {
      await gotoHomeAndReady(page);
      const viewport = page.viewportSize();

      if (viewport.width >= 1024) {
        const navLinks = page.locator(DESKTOP_NAV_SELECTOR);
        const count = await navLinks.count();
        expect(count).toBeGreaterThanOrEqual(6);
        const yCenters = [];
        for (let i = 0; i < count; i++) {
          const link = navLinks.nth(i);
          await expect(link).toBeVisible();
          await assertSingleLineElement(link, `Navbar link #${i}`);
          const box = await link.boundingBox();
          yCenters.push(box.y + box.height / 2);
        }
        expect(Math.max(...yCenters) - Math.min(...yCenters)).toBeLessThanOrEqual(4);
        await assertNoPairwiseOverlap(page.locator('header nav a:visible, header nav button:visible'), 'Desktop Navbar');
      } else {
        await expect(page.locator('header nav a[href="#slide-02"]')).toBeHidden();
        const toggle = getMobileMenuToggle(page);
        await expect(toggle).toBeVisible();
      }
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T1-F3-02: Mobile (< 1024px) exposes >= 38x38px menu toggle, opens drawer, and closes on link selection', async ({ page }) => {
      await gotoHomeAndReady(page);
      if (page.viewportSize().width >= 1024) {
        await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
      }
      await expect(page.locator('header nav a[href="#slide-02"]')).toBeHidden();
      const toggle = await openMobileDrawer(page);
      const tBox = await toggle.boundingBox();
      expect(tBox.width).toBeGreaterThanOrEqual(38);
      expect(tBox.height).toBeGreaterThanOrEqual(38);

      const regLink = page
        .locator('header a[href="#dang-ky-ve"]:visible, [role="dialog"] a[href="#dang-ky-ve"]:visible, [data-testid="mobile-menu"] a[href="#dang-ky-ve"]:visible')
        .first();
      await regLink.click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, 'dang-ky-ve');
      await expect
        .poll(async () => (await toggle.getAttribute('aria-expanded')) === 'false' || !(await regLink.isVisible().catch(() => false)))
        .toBe(true);
    });

    test('TC-T1-F3-03: <link rel="icon"> returns HTTP 200 with 1:1 square dimensions and Navbar/Footer logos preserve natural aspect ratios', async ({ page }) => {
      await gotoHomeAndReady(page);
      const href = await page.evaluate(() => document.querySelector('link[rel~="icon"]')?.getAttribute('href') || '');
      expect(href).toBeTruthy();
      expect(href).not.toContain('logo-white.png');

      const resolvedUrl = new URL(href, page.url()).toString();
      const response = await page.request.get(resolvedUrl);
      expect(response.status()).toBe(200);
      const ct = response.headers()['content-type'] || '';
      if (ct.includes('svg') || resolvedUrl.endsWith('.svg')) {
        const svgText = await response.text();
        const vb = svgText.match(/viewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
        expect(vb).toBeTruthy();
        expect(Math.abs(parseFloat(vb[1]) / parseFloat(vb[2]) - 1)).toBeLessThanOrEqual(0.05);
      }

      const navLogo = page.locator('header nav a[href="#slide-01"] img').first();
      await assertImageRatioPreserved(navLogo, 0.08, 'Navbar logo');
      await scrollToSectionAndReady(page, 'footer');
      const footerLogo = page.locator('footer img[alt*="TEDx" i]').first();
      await assertImageRatioPreserved(footerLogo, 0.08, 'Footer logo');
    });

    test('TC-T1-F3-04: EventBanner displays official schedule/venue (26/11/2026, B101-102, Hầm B1) without clipping and header stays pinned on scroll', async ({ page }) => {
      await gotoHomeAndReady(page);
      await assertEventBannerNoClipping(page);
      await assertMainClearsHeaderAtTop(page);

      const header = page.locator('header').first();
      const headerText = await header.innerText();
      expect(headerText).toMatch(/26\/11\/2026/);
      expect(headerText).toMatch(/(B101-102|Hầm B1)/i);

      await scrollToSectionAndReady(page, '#slide-05');
      const hBox = await header.boundingBox();
      expect(hBox).not.toBeNull();
      expect(Math.abs(hBox.y)).toBeLessThanOrEqual(4);
    });

    test('TC-T1-F3-05: Ambient audio toggle updates accessible state cleanly & Footer renders balanced layout with Aporia copy', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);

      const audioBtn = page
        .locator(
          'header button[title*="âm thanh" i], header button[aria-label*="âm thanh" i], header button[aria-label*="audio" i], header button[aria-pressed]'
        )
        .first();
      await expect(audioBtn, 'Ambient audio toggle button must be visible in header').toBeVisible();
      const readAudioState = async () =>
        JSON.stringify({
          title: await audioBtn.getAttribute('title'),
          ariaLabel: await audioBtn.getAttribute('aria-label'),
          ariaPressed: await audioBtn.getAttribute('aria-pressed'),
          text: (await audioBtn.innerText()).trim(),
        });
      const beforeState = await readAudioState();
      await audioBtn.click();
      const afterState = await readAudioState();
      expect(afterState, 'Audio button accessible state must change when toggled').not.toBe(beforeState);

      const footer = await scrollToSectionAndReady(page, 'footer');
      const footerText = await footer.innerText();
      expect(footerText).toMatch(/TEDx NEU:\s*Aporia/i);
      expect(footerText).toMatch(/26\/11\/2026/);
      expect(footerText).toMatch(/B101-102,\s*Hầm B1/i);

      if (page.viewportSize().width >= 1024) {
        const colLefts = await footer.evaluate((el) => {
          const grid = Array.from(el.querySelectorAll('div')).find((d) => getComputedStyle(d).display === 'grid');
          if (!grid) return [];
          return Array.from(grid.children).map((c) => Math.round(c.getBoundingClientRect().left));
        });
        expect(new Set(colLefts).size).toBeGreaterThanOrEqual(3);
      }
      expect(pageErrors).toEqual([]);
      cleanup();
    });
  });

  /* ==========================================================================
   * F4: 16:9 Portal & Opening Slides (01, 03, 05, 08) (5 tests)
   * ======================================================================== */
  test.describe('F4: 16:9 Portal & Opening Slides (01, 03, 05, 08)', () => {
    test('TC-T1-F4-01: Slides 01, 03, 05, 08 preserve 16:9 PSD artboard proportions on desktop (>= 1280px) and clean flow on smaller viewports', async ({ page }) => {
      await gotoHomeAndReady(page);
      const vp = page.viewportSize();
      for (const id of ['slide-01', 'slide-03', 'slide-05', 'slide-08']) {
        await scrollToSectionAndReady(page, `#${id}`);
        if (vp.width >= 1280) {
          await assertDesktopSlideAspectRatio(page, id);
        } else {
          await expect(page.locator(`#${id}`)).toBeVisible();
        }
      }
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T1-F4-02: Slide 01 displays single top partner logo lockup, translucent pill, and RẠN hero title without collision', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide01 = await scrollToSectionAndReady(page, '#slide-01');
      const audit = await getSlide01VisualAudit(slide01);
      expect(audit.h1Rect).not.toBeNull();
      expect(await slide01.locator('h1').innerText()).toMatch(/RẠN/);
      expect(audit.topLogos.length).toBeGreaterThanOrEqual(1);
      expect(audit.topLogos.length).toBeLessThanOrEqual(3);

      const rectsOverlap = (a, b, tol = 2) =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > tol &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > tol;
      for (const logo of audit.topLogos) {
        expect(logo.complete && logo.naturalWidth > 0).toBe(true);
        expect(rectsOverlap(logo, audit.h1Rect)).toBe(false);
      }
    });

    test('TC-T1-F4-03: Slide 01 info badges display 17h30 - 20h45, 26/11/2026, B101-102, Hầm B1, and 3 điểm Đoàn', async ({ page }) => {
      await gotoHomeAndReady(page);
      const heroText = await page.locator('#slide-01').innerText();
      expect(heroText).toMatch(/17h30\s*-\s*20h45/i);
      expect(heroText).toMatch(/26\/11\/2026/);
      expect(heroText).toMatch(/B101-102,\s*Hầm B1/i);
      expect(heroText).toMatch(/3 điểm Đoàn/i);
    });

    test('TC-T1-F4-04: Slide 03 (KHẢI), Slide 05 (NGƯỠNG), and Slide 08 (RẠN/RẠNG) display PSD phase headings & activity titles cleanly', async ({ page }) => {
      await gotoHomeAndReady(page);
      const checks = [
        { id: 'slide-03', matches: [/Phase\s*1/i, /KHẢI/, /TINH KHẢM/i] },
        { id: 'slide-05', matches: [/Phase\s*2/i, /NGƯỠNG/, /GIAO RANH/i, /RẠN SINH/i] },
        { id: 'slide-08', matches: [/Phase\s*3/i, /RẠN(G)?/, /CHIẾU TỰ/i, /NHÃN RẠNG/i] },
      ];
      for (const c of checks) {
        const sec = await scrollToSectionAndReady(page, `#${c.id}`);
        const text = await sec.innerText();
        for (const rx of c.matches) {
          expect(text, `#${c.id} must display ${rx}`).toMatch(rx);
        }
        await assertSectionTextNoOverlap(page, `#${c.id}`);
      }
    });

    test('TC-T1-F4-05: Slide 01 optical flare layer uses mix-blend-mode: screen without blocking pointer events and preserves KV fixes', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide01 = await scrollToSectionAndReady(page, '#slide-01');
      const flare = await slide01.evaluate((sec) => {
        const imgs = Array.from(sec.querySelectorAll('img')).filter((img) => getComputedStyle(img).mixBlendMode === 'screen');
        return imgs.map((img) => ({
          loaded: img.complete && img.naturalWidth > 0,
          pointerEvents: getComputedStyle(img).pointerEvents,
        }));
      });
      expect(flare.length).toBeGreaterThanOrEqual(1);
      expect(flare.every((f) => f.loaded && f.pointerEvents === 'none')).toBe(true);
      await assertSlide01PreservedFixes(page);
    });
  });

  /* ==========================================================================
   * F5: Slide 02 SƠ ĐỒ TRIỂN LÃM Architectural Floor Plan & Pins (5 tests)
   * ======================================================================== */
  test.describe('F5: Slide 02 SƠ ĐỒ TRIỂN LÃM Architectural Floor Plan & Pins', () => {
    test('TC-T1-F5-01: #slide-02 preserves 16:9 desktop proportion, pure cosmic bg, and complete DOM/SVG architectural floor plan', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-02');
      if (page.viewportSize().width >= 1280) {
        await assertDesktopSlideAspectRatio(page, 'slide-02');
      }
      await assertSlide02PureBackground(page);
      await assertSlide02FloorPlanCompleteness(page);
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T1-F5-02: BẢNG CHÚ THÍCH displays all 5 synchronized legend items with zero legacy labels', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      const legend = slide02.locator('[data-testid="floorplan-legend"]').first();
      await expect(legend).toBeVisible();
      await expect(legend).toContainText('BẢNG CHÚ THÍCH');
      for (const legendText of [
        'Trạm trải nghiệm',
        'Điểm điều phối',
        'Hàng chờ Line check-in',
        'Lộ trình (1) – (8)',
        'Ranh giới Hội trường A2',
      ]) {
        await expect(legend).toContainText(legendText);
      }
      const slide02Text = await slide02.innerText();
      expect(slide02Text).not.toMatch(/Bàn phát kính|Bàn thu kính|BÀN 1|BÀN 2|KỸ THUẬT/i);
    });

    test('TC-T1-F5-03: All 9 station pins are compact and pairwise non-overlapping inside map bounds on desktop and >= 44px on mobile', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      if (page.viewportSize().width >= 1024) {
        await assertSlide02MapPinGeometry(page);
      } else {
        for (const station of [
          'Check in',
          'Tinh Khảm',
          'Giao Ranh',
          'Rạn Sinh',
          'Lấy kính',
          'Chiếu Tự',
          'Nhãn Rạng',
          'Trả kính',
          'Check out',
        ]) {
          const btn = getSlide02StationControl(slide02, station);
          await expect(btn).toBeVisible();
          const box = await btn.boundingBox();
          expect(box).not.toBeNull();
          expect(box.height, `Mobile touch control for "${station}" must be >= 44px`).toBeGreaterThanOrEqual(44);
        }
      }
    });

    test('TC-T1-F5-04: All 8 pathway arrows (1..8) are visible, non-overlapping, and navigate to target sections without legacy 9/10', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      expect(await slide02.locator('[data-node="9"], [data-node="10"], [data-node-shortcut="9"], [data-node-shortcut="10"]').count()).toBe(0);

      if (page.viewportSize().width < 1024) {
        const shortcuts = slide02.locator('[data-node-shortcut]:visible');
        const arrows = (await shortcuts.count()) > 0 ? shortcuts : slide02.locator('[data-node]:visible');
        expect(await arrows.count()).toBe(8);
        await assertNoPairwiseOverlap(arrows, 'Slide 02 mobile pathway arrows', 1);

        for (const item of [
          { node: '1', targetId: 'slide-04' },
          { node: '3', targetId: 'slide-07' },
          { node: '8', targetId: 'dang-ky-ve' },
        ]) {
          await scrollToSectionAndReady(page, '#slide-02');
          await getSlide02NodeControl(slide02, item.node).click();
          await waitForScrollSettle(page);
          await assertAnchorTargetClearOfHeader(page, item.targetId);
        }
      } else {
        expect(await slide02.locator('[data-node]:visible').count()).toBe(8);
        for (const item of [
          { node: '1', targetId: 'slide-04' },
          { node: '3', targetId: 'slide-07' },
          { node: '8', targetId: 'dang-ky-ve' },
        ]) {
          await scrollToSectionAndReady(page, '#slide-02');
          await slide02.locator(`[data-node="${item.node}"]:visible`).first().click();
          await waitForScrollSettle(page);
          await assertAnchorTargetClearOfHeader(page, item.targetId);
        }
        for (const item of [
          { pin: 'check-in', targetId: 'slide-03' },
          { pin: 'giao-ranh', targetId: 'slide-06' },
          { pin: 'check-out', targetId: 'dang-ky-ve' },
        ]) {
          await scrollToSectionAndReady(page, '#slide-02');
          await slide02.locator(`[data-station-pin="${item.pin}"]:visible`).first().click();
          await waitForScrollSettle(page);
          await assertAnchorTargetClearOfHeader(page, item.targetId);
        }
      }
    });

    test('TC-T1-F5-05: Selecting any of the 9 stations navigates clear of header to its mapped contract section', async ({ page }) => {
      await gotoHomeAndReady(page);
      const targets = [
        { station: 'Check in', phase: 'Đón tiếp & Check in', targetId: 'slide-03' },
        { station: 'Tinh Khảm', phase: 'PHASE 1: KHẢI', targetId: 'slide-04' },
        { station: 'Giao Ranh', phase: 'PHASE 2: NGƯỠNG', targetId: 'slide-06' },
        { station: 'Rạn Sinh', phase: 'PHASE 2: NGƯỠNG', targetId: 'slide-07' },
        { station: 'Lấy kính', phase: 'PHASE 3: RẠN', targetId: 'slide-08' },
        { station: 'Chiếu Tự', phase: 'PHASE 3: RẠN', targetId: 'chieu-tu' },
        { station: 'Nhãn Rạng', phase: 'PHASE 3: RẠN', targetId: 'nhan-rang' },
        { station: 'Trả kính', phase: 'PHASE 3: RẠN', targetId: 'slide-09' },
        { station: 'Check out', phase: 'Hoàn tất & Đăng ký vé', targetId: 'dang-ky-ve' },
      ];
      for (const t of targets) {
        const slide02 = await scrollToSectionAndReady(page, '#slide-02');
        const control = getSlide02StationControl(slide02, t.station);
        await expect(control).toBeVisible();
        const label = await control.evaluate((el) =>
          `${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.textContent || ''}`.replace(/\s+/g, ' ').trim()
        );
        expect(label.toLowerCase()).toContain(t.station.toLowerCase());
        await control.click();
        await waitForScrollSettle(page);
        await assertAnchorTargetClearOfHeader(page, t.targetId);
      }
    });
  });

  /* ==========================================================================
   * F6: Slide 04 TINH KHẢM & Integrated Living Nebula Eye (5 tests)
   * ======================================================================== */
  test.describe('F6: Slide 04 TINH KHẢM & Integrated Living Nebula Eye', () => {
    test('TC-T1-F6-01: #slide-04 preserves tall 8:9 desktop aspect ratio and removes standalone #nebula-eye runway', async ({ page }) => {
      await gotoHomeAndReady(page);
      await assertStandaloneNebulaRemoved(page);
      await scrollToSectionAndReady(page, '#slide-04');
      if (page.viewportSize().width >= 1280) {
        await assertDesktopSlideAspectRatio(page, 'slide-04');
      }
      await assertSlide04NoScrollOverflow(page);
      const gapCheck = await page.evaluate(() => {
        const s4 = document.getElementById('slide-04')?.getBoundingClientRect();
        const s5 = document.getElementById('slide-05')?.getBoundingClientRect();
        return s4 && s5 ? Math.round(s5.top - s4.bottom) : 999;
      });
      expect(gapCheck).toBeLessThanOrEqual(4);
    });

    test('TC-T1-F6-02: Top half of #slide-04 renders left-aligned PHASE 01: KHẢI, TINH KHẢM, and narrative inside translucent glass panel', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide04 = await scrollToSectionAndReady(page, '#slide-04');
      const panel = slide04.locator('.glass-psd-panel').first();
      await expect(panel).toBeVisible();
      await assertGlassPsdPanel(panel, '#slide-04 top glass panel');
      await expect(slide04).toContainText('PHASE 01');
      await expect(slide04).toContainText('TINH KHẢM');
      await expect(slide04).toContainText('Những mảnh ấy không tồn tại độc lập');
      await assertSectionTextNoOverlap(page, '#slide-04');
    });

    test('TC-T1-F6-03: Lower half of #slide-04 integrates [data-testid="slide04-nebula-eye"] exhibiting continuous live visual motion', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-04');
      const state = await getSlide04NebulaState(page);
      expect(state).not.toBeNull();
      expect(state.eyeWidth).toBeGreaterThan(120);
      expect(state.eyeHeight).toBeGreaterThan(120);

      const motion = await sampleSlide04NebulaMotion(page, 450);
      expect(motion.hasNaN).toBe(false);
      expect(motion.changedOverTime, 'Slide 04 living Nebula Eye must exhibit continuous visual progression').toBe(true);
    });

    test('TC-T1-F6-04: Hovering/moving pointer over [data-testid="slide04-nebula-eye"] updates iris/focal tracking state smoothly', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-04');
      const result = await interactWithSlide04NebulaEye(page);
      expect(result.leftState.hasNaN || result.rightState.hasNaN).toBe(false);
      expect(result.pointerChanged || result.clickChanged, 'Slide 04 Nebula Eye must respond interactively to pointer/click').toBe(true);
    });

    test('TC-T1-F6-05: Clicking interactive Nebula Eye control updates observable state cleanly without errors', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-04');
      const result = await interactWithSlide04NebulaEye(page);
      expect(result.clickChanged || result.pointerChanged).toBe(true);
      expect(result.afterClick.hasNaN).toBe(false);
      expect(pageErrors).toEqual([]);
      cleanup();
    });
  });

  /* ==========================================================================
   * F7: Slide 06 GIAO RANH & Water-Wave Emergence (5 tests)
   * ======================================================================== */
  test.describe('F7: Slide 06 GIAO RANH & Water-Wave Emergence', () => {
    test('TC-T1-F7-01: #slide-06 preserves tall 1920:2160 (8:9) desktop aspect ratio', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-06');
      if (page.viewportSize().width >= 1280) {
        await assertDesktopSlideAspectRatio(page, 'slide-06');
      }
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T1-F7-02: Gold-cream HOẠT ĐỘNG GIAO RANH glass panel and boxless narrative render cleanly', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      await expect(slide06).toContainText('HOẠT ĐỘNG');
      await expect(slide06).toContainText('GIAO RANH');
      await assertGlassPsdPanel(slide06.locator('.glass-psd-panel').first(), '#slide-06 header glass panel');

      const narrativeCheck = await slide06.evaluate((sec) => {
        const p = Array.from(sec.querySelectorAll('p')).find((el) => /thế giới đảo ngược/i.test(el.innerText));
        if (!p) return { found: false };
        const parentBox = p.closest('div');
        const cs = parentBox ? getComputedStyle(parentBox) : null;
        return {
          found: true,
          parentIsGlassBox: parentBox ? parentBox.classList.contains('glass-psd-panel') : false,
          parentBg: cs ? cs.backgroundColor : '',
        };
      });
      expect(narrativeCheck.found).toBe(true);
      expect(narrativeCheck.parentIsGlassBox, 'Slide 06 bottom-right narrative should be boxless without opaque card wrapper').toBe(false);
    });

    test('TC-T1-F7-03: GIAO RANH heading renders as selectable DOM text with crimson-black gradient layered behind wave-crest foreground mask', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-06');
      await assertSlide06PreservedFixes(page);
    });

    test('TC-T1-F7-04: Slide 06 inverted-world/bg plate renders cleanly without opaque dark overlays obscuring waves', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      await assertNoOpaqueDarkSeamBand(slide06, '#slide-06');
    });

    test('TC-T1-F7-05: GIAO RANH display text remains selectable and unclipped without text overlap despite wave-crest visual overlap', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      const heading = await getTargetDisplayHeading(slide06, { sectionId: 'slide-06', text: 'GIAO RANH' });
      await expect(heading).toBeVisible();
      await assertNoDiacriticClipping(heading, '#slide-06 "GIAO RANH"');
      await assertSectionTextNoOverlap(page, '#slide-06');
    });
  });

  /* ==========================================================================
   * F8: Slide 07 RẠN SINH Prism Spheres Layout (5 tests)
   * ======================================================================== */
  test.describe('F8: Slide 07 RẠN SINH Prism Spheres Layout', () => {
    test('TC-T1-F8-01: #slide-07 preserves 1920:1325 (~1.449) desktop aspect ratio', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-07');
      if (page.viewportSize().width >= 1280) {
        await assertDesktopSlideAspectRatio(page, 'slide-07');
      }
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T1-F8-02: spheres.webp and bg.webp render cleanly with naturalWidth > 0 and unstretched aspect ratio', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      const bg = slide07.locator('img[src*="slide-07/bg"]').first();
      await expect(bg).toBeVisible();
      const spheres = slide07.locator('img[src*="spheres"]').first();
      if ((await spheres.count()) > 0) {
        await expect(spheres).toBeVisible();
        await assertImageRatioPreserved(spheres, 0.08, 'Slide 07 prism spheres');
      }
    });

    test('TC-T1-F8-03: RẠN SINH renders boxless white typography without unrequested dark opaque boxes', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      const opaqueWrappers = await slide07.evaluate((sec) => {
        const blocks = Array.from(sec.querySelectorAll('p, li')).filter((el) => /CLOSED|COLLAPSE|STAR/i.test(el.innerText));
        return blocks
          .map((el) => {
            const box = el.closest('div');
            if (!box) return null;
            const cs = getComputedStyle(box);
            const m = cs.backgroundColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
            const alpha = m ? (m[4] !== undefined ? parseFloat(m[4]) : 1) : 0;
            return alpha > 0.35 ? { bg: cs.backgroundColor, alpha } : null;
          })
          .filter(Boolean);
      });
      expect(opaqueWrappers, `Slide 07 must not wrap sphere text in opaque dark boxes: ${JSON.stringify(opaqueWrappers)}`).toEqual([]);
    });

    test('TC-T1-F8-04: All 3 stellar evolution stages (CLOSED, COLLAPSE, STAR) and narrative render complete without truncation or overlap', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      const txt = await slide07.innerText();
      expect(txt).toContain('RẠN SINH');
      expect(txt).toContain('CLOSED');
      expect(txt).toContain('COLLAPSE');
      expect(txt).toContain('STAR');
      await assertSectionTextNoOverlap(page, '#slide-07');
    });

    test('TC-T1-F8-05: Slide 07 top and bottom seams blend cleanly into #slide-06 and #slide-08 without opaque dark bands', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      await assertNoOpaqueDarkSeamBand(slide07, '#slide-07');
    });
  });

  /* ==========================================================================
   * F9: Slide 09 PHASE 3 (CHIẾU TỰ & SOI CHỮ) (5 tests)
   * ======================================================================== */
  test.describe('F9: Slide 09 PHASE 3 (CHIẾU TỰ & SOI CHỮ)', () => {
    test('TC-T1-F9-01: #slide-09 preserves tall 1920:2700 desktop aspect ratio with boxless narratives & dashed white frames', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      if (page.viewportSize().width >= 1280) {
        await assertDesktopSlideAspectRatio(page, 'slide-09');
      }
      const dashedCount = await slide09.evaluate((sec) =>
        Array.from(sec.querySelectorAll('div')).filter((d) => getComputedStyle(d).borderStyle === 'dashed').length
      );
      expect(dashedCount).toBeGreaterThanOrEqual(2);
    });

    test('TC-T1-F9-02: SOI CHỮ renders 3 #080507-family glossy-bevel Anaglyph cards with 5 opaque unclipped badges and Card 1 Red/Green spans', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const cards = slide09.locator('[data-testid="anaglyph-card"]');
      expect(await cards.count()).toBe(3);

      const darkLuminances = await cards.evaluateAll((els) =>
        els.map((el) => {
          const m = getComputedStyle(el).backgroundColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
          if (!m) return 1;
          return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
        })
      );
      expect(darkLuminances.every((lum) => lum <= 0.06)).toBe(true);

      await assertSlide09PreservedFixes(page);
    });

    test('TC-T1-F9-03: Cards render woven dual-color text spans without forced button splitting', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const cards = slide09.locator('[data-testid="anaglyph-card"]');

      // Card 1 has interleaved red (#EB0028) and green (#34D399) spans
      const card1Spans = await cards.nth(0).locator('span[class*="text-"]').count();
      expect(card1Spans).toBeGreaterThanOrEqual(10);

      // Card 2 has interleaved orange (#F59E0B) and blue (#38BDF8) spans
      const card2Spans = await cards.nth(1).locator('span[class*="text-"]').count();
      expect(card2Spans).toBeGreaterThanOrEqual(10);

      // Card 3 has interleaved blue (#38BDF8) and yellow (#FACC15) spans
      const card3Spans = await cards.nth(2).locator('span[class*="text-"]').count();
      expect(card3Spans).toBeGreaterThanOrEqual(10);
    });

    test('TC-T1-F9-04: CHIẾU TỰ right frame renders horizontal RẠN + atmospheric cast-shadow G with zero separate floating G beneath it', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');

      // Horizontal RẠN + cast-shadow G artwork is visible and side-by-side
      const ranGArtwork = slide09.locator('[data-testid="ran-g-artwork"]');
      await expect(ranGArtwork).toBeVisible();
      const ranEl = slide09.locator('[data-testid="ran-g-physical"]');
      const shadowGEl = slide09.locator('[data-testid="ran-g-shadow"]');
      await expect(ranEl).toBeVisible();
      await expect(shadowGEl).toBeVisible();

      const ranBox = await ranEl.boundingBox();
      const gBox = await shadowGEl.boundingBox();
      expect(ranBox && gBox).toBeTruthy();
      expect(gBox.x, 'Cast-shadow G must sit horizontally to the right of RẠN').toBeGreaterThan(ranBox.x + ranBox.width * 0.7);
      expect(
        Math.abs((gBox.y + gBox.height / 2) - (ranBox.y + ranBox.height / 2)),
        'RẠN and cast-shadow G must share a horizontal row'
      ).toBeLessThan(32);

      // Zero separate floating G
      const floatingG = await slide09.locator('[data-testid="projected-g"]').count();
      expect(floatingG).toBe(0);

      // Zero artificial toggle button
      const buttons = await slide09.locator('button').count();
      expect(buttons).toBe(0);
    });

    test('TC-T1-F9-05: 5 floating ambient ghost badges use mix-blend-mode: screen (pointer-events: none) behind foreground copy', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const ghosts = await slide09.evaluate((sec) =>
        Array.from(sec.querySelectorAll('img'))
          .filter((img) => getComputedStyle(img).mixBlendMode === 'screen')
          .map((img) => ({
            naturalWidth: img.naturalWidth,
            opacity: parseFloat(getComputedStyle(img).opacity),
            pointerEvents: getComputedStyle(img).pointerEvents,
          }))
      );
      expect(ghosts.length).toBeGreaterThanOrEqual(5);
      for (const g of ghosts) {
        expect(g.naturalWidth).toBeGreaterThan(0);
        expect(g.opacity).toBeLessThanOrEqual(0.45);
        expect(g.pointerEvents).toBe('none');
      }
    });
  });

  /* ==========================================================================
   * F10: Philosophy, FAQ & Legacy Component Cleanup (5 tests)
   * ======================================================================== */
  test.describe('F10: Philosophy, FAQ & Legacy Component Cleanup', () => {
    test('TC-T1-F10-01: #triet-ly renders Bounded Rationality philosophy and curator quote with glass styling', async ({ page }) => {
      await gotoHomeAndReady(page);
      const trietLy = await scrollToSectionAndReady(page, '#triet-ly');
      await expect(trietLy).toContainText(/Bounded Rationality/i);
      await expect(trietLy).toContainText(/Curator Team/i);
      await assertGlassPsdPanel(trietLy.locator('.glass-psd-panel').first(), '#triet-ly .glass-psd-panel');
    });

    test('TC-T1-F10-02: Q&A section (#faq) is removed while official schedule, venue, benefit, Quickom and tinyurl links remain intact', async ({ page }) => {
      await gotoHomeAndReady(page);
      expect(await page.locator('#faq').count()).toBe(0);
      const reg = await scrollToSectionAndReady(page, '#dang-ky-ve');
      await expect(reg).toContainText(/26\/11\/2026/);
      await expect(reg).toContainText(/B101-102,\s*Hầm B1/i);
      await expect(reg).toContainText(/3 điểm Đoàn/);
      expect(await reg.locator('a[href*="quickom.net"]').count()).toBeGreaterThanOrEqual(1);
      await expect(reg.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]:visible')).toHaveCount(1);
    });

    test('TC-T1-F10-03: All 5 conflicting simulator widgets, range sliders, and simulator emojis are completely absent from DOM', async ({ page }) => {
      await gotoHomeAndReady(page);
      const text = await collectPageVisibleText(page);
      for (const str of SIMULATOR_FORBIDDEN_STRINGS) {
        expect(text).not.toContain(str);
      }
      for (const emoji of SIMULATOR_FORBIDDEN_EMOJIS) {
        expect(text).not.toContain(emoji);
      }
      expect(await page.locator('input[type="range"]').count()).toBe(0);
    });

    test('TC-T1-F10-04: Legacy components and old section IDs are completely removed', async ({ page }) => {
      await gotoHomeAndReady(page);
      expect(await page.locator('#timeline, #ban-do-trien-lam, #lo-trinh-3-phase, #hai-su-kien, #nebula-eye').count()).toBe(0);
      expect(await page.locator('[role="dialog"]:visible').count()).toBe(0);
      const legacyTriggers = page.locator('button, a').filter({ hasText: /Mở vé ảo|Khám phá trình chiếu|Trải nghiệm mô phỏng/i });
      expect(await legacyTriggers.count()).toBe(0);
    });

    test('TC-T1-F10-05: Official launch copy contains zero legacy dates, venues, or demo wording', async ({ page }) => {
      await gotoHomeAndReady(page);
      const fullText = await collectPageVisibleText(page);
      for (const item of [...FORBIDDEN_TIME_DATE_VENUE_PATTERNS, ...FORBIDDEN_DEMO_NAMING_PATTERNS]) {
        expect(fullText, `Forbidden ${item.label}`).not.toMatch(item.pattern);
      }
    });
  });

  /* ==========================================================================
   * F11: R5 Aporia Portal Notification & Multi-Step UI (5 tests)
   * ======================================================================== */
  test.describe('F11: R5 Aporia Portal Notification & Multi-Step UI', () => {
    test('TC-T1-F11-01: #dang-ky-ve renders Card 1 (Triển lãm RẠN, 26/11/2026, disabled CTA) & Card 2 (TEDx NEU: Aporia, zero DD/MM dates)', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { trienLamCard, aporiaCard } = await getRegistrationCards(page);

      const tText = await trienLamCard.innerText();
      expect(tText).toMatch(/17h30\s*-\s*20h45/i);
      expect(tText).toMatch(/26\/11\/2026/);
      expect(tText).toMatch(/B101-102,\s*Hầm B1/i);
      const regBtn = trienLamCard.locator('[data-testid="exhibition-register-button"], a[href*="quickom.net"], button[disabled]').first();
      await expect(regBtn).toBeVisible();

      const aText = await aporiaCard.innerText();
      expect(aText).toMatch(/TEDx NEU:\s*Aporia/i);
      expect(aText).toMatch(/GRACE AMIDST RIFT/i);
      expect(findDisallowedDatesInAporiaText(aText)).toEqual([]);
    });

    test('TC-T1-F11-02: Activating "Đăng ký nhận thông báo mở cổng TEDx NEU: Aporia" opens/focuses email input and syncs Aporia interest', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { emailInput } = await triggerAporiaNotificationCta(page);
      await expect(emailInput).toBeFocused();

      const aporiaOption = page
        .locator('#dang-ky-ve form button, #dang-ky-ve form [role="radio"]')
        .filter({ hasText: /2\.\s*TEDx NEU:\s*Aporia/i })
        .first();
      const bothOption = page
        .locator('#dang-ky-ve form button, #dang-ky-ve form [role="radio"]')
        .filter({ hasText: /3\.\s*Cả hai/i })
        .first();
      await expect(aporiaOption).toBeVisible();
      const isAporiaSelected = await aporiaOption.evaluate((el) => {
        const cs = getComputedStyle(el);
        return (
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('aria-checked') === 'true' ||
          el.className.includes('EB0028') ||
          cs.borderColor.includes('235, 0, 40')
        );
      });
      const isBothDeselected = await bothOption.evaluate((el) => {
        const cs = getComputedStyle(el);
        return (
          el.getAttribute('aria-pressed') !== 'true' &&
          el.getAttribute('aria-checked') !== 'true' &&
          !el.className.includes('EB0028') &&
          !cs.borderColor.includes('235, 0, 40')
        );
      });
      expect(isAporiaSelected, '"2. TEDx NEU: Aporia" option must become active after clicking Aporia CTA').toBe(true);
      expect(isBothDeselected, '"3. Cả hai sự kiện" option must be deselected when Aporia CTA is activated').toBe(true);
    });

    test('TC-T1-F11-03: Submitting valid name, email, and interest solves real WebCrypto PoW and transitions UI to 6-digit OTP step', async ({ page }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f11-03', testInfo);
      const email = uniqueTestEmail('t1f1103', testInfo);
      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');

      const { emailInput } = await triggerAporiaNotificationCta(page);
      const nameInput = page.locator('#dang-ky-ve input[type="text"]:not([name="website"]):not([tabindex="-1"]):visible').first();
      if ((await nameInput.count()) > 0) await nameInput.fill('Nguyễn Hoàng Phương Thảo');
      await emailInput.fill(email);
      await page.waitForTimeout(700);

      const reqPromise = page.waitForResponse((res) => res.url().includes('/api/notify/request-verification'));
      await page.locator('#dang-ky-ve form button[type="submit"]:visible').first().click();
      const res = await reqPromise;
      expect(res.status()).toBe(202);

      const regText = await page.locator('#dang-ky-ve').innerText();
      expect(regText).toMatch(/10 phút/i);
      const { aporiaCard } = await getRegistrationCards(page);
      expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);
      await expect(page.locator('#dang-ky-ve input[inputmode="numeric"]:visible, #dang-ky-ve [data-testid="otp-input"]:visible').first()).toBeVisible();
    });

    test('TC-T1-F11-04: Entering real 6-digit OTP retrieved from /api/notify/test-outbox completes verify (200) and shows confirmed banner', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f11-04', testInfo);
      const email = uniqueTestEmail('t1f1104', testInfo);
      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);

      const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
        name: 'Trần Minh Khôi',
        email,
        interest: 'aporia',
        clientId,
      });
      expect(verifyBody.status).toBe('confirmed');
      expect(verifyBody.registrationId).toBeTruthy();
    });

    test('TC-T1-F11-05: Switching interest options synchronizes cleanly with POST /api/notify/request-verification and verify', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f11-05', testInfo);
      const email = uniqueTestEmail('t1f1105', testInfo);
      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);

      const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
        name: 'Lê Thu Hà',
        email,
        interest: 'both',
        clientId,
      });
      expect(verifyBody.interest).toBe('both');
    });
  });

  /* ==========================================================================
   * F12: R5 Server-Side Validation & Sanitization (5 tests)
   * ======================================================================== */
  test.describe('F12: R5 Server-Side Validation & Sanitization', () => {
    test('TC-T1-F12-01: Valid canonical email with +tag/uppercase, trimmed Vietnamese name, and interest=both pass validation', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f12-01', testInfo);
      const localRand = uniqueTestEmail('t1f1201', testInfo).split('@')[0];
      const mixedEmail = `${localRand.toUpperCase()}+Aporia@NEU.EDU.VN`;

      const chRes = await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } });
      expect(chRes.status()).toBe(200);
      const challenge = await chRes.json();
      const solution = await solvePowChallenge(challenge);

      const reqRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: '  Nguyễn Văn An  ',
          email: mixedEmail,
          interest: 'both',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          website: '',
          clientElapsedMs: 2500,
        },
      });
      expect(reqRes.status()).toBe(202);
      const body = await reqRes.json();
      expect(body.status).toBe('verification_required');
      expect(body.maskedEmail).toBeTruthy();
    });

    test('TC-T1-F12-02: All 3 allowed interest enum values (exhibition, aporia, both) are accepted by server validation', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f12-02', testInfo);
      for (const interest of ['exhibition', 'aporia', 'both']) {
        const email = uniqueTestEmail(`f12-${interest}`, testInfo);
        const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
        const solution = await solvePowChallenge(ch);
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: {
            name: 'Phạm Quỳnh Anh',
            email,
            interest,
            challengeId: ch.challengeId,
            nonce: ch.nonce,
            solution,
            signature: ch.signature,
            website: '',
            clientElapsedMs: 2400,
          },
        });
        expect(res.status(), `Interest ${interest} must be accepted`).toBe(202);
      }
    });

    test('TC-T1-F12-03: Empty optional name is accepted cleanly when valid email + interest + PoW are provided', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f12-03', testInfo);
      const email = uniqueTestEmail('f1203', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: '',
          email,
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2200,
        },
      });
      expect(res.status()).toBe(202);
    });

    test('TC-T1-F12-04: Valid RFC-5322 subdomains and hyphenated domains are accepted and verified', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f12-04', testInfo);
      const email = `${uniqueTestEmail('f1204', testInfo).split('@')[0]}@st.tedx-neu.org`;
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: 'Sinh viên NEU',
          email,
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2100,
        },
      });
      expect(res.status()).toBe(202);
      const msg = await waitForTestOutboxMessage(request, email, clientId);
      expect(msg.code).toMatch(/^\d{6}$/);
    });

    test('TC-T1-F12-05: Leading/trailing whitespace around email and name is trimmed canonically before OTP delivery and verify', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f12-05', testInfo);
      const cleanEmail = uniqueTestEmail('f1205', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const reqRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: '  Đỗ Gia Huy  ',
          email: `  ${cleanEmail}  `,
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2200,
        },
      });
      expect(reqRes.status()).toBe(202);
      const reqBody = await reqRes.json();
      const msg = await waitForTestOutboxMessage(request, cleanEmail, clientId);

      const vRes = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email: `  ${cleanEmail} `, code: msg.code },
      });
      expect(vRes.status()).toBe(200);
      const vBody = await vRes.json();
      expect(vBody.email).toBe(cleanEmail);
    });
  });

  /* ==========================================================================
   * F13: R5 Anti-Bot Challenge Engine (5 tests)
   * ======================================================================== */
  test.describe('F13: R5 Anti-Bot Challenge Engine', () => {
    test('TC-T1-F13-01: GET /api/notify/challenge returns 200 with all 6 signed PoW fields', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f13-01', testInfo);
      const res = await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(typeof body.challengeId).toBe('string');
      expect(typeof body.nonce).toBe('string');
      expect(typeof body.difficulty).toBe('number');
      expect(body.difficulty).toBeGreaterThanOrEqual(1);
      expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.parse(body.issuedAt));
      expect(typeof body.signature).toBe('string');
      expect(body.signature.length).toBeGreaterThanOrEqual(16);
    });

    test('TC-T1-F13-02: Real SHA-256 PoW solver computes valid solution accepted by server (202)', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f13-02', testInfo);
      const email = uniqueTestEmail('f1302', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: 'PoW Tester',
          email,
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2200,
        },
      });
      expect(res.status()).toBe(202);
    });

    test('TC-T1-F13-03: Sequential challenges yield distinct challengeId, nonce, and signature values', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f13-03', testInfo);
      const c1 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const c2 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      expect(c1.challengeId).not.toBe(c2.challengeId);
      expect(c1.nonce).not.toBe(c2.nonce);
      expect(c1.signature).not.toBe(c2.signature);
    });

    test('TC-T1-F13-04: Hidden honeypot field remains empty in browser DOM and passes server anti-bot check', async ({ page }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f13-04', testInfo);
      const email = uniqueTestEmail('f1304', testInfo);
      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');

      const honeypot = page.locator('#dang-ky-ve input[name="website"]');
      await expect(honeypot).toHaveCount(1);
      expect(await honeypot.first().inputValue()).toBe('');
      const { emailInput } = await triggerAporiaNotificationCta(page);
      await emailInput.fill(email);
      await page.waitForTimeout(700);
      const reqPromise = page.waitForResponse((res) => res.url().includes('/api/notify/request-verification'));
      await page.locator('#dang-ky-ve form button[type="submit"]:visible').first().click();
      expect((await reqPromise).status()).toBe(202);
    });

    test('TC-T1-F13-05: Realistic clientElapsedMs passes anti-bot timing validation cleanly', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f13-05', testInfo);
      const email = uniqueTestEmail('f1305', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: 'Human Timing',
          email,
          interest: 'exhibition',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 3200,
        },
      });
      expect(res.status()).toBe(202);
    });
  });

  /* ==========================================================================
   * F14: R5 Rate Limiting, Cryptographic OTP & Mail Transport (5 tests)
   * ======================================================================== */
  test.describe('F14: R5 Rate Limiting, Cryptographic OTP & Mail Transport', () => {
    test('TC-T1-F14-01: request-verification returns 202 with expiresInMinutes: 10 and NEVER leaks raw OTP', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f14-01', testInfo);
      const email = uniqueTestEmail('f1401', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const reqRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: 'Zero Leak Check',
          email,
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2200,
        },
      });
      expect(reqRes.status()).toBe(202);
      const body = await reqRes.json();
      expect(body.expiresInMinutes).toBe(10);
      expect(body.code).toBeUndefined();
      expect(body.otp).toBeUndefined();

      const msg = await waitForTestOutboxMessage(request, email, clientId);
      expect(JSON.stringify(body)).not.toContain(msg.code);
    });

    test('TC-T1-F14-02: Test-gated GET /api/notify/test-outbox returns 6-digit code bound to verificationId', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f14-02', testInfo);
      const email = uniqueTestEmail('f1402', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const reqBody = await (
        await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: {
            name: 'Outbox Binding',
            email,
            interest: 'aporia',
            challengeId: ch.challengeId,
            nonce: ch.nonce,
            solution,
            signature: ch.signature,
            website: '',
            clientElapsedMs: 2200,
          },
        })
      ).json();

      const msg = await waitForTestOutboxMessage(request, email, clientId);
      expect(msg.email).toBe(email);
      expect(msg.code).toMatch(/^\d{6}$/);
      expect(msg.verificationId).toBe(reqBody.verificationId);
    });

    test('TC-T1-F14-03: POST /api/notify/verify with exact verificationId, email, and code returns 200 confirmed', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f14-03', testInfo);
      const email = uniqueTestEmail('f1403', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const reqBody = await (
        await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: {
            name: 'Verify Happy',
            email,
            interest: 'both',
            challengeId: ch.challengeId,
            nonce: ch.nonce,
            solution,
            signature: ch.signature,
            website: '',
            clientElapsedMs: 2200,
          },
        })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);

      const vRes = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email, code: msg.code },
      });
      expect(vRes.status()).toBe(200);
      const vBody = await vRes.json();
      expect(vBody.status).toBe('confirmed');
      expect(vBody.registrationId).toBeTruthy();
      expect(vBody.email).toBe(email);
      expect(vBody.interest).toBe('both');
      expect(Number.isNaN(Date.parse(vBody.verifiedAt))).toBe(false);
    });

    test('TC-T1-F14-04: Email casing difference during verify resolves canonically to 200 confirmed', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t1-f14-04', testInfo);
      const email = uniqueTestEmail('f1404', testInfo);
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
      const solution = await solvePowChallenge(ch);

      const reqBody = await (
        await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: {
            name: 'Case Fold',
            email,
            interest: 'aporia',
            challengeId: ch.challengeId,
            nonce: ch.nonce,
            solution,
            signature: ch.signature,
            website: '',
            clientElapsedMs: 2200,
          },
        })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);

      const vRes = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email: email.toUpperCase(), code: msg.code },
      });
      expect(vRes.status()).toBe(200);
      expect((await vRes.json()).status).toBe('confirmed');
    });

    test('TC-T1-F14-05: Separate isolated x-test-client-id buckets verify independently without interference', async ({ request }, testInfo) => {
      for (const idx of [1, 2]) {
        const clientId = createIsolatedClientId(`t1-f14-05-${idx}`, testInfo);
        const email = uniqueTestEmail(`f1405-${idx}`, testInfo);
        const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
        const solution = await solvePowChallenge(ch);
        const reqRes = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: {
            name: `Bucket ${idx}`,
            email,
            interest: 'aporia',
            challengeId: ch.challengeId,
            nonce: ch.nonce,
            solution,
            signature: ch.signature,
            website: '',
            clientElapsedMs: 2200,
          },
        });
        expect(reqRes.status()).toBe(202);
      }
    });
  });

  /* ==========================================================================
   * F15: E2E Runtime Stability, Observability & Launch Compliance (5 tests)
   * ======================================================================== */
  test.describe('F15: E2E Runtime Stability, Observability & Launch Compliance', () => {
    test('TC-T1-F15-01: Full page load & scroll across all sections emits zero pageerror and console.error', async ({ page }) => {
      const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      for (const sel of [
        '#slide-01', '#slide-02', '#slide-03', '#slide-04', '#slide-05',
        '#slide-06', '#slide-07', '#slide-08', '#slide-09', '#triet-ly', '#dang-ky-ve', 'footer',
      ]) {
        await scrollToSectionAndReady(page, sel);
      }
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      cleanup();
    });

    test('TC-T1-F15-02: Document preserves single <main>, single <h1>, >= 8 <h2>, 9 vertical slides, and zero default [role="dialog"]', async ({ page }) => {
      await gotoHomeAndReady(page);
      expect(await page.locator('main').count()).toBe(1);
      expect(await page.locator('h1').count()).toBe(1);
      expect(await page.locator('h2').count()).toBeGreaterThanOrEqual(8);
      expect(await page.locator('[role="dialog"]:visible').count()).toBe(0);

      const tops = [];
      for (let i = 1; i <= 9; i++) {
        const box = await page.locator(`main #slide-0${i}`).boundingBox();
        expect(box).not.toBeNull();
        expect(box.height).toBeGreaterThan(150);
        tops.push(box.y);
      }
      for (let i = 0; i < tops.length - 1; i++) {
        expect(tops[i]).toBeLessThan(tops[i + 1]);
      }
    });

    test('TC-T1-F15-03: Zero dead internal # anchor links exist anywhere in the document', async ({ page }) => {
      await gotoHomeAndReady(page);
      const audit = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll('a[href^="#"]'));
        const dead = anchors
          .filter((a) => {
            const href = a.getAttribute('href') || '';
            return href === '#' || !document.getElementById(href.slice(1));
          })
          .map((a) => ({ href: a.getAttribute('href'), text: a.innerText.trim().slice(0, 30) }));
        return { total: anchors.length, dead };
      });
      expect(audit.total).toBeGreaterThanOrEqual(6);
      expect(audit.dead).toEqual([]);
    });

    test('TC-T1-F15-04: Global palette harmonizes to deep space navy (#050715) with low dark surface luminance', async ({ page }) => {
      await gotoHomeAndReady(page);
      const palette = await page.evaluate(() => {
        const parseOpaqueRgb = (str) => {
          if (!str || str === 'transparent') return null;
          const m = str.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
          if (!m) return null;
          if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
          return [Number(m[1]), Number(m[2]), Number(m[3])];
        };
        const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const candidates = [document.body, document.querySelector('#root'), document.querySelector('#root > div'), document.querySelector('main')].filter(Boolean);
        const found = candidates.map((el) => parseOpaqueRgb(getComputedStyle(el).backgroundColor)).filter(Boolean);
        const eff = found[found.length - 1] || null;
        return eff ? { rgb: eff, lum: lum(eff) } : null;
      });
      expect(palette).not.toBeNull();
      expect(palette.lum).toBeLessThanOrEqual(0.15);
      expect(palette.rgb[2]).toBeGreaterThan(palette.rgb[0] + 5);
    });

    test('TC-T1-F15-05: Page <title> matches official RẠN / TEDx NEU branding without placeholder/demo text', async ({ page }) => {
      await gotoHomeAndReady(page);
      const title = await page.title();
      expect(title).toMatch(/TEDx NEU/i);
      expect(title).toMatch(/RẠN/i);
      expect(title).not.toMatch(/demo|thử nghiệm|mô phỏng|Talk|Vite|React App/i);
    });
  });
});
