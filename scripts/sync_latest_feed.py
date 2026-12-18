#!/usr/bin/env python3
"""
Automated 15-minute Facebook Fanpage Feed Sync for TEDx NEU Landing Page.
Fetches the latest public posts/reels from https://www.facebook.com/tedxneu
(using Playwright SSR + GraphQL when unthrottled, plus fast HTTP fallback),
merges cleanly with existing server/fanpageUpdates.json & reports/tedxneu_fanpage_posts.json
so the feed ALWAYS retains 3 complete posts, downloads/caches local thumbnails
(or 5-photo album collages) into dist/assets/images/ and public/assets/images/,
and atomically updates server/fanpageUpdates.json (and src/data/fanpageUpdates.json).
"""
from __future__ import annotations

import argparse
import datetime as dt
import html as html_lib
import io
import json
import os
import re
import shutil
import sys
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from collage_utils import (  # noqa: E402
    COLLAGE_HEIGHT,
    COLLAGE_WIDTH,
    compose_post_thumbnail,
    save_single_image,
)
from fb_page_plugin_parser import fetch_page_plugin_posts  # noqa: E402
from text_spellfix import fix_vietnamese_spelling  # noqa: E402
from scrape_tedxneu_fb import (  # noqa: E402
    bootstrap_session,
    extract_dom_post_permalinks,
    extract_page_info,
    extract_ssr_meta_and_stories,
    fetch_graphql_page,
    find_stories_recursive,
    get_nested,
    normalize_story,
    parse_ndjson,
)
from sync_ecosystem_ticker import summarize_post_for_ticker  # noqa: E402

VN_TZ = dt.timezone(dt.timedelta(hours=7))

FETCH_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Dest": "document",
}
CRAWLER_HEADERS = {
    "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
}


def sanitize_brand_casing(text: str) -> str:
    norm = unicodedata.normalize("NFKC", str(text or ""))
    norm = re.sub(r"\bTEDX\s+NEU\b", "TEDx NEU", norm)
    norm = re.sub(r"\bTEDX\b", "TEDx NEU", norm)
    norm = re.sub(r"\bTEDxNEU\b", "TEDx NEU", norm)
    norm = re.sub(r"\bAporia\b", "APORIA", norm)
    return norm


def extract_subnode_image_urls(story: dict[str, Any], limit: int = 5) -> list[str]:
    cs = story.get("comet_sections") or {}
    cstory = get_nested(cs, "content", "story", default={}) or {}
    atts = cstory.get("attachments") or story.get("attachments") or []
    first_att = atts[0] if atts and isinstance(atts[0], dict) else {}
    styles_att = get_nested(first_att, "styles", "attachment", default={}) or {}
    subatt = styles_att.get("all_subattachments") or {}
    subnodes = subatt.get("nodes") or []
    urls: list[str] = []
    for node in subnodes:
        if not isinstance(node, dict):
            continue
        media = node.get("media") or {}
        u = (
            get_nested(media, "image", "uri")
            or get_nested(media, "photo_image", "uri")
            or get_nested(media, "viewer_image", "uri")
        )
        if u and u not in urls:
            urls.append(u)
        if len(urls) >= limit:
            break
    return urls


def fetch_image(url: str, headers: dict[str, str] | None = None) -> Image.Image:
    req = urllib.request.Request(url, headers=headers or FETCH_HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = resp.read()
    return Image.open(io.BytesIO(data)).convert("RGB")


def fetch_og_meta(post_url: str, cache: dict[str, tuple[str, str, str | None]] | None = None) -> tuple[str, str, str | None]:
    """Fetch (og:title, og:description, og:image) via Facebook crawler UA."""
    key = normalize_url_key(post_url)
    if cache is not None and key in cache:
        return cache[key]
    og_title, og_desc, og_img = "", "", None
    try:
        req = urllib.request.Request(post_url, headers=CRAWLER_HEADERS)
        body = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", errors="ignore")
        for attr, target in (("og:title", "title"), ("og:description", "desc"), ("og:image", "img")):
            for pat in (
                rf'property=["\']{attr}["\'][^>]+content=["\']([^"\']+)["\']',
                rf'content=["\']([^"\']+)["\'][^>]+property=["\']{attr}["\']',
            ):
                m = re.search(pat, body)
                if m:
                    val = html_lib.unescape(m.group(1)).strip()
                    if target == "title":
                        og_title = val
                    elif target == "desc":
                        og_desc = val
                    else:
                        og_img = val
                    break
    except Exception:
        pass
    res = (og_title, og_desc, og_img)
    if cache is not None:
        cache[key] = res
    return res


def fetch_og_image_url(post_url: str) -> str | None:
    _, _, og_img = fetch_og_meta(post_url)
    return og_img


def _norm_words(text: str) -> list[str]:
    clean = re.sub(
        r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+",
        " ",
        unicodedata.normalize("NFKC", str(text or "")).lower(),
    ).strip()
    stop = {"tedx", "neu", "2026", "aporia", "chương", "trình", "đêm", "diễn", "thuyết", "của", "và", "các"}
    return [w for w in clean.split() if len(w) >= 2 and w not in stop]


def og_matches_post(og_desc: str, title: str, raw_message: str = "") -> bool | None:
    """Return True if og:description headline matches post title, False if clearly a different post, None if inconclusive."""
    desc_norm = unicodedata.normalize("NFKC", str(og_desc or "")).strip()
    if not desc_norm:
        return None
    # Compare against the headline (first 2 non-divider lines) of og:description so shared
    # event footers / ticket reminders on speaker posts never cause false positives.
    desc_lines = [
        ln.strip()
        for ln in desc_norm.splitlines()
        if ln.strip() and not set(ln.strip()) <= {"_", "-", "=", " "}
    ]
    og_headline = " ".join(desc_lines[:2])[:220] if desc_lines else desc_norm[:220]
    head_words = set(_norm_words(og_headline))
    title_words = _norm_words(title)[:10]
    if len(title_words) < 2 or len(head_words) < 2:
        return None
    t_hits = sum(1 for w in title_words if w in head_words)
    t_ratio = t_hits / len(title_words)
    if t_ratio >= 0.65 and t_hits >= min(3, len(title_words)):
        return True
    if t_hits <= 1 and len(title_words) >= 4:
        return False
    # Also check against raw_message first line if title was truncated
    if raw_message:
        raw_first = next((ln.strip() for ln in unicodedata.normalize("NFKC", raw_message).splitlines() if ln.strip()), "")
        raw_words = _norm_words(raw_first)[:10]
        if raw_words and (sum(1 for w in raw_words if w in head_words) / len(raw_words)) >= 0.65:
            return True
    if t_ratio <= 0.25 and len(title_words) >= 4:
        return False
    return None


def get_image_size_from_bytes(raw_bytes: bytes) -> tuple[int, int] | None:
    try:
        with Image.open(io.BytesIO(raw_bytes)) as im:
            return im.size
    except Exception:
        return None


def is_crisp_cached_image(raw_bytes: bytes, expect_collage: bool = False) -> bool:
    dims = get_image_size_from_bytes(raw_bytes)
    if not dims:
        return False
    w, h = dims
    if expect_collage:
        return (w, h) == (COLLAGE_WIDTH, COLLAGE_HEIGHT)
    # Reject 1200x720 collage-sized cached files for single-photo posts so poisoned collages auto-heal
    if (w, h) == (COLLAGE_WIDTH, COLLAGE_HEIGHT):
        return False
    return w >= 1000


def extract_post_fbids(
    post_url: str,
    limit: int = 5,
    exclude_ids: set[str] | None = None,
) -> list[str]:
    try:
        req = urllib.request.Request(post_url, headers=FETCH_HEADERS)
        body = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="ignore")
        excluded = {x for x in (exclude_ids or set()) if x}
        # Prefer fbids explicitly scoped to this post's own pcb.<post_id> album to prevent cross-post leakage
        own_pid_m = re.search(r'"(?:top_level_post_id|post_id)"\s*:\s*"(\d{10,20})"', body)
        pcb_groups: dict[str, list[str]] = {}
        for fid, pcb_id in re.findall(r"fbid=(\d{12,20})(?:&amp;|&)set=pcb\.(\d+)", body):
            if fid in excluded:
                continue
            grp = pcb_groups.setdefault(pcb_id, [])
            if fid not in grp:
                grp.append(fid)
        if own_pid_m and own_pid_m.group(1) in pcb_groups:
            return pcb_groups[own_pid_m.group(1)][:limit]
        if len(pcb_groups) == 1:
            return next(iter(pcb_groups.values()))[:limit]
        seen: list[str] = []
        for fid in re.findall(r"fbid=(\d{12,20})", body):
            if fid in excluded or fid in seen:
                continue
            seen.append(fid)
            if len(seen) >= limit:
                break
        return seen
    except Exception as exc:
        print(f"[warn] fbid extraction failed for {post_url}: {exc}")
        return []


def write_bytes_to_dirs(raw_bytes: bytes, img_dirs: list[Path], img_filename: str) -> None:
    for d in img_dirs:
        d.mkdir(parents=True, exist_ok=True)
        tmp = (d / img_filename).with_suffix(".tmp.jpg")
        tmp.write_bytes(raw_bytes)
        os.replace(tmp, d / img_filename)


