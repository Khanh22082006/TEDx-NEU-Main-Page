import { test, expect } from '@playwright/test';
import {
  E2E_VIEWPORTS,
  TARGET_DISPLAY_HEADINGS,
  FORBIDDEN_TIME_DATE_VENUE_PATTERNS,
  FORBIDDEN_DEMO_NAMING_PATTERNS,
  SIMULATOR_FORBIDDEN_STRINGS,
  getTargetDisplayHeading,
  findDisallowedDatesInAporiaText,
  attachErrorListeners,
  gotoHomeAndReady,
  scrollInstantTo,
  waitForScrollSettle,
  scrollToSectionAndReady,
  assertStandaloneNebulaRemoved,
  getSlide04NebulaState,
  sampleSlide04NebulaMotion,
  interactWithSlide04NebulaEye,
  assertDesktopSlideAspectRatio,
  assertNoOpaqueDarkSeamBand,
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

async function issueValidRequestPayload(request, clientId, email, overrides = {}) {
  const chRes = await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } });
  expect(chRes.status()).toBe(200);
  const ch = await chRes.json();
  const solution = await solvePowChallenge(ch);
  return {
    challenge: ch,
    payload: {
      name: 'E2E Security User',
      email,
      interest: 'aporia',
      challengeId: ch.challengeId,
      nonce: ch.nonce,
      solution,
      signature: ch.signature,
      website: '',
      clientElapsedMs: 2500,
      ...overrides,
    },
  };
}

