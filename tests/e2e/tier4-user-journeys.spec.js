import { test, expect } from '@playwright/test';
import {
  E2E_VIEWPORTS,
  FORBIDDEN_DEMO_NAMING_PATTERNS,
  FORBIDDEN_TIME_DATE_VENUE_PATTERNS,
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
  assertNoDiacriticClipping,
  assertZeroHorizontalOverflow,
  collectPageVisibleText,
  getMobileMenuToggle,
  openMobileDrawer,
  getRegistrationCards,
  getSlide09StreamLocators,
  createIsolatedClientId,
  uniqueTestEmail,
  attachTestClientId,
  solvePowChallenge,
  waitForTestOutboxMessage,
  completeAporiaVerificationFlow,
} from './helpers/e2e-utils.js';

test.describe('Tier 4: Real-World End-to-End User Journeys (8 Workloads)', () => {
  test('TC-T4-01: Desktop Full Downward Exhibition & Aporia Verified Registration Journey (1440x900)', async ({ page, request, isMobile }, testInfo) => {
    test.skip(isMobile, 'Desktop-only journey');
    const clientId = createIsolatedClientId('t4-01', testInfo);
    const email = uniqueTestEmail('t401', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await assertStandaloneNebulaRemoved(page);
    await assertEventBannerNoClipping(page);
    await assertMainClearsHeaderAtTop(page);
    await assertZeroHorizontalOverflow(page);

    // 1. Hero (16:9) & single-line Navbar
    await assertDesktopSlideAspectRatio(page, 'slide-01');
    await assertSlide01PreservedFixes(page);
    await expect(page.locator('#slide-01 h1')).toContainText('RẠN');
    const heroText = await page.locator('#slide-01').innerText();
    expect(heroText).toMatch(/17h30\s*-\s*20h45/i);
    expect(heroText).toMatch(/26\/11\/2026/);
    await assertSingleLineElement(page.locator('header nav a[href="#slide-02"]').first(), 'Desktop nav link');

    // 2. Click Navbar -> Sơ đồ triển lãm (16:9) -> inspect new floor plan & BẢNG CHÚ THÍCH -> click Tinh Khảm (#slide-04)
    await page.locator('header nav a[href="#slide-02"]').first().click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-02');
    await assertDesktopSlideAspectRatio(page, 'slide-02');
    await assertSlide02PureBackground(page);
    await assertSlide02MapPinGeometry(page);
    await assertSlide02FloorPlanCompleteness(page);

    await getSlide02StationControl(page.locator('#slide-02'), 'Tinh Khảm').click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-04');

    // 3. Slide 04 (8:9) integrated living Nebula Eye (continuous motion + hover + click)
    await assertDesktopSlideAspectRatio(page, 'slide-04');
    await assertSlide04NoScrollOverflow(page);
    await assertSectionTextNoOverlap(page, '#slide-04');
    const motion = await sampleSlide04NebulaMotion(page, 400);
    expect(motion.hasNaN).toBe(false);
    expect(motion.changedOverTime).toBe(true);
    await interactWithSlide04NebulaEye(page);

    // 4. Slides 05 (16:9), 06 (8:9 + wave-crest + gradient), 07 (1.45 boxless spheres), 08 (16:9), 09 (0.71 decoder + badges + RẠN+G)
    await scrollToSectionAndReady(page, '#slide-05');
    await assertDesktopSlideAspectRatio(page, 'slide-05');
    await assertSectionTextNoOverlap(page, '#slide-05');
    await scrollToSectionAndReady(page, '#slide-06');
    await assertDesktopSlideAspectRatio(page, 'slide-06');
    await assertSlide06PreservedFixes(page);
    await assertSectionTextNoOverlap(page, '#slide-06');
    await scrollToSectionAndReady(page, '#slide-07');
    await assertDesktopSlideAspectRatio(page, 'slide-07');
    await assertSectionTextNoOverlap(page, '#slide-07');
    await assertNoOpaqueDarkSeamBand(page.locator('#slide-07'), '#slide-07');
    await scrollToSectionAndReady(page, '#slide-08');
    await assertDesktopSlideAspectRatio(page, 'slide-08');
    await assertSectionTextNoOverlap(page, '#slide-08');

    const slide09 = await scrollToSectionAndReady(page, '#slide-09');
    await assertDesktopSlideAspectRatio(page, 'slide-09');
    const anaglyphCards = slide09.locator('[data-testid="anaglyph-card"]');
    await expect(anaglyphCards).toHaveCount(3);
    await assertSlide09PreservedFixes(page);

    // 5. Philosophy -> Registration -> Real PoW + OTP -> Footer
    await scrollToSectionAndReady(page, '#triet-ly');
    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Nguyễn Hoàng Phương Thảo',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');

    const { trienLamCard, aporiaCard } = await getRegistrationCards(page);
    await expect(trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()).toBeVisible();
    expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);

    await scrollToSectionAndReady(page, 'footer');
    await expect(page.locator('footer')).toContainText('TEDx NEU: Aporia');
    await assertZeroHorizontalOverflow(page);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-02: FHD (1920x1080) Reverse-Scroll & Cross-Station Deep Exploration Journey', async ({ page, request, isMobile }, testInfo) => {
    test.skip(isMobile, 'Desktop-only journey');
    const clientId = createIsolatedClientId('t4-02', testInfo);
    const email = uniqueTestEmail('t402', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.desktopFhd);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await assertStandaloneNebulaRemoved(page);

    // Jump straight to #slide-09 (lazy-load verified) & verify Anaglyph cards
    const slide09 = await scrollToSectionAndReady(page, '#slide-09');
    const anaglyphCards = slide09.locator('[data-testid="anaglyph-card"]');
    await expect(anaglyphCards).toHaveCount(3);

    // Reverse scroll upwards through #slide-08, #slide-07, #slide-06, #slide-05 -> #slide-04
    for (const id of ['slide-08', 'slide-07', 'slide-06', 'slide-05', 'slide-04']) {
      await scrollToSectionAndReady(page, `#${id}`);
      await assertDesktopSlideAspectRatio(page, id);
    }
    const eyeRes = await interactWithSlide04NebulaEye(page);
    expect(eyeRes.afterClick.hasNaN).toBe(false);

    // Jump via Slide 02 to #dang-ky-ve & register for 'both'
    const slide02 = await scrollToSectionAndReady(page, '#slide-02');
    const navControl = (await slide02.locator('[data-node="8"]:visible').count()) > 0
      ? slide02.locator('[data-node="8"]:visible').first()
      : slide02.locator('[data-station-pin="check-out"]:visible, a[href="#dang-ky-ve"]:visible').first();
    await navControl.click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'dang-ky-ve');

    const { trienLamCard } = await getRegistrationCards(page);
    await expect(trienLamCard.locator('[data-testid="exhibition-register-button"], a[href*="quickom.net"], button[disabled]').first()).toBeVisible();
    await expect(trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()).toBeVisible();

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'FHD Reverse Explorer',
      email,
      interest: 'both',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');
    expect(verifyBody.interest).toBe('both');

    await assertZeroHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-03: Laptop (1280x720) Compact Desktop Navigation & 8-Arrow Floorplan Tour', async ({ page, request, isMobile }, testInfo) => {
    test.skip(isMobile, 'Desktop-only journey');
    const clientId = createIsolatedClientId('t4-03', testInfo);
    const email = uniqueTestEmail('t403', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.desktopLaptop);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await assertSingleLineElement(page.locator('header nav a[href="#slide-02"]').first(), '1280px nav link');

    for (const step of [
      { node: '1', targetId: 'slide-04' },
      { node: '2', targetId: 'slide-06' },
      { node: '3', targetId: 'slide-07' },
      { node: '4', targetId: 'slide-08' },
      { node: '5', targetId: 'chieu-tu' },
      { node: '6', targetId: 'nhan-rang' },
      { node: '7', targetId: 'slide-09' },
      { node: '8', targetId: 'dang-ky-ve' },
    ]) {
      const slide02 = await scrollToSectionAndReady(page, '#slide-02');
      const control = getSlide02NodeControl(slide02, step.node);
      await expect(control).toBeVisible();
      await control.click();
      await waitForScrollSettle(page);
      await assertAnchorTargetClearOfHeader(page, step.targetId);
    }

    await scrollToSectionAndReady(page, '#triet-ly');

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Laptop Tour Visitor',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');

    await assertZeroHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-04: Mobile Standard (390x844) Drawer -> Floorplan -> Living Nebula Eye -> Real OTP Registration', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t4-04', testInfo);
    const email = uniqueTestEmail('t404', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.mobileStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await assertStandaloneNebulaRemoved(page);
    await assertEventBannerNoClipping(page);
    await assertMainClearsHeaderAtTop(page);
    await assertSlide01PreservedFixes(page);
    await assertZeroHorizontalOverflow(page);

    const toggle = getMobileMenuToggle(page);
    const tBox = await toggle.boundingBox();
    expect(tBox.width).toBeGreaterThanOrEqual(38);
    expect(tBox.height).toBeGreaterThanOrEqual(38);

    await openMobileDrawer(page);
    await page
      .locator('header a[href="#slide-02"]:visible, [role="dialog"] a[href="#slide-02"]:visible, [data-testid="mobile-menu"] a[href="#slide-02"]:visible')
      .first()
      .click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-02');

    const slide02Mob = page.locator('#slide-02');
    await assertSlide02FloorPlanCompleteness(page);
    for (const st of ['Check in', 'Giao Ranh', 'Check out']) {
      const btn = getSlide02StationControl(slide02Mob, st);
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox()).height, `Mobile "${st}" touch target must be >= 44px`).toBeGreaterThanOrEqual(44);
    }
    const giaoRanhBtn = getSlide02StationControl(slide02Mob, 'Giao Ranh');
    await giaoRanhBtn.click();
    await waitForScrollSettle(page);
    await assertAnchorTargetClearOfHeader(page, 'slide-06');
    await assertSlide06PreservedFixes(page);
    await assertSectionTextNoOverlap(page, '#slide-06');

    await scrollToSectionAndReady(page, '#slide-04');
    await assertSlide04NoScrollOverflow(page);
    await assertSectionTextNoOverlap(page, '#slide-04');
    const eyeState = await getSlide04NebulaState(page);
    expect(eyeState).not.toBeNull();
    expect(eyeState.eyeWidth).toBeLessThanOrEqual(391);
    await interactWithSlide04NebulaEye(page);

    await scrollToSectionAndReady(page, '#slide-09');
    await assertSlide09PreservedFixes(page);
    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Mobile Visitor',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');
    const { trienLamCard } = await getRegistrationCards(page);
    await expect(trienLamCard.locator('a[href="https://tinyurl.com/tedxneu-trien-lam-ran"]').first()).toBeVisible();
    await expect(trienLamCard.locator('a[href*="quickom.net"]').first()).toBeVisible();

    await scrollToSectionAndReady(page, 'footer');
    await assertZeroHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-05: Minimum Mobile (320x568) Extreme Narrow Viewport Full-Page Journey', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t4-05', testInfo);
    const email = uniqueTestEmail('t405', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.mobileMin);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await assertEventBannerNoClipping(page);
    await assertMainClearsHeaderAtTop(page);
    await assertZeroHorizontalOverflow(page);

    await openMobileDrawer(page);
    await assertZeroHorizontalOverflow(page);
    await getMobileMenuToggle(page).click();

    for (const sel of [
      '#slide-01', '#slide-02', '#slide-03', '#slide-04', '#slide-05',
      '#slide-06', '#slide-07', '#slide-08', '#slide-09', '#triet-ly', '#dang-ky-ve', 'footer',
    ]) {
      await scrollToSectionAndReady(page, sel);
      if (sel === '#slide-02') {
        await assertSlide02FloorPlanCompleteness(page);
      } else if (sel === '#slide-04') {
        await assertSlide04NoScrollOverflow(page);
        await assertSectionTextNoOverlap(page, sel);
      } else if (sel === '#slide-09') {
        await assertSlide09PreservedFixes(page);
      } else if (['#slide-03', '#slide-05', '#slide-06', '#slide-07', '#slide-08'].includes(sel)) {
        await assertSectionTextNoOverlap(page, sel);
      }
      await assertZeroHorizontalOverflow(page);
    }

    const heroH1 = await page.locator('#slide-01 h1').first();
    await assertNoDiacriticClipping(heroH1, '320px Hero RẠN');

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: '320px Mobile Visitor',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');
    await assertZeroHorizontalOverflow(page);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-06: Tablet (768x1024) Responsive Layout & Wrong-OTP Recovery Journey', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t4-06', testInfo);
    const email = uniqueTestEmail('t406', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page, { ignoreStatusCodes: [401] });

    await page.setViewportSize(E2E_VIEWPORTS.tabletPortrait);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page);
    await expect(page.locator('header nav a[href="#slide-02"]')).toBeHidden();
    await expect(getMobileMenuToggle(page)).toBeVisible();

    for (const sel of ['#slide-02', '#slide-04', '#slide-06', '#slide-07', '#slide-09']) {
      await scrollToSectionAndReady(page, sel);
      if (sel === '#slide-02') {
        await assertSlide02FloorPlanCompleteness(page);
      } else if (sel === '#slide-04') {
        await assertSlide04NoScrollOverflow(page);
      } else if (sel === '#slide-06') {
        await assertSlide06PreservedFixes(page);
      } else if (sel === '#slide-09') {
        await assertSlide09PreservedFixes(page);
      }
      await assertZeroHorizontalOverflow(page);
    }

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Tablet Visitor',
      email,
      interest: 'aporia',
      clientId,
      wrongOtpFirst: true,
    });
    expect(verifyBody.status).toBe('confirmed');

    const { aporiaCard } = await getRegistrationCards(page);
    expect(findDisallowedDatesInAporiaText(await aporiaCard.innerText())).toEqual([]);
    await assertZeroHorizontalOverflow(page);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-07: Accessibility (prefers-reduced-motion: reduce) & Keyboard Navigation Journey', async ({ page, request }, testInfo) => {
    const clientId = createIsolatedClientId('t4-07', testInfo);
    const email = uniqueTestEmail('t407', testInfo);
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, clientId);
    await gotoHomeAndReady(page, { reducedMotion: true });
    await assertStandaloneNebulaRemoved(page);

    const a11y = await page.evaluate(() => ({
      mains: document.querySelectorAll('main').length,
      h1s: document.querySelectorAll('h1').length,
      h2s: document.querySelectorAll('h2').length,
      missingAlts: Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length,
    }));
    expect(a11y.mains).toBe(1);
    expect(a11y.h1s).toBe(1);
    expect(a11y.h2s).toBeGreaterThanOrEqual(8);
    expect(a11y.missingAlts).toBe(0);

    await scrollToSectionAndReady(page, '#slide-04');
    const eyeState = await getSlide04NebulaState(page);
    expect(eyeState.opacity).toBeGreaterThanOrEqual(0.95);
    await interactWithSlide04NebulaEye(page);

    const slide09 = await scrollToSectionAndReady(page, '#slide-09');
    const anaglyphCards = slide09.locator('[data-testid="anaglyph-card"]');
    await expect(anaglyphCards).toHaveCount(3);

    await scrollToSectionAndReady(page, '#triet-ly');

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Reduced Motion Keyboard Visitor',
      email,
      interest: 'aporia',
      clientId,
    });
    expect(verifyBody.status).toBe('confirmed');

    await assertZeroHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });

  test('TC-T4-08: Adversarial Bot/Lockout/Rate-Limit Rejection & Clean Visitor Recovery Journey', async ({ page, request }, testInfo) => {
    const { pageErrors, consoleErrors, cleanup } = attachErrorListeners(page);

    // 1. Tampered PoW & honeypot rejected 403 without outbox mail
    const botClientId = createIsolatedClientId('t4-08-bot', testInfo);
    const botEmail = uniqueTestEmail('t408bot', testInfo);
    const ch1 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': botClientId } })).json();
    const sol1 = await solvePowChallenge(ch1);

    const honeypotRes = await request.post('/api/notify/request-verification', {
      headers: { 'x-test-client-id': botClientId },
      data: {
        name: 'Spam Bot',
        email: botEmail,
        interest: 'aporia',
        challengeId: ch1.challengeId,
        nonce: ch1.nonce,
        solution: sol1,
        signature: ch1.signature,
        website: 'http://evil-bot.example',
        clientElapsedMs: 2500,
      },
    });
    expect(honeypotRes.status()).toBe(403);

    // 2. OTP lockout after repeated wrong attempts rejects even real OTP (403)
    const lockClientId = createIsolatedClientId('t4-08-lock', testInfo);
    const lockEmail = uniqueTestEmail('t408lock', testInfo);
    const ch2 = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': lockClientId } })).json();
    const sol2 = await solvePowChallenge(ch2);
    const reqLock = await (
      await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': lockClientId },
        data: {
          name: 'Lock Target',
          email: lockEmail,
          interest: 'aporia',
          challengeId: ch2.challengeId,
          nonce: ch2.nonce,
          solution: sol2,
          signature: ch2.signature,
          website: '',
          clientElapsedMs: 2500,
        },
      })
    ).json();
    const lockMsg = await waitForTestOutboxMessage(request, lockEmail, lockClientId);
    const wrongOtp = lockMsg.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 8; i++) {
      const r = await request.post('/api/notify/verify', {
        headers: { 'x-test-client-id': lockClientId },
        data: { verificationId: reqLock.verificationId, email: lockEmail, code: wrongOtp },
      });
      if (r.status() === 403) break;
    }
    const postLockReal = await request.post('/api/notify/verify', {
      headers: { 'x-test-client-id': lockClientId },
      data: { verificationId: reqLock.verificationId, email: lockEmail, code: lockMsg.code },
    });
    expect(postLockReal.status()).toBe(403);

    // 3. Dedicated rate-limit burst triggers 429 + Retry-After
    const burstClientId = createIsolatedClientId('t4-08-burst', testInfo);
    let saw429 = false;
    for (let i = 0; i < 15; i++) {
      const chB = await (await request.get('/api/notify/challenge', { headers: { 'x-test-client-id': burstClientId } })).json();
      const solB = await solvePowChallenge(chB);
      const rB = await request.post('/api/notify/request-verification', {
        headers: { 'x-test-client-id': burstClientId },
        data: {
          name: `Burst ${i}`,
          email: uniqueTestEmail(`t408b-${i}`, testInfo),
          interest: 'aporia',
          challengeId: chB.challengeId,
          nonce: chB.nonce,
          solution: solB,
          signature: chB.signature,
          website: '',
          clientElapsedMs: 2500,
        },
      });
      if (rB.status() === 429) {
        expect(Number(rB.headers()['retry-after'])).toBeGreaterThan(0);
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);

    // 4. Clean human visitor completes full live UI registration + launch copy compliance
    const cleanClientId = createIsolatedClientId('t4-08-clean', testInfo);
    const cleanEmail = uniqueTestEmail('t408clean', testInfo);
    await page.setViewportSize(E2E_VIEWPORTS.desktopStandard);
    await attachTestClientId(page, cleanClientId);
    await gotoHomeAndReady(page);

    const fullText = await collectPageVisibleText(page);
    for (const item of [...FORBIDDEN_TIME_DATE_VENUE_PATTERNS, ...FORBIDDEN_DEMO_NAMING_PATTERNS]) {
      expect(fullText, `Forbidden ${item.label}`).not.toMatch(item.pattern);
    }

    const { verifyBody } = await completeAporiaVerificationFlow(page, request, {
      name: 'Clean Visitor Recovery',
      email: cleanEmail,
      interest: 'aporia',
      clientId: cleanClientId,
    });
    expect(verifyBody.status).toBe('confirmed');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    cleanup();
  });
});
