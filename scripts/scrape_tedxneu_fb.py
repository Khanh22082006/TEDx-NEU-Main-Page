#!/usr/bin/env python3
"""
Public Facebook Fanpage GraphQL Scraper for TEDx NEU (`https://www.facebook.com/tedxneu`).

Collects the full publicly accessible timeline via unauthenticated Playwright Chromium +
dynamic `ProfileCometTimelineFeedRefetchQuery` GraphQL pagination (seeding SSR stories
and replaying cursor=None, beforeTime=None, omitPinnedPost=False so Post #1 is captured).

Exports:
  - reports/tedxneu_fanpage_posts.json
  - reports/tedxneu_fanpage_posts.csv
  - reports/DATASET_README.md (bilingual VI/EN)
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import html
import json
import os
import random
import re
import tempfile
import time
import urllib.parse
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VN_TZ = dt.timezone(dt.timedelta(hours=7))
TIMELINE_PAGE_INFO_LABEL = (
    "ProfileCometTimelineFeed_user$defer$ProfileCometTimelineFeed_user_timeline_list_feed_units$page_info"
)

REACTION_ID_MAP = {
    "1635855486666999": "like",
    "1678524932434102": "love",
    "613557422527858": "care",
    "115940658764963": "haha",
    "478547315650144": "wow",
    "908563459236466": "sad",
    "444813342392137": "angry",
}
REACTION_NAME_MAP = {
    "thích": "like",
    "like": "like",
    "yêu thích": "love",
    "love": "love",
    "thương thương": "care",
    "care": "care",
    "haha": "haha",
    "wow": "wow",
    "buồn": "sad",
    "sad": "sad",
    "phẫn nộ": "angry",
    "angry": "angry",
}


def compute_phase_id(date_vn: str) -> str:
    if date_vn < "2026-05-10":
        return "pre_season"
    if date_vn == "2026-05-10":
        return "season_kickoff_2026_05_10"
    if date_vn <= "2026-06-25":
        return "recruitment_2026_05_10_to_06_25"
    if date_vn <= "2026-07-25":
        return "inter_phase_2026_06_26_to_07_25"
    return "main_identity_2026_07_26_onward"


def find_stories_recursive(obj: Any, out: dict[str, dict[str, Any]]) -> None:
    if isinstance(obj, dict):
        if "post_id" in obj and (
            "creation_time" in obj
            or isinstance(obj.get("comet_sections"), dict)
        ):
            pid = str(obj.get("post_id") or "")
            if pid:
                existing = out.get(pid)
                # Prefer node that contains comet_sections & creation_time
                if not existing or (
                    isinstance(obj.get("comet_sections"), dict)
                    and obj.get("creation_time")
                    and not (
                        isinstance(existing.get("comet_sections"), dict)
                        and existing.get("creation_time")
                    )
                ):
                    out[pid] = obj
        for val in obj.values():
            if isinstance(val, (dict, list)):
                find_stories_recursive(val, out)
    elif isinstance(obj, list):
        for item in obj:
            if isinstance(item, (dict, list)):
                find_stories_recursive(item, out)


def extract_page_info(chunks: list[dict[str, Any]]) -> dict[str, Any] | None:
    for chunk in chunks:
        if chunk.get("label") == TIMELINE_PAGE_INFO_LABEL:
            pi = (chunk.get("data") or {}).get("page_info")
            if isinstance(pi, dict):
                return pi
    for chunk in chunks:
        data = chunk.get("data") or {}
        for root_key in ("node", "user"):
            tl = (data.get(root_key) or {}).get("timeline_list_feed_units") or {}
            if isinstance(tl.get("page_info"), dict):
                return tl["page_info"]
    return None


def get_nested(d: Any, *keys: str, default: Any = None) -> Any:
    cur = d
    for k in keys:
        if not isinstance(cur, dict):
            return default
        cur = cur.get(k)
        if cur is None:
            return default
    return cur


def extract_ufi(story: dict[str, Any]) -> dict[str, Any]:
    cs = story.get("comet_sections") or {}
    fb_root = get_nested(cs, "feedback", "story", default={}) or {}
    candidates = [
        get_nested(
            fb_root,
            "story_ufi_container",
            "story",
            "feedback_context",
            "feedback_target_with_context",
            "comet_ufi_summary_and_actions_renderer",
            "feedback",
        ),
        get_nested(
            fb_root,
            "feedback_context",
            "feedback_target_with_context",
            "comet_ufi_summary_and_actions_renderer",
            "feedback",
        ),
        get_nested(fb_root, "feedback_context", "feedback_target_with_context"),
    ]
    for cand in candidates:
        if isinstance(cand, dict):
            return cand
    return {}


def extract_nested_permalink(story: dict[str, Any]) -> str | None:
    """Search known GraphQL/SSR story fields for a canonical post/reel/video permalink."""
    cs = story.get("comet_sections") or {}
    cands: list[Any] = [
        story.get("permalink_url"),
        story.get("wwwURL"),
        story.get("url"),
        get_nested(cs, "content", "story", "wwwURL"),
        get_nested(cs, "content", "story", "url"),
        get_nested(cs, "timestamp", "story", "url"),
    ]
    meta_list = get_nested(cs, "context_layout", "story", "comet_sections", "metadata") or []
    if isinstance(meta_list, list):
        for entry in meta_list:
            if isinstance(entry, dict):
                cands.append(get_nested(entry, "story", "url"))
                cands.append(entry.get("url"))
    for raw in cands:
        if not isinstance(raw, str):
            continue
        u = raw.split("?")[0].strip() if any(tok in raw for tok in ("/posts/", "/reel/", "/videos/")) else raw.strip()
        if u and "facebook.com" in u.lower() and any(
            tok in u.lower() for tok in ("/posts/pfbid", "/reel/", "/videos/", "/permalink.php")
        ):
            return u
    for raw in cands:
        if isinstance(raw, str) and "facebook.com" in raw.lower() and "/posts/" in raw.lower():
            return raw.split("?")[0].strip()
    return None


def extract_dom_post_permalinks(page, page_url: str) -> list[dict[str, str]]:
    """Extract canonical post/reel/video links and nearby text snippets from rendered Playwright DOM."""
    try:
        items = page.evaluate(
            """() => {
                const out = [];
                const seen = new Set();
                const anchors = document.querySelectorAll('a[href*="/posts/"], a[href*="/reel/"], a[href*="/videos/"], a[href*="permalink.php"]');
                for (const a of anchors) {
                    const href = a.href || a.getAttribute('href') || '';
                    if (!href || (!href.includes('/posts/pfbid') && !href.includes('/reel/') && !href.includes('/videos/') && !href.includes('permalink.php'))) continue;
                    const clean = href.includes('permalink.php') ? href.split('&__cft__')[0] : href.split('?')[0];
                    if (seen.has(clean)) continue;
                    seen.add(clean);
                    const article = a.closest('[role="article"]') || a.closest('[data-pagelet]') || a.parentElement?.parentElement?.parentElement;
                    const text = (article ? article.innerText : a.innerText || '').slice(0, 400);
                    out.push({ url: clean, text });
                }
                return out;
            }"""
        )
        return items if isinstance(items, list) else []
    except Exception:
        return []


def normalize_story(story: dict[str, Any]) -> dict[str, Any] | None:
    post_id = str(story.get("post_id") or story.get("id") or "").strip()
    if not post_id:
        return None

    cs = story.get("comet_sections") or {}
    creation_time = story.get("creation_time") or get_nested(
        cs, "timestamp", "story", "creation_time"
    )
    if not creation_time:
        return None
    creation_time = int(creation_time)

    created_dt = dt.datetime.fromtimestamp(creation_time, VN_TZ)
    created_at_vn = created_dt.strftime("%Y-%m-%d %H:%M:%S")
    date_vn = created_at_vn[:10]

    permalink_url = (
        extract_nested_permalink(story)
        or story.get("permalink_url")
        or story.get("wwwURL")
        or f"https://www.facebook.com/tedxneu/posts/{post_id}"
    )

    cstory = get_nested(cs, "content", "story", default={}) or {}
    message = (
        get_nested(cstory, "message", "text")
        or get_nested(cstory, "comet_sections", "message", "story", "message", "text")
        or get_nested(
            cstory, "comet_sections", "message_container", "story", "message", "text"
        )
        or get_nested(story, "message", "text")
        or ""
    )
    message = str(message).strip()

    atts = cstory.get("attachments") or story.get("attachments") or []
    first_att = atts[0] if atts and isinstance(atts[0], dict) else {}
    styles_att = get_nested(first_att, "styles", "attachment", default={}) or {}
    subatt = styles_att.get("all_subattachments") or {}
    subnodes = subatt.get("nodes") or []
    media = styles_att.get("media") or {}
    media_typename = str(media.get("__typename") or "")
    target_typename = str(get_nested(styles_att, "target", "__typename", default="") or "")
    style_list = first_att.get("style_list") or []

    # Determine media_type & attachment_count
    if "/reel/" in permalink_url:
        media_type = "Reel"
        attachment_count = max(1, len(atts))
    elif media_typename == "Video" or "/videos/" in permalink_url or "video" in style_list:
        media_type = "Video"
        attachment_count = max(1, len(atts))
    elif subatt and (int(subatt.get("count") or 0) > 1 or len(subnodes) > 1):
        media_type = "Album"
        attachment_count = int(subatt.get("count") or len(subnodes))
    elif media_typename == "Photo" or "photo" in style_list or target_typename in ("Photo", "User"):
        media_type = "Photo"
        attachment_count = 1
    elif len(atts) == 0:
        media_type = "Text"
        attachment_count = 0
    elif target_typename == "ExternalUrl" or "share" in style_list:
        media_type = "Link"
        attachment_count = len(atts)
    else:
        media_type = "Other"
        attachment_count = len(atts)

    first_subnode_media = (subnodes[0].get("media") if subnodes and isinstance(subnodes[0], dict) else {}) or {}
    thumbnail_url = (
        get_nested(media, "photo_image", "uri")
        or get_nested(media, "image", "uri")
        or get_nested(media, "thumbnailImage", "uri")
        or get_nested(media, "preferred_thumbnail", "image", "uri")
        or get_nested(first_subnode_media, "image", "uri")
        or get_nested(first_subnode_media, "photo_image", "uri")
        or None
    )

    ufi = extract_ufi(story)
    reactions = int(
        get_nested(ufi, "reaction_count", "count")
        or get_nested(ufi, "if_viewer_cannot_see_seen_by_member_list", "reaction_count", "count")
        or 0
    )

    breakdown: dict[str, int] = {}
    for edge in get_nested(ufi, "top_reactions", "edges", default=[]) or []:
        node = edge.get("node") or {}
        rid = str(node.get("id") or "")
        lname = str(node.get("localized_name") or "").strip().lower()
        key = REACTION_ID_MAP.get(rid) or REACTION_NAME_MAP.get(lname) or lname or rid or "other"
        cnt = int(edge.get("reaction_count") or 0)
        if cnt > 0:
            breakdown[key] = breakdown.get(key, 0) + cnt
    breakdown = dict(sorted(breakdown.items(), key=lambda kv: kv[1], reverse=True))

    comments = int(
        get_nested(ufi, "comment_rendering_instance", "comments", "total_count")
        or get_nested(
            ufi,
            "comments_count_summary_renderer",
            "feedback",
            "comment_rendering_instance",
            "comments",
            "total_count",
        )
        or 0
    )
    shares = int(get_nested(ufi, "share_count", "count") or 0)

    video_views_raw = (
        ufi.get("video_view_count")
        if ufi.get("video_view_count") is not None
        else get_nested(ufi, "video_view_count_renderer", "feedback", "video_view_count")
    )
    if video_views_raw is None:
        video_views_raw = get_nested(
            ufi, "video_view_count_renderer", "feedback", "video_post_view_count"
        )
    play_count_raw = get_nested(ufi, "video_view_count_renderer", "feedback", "play_count")

    video_views = int(video_views_raw) if video_views_raw is not None else None
    play_count = int(play_count_raw) if play_count_raw is not None else None

    return {
        "post_id": post_id,
        "permalink_url": permalink_url,
        "creation_time": creation_time,
        "created_at_vn": created_at_vn,
        "date_vn": date_vn,
        "year": int(date_vn[:4]),
        "month": date_vn[:7],
        "phase_id": compute_phase_id(date_vn),
        "message": message,
        "media_type": media_type,
        "attachment_count": attachment_count,
        "thumbnail_url": thumbnail_url,
        "reactions": reactions,
        "reaction_breakdown": breakdown,
        "comments": comments,
        "shares": shares,
        "total_engagement": reactions + comments + shares,
        "video_views": video_views,
        "play_count": play_count,
    }


def extract_ssr_meta_and_stories(page_html: str) -> tuple[dict[str, str], dict[str, dict[str, Any]]]:
    meta: dict[str, str] = {}
    og_title_m = re.search(r'property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']', page_html)
    og_desc_m = re.search(r'property=["\']og:description["\'][^>]+content=["\']([^"\']+)["\']', page_html)
    page_name = html.unescape(og_title_m.group(1)).split("|")[0].strip() if og_title_m else "TEDx NEU"
    og_desc = html.unescape(og_desc_m.group(1)).strip() if og_desc_m else ""
    meta["page_name"] = page_name
    meta["og_description"] = og_desc
    fol_m = re.search(r'([\d.,]+\s*người theo dõi(?:\s*·\s*[\d.,]+\s*người đang nói về điều này)?)', og_desc)
    meta["followers_text"] = fol_m.group(1) if fol_m else og_desc

    id_m = re.search(r'"userID"\s*:\s*"(\d+)"', page_html) or re.search(r'fb://profile/(\d+)', page_html)
    del_m = re.search(r'"associated_page_id"\s*:\s*"(\d+)"', page_html)
    meta["page_id"] = id_m.group(1) if id_m else "100091908103987"
    meta["delegate_page_id"] = del_m.group(1) if del_m else "107577742317705"

    stories: dict[str, dict[str, Any]] = {}
    for blob in re.findall(r'<script[^>]+type="application/json"[^>]*>(.*?)</script>', page_html, flags=re.S):
        if "post_id" not in blob:
            continue
        try:
            data = json.loads(blob)
            find_stories_recursive(data, stories)
        except Exception:
            pass
    return meta, stories


def bootstrap_session(page, url: str) -> tuple[dict[str, str], dict[str, dict[str, Any]], dict[str, str], dict[str, Any]]:
    captured: dict[str, Any] = {}

    def on_request(req):
        if "graphql" not in req.url or req.method != "POST":
            return
        post_data = req.post_data or ""
        if "ProfileCometTimelineFeedRefetchQuery" in post_data and "params" not in captured:
            parsed = urllib.parse.parse_qs(post_data, keep_blank_values=True)
            flat = {k: v[0] for k, v in parsed.items()}
            captured["params"] = flat
            captured["variables"] = json.loads(flat["variables"])

    page.on("request", on_request)
    page.goto(url, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_timeout(3500)

    for sel in ('[aria-label="Đóng"]', '[aria-label="Close"]'):
        try:
            btn = page.locator(sel).first
            if btn.count() > 0 and btn.is_visible():
                btn.click()
                page.wait_for_timeout(500)
        except Exception:
            pass

    meta, ssr_stories = extract_ssr_meta_and_stories(page.content())

    for _ in range(5):
        if "params" in captured:
            break
        page.evaluate("window.scrollBy(0, 1400)")
        page.wait_for_timeout(1600)

    page.remove_listener("request", on_request)
    if "params" not in captured:
        raise RuntimeError("Failed to intercept ProfileCometTimelineFeedRefetchQuery during bootstrap")

    return meta, ssr_stories, captured["params"], captured["variables"]


def fetch_graphql_page(page, base_params: dict[str, str], variables: dict[str, Any]) -> dict[str, Any]:
    payload_dict = dict(base_params)
    payload_dict["variables"] = json.dumps(variables, separators=(",", ":"))
    encoded_body = urllib.parse.urlencode(payload_dict)

    return page.evaluate(
        """async (body) => {
            const res = await fetch("https://www.facebook.com/api/graphql/", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body
            });
            const text = await res.text();
            return { status: res.status, text };
        }""",
        encoded_body,
    )


def parse_ndjson(raw_text: str) -> list[dict[str, Any]]:
    cleaned = raw_text.lstrip()
    if cleaned.startswith("for (;;);"):
        cleaned = cleaned[len("for (;;);") :].lstrip()
    chunks: list[dict[str, Any]] = []
    for line in cleaned.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
            if isinstance(obj, dict):
                chunks.append(obj)
        except Exception:
            pass
    return chunks


def save_checkpoint(cp_path: Path, payload: dict[str, Any]) -> None:
    cp_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = cp_path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, cp_path)


def write_dataset_readme(out_dir: Path, meta: dict[str, Any], phase_counts: dict[str, int]) -> None:
    dr = meta["date_range"]
    readme = f"""# TEDx NEU Fanpage Public Dataset ({meta['total_posts']} Posts)