test.describe('Tier 2: Boundary Value Analysis & Negative/Corner Cases (F1–F15, 75 Tests)', () => {
  /* ==========================================================================
   * F1 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F1 Boundaries: Asset Resolution, High-DPI, Lazy-Load & Error-Free Delivery', () => {
    test('TC-T2-F1-01: Extreme 4K (3840x2160) and QHD (2560x1440) keep all slide plates and Navbar logo crisp without seam gaps', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopQhd, E2E_VIEWPORTS.desktop4k]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const logo = page.locator('header nav a[href="#slide-01"] img').first();
        await assertImageRatioPreserved(logo, 0.08, `${vp.name} Navbar logo`);
        expect(await logo.evaluate((img) => img.naturalWidth)).toBeGreaterThanOrEqual(200);

        for (const id of ['slide-01', 'slide-02', 'slide-04', 'slide-06', 'slide-09']) {
          const sec = await scrollToSectionAndReady(page, `#${id}`);
          const bgCovers = await sec.evaluate((el) => {
            const sRect = el.getBoundingClientRect();
            return Array.from(el.querySelectorAll('img')).some((img) => {
              const r = img.getBoundingClientRect();
              return img.complete && img.naturalWidth > 0 && r.width >= sRect.width * 0.98;
            });
          });
          expect(bgCovers, `#${id} must cover >= 98% width at ${vp.name}`).toBe(true);
        }
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F1-02: Rapid jump directly from #slide-01 to #slide-09 triggers lazy-loaded assets without broken images', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const broken = await slide09.evaluate((sec) =>
        Array.from(sec.querySelectorAll('img'))
          .filter((img) => getComputedStyle(img).display !== 'none')
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.currentSrc || img.getAttribute('src'))
      );
      expect(broken).toEqual([]);
    });

    test('TC-T2-F1-03: Every <picture> element resolves valid WebP source and fallback PNG (HTTP 200)', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-09');
      const urls = await page.evaluate(() => {
        const out = new Set();
        document.querySelectorAll('picture source[type="image/webp"]').forEach((s) => {
          if (s.getAttribute('srcset')) out.add(s.getAttribute('srcset').split(',')[0].trim().split(' ')[0]);
        });
        document.querySelectorAll('picture img[src]').forEach((img) => {
          if (img.getAttribute('src')) out.add(img.getAttribute('src'));
        });
        return Array.from(out).filter((u) => u.startsWith('/assets/'));
      });
      expect(urls.length).toBeGreaterThanOrEqual(8);
      for (const u of urls.slice(0, 20)) {
        const res = await page.request.get(u);
        expect(res.status(), `Dual-format asset ${u} must return 200`).toBe(200);
      }
    });

    test('TC-T2-F1-04: Slide 01 and Slide 06 bg plates have HTTP 200 and non-trivial file sizes (> 10KB)', async ({ page }) => {
      const platePromises = [];
      page.on('response', (res) => {
        if (/\/assets\/slides\/slide-0[16]\/.*\.(webp|png)/i.test(res.url())) {
          platePromises.push(
            (async () => {
              const headerLen = Number(res.headers()['content-length'] || 0);
              let byteLength = headerLen;
              if (byteLength <= 0) {
                const buf = await res.body();
                byteLength = buf.byteLength;
              }
              return { url: res.url(), status: res.status(), byteLength };
            })()
          );
        }
      });
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-06');
      const plateSizes = await Promise.all(platePromises);
      expect(plateSizes.length).toBeGreaterThanOrEqual(2);
      for (const p of plateSizes) {
        expect(p.status, `${p.url} must return HTTP 200`).toBe(200);
        expect(p.byteLength, `${p.url} must be > 10KB`).toBeGreaterThan(10_000);
      }
    });

    test('TC-T2-F1-05: Minimum mobile (320x568) keeps all visible sprites/badges inside <= 320px width with zero overflow', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.mobileMin);
      await gotoHomeAndReady(page);
      for (const sel of ['#slide-01', '#slide-02', '#slide-04', '#slide-06', '#slide-07', '#slide-09', '#dang-ky-ve']) {
        const sec = await scrollToSectionAndReady(page, sel);
        const overflowingImgs = await sec.evaluate((el) =>
          Array.from(el.querySelectorAll('img'))
            .filter((img) => getComputedStyle(img).display !== 'none')
            .filter((img) => img.getBoundingClientRect().right > 322)
            .map((img) => ({ src: img.getAttribute('src'), right: img.getBoundingClientRect().right }))
        );
        expect(overflowingImgs, `Overflowing images in ${sel} at 320px`).toEqual([]);
      }
      await assertSlide04NoScrollOverflow(page);
      const slide09Badges = await page.locator('#slide-09 [data-testid="anaglyph-card"] img').evaluateAll((imgs) =>
        imgs.map((img) => {
          const r = img.getBoundingClientRect();
          return { src: img.getAttribute('src'), left: r.left, right: r.right };
        })
      );
      expect(slide09Badges).toHaveLength(5);
      for (const b of slide09Badges) {
        expect(b.left, `Badge ${b.src} clipped left at 320px`).toBeGreaterThanOrEqual(-1);
        expect(b.right, `Badge ${b.src} clipped right at 320px`).toBeLessThanOrEqual(321);
      }
      await assertZeroHorizontalOverflow(page);
    });
  });

  /* ==========================================================================
   * F2 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F2 Boundaries: Font Fallback, Text Zoom, Diacritics & Reduced Motion Glass', () => {
    test('TC-T2-F2-01: Offline webfont fallback (Google Fonts aborted) preserves non-clipped Vietnamese diacritics & zero overflow', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await page.route(/fonts\.(googleapis|gstatic)\.com/i, (route) => route.abort());
      await gotoHomeAndReady(page);
      for (const item of TARGET_DISPLAY_HEADINGS) {
        const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
        const heading = await getTargetDisplayHeading(sec, item);
        await assertNoDiacriticClipping(heading, `Offline-font "${item.text}"`);
      }
      await assertZeroHorizontalOverflow(page);
      expect(pageErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F2-02: Browser text zoom (root font-size: 20px / 125%) keeps all display headings & glass cards unclipped', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
      await gotoHomeAndReady(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '20px';
      });
      for (const item of [
        { sectionId: 'slide-01', text: 'RẠN', tag: 'h1' },
        { sectionId: 'slide-02', text: 'SƠ ĐỒ TRIỂN LÃM' },
        { sectionId: 'slide-09', text: 'CHIẾU TỰ' },
        { sectionId: 'slide-09', text: 'NHÃN RẠNG' },
      ]) {
        const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
        const heading = await getTargetDisplayHeading(sec, item);
        await assertNoDiacriticClipping(heading, `125% zoom "${item.text}"`);
      }
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F2-03: Minimum mobile (320x568) and 375x812 wrap multi-word diacritic headings cleanly without clipping or text overlap', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileSmall]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        for (const item of TARGET_DISPLAY_HEADINGS) {
          const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
          const heading = await getTargetDisplayHeading(sec, item);
          await assertNoDiacriticClipping(heading, `${vp.name} #${item.sectionId} "${item.text}"`);
        }
        for (const sel of ['#slide-03', '#slide-04', '#slide-05', '#slide-06', '#slide-07', '#slide-08']) {
          await scrollToSectionAndReady(page, sel);
          await assertSectionTextNoOverlap(page, sel);
        }
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F2-04: prefers-reduced-motion: reduce keeps all .glass-psd-panel & gradient optical layers visible', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      for (const sel of ['#slide-01', '#slide-02', '#slide-04', '#slide-06', '#slide-09', '#dang-ky-ve']) {
        const sec = await scrollToSectionAndReady(page, sel);
        const minOpacity = await sec.evaluate((el) => {
          const panels = Array.from(el.querySelectorAll('.glass-psd-panel, h1, h2'));
          return panels.length ? Math.min(...panels.map((p) => parseFloat(getComputedStyle(p).opacity || '1'))) : 1;
        });
        expect(minOpacity, `${sel} elements must remain visible under reduced motion`).toBeGreaterThan(0.9);
      }
    });

    test('TC-T2-F2-05: Narrow desktop (1024x768) and QHD (2560x1440) preserve unclipped gradient headings without seam bands', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopNarrow, E2E_VIEWPORTS.desktopQhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        for (const item of [
          { sectionId: 'slide-01', text: 'RẠN', tag: 'h1' },
          { sectionId: 'slide-03', text: 'KHẢI' },
          { sectionId: 'slide-05', text: 'NGƯỠNG' },
          { sectionId: 'slide-08', text: 'RẠNG', pattern: /^RẠN(G)?$/i },
        ]) {
          const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
          const heading = await getTargetDisplayHeading(sec, item);
          await assertNoDiacriticClipping(heading, `${vp.name} "${item.text}"`);
          await assertNoOpaqueDarkSeamBand(sec, `${vp.name} #${item.sectionId}`);
        }
      }
    });
  });

  /* ==========================================================================
   * F3 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F3 Boundaries: Breakpoints (320, 1023, 1024, 1280, 1920) & Dynamic Resize', () => {
    test('TC-T2-F3-01: Exact lg lower boundary (1024x768) keeps all desktop Navbar links single-line & non-overlapping and clears <main>', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.desktopNarrow);
      await gotoHomeAndReady(page);
      await assertMainClearsHeaderAtTop(page);
      await assertEventBannerNoClipping(page);
      const links = page.locator(DESKTOP_NAV_SELECTOR);
      const count = await links.count();
      expect(count).toBeGreaterThanOrEqual(6);
      for (let i = 0; i < count; i++) {
        const link = links.nth(i);
        await expect(link).toBeVisible();
        await assertSingleLineElement(link, `1024px Navbar link #${i}`);
      }
      await assertNoPairwiseOverlap(page.locator('header nav a:visible, header nav button:visible'), '1024px Navbar');
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F3-02: 1px below lg (1023x768) switches cleanly to mobile drawer without overflow', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.tabletMaxMobile);
      await gotoHomeAndReady(page);
      await expect(page.locator('header nav a[href="#slide-02"]')).toBeHidden();
      await expect(getMobileMenuToggle(page)).toBeVisible();
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F3-03: Minimum mobile (320x568) EventBanner, Navbar + opened mobile drawer fit inside 320px without clipped links or <main> occlusion', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.mobileMin);
      await gotoHomeAndReady(page);
      await assertEventBannerNoClipping(page);
      await assertMainClearsHeaderAtTop(page);
      const logo = page.locator('header nav a[href="#slide-01"] img').first();
      await assertImageRatioPreserved(logo, 0.08, '320px Navbar logo');
      await assertZeroHorizontalOverflow(page);

      await openMobileDrawer(page);
      await assertZeroHorizontalOverflow(page);
      const drawerLinks = getDrawerNavLinks(page);
      const count = await drawerLinks.count();
      expect(count).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < count; i++) {
        const box = await drawerLinks.nth(i).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width).toBeLessThanOrEqual(321);
      }
    });

    test('TC-T2-F3-04: Dynamic resize (1440x900 -> 375x812 open drawer -> 1280x720) leaves no orphaned mobile drawer & zero overflow', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
      await gotoHomeAndReady(page);
      await page.setViewportSize(E2E_VIEWPORTS.mobileSmall);
      await openMobileDrawer(page);
      await page.setViewportSize(E2E_VIEWPORTS.desktopLaptop);
      await expect(page.locator('header nav a[href="#slide-02"]')).toBeVisible();
      await assertNoPairwiseOverlap(page.locator('header nav a:visible, header nav button:visible'), 'Resized 1280px Navbar');
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F3-05: Rapid repeated clicks on audio toggle (5x) and mobile drawer toggle (5x) leave deterministic state & zero errors', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
      await gotoHomeAndReady(page);

      const toggle = getMobileMenuToggle(page);
      for (let i = 0; i < 5; i++) {
        await toggle.click();
      }
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');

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
      const beforeAudioState = await readAudioState();
      for (let i = 0; i < 5; i++) {
        await audioBtn.click();
      }
      const afterAudioState = await readAudioState();
      expect(afterAudioState, '5x rapid clicks (odd) must toggle audio accessible state deterministically').not.toBe(
        beforeAudioState
      );
      expect(pageErrors).toEqual([]);
      cleanup();
    });
  });

  /* ==========================================================================
   * F4 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F4 Boundaries: 16:9 Proportions Across Desktop Range & Mobile Flow Adaptation', () => {
    test('TC-T2-F4-01: Lower desktop 1280x720 & upper desktop 1920x1080 preserve 16:9 proportions for Slides 01, 03, 05, 08', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        for (const id of ['slide-01', 'slide-03', 'slide-05', 'slide-08']) {
          await scrollToSectionAndReady(page, `#${id}`);
          await assertDesktopSlideAspectRatio(page, id);
        }
      }
    });

    test('TC-T2-F4-02: Narrow desktop (1024x768) keeps Slide 01 KV centerpiece, pill, and text column non-overlapping', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.desktopNarrow);
      await gotoHomeAndReady(page);
      const overlap = await page.locator('#slide-01').evaluate((sec) => {
        const h1 = sec.querySelector('h1');
        const kvImg = Array.from(sec.querySelectorAll('img')).find((img) => {
          const cs = getComputedStyle(img);
          if (cs.display === 'none' || cs.mixBlendMode === 'screen') return false;
          const label = `${img.alt || ''} ${img.currentSrc || img.getAttribute('src') || ''}`;
          return /key.?visual|nhân vật|nhan.?vat|\bkv\b|kv-/i.test(label);
        });
        if (!h1 || !kvImg) return { hasKv: false };
        const hr = h1.getBoundingClientRect();
        const kr = kvImg.getBoundingClientRect();
        const ox = Math.min(hr.right, kr.right) - Math.max(hr.left, kr.left);
        const oy = Math.min(hr.bottom, kr.bottom) - Math.max(hr.top, kr.top);
        return { hasKv: true, collides: ox > 8 && oy > 8 };
      });
      expect(overlap.hasKv, 'Slide 01 must render KV centerpiece visual').toBe(true);
      expect(overlap.collides, 'Slide 01 KV visual must not overlap H1').toBe(false);
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F4-03: Tablet (768x1024) and mobile (320x568, 390x844) adapt 16:9 slides to readable flow layout with zero clipped text', async ({ page }) => {
      const targets = [
        { sectionId: 'slide-01', text: 'RẠN', tag: 'h1' },
        { sectionId: 'slide-03', text: 'KHẢI' },
        { sectionId: 'slide-05', text: 'NGƯỠNG' },
        { sectionId: 'slide-08', text: 'RẠNG', pattern: /^RẠN(G)?$/i },
      ];
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard, E2E_VIEWPORTS.tabletPortrait]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await assertEventBannerNoClipping(page);
        await assertMainClearsHeaderAtTop(page);
        for (const item of targets) {
          const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
          await expect(sec).toBeVisible();
          const heading = await getTargetDisplayHeading(sec, item);
          await expect(heading).toBeVisible();
          await assertNoDiacriticClipping(heading, `${vp.name} #${item.sectionId} "${item.text}"`);
          if (item.sectionId !== 'slide-01') {
            await assertSectionTextNoOverlap(page, `#${item.sectionId}`);
          }
        }
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F4-04: prefers-reduced-motion: reduce keeps Slide 01, 03, 05, 08 optical layers and titles at full visibility', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      for (const id of ['slide-01', 'slide-03', 'slide-05', 'slide-08']) {
        const sec = await scrollToSectionAndReady(page, `#${id}`);
        const hOpacity = await sec.locator('h1, h2').first().evaluate((el) => parseFloat(getComputedStyle(el).opacity));
        expect(hOpacity).toBeGreaterThanOrEqual(0.9);
      }
    });

    test('TC-T2-F4-05: QHD (2560x1440) leaves zero horizontal sidebars or unscaled background gaps on 16:9 slides', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.desktopQhd);
      await gotoHomeAndReady(page);
      for (const id of ['slide-01', 'slide-03', 'slide-05', 'slide-08']) {
        const sec = await scrollToSectionAndReady(page, `#${id}`);
        const covers = await sec.evaluate((el) => {
          const sr = el.getBoundingClientRect();
          return Array.from(el.querySelectorAll('img')).some((img) => img.getBoundingClientRect().width >= sr.width * 0.98);
        });
        expect(covers).toBe(true);
      }
      await assertZeroHorizontalOverflow(page);
    });
  });

  /* ==========================================================================
   * F5 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F5 Boundaries: Slide 02 Pin Non-Overlap, Touch Targets & Edge Stations', () => {
    test('TC-T2-F5-01: On desktop (1280px, 1440px, 1920px), 9 station pins and 8 pathway arrows stay compact and non-overlapping', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopStandard, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const slide02 = await scrollToSectionAndReady(page, '#slide-02');
        await assertSlide02MapPinGeometry(page);
        for (const tid of ['floorplan-queue-line', 'floorplan-walls', 'floorplan-a2-divider', 'floorplan-hall-a2']) {
          await expect(slide02.locator(`[data-testid="${tid}"]`).first()).toBeVisible();
        }
      }
    });

    test('TC-T2-F5-02: Mobile (320x568 & 390x844) exposes 9 accessible station controls (>= 44px) and 8 pathway shortcuts with zero overflow', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const slide02 = await scrollToSectionAndReady(page, '#slide-02');
        const arrowCount =
          (await slide02.locator('[data-node-shortcut]:visible').count()) ||
          (await slide02.locator('[data-node]:visible').count());
        expect(arrowCount).toBe(8);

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
          expect(box.height, `Touch control "${station}" height must be >= 44px`).toBeGreaterThanOrEqual(44);
        }
        await expect(slide02.locator('[data-testid="floorplan-venue-subtitle"]').first()).toContainText(
          'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân'
        );
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F5-03: Selecting edge stations Check in and Check out navigates clear of header to #slide-03 and #dang-ky-ve without errors', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);

      let slide02 = await scrollToSectionAndReady(page, '#slide-02');
      await getSlide02StationControl(slide02, 'Check in').click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, 'slide-03');

      slide02 = await scrollToSectionAndReady(page, '#slide-02');
      await getSlide02StationControl(slide02, 'Check out').click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, 'dang-ky-ve');

      expect(pageErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F5-04: Rapid sequential clicking across all 8 pathway arrows settles cleanly without JS errors', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      const shortcuts = slide02.locator('[data-node-shortcut]:visible');
      const nodes = slide02.locator('[data-node]:visible');
      if ((await shortcuts.count()) >= 8) {
        for (let i = 1; i <= 8; i++) {
          await slide02.locator(`[data-node-shortcut="${i}"]:visible`).first().click();
        }
      } else if ((await nodes.count()) >= 8) {
        for (let i = 1; i <= 8; i++) {
          await slide02.locator(`[data-node="${i}"]:visible`).first().click();
        }
      } else {
        const pins = slide02.locator('[data-station-pin]:visible');
        const count = await pins.count();
        for (let i = 0; i < count; i++) {
          await pins.nth(i).click();
        }
      }
      await waitForScrollSettle(page);
      expect(pageErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F5-05: Tablet (768x1024) adapts map, landmarks & BẢNG CHÚ THÍCH cleanly without horizontal overflow or clipped legend items', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.tabletPortrait);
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

      await expect(slide02.locator('[data-testid="floorplan-venue-subtitle"]').first()).toContainText(
        'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân'
      );
      const queueLine = slide02.locator('[data-testid="floorplan-queue-line"]').first();
      await expect(queueLine).toBeVisible();
      expect(await queueLine.evaluate((el) => el.textContent || '')).toContain('X');
      expect(await queueLine.evaluate((el) => el.textContent || '')).toMatch(/Line\s*check-in/i);

      for (const tid of ['floorplan-walls', 'floorplan-a2-divider', 'floorplan-hall-a2']) {
        const el = slide02.locator(`[data-testid="${tid}"]`).first();
        await expect(el).toBeVisible();
        const box = await el.boundingBox();
        expect(box.x + box.width).toBeLessThanOrEqual(769);
      }
      await expect(slide02.locator('[data-testid="floorplan-hall-a2"]').first()).toContainText('Hội trường A2');
      await assertZeroHorizontalOverflow(page);
    });
  });

  /* ==========================================================================
   * F6 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F6 Boundaries: Slide 04 Integrated Nebula Eye Extremes & Reduced Motion', () => {
    test('TC-T2-F6-01: Desktop 1280x720 and 1920x1080 preserve #slide-04 8:9 (1920:2160) tall proportion and zero scrollWidth bleed', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await assertStandaloneNebulaRemoved(page);
        await scrollToSectionAndReady(page, '#slide-04');
        await assertDesktopSlideAspectRatio(page, 'slide-04');
        await assertSlide04NoScrollOverflow(page);
      }
    });

    test('TC-T2-F6-02: prefers-reduced-motion: reduce disables idle oscillation while preserving full visibility and click interactivity', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      await scrollToSectionAndReady(page, '#slide-04');
      const state = await getSlide04NebulaState(page);
      expect(state).not.toBeNull();
      expect(state.opacity).toBeGreaterThanOrEqual(0.95);
      expect(state.hasNaN).toBe(false);

      const idleMotion = await sampleSlide04NebulaMotion(page, 380);
      expect(idleMotion.hasNaN).toBe(false);
      expect(idleMotion.changedOverTime, 'Idle oscillation must pause under prefers-reduced-motion: reduce').toBe(false);

      const res = await interactWithSlide04NebulaEye(page);
      expect(res.clickChanged, 'Interactive click state must still update under prefers-reduced-motion: reduce').toBe(true);
      expect(res.afterClick.hasNaN).toBe(false);
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F6-03: Pointer exit & edge coordinates gracefully clamp Slide 04 Nebula Eye transform without NaN', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#slide-04');
      await page.mouse.move(0, 0);
      await page.waitForTimeout(80);
      await interactWithSlide04NebulaEye(page);
      await page.mouse.move(10, 10);
      await page.waitForTimeout(80);
      const state = await getSlide04NebulaState(page);
      expect(state.hasNaN).toBe(false);
    });

    test('TC-T2-F6-04: Mobile (320x568, 390x844) & Tablet (768x1024) render #slide-04 copy + Nebula Eye cleanly with zero overflow', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard, E2E_VIEWPORTS.tabletPortrait]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#slide-04');
        const state = await getSlide04NebulaState(page);
        expect(state).not.toBeNull();
        expect(state.eyeWidth).toBeLessThanOrEqual(vp.width + 1);
        await assertSlide04NoScrollOverflow(page);
        await assertSectionTextNoOverlap(page, '#slide-04');
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F6-05: Rapid bidirectional scroll through #slide-04 produces zero NaN transforms, zero overlay trap, and zero pageerror', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      for (const sel of ['#slide-01', '#slide-05', '#slide-04', '#slide-06', '#slide-04', '#slide-03']) {
        await scrollToSectionAndReady(page, sel);
      }
      const motion = await sampleSlide04NebulaMotion(page, 250);
      expect(motion.hasNaN).toBe(false);
      expect(pageErrors).toEqual([]);
      cleanup();
    });
  });

  /* ==========================================================================
   * F7 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F7 Boundaries: Slide 06 GIAO RANH Water-Crest Layering Across Viewports', () => {
    test('TC-T2-F7-01: Desktop 1280x720 and 1920x1080 preserve #slide-06 8:9 (1920:2160) tall proportion', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#slide-06');
        await assertDesktopSlideAspectRatio(page, 'slide-06');
      }
    });

    test('TC-T2-F7-02: wave-crest overlay never intercepts pointer events over GIAO RANH heading', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      const crest = slide06.locator('img[src*="wave-crest"]').first();
      await expect(crest).toBeAttached();
      const pointerEvents = await crest.evaluate((img) => getComputedStyle(img).pointerEvents);
      expect(pointerEvents).toBe('none');
    });

    test('TC-T2-F7-03: Mobile (320x568, 390x844) keeps HOẠT ĐỘNG GIAO RANH, GIAO RANH gradient, and narrative legible with zero clipping or overlap', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const slide06 = await scrollToSectionAndReady(page, '#slide-06');
        const heading = await getTargetDisplayHeading(slide06, { sectionId: 'slide-06', text: 'GIAO RANH' });
        await assertNoDiacriticClipping(heading, `${vp.name} GIAO RANH`);
        await assertSlide06PreservedFixes(page);
        await assertSectionTextNoOverlap(page, '#slide-06');
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F7-04: Offline webfont fallback keeps GIAO RANH title aligned cleanly without breaking layout', async ({ page }) => {
      await page.route(/fonts\.(googleapis|gstatic)\.com/i, (route) => route.abort());
      await gotoHomeAndReady(page);
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      await expect(slide06).toContainText('GIAO RANH');
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F7-05: prefers-reduced-motion: reduce keeps GIAO RANH, glass header, and wave crest at opacity >= 0.95', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      const slide06 = await scrollToSectionAndReady(page, '#slide-06');
      const hOpacity = await slide06.locator('h2').first().evaluate((el) => parseFloat(getComputedStyle(el).opacity));
      expect(hOpacity).toBeGreaterThanOrEqual(0.95);
    });
  });

  /* ==========================================================================
   * F8 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F8 Boundaries: Slide 07 RẠN SINH Proportions, Contrast & Dark-Box Regression', () => {
    test('TC-T2-F8-01: Desktop 1280x720 and 1920x1080 preserve #slide-07 1920:1325 (~1.45) proportion', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#slide-07');
        await assertDesktopSlideAspectRatio(page, 'slide-07');
      }
    });

    test('TC-T2-F8-02: Negative check — zero dark opaque rectangular overlay cards obscure spheres.webp or narrative text', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      await assertNoOpaqueDarkSeamBand(slide07, '#slide-07');
      const badBoxes = await slide07.evaluate((sec) =>
        Array.from(sec.querySelectorAll('p, li'))
          .filter((el) => /CLOSED|COLLAPSE|STAR/i.test(el.innerText))
          .map((el) => {
            const box = el.closest('div');
            const bg = box ? getComputedStyle(box).backgroundColor : 'transparent';
            const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
            const alpha = m ? (m[4] !== undefined ? parseFloat(m[4]) : 1) : 0;
            return alpha >= 0.45 ? { bg, alpha } : null;
          })
          .filter(Boolean)
      );
      expect(badBoxes).toEqual([]);
    });

    test('TC-T2-F8-03: Minimum mobile (320x568) and Tablet (768x1024) stack CLOSED, COLLAPSE, STAR cleanly without overflow or overlap', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.tabletPortrait]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const slide07 = await scrollToSectionAndReady(page, '#slide-07');
        const txt = await slide07.innerText();
        expect(txt).toContain('CLOSED');
        expect(txt).toContain('COLLAPSE');
        expect(txt).toContain('STAR');
        await assertSectionTextNoOverlap(page, '#slide-07');
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F8-04: Text zoom (125%) keeps RẠN SINH heading and 3-stage bullets unclipped inside #slide-07', async ({ page }) => {
      await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
      await gotoHomeAndReady(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '20px';
      });
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      const heading = await getTargetDisplayHeading(slide07, { sectionId: 'slide-07', text: 'RẠN SINH' });
      await assertNoDiacriticClipping(heading, '125% zoom RẠN SINH');
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F8-05: prefers-reduced-motion: reduce keeps spheres and all 3 stages immediately visible', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      const slide07 = await scrollToSectionAndReady(page, '#slide-07');
      const spheres = slide07.locator('img[src*="spheres"]').first();
      if ((await spheres.count()) > 0) {
        await expect(spheres).toBeVisible();
      } else {
        await expect(slide07.locator('img[src*="slide-07/bg"]').first()).toBeVisible();
      }
      await expect(slide07).toContainText('STAR');
    });
  });

  /* ==========================================================================
   * F9 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F9 Boundaries: Slide 09 PHASE 3 Proportions, Rapid Toggles & Mobile Ergonomics', () => {
    test('TC-T2-F9-01: Desktop 1280x720 and 1920x1080 preserve #slide-09 1920:2700 (~0.711) tall proportion', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.desktopLaptop, E2E_VIEWPORTS.desktopFhd]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#slide-09');
        await assertDesktopSlideAspectRatio(page, 'slide-09');
      }
    });

    test('TC-T2-F9-02: Slide 09 preserves Card 1 Red/Green spans, 5 opaque unclipped badges, RẠN+G, and 0 buttons', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const cards = slide09.locator('[data-testid="anaglyph-card"]');
      expect(await cards.count()).toBe(3);
      await assertSlide09PreservedFixes(page);
      expect(pageErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F9-03: Rapid 5-click toggling on CHIẾU TỰ spotlight pedestal leaves deterministic Tắt state', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const toggleBtn = slide09.getByRole('button', { name: /Đèn chiếu:/i });
      if ((await toggleBtn.count()) > 0) {
        for (let i = 0; i < 5; i++) {
          await toggleBtn.click();
        }
        await expect(toggleBtn).toContainText(/Đèn chiếu:\s*Tắt/i);
      } else {
        await expect(slide09).toBeVisible();
      }
    });

    test('TC-T2-F9-04: Minimum mobile (320x568) & 390x844 keep all 5 opaque card badges unclipped & Anaglyph cards inside viewport', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        const slide09 = await scrollToSectionAndReady(page, '#slide-09');
        const cards = slide09.locator('[data-testid="anaglyph-card"]');
        expect(await cards.count()).toBe(3);
        await assertSlide09PreservedFixes(page);
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F9-05: Negative check — legacy simulators absent from #slide-09 & NHÃN RẠNG copy remains selectable', async ({ page }) => {
      await gotoHomeAndReady(page);
      const slide09 = await scrollToSectionAndReady(page, '#slide-09');
      const text = await slide09.innerText();
      expect(text).not.toMatch(/BƯỚC 01|Ma trận chữ đối lập|BỘ LỌC ĐANG BẬT/i);
      const selectable = await slide09.locator('p').last().evaluate((el) => getComputedStyle(el).userSelect !== 'none');
      expect(selectable).toBe(true);
    });
  });

  /* ==========================================================================
   * F10 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F10 Boundaries: Legacy Negative Audits Across Viewport & Accordion Edges', () => {
    test('TC-T2-F10-01: Q&A section (#faq) is removed and #triet-ly / #dang-ky-ve contain zero legacy copy', async ({ page }) => {
      await gotoHomeAndReady(page);
      expect(await page.locator('#faq').count()).toBe(0);
      const trietLy = await scrollToSectionAndReady(page, '#triet-ly');
      const trietLyText = await trietLy.innerText();
      expect(trietLyText).not.toMatch(/18\/12|25\/12|Tòa A2|TEDx\s+(?:NEU\s+)?Talk/i);
    });

    test('TC-T2-F10-02: Triển lãm card displays official Quickom & tinyurl links and card container click does not open any modal', async ({ page }) => {
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { trienLamCard } = await getRegistrationCards(page);
      await expect(
        trienLamCard.locator('a[href*="quickom.net/event/tedx-neu-2026-dang-ki-tham-gia-trien-lam-ran-7257"]').first()
      ).toBeVisible();
      await expect(
        trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()
      ).toBeVisible();
      const initialUrl = page.url();
      await trienLamCard.click();
      expect(page.url()).toBe(initialUrl);
      expect(await page.locator('[role="dialog"]:visible').count()).toBe(0);
    });

    test('TC-T2-F10-03: Mobile (320x568, 375x812) & Tablet (768x1024) render #triet-ly & #dang-ky-ve without truncation or overflow', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileSmall, E2E_VIEWPORTS.tabletPortrait]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#triet-ly');
        await scrollToSectionAndReady(page, '#dang-ky-ve');
        await assertZeroHorizontalOverflow(page);
      }
    });

    test('TC-T2-F10-04: Negative audit — zero demo, thử nghiệm, mô phỏng, xem trước, Pre-production wording anywhere in DOM', async ({ page }) => {
      await gotoHomeAndReady(page);
      const fullText = await collectPageVisibleText(page);
      for (const item of FORBIDDEN_DEMO_NAMING_PATTERNS) {
        expect(fullText, `Forbidden ${item.label}`).not.toMatch(item.pattern);
      }
      for (const item of FORBIDDEN_TIME_DATE_VENUE_PATTERNS) {
        expect(fullText, `Forbidden ${item.label}`).not.toMatch(item.pattern);
      }
    });

    test('TC-T2-F10-05: prefers-reduced-motion: reduce preserves full visibility of #triet-ly and #dang-ky-ve across anchor jumps', async ({ page }) => {
      await gotoHomeAndReady(page, { reducedMotion: true });
      await page.locator('header nav a[href="#triet-ly"]:visible').first().click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, 'triet-ly');
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      await expect(page.locator('#dang-ky-ve')).toBeVisible();
    });
  });

  /* ==========================================================================
   * F11 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F11 Boundaries: Registration UI Validation, Date Isolation, XSS, Double-Submit & Mobile', () => {
    test('TC-T2-F11-01: Empty or malformed email submission is blocked without false confirmation', async ({ page }) => {
      const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page, { ignoreStatusCodes: [400] });
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { emailInput } = await triggerAporiaNotificationCta(page);
      const submitBtn = page.locator('#dang-ky-ve form button[type="submit"]:visible').first();

      await submitBtn.click();
      expect(await emailInput.evaluate((el) => el.checkValidity())).toBe(false);

      await emailInput.fill('not-an-email');
      await submitBtn.click();
      expect(await emailInput.evaluate((el) => el.checkValidity())).toBe(false);
      await expect(page.locator('#dang-ky-ve')).not.toContainText(/đã xác nhận|confirmed/i);

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F11-02: Global date-isolation boundary — DD/MM strings never leak into Card 2 across Step 1, Step 2 (OTP), or Confirmed state', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f11-02', testInfo);
      const email = uniqueTestEmail('t2f1102', testInfo);
      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');

      const { trienLamCard, aporiaCard } = await getRegistrationCards(page);
      expect(await trienLamCard.innerText()).toMatch(/26\/11\/2026/);
      expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);

      await completeAporiaVerificationFlow(page, request, {
        name: 'Date Isolation Check',
        email,
        interest: 'aporia',
        clientId,
      });
      expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);
    });

    test('TC-T2-F11-03: Double-clicking submit locks button while in-flight so only 1 API request fires per step', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f11-03', testInfo);
      const email = uniqueTestEmail('t2f1103', testInfo);
      await attachTestClientId(page, clientId);

      let reqVerificationCount = 0;
      let verifyCount = 0;
      page.on('request', (req) => {
        if (req.url().includes('/api/notify/request-verification') && req.method() === 'POST') reqVerificationCount++;
        if (req.url().includes('/api/notify/verify') && req.method() === 'POST') verifyCount++;
      });

      await gotoHomeAndReady(page);
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { emailInput } = await triggerAporiaNotificationCta(page);
      await emailInput.fill(email);
      await page.waitForTimeout(700);

      const step1Btn = page.locator('#dang-ky-ve form button[type="submit"]:visible').first();
      await step1Btn.dblclick();

      const outboxMsg = await waitForTestOutboxMessage(request, email, clientId);
      expect(reqVerificationCount).toBe(1);

      const otpInput = page.locator('#dang-ky-ve input[data-testid="otp-input"]:visible, #dang-ky-ve input[inputmode="numeric"]:visible').first();
      await expect(otpInput).toBeVisible();
      await otpInput.fill(outboxMsg.code);

      const verifyBtn = page.locator('#dang-ky-ve form button[type="submit"]:visible, #dang-ky-ve button[data-testid="verify-otp-submit"]:visible').first();
      await verifyBtn.dblclick();
      await expect(page.locator('#dang-ky-ve')).toContainText(email);
      expect(verifyCount).toBe(1);
    });

    test('TC-T2-F11-04: Long Vietnamese name + XSS payload renders safely escaped without script execution or horizontal overflow', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f11-04', testInfo);
      const email = uniqueTestEmail('t2f1104', testInfo);
      await page.setViewportSize(E2E_VIEWPORTS.mobileMin);
      await attachTestClientId(page, clientId);

      let dialogTriggered = false;
      page.on('dialog', () => {
        dialogTriggered = true;
      });

      await gotoHomeAndReady(page);
      await completeAporiaVerificationFlow(page, request, {
        name: 'Nguyễn Hoàng Phương Thảo <img src=x onerror=alert(1)> <script>window.__xss=1</script>',
        email,
        interest: 'aporia',
        clientId,
      });

      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
      expect(dialogTriggered).toBe(false);
      await assertZeroHorizontalOverflow(page);
    });

    test('TC-T2-F11-05: Mobile (320x568 & 390x844) registration cards, inputs, and Aporia CTA meet >= 40px touch ergonomics & zero overflow', async ({ page }) => {
      for (const vp of [E2E_VIEWPORTS.mobileMin, E2E_VIEWPORTS.mobileStandard]) {
        await page.setViewportSize(vp);
        await gotoHomeAndReady(page);
        await scrollToSectionAndReady(page, '#dang-ky-ve');

        const { trienLamCard, aporiaCard } = await getRegistrationCards(page);
        const b1 = await trienLamCard.boundingBox();
        const b2 = await aporiaCard.boundingBox();
        expect(b1.y + b1.height).toBeLessThanOrEqual(b2.y + 8);

        const { emailInput, ctaBtn } = await triggerAporiaNotificationCta(page);
        expect((await ctaBtn.boundingBox()).height).toBeGreaterThanOrEqual(40);
        expect((await emailInput.boundingBox()).height).toBeGreaterThanOrEqual(40);
        expect((await page.locator('#dang-ky-ve form button[type="submit"]:visible').first().boundingBox()).height).toBeGreaterThanOrEqual(40);
        await assertZeroHorizontalOverflow(page);
      }
    });
  });

  /* ==========================================================================
   * F12 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F12 Boundaries: Server-Side Payload, Email & Sanitization Rejections', () => {
    test('TC-T2-F12-01: Non-JSON Content-Type (text/plain) or malformed JSON body is rejected with 4xx', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f12-01', testInfo);
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId, 'content-type': 'text/plain' },
        data: '{not-valid-json',
      });
      expect([400, 415]).toContain(res.status());
    });

    test('TC-T2-F12-02: Oversized request body (> 16KB) is rejected cleanly (400 / 413)', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f12-02', testInfo);
      const email = uniqueTestEmail('f1202', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email, {
        name: 'A'.repeat(24 * 1024),
      });
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: payload,
      });
      expect([400, 413]).toContain(res.status());
    });

    test('TC-T2-F12-03: Email exceeding 254 chars or containing CRLF header injection is rejected with 400', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f12-03', testInfo);
      const longEmail = `${'a'.repeat(245)}@neu.edu.vn`;
      const crlfEmail = `${uniqueTestEmail('f1203', testInfo)}\r\nBcc:evil@attacker.example`;

      for (const badEmail of [longEmail, crlfEmail]) {
        const { payload } = await issueValidRequestPayload(request, clientId, badEmail);
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: payload,
        });
        expect(res.status()).toBe(400);
      }
    });

    test('TC-T2-F12-04: Invalid interest enum is rejected with 400', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f12-04', testInfo);
      const email = uniqueTestEmail('f1204', testInfo);
      for (const badInterest of ['vip-hack', '', 123]) {
        const { payload } = await issueValidRequestPayload(request, clientId, email, { interest: badInterest });
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: payload,
        });
        expect(res.status()).toBe(400);
      }
    });

    test('TC-T2-F12-05: Malformed email formats paired with valid PoW are rejected with 400', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f12-05', testInfo);
      for (const badEmail of ['plainaddress', '@neu.edu.vn', 'a@b..c', 'user@.com']) {
        const { payload } = await issueValidRequestPayload(request, clientId, badEmail);
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: payload,
        });
        expect(res.status(), `Malformed email "${badEmail}" must return 400`).toBe(400);
      }
    });
  });

  /* ==========================================================================
   * F13 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F13 Boundaries: Anti-Bot Challenge Tampering, Replay, Honeypot & Timing Rejections', () => {
    test('TC-T2-F13-01: Missing PoW fields or incorrect solution is rejected with 403', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f13-01', testInfo);
      const email1 = uniqueTestEmail('f1301a', testInfo);
      const email2 = uniqueTestEmail('f1301b', testInfo);

      // Sub-case (a): Missing PoW fields (no challengeId, nonce, solution, signature) -> 403 INVALID_CHALLENGE
      const missingRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: {
          name: 'E2E Missing PoW',
          email: email1,
          interest: 'aporia',
          website: '',
          clientElapsedMs: 2500,
        },
      });
      expect(missingRes.status()).toBe(403);
      const missingBody = await missingRes.json();
      expect(missingBody.code).toBe('INVALID_CHALLENGE');

      // Sub-case (b): Valid challenge with wrong PoW solution -> 403 INVALID_POW
      const { payload } = await issueValidRequestPayload(request, clientId, email2, {
        solution: 'invalid-solution-xyz',
      });
      const wrongRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: payload,
      });
      expect(wrongRes.status()).toBe(403);
      const wrongBody = await wrongRes.json();
      expect(wrongBody.code).toBe('INVALID_POW');
    });

    test('TC-T2-F13-02: Tampered HMAC signature or tampered nonce is rejected with 403', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f13-02', testInfo);
      const email1 = uniqueTestEmail('f1302a', testInfo);
      const email2 = uniqueTestEmail('f1302b', testInfo);

      // Sub-case (a): Tampered HMAC signature -> 403 INVALID_SIGNATURE
      const { challenge: c1, payload: p1 } = await issueValidRequestPayload(request, clientId, email1);
      const badSig = `${c1.signature.slice(0, -1)}${c1.signature.endsWith('0') ? '1' : '0'}`;
      const sigRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: { ...p1, signature: badSig },
      });
      expect(sigRes.status()).toBe(403);
      expect((await sigRes.json()).code).toBe('INVALID_SIGNATURE');

      // Sub-case (b): Tampered nonce -> 403 INVALID_SIGNATURE
      const { challenge: c2, payload: p2 } = await issueValidRequestPayload(request, clientId, email2);
      const badNonce = `${c2.nonce.slice(0, -1)}${c2.nonce.endsWith('0') ? '1' : '0'}`;
      const nonceRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: { ...p2, nonce: badNonce },
      });
      expect(nonceRes.status()).toBe(403);
      expect((await nonceRes.json()).code).toBe('INVALID_SIGNATURE');
    });

    test('TC-T2-F13-03: Replaying the same solved challengeId + solution a second time is rejected with 403', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f13-03', testInfo);
      const email1 = uniqueTestEmail('f1303a', testInfo);
      const email2 = uniqueTestEmail('f1303b', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email1);

      const firstRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: payload,
      });
      expect(firstRes.status()).toBe(202);

      const replayRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: { ...payload, email: email2 },
      });
      expect(replayRes.status()).toBe(403);
    });

    test('TC-T2-F13-04: Non-empty honeypot field (website) with valid solved PoW is rejected with 403', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f13-04', testInfo);
      const email = uniqueTestEmail('f1304', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email, {
        website: 'https://spam.bot.example',
      });
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: payload,
      });
      expect(res.status()).toBe(403);
    });

    test('TC-T2-F13-05: Out-of-bounds client timing (negative or > 24h) is rejected with 403', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f13-05', testInfo);
      const email = uniqueTestEmail('f1305', testInfo);
      for (const badTiming of [-5, 99_999_999]) {
        const { payload } = await issueValidRequestPayload(request, clientId, email, {
          clientElapsedMs: badTiming,
        });
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': clientId },
          data: payload,
        });
        expect(res.status(), `Invalid clientElapsedMs=${badTiming} must be rejected 403`).toBe(403);
      }
    });
  });

  /* ==========================================================================
   * F14 Boundaries (5 tests) — OTP TTL expiry verified via deterministic clock in Vitest registration-security.test.js
   * ======================================================================== */
  test.describe('F14 Boundaries: OTP Errors, Email Mismatch, Lockout, Single-Use Reuse (410) & 429 Rate Limit', () => {
    test('TC-T2-F14-01: Wrong 6-digit OTP returns 401 with decremented remainingAttempts', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f14-01', testInfo);
      const email = uniqueTestEmail('f1401', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email);

      const reqBody = await (
        await request.post('/api/notify/request-verification', { headers: { 'x-test-client-id': clientId }, data: payload })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);
      const wrongCode = msg.code === '000000' ? '111111' : '000000';

      const badVerify = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email, code: wrongCode },
      });
      expect(badVerify.status()).toBe(401);
      const errBody = await badVerify.json();
      expect(typeof errBody.remainingAttempts).toBe('number');
      expect(errBody.remainingAttempts).toBeGreaterThanOrEqual(1);
    });

    test('TC-T2-F14-02: Exceeding max wrong OTP attempts locks verification token (403) even if real OTP is later submitted', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f14-02', testInfo);
      const email = uniqueTestEmail('f1402', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email);

      const reqBody = await (
        await request.post('/api/notify/request-verification', { headers: { 'x-test-client-id': clientId }, data: payload })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);
      const wrongCode = msg.code === '000000' ? '111111' : '000000';

      let locked = false;
      for (let i = 0; i < 8; i++) {
        const res = await request.post('/api/notify/verify', {
          headers: { 'x-test-client-id': clientId },
          data: { verificationId: reqBody.verificationId, email, code: wrongCode },
        });
        if (res.status() === 403) {
          locked = true;
          break;
        }
        expect([401, 403]).toContain(res.status());
      }
      expect(locked, 'Verification token must lock out with 403 after repeated wrong OTPs').toBe(true);

      const postLock = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email, code: msg.code },
      });
      expect(postLock.status()).toBe(403);
    });

    test('TC-T2-F14-03: Email mismatch on verify (valid verificationId + real code, different email) is rejected (403)', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f14-03', testInfo);
      const email = uniqueTestEmail('f1403', testInfo);
      const otherEmail = uniqueTestEmail('f1403-other', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email);

      const reqBody = await (
        await request.post('/api/notify/request-verification', { headers: { 'x-test-client-id': clientId }, data: payload })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);

      const res = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email: otherEmail, code: msg.code },
      });
      expect([401, 403]).toContain(res.status());
    });

    test('TC-T2-F14-04: Reusing an already-consumed OTP (verify called twice) is rejected cleanly without double confirmation', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f14-04', testInfo);
      const email = uniqueTestEmail('f1404', testInfo);
      const { payload } = await issueValidRequestPayload(request, clientId, email);

      const reqBody = await (
        await request.post('/api/notify/request-verification', { headers: { 'x-test-client-id': clientId }, data: payload })
      ).json();
      const msg = await waitForTestOutboxMessage(request, email, clientId);

      const v1 = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email, code: msg.code },
      });
      expect(v1.status()).toBe(200);

      const v2 = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email, code: msg.code },
      });
      expect([400, 401, 403, 404, 410]).toContain(v2.status());
    });

    test('TC-T2-F14-05: Rapid burst on dedicated isolated x-test-client-id triggers 429 + Retry-After without poisoning fresh buckets', async ({ request }, testInfo) => {
      const burstClientId = createIsolatedClientId('rl-burst', testInfo);
      let hit429 = false;
      let retryAfter = '';

      for (let i = 0; i < 15; i++) {
        const email = uniqueTestEmail(`burst-${i}`, testInfo);
        const { payload } = await issueValidRequestPayload(request, burstClientId, email);
        const res = await request.post('/api/notify/request-verification', {
          headers: { 'x-test-client-id': burstClientId },
          data: payload,
        });
        if (res.status() === 429) {
          hit429 = true;
          retryAfter = res.headers()['retry-after'] || '';
          break;
        }
        expect(res.status()).toBe(202);
      }

      expect(hit429, 'Burst bucket must enforce 429 rate limiting').toBe(true);
      expect(Number(retryAfter)).toBeGreaterThan(0);

      // Fresh isolated bucket must remain unaffected
      const cleanClientId = createIsolatedClientId('rl-clean', testInfo);
      const cleanEmail = uniqueTestEmail('rlclean', testInfo);
      const { payload: cleanPayload } = await issueValidRequestPayload(request, cleanClientId, cleanEmail);
      const cleanRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': cleanClientId },
        data: cleanPayload,
      });
      expect(cleanRes.status()).toBe(202);
    });
  });

  /* ==========================================================================
   * F15 Boundaries (5 tests)
   * ======================================================================== */
  test.describe('F15 Boundaries: Error Recovery, Zero-404 Resilience & API Information Hygiene', () => {
    test('TC-T2-F15-01: Recovering after failed OTP (401) by entering correct OTP in UI succeeds cleanly with zero pageerror', async ({ page, request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f15-01', testInfo);
      const email = uniqueTestEmail('t2f1501', testInfo);
      const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page, { ignoreStatusCodes: [401] });

      await attachTestClientId(page, clientId);
      await gotoHomeAndReady(page);
      const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
        name: 'OTP Recovery Visitor',
        email,
        interest: 'aporia',
        clientId,
        wrongOtpFirst: true,
      });
      expect(verifyBody.status).toBe('confirmed');
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F15-02: Social query parameters (/?utm_source=fb&fbclid=123) render landing page cleanly with zero errors', async ({ page }) => {
      const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page, { query: 'utm_source=fb&fbclid=123' });
      await expect(page.locator('#slide-01 h1')).toContainText('RẠN');
      await scrollToSectionAndReady(page, '#dang-ky-ve');
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F15-03: Rapid alternating resize + scroll across all 9 slides maintains zero horizontal overflow', async ({ page }) => {
      const { pageErrors, cleanup } = attachErrorListeners(page);
      await gotoHomeAndReady(page);
      for (const vp of [E2E_VIEWPORTS.desktopFhd, E2E_VIEWPORTS.tabletPortrait, E2E_VIEWPORTS.mobileMin]) {
        await page.setViewportSize(vp);
        for (const id of ['slide-01', 'slide-02', 'slide-04', 'slide-06', 'slide-07', 'slide-09']) {
          await scrollToSectionAndReady(page, `#${id}`);
        }
        await assertZeroHorizontalOverflow(page);
      }
      expect(pageErrors).toEqual([]);
      cleanup();
    });

    test('TC-T2-F15-04: Server error responses (400/401/403) validate verificationId & OTP format and never expose stack traces or paths', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f15-04', testInfo);
      const validEmail = uniqueTestEmail('f1504', testInfo);
      const leakPattern = /at\s+[A-Za-z0-9_$.]+\s*\(|node:crypto|D:\\|\/server\/|otpHash|CHALLENGE_SECRET|OTP_SECRET/i;

      // Sub-case (a): Valid email + tampered/unknown verificationId -> 401 INVALID_VERIFICATION
      const unknownSessionRes = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: 'non-existent-session-id', email: validEmail, code: '123456' },
      });
      expect(unknownSessionRes.status()).toBe(401);
      const unknownText = await unknownSessionRes.text();
      const unknownJson = JSON.parse(unknownText);
      expect(unknownJson.code).toBe('INVALID_VERIFICATION');
      expect(unknownText).not.toMatch(leakPattern);

      // Sub-case (b): Valid verificationId + valid email + non-digit OTP code -> 400 INVALID_OTP_FORMAT
      const { payload } = await issueValidRequestPayload(request, clientId, validEmail);
      const reqRes = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': clientId },
        data: payload,
      });
      expect(reqRes.status()).toBe(202);
      const reqBody = await reqRes.json();

      const badFormatRes = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: reqBody.verificationId, email: validEmail, code: '12ab56' },
      });
      expect(badFormatRes.status()).toBe(400);
      const badFormatText = await badFormatRes.text();
      const badFormatJson = JSON.parse(badFormatText);
      expect(badFormatJson.code).toBe('INVALID_OTP_FORMAT');
      expect(badFormatText).not.toMatch(leakPattern);
    });

    test('TC-T2-F15-05: /api/notify/test-outbox handles missing email query cleanly and malformed verify payload returns clean 400 (not 500)', async ({ request }, testInfo) => {
      const clientId = createIsolatedClientId('t2-f15-05', testInfo);
      const outboxRes = await request.get('/api/notify/test-outbox', {
        headers: { 'x-test-client-id': clientId },
      });
      expect([200, 400]).toContain(outboxRes.status());
      if (outboxRes.status() === 200) {
        const outboxBody = await outboxRes.json();
        expect(Array.isArray(outboxBody.messages)).toBe(true);
      }

      const verifyBad = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': clientId },
        data: { verificationId: '', email: '', code: '12' },
      });
      expect(verifyBad.status()).toBe(400);
    });
  });
});
