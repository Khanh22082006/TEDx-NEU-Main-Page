#!/usr/bin/env python3
"""
Extended news sync + 15-minute link health check for the TEDx NEU landing page.

- Pulls extended items (RSS / web / Facebook Page Plugin) from the hand-curated list in
  `config/extended_news_sources.json`, filtered by topic keywords, max N per source, max age.
- Verifies every URL that can be displayed (extended + ecosystem + official posts) and keeps a
  persistent health state in `reports/link_health.json`:
    ok      -> failCount = 0, visible
    fail    -> failCount += 1, hidden once failCount >= HIDE_AFTER_FAILS (2 consecutive failures)
    unknown -> state unchanged (e.g. Facebook login wall / datacenter block)
- Writes `reports/extended_news_cache.json` consumed by `sync_latest_feed.py`.
"""
from __future__ import annotations

import datetime as dt
import email.utils
import html
import json
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

CONFIG_PATH = ROOT / "config" / "extended_news_sources.json"
CACHE_PATH = ROOT / "reports" / "extended_news_cache.json"
HEALTH_PATH = ROOT / "reports" / "link_health.json"

VN_TZ = dt.timezone(dt.timedelta(hours=7))
HIDE_AFTER_FAILS = 2
HTTP_TIMEOUT = 8
MAX_LINKS_PER_RUN = 80
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
BAD_FINAL_URL_PAT = re.compile(r"/(login|checkpoint|recover|404|not-?found|error)(/|\?|$)", re.I)
FB_HOST_PAT = re.compile(r"(^|\.)(facebook\.com|fb\.com|fb\.watch)$", re.I)


# --------------------------------------------------------------------------- text helpers
_PROTECTED_TOKEN_PAT = re.compile(
    r"(https?://\S+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})",
    re.I,
)


def normalize_tedx(text: str) -> str:
    """TEDx always keeps a lowercase x followed by one space before the next word (leaving URLs/emails intact)."""
    raw = str(text or "")
    parts = _PROTECTED_TOKEN_PAT.split(raw)
    out_parts: list[str] = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out_parts.append(part)
        else:
            seg = re.sub(r"\bTED\s?x\s?(?=[A-Za-zÀ-ỹ0-9])", "TEDx ", part, flags=re.I)
            seg = re.sub(r"\bTEDX\b", "TEDx", seg)
            out_parts.append(seg)
    return re.sub(r"[ \t]{2,}", " ", "".join(out_parts)).strip()


def _fold(text: str) -> str:
    norm = unicodedata.normalize("NFD", str(text or "").lower().replace("đ", "d"))
    return "".join(c for c in norm if unicodedata.category(c) != "Mn")


def matches_keywords(text: str, keywords: list[str]) -> bool:
    hay = _fold(text)
    hay_compact = hay.replace(" ", "")
    for kw in keywords:
        k = _fold(kw)
        if not k:
            continue
        if len(k) <= 3:
            if re.search(rf"\b{re.escape(k)}\b", hay):
                return True
        elif k in hay or k.replace(" ", "") in hay_compact:
            return True
    return False


def _strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", html.unescape(str(raw or "")))
    return re.sub(r"\s+", " ", text).strip()


def _trim(text: str, limit: int) -> str:
    clean = re.sub(r"\s+", " ", str(text or "")).strip().rstrip(".")
    if len(clean) <= limit:
        return clean
    cut = clean[:limit].rsplit(" ", 1)[0].strip(" ,;:-.")
    return cut or clean[:limit].strip(" ,;:-.")


def canonical_url(url: str) -> str:
    p = urllib.parse.urlsplit(str(url or "").strip())
    q = [(k, v) for k, v in urllib.parse.parse_qsl(p.query) if not k.lower().startswith(("utm_", "fbclid", "__cft__", "__tn__"))]
    return urllib.parse.urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path.rstrip("/"), urllib.parse.urlencode(q), ""))


# --------------------------------------------------------------------------- fetchers
def _http_get(url: str, timeout: int = HTTP_TIMEOUT, max_bytes: int = 4_000_000) -> tuple[int, str, bytes]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.geturl(), resp.read(max_bytes)