def stage_existing_images(img_dirs: list[Path]) -> dict[str, bytes]:
    staged: dict[str, bytes] = {}
    for d in img_dirs:
        if not d.exists():
            continue
        for fp in d.glob("news-post-*.jpg"):
            key = f"assets/images/{fp.name}"
            raw_bytes = fp.read_bytes()
            if key not in staged:
                staged[key] = raw_bytes
                continue
            dims = get_image_size_from_bytes(raw_bytes)
            prev_dims = get_image_size_from_bytes(staged[key])
            if dims and (not prev_dims or (dims[0] * dims[1] > prev_dims[0] * prev_dims[1])):
                staged[key] = raw_bytes
    return staged


def resolve_and_save_item_image(
    item: dict[str, Any],
    img_dirs: list[Path],
    img_filename: str,
    staged_prev_images: dict[str, bytes],
    rebuild_collages: bool = False,
) -> bool:
    existing_path = str(item.get("existingImagePath") or "")
    cached_bytes = staged_prev_images.get(existing_path) if existing_path else None
    raw_story = item.get("rawStory")
    sub_urls = extract_subnode_image_urls(raw_story, limit=5) if raw_story else []
    attachment_count = max(int(item.get("attachmentCount") or 1), len(sub_urls))
    is_multi_album = item.get("mediaType") == "Album" and attachment_count >= 2

    # 1. Preserve crisp already-cached local thumbnails/collages when postId is unchanged
    # For multi-photo Albums, rebuild when --rebuild-collages is passed OR when upgradedAlbumFbids is set
    # (e.g. residential seed just supplied 5+ albumPhotoFbids to upgrade a 4-tile '+2' preview into 5-tile).
    force_refresh = bool(item.get("forceImageRefresh"))
    force_album_upgrade = (
        bool(item.get("upgradedAlbumFbids"))
        and is_multi_album
        and len(list(item.get("albumPhotoFbids") or [])) >= 5
    )
    if cached_bytes and not force_refresh and not (rebuild_collages and is_multi_album) and not force_album_upgrade:
        if is_crisp_cached_image(cached_bytes, expect_collage=is_multi_album):
            write_bytes_to_dirs(cached_bytes, img_dirs, img_filename)
            return True

    # 2. Multi-photo Album (2..5+ photos): build matching horizontal collage layout
    if is_multi_album:
        target_slots = min(attachment_count, 5)
        if len(sub_urls) >= target_slots:
            try:
                imgs = [fetch_image(u) for u in sub_urls[:target_slots]]
                for d in img_dirs:
                    compose_post_thumbnail(imgs, d / img_filename, total_attachments=attachment_count)
                return True
            except Exception as exc:
                print(f"[warn] subnode collage failed for {item['postId']}: {exc}")

        fbids = list(item.get("albumPhotoFbids") or [])
        if len(fbids) < target_slots and is_canonical_post_url(str(item.get("url") or "")):
            extra_fbids = extract_post_fbids(
                str(item["url"]),
                limit=12,
                exclude_ids={str(item.get("postId") or "")} | set(fbids),
            )
            for fid in extra_fbids:
                if fid not in fbids:
                    fbids.append(fid)
        if len(fbids) >= 2:
            imgs: list[Image.Image] = []
            for fid in fbids:
                try:
                    imgs.append(
                        fetch_image(
                            f"https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id={fid}",
                            headers=CRAWLER_HEADERS,
                        )
                    )
                    if len(imgs) >= target_slots:
                        break
                except Exception as exc:
                    print(f"[warn] lookaside photo fetch failed for fbid={fid}: {exc}")
            if len(imgs) >= 2:
                effective_total = max(attachment_count, len(imgs))
                for d in img_dirs:
                    compose_post_thumbnail(imgs, d / img_filename, total_attachments=effective_total)
                return True

        pp_urls = [str(u) for u in (item.get("albumPhotoUrls") or []) if u]
        if len(pp_urls) >= 2:
            imgs_pp: list[Image.Image] = []
            for u in pp_urls[:target_slots]:
                try:
                    imgs_pp.append(fetch_image(u))
                except Exception:
                    pass
            if len(imgs_pp) >= 2:
                effective_total = max(attachment_count, len(imgs_pp))
                for d in img_dirs:
                    compose_post_thumbnail(imgs_pp, d / img_filename, total_attachments=effective_total)
                return True

    # 3. Single-image resolution: try high-res og:image (ONLY for canonical post URLs) before thumbnailUrl
    best_img: Image.Image | None = None
    if is_canonical_post_url(str(item.get("url") or "")):
        og_img = fetch_og_image_url(str(item["url"]))
        if og_img:
            try:
                best_img = fetch_image(
                    og_img,
                    headers=CRAWLER_HEADERS if "lookaside" in og_img else FETCH_HEADERS,
                )
            except Exception as exc:
                print(f"[warn] og:image download failed for {item['postId']}: {exc}")

    if (best_img is None or best_img.width < 1000) and item.get("thumbnailUrl"):
        try:
            thumb_url = str(item["thumbnailUrl"])
            thumb_img = fetch_image(
                thumb_url,
                headers=CRAWLER_HEADERS if "lookaside" in thumb_url else FETCH_HEADERS,
            )
            if best_img is None or (thumb_img.width * thumb_img.height > best_img.width * best_img.height):
                best_img = thumb_img
        except Exception as exc:
            print(f"[warn] thumbnail download failed for {item['postId']}: {exc}")

    if best_img is not None:
        cached_dims = get_image_size_from_bytes(cached_bytes) if cached_bytes else None
        cached_is_poisoned_collage = (not is_multi_album) and cached_dims == (COLLAGE_WIDTH, COLLAGE_HEIGHT)
        if (
            not force_refresh
            and cached_bytes
            and cached_dims
            and not cached_is_poisoned_collage
            and (cached_dims[0] * cached_dims[1] >= best_img.width * best_img.height)
        ):
            write_bytes_to_dirs(cached_bytes, img_dirs, img_filename)
            return True
        for d in img_dirs:
            d.mkdir(parents=True, exist_ok=True)
            save_single_image(best_img, d / img_filename)
        return True

    # 4. If all downloads failed, preserve any cached local file
    if cached_bytes:
        write_bytes_to_dirs(cached_bytes, img_dirs, img_filename)
        return True

    return False


def classify_tags(norm_msg: str, media_type: str) -> tuple[str, str]:
    lines = [ln.strip() for ln in norm_msg.splitlines() if ln.strip()]
    headline = (lines[0] if lines else norm_msg).lower()
    low = norm_msg.lower()
    if media_type == "Reel" or "/reel/" in low:
        if "rạn" in headline or "triển lãm" in headline or "rạn" in low or "triển lãm" in low:
            return ("Reels • Triển lãm RẠN", "REELS")
        return ("Reels • TEDx NEU", "REELS")
    if "aporia" in headline and "triển lãm" not in headline and "rạn" not in headline:
        return ("TEDx NEU 2026: APORIA", "APORIA")
    if "triển lãm" in headline or "rạn" in headline or "triển lãm" in low or "rạn" in low:
        return ("Triển lãm RẠN", "TRIỂN LÃM")
    if "aporia" in low:
        return ("TEDx NEU 2026: APORIA", "APORIA")
    return ("TEDx NEU 2026", "TIN MỚI")


def _complete_sentence_summary(text: str, max_len: int = 148) -> str:
    clean = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(clean) <= max_len:
        return clean
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if s.strip()]
    picked = ""
    for s in sents:
        cand = f"{picked} {s}".strip() if picked else s
        if len(cand) <= max_len:
            picked = cand
        else:
            break
    if picked:
        return picked
    # Sentence 1 itself exceeds max_len: trim cleanly at a clause/word boundary without '...'
    head = clean[:max_len]
    for sep in (", ", "; ", " - "):
        idx = head.rfind(sep)
        if idx >= 65:
            return head[:idx].strip(" ,;:-") + "."
    cut = head.rsplit(" ", 1)[0].strip(" ,;:-")
    return (cut or head.strip(" ,;:-")) + "."


def format_card_copy(raw_message: str, idx: int) -> tuple[str, str, str]:
    clean = fix_vietnamese_spelling(sanitize_brand_casing(raw_message), preserve_newlines=True)
    lines = [
        ln.strip()
        for ln in clean.splitlines()
        if ln.strip()
        and not set(ln.strip()) <= {"_", "-", "=", " "}
        and not re.match(r"^[\(\[]?\s*(?:english|vietnamese)\s+caption(?:\s+below)?\s*[\)\]]?$", ln.strip(), re.I)
    ]
    first_line = lines[0] if lines else f"Cập nhật #{idx} từ Fanpage TEDx NEU"
    ticker_text = _complete_sentence_summary(first_line, 115)

    card_headline = re.sub(r"^TEDx\s+NEU\s+2026\s*\|\|\s*", "", first_line).strip()
    if not card_headline:
        card_headline = first_line
    title = card_headline
    if len(title) > 84:
        cut = title[:84].rsplit(" ", 1)[0].strip(" ,;:-")
        title = cut or title[:84].strip(" ,;:-")

    body_candidates = []
    for ln in lines[1:]:
        if re.match(r"^[\(\[]?\s*english\s+caption", ln, re.I):
            break
        if (
            not ln.startswith("📍")
            and not ln.startswith("📌")
            and not ln.startswith("⏰")
            and not ln.startswith("#")
            and "tinyurl.com" not in ln
            and "http" not in ln
            and "________________" not in ln
        ):
            body_candidates.append(ln)
    body = " ".join(body_candidates).strip() or first_line
    body = fix_vietnamese_spelling(body)
    summary = _complete_sentence_summary(body, 148)
    title = fix_vietnamese_spelling(title)
    ticker_text = fix_vietnamese_spelling(ticker_text)
    return title, summary, ticker_text


