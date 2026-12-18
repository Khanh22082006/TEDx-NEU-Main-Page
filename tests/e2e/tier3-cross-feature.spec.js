import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  E2E_VIEWPORTS,
  TARGET_DISPLAY_HEADINGS,
  FORBIDDEN_DEMO_NAMING_PATTERNS,
  FORBIDDEN_TIME_DATE_VENUE_PATTERNS,
  getTargetDisplayHeading,
  findDisallowedDatesInAporiaText,
  attachErrorListeners,
  gotoHomeAndReady,
  waitForScrollSettle,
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
  assertNoDiacriticClipping,
  assertImageRatioPreserved,
  assertZeroHorizontalOverflow,
  collectPageVisibleText,
  openMobileDrawer,
  getRegistrationCards,
  getSlide09StreamLocators,
  captureScreenshotToFile,
  createIsolatedClientId,
  uniqueTestEmail,
  attachTestClientId,
  solvePowChallenge,
  waitForTestOutboxMessage,
  triggerAporiaNotificationCta,
  completeAporiaVerificationFlow,
} from './helpers/e2e-utils.js';

const SCREENSHOT_ROOT = path.resolve(process.cwd(), 'tests', 'e2e', 'screenshots');

test.describe('Tier 3: Cross-Feature Pairwise Combinatorial Tests (16 Tests)', () => {
  test('TC-T3-01: Sticky Navbar/EventBanner + Slide 02 SƠ ĐỒ TRIỂN LÃM routing clears sticky header across desktop & mobile', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    await assertStandaloneNebulaRemoved(page);
    await assertEventBannerNoClipping(page);
    await assertMainClearsHeaderAtTop(page);

    await page.locator('header nav a[href="#slide-02"]:visible').first().click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-02');

    for (const st of [
      { name: 'Check in', targetId: 'slide-03' },
      { name: 'Tinh Khảm', targetId: 'slide-04' },
      { name: 'Giao Ranh', targetId: 'slide-06' },
      { name: 'Rạn Sinh', targetId: 'slide-07' },
      { name: 'Lấy kính', targetId: 'slide-08' },
      { name: 'Chiếu Tự', targetId: 'chieu-tu' },
      { name: 'Nhãn Rạng', targetId: 'nhan-rang' },
      { name: 'Trả kính', targetId: 'slide-09' },
      { name: 'Check out', targetId: 'dang-ky-ve' },
    ]) {
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      await getSlide02StationControl(slide02, st.name).click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, st.targetId);
      await assertZeroHorizontalOverflow(page);
    }

    await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
    await assertEventBannerNoClipping(page);
    await assertMainClearsHeaderAtTop(page);
    await openMobileDrawer(page);
    await page
      .locator('header a[href="#slide-02"]:visible, [role="dialog"] a[href="#slide-02"]:visible, [data-testid="mobile-menu"] a[href="#slide-02"]:visible')
      .first()
      .click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-02');

    const slide02Mob = await scrollToSectionAndReady(page, '#slide-02');
    await getSlide02NodeControl(slide02Mob, '1').click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-04');
    await scrollToSectionAndReady(page, '#slide-02');
    await getSlide02NodeControl(slide02Mob, '8').click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'dang-ky-ve');
    await assertZeroHorizontalOverflow(page);
  });

  test('TC-T3-02: Slide 01 Partner Lockup + 16:9 Proportion + KV Stack Ordering + screen Flare + Clean bg Plate & Seamless Transition', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    await assertDesktopSlideAspectRatio(page, 'slide-01');
    const slide01 = await scrollToSectionAndReady(page, '#slide-01');
    await assertNoOpaqueDarkSeamBand(slide01, '#slide-01');
    await assertSlide01PreservedFixes(page);

    const pill = slide01.locator('.glass-psd-panel').first();
    await expect(pill, '#slide-01 must render .glass-psd-panel').toBeVisible();
    await assertGlassPsdPanel(pill, '#slide-01 pill');
  });

  test('TC-T3-03: Slide 02 Pure Cosmic bg + 9 Stations, 8 Arrows, Architectural Landmarks & BẢNG CHÚ THÍCH', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    const slide02 = await scrollToSectionAndReady(page, '#slide-02');
    await assertDesktopSlideAspectRatio(page, 'slide-02');
    await assertSlide02PureBackground(page);
    await assertSlide02MapPinGeometry(page);
    await assertSlide02FloorPlanCompleteness(page);
    const panels = slide02.locator('.glass-psd-panel:visible');
    if ((await panels.count()) > 0) {
      await assertGlassPsdPanel(panels.first(), '#slide-02 map panel');
    }
  });

  test('TC-T3-04: Slide 04 8:9 Proportion + Rectangle 3 Glass + Integrated Living Nebula Eye + Sticky Header Coexistence', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    await assertStandaloneNebulaRemoved(page);
    const slide04 = await scrollToSectionAndReady(page, '#slide-04');
    await assertDesktopSlideAspectRatio(page, 'slide-04');
    await assertSlide04NoScrollOverflow(page);
    await assertGlassPsdPanel(slide04.locator('.glass-psd-panel').first(), '#slide-04 glass panel');

    const headerBox = await page.locator('header').boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headerBox.y).toBeGreaterThanOrEqual(-1);

    const motion = await sampleSlide04NebulaMotion(page, 400);
    expect(motion.hasNaN).toBe(false);
    expect(motion.changedOverTime).toBe(true);
    await interactWithSlide04NebulaEye(page);
    await assertZeroHorizontalOverflow(page);
  });

  test('TC-T3-05: Slide 04 Integrated Nebula Eye + prefers-reduced-motion: reduce + Pointer/Click State', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page, { reducedMotion: true });
    await scrollToSectionAndReady(page, '#slide-04');
    const state = await getSlide04NebulaState(page);
    expect(state).not.toBeNull();
    expect(state.opacity).toBeGreaterThanOrEqual(0.95);
    expect(state.hasNaN).toBe(false);

    const interaction = await interactWithSlide04NebulaEye(page);
    expect(interaction.afterClick.hasNaN).toBe(false);
    await page.locator('header nav a[href="#slide-05"]:visible').first().click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-05');
  });

  test('TC-T3-06: Slide 06 8:9 Proportion + Gold-Cream Glass + GIAO RANH behind wave-crest + Seam into Slide 07', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    const slide06 = await scrollToSectionAndReady(page, '#slide-06');
    await assertDesktopSlideAspectRatio(page, 'slide-06');
    await assertGlassPsdPanel(slide06.locator('.glass-psd-panel').first(), '#slide-06 glass header');
    await assertSlide06PreservedFixes(page);
    await assertSectionTextNoOverlap(page, '#slide-06');
    await assertNoOpaqueDarkSeamBand(slide06, '#slide-06');

    const slide07 = await scrollToSectionAndReady(page, '#slide-07');
    await assertDesktopSlideAspectRatio(page, 'slide-07');
    await assertSectionTextNoOverlap(page, '#slide-07');
    await assertNoOpaqueDarkSeamBand(slide07, '#slide-07');
  });

  test('TC-T3-07: Slide 07 (1920:1325) Boxless Spheres + Slide 08 (16:9) Portal + Slide 09 (1920:2700) Phase 3', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    for (const id of ['slide-07', 'slide-08', 'slide-09']) {
      const sec = await scrollToSectionAndReady(page, `#${id}`);
      await assertDesktopSlideAspectRatio(page, id);
      await assertNoOpaqueDarkSeamBand(sec, `#${id}`);
    }
    await assertZeroHorizontalOverflow(page);
  });

  test('TC-T3-08: Slide 09 SOI CHỮ Cards, Opaque Badges, Card 1 Red/Green Spans & RẠN+G + #triet-ly Round-Trip Persistence', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);

    const slide09 = await scrollToSectionAndReady(page, '#slide-09');
    const cards = slide09.locator('[data-testid="anaglyph-card"]');
    expect(await cards.count()).toBe(3);
    await assertSlide09PreservedFixes(page);

    const trietLy = await scrollToSectionAndReady(page, '#triet-ly');
    await expect(trietLy).toBeVisible();

    await scrollToSectionAndReady(page, '#slide-09');
    await expect(cards.first()).toBeVisible();
  });

  test('TC-T3-09: Global Vietnamese Diacritic Typography (Unbounded + Manrope) + Non-Overlap & Glass Panels across Slides 01–09 & #triet-ly', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    for (const item of TARGET_DISPLAY_HEADINGS) {
      const sec = await scrollToSectionAndReady(page, `#${item.sectionId}`);
      const h = await getTargetDisplayHeading(sec, item);
      await assertNoDiacriticClipping(h, `T3 "${item.text}"`);
    }
    for (const sel of ['#slide-03', '#slide-04', '#slide-05', '#slide-06', '#slide-07', '#slide-08']) {
      await scrollToSectionAndReady(page, sel);
      await assertSectionTextNoOverlap(page, sel);
    }
    const trietLy = await scrollToSectionAndReady(page, '#triet-ly');
    await assertGlassPsdPanel(trietLy.locator('.glass-psd-panel').first(), '#triet-ly glass panel');

    const fontCheck = await page.evaluate(() => {
      const headings = Array.from(document.querySelectorAll('h1, h2'));
      return {
        badPlayfair: headings.filter((el) => /Playfair/i.test(getComputedStyle(el).fontFamily)).length,
        bodyFont: getComputedStyle(document.body).fontFamily,
        h1Font: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')).fontFamily : '',
      };
    });
    expect(fontCheck.badPlayfair).toBe(0);
    expect(fontCheck.h1Font).toMatch(/Unbounded/i);
    expect(fontCheck.bodyFont).toMatch(/Manrope/i);
  });

  test('TC-T3-10: Cross-Section Triển lãm Schedule, Venue & Official Links Consistency (EventBanner + Slide 01 + Slide 02 + Registration + Footer)', async ({ page }) => {
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await gotoHomeAndReady(page);
    await assertEventBannerNoClipping(page);
    const headerText = await page.locator('header').innerText();
    const heroText = await page.locator('#slide-01').innerText();
    const slide02Text = await page.locator('#slide-02').innerText();
    const { trienLamCard } = await getRegistrationCards(page);
    const trienLamText = await trienLamCard.innerText();
    const footerText = await page.locator('footer').innerText();

    for (const [label, txt] of [
      ['EventBanner', headerText],
      ['Slide 01', heroText],
      ['Slide 02', slide02Text],
      ['Registration', trienLamText],
      ['Footer', footerText],
    ]) {
      expect(txt, `${label} must state B101-102, Hầm B1`).toMatch(/(B101-102|Hầm B1)/i);
      if (label !== 'Slide 02') expect(txt, `${label} must state 26/11/2026`).toMatch(/26\/11\/2026/);
    }
    expect(heroText).toMatch(/17h30\s*-\s*20h45/i);
    expect(trienLamText).toMatch(/17h30\s*-\s*20h45/i);
    await expect(
      trienLamCard.locator('a[href*="quickom.net/event/tedx-neu-2026-dang-ki-tham-gia-trien-lam-ran-7257"]').first()
    ).toBeVisible();
    await expect(trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()).toBeVisible();

    const fullText = await collectPageVisibleText(page);
    for (const item of FORBIDDEN_TIME_DATE_VENUE_PATTERNS) {
      expect(fullText, `Cross-section check failed: ${item.label}`).not.toMatch(item.pattern);
    }
  });

  test('TC-T3-11: Cross-Section TEDx NEU: Aporia Branding & Zero-Date Isolation (EventBanner + Card 2 + OTP Step + Footer)', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t3-11', testInfo);
    const email = uniqueTestEmail('t311', testInfo);
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);

    const { aporiaCard } = await getRegistrationCards(page);
    expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);

    await completeAporiaVerificationFlow(page, request, {
      name: 'Aporia Branding Check',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);

    const fullText = await collectPageVisibleText(page);
    for (const item of FORBIDDEN_DEMO_NAMING_PATTERNS) {
      expect(fullText, `Forbidden ${item.label}`).not.toMatch(item.pattern);
    }
    expect(await page.locator('footer').innerText()).toMatch(/TEDx NEU:\s*Aporia/i);
  });

  test('TC-T3-12: Aporia CTA -> Form Interest Sync -> Real WebCrypto PoW -> request-verification -> test-outbox -> verify', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t3-12', testInfo);
    const email = uniqueTestEmail('t312', testInfo);
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);

    await scrollToSectionAndReady(page, '#dang-ky-ve');
    const { emailInput } = await triggerAporiaNotificationCta(page);
    await expect(emailInput).toBeFocused();

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Pairwise Registration Visitor',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');
    expect(verifyBody.interest).toBe('aporia');
  });

  test('TC-T3-13: Multi-Step Security Rejection + Clean Recovery (401 Wrong OTP -> 200 Correct OTP) in Live Browser UI', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t3-13', testInfo);
    const email = uniqueTestEmail('t313', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page, { ignoreStatusCodes: [401] });

    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'UI Recovery Visitor',
      email,
      interest: 'both',
      clientId,
      wrongOtpFirst: true,
    });
    expect(verifyBody.status).toBe('confirmed');
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T3-14: Server Anti-Bot & Validation Precedence: Bad PoW/Honeypot fails 403 without poisoning valid bucket', async ({ request }, testInfo) => {
    const clientId = createIsolatedClientId('t3-14', testInfo);
    const email = uniqueTestEmail('t314', testInfo);

    const c1 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
    const s1 = await solvePowChallenge(c1);
    const badRes = await request.post('/api/notify/request-verification', {
      headers: { 'x-test-client-id': clientId },
      data: {
        name: 'Bot Attempt',
        email,
        interest: 'aporia',
        challengeId: c1.challengeId,
        nonce: c1.nonce,
        solution: s1,
        signature: c1.signature,
        website: 'https://bot.spam.invalid',
        clientElapsedMs: 2500,
      },
    });
    expect(badRes.status()).toBe(403);

    const c2 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': clientId } })).json();
    const s2 = await solvePowChallenge(c2);
    const okRes = await request.post('/api/notify/request-verification', {
      headers: { 'x-test-client-id': clientId },
      data: {
        name: 'Valid Visitor',
        email,
        interest: 'aporia',
        challengeId: c2.challengeId,
        nonce: c2.nonce,
        solution: s2,
        signature: c2.signature,
        website: '',
        clientElapsedMs: 2500,
      },
    });
    expect(okRes.status()).toBe(202);
    const msg = await waitForTestOutboxMessage(request, email, clientId);
    expect(msg.code).toMatch(/^\d{6}$/);
  });

  test('TC-T3-15: Multi-Viewport Visual Integrity & Screenshot Capture (1440x900 Desktop & 390x844 Mobile) across #slide-01..09 & #dang-ky-ve', async ({ page }) => {
    const failedAssets = [];
    page.on('response', (res) => {
      if (res.url().includes('/assets/') && res.status() >= 400) {
        failedAssets.push({ url: res.url(), status: res.status() });
      }
    });

    for (const { vp, dir } of [
      { vp: E2E_VIEWPORTS.desktopStandard, dir: 'desktop-1440x900' },
      { vp: E2E_VIEWPORTS.mobileStandard, dir: 'mobile-390x844' },
    ]) {
      await page.setViewportSize(vp);
      await gotoHomeAndReady(page);
      await assertStandaloneNebulaRemoved(page);
      await assertEventBannerNoClipping(page);
      await assertMainClearsHeaderAtTop(page);
      const outDir = path.join(SCREENSHOT_ROOT, dir);

      for (let i = 1; i <= 9; i++) {
        const id = `slide-0${i}`;
        const loc = await scrollToSectionAndReady(page, `#${id}`);
        if (i === 1) {
          await assertSlide01PreservedFixes(page);
        } else if (i === 2) {
          await assertSlide02PureBackground(page);
          await assertSlide02FloorPlanCompleteness(page);
          if (vp.width >= 1024) {
            await assertSlide02MapPinGeometry(page);
          }
        } else if (i === 4) {
          await assertSlide04NoScrollOverflow(page);
          await assertSectionTextNoOverlap(page, '#slide-04');
        } else if (i === 6) {
          await assertSlide06PreservedFixes(page);
          await assertSectionTextNoOverlap(page, '#slide-06');
        } else if (i === 9) {
          await assertSlide09PreservedFixes(page);
        } else {
          await assertSectionTextNoOverlap(page, `#${id}`);
        }
        await captureScreenshotToFile(page, path.join(outDir, `0${i}-${id}.png`), loc);
      }

      await scrollToSectionAndReady(page, '#dang-ky-ve');
      const { trienLamCard, aporiaCard } = await getRegistrationCards(page);
      await expect(trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()).toBeVisible();
      await expect(trienLamCard.locator('a[href*="quickom.net"]').first()).toBeVisible();
      await aporiaCard.scrollIntoViewIfNeeded();
      await captureScreenshotToFile(page, path.join(outDir, '10-aporia-card.png'), aporiaCard);
      await assertZeroHorizontalOverflow(page);
    }

    expect(failedAssets).toEqual([]);
  });

  test('TC-T3-16: Rate-Limit Bucket Isolation across Concurrent/Sequential Browser Contexts (429 Bucket vs Clean Bucket)', async ({ browser, request }, testInfo) => {
    const burstClientId = createIsolatedClientId('t3-16-burst', testInfo);
    let hit429 = false;
    for (let i = 0; i < 15; i++) {
      const ch = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': burstClientId } })).json();
      const solution = await solvePowChallenge(ch);
      const res = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': burstClientId },
        data: {
          name: `Burst ${i}`,
          email: uniqueTestEmail(`t316b-${i}`, testInfo),
          interest: 'aporia',
          challengeId: ch.challengeId,
          nonce: ch.nonce,
          solution,
          signature: ch.signature,
          website: '',
          clientElapsedMs: 2200,
        },
      });
      if (res.status() === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);

    // Clean isolated browser context completes full UI registration cleanly
    const cleanContext = await browser.newContext({ viewport: E2E_VIEWPORTS.desktopStandard });
    const cleanPage = await cleanContext.newPage();
    try {
      const cleanClientId = createIsolatedClientId('t3-16-clean', testInfo);
      const cleanEmail = uniqueTestEmail('t316clean', testInfo);
      await attachTestClientId(cleanPage, cleanClientId);
      await gotoHomeAndReady(cleanPage);
      const { verifyBody } = await completeAporiaVerificationFlow(cleanPage, request, {
        name: 'Clean Isolated Visitor',
        email: cleanEmail,
        interest: 'aporia',
        clientId: cleanClientId,
      });
      expect(verifyBody.status).toBe('confirmed');
    } finally {
      await cleanContext.close();
    }
  });
});