def _parse_date_vn(raw_date: str) -> str:
    txt = str(raw_date or "").strip()
    if not txt:
        return ""
    norm = re.sub(r"\b(?:GMT|UTC)\s*([+-])(\d{1,2})(?::?(\d{2}))?\b", lambda m: f"{m.group(1)}{int(m.group(2)):02d}{m.group(3) or '00'}", txt, flags=re.I)
    norm = re.sub(r"\bICT\b", "+0700", norm, flags=re.I)
    for candidate in (norm, txt):
        try:
            parsed = email.utils.parsedate_to_datetime(candidate)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=VN_TZ)
            return parsed.astimezone(VN_TZ).strftime("%Y-%m-%d")
        except Exception:
            pass
    try:
        iso = norm.replace("Z", "+00:00")
        parsed = dt.datetime.fromisoformat(iso)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=VN_TZ)
        return parsed.astimezone(VN_TZ).strftime("%Y-%m-%d")
    except Exception:
        m = re.search(r"(\d{4}-\d{2}-\d{2})", txt)
        return m.group(1) if m else ""


def parse_rss(xml_bytes: bytes) -> list[dict[str, Any]]:
    root = ET.fromstring(xml_bytes)
    items: list[dict[str, Any]] = []
    for it in root.iter("item"):
        title = _strip_html((it.findtext("title") or ""))
        link = (it.findtext("link") or "").strip()
        desc = _strip_html(it.findtext("description") or "")
        pub = it.findtext("pubDate") or ""
        date_vn = _parse_date_vn(pub)
        if title and link:
            if link.startswith("http://ted.com/"):
                link = "https://www.ted.com/" + link[len("http://ted.com/"):]
            items.append({"title": title, "summary": desc, "url": link, "publishedAt": date_vn})
    if not items:
        for entry in root.iter():
            if not str(entry.tag).endswith("entry"):
                continue
            title = ""
            link = ""
            desc = ""
            pub = ""
            for child in entry:
                tag = str(child.tag).rsplit("}", 1)[-1]
                if tag == "title":
                    title = _strip_html(child.text or "")
                elif tag == "link":
                    href = (child.attrib.get("href") or child.text or "").strip()
                    if href and not link:
                        link = href
                elif tag in ("summary", "content") and not desc:
                    desc = _strip_html(child.text or "")
                elif tag in ("published", "updated") and not pub:
                    pub = (child.text or "").strip()
            if title and link:
                items.append({"title": title, "summary": desc, "url": link, "publishedAt": _parse_date_vn(pub)})
    return items


def fetch_source_items(src: dict[str, Any]) -> list[dict[str, Any]]:
    kind = src.get("type")
    if kind == "rss":
        max_bytes = int(src.get("maxBytes") or 4_000_000)
        _, _, body = _http_get(src["url"], timeout=15, max_bytes=max_bytes)
        return parse_rss(body)
    if kind == "facebook":
        from fb_page_plugin_parser import fetch_page_plugin_posts

        out = []
        for p in fetch_page_plugin_posts(src["url"]):
            msg = str(p.get("message") or "").strip()
            first = next((ln.strip() for ln in msg.splitlines() if ln.strip()), "")
            out.append(
                {
                    "title": first or src["name"]["vi"],
                    "summary": msg,
                    "url": p.get("permalink_url") or src["url"],
                    "publishedAt": p.get("date_vn") or "",
                }
            )
        return out
    return []