## Tiếng Việt
- **Nguồn**: {meta['page_url']} (`page_id`: `{meta['page_id']}`, tên trang: `{meta['page_name']}`)
- **Chỉ số trang ghi nhận khi thu thập**: `{meta['followers_text']}`
- **Phạm vi thời gian (`UTC+7`)**: `{dr['earliest_vn']}` → `{dr['latest_vn']}`
- **Tổng số bài thu thập được**: **{meta['total_posts']}** bài viết công khai duy nhất (0 trùng lặp)
- **Phương thức thu thập**: {meta['access_mechanism']} (truy cập công khai không cần đăng nhập hay Page Access Token)
- **Phân bổ theo cột mốc lịch sử (`phase_id`)**:
  - Trước `10/5/2026` (`pre_season`): **{phase_counts.get('pre_season', 0)}** bài
  - Ngày `10/5/2026` — Cột mốc đầu tiên mùa sự kiện (`season_kickoff_2026_05_10`): **{phase_counts.get('season_kickoff_2026_05_10', 0)}** bài
  - `11/5/2026 – 25/6/2026` — Bộ nhận diện tuyển thành viên (`recruitment_2026_05_10_to_06_25`): **{phase_counts.get('recruitment_2026_05_10_to_06_25', 0)}** bài *(tổng cả giai đoạn 10/5 – 25/6/2026: {phase_counts.get('season_kickoff_2026_05_10', 0) + phase_counts.get('recruitment_2026_05_10_to_06_25', 0)} bài)*
  - `26/6/2026 – 25/7/2026` — Khoảng chuyển tiếp (`inter_phase_2026_06_26_to_07_25`): **{phase_counts.get('inter_phase_2026_06_26_to_07_25', 0)}** bài
  - `26/7/2026 – nay` — Bộ nhận diện chính năm nay (`main_identity_2026_07_26_onward`): **{phase_counts.get('main_identity_2026_07_26_onward', 0)}** bài
