#!/usr/bin/env python3
"""
Ecosystem Ticker Sync for TEDx NEU Landing Page.
Fetches the latest public posts from partner & TEDx ecosystem Fanpages:
  - EEC-NEU (Economic English Club, NEU): https://www.facebook.com/NEU.EEC
  - Hoi Sinh Vien NEU: https://www.facebook.com/HoiSinhVienNeu
  - TEDxHanoi: https://www.facebook.com/tedxhanoi
  - TEDxFTU Hanoi: https://www.facebook.com/tedxftuhanoi
Falls back cleanly to verified official ecosystem entries if any page is rate-limited,
and appends TED / TEDx Global links. Exports `reports/ecosystem_ticker_cache.json`.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from fb_page_plugin_parser import fetch_page_plugin_posts  # noqa: E402
from text_spellfix import fix_vietnamese_spelling  # noqa: E402
from scrape_tedxneu_fb import (  # noqa: E402
    bootstrap_session,
    extract_dom_post_permalinks,
    extract_page_info,
    extract_ssr_meta_and_stories,
    fetch_graphql_page,
    find_stories_recursive,
    normalize_story,
    parse_ndjson,
)

VN_TZ = dt.timezone(dt.timedelta(hours=7))
CACHE_PATH = ROOT / "reports" / "ecosystem_ticker_cache.json"

ECOSYSTEM_SOURCES: list[dict[str, Any]] = [
    {
        "sourceId": "eec-neu",
        "name": {"vi": "EEC-NEU (Economic English Club)", "en": "EEC-NEU (Economic English Club)"},
        "role": {"vi": "CLB Tiếng Anh Kinh tế • NEU", "en": "Academic English Club • NEU"},
        "tag": {"vi": "EEC-NEU", "en": "EEC-NEU"},
        "url": "https://www.facebook.com/NEU.EEC",
        "fallbackText": {
            "vi": "EEC-NEU || CLB Tiếng Anh Kinh tế (Economic English Club) — cộng đồng học thuật & cuộc thi ECONOVA tại NEU.",
            "en": "EEC-NEU || Economic English Club at NEU — academic English community & ECONOVA competition.",
        },
    },
    {
        "sourceId": "hsv-neu",
        "name": {"vi": "Hội Sinh viên NEU", "en": "NEU Student Union"},
        "role": {"vi": "Đơn vị bảo trợ & đồng hành từ 2022", "en": "Host & Companion since 2022"},
        "tag": {"vi": "HSV NEU", "en": "HSV NEU"},
        "url": "https://www.facebook.com/HoiSinhVienNeu",
        "fallbackText": {
            "vi": "HSV NEU || Hội Sinh viên Đại học Kinh tế Quốc dân — đơn vị đồng hành & bảo trợ phong trào sinh viên NEU.",
            "en": "HSV NEU || National Economics University Student Union — companion & host of NEU student initiatives.",
        },
    },
    {
        "sourceId": "tedx-hanoi",
        "name": {"vi": "TEDx Hanoi", "en": "TEDx Hanoi"},
        "role": {"vi": "Cộng đồng TEDx tại Hà Nội", "en": "TEDx Chapter in Hanoi"},
        "tag": {"vi": "TEDx Hanoi", "en": "TEDx Hanoi"},
        "url": "https://www.facebook.com/tedxhanoi",
        "fallbackText": {
            "vi": "TEDx Hanoi || Diễn đàn lan tỏa ý tưởng sáng tạo & kết nối cộng đồng TEDx tại Thủ đô.",
            "en": "TEDx Hanoi || Independent TEDx forum spreading ideas worth sharing across Hanoi.",
        },
    },
    {
        "sourceId": "tedx-ftu-hanoi",
        "name": {"vi": "TEDx FTU Hanoi", "en": "TEDx FTU Hanoi"},
        "role": {"vi": "CLB TEDx ĐH Ngoại thương", "en": "TEDx Chapter at FTU Hanoi"},
        "tag": {"vi": "TEDx FTU", "en": "TEDx FTU"},
        "url": "https://www.facebook.com/tedxftuhanoi",
        "fallbackText": {
            "vi": "TEDx FTU || Mạng lưới TEDx khối trường Đại học tại Hà Nội — kết nối ý tưởng trẻ.",
            "en": "TEDx FTU || University TEDx network in Hanoi — connecting youth-driven ideas.",
        },
    },
]

GLOBAL_TEDX_ITEMS: list[dict[str, Any]] = [
    {
        "id": "eco-tedx-global",
        "sourceId": "tedx-global",
        "tag": "TEDx GLOBAL",
        "tagEn": "TEDx GLOBAL",
        "text": "TEDx Program || Khám phá mạng lưới hơn 3.000 sự kiện TEDx độc lập lan tỏa 'Ideas change everything' toàn cầu.",
        "textEn": "TEDx Program || Explore the global network of 3,000+ independent TEDx events spreading ideas worldwide.",
        "href": "https://www.ted.com/about/programs-initiatives/tedx-program",
        "publishedAt": "",
    },
]

_PROTECTED_TOKEN_PAT = re.compile(
    r"(https?://\S+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})",
    re.I,
)


def _normalize_tedx_casing(text: str) -> str:
    norm = unicodedata.normalize("NFKC", str(text or ""))
    parts = _PROTECTED_TOKEN_PAT.split(norm)
    out_parts: list[str] = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out_parts.append(part)
        else:
            seg = re.sub(r"\bTED\s?x\s?(?=[A-Za-zÀ-ỹ0-9])", "TEDx ", part, flags=re.I)
            seg = re.sub(r"\bTEDX\b", "TEDx", seg)
            seg = re.sub(r"\bAporia\b", "APORIA", seg)
            out_parts.append(seg)
    return fix_vietnamese_spelling("".join(out_parts), preserve_newlines=True)


def _trim_clean_words(text: str, limit: int) -> str:
    clean = re.sub(r"\s+", " ", str(text or "")).strip(" ,;:-•|.")
    if len(clean) <= limit:
        return clean
    cut = clean[:limit].rsplit(" ", 1)[0].strip(" ,;:-•|.")
    return cut or clean[:limit].strip(" ,;:-•|.")


def _clean_complete_headline(raw_line: str, max_len: int = 72) -> str:
    clean = re.sub(r"^[|\-•📌✨🏆🔥⏳❣️🌿🎗️🌐\s]+", "", str(raw_line or "")).strip()
    if len(clean) <= max_len:
        return clean
    for sep in (" — ", " - ", " | ", ": "):
        if sep in clean:
            head = clean.split(sep, 1)[0].strip()
            if 16 <= len(head) <= max_len:
                return head
    return _trim_clean_words(clean, max_len)


NOISE_LINE_PAT = re.compile(
    r"^(?:[\(\[]?\s*(?:english|vietnamese)\s+caption(?:\s+below)?\s*[\)\]]?|"
    r"thông\s+tin\s+chi\s+tiết(?:\s+liên\s+hệ)?.*|"
    r"mọi\s+thông\s+tin\s+chi\s+tiết.*|"
    r"liên\s+hệ(?:\s+tại)?.*|"
    r"(?:facebook|instagram|tiktok|email|e-mail|fanpage|hotline|sđt|website|link)\s*[:/-].*|"
    r"xem\s+chi\s+tiết.*|đăng\s+ký\s+ngay.*|"
    r"[_\-=*~•.\s]+)$",
    re.I,
)


def _extract_time_phrase(text: str) -> str:
    m_time = re.search(
        r"(\d{1,2}h\d{0,2}\s*[-–]\s*\d{1,2}h\d{0,2}(?:\s*,?\s*(?:ngày\s*)?\d{1,2}/\d{1,2}(?:/\d{2,4})?)?)",
        text,
        re.I,
    )
    if m_time:
        return re.sub(r"\s+", " ", m_time.group(1)).strip(" ,.")
    m_date = re.search(r"(?:ngày\s+)?(\d{1,2}/\d{1,2}(?:/\d{2,4})?)", text, re.I)
    if m_date:
        return m_date.group(1)
    return ""


def _extract_venue_phrase(text: str) -> str:
    m_venue = re.search(
        r"(?:tại|địa\s+điểm\s*:?)\s+([^.;!\n]{6,48}?(?:Hầm\s*B1|NEU|Hà\s*Nội|Cầu\s*Giấy|Hội\s*trường[^,.;!\n]*|B101-102[^,.;!\n]*))",
        text,
        re.I,
    )
    if m_venue:
        v = re.sub(r"\s+", " ", m_venue.group(1)).strip(" ,.;:-")
        # Remove trailing "triển lãm ..." if attached
        v = re.split(r"\s+(?:triển\s+lãm|của\s+TEDx)", v, flags=re.I)[0].strip(" ,.;:-")
        if 4 <= len(v) <= 45:
            return v
    return ""


def summarize_post_for_ticker(
    prefix: str, raw_message: str, date_vn: str = "", max_len: int = 148
) -> str:
    """Build a semantic, noise-free ticker line (headline + time/venue + core meaning)."""
    norm = _normalize_tedx_casing(raw_message)
    raw_lines = [re.sub(r"\s+", " ", ln).strip() for ln in norm.splitlines() if ln.strip()]
    if not raw_lines:
        return prefix

    # Drop English-translation tail once a dedicated "(English caption)" separator is reached
    lines: list[str] = []
    for ln in raw_lines:
        if re.match(r"^[\(\[]?\s*english\s+caption(?:\s+below)?\s*[\)\]]?$", ln, re.I):
            if len(lines) >= 2:
                break
            continue
        lines.append(ln)
    if not lines:
        lines = raw_lines

    title_idx = 0
    if len(lines) > 1 and re.fullmatch(r"[\[\(]?(?:HTTT|MEDIA\s+SUPPORT)[\]\)]?", lines[0], re.I):
        title_idx = 1
    headline = _clean_complete_headline(lines[title_idx], 105)

    body_lines = []
    for ln in lines[title_idx + 1 :]:
        clean_ln = re.sub(r"^[📌📍⏰🗓️📅✨🔥💡🎯👉▶►•\-_\s]+", "", ln).strip(" _-•|")
        if not clean_ln or clean_ln.startswith("#") or clean_ln.startswith("http"):
            continue
        if re.match(r"^\d+[.)]\s*", clean_ln):
            continue
        if NOISE_LINE_PAT.match(clean_ln):
            continue
        if len(re.sub(r"[\W_]+", "", clean_ln)) < 6:
            continue
        body_lines.append(clean_ln)

    # Avoid redundant org prefix like "EEC-NEU || EEC || ..."
    cleaned_headline = headline
    prefix_token = prefix.split("-")[0].strip().lower()
    if prefix_token and re.match(rf"^{re.escape(prefix_token)}\s*\|\|\s*", cleaned_headline, re.I):
        cleaned_headline = re.sub(
            rf"^{re.escape(prefix_token)}\s*\|\|\s*", "", cleaned_headline, flags=re.I
        ).strip()
    base = cleaned_headline if prefix.lower() in cleaned_headline.lower() else f"{prefix} || {cleaned_headline}"
    base_low = base.lower()

    def is_redundant(phrase: str) -> bool:
        p_low = re.sub(r"\s+", " ", phrase).strip().lower()
        if not p_low or p_low in base_low or NOISE_LINE_PAT.match(p_low):
            return True
        p_words = set(re.findall(r"[a-zà-ỹ0-9]+", p_low))
        b_words = set(re.findall(r"[a-zà-ỹ0-9]+", base_low))
        return bool(p_words and p_words.issubset(b_words))

    joined_body = " ".join(body_lines[:5])
    date_short = ""
    if date_vn:
        parts = date_vn.split("-")
        if len(parts) == 3:
            date_short = f"{parts[2]}/{parts[1]}"

    time_cue = _extract_time_phrase(joined_body)
    venue_cue = _extract_venue_phrase(joined_body)
    highlight = ""

    for ln in body_lines:
        first_sent = re.split(r"(?<=[.!?;])\s+", ln)[0].strip(" ,;:-•_")
        # Skip if it's purely the time/venue sentence already captured or contact/email/social footer
        if is_redundant(first_sent) or re.search(
            r"hotline|sđt|\(\+84\)|tel\s*:|email\s*:|fanpage\s*:|tiktok\s*:|instagram\s*:|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+",
            first_sent,
            re.I,
        ):
            continue
        if 12 <= len(first_sent) <= 64 and not re.search(r"https?://", first_sent):
            highlight = first_sent
            break

    details: list[str] = []
    if time_cue and time_cue not in base:
        details.append(time_cue)
    elif date_short and date_short not in base:
        details.append(date_short)
    if venue_cue and not is_redundant(venue_cue):
        details.append(venue_cue)
    if highlight and len(details) < 2:
        details.append(highlight)

    for k in (2, 1):
        candidate = f"{base} — {' • '.join(details[:k])}" if details[:k] else base
        if len(candidate) <= max_len:
            return fix_vietnamese_spelling(candidate)
    return fix_vietnamese_spelling(base)


def clean_ecosystem_headline(raw: str, max_len: int = 105) -> str:
    norm = _normalize_tedx_casing(raw)
    lines = [ln.strip() for ln in norm.splitlines() if ln.strip()]
    if not lines:
        return ""
    first = lines[0]
    if len(first) <= 24 and len(lines) > 1:
        first = f"{first} {lines[1]}"
    if len(first) > max_len:
        return first[: max_len - 3].rstrip(" ,;:-") + "..."
    return first


HTTT_OR_MEDIA_SUPPORT_PAT = re.compile(
    r"\[?\bHTTT\b\]?|\[?\bMEDIA\s+SUPPORT\b\]?|hỗ\s+trợ\s+truyền\s+thông",
    re.I,
)


def is_partner_crosspost(raw_message: str, source_id: str = "") -> bool:
    norm = _normalize_tedx_casing(raw_message)
    first_lines = "\n".join(norm.splitlines()[:3])
    if HTTT_OR_MEDIA_SUPPORT_PAT.search(first_lines):
        return True
    # Avoid double-promoting TEDx NEU's own posts via EEC-NEU or HSV NEU
    if source_id in ("eec-neu", "hsv-neu") and re.search(r"^\s*(?:[\[\(]?TEDx\s*NEU)", norm, re.I):
        return True
    return False


def fetch_latest_story_for_source(page, src: dict[str, Any]) -> dict[str, Any] | None:
    sid = src["sourceId"]
    base_params: dict[str, str] | None = None
    base_vars: dict[str, Any] | None = None
    ssr_stories: dict[str, dict[str, Any]] = {}
    dom_links: list[dict[str, str]] = []
    if page is not None:
        try:
            _, ssr_stories, base_params, base_vars = bootstrap_session(page, src["url"])
            dom_links = extract_dom_post_permalinks(page, src["url"])
        except Exception:
            try:
                dom_links = extract_dom_post_permalinks(page, src["url"])
                _, ssr_stories = extract_ssr_meta_and_stories(page.content())
            except Exception:
                ssr_stories = {}

    candidates: dict[str, dict[str, Any]] = {}
    for raw_story in (ssr_stories or {}).values():
        item = normalize_story(raw_story)
        if item and (item.get("message") or "").strip():
            candidates[item["post_id"]] = item

    def pick_own(pool: dict[str, dict[str, Any]]) -> dict[str, Any] | None:
        own = [x for x in pool.values() if not is_partner_crosspost(x.get("message") or "", sid)]
        if not own:
            return None
        own.sort(key=lambda x: int(x.get("creation_time") or 0), reverse=True)
        return own[0]

    picked = pick_own(candidates)
    if picked:
        return picked

    # Scan up to 4 GraphQL pages to find the partner's own post (skipping [HTTT]/[MEDIA SUPPORT]/cross-posts)
    if base_params and base_vars:
        cursor: str | None = None
        for _ in range(4):
            try:
                variables = dict(base_vars)
                variables["cursor"] = cursor
                variables["beforeTime"] = None
                variables["afterTime"] = None
                variables["count"] = 10
                variables["omitPinnedPost"] = False
                resp = fetch_graphql_page(page, base_params, variables)
                if resp["status"] != 200:
                    break
                chunks = parse_ndjson(resp["text"])
                page_info = extract_page_info(chunks)
                raw_batch: dict[str, dict[str, Any]] = {}
                for ch in chunks:
                    find_stories_recursive(ch, raw_batch)
                for raw_story in raw_batch.values():
                    item = normalize_story(raw_story)
                    if item and (item.get("message") or "").strip():
                        candidates.setdefault(item["post_id"], item)
                picked = pick_own(candidates)
                if picked:
                    return picked
                if not page_info or not page_info.get("has_next_page") or not page_info.get("end_cursor"):
                    break
                cursor = str(page_info["end_cursor"])
            except Exception:
                break

    # Fallback to official Facebook Page Plugin (works reliably from datacenter VPS IPs)
    try:
        pp_posts = fetch_page_plugin_posts(src["url"])
        for item in pp_posts:
            msg = (item.get("message") or "").strip()
            if msg:
                if dom_links and str(item.get("permalink_url") or "").rstrip("/") == src["url"].rstrip("/"):
                    norm_msg = re.sub(r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+", " ", unicodedata.normalize("NFKC", msg).lower()).strip()
                    words = [w for w in norm_msg.split() if len(w) >= 3][:10]
                    best_u, best_s = None, 0
                    for dl in dom_links:
                        dt_txt = re.sub(r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+", " ", unicodedata.normalize("NFKC", str(dl.get("text") or "")).lower())
                        s = sum(1 for w in words if w in dt_txt)
                        if s >= 3 and s > best_s:
                            best_s, best_u = s, dl.get("url")
                    if best_u:
                        item["permalink_url"] = best_u
                candidates.setdefault(item["post_id"], item)
        picked = pick_own(candidates)
        if picked:
            return picked
    except Exception:
        pass

    return None


def build_ecosystem_payload() -> dict[str, Any]:
    now_vn = dt.datetime.now(VN_TZ)
    prev_by_source: dict[str, dict[str, Any]] = {}
    if CACHE_PATH.exists():
        try:
            prev = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
            for item in prev.get("items") or []:
                if item.get("sourceId"):
                    prev_by_source[item["sourceId"]] = item
        except Exception:
            pass

    items: list[dict[str, Any]] = []
    pw_ctx = None
    browser = None
    page = None
    try:
        pw_ctx = sync_playwright().start()
        browser = pw_ctx.chromium.launch(headless=True)
        context = browser.new_context(
            locale="vi-VN",
            viewport={"width": 1280, "height": 900},
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()
    except Exception as exc_pw:
        print(f"[warn] Playwright unavailable in sync_ecosystem_ticker ({exc_pw}); using HTTP Page Plugin fallback.")
        page = None

    try:
        for src in ECOSYSTEM_SOURCES:
            sid = src["sourceId"]
            story = fetch_latest_story_for_source(page, src)
            if story:
                display = summarize_post_for_ticker(
                    src["tag"]["vi"],
                    story.get("message", ""),
                    story.get("date_vn", ""),
                )
                if display:
                    resolved_href = story.get("permalink_url") or src["url"]
                    prev_it = prev_by_source.get(sid) or {}
                    prev_href = str(prev_it.get("href") or "")
                    if (
                        resolved_href.rstrip("/") == src["url"].rstrip("/")
                        and prev_it.get("publishedAt") == (story.get("date_vn") or "")
                        and prev_href
                        and prev_href.rstrip("/") != src["url"].rstrip("/")
                    ):
                        resolved_href = prev_href
                    if resolved_href.rstrip("/") == src["url"].rstrip("/"):
                        seed_fp = ROOT / "reports" / "permalink_seed.json"
                        if seed_fp.exists():
                            try:
                                sdata = json.loads(seed_fp.read_text(encoding="utf-8"))
                                for sit in sdata.get("items") or []:
                                    if sit.get("sourceId") == sid and sit.get("permalinkUrl"):
                                        s_date = str(sit.get("dateVn") or "")
                                        if not s_date or not story.get("date_vn") or s_date == story.get("date_vn"):
                                            resolved_href = str(sit["permalinkUrl"]).strip()
                                            break
                            except Exception:
                                pass
                    items.append(
                        {
                            "id": f"eco-{sid}",
                            "sourceId": sid,
                            "tag": src["tag"]["vi"],
                            "tagEn": src["tag"]["en"],
                            "text": display,
                            "textEn": display,
                            "href": resolved_href,
                            "publishedAt": story.get("date_vn") or "",
                            "live": True,
                        }
                    )
                    print(f"[ok] {sid}: {story.get('date_vn')} | {display}")
                    continue

            # Retain previous live item if available (sanitizing stale formatting/emails), else curated fallback
            if sid in prev_by_source and prev_by_source[sid].get("live"):
                cached_it = dict(prev_by_source[sid])
                cached_it["tag"] = _normalize_tedx_casing(src["tag"]["vi"])
                cached_it["tagEn"] = _normalize_tedx_casing(src["tag"]["en"])
                for tfield in ("text", "textEn"):
                    val = re.sub(
                        r"\s*•\s*(?:Email|E-mail|Hotline|SĐT|Fanpage)\s*:.*$",
                        "",
                        str(cached_it.get(tfield) or ""),
                        flags=re.I,
                    )
                    val = re.sub(r"\s*•\s*\S+@\S+.*$", "", val)
                    cached_it[tfield] = _normalize_tedx_casing(val)
                items.append(cached_it)
                print(f"[cached] {sid}: kept previous live item")
            else:
                items.append(
                    {
                        "id": f"eco-{sid}",
                        "sourceId": sid,
                        "tag": src["tag"]["vi"],
                        "tagEn": src["tag"]["en"],
                        "text": src["fallbackText"]["vi"],
                        "textEn": src["fallbackText"]["en"],
                        "href": src["url"],
                        "publishedAt": "",
                        "live": False,
                    }
                )
                print(f"[fallback] {sid}: used official ecosystem link")
    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        if pw_ctx is not None:
            try:
                pw_ctx.stop()
            except Exception:
                pass

    items.extend(GLOBAL_TEDX_ITEMS)

    links = [
        {
            "id": src["sourceId"],
            "name": src["name"],
            "role": src["role"],
            "tag": src["tag"],
            "url": src["url"],
        }
        for src in ECOSYSTEM_SOURCES
    ] + [
        {
            "id": "tedx-global",
            "name": {"vi": "TEDx Program Global", "en": "TEDx Program Global"},
            "role": {"vi": "Mạng lưới TEDx toàn cầu", "en": "Global TEDx Network"},
            "tag": {"vi": "TEDx GLOBAL", "en": "TEDx GLOBAL"},
            "url": "https://www.ted.com/about/programs-initiatives/tedx-program",
        }
    ]

    payload = {
        "updatedAt": now_vn.isoformat(timespec="seconds"),
        "items": items,
        "ecosystemLinks": links,
    }
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = CACHE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, CACHE_PATH)
    return payload


if __name__ == "__main__":
    out = build_ecosystem_payload()
    print(f"Saved {len(out['items'])} ecosystem ticker items & {len(out['ecosystemLinks'])} links.")