# --------------------------------------------------------------------------- selection
def select_items(
    raw_items: list[dict[str, Any]],
    src: dict[str, Any],
    cfg: dict[str, Any],
    today: dt.date,
) -> list[dict[str, Any]]:
    max_items = int(src.get("maxItems") or cfg.get("maxItemsPerSource") or 3)
    max_age = int(cfg.get("maxAgeDays") or 60)
    keywords = list(cfg.get("keywords") or [])
    chosen: list[dict[str, Any]] = []
    seen: set[str] = set()
    for it in sorted(raw_items, key=lambda x: x.get("publishedAt") or "", reverse=True):
        pub = it.get("publishedAt") or ""
        try:
            age = (today - dt.date.fromisoformat(pub)).days
        except Exception:
            continue
        if age < 0 or age > max_age:
            continue
        text = f"{it['title']} {it['summary']}"
        if src.get("requireKeywords", True) and not matches_keywords(text, keywords):
            continue
        key = canonical_url(it["url"])
        src_root_key = canonical_url(src.get("url") or "")
        title_key = _fold(it["title"])[:60]
        is_fb_page_root = src.get("type") == "facebook" and key == src_root_key
        if (not is_fb_page_root and key in seen) or title_key in seen:
            continue
        if not is_fb_page_root:
            seen.add(key)
        seen.add(title_key)
        title = normalize_tedx(_trim(it["title"], 88))
        summary = normalize_tedx(_trim(it["summary"], 180)) or title
        chosen.append(
            {
                "id": f"ext-{src['sourceId']}-{len(chosen) + 1}",
                "sourceId": src["sourceId"],
                "kind": "extended",
                "tag": src["tag"],
                "tagEn": src["tag"],
                "sourceName": src["name"],
                "title": title,
                "titleEn": title,
                "summary": summary,
                "summaryEn": summary,
                "href": it["url"],
                "publishedAt": pub,
            }
        )
        if len(chosen) >= max_items:
            break
    return chosen


# --------------------------------------------------------------------------- link health
def classify_response(status: int, final_url: str, body: bytes, is_facebook: bool) -> str:
    """Return 'ok' | 'fail' | 'unknown' for a completed HTTP response."""
    if is_facebook:
        # Facebook frequently returns 200 on a login wall from datacenter IPs: never conclude "dead" from it.
        if status >= 500 or BAD_FINAL_URL_PAT.search(urllib.parse.urlsplit(final_url).path or ""):
            return "unknown"
        if status == 404:
            return "fail"
        return "ok" if status == 200 and len(body) > 2000 and b"og:title" in body else "unknown"
    if status >= 400:
        return "fail"
    if BAD_FINAL_URL_PAT.search(urllib.parse.urlsplit(final_url).path or ""):
        return "fail"
    if len(body.strip()) < 200:
        return "fail"
    return "ok"


def check_url(url: str, fetcher: Callable[..., tuple[int, str, bytes]] = _http_get) -> str:
    host = urllib.parse.urlsplit(url).hostname or ""
    is_fb = bool(FB_HOST_PAT.search(host))
    try:
        status, final_url, body = fetcher(url, timeout=HTTP_TIMEOUT, max_bytes=200_000)
    except urllib.error.HTTPError as exc:
        if is_fb:
            return "fail" if exc.code == 404 else "unknown"
        return "fail"
    except Exception:
        return "unknown" if is_fb else "fail"
    return classify_response(status, final_url, body, is_fb)


def update_health(prev: dict[str, Any] | None, result: str, now_iso: str) -> dict[str, Any]:
    prev = prev or {}
    fail_count = int(prev.get("failCount") or 0)
    last_ok = prev.get("lastOkAt")
    if result == "ok":
        fail_count = 0
        last_ok = now_iso
    elif result == "fail":
        fail_count += 1
    return {
        "status": result,
        "failCount": fail_count,
        "visible": fail_count < HIDE_AFTER_FAILS,
        "lastCheckedAt": now_iso,
        "lastOkAt": last_ok,
    }


def load_health(path: Path = HEALTH_PATH) -> dict[str, dict[str, Any]]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data.get("links", {}) if isinstance(data, dict) else {}
    except Exception:
        return {}


def run_link_checks(
    urls: list[str],
    health: dict[str, dict[str, Any]],
    now_iso: str,
    checker: Callable[[str], str] = check_url,
) -> dict[str, dict[str, Any]]:
    unique = []
    for u in urls:
        if u and u.startswith("http") and canonical_url(u) not in {canonical_url(x) for x in unique}:
            unique.append(u)
    unique = unique[:MAX_LINKS_PER_RUN]
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(checker, unique))
    new_health = dict(health)
    for u, res in zip(unique, results):
        key = canonical_url(u)
        new_health[key] = update_health(health.get(key), res, now_iso)
    return new_health