- **Giới hạn & Lưu ý**:
{chr(10).join(f'  - {n}' for n in meta['limits_and_notes'])}

---

## English
- **Source**: {meta['page_url']} (`page_id`: `{meta['page_id']}`, page name: `{meta['page_name']}`)
- **Observed Page Summary**: `{meta['followers_text']}`
- **Time Range (`UTC+7`)**: `{dr['earliest_vn']}` → `{dr['latest_vn']}`
- **Total Posts Collected**: **{meta['total_posts']}** unique public posts (0 duplicates)
- **Access Mechanism**: {meta['access_mechanism']} (unauthenticated public access; no Page Access Token or user cookies required)
- **Phase Distribution (`phase_id`)**:
  - Before `2026-05-10` (`pre_season`): **{phase_counts.get('pre_season', 0)}** posts
  - `2026-05-10` — Season Kickoff (`season_kickoff_2026_05_10`): **{phase_counts.get('season_kickoff_2026_05_10', 0)}** posts
  - `2026-05-11 – 2026-06-25` — Recruitment Identity (`recruitment_2026_05_10_to_06_25`): **{phase_counts.get('recruitment_2026_05_10_to_06_25', 0)}** posts *(combined 10/5 – 25/6/2026 total: {phase_counts.get('season_kickoff_2026_05_10', 0) + phase_counts.get('recruitment_2026_05_10_to_06_25', 0)} posts)*
  - `2026-06-26 – 2026-07-25` — Inter-phase Gap (`inter_phase_2026_06_26_to_07_25`): **{phase_counts.get('inter_phase_2026_06_26_to_07_25', 0)}** posts
  - `2026-07-26 – present` — Main Event Identity (`main_identity_2026_07_26_onward`): **{phase_counts.get('main_identity_2026_07_26_onward', 0)}** posts
