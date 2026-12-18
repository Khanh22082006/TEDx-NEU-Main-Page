import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

for (const vp of VIEWPORTS) {
  test.describe(`Fanpage Insights & ms-pre-2026-05-10 (${vp.name})`, () => {
    test(`renders updated ms-pre-2026-05-10 milestone copy (VI & EN), charts, highlights, and synced API on ${vp.name}`, async ({ page, request }) => {
      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      // Verify /api/fanpage-insights contract
      const apiRes = await request.get('/api/fanpage-insights');
      expect(apiRes.status()).toBe(200);
      const apiData = await apiRes.json();
      const apiPre = apiData.milestones.find((m) => m.id === 'ms-pre-2026-05-10');
      expect(apiPre).toBeDefined();
      expect(apiPre.summary.vi).not.toMatch(/\b\d+\s*bài(?:\s+viết)?\b/i);
      expect(apiPre.summary.vi).not.toMatch(/tương tác/i);
      expect(apiPre.summary.en).not.toMatch(/\b\d+\s*posts?\b/i);
      expect(apiPre.summary.en).not.toMatch(/engagements?/i);
      for (const token of ['VANG', 'RESONANCE', 'Zooming In The Z', 'Speaker Revealed']) {
        expect(apiPre.summary.vi).toContain(token);
        expect(apiPre.summary.en).toContain(token);
      }

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/', { waitUntil: 'networkidle' });

      // Streamlined Home: Insights & News live on dedicated sub-pages
      await expect(page.getByTestId('fanpage-insights-section')).toHaveCount(0);
      await expect(page.getByTestId('fanpage-updates-section')).toHaveCount(0);

      // Navigate into Insights sub-page via hub quick-card and verify /insights route survives reload
      await page.getByTestId('hub-open-insights').click();
      await expect(page).toHaveURL(/\/insights$/);
      await expect(page.getByTestId('subpage-insights')).toBeVisible();
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page).toHaveURL(/\/insights$/);
      await expect(page.getByTestId('subpage-insights')).toBeVisible();

      const section = page.getByTestId('fanpage-insights-section');
      await expect(section).toBeVisible();

      // Zero horizontal overflow
      const overflowX = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowX).toBe(false);

      // 4 SVG Charts
      for (const chartId of [
        'chart-reaction-donut',
        'chart-yearly-stacked',
        'chart-monthly-2026',
        'chart-media-format',
      ]) {
        await expect(page.locator(`[data-testid="${chartId}"] svg`)).toBeVisible();
      }

      // Bounding-box layout assertions for Reactions card (R1) & Row 2 alignment
      const donutCardLocator = page.getByTestId('chart-reaction-donut');
      const yearlyCardLocator = page.getByTestId('chart-yearly-stacked');
      const donutHeaderBox = await donutCardLocator.locator(':scope > div').nth(0).boundingBox();
      const donutBodyBox = await donutCardLocator.locator(':scope > div').nth(1).boundingBox();
      const donutSvgBox = await donutCardLocator.locator('svg').boundingBox();
      const donutLegendBox = await donutCardLocator
        .locator(':scope > div')
        .nth(1)
        .locator(':scope > div')
        .nth(1)
        .boundingBox();
      const donutCardBox = await donutCardLocator.boundingBox();
      const yearlyCardBox = await yearlyCardLocator.boundingBox();

      expect(donutHeaderBox).not.toBeNull();
      expect(donutBodyBox).not.toBeNull();
      expect(donutSvgBox).not.toBeNull();
      expect(donutLegendBox).not.toBeNull();
      expect(donutCardBox).not.toBeNull();
      expect(yearlyCardBox).not.toBeNull();

      const headerToBodyGap = donutBodyBox.y - (donutHeaderBox.y + donutHeaderBox.height);
      const headerToSvgGap = donutSvgBox.y - (donutHeaderBox.y + donutHeaderBox.height);
      const headerToLegendGap = donutLegendBox.y - (donutHeaderBox.y + donutHeaderBox.height);

      console.log(
        `[${vp.name}] chart-reaction-donut layout:`,
        JSON.stringify({
          row1TopDiff: Math.abs(donutCardBox.y - yearlyCardBox.y),
          row1HeightDiff: Math.abs(donutCardBox.height - yearlyCardBox.height),
          headerToBodyGap,
          headerToSvgGap,
          headerToLegendGap,
          svgRightToLegendLeftGap: donutLegendBox.x - (donutSvgBox.x + donutSvgBox.width),
          svgBottomToLegendTopGap: donutLegendBox.y - (donutSvgBox.y + donutSvgBox.height),
        })
      );

      expect(headerToBodyGap).toBeGreaterThanOrEqual(10);
      expect(headerToBodyGap).toBeLessThanOrEqual(32);

      if (vp.name === 'desktop') {
        expect(Math.abs(donutCardBox.y - yearlyCardBox.y)).toBeLessThanOrEqual(2);
        expect(Math.abs(donutCardBox.height - yearlyCardBox.height)).toBeLessThanOrEqual(2);
        expect(headerToSvgGap).toBeGreaterThanOrEqual(10);
        expect(headerToSvgGap).toBeLessThanOrEqual(40);
        expect(headerToLegendGap).toBeGreaterThanOrEqual(10);
        expect(headerToLegendGap).toBeLessThanOrEqual(40);
        expect(donutSvgBox.x + donutSvgBox.width).toBeLessThanOrEqual(donutLegendBox.x);

        const monthlyCardLocator = page.getByTestId('chart-monthly-2026');
        const monthlyHeaderBox = await monthlyCardLocator.locator(':scope > div').nth(0).boundingBox();
        const monthlySvgBox = await monthlyCardLocator.locator('svg').boundingBox();
        expect(monthlyHeaderBox).not.toBeNull();
        expect(monthlySvgBox).not.toBeNull();
        const monthlyHeaderToSvgGap =
          monthlySvgBox.y - (monthlyHeaderBox.y + monthlyHeaderBox.height);
        console.log(`[${vp.name}] chart-monthly-2026 headerToSvgGap:`, monthlyHeaderToSvgGap);
        expect(monthlyHeaderToSvgGap).toBeGreaterThanOrEqual(10);
        expect(monthlyHeaderToSvgGap).toBeLessThanOrEqual(32);
      } else {
        expect(donutSvgBox.y + donutSvgBox.height).toBeLessThanOrEqual(donutLegendBox.y);
      }

      // Milestones & ms-pre-2026-05-10 VI verification
      const milestoneCards = section.getByTestId('milestone-bullet-item');
      await expect(milestoneCards).toHaveCount(apiData.milestones.length);
      await expect(section.getByTestId('milestone-bullet-node')).toHaveCount(apiData.milestones.length);

      const firstCard = section.locator('[data-milestone-id="ms-pre-2026-05-10"]');
      await expect(firstCard).toContainText('20/04/2023 – 09/05/2026');
      await expect(firstCard).toContainText(new RegExp(`${apiPre.stats.posts}\\s*bài`, 'i'));

      const summaryVi = (await firstCard.locator('p').innerText()).trim();
      expect(summaryVi).not.toMatch(/\b\d+\s*bài(?:\s+viết)?\b/i);
      expect(summaryVi).not.toMatch(/tương tác/i);
      expect(summaryVi).toMatch(/bản sắc/i);
      expect(summaryVi).toMatch(/dấu ấn/i);
      expect(summaryVi).toMatch(/bộ nhận diện/i);
      expect(summaryVi).toMatch(/ấn tượng/i);
      for (const token of ['VANG', 'RESONANCE', 'Zooming In The Z', 'Speaker Revealed']) {
        expect(summaryVi).toContain(token);
      }

      // 1+4 Highlights without excluded posts
      await expect(section.getByTestId('highlight-spotlight-card')).toHaveCount(1);
      await expect(section.getByTestId('highlight-compact-card')).toHaveCount(4);
      const highlightsText = await section.getByTestId('fanpage-highlights-list').innerText();
      expect(highlightsText).not.toContain('Hoàng Nam Tiến');

      // Switch to EN and verify EN milestone summary
      await page.getByTestId('nav-lang-toggle').click();
      await expect(firstCard).toContainText('Apr 20, 2023 – May 09, 2026');
      await expect(firstCard).toContainText(new RegExp(`${apiPre.stats.posts}\\s*posts`, 'i'));

      const summaryEn = (await firstCard.locator('p').innerText()).trim();
      expect(summaryEn).not.toMatch(/\b\d+\s*posts?\b/i);
      expect(summaryEn).not.toMatch(/engagements?/i);
      expect(summaryEn).toMatch(/identity/i);
      expect(summaryEn).toMatch(/visual branding/i);
      expect(summaryEn).toMatch(/impressions/i);
      for (const token of ['VANG', 'RESONANCE', 'Zooming In The Z', 'Speaker Revealed']) {
        expect(summaryEn).toContain(token);
      }

      // Dual-mode switcher (Mode 2 Normalized <-> Mode 1 All TEDx & Ecosystem)
      await expect(section.getByTestId('insights-stats-mode-switcher')).toBeVisible();
      await section.getByTestId('stats-mode-all-ecosystem').click();
      await expect(section.getByTestId('insights-mode1-outlier-note')).toBeVisible();
      await expect(section.getByTestId('kpi-delta-posts')).toBeVisible();
      await section.getByTestId('stats-mode-normalized').click();
      await expect(section.getByTestId('insights-mode1-outlier-note')).toHaveCount(0);

      // Restore VI toggle
      await page.getByTestId('nav-lang-toggle').click();

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  });
}
