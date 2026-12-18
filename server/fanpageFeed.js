import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const ALLOWED_SEED_SOURCES = new Set([
  'tedx-neu',
  'hsv-neu',
  'eec-neu',
  'tedx-hanoi',
  'tedx-ftu-hanoi',
]);
const CANONICAL_FB_POST_RE =
  /^https:\/\/(?:www\.)?facebook\.com\/(?:[^/?#]+\/posts\/(?:pfbid[A-Za-z0-9]+|\d+)\/?|reel\/\d+\/?|[^/?#]+\/videos\/\d+\/?|permalink\.php\?[^\s]*story_fbid=\d+)/i;

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf-8');
  const bufB = Buffer.from(String(b || ''), 'utf-8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isGenericFacebookPageUrl(url) {
  const raw = String(url || '').trim().toLowerCase();
  if (!raw.includes('facebook.com/')) return false;
  return !/\/(posts|reel|videos)\/|permalink\.php/i.test(raw);
}

function normalizeTitleFp(text) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^0-9a-z\u00c0-\u024f\u1e00-\u1eff]+/g, ' ')
    .trim();
}

function titlesRoughlyMatch(a, b) {
  const fa = normalizeTitleFp(a);
  const fb = normalizeTitleFp(b);
  if (!fa || !fb) return false;
  if (fa.slice(0, 18) === fb.slice(0, 18)) return true;
  const wa = new Set(fa.split(' ').filter((w) => w.length >= 3));
  const wb = fb.split(' ').filter((w) => w.length >= 3);
  if (wa.size < 2 || wb.length < 2) return false;
  let hits = 0;
  for (const w of wb) {
    if (wa.has(w)) hits += 1;
  }
  return hits >= 3;
}

async function readRequestBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

async function atomicWriteJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  await fs.writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  await fs.rename(tmpPath, filePath);
}

async function readJsonWithMtime(filePath) {
  const [raw, stat] = await Promise.all([fs.readFile(filePath, 'utf-8'), fs.stat(filePath)]);
  return { data: JSON.parse(raw), versionKey: `${stat.mtimeMs}:${stat.size}` };
}

function normalizeGraphPost(post, idx) {
  const message = String(post.message || '').trim();
  const firstLine = message.split(/\r?\n/).find((l) => l.trim()) || `Cập nhật #${idx + 1} từ TEDx NEU`;
  const title = firstLine.length > 88 ? `${firstLine.slice(0, 85).trim()}...` : firstLine;
  const summary = message.length > 180 ? `${message.slice(0, 177).trim()}...` : message || 'Xem chi tiết bài viết trên Fanpage chính thức của TEDx NEU.';
  return {
    id: String(post.id || `fb-${idx + 1}`),
    tag: 'Fanpage TEDx NEU',
    title,
    summary,
    image: post.full_picture || '/assets/images/aporia-banner.jpg',
    url: post.permalink_url || 'https://www.facebook.com/tedxneu',
    publishedAt: String(post.created_time || '').slice(0, 10),
  };
}