def is_visible(url: str, health: dict[str, dict[str, Any]]) -> bool:
    entry = health.get(canonical_url(url))
    return True if entry is None else bool(entry.get("visible", True))


def extended_cap(official_count: int, share: float) -> int:
    """Max extended items so that extended <= share of the combined total."""
    if share <= 0 or official_count <= 0:
        return 0
    return int(share / (1 - share) * official_count + 1e-9)


def interleave_by_source(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Round-robin items across sources (newest per source first) so no single source dominates."""
    buckets: dict[str, list[dict[str, Any]]] = {}
    for it in sorted(items, key=lambda x: str(x.get("publishedAt") or ""), reverse=True):
        sid = str(it.get("sourceId") or it.get("tag") or "other")
        buckets.setdefault(sid, []).append(it)
    ordered_sources = sorted(
        buckets.keys(),
        key=lambda sid: str(buckets[sid][0].get("publishedAt") or ""),
        reverse=True,
    )
    out: list[dict[str, Any]] = []
    depth = 0
    while True:
        added = False
        for sid in ordered_sources:
            if depth < len(buckets[sid]):
                out.append(buckets[sid][depth])
                added = True
        if not added:
            break
        depth += 1
    return out


# --------------------------------------------------------------------------- orchestration
def collect_displayed_urls() -> list[str]:
    urls: list[str] = []
    for path in (ROOT / "server" / "fanpageUpdates.json", ROOT / "reports" / "ecosystem_ticker_cache.json"):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        for key in ("ticker", "posts", "items"):
            for it in data.get(key) or []:
                u = it.get("href") or it.get("url")
                if u:
                    urls.append(u)
    return urls


def main() -> None:
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    now = dt.datetime.now(VN_TZ)
    today = now.date()
    now_iso = now.isoformat(timespec="seconds")

    prev_by_source: dict[str, list[dict[str, Any]]] = {}
    if CACHE_PATH.exists():
        try:
            prev_data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
            max_age = int(cfg.get("maxAgeDays") or 60)
            for it in prev_data.get("items", []):
                pub = str(it.get("publishedAt") or "")
                try:
                    age = (today - dt.date.fromisoformat(pub)).days
                except Exception:
                    continue
                if 0 <= age <= max_age and it.get("sourceId"):
                    prev_by_source.setdefault(str(it["sourceId"]), []).append(it)
        except Exception:
            pass

    items: list[dict[str, Any]] = []
    for src in cfg.get("sources", []):
        sid = str(src.get("sourceId") or "")
        try:
            raw = fetch_source_items(src)
            picked = select_items(raw, src, cfg, today)
            print(f"[extended] {sid}: {len(raw)} fetched, {len(picked)} kept")
            if picked:
                items.extend(picked)
            elif sid in prev_by_source:
                items.extend(prev_by_source[sid][: int(src.get("maxItems") or cfg.get("maxItemsPerSource") or 3)])
                print(f"[extended] {sid}: retained {len(prev_by_source[sid])} cached item(s)")
        except Exception as exc:
            print(f"[extended][warn] {sid} skipped: {exc}")
            if sid in prev_by_source:
                items.extend(prev_by_source[sid][: int(src.get("maxItems") or cfg.get("maxItemsPerSource") or 3)])
                print(f"[extended] {sid}: retained cached items after error")

    items = interleave_by_source(items)

    health = load_health()
    urls = [it["href"] for it in items] + collect_displayed_urls()
    health = run_link_checks(urls, health, now_iso)

    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(
        json.dumps({"updatedAt": now_iso, "items": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    HEALTH_PATH.write_text(
        json.dumps({"updatedAt": now_iso, "links": health}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    hidden = [u for u, h in health.items() if not h.get("visible", True)]
    print(f"[extended] {len(items)} items; {len(health)} links tracked; {len(hidden)} hidden")


if __name__ == "__main__":
    main()