_TAG_EN_MAP = {
    "Reels • Triển lãm RẠN": "Reels • RẠN Exhibition",
    "Reels • TEDx NEU": "Reels • TEDx NEU",
    "Triển lãm RẠN": "RẠN Exhibition",
    "TEDx NEU 2026: APORIA": "TEDx NEU 2026: APORIA",
    "TEDx NEU 2026": "TEDx NEU 2026",
}

_EN_TITLE_PHRASES: tuple[tuple[str, str], ...] = (
    ("RECAP TRIỂN LÃM “RẠN”", "RẠN EXHIBITION RECAP"),
    ("Cập nhật tình hình triển lãm “Rạn” ngay lúc này.", "Live updates from the “RẠN” Exhibition right now."),
    ("Cập nhật tình hình triển lãm “Rạn” ngay lúc này", "Live updates from the “RẠN” Exhibition right now"),
    ("ĐIỀU GÌ ẨN SAU NHỮNG VẾT NỨT?", "WHAT LIES BENEATH THE CRACKS?"),
    ("GIỚI THIỆU ĐẠI SỨ TRUYỀN THÔNG TEDx NEU 2026: APORIA", "INTRODUCING MEDIA AMBASSADORS | TEDx NEU 2026: APORIA"),
    ("CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ THAM GIA TRIỂN LÃM “RẠN”", "OFFICIAL REGISTRATION OPEN FOR THE “RẠN” EXHIBITION"),
    ("GIỚI THIỆU NHÀ TÀI TRỢ ĐỒNG HÀNH", "INTRODUCING COMPANION SPONSORS"),
    ("GIỚI THIỆU NHÀ TÀI TRỢ ĐỊA ĐIỂM & NHÀ TÀI TRỢ MC", "INTRODUCING VENUE & MC SPONSORS"),
    ("GIỚI THIỆU ĐỐI TÁC BẢO TRỢ TRUYỀN THÔNG", "INTRODUCING MEDIA PARTNERS"),
    ("GIỚI THIỆU NHÀ TÀI TRỢ ĐỒNG", "INTRODUCING BRONZE SPONSORS"),
    ("CHÍNH THỨC ĐÓNG ĐƠN TUYỂN CỘNG TÁC VIÊN TRUYỀN THÔNG", "COMMUNICATIONS COLLABORATOR APPLICATIONS CLOSED"),
    ("MỞ ĐƠN TUYỂN CỘNG TÁC VIÊN TRUYỀN THÔNG", "COMMUNICATIONS COLLABORATOR RECRUITMENT OPEN"),
    ("CHÀO MỪNG NGÀY QUỐC KHÁNH 2/9 - 81 NĂM TỰ HÀO VÀ TIẾP BƯỚC", "NATIONAL DAY 2/9 — 81 YEARS OF PRIDE & CONTINUITY"),
    ("INTRO - SOI CHIẾU", "INTRO — REFLECTION"),
    ("TỪ CHIA RẼ ĐẾN KẾT NỐI", "FROM DIVISION TO CONNECTION"),
    ("KHI NHÃN DÁN ĐỊNH NGHĨA CẢ MỘT CON NGƯỜI", "WHEN LABELS DEFINE A PERSON"),
    ("Ta làm chủ mạng xã hội hay để mạng xã hội làm chủ", "Do we control social media or let it control us?"),
)

_EN_SUMMARY_PHRASES: tuple[tuple[str, str], ...] = (
    (
        "Để hành trình TEDx NEU 2026: APORIA được diễn ra thành công và trọn vẹn",
        "To bring TEDx NEU 2026: APORIA to life with full impact, we gratefully acknowledge our partners and sponsors",
    ),
    (
        "Chiều tối ngày 26/11, tại Sảnh ngoài phòng Hội thảo B101-102, Hầm B1 triển lãm “RẠN” của TEDx NEU 2026 đã chính thức diễn ra.",
        "On the evening of Nov 26 at the Foyer outside Seminar Rooms B101–102, Basement B1, the “RẠN” Exhibition by TEDx NEU 2026 officially took place.",
    ),
    (
        "Ngay lúc này, không khí tại Sảnh ngoài phòng Hội thảo B101-102, Hầm B1 - nơi diễn ra Triển lãm “RẠN” của TEDx NEU 2026 đang nóng hơn bao giờ hết.",
        "Right now, the atmosphere at the Foyer outside Seminar Rooms B101–102, Basement B1 — home to TEDx NEU 2026’s “RẠN” Exhibition — is livelier than ever.",
    ),
    (
        "Chúng ta thường tin rằng mình nhìn thấy thế giới như nó vốn có, nhưng liệu những gì ta nhìn thấy đã là toàn bộ sự thật?",
        "We often believe we see the world as it truly is — yet is what we perceive really the whole truth?",
    ),
    (
        "Những câu hỏi lớn luôn cần nhiều góc nhìn khác nhau để cùng đào sâu và lý giải.",
        "Big questions always call for diverse perspectives to explore and unpack together.",
    ),
    (
        "“Có những vết rạn không phải để khép lại, mà là nơi ánh sáng tìm thấy nhau.” Điều bạn tin là đúng, liệu có phải toàn bộ sự thật?",
        "“Some cracks are not meant to close, but to let light find its way through.” Is what you believe really the whole truth?",
    ),
    (
        "Sau gần một tuần mở cổng đăng ký, hành trình tìm kiếm những mảnh ghép đồng hành cùng Ban Tổ chức TEDx NEU 2026 đã chính thức khép lại.",
        "After nearly a week of open applications, the search for collaborators joining the TEDx NEU 2026 Organizing Committee has officially closed.",
    ),
    (
        "Tiếp nối hành trình lan tỏa những ý tưởng giá trị, TEDx NEU 2026 chính thức mở đơn tìm kiếm những Cộng tác viên Truyền thông cùng đồng hành trên.",
        "Continuing the journey of spreading ideas worth sharing, TEDx NEU 2026 officially opens applications for Communications Collaborators.",
    ),
    (
        "Hãy thử tưởng tượng một khu rừng hội tụ những người thợ săn lành nghề nhất.",
        "Imagine a forest gathering the most skilled hunters, each seeing the terrain through their own lens.",
    ),
    (
        "Bạn vừa quen một người mới.",
        "You just met someone new — and before knowing their story, labels already begin to form.",
    ),
    (
        "Đã bao giờ bạn cảm thấy rằng dường như cả vũ trụ đang ủng hộ mình khi lướt đâu đâu cũng là những ý kiến tương đồng với quan điểm của mình chưa?",
        "Have you ever scrolled online and felt the whole universe agreed with you because every feed echoed your own view?",
    ),
    (
        "“Độc lập - Tự do - Hạnh phúc” Sáu chữ thiêng liêng ấy chưa bao giờ tự nhiên mà có.",
        "“Independence – Freedom – Happiness” — those six sacred words were never won effortlessly.",
    ),
)


def _extract_english_caption_parts(raw_message: str) -> tuple[str, str] | None:
    clean = sanitize_brand_casing(raw_message)
    lines = [ln.strip() for ln in clean.splitlines() if ln.strip()]
    en_idx = None
    for i, ln in enumerate(lines):
        if re.match(r"^[\(\[]?\s*english\s+(?:caption|below)", ln, re.I):
            en_idx = i
            break
    if en_idx is None or en_idx + 1 >= len(lines):
        return None
    en_lines = [
        ln
        for ln in lines[en_idx + 1 :]
        if not set(ln) <= {"_", "-", "=", " "}
        and not ln.startswith("#")
        and "http" not in ln
        and "tinyurl.com" not in ln
    ]
    if len(en_lines) < 2:
        return None
    en_title = en_lines[0]
    if len(en_title) > 84:
        en_title = en_title[:84].rsplit(" ", 1)[0].strip(" ,;:-") or en_title[:84].strip(" ,;:-")
    en_body = " ".join(en_lines[1:]).strip()
    en_summary = _complete_sentence_summary(en_body, 148)
    return en_title, en_summary


def build_english_card_copy(
    raw_message: str, title_vi: str, summary_vi: str, tag_vi: str
) -> tuple[str, str, str]:
    tag_en = _TAG_EN_MAP.get(tag_vi, tag_vi)
    extracted = _extract_english_caption_parts(raw_message or "")
    if extracted:
        return tag_en, extracted[0], extracted[1]

    title_en = title_vi
    for vi_pat, en_rep in _EN_TITLE_PHRASES:
        if vi_pat in title_en:
            title_en = title_en.replace(vi_pat, en_rep)
    if title_en == title_vi:
        title_en = re.sub(r"\bTRIỂN LÃM\b", "EXHIBITION", title_en, flags=re.I)
        title_en = re.sub(r"\bCHÍNH THỨC\b", "OFFICIALLY", title_en, flags=re.I)
        title_en = re.sub(r"\bGIỚI THIỆU\b", "INTRODUCING", title_en, flags=re.I)

    summary_en = summary_vi
    for vi_pat, en_rep in _EN_SUMMARY_PHRASES:
        if vi_pat in summary_en:
            summary_en = summary_en.replace(vi_pat, en_rep)
    summary_en = re.sub(r"Triển lãm\s*“RẠN”\s*:", "“RẠN” Exhibition:", summary_en)
    summary_en = _complete_sentence_summary(summary_en, 148)
    return tag_en, title_en, summary_en


def atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def normalize_url_key(url: str) -> str:
    return url.split("?")[0].rstrip("/")


def is_canonical_post_url(url: str, page_url: str = "https://www.facebook.com/tedxneu") -> bool:
    raw = str(url or "").strip()
    if not raw or "facebook.com" not in raw.lower():
        return False
    low = raw.lower()
    if "/photo/?fbid=" in low:
        return False
    if normalize_url_key(low) == normalize_url_key(page_url.lower()):
        return False
    return any(tok in low for tok in ("/posts/pfbid", "/posts/", "/reel/", "/videos/", "permalink.php"))


def match_dom_permalink_for_message(message: str, dom_links: list[dict[str, str]]) -> str | None:
    if not message or not dom_links:
        return None
    clean_msg = re.sub(r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+", " ", unicodedata.normalize("NFKC", message).lower()).strip()
    msg_words = [w for w in clean_msg.split() if len(w) >= 3][:12]
    if len(msg_words) < 3:
        return None
    best_url = None
    best_score = 0
    for entry in dom_links:
        u = str(entry.get("url") or "").strip()
        txt = re.sub(r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+", " ", unicodedata.normalize("NFKC", str(entry.get("text") or "")).lower())
        if not u or not txt:
            continue
        score = sum(1 for w in msg_words if w in txt)
        if score >= 4 and score > best_score:
            best_score = score
            best_url = u
    return best_url


def title_fingerprint(title: str) -> str:
    clean = re.sub(r"[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+", " ", title.lower()).strip()
    return clean[:32]


_EXCLUDED_REG_URL_PAT = re.compile(
    r"(?:facebook\.com|fb\.com|youtube\.com|youtu\.be|instagram\.com|tiktok\.com|"
    r"showcasetedxneu26-earlybird|tedxneu-trien-lam-ran|mailto:)",
    re.I,
)
_REG_URL_PAT = re.compile(
    r"(?:https?://[^\s\]\)\"'>]+|"
    r"(?:tinyurl\.com|forms\.gle|docs\.google\.com/forms|bit\.ly|quickom\.net|shorturl\.at)/[^\s\]\)\"'>]+)",
    re.I,
)


def _clean_registration_url(raw_url: str) -> str:
    import urllib.parse

    u = str(raw_url or "").strip().strip(".,;:\"'<>[]()")
    if not u:
        return ""
    if not re.match(r"^https?://", u, re.I):
        u = f"https://{u}"
    if _EXCLUDED_REG_URL_PAT.search(u):
        return ""
    try:
        parsed = urllib.parse.urlsplit(u)
        q = [
            (k, v)
            for k, v in urllib.parse.parse_qsl(parsed.query)
            if not k.lower().startswith(("fbclid", "utm_", "__cft__", "__tn__"))
        ]
        cleaned = urllib.parse.urlunsplit(
            (parsed.scheme.lower(), parsed.netloc.lower(), parsed.path, urllib.parse.urlencode(q), "")
        )
        return cleaned.rstrip("/") if parsed.path == "/" else cleaned
    except Exception:
        return ""


def extract_registration_url_from_message(raw_message: str) -> str:
    norm = unicodedata.normalize("NFKC", str(raw_message or ""))
    # Cut off contact footer so social links are never considered
    body = re.split(r"(?:Contact\s+us\s*:|►\s*Email\s*:)", norm, maxsplit=1, flags=re.I)[0]
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]

    # Priority 1: explicit "Link đăng ký..." / "Registration link..." line
    for ln in lines:
        if re.search(r"(?:link\s*(?:đăng\s*ký|vé|registration|form)|đăng\s*ký\s*tại)", ln, re.I):
            for m in _REG_URL_PAT.findall(ln):
                cleaned = _clean_registration_url(m)
                if cleaned:
                    return cleaned

    # Priority 2: any valid registration URL in the main body
    for m in _REG_URL_PAT.findall(body):
        cleaned = _clean_registration_url(m)
        if cleaned:
            return cleaned
    return ""


def _extract_registration_window_and_close(raw_message: str) -> tuple[str, str]:
    norm = unicodedata.normalize("NFKC", str(raw_message or ""))
    window_text = ""
    for ln in norm.splitlines():
        m = re.search(r"Thời\s+gian\s+đăng\s+ký\s*:\s*(.+)$", ln, re.I)
        if m:
            window_text = re.sub(r"\s*\([^)]*đóng\s+đơn\s+sớm[^)]*\)\s*", "", m.group(1), flags=re.I).strip(" .")
            break
    if not window_text:
        return "", ""

    # Parse end date/time (take the last DD/MM/YYYY and optional HHhMM preceding it)
    matches = list(
        re.finditer(
            r"(?:(\d{1,2})\s*[h:]\s*(\d{0,2})\s*(?:ngày\s*)?)?(\d{1,2})/(\d{1,2})/(\d{4})",
            window_text,
            re.I,
        )
    )
    if not matches:
        return window_text, ""
    last = matches[-1]
    hh = int(last.group(1)) if last.group(1) else 23
    mm = int(last.group(2)) if last.group(2) else (59 if not last.group(1) else 0)
    dd, mo, yyyy = int(last.group(3)), int(last.group(4)), int(last.group(5))
    try:
        close_dt = dt.datetime(yyyy, mo, dd, hh, mm, 0 if last.group(1) else 59, tzinfo=VN_TZ)
        return window_text, close_dt.isoformat(timespec="seconds")
    except ValueError:
        return window_text, ""


def extract_general_ticket_status(
    items: list[dict[str, Any]],
    now_vn: dt.datetime | None = None,
    min_date: str = "2026-12-13",
) -> dict[str, Any]:
    now_dt = now_vn or dt.datetime.now(VN_TZ)
    ordered = sorted(
        items,
        key=lambda x: (
            str(x.get("publishedAt") or ""),
            int(x.get("creationTime") or 0),
        ),
        reverse=True,
    )
    closed_marker: dict[str, Any] | None = None
    for it in ordered:
        pub = str(it.get("publishedAt") or "")
        if pub < min_date:
            continue
        raw_msg = str(it.get("rawMessage") or f"{it.get('title', '')}\n{it.get('summary', '')}")
        norm = unicodedata.normalize("NFKC", raw_msg)
        low = norm.lower()
        first_lines = "\n".join(norm.splitlines()[:4]).lower()
        if "general" not in low:
            continue

        headline_lines = "\n".join(norm.splitlines()[:2]).lower()

        # Check if this newer post explicitly closes General registration (only in headline, never in disclaimer)
        is_closing_post = bool(
            "mở đơn" not in headline_lines
            and re.search(r"(?:đóng\s+đơn|hết\s+vé|sold\s+out|chính\s+thức\s+đóng|khép\s+lại)", headline_lines)
            and "general" in headline_lines
        )
        if is_closing_post and not extract_registration_url_from_message(raw_msg):
            closed_marker = {
                "phase": "general-closed",
                "tier": "general",
                "url": "",
                "windowText": "",
                "closesAt": "",
                "postUrl": str(it.get("url") or ""),
                "publishedAt": pub,
                "detectedAt": now_dt.isoformat(timespec="seconds"),
            }
            break

        has_open_intent = bool(re.search(r"(?:mở\s+đơn|đăng\s+ký|link\s+đăng\s+ký|nhận\s+vé)", low))
        reg_url = extract_registration_url_from_message(raw_msg) if has_open_intent else ""
        if not reg_url:
            continue

        window_text, closes_at = _extract_registration_window_and_close(raw_msg)
        is_expired = False
        if closes_at:
            try:
                is_expired = now_dt >= dt.datetime.fromisoformat(closes_at)
            except ValueError:
                is_expired = False

        if closed_marker is not None or is_expired:
            return {
                "phase": "general-closed",
                "tier": "general",
                "url": "",
                "windowText": window_text,
                "closesAt": closes_at,
                "postUrl": str(it.get("url") or ""),
                "publishedAt": pub,
                "detectedAt": now_dt.isoformat(timespec="seconds"),
            }

        return {
            "phase": "general-open",
            "tier": "general",
            "url": reg_url,
            "windowText": window_text,
            "closesAt": closes_at,
            "postUrl": str(it.get("url") or ""),
            "publishedAt": pub,
            "detectedAt": now_dt.isoformat(timespec="seconds"),
        }

    if closed_marker is not None:
        return closed_marker

    return {
        "phase": "awaiting-general",
        "tier": "general",
        "url": "",
        "windowText": "",
        "closesAt": "",
        "postUrl": "",
        "publishedAt": "",
        "detectedAt": now_dt.isoformat(timespec="seconds"),
    }


def load_permalink_seeds(source_id: str = "tedx-neu", seed_path: Path | None = None) -> list[dict[str, Any]]:
    path = seed_path or (ROOT / "reports" / "permalink_seed.json")
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        items = data.get("items") if isinstance(data, dict) else []
        if not isinstance(items, list):
            return []
        return [it for it in items if isinstance(it, dict) and it.get("sourceId") == source_id]
    except Exception:
        return []


def apply_permalink_seeds_to_candidates(
    candidates: dict[str, dict[str, Any]],
    seeds: list[dict[str, Any]],
    page_url: str = "https://www.facebook.com/tedxneu",
) -> int:
    """Upgrade candidate URLs & 5+ albumPhotoFbids from residential permalink_seed.json."""
    if not seeds:
        return 0
    upgraded = 0
    for cand in candidates.values():
        c_ct = int(cand.get("creationTime") or 0)
        c_date = str(cand.get("publishedAt") or "")
        c_fp = title_fingerprint(str(cand.get("title") or ""))
        c_url = str(cand.get("url") or "")
        matched_seed = None
        for s in seeds:
            s_url = str(s.get("permalinkUrl") or "").strip()
            if not is_canonical_post_url(s_url, page_url):
                continue
            s_ct = int(s.get("creationTime") or 0)
            s_date = str(s.get("dateVn") or "")
            s_fp = title_fingerprint(str(s.get("titleHint") or ""))
            if c_url and normalize_url_key(c_url) == normalize_url_key(s_url):
                matched_seed = s
                break
            if c_ct and s_ct and abs(c_ct - s_ct) <= 180:
                matched_seed = s
                break
            if c_fp and s_fp and len(s_fp) >= 16 and (c_fp.startswith(s_fp[:18]) or s_fp.startswith(c_fp[:18])):
                matched_seed = s
                break
        if not matched_seed:
            continue
        s_url = str(matched_seed.get("permalinkUrl") or "").strip()
        if not is_canonical_post_url(c_url, page_url):
            cand["url"] = s_url
            upgraded += 1
        # Guard against cross-post album contamination:
        # Single-photo / Video / Reel posts MUST NEVER be converted to Album or inherit albumPhotoFbids.
        is_album_cand = (
            str(cand.get("mediaType") or "") == "Album"
            and int(cand.get("attachmentCount") or 1) >= 2
        )
        if is_album_cand:
            seed_fbids = [
                str(x).strip()
                for x in (matched_seed.get("albumPhotoFbids") or [])
                if str(x).strip().isdigit()
            ]
            prev_fbids = [str(x).strip() for x in (cand.get("albumPhotoFbids") or []) if str(x).strip().isdigit()]
            # If candidate already has Page Plugin fbids, verify overlap or same creation_time before merging
            overlap_ok = (not prev_fbids) or bool(set(prev_fbids) & set(seed_fbids)) or (
                c_ct and int(matched_seed.get("creationTime") or 0) and abs(c_ct - int(matched_seed.get("creationTime") or 0)) <= 180
            )
            if overlap_ok and len(seed_fbids) > len(prev_fbids):
                cand["albumPhotoFbids"] = seed_fbids
                if len(seed_fbids) >= 5 and len(prev_fbids) < 5:
                    cand["upgradedAlbumFbids"] = True
                upgraded += 1
    return upgraded


def verify_and_heal_item_urls(
    items: list[dict[str, Any]],
    seeds: list[dict[str, Any]],
    page_url: str = "https://www.facebook.com/tedxneu",
    og_cache: dict[str, tuple[str, str, str | None]] | None = None,
) -> tuple[int, int]:
    """Verify canonical post URLs against Facebook og:description; heal mismatches and force image refresh."""
    cache = og_cache if og_cache is not None else {}
    healed = 0
    upgraded = 0
    seed_urls: list[tuple[str, dict[str, Any]]] = []
    seen_s: set[str] = set()
    for s in seeds:
        su = str(s.get("permalinkUrl") or "").strip()
        if not is_canonical_post_url(su, page_url):
            continue
        sk = normalize_url_key(su)
        if sk not in seen_s:
            seen_s.add(sk)
            seed_urls.append((su, s))

    # First pass: verify existing canonical URLs & record 1-to-1 ownership
    owned_urls: set[str] = set()
    for item in items:
        url = str(item.get("url") or "").strip()
        title = str(item.get("title") or "")
        raw_msg = str(item.get("rawMessage") or "")
        if is_canonical_post_url(url, page_url):
            u_key = normalize_url_key(url)
            _, og_desc, _ = fetch_og_meta(url, cache)
            if og_matches_post(og_desc, title, raw_msg) is False or u_key in owned_urls:
                print(f"[heal] Mismatched URL on {item.get('postId')} ({title[:40]}): resetting {url}")
                item["url"] = page_url
                item["forceImageRefresh"] = True
                healed += 1
            else:
                owned_urls.add(u_key)

    # Second pass: upgrade any remaining generic URLs using verified unowned seeds
    for item in items:
        url = str(item.get("url") or "").strip()
        if is_canonical_post_url(url, page_url) or not seed_urls:
            continue
        title = str(item.get("title") or "")
        raw_msg = str(item.get("rawMessage") or "")
        pub = str(item.get("publishedAt") or "")
        c_ct = int(item.get("creationTime") or 0)
        c_fp = title_fingerprint(title)
        for su, s in seed_urls:
            su_key = normalize_url_key(su)
            if su_key in owned_urls:
                continue
            s_date = str(s.get("dateVn") or "")
            s_ct = int(s.get("creationTime") or 0)
            s_fp = title_fingerprint(str(s.get("titleHint") or ""))
            if s_date and pub and s_date != pub and not (c_ct and s_ct and abs(c_ct - s_ct) <= 86400):
                continue
            _, og_desc, _ = fetch_og_meta(su, cache)
            og_res = og_matches_post(og_desc, title, raw_msg)
            if og_res is False:
                continue
            hint_match = bool(c_fp and s_fp and len(s_fp) >= 16 and (c_fp.startswith(s_fp[:18]) or s_fp.startswith(c_fp[:18])))
            ct_match = bool(c_ct and s_ct and abs(c_ct - s_ct) <= 180)
            if og_res is True or (og_res is None and (hint_match or ct_match)):
                item["url"] = su
                item["forceImageRefresh"] = True
                owned_urls.add(su_key)
                upgraded += 1
                print(f"[heal] Verified canonical URL for {item.get('postId')}: {su}")
                break
    return healed, upgraded


def fetch_graph_api_posts(page_id: str, token: str, limit: int = 10) -> list[dict[str, Any]]:
    """Optional Tier-1 official Meta Graph API fetch when FB_PAGE_ACCESS_TOKEN is configured."""
    if not token:
        return []
    import urllib.parse

    q = urllib.parse.urlencode(
        {
            "fields": "id,message,full_picture,created_time,permalink_url,attachments{subattachments{target{id},media{image{src}}}}",
            "limit": str(limit),
            "access_token": token,
        }
    )
    url = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(page_id)}/posts?{q}"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    out: list[dict[str, Any]] = []
    for p in data.get("data") or []:
        if not isinstance(p, dict) or not p.get("permalink_url"):
            continue
        raw_ct = str(p.get("created_time") or "")
        try:
            dt_obj = dt.datetime.fromisoformat(raw_ct.replace("Z", "+00:00")).astimezone(VN_TZ)
            ct = int(dt_obj.timestamp())
            date_vn = dt_obj.strftime("%Y-%m-%d")
        except Exception:
            continue
        sub_nodes = (
            ((p.get("attachments") or {}).get("data") or [{}])[0]
            .get("subattachments", {})
            .get("data", [])
        )
        fbids = [
            str((sn.get("target") or {}).get("id") or "")
            for sn in sub_nodes
            if str((sn.get("target") or {}).get("id") or "").isdigit()
        ]
        sub_imgs = [
            str(((sn.get("media") or {}).get("image") or {}).get("src") or "")
            for sn in sub_nodes
            if ((sn.get("media") or {}).get("image") or {}).get("src")
        ]
        raw_id = str(p.get("id") or "")
        pid = raw_id.split("_")[-1] if "_" in raw_id else raw_id
        out.append(
            {
                "post_id": pid,
                "permalink_url": str(p["permalink_url"]).strip(),
                "creation_time": ct,
                "date_vn": date_vn,
                "message": str(p.get("message") or "").strip(),
                "media_type": "Album" if len(sub_nodes) >= 2 else "Photo",
                "attachment_count": max(1, len(sub_nodes)),
                "thumbnail_url": p.get("full_picture"),
                "album_photo_fbids": fbids,
                "album_photo_urls": sub_imgs,
            }
        )
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync latest 15 TEDx NEU Facebook posts & local thumbnails")
    parser.add_argument("--url", default="https://www.facebook.com/tedxneu")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--rebuild-collages", action="store_true", help="Force rebuilding multi-photo Album collages")
    args = parser.parse_args()

    live_stories: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {}
    dom_links: list[dict[str, str]] = []

    # 0. Optional Tier-1 Official Meta Graph API when FB_PAGE_ACCESS_TOKEN is configured
    fb_token = os.environ.get("FB_PAGE_ACCESS_TOKEN", "").strip()
    fb_page_id = os.environ.get("FB_PAGE_ID", "tedxneu").strip() or "tedxneu"
    if fb_token:
        try:
            graph_posts = fetch_graph_api_posts(fb_page_id, fb_token, limit=10)
            for gp in graph_posts:
                live_stories[gp["post_id"]] = (gp, None)
            if graph_posts:
                print(f"[info] Official Graph API yielded {len(graph_posts)} posts (latest={graph_posts[0]['date_vn']}).")
        except Exception as exc_g:
            print(f"[warn] Graph API fetch skipped: {exc_g}")

    # 1. Try Playwright SSR + GraphQL (non-fatal if GraphQL is rate-limited; honors optional FB_SSR_PROXY)
    ssr_proxy = os.environ.get("FB_SSR_PROXY", "").strip()
    try:
        with sync_playwright() as p:
            launch_kwargs: dict[str, Any] = {"headless": True}
            if ssr_proxy:
                launch_kwargs["proxy"] = {"server": ssr_proxy}
            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                locale="vi-VN",
                viewport={"width": 1280, "height": 900},
                user_agent=FETCH_HEADERS["User-Agent"],
            )
            page = context.new_page()
            try:
                _, ssr_stories, base_params, base_vars = bootstrap_session(page, args.url)
                dom_links = extract_dom_post_permalinks(page, args.url)
                for raw_story in ssr_stories.values():
                    norm = normalize_story(raw_story)
                    if norm:
                        live_stories[norm["post_id"]] = (norm, raw_story)

                cursor = None
                for _ in range(2):
                    variables = dict(base_vars)
                    variables["cursor"] = cursor
                    variables["beforeTime"] = None
                    variables["afterTime"] = None
                    variables["count"] = 10
                    variables["omitPinnedPost"] = False
                    resp = fetch_graphql_page(page, base_params, variables)
                    if resp.get("status") != 200:
                        break
                    chunks = parse_ndjson(resp.get("text", ""))
                    if any("errors" in ch and ch["errors"] for ch in chunks):
                        break
                    raw_stories: dict[str, dict[str, Any]] = {}
                    for ch in chunks:
                        find_stories_recursive(ch, raw_stories)
                    for raw_story in raw_stories.values():
                        norm = normalize_story(raw_story)
                        if norm:
                            live_stories[norm["post_id"]] = (norm, raw_story)
                    page_info = extract_page_info(chunks)
                    if not page_info or not page_info.get("has_next_page"):
                        break
                    cursor = page_info.get("end_cursor")
                    if not cursor:
                        break
            except Exception as exc:
                # Fallback to SSR only from page content if GraphQL bootstrap failed
                try:
                    if not dom_links:
                        dom_links = extract_dom_post_permalinks(page, args.url)
                    _, ssr_stories = extract_ssr_meta_and_stories(page.content())
                    for raw_story in ssr_stories.values():
                        norm = normalize_story(raw_story)
                        if norm:
                            live_stories[norm["post_id"]] = (norm, raw_story)
                except Exception:
                    pass
                print(f"[info] GraphQL pagination skipped ({exc}); using SSR + dataset merge.")
            finally:
                browser.close()
    except Exception as exc:
        print(f"[warn] Playwright launch issue ({exc}); trying HTTP SSR fallback.")
        try:
            req = urllib.request.Request(args.url, headers=FETCH_HEADERS)
            html_body = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", errors="ignore")
            _, ssr_stories = extract_ssr_meta_and_stories(html_body)
            for raw_story in ssr_stories.values():
                norm = normalize_story(raw_story)
                if norm:
                    live_stories[norm["post_id"]] = (norm, raw_story)
        except Exception as exc2:
            print(f"[warn] HTTP SSR fallback failed: {exc2}")

    # 1b. Also check /reels/ SSR if GraphQL didn't return multiple stories (catches newly posted Reels)
    if len(live_stories) < 2:
        try:
            reels_url = args.url.rstrip("/") + "/reels/"
            req = urllib.request.Request(reels_url, headers=FETCH_HEADERS)
            reels_html = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", errors="ignore")
            _, reel_stories = extract_ssr_meta_and_stories(reels_html)
            for raw_story in reel_stories.values():
                norm = normalize_story(raw_story)
                if norm and norm["post_id"] not in live_stories:
                    # /reels/ SSR omits permalink_url; construct /reel/{video_id}/ when available
                    if norm["permalink_url"].endswith(f"/posts/{norm['post_id']}"):
                        cs = raw_story.get("comet_sections") or {}
                        cstory = get_nested(cs, "content", "story", default={}) or {}
                        atts = cstory.get("attachments") or raw_story.get("attachments") or []
                        first_att = atts[0] if atts and isinstance(atts[0], dict) else {}
                        vid_id = (
                            get_nested(first_att, "styles", "attachment", "media", "id")
                            or get_nested(first_att, "styles", "attachment", "target", "id")
                            or get_nested(first_att, "target", "id")
                        )
                        if vid_id and str(vid_id).isdigit():
                            norm["permalink_url"] = f"https://www.facebook.com/reel/{vid_id}/"
                            norm["media_type"] = "Reel"
                    live_stories[norm["post_id"]] = (norm, raw_story)
        except Exception as exc_reel:
            print(f"[info] Reels SSR check skipped ({exc_reel})")

    # 1b. Always merge Official Facebook Page Plugin timeline (crucial on VPS when SSR returns only older/pinned posts)
    try:
        pp_posts = fetch_page_plugin_posts(args.url)
        existing_cts = [int(st[0].get("creation_time") or 0) for st in live_stories.values()]
        added_pp = 0
        for pp in pp_posts:
            pid = str(pp["post_id"])
            pp_ct = int(pp.get("creation_time") or 0)
            if pid in live_stories or (pp_ct and any(abs(pp_ct - ect) <= 120 for ect in existing_cts)):
                continue
            if not is_canonical_post_url(str(pp.get("permalink_url") or ""), args.url) and dom_links:
                matched_dom = match_dom_permalink_for_message(str(pp.get("message") or ""), dom_links)
                if matched_dom:
                    pp["permalink_url"] = matched_dom
            live_stories[pid] = (pp, None)
            existing_cts.append(pp_ct)
            added_pp += 1
        if pp_posts:
            print(f"[info] Page Plugin yielded {len(pp_posts)} posts (added={added_pp}, latest={pp_posts[0]['date_vn']}).")
    except Exception as exc_pp:
        print(f"[warn] Page Plugin fallback failed: {exc_pp}")

    # 2. Build merged candidate pool from live_stories + reports/tedxneu_fanpage_posts.json + existing server/fanpageUpdates.json
    candidates: dict[str, dict[str, Any]] = {}

    now_vn = dt.datetime.now(VN_TZ)
    year_start = f"{now_vn.year}-01-01"

    posts_json_path = ROOT / "reports" / "tedxneu_fanpage_posts.json"
    if posts_json_path.exists():
        try:
            ds = json.loads(posts_json_path.read_text(encoding="utf-8"))
            for p in ds.get("posts", []):
                if str(p.get("date_vn") or "") < year_start:
                    continue
                pid = str(p.get("post_id") or "")
                if not pid:
                    continue
                title, summary, ticker_text = format_card_copy(p.get("message", ""), 1)
                card_tag, ticker_tag = classify_tags(
                    sanitize_brand_casing(p.get("message", "")), p.get("media_type", "")
                )
                tfp_p = title_fingerprint(title)
                if any(
                    v.get("publishedAt") == p.get("date_vn", "")
                    and tfp_p
                    and (
                        title_fingerprint(v.get("title", "")).startswith(tfp_p[:18])
                        or tfp_p.startswith(title_fingerprint(v.get("title", ""))[:18])
                    )
                    for k, v in candidates.items()
                    if k != pid
                ):
                    continue
                candidates[pid] = {
                    "postId": pid,
                    "creationTime": int(p.get("creation_time") or 0),
                    "publishedAt": p.get("date_vn", ""),
                    "url": p.get("permalink_url", ""),
                    "tag": card_tag,
                    "tickerTag": ticker_tag,
                    "title": title,
                    "summary": summary,
                    "tickerText": ticker_text,
                    "rawMessage": p.get("message", ""),
                    "mediaType": p.get("media_type", ""),
                    "attachmentCount": int(p.get("attachment_count") or 1),
                    "thumbnailUrl": p.get("thumbnail_url"),
                    "albumPhotoFbids": p.get("album_photo_fbids") or [],
                    "rawStory": None,
                    "existingImagePath": None,
                }
        except Exception as exc:
            print(f"[warn] failed reading {posts_json_path}: {exc}")

    server_json_path = ROOT / "server" / "fanpageUpdates.json"
    if server_json_path.exists():
        try:
            prev = json.loads(server_json_path.read_text(encoding="utf-8"))
            used_img_rels: set[str] = set()
            for p in prev.get("posts", []):
                # Strictly ignore extended/non-official/legacy-polluted records so they never impersonate TEDx NEU posts
                if p.get("kind") == "extended" or p.get("sourceId") not in (None, "", "tedx-neu"):
                    continue
                pid = str(p.get("postId") or "").strip()
                url = str(p.get("url") or "").strip()
                if pid.startswith(("legacy-", "ext-", "eco-")) or "facebook.com" not in url.lower():
                    continue
                pub = str(p.get("publishedAt") or "")
                tfp = title_fingerprint(str(p.get("title") or ""))
                u_key = normalize_url_key(url)
                fbid_match = re.search(r"[?&]fbid=(\d+)", url)
                u_fbid = fbid_match.group(1) if fbid_match else ""

                matched = pid if pid and pid in candidates else None
                if not matched:
                    matched = next(
                        (
                            k
                            for k, v in candidates.items()
                            if normalize_url_key(v["url"]) == u_key
                            or (u_fbid and (k == u_fbid or u_fbid in str(v.get("url") or "")))
                            or (
                                pub
                                and v["publishedAt"] == pub
                                and tfp
                                and (
                                    title_fingerprint(v["title"]).startswith(tfp[:18])
                                    or tfp.startswith(title_fingerprint(v["title"])[:18])
                                )
                            )
                        ),
                        None,
                    )
                img_rel = str(p.get("image") or "").split("?")[0].lstrip("/")
                valid_img = (
                    img_rel
                    if img_rel and "aporia-banner" not in img_rel and img_rel not in used_img_rels
                    else None
                )
                if matched:
                    if valid_img and not candidates[matched].get("existingImagePath"):
                        candidates[matched]["existingImagePath"] = valid_img
                        used_img_rels.add(valid_img)
                    if is_canonical_post_url(url, args.url) and not is_canonical_post_url(
                        str(candidates[matched].get("url") or ""), args.url
                    ):
                        candidates[matched]["url"] = url
                elif pid and pid.isdigit():
                    media_type = "Reel" if "/reel/" in url else "Photo"
                    raw_copy = sanitize_brand_casing(f"{p.get('title', '')}\n{p.get('summary', '')}")
                    card_tag, ticker_tag = classify_tags(raw_copy, media_type)
                    if valid_img:
                        used_img_rels.add(valid_img)
                    candidates[pid] = {
                        "postId": pid,
                        "creationTime": 0,
                        "publishedAt": pub,
                        "url": url,
                        "tag": card_tag,
                        "tickerTag": ticker_tag,
                        "title": p.get("title", ""),
                        "summary": p.get("summary", ""),
                        "tickerText": p.get("title", ""),
                        "mediaType": media_type,
                        "attachmentCount": 1,
                        "thumbnailUrl": None,
                        "rawStory": None,
                        "existingImagePath": valid_img,
                    }
        except Exception as exc:
            print(f"[warn] failed reading {server_json_path}: {exc}")

    # Overlay fresh live_stories (preserving existing curated image path & richer permalink URLs)
    for pid, (norm, raw_story) in live_stories.items():
        prev_cand = candidates.get(pid, {})
        prev_url = str(prev_cand.get("url") or "")
        url = str(norm.get("permalink_url") or "")
        media_type = norm["media_type"]
        if not is_canonical_post_url(url, args.url) and dom_links:
            matched_dom = match_dom_permalink_for_message(str(norm.get("message") or ""), dom_links)
            if matched_dom:
                url = matched_dom
        if (
            (not is_canonical_post_url(url, args.url) or url.endswith(f"/posts/{pid}"))
            and is_canonical_post_url(prev_url, args.url)
        ):
            url = prev_url
            if "/reel/" in url:
                media_type = "Reel"

        title, summary, ticker_text = format_card_copy(norm["message"], 1)
        # Skip duplicate Page Plugin entries that already exist in candidates by date + title fingerprint (or creationTime)
        tfp = title_fingerprint(title)
        norm_ct = int(norm.get("creation_time") or 0)
        dup_key = next(
            (
                k
                for k, v in candidates.items()
                if k != pid
                and (
                    (
                        v.get("publishedAt") == norm["date_vn"]
                        and tfp
                        and (
                            title_fingerprint(v.get("title", "")).startswith(tfp[:18])
                            or tfp.startswith(title_fingerprint(v.get("title", ""))[:18])
                        )
                    )
                    or (norm_ct and int(v.get("creationTime") or 0) and abs(norm_ct - int(v.get("creationTime") or 0)) <= 120)
                )
            ),
            None,
        )
        if dup_key and not raw_story:
            # Preserve full rawMessage & creationTime from Page Plugin even when skipping duplicate key
            if norm.get("message") and len(str(norm["message"])) > len(str(candidates[dup_key].get("rawMessage") or "")):
                candidates[dup_key]["rawMessage"] = norm["message"]
            if norm_ct and not int(candidates[dup_key].get("creationTime") or 0):
                candidates[dup_key]["creationTime"] = norm_ct
            # If the Page Plugin entry resolved a canonical URL via DOM while existing candidate had generic page_url, upgrade it!
            if is_canonical_post_url(url, args.url) and not is_canonical_post_url(
                str(candidates[dup_key].get("url") or ""), args.url
            ):
                candidates[dup_key]["url"] = url
            candidates.pop(pid, None)
            continue
        if dup_key and raw_story:
            old_dup = candidates.pop(dup_key, {})
            if not prev_cand.get("existingImagePath") and old_dup.get("existingImagePath"):
                prev_cand = {**prev_cand, "existingImagePath": old_dup["existingImagePath"]}
            if not is_canonical_post_url(url, args.url) and is_canonical_post_url(
                str(old_dup.get("url") or ""), args.url
            ):
                url = str(old_dup["url"])

        card_tag, ticker_tag = classify_tags(
            sanitize_brand_casing(norm["message"]), media_type
        )
        prev_img = prev_cand.get("existingImagePath")
        candidates[pid] = {
            "postId": pid,
            "creationTime": int(norm["creation_time"]),
            "publishedAt": norm["date_vn"],
            "url": url,
            "tag": card_tag,
            "tickerTag": ticker_tag,
            "title": title,
            "summary": summary,
            "tickerText": ticker_text,
            "rawMessage": norm["message"],
            "mediaType": media_type,
            "attachmentCount": int(norm.get("attachment_count") or 1),
            "thumbnailUrl": norm.get("thumbnail_url") or prev_cand.get("thumbnailUrl"),
            "albumPhotoFbids": norm.get("album_photo_fbids") or [],
            "albumPhotoUrls": norm.get("album_photo_urls") or [],
            "rawStory": raw_story,
            "existingImagePath": prev_img,
        }

    if not candidates:
        raise RuntimeError("No posts available in live scrape or local datasets")

    # Apply residential permalink & 5+ albumPhotoFbids seeds (reports/permalink_seed.json)
    tedx_seeds = load_permalink_seeds("tedx-neu")
    seed_hits = apply_permalink_seeds_to_candidates(candidates, tedx_seeds, args.url)
    if seed_hits:
        print(f"[info] Applied {seed_hits} permalink/album seed upgrade(s) from reports/permalink_seed.json.")

    # Drop any generic-page-URL duplicate when a canonical-URL candidate exists for the same date + title prefix
    canonical_fps = {
        (str(v.get("publishedAt") or ""), title_fingerprint(str(v.get("title") or ""))[:18])
        for v in candidates.values()
        if is_canonical_post_url(str(v.get("url") or ""), args.url)
    }
    for k in list(candidates.keys()):
        v = candidates[k]
        if not is_canonical_post_url(str(v.get("url") or ""), args.url):
            key_fp = (str(v.get("publishedAt") or ""), title_fingerprint(str(v.get("title") or ""))[:18])
            if key_fp[0] and key_fp[1] and key_fp in canonical_fps:
                candidates.pop(k, None)

    current_year_candidates = [
        c for c in candidates.values()
        if str(c.get("publishedAt") or "") >= year_start
        and "facebook.com" in str(c.get("url") or "").lower()
    ]
    top_items = sorted(
        current_year_candidates,
        key=lambda x: (
            x["publishedAt"],
            x["creationTime"],
            int(x["postId"]) if str(x["postId"]).isdigit() else 0,
        ),
        reverse=True,
    )
    if args.limit and args.limit > 0:
        top_items = top_items[: args.limit]

    healed_urls, verified_urls = verify_and_heal_item_urls(top_items, tedx_seeds, args.url)
    if healed_urls or verified_urls:
        print(f"[info] URL self-heal: reset_mismatched={healed_urls}, verified_from_seed={verified_urls}.")

    version_tag = now_vn.strftime("%Y%m%d%H%M")

    img_dirs = [
        d
        for d in (ROOT / "dist" / "assets" / "images", ROOT / "public" / "assets" / "images")
        if d.parent.parent.exists()
    ]
    if not img_dirs:
        img_dirs = [ROOT / "public" / "assets" / "images"]

    # Snapshot any existing news-post-*.jpg (picking highest-res copy across img_dirs) before overwriting
    staged_prev_images = stage_existing_images(img_dirs)

    posts_out: list[dict[str, Any]] = []
    ticker_out: list[dict[str, Any]] = []

    for idx, item in enumerate(top_items, 1):
        pid_str = str(item.get("postId") or "")
        img_filename = f"news-post-{pid_str}.jpg" if pid_str.isdigit() else f"news-post-{idx}.jpg"
        saved_ok = False
        if not args.dry_run:
            saved_ok = resolve_and_save_item_image(
                item=item,
                img_dirs=img_dirs,
                img_filename=img_filename,
                staged_prev_images=staged_prev_images,
                rebuild_collages=args.rebuild_collages,
            )

        image_ref = (
            f"/assets/images/{img_filename}?v={version_tag}"
            if (args.dry_run or saved_ok)
            else "/assets/images/aporia-banner.jpg"
        )

        tag_en, title_en, summary_en = build_english_card_copy(
            item.get("rawMessage") or "",
            item["title"],
            item["summary"],
            item["tag"],
        )

        post_url_clean = args.url if "/photo/?fbid=" in str(item.get("url") or "").lower() else item["url"]
        posts_out.append(
            {
                "id": f"post-{idx}",
                "postId": item["postId"],
                "tag": item["tag"],
                "tagEn": tag_en,
                "title": item["title"],
                "titleEn": title_en,
                "summary": item["summary"],
                "summaryEn": summary_en,
                "image": image_ref,
                "url": post_url_clean,
                "publishedAt": item["publishedAt"],
            }
        )
        if idx <= 3:
            ticker_tag_en_map = {
                "TIN MỚI": "LATEST",
                "TRIỂN LÃM": "EXHIBITION",
                "SỰ KIỆN CHÍNH": "MAIN EVENT",
                "DIỄN GIẢ": "SPEAKER",
                "TUYỂN THÀNH VIÊN": "RECRUITMENT",
                "ĐỐI TÁC": "PARTNER",
                "REELS": "REELS",
                "VIDEO": "VIDEO",
            }
            pub_str = item.get("publishedAt", "")
            rich_ticker = summarize_post_for_ticker(
                "TEDx NEU",
                item.get("rawMessage") or f"{item['title']}\n{item['summary']}",
                pub_str,
            )
            rich_ticker_en = (
                summarize_post_for_ticker("TEDx NEU 2026", f"{title_en}\n{summary_en}", pub_str)
                if title_en and title_en != item["title"]
                else rich_ticker
            )
            t_tag = item["tickerTag"]
            ticker_out.append(
                {
                    "id": f"t-{idx}",
                    "sourceId": "tedx-neu",
                    "tag": t_tag,
                    "tagEn": ticker_tag_en_map.get(t_tag, t_tag),
                    "text": rich_ticker,
                    "textEn": rich_ticker_en,
                    "href": post_url_clean,
                    "publishedAt": pub_str or "",
                }
            )

    # Merge ecosystem ticker items (EEC-NEU, HSV NEU, TEDxHanoi, TEDxFTU Hanoi, TEDx Global)
    eco_cache_path = ROOT / "reports" / "ecosystem_ticker_cache.json"
    eco_items: list[dict[str, Any]] = []
    eco_links: list[dict[str, Any]] = []
    if eco_cache_path.exists():
        try:
            eco_data = json.loads(eco_cache_path.read_text(encoding="utf-8"))
            eco_items = eco_data.get("items") or []
            eco_links = eco_data.get("ecosystemLinks") or []
        except Exception:
            pass
    if not eco_items:
        try:
            import sync_ecosystem_ticker as eco_mod
            eco_items = list(eco_mod.GLOBAL_TEDX_ITEMS)
        except Exception:
            pass

    # Keep newest official TEDx NEU ticker item first; sort the rest (official + ecosystem) by date descending
    lead_official = ticker_out[:1]
    combined = list(ticker_out[1:]) + list(eco_items)
    combined.sort(
        key=lambda x: (
            str(x.get("publishedAt") or "0000-00-00"),
            1 if x.get("sourceId") == "tedx-neu" else 0,
        ),
        reverse=True,
    )
    merged_ticker = lead_official + combined

    # Extended news (other sources, same topics): kept separate from official TEDx NEU `posts_out`
    # so `posts` only ever contains official TEDx NEU posts from the current year.
    extended_posts_out: list[dict[str, Any]] = []
    try:
        import sync_extended_news as ext_mod

        cfg = json.loads(ext_mod.CONFIG_PATH.read_text(encoding="utf-8"))
        share = float(cfg.get("maxExtendedShare") or 0.3)
        health = ext_mod.load_health()
        merged_ticker = [t for t in merged_ticker if ext_mod.is_visible(str(t.get("href") or ""), health)]
        posts_out = [p for p in posts_out if ext_mod.is_visible(str(p.get("url") or ""), health)]
        ext_items: list[dict[str, Any]] = []
        if ext_mod.CACHE_PATH.exists():
            ext_items = [
                it
                for it in json.loads(ext_mod.CACHE_PATH.read_text(encoding="utf-8")).get("items", [])
                if ext_mod.is_visible(str(it.get("href") or ""), health)
            ]
        if hasattr(ext_mod, "interleave_by_source"):
            ext_items = ext_mod.interleave_by_source(ext_items)
        else:
            ext_items.sort(key=lambda x: str(x.get("publishedAt") or ""), reverse=True)

        extended_posts_out = [
            {
                "id": it["id"],
                "postId": "",
                "kind": "extended",
                "sourceId": it["sourceId"],
                "sourceName": it.get("sourceName"),
                "tag": it["tag"],
                "tagEn": it.get("tagEn") or it["tag"],
                "title": it["title"],
                "titleEn": it.get("titleEn") or it["title"],
                "summary": it["summary"],
                "summaryEn": it.get("summaryEn") or it["summary"],
                "url": it["href"],
                "publishedAt": it["publishedAt"],
            }
            for it in ext_items[:6]
        ]

        tick_cap = ext_mod.extended_cap(len(merged_ticker), share)
        ext_ticker = [
            {
                "id": it["id"],
                "sourceId": it["sourceId"],
                "kind": "extended",
                "tag": it["tag"],
                "tagEn": it.get("tagEn") or it["tag"],
                "text": f"{it['tag']} || {it['title']}",
                "textEn": f"{it['tag']} || {it.get('titleEn') or it['title']}",
                "href": it["href"],
                "publishedAt": it["publishedAt"],
            }
            for it in ext_items[:tick_cap]
        ]
        # The newest official ticker item stays first; the rest (official + extended) is ordered by date.
        pinned_tick, rest_tick = merged_ticker[:1], merged_ticker[1:]
        merged_ticker = pinned_tick + sorted(
            rest_tick + ext_ticker,
            key=lambda x: (str(x.get("publishedAt") or "0000-00-00"), 0 if x.get("kind") == "extended" else 1),
            reverse=True,
        )
    except Exception as exc:
        print(f"[warn] extended news merge skipped: {exc}")

    # Red-box tags & ticker text: always "TEDx " (lowercase x, one space before the next word),
    # and enforce strict (sourceId, tag, text, href) coherence + URL deduplication.
    try:
        import sync_extended_news as _ext_norm

        official_tags = {
            "TIN MỚI", "TRIỂN LÃM", "SỰ KIỆN CHÍNH", "DIỄN GIẢ",
            "TUYỂN THÀNH VIÊN", "ĐỐI TÁC", "REELS", "VIDEO",
        }
        clean_ticker: list[dict[str, Any]] = []
        seen_hrefs: set[str] = set()
        for t in merged_ticker:
            for key in ("tag", "tagEn", "text", "textEn"):
                if t.get(key):
                    t[key] = _ext_norm.normalize_tedx(t[key])
            href = str(t.get("href") or "").strip()
            src_id = str(t.get("sourceId") or "tedx-neu")
            if src_id == "tedx-neu":
                if "facebook.com" not in href.lower():
                    continue
                if "/photo/?fbid=" in href.lower():
                    t["href"] = args.url
                    href = args.url
                if t.get("tag") not in official_tags:
                    t["tag"] = "TIN MỚI"
                    t["tagEn"] = "LATEST"
                if "tedx neu" not in str(t.get("text") or "").lower():
                    continue
            else:
                tag_str = str(t.get("tag") or "").strip()
                txt_str = str(t.get("text") or "").strip()
                if tag_str and src_id != "tedx-global" and not txt_str.lower().startswith(tag_str.lower()):
                    t["text"] = f"{tag_str} || {txt_str}"
                tag_en_str = str(t.get("tagEn") or tag_str).strip()
                txt_en_str = str(t.get("textEn") or t.get("text") or "").strip()
                if tag_en_str and src_id != "tedx-global" and not txt_en_str.lower().startswith(tag_en_str.lower()):
                    t["textEn"] = f"{tag_en_str} || {txt_en_str}"
            h_key = normalize_url_key(href) if href else str(t.get("id") or "")
            is_generic_fb_root = (
                "facebook.com/" in h_key.lower()
                and not any(tok in h_key.lower() for tok in ("/posts/", "/reel/", "/videos/", "permalink.php"))
            )
            dedup_key = f"{h_key}#{t.get('id')}" if is_generic_fb_root else h_key
            if dedup_key and dedup_key in seen_hrefs:
                continue
            if dedup_key:
                seen_hrefs.add(dedup_key)
            clean_ticker.append(t)
        merged_ticker = clean_ticker
    except Exception:
        pass

    ticket_status = extract_general_ticket_status(top_items, now_vn=now_vn)
    if ticket_status.get("phase") == "awaiting-general" and server_json_path.exists():
        try:
            prev_ts = json.loads(server_json_path.read_text(encoding="utf-8")).get("ticketStatus")
            if isinstance(prev_ts, dict) and prev_ts.get("phase") == "general-open" and prev_ts.get("url"):
                close_iso = str(prev_ts.get("closesAt") or "")
                still_valid = True
                if close_iso:
                    try:
                        still_valid = now_vn < dt.datetime.fromisoformat(close_iso)
                    except ValueError:
                        still_valid = True
                if still_valid:
                    ticket_status = prev_ts
        except Exception:
            pass

    payload = {
        "source": "fanpage-auto-sync",
        "pageUrl": args.url,
        "updatedAt": now_vn.isoformat(timespec="seconds"),
        "ticketStatus": ticket_status,
        "ticker": merged_ticker,
        "posts": posts_out,
        "extendedPosts": extended_posts_out,
        "ecosystemLinks": eco_links,
    }

    if args.dry_run:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return

    atomic_write_json(server_json_path, payload)
    src_json_path = ROOT / "src" / "data" / "fanpageUpdates.json"
    if src_json_path.parent.exists():
        atomic_write_json(src_json_path, payload)

    print(f"Synced {len(posts_out)} posts at {payload['updatedAt']} (v={version_tag}).")


if __name__ == "__main__":
    main()
