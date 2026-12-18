import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createFanpageFeedService } from '../../server/fanpageFeed.js';
import srcInsights from '../../src/data/fanpageInsights.json';
import serverInsights from '../../server/fanpageInsights.json';
import reportInsights from '../../reports/tedxneu_fanpage_insights.json';

function parseJpegDimensions(buf) {
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(i + 5),
        width: buf.readUInt16BE(i + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
    } else {
      const segLen = buf.readUInt16BE(i + 2);
      i += 2 + segLen;
    }
  }
  throw new Error('Could not parse JPEG dimensions');
}

describe('Fanpage Feed & Insights API Contract and Hot-Reload', () => {
  const tempDirs = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('keeps src/data/fanpageInsights.json, server/fanpageInsights.json, and reports synchronized with official-phase 1+4 highlights', async () => {
    expect(srcInsights).toEqual(serverInsights);
    expect(srcInsights).toEqual(reportInsights);
    expect(srcInsights.highlights).toHaveLength(5);
    expect(srcInsights.highlights[0].spotlight).toBe(true);
    expect(srcInsights.highlights.slice(1).every((h) => h.spotlight === false)).toBe(true);
    srcInsights.highlights.forEach((h) => {
      expect(h.date >= '2026-07-26').toBe(true);
      expect(`${h.title.vi} ${h.title.en}`).not.toMatch(/Thông báo|Tưởng niệm|Hoàng Nam Tiến|Tuyển|Tài trợ/i);
      expect(h.reason.vi).not.toMatch(/\d,\d{3}/);
    });
    srcInsights.milestones.forEach((ms) => {
      expect(ms.summary.vi).not.toMatch(/\d,\d{3}/);
    });
    const preSeasonMs = srcInsights.milestones.find((m) => m.id === 'ms-pre-2026-05-10');
    expect(preSeasonMs).toBeDefined();
    expect(preSeasonMs.summary.vi).not.toMatch(/\b\d+\s*bài(?:\s+viết)?\b/i);
    expect(preSeasonMs.summary.vi).not.toMatch(/tương tác/i);
    expect(preSeasonMs.summary.en).not.toMatch(/\b\d+\s*posts?\b/i);
    expect(preSeasonMs.summary.en).not.toMatch(/engagements?/i);
    expect(preSeasonMs.summary.vi).toMatch(/bản sắc/i);
    expect(preSeasonMs.summary.vi).toMatch(/dấu ấn/i);
    expect(preSeasonMs.summary.vi).toMatch(/bộ nhận diện/i);
    expect(preSeasonMs.summary.vi).toMatch(/ấn tượng/i);
    expect(preSeasonMs.summary.vi).toContain('VANG');
    expect(preSeasonMs.summary.vi).toContain('RESONANCE');
    expect(preSeasonMs.summary.vi).toContain('Zooming In The Z');
    expect(preSeasonMs.summary.vi).toContain('Speaker Revealed');
    expect(preSeasonMs.summary.en).toMatch(/identity/i);
    expect(preSeasonMs.summary.en).toMatch(/visual branding/i);
    expect(preSeasonMs.summary.en).toMatch(/impressions/i);
    expect(preSeasonMs.summary.en).toContain('VANG');
    expect(preSeasonMs.summary.en).toContain('RESONANCE');
    expect(preSeasonMs.summary.en).toContain('Zooming In The Z');
    expect(preSeasonMs.summary.en).toContain('Speaker Revealed');
    expect(JSON.stringify(srcInsights)).not.toMatch(/\b(?:TEDX|TEDxNEU|Aporia)\b/);

    const [reportVi, reportEn] = await Promise.all([
      fs.readFile(path.resolve(process.cwd(), 'reports', 'TEDXNEU_FANPAGE_ANALYSIS_VI.md'), 'utf-8'),
      fs.readFile(path.resolve(process.cwd(), 'reports', 'TEDXNEU_FANPAGE_ANALYSIS_EN.md'), 'utf-8'),
    ]);
    expect(reportVi).toContain(preSeasonMs.summary.vi);
    expect(reportEn).toContain(preSeasonMs.summary.en);
    expect(preSeasonMs.summary.vi).not.toContain('Tổng cộng 304 bài viết');
  });

  it('retains crisp local thumbnails and 1200x720 5-photo collage in public/assets/images', async () => {
    const imgDir = path.resolve(process.cwd(), 'public', 'assets', 'images');
    const [b1, b2, b3] = await Promise.all([
      fs.readFile(path.join(imgDir, 'news-post-1.jpg')),
      fs.readFile(path.join(imgDir, 'news-post-2.jpg')),
      fs.readFile(path.join(imgDir, 'news-post-3.jpg')),
    ]);
    const d1 = parseJpegDimensions(b1);
    const d2 = parseJpegDimensions(b2);
    const d3 = parseJpegDimensions(b3);
    expect(d1.width).toBeGreaterThanOrEqual(1000);
    expect(d2.width).toBeGreaterThanOrEqual(1000);
    expect(d3.width).toBeGreaterThanOrEqual(1000);
    expect([d1, d2, d3].some((d) => d.width === 1200 && d.height === 720)).toBe(true);
  });

  it('serves /api/fanpage-insights and /api/fanpage-updates with no-cache headers and hot-reloads on disk change', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tedx-feed-test-'));
    tempDirs.push(tmpDir);

    const updatesPath = path.join(tmpDir, 'fanpageUpdates.json');
    const insightsPath = path.join(tmpDir, 'fanpageInsights.json');

    await fs.writeFile(
      updatesPath,
      JSON.stringify({ source: 'test-1', pageUrl: 'https://www.facebook.com/tedxneu', ticker: [], posts: [] }),
      'utf-8'
    );
    await fs.writeFile(
      insightsPath,
      JSON.stringify({ metadata: { totalPosts: 346 }, overviewStats: { totalPosts: 346 }, milestones: [], highlights: [] }),
      'utf-8'
    );

    const service = createFanpageFeedService({
      updatesFilePath: updatesPath,
      insightsFilePath: insightsPath,
    });

    const server = http.createServer(async (req, res) => {
      const handled = await service.handleRequest(req, res);
      if (!handled) {
        res.statusCode = 404;
        res.end('not found');
      }
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      const res1 = await fetch(`http://127.0.0.1:${port}/api/fanpage-insights`);
      expect(res1.status).toBe(200);
      expect(res1.headers.get('cache-control')).toContain('no-cache');
      const data1 = await res1.json();
      expect(data1.overviewStats.totalPosts).toBe(346);

      // Update file on disk and ensure mtime changes
      await new Promise((r) => setTimeout(r, 30));
      await fs.writeFile(
        insightsPath,
        JSON.stringify({ metadata: { totalPosts: 348 }, overviewStats: { totalPosts: 348 }, milestones: [], highlights: [] }),
        'utf-8'
      );

      const res2 = await fetch(`http://127.0.0.1:${port}/api/fanpage-insights`);
      const data2 = await res2.json();
      expect(data2.overviewStats.totalPosts).toBe(348);

      const upd1 = await fetch(`http://127.0.0.1:${port}/api/fanpage-updates`);
      expect(upd1.status).toBe(200);
      expect(upd1.headers.get('cache-control')).toContain('no-cache');
      const updJson = await upd1.json();
      expect(updJson.source).toBe('test-1');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('filters out links marked visible=false in link_health.json at serve time', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tedxneu-health-'));
    tempDirs.push(tmpDir);

    const insightsPath = path.join(tmpDir, 'fanpageInsights.json');
    const updatesPath = path.join(tmpDir, 'fanpageUpdates.json');
    const healthPath = path.join(tmpDir, 'link_health.json');

    await fs.writeFile(insightsPath, JSON.stringify({ overviewStats: {} }), 'utf-8');
    await fs.writeFile(
      updatesPath,
      JSON.stringify({
        source: 'test-health',
        ticker: [
          { id: 't-1', tag: 'TIN MỚI', text: 'Ok item', href: 'https://a.com/live' },
          { id: 'ext-1', tag: 'VNEXPRESS', text: 'Dead item', href: 'https://a.com/dead?utm_source=x' },
        ],
        posts: [
          { id: 'post-1', title: 'Ok post', url: 'https://a.com/live' },
          { id: 'ext-1', kind: 'extended', title: 'Leaked ext', url: 'https://a.com/live' },
          { id: 'post-dead', title: 'Dead post', url: 'https://a.com/dead' },
        ],
        extendedPosts: [
          { id: 'ext-ok', kind: 'extended', title: 'Ok ext', url: 'https://a.com/live' },
          { id: 'ext-dead', kind: 'extended', title: 'Dead ext', url: 'https://a.com/dead' },
        ],
      }),
      'utf-8'
    );
    await fs.writeFile(
      healthPath,
      JSON.stringify({
        links: {
          'https://a.com/live': { status: 'ok', failCount: 0, visible: true },
          'https://a.com/dead': { status: 'fail', failCount: 2, visible: false },
        },
      }),
      'utf-8'
    );

    const service = createFanpageFeedService({
      insightsFilePath: insightsPath,
      updatesFilePath: updatesPath,
      healthFilePath: healthPath,
      token: '',
    });
    const out = await service.getUpdates();
    expect(out.posts.map((p) => p.id)).toEqual(['post-1']);
    expect(out.ticker.map((t) => t.id)).toEqual(['t-1']);
    expect(out.extendedPosts.map((p) => p.id)).toEqual(['ext-ok']);
  });

  it('authenticates POST /api/internal/permalink-seed and immediately upgrades generic page URLs in posts & ticker', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tedxneu-seed-'));
    tempDirs.push(tmpDir);

    const updatesPath = path.join(tmpDir, 'fanpageUpdates.json');
    const insightsPath = path.join(tmpDir, 'fanpageInsights.json');
    const seedPath = path.join(tmpDir, 'permalink_seed.json');
    const postsDsPath = path.join(tmpDir, 'tedxneu_fanpage_posts.json');
    const ecoPath = path.join(tmpDir, 'ecosystem_ticker_cache.json');

    await fs.writeFile(insightsPath, JSON.stringify({ overviewStats: {} }), 'utf-8');
    await fs.writeFile(
      updatesPath,
      JSON.stringify({
        source: 'fanpage-auto-sync',
        pageUrl: 'https://www.facebook.com/tedxneu',
        ticker: [
          {
            id: 't-1',
            sourceId: 'tedx-neu',
            tag: 'TIN MỚI',
            text: 'TEDx NEU 2026 || MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ EARLY BIRD',
            href: 'https://www.facebook.com/tedxneu',
            publishedAt: '2026-12-10',
          },
        ],
        posts: [
          {
            id: 'post-1',
            postId: '1119602374446689',
            title: 'MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ EARLY BIRD',
            url: 'https://www.facebook.com/tedxneu',
            publishedAt: '2026-12-10',
          },
        ],
      }),
      'utf-8'
    );

    const service = createFanpageFeedService({
      updatesFilePath: updatesPath,
      insightsFilePath: insightsPath,
      seedFilePath: seedPath,
      postsDatasetPath: postsDsPath,
      ecoCachePath: ecoPath,
      seedToken: 'super-secret-seed-token',
      enableAutoRebuild: false,
      token: '',
    });

    const server = http.createServer(async (req, res) => {
      const handled = await service.handleRequest(req, res);
      if (!handled) {
        res.statusCode = 404;
        res.end('not found');
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      const unauth = await fetch(`http://127.0.0.1:${port}/api/internal/permalink-seed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Seed-Token': 'wrong-token' },
        body: JSON.stringify({ items: [] }),
      });
      expect(unauth.status).toBe(401);

      const realUrl =
        'https://www.facebook.com/tedxneu/posts/pfbid06EPzugXGdWCr8ydgYdFEc1uw939SAdj1bNoMTNmUSJ6KK2o9K4Gb49hKVorE5itfl';
      const okRes = await fetch(`http://127.0.0.1:${port}/api/internal/permalink-seed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Seed-Token': 'super-secret-seed-token' },
        body: JSON.stringify({
          items: [
            {
              sourceId: 'tedx-neu',
              permalinkUrl: realUrl,
              creationTime: 1796909400,
              dateVn: '2026-12-10',
              albumPhotoFbids: ['1119600057780254', '1119600057780255', '1119600057780256', '1119600057780257', '1119600057780258'],
            },
            {
              sourceId: 'tedx-neu',
              permalinkUrl: 'https://evil.example.com/phish',
            },
          ],
        }),
      });
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.accepted).toBe(1);
      expect(okJson.upgradedUpdates).toBe(2);
      expect(okJson.shouldRebuildCollages).toBe(true);

      const updated = await service.getUpdates();
      expect(updated.posts[0].url).toBe(realUrl);
      expect(updated.ticker[0].href).toBe(realUrl);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