export function createFanpageFeedService(options = {}) {
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const updatesFilePath = options.updatesFilePath ?? path.resolve(process.cwd(), 'server/fanpageUpdates.json');
  const insightsFilePath = options.insightsFilePath ?? path.resolve(process.cwd(), 'server/fanpageInsights.json');
  const healthFilePath = options.healthFilePath ?? path.resolve(process.cwd(), 'reports/link_health.json');
  const seedFilePath = options.seedFilePath ?? path.resolve(process.cwd(), 'reports/permalink_seed.json');
  const postsDatasetPath = options.postsDatasetPath ?? path.resolve(process.cwd(), 'reports/tedxneu_fanpage_posts.json');
  const ecoCachePath = options.ecoCachePath ?? path.resolve(process.cwd(), 'reports/ecosystem_ticker_cache.json');
  const seedTokenPath = options.seedTokenPath ?? path.resolve(process.cwd(), 'server/.seed-token');
  const enableAutoRebuild = options.enableAutoRebuild ?? true;
  let cachedPayload = null;
  let cachedAt = 0;
  let cachedFallbackVersion = '';
  let cachedInsights = null;
  let cachedInsightsVersion = '';

  function normalizeLinkKey(rawUrl) {
    try {
      const u = new URL(String(rawUrl || '').trim());
      const params = [...u.searchParams.entries()].filter(
        ([k]) => !/^(utm_|fbclid|__cft__|__tn__)/i.test(k)
      );
      params.sort(([a], [b]) => a.localeCompare(b));
      const qs = new URLSearchParams(params).toString();
      return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}${qs ? `?${qs}` : ''}`;
    } catch {
      return String(rawUrl || '').trim();
    }
  }

  async function applyLinkHealth(payload) {
    if (!payload || typeof payload !== 'object') return payload;
    let links = null;
    try {
      const raw = await fs.readFile(healthFilePath, 'utf-8');
      links = JSON.parse(raw)?.links || null;
    } catch {
      return payload;
    }
    if (!links || typeof links !== 'object') return payload;
    const isUrlVisible = (url) => {
      if (!url) return true;
      const entry = links[normalizeLinkKey(url)] || links[String(url).trim()];
      return !entry || entry.visible !== false;
    };
    const posts = Array.isArray(payload.posts)
      ? payload.posts.filter(
          (p) => p && p.kind !== 'extended' && isUrlVisible(p?.url)
        )
      : [];
    const ticker = Array.isArray(payload.ticker) ? payload.ticker.filter((t) => isUrlVisible(t?.href)) : [];
    const extendedPosts = Array.isArray(payload.extendedPosts)
      ? payload.extendedPosts.filter((p) => isUrlVisible(p?.url))
      : undefined;
    return extendedPosts !== undefined
      ? { ...payload, posts, ticker, extendedPosts }
      : { ...payload, posts, ticker };
  }

  async function getUpdates() {
    const now = Date.now();
    const token = options.token ?? process.env.FB_PAGE_ACCESS_TOKEN;
    const pageId = options.pageId ?? process.env.FB_PAGE_ID ?? 'tedxneu';

    if (!token) {
      const { data: fallback, versionKey } = await readJsonWithMtime(updatesFilePath);
      if (cachedPayload && cachedPayload.source !== 'facebook-graph-api' && cachedFallbackVersion === versionKey) {
        return applyLinkHealth(cachedPayload);
      }
      cachedPayload = fallback;
      cachedFallbackVersion = versionKey;
      cachedAt = now;
      return applyLinkHealth(fallback);
    }

    if (cachedPayload && cachedPayload.source === 'facebook-graph-api' && now - cachedAt < ttlMs) {
      return applyLinkHealth(cachedPayload);
    }

    const { data: fallback } = await readJsonWithMtime(updatesFilePath);

    try {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/posts?fields=id,message,full_picture,created_time,permalink_url&limit=6&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`Graph API ${res.status}`);
      const json = await res.json();
      const rawPosts = Array.isArray(json?.data) ? json.data.filter((p) => p.message || p.full_picture) : [];
      if (rawPosts.length === 0) throw new Error('Empty Graph API feed');

      const posts = rawPosts.slice(0, 6).map(normalizeGraphPost);
      const ticker = posts.slice(0, 4).map((p, i) => ({
        id: `live-t-${i + 1}`,
        tag: 'MỚI',
        text: p.title,
        href: p.url,
      }));

      cachedPayload = {
        source: 'facebook-graph-api',
        pageUrl: fallback.pageUrl,
        updatedAt: new Date(now).toISOString(),
        ticker,
        posts,
      };
      cachedAt = now;
      return applyLinkHealth(cachedPayload);
    } catch {
      cachedPayload = fallback;
      cachedAt = now;
      return applyLinkHealth(fallback);
    }
  }

  async function getInsights() {
    const { data, versionKey } = await readJsonWithMtime(insightsFilePath);
    if (cachedInsights && cachedInsightsVersion === versionKey) {
      return cachedInsights;
    }
    cachedInsights = data;
    cachedInsightsVersion = versionKey;
    return data;
  }

  async function loadExpectedSeedToken() {
    const envTok = options.seedToken ?? process.env.PERMALINK_SEED_TOKEN;
    if (envTok && String(envTok).trim()) return String(envTok).trim();
    try {
      const raw = await fs.readFile(seedTokenPath, 'utf-8');
      return raw.trim();
    } catch {
      return '';
    }
  }

  async function applyPermalinkSeed(seedItems) {
    const nowIso = new Date().toISOString();
    let existing = { updatedAt: nowIso, items: [] };
    try {
      const parsed = JSON.parse(await fs.readFile(seedFilePath, 'utf-8'));
      if (parsed && Array.isArray(parsed.items)) existing = parsed;
    } catch {
      // Fresh seed file
    }

    const byKey = new Map();
    for (const it of existing.items) {
      if (it && it.sourceId && it.permalinkUrl) {
        byKey.set(`${it.sourceId}|${it.permalinkUrl}`, it);
      }
    }

    const sanitized = [];
    for (const raw of seedItems) {
      if (!raw || typeof raw !== 'object') continue;
      const sourceId = String(raw.sourceId || '').trim();
      const permalinkUrl = String(raw.permalinkUrl || '').trim();
      if (!ALLOWED_SEED_SOURCES.has(sourceId) || !CANONICAL_FB_POST_RE.test(permalinkUrl)) {
        continue;
      }
      const fbids = Array.isArray(raw.albumPhotoFbids)
        ? [...new Set(raw.albumPhotoFbids.map((x) => String(x || '').trim()).filter((x) => /^\d{10,20}$/.test(x)))].slice(0, 12)
        : [];
      const item = {
        sourceId,
        permalinkUrl,
        postId: /^\d{10,20}$/.test(String(raw.postId || '').trim()) ? String(raw.postId).trim() : '',
        creationTime: Number.isFinite(Number(raw.creationTime)) ? Math.trunc(Number(raw.creationTime)) : 0,
        dateVn: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.dateVn || '').trim()) ? String(raw.dateVn).trim() : '',
        titleHint: String(raw.titleHint || '').trim().slice(0, 200),
        albumPhotoFbids: fbids,
        attachmentCount: Number.isFinite(Number(raw.attachmentCount)) ? Math.max(0, Math.trunc(Number(raw.attachmentCount))) : fbids.length,
        seenAt: nowIso,
      };
      const key = `${sourceId}|${permalinkUrl}`;
      const prev = byKey.get(key);
      if (prev && prev.albumPhotoFbids?.length > item.albumPhotoFbids.length) {
        item.albumPhotoFbids = prev.albumPhotoFbids;
        item.attachmentCount = Math.max(item.attachmentCount, prev.attachmentCount || 0);
      }
      byKey.set(key, item);
      sanitized.push(item);
    }

    if (sanitized.length === 0) {
      return { accepted: 0, upgradedUpdates: 0, shouldRebuildCollages: false };
    }

    const mergedItems = [...byKey.values()]
      .sort((a, b) => (b.creationTime || 0) - (a.creationTime || 0) || String(b.dateVn || '').localeCompare(String(a.dateVn || '')))
      .slice(0, 120);
    await atomicWriteJson(seedFilePath, { updatedAt: nowIso, items: mergedItems });

    let upgradedUpdates = 0;
    let shouldRebuildCollages = false;
    const tedxSeeds = sanitized.filter((s) => s.sourceId === 'tedx-neu');
    const ecoSeedBySource = new Map();
    for (const s of sanitized) {
      if (s.sourceId !== 'tedx-neu' && !ecoSeedBySource.has(s.sourceId)) {
        ecoSeedBySource.set(s.sourceId, s);
      }
    }

    // 1. Immediately upgrade server/fanpageUpdates.json (posts + ticker)
    try {
      const updatesData = JSON.parse(await fs.readFile(updatesFilePath, 'utf-8'));
      let dirty = false;
      if (Array.isArray(updatesData.posts)) {
        for (const post of updatesData.posts) {
          if (!post || !isGenericFacebookPageUrl(post.url)) continue;
          const match = tedxSeeds.find(
            (s) => s.titleHint && titlesRoughlyMatch(post.title, s.titleHint)
          );
          if (match) {
            post.url = match.permalinkUrl;
            upgradedUpdates += 1;
            dirty = true;
            if (match.albumPhotoFbids.length >= 5) shouldRebuildCollages = true;
          }
        }
      }
      if (Array.isArray(updatesData.ticker)) {
        for (const t of updatesData.ticker) {
          if (!t || !isGenericFacebookPageUrl(t.href)) continue;
          if (t.sourceId === 'tedx-neu') {
            const match = tedxSeeds.find(
              (s) => s.titleHint && titlesRoughlyMatch(t.text, s.titleHint)
            );
            if (match) {
              t.href = match.permalinkUrl;
              upgradedUpdates += 1;
              dirty = true;
            }
          } else if (ecoSeedBySource.has(t.sourceId)) {
            const ecoSeed = ecoSeedBySource.get(t.sourceId);
            if (!ecoSeed.dateVn || !t.publishedAt || ecoSeed.dateVn === t.publishedAt) {
              t.href = ecoSeed.permalinkUrl;
              upgradedUpdates += 1;
              dirty = true;
            }
          }
        }
      }
      if (dirty) {
        await atomicWriteJson(updatesFilePath, updatesData);
        cachedPayload = null;
        cachedFallbackVersion = '';
      }
    } catch {
      // Ignore if updatesFilePath is not present yet
    }

    // Check if any incoming tedx-neu seed has 5+ albumPhotoFbids to trigger collage upgrade
    if (tedxSeeds.some((s) => s.albumPhotoFbids.length >= 5)) {
      shouldRebuildCollages = true;
    }

    // 2. Also upgrade reports/tedxneu_fanpage_posts.json and reports/ecosystem_ticker_cache.json
    try {
      const ds = JSON.parse(await fs.readFile(postsDatasetPath, 'utf-8'));
      let dsDirty = false;
      for (const p of ds.posts || []) {
        const match = tedxSeeds.find(
          (s) =>
            (s.creationTime && p.creation_time && Math.abs(Number(p.creation_time) - s.creationTime) <= 180) ||
            (s.dateVn && p.date_vn === s.dateVn && (!s.titleHint || titlesRoughlyMatch(p.message, s.titleHint)))
        );
        if (!match) continue;
        if (isGenericFacebookPageUrl(p.permalink_url)) {
          p.permalink_url = match.permalinkUrl;
          dsDirty = true;
        }
        if (
          p.media_type === 'Album' &&
          Number(p.attachment_count || 1) >= 2 &&
          match.albumPhotoFbids.length > (p.album_photo_fbids?.length || 0)
        ) {
          p.album_photo_fbids = match.albumPhotoFbids;
          dsDirty = true;
        }
      }
      if (dsDirty) await atomicWriteJson(postsDatasetPath, ds);
    } catch {
      // Optional file
    }

    try {
      const eco = JSON.parse(await fs.readFile(ecoCachePath, 'utf-8'));
      let ecoDirty = false;
      for (const it of eco.items || []) {
        if (ecoSeedBySource.has(it.sourceId) && isGenericFacebookPageUrl(it.href)) {
          const ecoSeed = ecoSeedBySource.get(it.sourceId);
          if (!ecoSeed.dateVn || !it.publishedAt || ecoSeed.dateVn === it.publishedAt) {
            it.href = ecoSeed.permalinkUrl;
            ecoDirty = true;
          }
        }
      }
      if (ecoDirty) await atomicWriteJson(ecoCachePath, eco);
    } catch {
      // Optional file
    }

    if (shouldRebuildCollages && enableAutoRebuild && process.platform === 'linux') {
      try {
        const child = spawn(
          '/usr/bin/flock',
          [
            '-n',
            '/tmp/tedxneu-feed.lock',
            '/opt/tedxneu-venv/bin/python',
            path.resolve(process.cwd(), 'scripts/sync_latest_feed.py'),
          ],
          { cwd: process.cwd(), detached: true, stdio: 'ignore' }
        );
        child.unref();
      } catch {
        // Non-fatal if background rebuild cannot spawn
      }
    }

    return { accepted: sanitized.length, upgradedUpdates, shouldRebuildCollages };
  }

  return {
    getUpdates,
    getInsights,
    applyPermalinkSeed,
    async handleRequest(req, res) {
      const rawUrl = req.url || '/';
      const pathname = rawUrl.split('?')[0];

      if (pathname === '/api/internal/permalink-seed') {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return true;
        }
        const expected = await loadExpectedSeedToken();
        if (!expected) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Seed token not configured' }));
          return true;
        }
        const provided = String(req.headers['x-seed-token'] || '').trim();
        if (!timingSafeEquals(provided, expected)) {
          res.statusCode = 401;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Unauthorized' }));
          return true;
        }
        try {
          const rawBody = await readRequestBody(req);
          const parsed = JSON.parse(rawBody || '{}');
          const items = Array.isArray(parsed?.items) ? parsed.items : [];
          const result = await applyPermalinkSeed(items);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (err) {
          res.statusCode = err?.statusCode || 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Invalid seed payload' }));
        }
        return true;
      }

      if (pathname !== '/api/fanpage-updates' && pathname !== '/api/fanpage-insights') {
        return false;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return false;

      const data = pathname === '/api/fanpage-insights' ? await getInsights() : await getUpdates();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      res.end(JSON.stringify(data));
      return true;
    },
  };
}