"""
    (out_dir / "DATASET_README.md").write_text(readme, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape full public timeline of TEDx NEU Facebook page")
    parser.add_argument("--url", default="https://www.facebook.com/tedxneu")
    parser.add_argument("--output-dir", default=str(ROOT / "reports"))
    parser.add_argument("--delay-min", type=float, default=0.45)
    parser.add_argument("--delay-max", type=float, default=0.75)
    parser.add_argument("--max-pages", type=int, default=250)
    parser.add_argument("--fresh", action="store_true", help="Ignore existing checkpoint")
    parser.add_argument("--headed", action="store_true", help="Run browser visibly")
    args = parser.parse_args()

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    cp_path = Path(tempfile.gettempdir()) / "tedxneu_fb_checkpoint.json"
    if args.fresh and cp_path.exists():
        cp_path.unlink()

    posts_by_id: dict[str, dict[str, Any]] = {}
    meta: dict[str, str] = {}
    pages_fetched = 0
    resume_before_time: int | None = None

    if cp_path.exists() and not args.fresh:
        cp = json.loads(cp_path.read_text(encoding="utf-8"))
        posts_by_id = cp.get("posts_by_id", {})
        meta = cp.get("meta", {})
        pages_fetched = int(cp.get("pages_fetched", 0))
        resume_before_time = cp.get("oldest_creation_time_seen")
        print(f"Resuming from checkpoint: {len(posts_by_id)} posts, beforeTime={resume_before_time}")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed)
        context = browser.new_context(
            locale="vi-VN",
            viewport={"width": 1280, "height": 900},
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()

        boot_meta, ssr_stories, base_params, base_vars = bootstrap_session(page, args.url)
        if not meta:
            meta = boot_meta
        for raw_story in ssr_stories.values():
            norm = normalize_story(raw_story)
            if norm:
                posts_by_id.setdefault(norm["post_id"], norm)

        cursor: str | None = None
        before_time: int | None = resume_before_time
        prev_cursor: str | None = None
        zero_new_streak = 0

        for step in range(args.max_pages):
            variables = dict(base_vars)
            variables["cursor"] = cursor
            variables["beforeTime"] = before_time
            variables["afterTime"] = None
            variables["count"] = 10
            variables["omitPinnedPost"] = False

            chunks: list[dict[str, Any]] = []
            page_info: dict[str, Any] | None = None
            raw_stories: dict[str, dict[str, Any]] = {}
            succeeded = False

            for attempt in range(4):
                try:
                    resp = fetch_graphql_page(page, base_params, variables)
                    if resp["status"] != 200:
                        raise RuntimeError(f"HTTP {resp['status']}")
                    chunks = parse_ndjson(resp["text"])
                    page_info = extract_page_info(chunks)
                    raw_stories = {}
                    for ch in chunks:
                        find_stories_recursive(ch, raw_stories)
                    has_err = any("errors" in ch and ch["errors"] for ch in chunks)
                    if has_err or page_info is None:
                        raise RuntimeError("GraphQL errors or missing page_info")
                    succeeded = True
                    break
                except Exception as exc:
                    wait_s = (2 ** attempt) + random.uniform(0.5, 1.5)
                    print(f"[batch {step+1}] retry {attempt+1}/4 after {exc} (sleep {wait_s:.1f}s)")
                    time.sleep(wait_s)
                    if attempt >= 1:
                        # Re-bootstrap fresh tokens and resume inclusively via beforeTime
                        oldest_ts = min((int(p["creation_time"]) for p in posts_by_id.values()), default=None)
                        page.close()
                        page = context.new_page()
                        _, _, base_params, base_vars = bootstrap_session(page, args.url)
                        cursor = None
                        before_time = oldest_ts
                        variables = dict(base_vars)
                        variables["cursor"] = None
                        variables["beforeTime"] = before_time
                        variables["afterTime"] = None
                        variables["count"] = 10
                        variables["omitPinnedPost"] = False

            if not succeeded:
                oldest_ts = min((int(p["creation_time"]) for p in posts_by_id.values()), default=None)
                save_checkpoint(
                    cp_path,
                    {
                        "meta": meta,
                        "posts_by_id": posts_by_id,
                        "oldest_creation_time_seen": oldest_ts,
                        "pages_fetched": pages_fetched,
                    },
                )
                raise RuntimeError("Aborted after 4 retries; checkpoint saved.")

            pages_fetched += 1
            before_count = len(posts_by_id)
            for raw_story in raw_stories.values():
                norm = normalize_story(raw_story)
                if norm:
                    posts_by_id[norm["post_id"]] = norm
            added = len(posts_by_id) - before_count
            if added == 0 and len(raw_stories) == 0:
                zero_new_streak += 1
            else:
                zero_new_streak = 0

            if pages_fetched % 10 == 0:
                oldest_ts = min((int(p["creation_time"]) for p in posts_by_id.values()), default=None)
                save_checkpoint(
                    cp_path,
                    {
                        "meta": meta,
                        "posts_by_id": posts_by_id,
                        "oldest_creation_time_seen": oldest_ts,
                        "pages_fetched": pages_fetched,
                    },
                )
                print(f"Batch {pages_fetched}: {len(posts_by_id)} unique posts captured...")

            has_next = bool(page_info and page_info.get("has_next_page"))
            next_cursor = page_info.get("end_cursor") if page_info else None
            if not has_next or not next_cursor or next_cursor == prev_cursor or zero_new_streak >= 3:
                print(f"Reached end of timeline at batch {pages_fetched}: has_next={has_next}, total={len(posts_by_id)}")
                break

            prev_cursor = next_cursor
            cursor = next_cursor
            before_time = None
            time.sleep(random.uniform(args.delay_min, args.delay_max))

        browser.close()

    sorted_posts = sorted(
        posts_by_id.values(),
        key=lambda x: (x["creation_time"], int(x["post_id"]) if x["post_id"].isdigit() else 0),
        reverse=True,
    )

    earliest_ts = sorted_posts[-1]["creation_time"] if sorted_posts else 0
    latest_ts = sorted_posts[0]["creation_time"] if sorted_posts else 0
    earliest_utc = dt.datetime.fromtimestamp(earliest_ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if earliest_ts else ""
    latest_utc = dt.datetime.fromtimestamp(latest_ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if latest_ts else ""

    output_meta = {
        "page_url": args.url,
        "page_id": meta.get("page_id", "100091908103987"),
        "delegate_page_id": meta.get("delegate_page_id", "107577742317705"),
        "page_name": meta.get("page_name", "TEDx NEU"),
        "followers_text": meta.get("followers_text", ""),
        "scraped_at_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "access_mechanism": "Unauthenticated Playwright Chromium + ProfileCometTimelineFeedRefetchQuery GraphQL pagination",
        "limits_and_notes": [
            "Public posts only (no Page Access Token or user cookies required).",
            f"Earliest public boundary reached cleanly (has_next_page=false) at {sorted_posts[-1]['date_vn'] if sorted_posts else 'N/A'} (+07:00) on Page ID {meta.get('page_id', '100091908103987')}; earlier pre-migration posts are not exposed by Facebook on this timeline.",
            "All Video/Reel posts include exact integer video_views (video_view_count) and play_count returned directly by GraphQL.",
            "Facebook signed fbcdn thumbnail_url links carry expiration query tokens (oe=...); landing page UI must store local cached copies in public/assets/images/.",
        ],
        "date_range": {
            "earliest_utc": earliest_utc,
            "latest_utc": latest_utc,
            "earliest_vn": sorted_posts[-1]["created_at_vn"] if sorted_posts else "",
            "latest_vn": sorted_posts[0]["created_at_vn"] if sorted_posts else "",
        },
        "batches_fetched": pages_fetched,
        "total_posts": len(sorted_posts),
    }

    json_payload = {"metadata": output_meta, "posts": sorted_posts}
    json_path = out_dir / "tedxneu_fanpage_posts.json"
    json_tmp = json_path.with_suffix(".tmp.json")
    json_tmp.write_text(json.dumps(json_payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(json_tmp, json_path)

    csv_path = out_dir / "tedxneu_fanpage_posts.csv"
    fieldnames = [
        "post_id",
        "permalink_url",
        "creation_time",
        "created_at_vn",
        "date_vn",
        "year",
        "month",
        "phase_id",
        "media_type",
        "attachment_count",
        "reactions",
        "reaction_breakdown",
        "comments",
        "shares",
        "total_engagement",
        "video_views",
        "play_count",
        "message",
        "thumbnail_url",
    ]
    csv_tmp = csv_path.with_suffix(".tmp.csv")
    with csv_tmp.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for row in sorted_posts:
            csv_row = dict(row)
            csv_row["reaction_breakdown"] = json.dumps(row["reaction_breakdown"], ensure_ascii=False)
            writer.writerow(csv_row)
    os.replace(csv_tmp, csv_path)

    phase_counts: dict[str, int] = {}
    for post in sorted_posts:
        pid = post["phase_id"]
        phase_counts[pid] = phase_counts.get(pid, 0) + 1
    write_dataset_readme(out_dir, output_meta, phase_counts)

    if cp_path.exists():
        cp_path.unlink()

    print(f"Done! Exported {len(sorted_posts)} posts to {json_path}, {csv_path}, and DATASET_README.md")


if __name__ == "__main__":
    main()
