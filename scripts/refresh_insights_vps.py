#!/usr/bin/env python3
"""
Scheduled Insights Refresh Script (05:30 · 13:30 · 21:30 UTC+7; cron at 05:25 · 13:25 · 21:25) for TEDx NEU VPS.

1. Fetches live page SSR metadata (followers count + latest stories + Reels + fanpageUpdates.json) from Facebook.
2. Refreshes all new-season posts (date_vn >= "2026-07-26") first, then rotates through a batch of
   40 least-recently-refreshed older posts (including Year 1 posts in reports/tedxneu_year1_2022_posts.json)
   tracked via last_refreshed_at, bounded by a ~3.5-minute (210s) soft time limit so execution finishes
   safely before the :30 UI refresh slot.
3. Atomically updates reports/tedxneu_fanpage_posts.json (and reports/tedxneu_year1_2022_posts.json when modified)
   and runs analyze_tedxneu_fb.main() to hot-update server/fanpageInsights.json.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import analyze_tedxneu_fb  # noqa: E402
from fb_page_plugin_parser import fetch_page_plugin_posts  # noqa: E402
from scrape_tedxneu_fb import (  # noqa: E402
    bootstrap_session,
    extract_ssr_meta_and_stories,
    find_stories_recursive,
    get_nested,
    normalize_story,
)

POSTS_JSON = ROOT / "reports" / "tedxneu_fanpage_posts.json"
YEAR1_JSON = ROOT / "reports" / "tedxneu_year1_2022_posts.json"
UPDATES_JSON = ROOT / "server" / "fanpageUpdates.json"
# Optional seed of fully-resolved stories (real post_id + reaction_breakdown) pushed by deploy_update.py
# from a machine where Facebook SSR works (VPS datacenter IP is often blocked). Consumed once, then removed.
SEED_JSON = ROOT / "reports" / "ssr_seed.json"
INSIGHTS_SCHEDULE_VN = ("05:30", "13:30", "21:30")
CRON_SCHEDULE_VN = ("05:25", "13:25", "21:25")
NEW_SEASON_START_DATE = "2026-07-26"
OLD_POSTS_PER_CYCLE = 40
SOFT_TIME_LIMIT_SECONDS = 210.0
PAGE_URL = "https://www.facebook.com/tedxneu"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Dest": "document",
}


def fetch_html(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def fetch_playwright_stories(url: str = PAGE_URL) -> tuple[dict[str, str], dict[str, dict[str, Any]]]:
    """Fallback when static SSR HTTP fetch yields ssr=0 on VPS: reuse scrape_tedxneu_fb.bootstrap_session."""
    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                locale="vi-VN",
                user_agent=HEADERS["User-Agent"],
            )
            page = context.new_page()
            try:
                try:
                    ssr_meta, ssr_stories, _, _ = bootstrap_session(page, url)
                    return ssr_meta or {}, ssr_stories or {}
                except Exception as exc:
                    print(f"[info] bootstrap_session GraphQL skipped ({exc}); reading rendered SSR DOM")
                    ssr_meta, ssr_stories = extract_ssr_meta_and_stories(page.content())
                    if not ssr_stories:
                        page.wait_for_timeout(2000)
                        ssr_meta, ssr_stories = extract_ssr_meta_and_stories(page.content())
                    return ssr_meta or {}, ssr_stories or {}
            finally:
                browser.close()
    except Exception as exc:
        print(f"[warn] playwright fallback failed: {exc}")
        return {}, {}


def _extract_photo_fbid(url: str) -> str:
    m = re.search(r"[?&]fbid=(\d+)", str(url or ""))
    return m.group(1) if m else ""


def _title_fp(text: str) -> str:
    first_line = next((ln.strip() for ln in str(text or "").splitlines() if ln.strip()), "")
    return re.sub(r"[^a-z0-9à-ỹ]+", "", first_line.lower())


def _is_update_post_known(
    u_pid: str,
    u_url: str,
    u_pub: str,
    u_title: str,
    posts_by_id: dict[str, dict[str, Any]],
) -> bool:
    if u_pid and u_pid in posts_by_id:
        return True
    fbids = {x for x in (u_pid, _extract_photo_fbid(u_url)) if x}
    for p in posts_by_id.values():
        purl = str(p.get("permalink_url") or "")
        for fid in fbids:
            if f"fbid={fid}" in purl or f"/{fid}" in purl:
                return True
    t_fp = _title_fp(u_title)
    if u_pub and len(t_fp) >= 12:
        for p in posts_by_id.values():
            if str(p.get("date_vn") or "") == u_pub:
                p_fp = _title_fp(p.get("message") or "")
                if p_fp and (p_fp.startswith(t_fp[:18]) or t_fp.startswith(p_fp[:18])):
                    return True
    return False


def extract_story_from_post_html(html_text: str, target_pid: str) -> dict[str, Any] | None:
    stories: dict[str, dict[str, Any]] = {}
    for blob in re.findall(r'<script[^>]+type="application/json"[^>]*>(.*?)</script>', html_text, flags=re.S):
        if target_pid not in blob and "reaction_count" not in blob:
            continue
        try:
            data = json.loads(blob)
            find_stories_recursive(data, stories)
        except Exception:
            pass
    if target_pid in stories:
        return normalize_story(stories[target_pid])
    for raw in stories.values():
        norm = normalize_story(raw)
        if norm:
            return norm
    return None


def _utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _has_richer_permalink(prev_url: str, norm_url: str, pid: str) -> bool:
    if not prev_url or prev_url == norm_url:
        return False
    prev_is_generic = prev_url.rstrip("/") == PAGE_URL.rstrip("/") or "/photo/?fbid=" in prev_url.lower()
    if prev_is_generic:
        return False
    norm_is_generic = norm_url.rstrip("/") == PAGE_URL.rstrip("/") or "/photo/?fbid=" in norm_url.lower()
    if norm_is_generic:
        return True
    if norm_url.endswith(f"/posts/{pid}"):
        return (
            any(tok in prev_url for tok in ("HoiSinhVienNeu", "/reel/", "/videos/", "pfbid"))
            or not prev_url.endswith(f"/posts/{pid}")
        )
    return False


def merge_story(norm: dict[str, Any], target_map: dict[str, dict[str, Any]]) -> bool:
    pid = str(norm["post_id"])
    prev = target_map.get(pid)
    if not prev:
        # If an earlier Page Plugin / generic page_url / photo-fbid entry exists for the same post (same date + title),
        # upgrade it in place rather than creating a duplicate when real post_id arrives via SSR.
        norm_date = str(norm.get("date_vn") or "")[:10]
        norm_fp = _title_fp(str(norm.get("message") or ""))
        norm_fbid = _extract_photo_fbid(str(norm.get("permalink_url") or ""))
        if norm_date and (norm_fp or norm_fbid):
            for old_pid, old_post in list(target_map.items()):
                old_url = str(old_post.get("permalink_url") or "")
                old_date = str(old_post.get("date_vn") or "")[:10]
                old_is_placeholder = "/photo/?fbid=" in old_url or old_url.rstrip("/") == PAGE_URL.rstrip("/")
                if old_date != norm_date or not old_is_placeholder:
                    continue
                if (norm_fbid and _extract_photo_fbid(old_url) == norm_fbid) or (
                    norm_fp and _title_fp(str(old_post.get("message") or "")) == norm_fp
                ):
                    prev = target_map.pop(old_pid)
                    break
    if prev:
        if (
            norm["reactions"] < prev.get("reactions", 0)
            and norm["comments"] <= prev.get("comments", 0)
            and norm["shares"] <= prev.get("shares", 0)
        ):
            return False
        if norm.get("video_views") is None and prev.get("video_views") is not None:
            norm["video_views"] = prev["video_views"]
        if norm.get("play_count") is None and prev.get("play_count") is not None:
            norm["play_count"] = prev["play_count"]
        if not norm.get("thumbnail_url") and prev.get("thumbnail_url"):
            norm["thumbnail_url"] = prev["thumbnail_url"]
        if prev.get("source_page") and not norm.get("source_page"):
            norm["source_page"] = prev["source_page"]
        if prev.get("last_refreshed_at") and not norm.get("last_refreshed_at"):
            norm["last_refreshed_at"] = prev["last_refreshed_at"]
        if _has_richer_permalink(str(prev.get("permalink_url") or ""), str(norm.get("permalink_url") or ""), pid):
            norm["permalink_url"] = prev["permalink_url"]
    if not isinstance(norm.get("reaction_breakdown"), dict):
        norm["reaction_breakdown"] = dict(prev.get("reaction_breakdown") or {}) if prev else {}
    if not norm.get("phase_id"):
        norm["phase_id"] = (
            (prev.get("phase_id") if prev else None)
            or ("main_identity_2026_07_26_onward" if str(norm.get("date_vn") or "") >= "2026-07-26" else "legacy_2023_to_2025")
        )
    target_map[pid] = norm
    return True


def select_posts_for_refresh(
    posts: Iterable[dict[str, Any]],
    new_season_cutoff: str = NEW_SEASON_START_DATE,
    old_batch_size: int = OLD_POSTS_PER_CYCLE,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    posts_list = list(posts)
    new_season_posts = sorted(
        (p for p in posts_list if str(p.get("date_vn") or "") >= new_season_cutoff),
        key=lambda p: (-int(p.get("creation_time") or 0), str(p.get("post_id") or "")),
    )
    old_pool = sorted(
        (p for p in posts_list if str(p.get("date_vn") or "") < new_season_cutoff),
        key=lambda p: (
            0 if not p.get("last_refreshed_at") else 1,
            str(p.get("last_refreshed_at") or ""),
            int(p.get("creation_time") or 0),
            str(p.get("post_id") or ""),
        ),
    )
    old_batch_posts = old_pool[: max(0, int(old_batch_size))]
    return new_season_posts, old_batch_posts


def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    tmp = path.with_suffix(".tmp.json")
    tmp.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp, path)


def main(soft_limit_seconds: float = SOFT_TIME_LIMIT_SECONDS) -> None:
    if not POSTS_JSON.exists():
        raise RuntimeError(f"Missing baseline dataset: {POSTS_JSON}")

    start_mono = time.monotonic()

    dataset = json.loads(POSTS_JSON.read_text(encoding="utf-8"))
    meta: dict[str, Any] = dataset.get("metadata", {})
    posts_by_id: dict[str, dict[str, Any]] = {
        str(p["post_id"]): p for p in dataset.get("posts", []) if p.get("post_id")
    }

    y1_exists = YEAR1_JSON.exists()
    y1_meta: dict[str, Any] = {}
    y1_posts_by_id: dict[str, dict[str, Any]] = {}
    if y1_exists:
        y1_dataset = json.loads(YEAR1_JSON.read_text(encoding="utf-8"))
        y1_meta = y1_dataset.get("metadata", {})
        y1_posts_by_id = {
            str(p["post_id"]): p for p in y1_dataset.get("posts", []) if p.get("post_id")
        }
    y1_ids = set(y1_posts_by_id.keys())
    y1_dirty = False

    # 1. Refresh page SSR metadata (followers count + latest story)
    page_html = fetch_html(PAGE_URL)
    ssr_meta, ssr_stories = extract_ssr_meta_and_stories(page_html)
    if not ssr_stories and (time.monotonic() - start_mono) < soft_limit_seconds:
        pw_meta, pw_stories = fetch_playwright_stories(PAGE_URL)
        if pw_meta:
            ssr_meta = {**ssr_meta, **{k: v for k, v in pw_meta.items() if v}}
        if pw_stories:
            ssr_stories = pw_stories
    if ssr_meta.get("followers_text"):
        meta["followers_text"] = ssr_meta["followers_text"]
    if ssr_meta.get("page_name"):
        meta["page_name"] = ssr_meta["page_name"]

    ssr_updated = 0
    for raw_story in ssr_stories.values():
        norm = normalize_story(raw_story)
        if norm and merge_story(norm, posts_by_id):
            ssr_updated += 1

    # 1a. Page Plugin fallback when both HTTP SSR and Playwright SSR are blocked on VPS datacenter IP
    if not ssr_stories and (time.monotonic() - start_mono) < soft_limit_seconds:
        try:
            for pp_post in fetch_page_plugin_posts(PAGE_URL):
                pp_pid = str(pp_post.get("post_id") or "")
                pp_url = str(pp_post.get("permalink_url") or "")
                pp_pub = str(pp_post.get("date_vn") or "")
                pp_msg = str(pp_post.get("message") or "")
                if not pp_pid or _is_update_post_known(pp_pid, pp_url, pp_pub, pp_msg, posts_by_id):
                    continue
                if merge_story(dict(pp_post), posts_by_id):
                    ssr_updated += 1
        except Exception as exc:
            print(f"[warn] page plugin discovery skipped: {exc}")

    # 1a'. Apply pushed seed (full SSR data) so temporary Page Plugin entries are upgraded in the same run
    if SEED_JSON.exists():
        try:
            seed = json.loads(SEED_JSON.read_text(encoding="utf-8"))
            for seed_norm in seed if isinstance(seed, list) else []:
                if isinstance(seed_norm, dict) and seed_norm.get("post_id") and merge_story(seed_norm, posts_by_id):
                    ssr_updated += 1
            SEED_JSON.unlink()
        except Exception as exc:
            print(f"[warn] seed merge skipped: {exc}")

    # 1b. Discover any newly posted Reels or posts seen by the 15-min feed
    try:
        reels_html = fetch_html(PAGE_URL + "/reels/")
        _, reel_stories = extract_ssr_meta_and_stories(reels_html)
        for raw_story in reel_stories.values():
            norm = normalize_story(raw_story)
            if norm and norm["post_id"] not in posts_by_id:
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
                posts_by_id[norm["post_id"]] = norm
                ssr_updated += 1
    except Exception as exc:
        print(f"[warn] reels discovery skipped: {exc}")

    if UPDATES_JSON.exists():
        try:
            upd = json.loads(UPDATES_JSON.read_text(encoding="utf-8"))
            for u_post in upd.get("posts", []):
                if time.monotonic() - start_mono >= soft_limit_seconds:
                    break
                u_pid = str(u_post.get("postId") or "")
                u_url = str(u_post.get("url") or "")
                u_pub = str(u_post.get("publishedAt") or "")
                u_title = str(u_post.get("title") or "")
                if not u_pid or not u_url:
                    continue
                if _is_update_post_known(u_pid, u_url, u_pub, u_title, posts_by_id):
                    continue
                try:
                    p_html = fetch_html(u_url)
                    fresh = extract_story_from_post_html(p_html, u_pid)
                    if fresh and not _is_update_post_known(
                        fresh["post_id"], fresh.get("permalink_url", ""), fresh.get("date_vn", ""), fresh.get("message", ""), posts_by_id
                    ):
                        if merge_story(fresh, posts_by_id):
                            ssr_updated += 1
                except Exception as exc:
                    print(f"[warn] update post {u_pid} fetch failed: {exc}")
        except Exception as exc:
            print(f"[warn] failed reading {UPDATES_JSON}: {exc}")

    # 2. Refresh all new-season posts (2026-07-26 onward) first, then rotate 40 old posts
    combined_posts = list(posts_by_id.values()) + [
        p for pid, p in y1_posts_by_id.items() if pid not in posts_by_id
    ]
    new_season_posts, old_batch_posts = select_posts_for_refresh(
        combined_posts,
        new_season_cutoff=NEW_SEASON_START_DATE,
        old_batch_size=OLD_POSTS_PER_CYCLE,
    )
    refresh_queue = [(p, "new") for p in new_season_posts] + [(p, "old") for p in old_batch_posts]

    refreshed_count = 0
    new_processed = 0
    old_processed = 0
    soft_limit_hit = False

    for post, bucket in refresh_queue:
        if time.monotonic() - start_mono >= soft_limit_seconds:
            soft_limit_hit = True
            print(f"[info] soft time limit ({soft_limit_seconds:.1f}s) reached; stopping refresh loop gracefully")
            break
        pid = str(post.get("post_id") or "")
        url = str(post.get("permalink_url") or "")
        if not pid or not url:
            continue
        is_y1 = pid in y1_ids
        target_map = y1_posts_by_id if is_y1 else posts_by_id
        try:
            post_html = fetch_html(url)
            fresh = extract_story_from_post_html(post_html, pid)
            if fresh and fresh.get("post_id") == pid:
                if merge_story(fresh, target_map):
                    refreshed_count += 1
                target_map[pid]["last_refreshed_at"] = _utc_now_iso()
                if is_y1:
                    y1_dirty = True
            elif bucket == "old":
                # HTTP content returned without a parseable story (e.g. deleted/private old post):
                # stamp last_refreshed_at so it rotates instead of blocking the 40-slot batch.
                target_map[pid]["last_refreshed_at"] = _utc_now_iso()
                if is_y1:
                    y1_dirty = True
        except Exception as exc:
            print(f"[warn] post {pid} refresh failed: {exc}")
        if bucket == "new":
            new_processed += 1
        else:
            old_processed += 1
        if time.monotonic() - start_mono >= soft_limit_seconds:
            soft_limit_hit = True
            print(f"[info] soft time limit ({soft_limit_seconds:.1f}s) reached; skipping sleep and finishing")
            break
        time.sleep(0.25)

    sorted_posts = sorted(
        posts_by_id.values(),
        key=lambda x: (x["creation_time"], int(x["post_id"]) if str(x["post_id"]).isdigit() else 0),
        reverse=True,
    )

    now_iso = _utc_now_iso()
    earliest_ts = sorted_posts[-1]["creation_time"] if sorted_posts else 0
    latest_ts = sorted_posts[0]["creation_time"] if sorted_posts else 0
    meta["scraped_at_utc"] = now_iso
    meta["total_posts"] = len(sorted_posts)
    meta["date_range"] = {
        "earliest_utc": dt.datetime.fromtimestamp(earliest_ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if earliest_ts else "",
        "latest_utc": dt.datetime.fromtimestamp(latest_ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if latest_ts else "",
        "earliest_vn": sorted_posts[-1]["created_at_vn"] if sorted_posts else "",
        "latest_vn": sorted_posts[0]["created_at_vn"] if sorted_posts else "",
    }

    _atomic_write_json(POSTS_JSON, {"metadata": meta, "posts": sorted_posts})

    if y1_exists and y1_dirty:
        y1_sorted_posts = sorted(
            y1_posts_by_id.values(),
            key=lambda x: (int(x.get("creation_time") or 0), int(x["post_id"]) if str(x.get("post_id") or "").isdigit() else 0),
            reverse=True,
        )
        y1_meta["last_refreshed_at_utc"] = now_iso
        _atomic_write_json(YEAR1_JSON, {"metadata": y1_meta, "posts": y1_sorted_posts})

    analyze_tedxneu_fb.main()
    stats_summary = ""
    try:
        insights_path = getattr(analyze_tedxneu_fb, "REPORTS_INSIGHTS", None)
        if insights_path and Path(insights_path).exists():
            ins = json.loads(Path(insights_path).read_text(encoding="utf-8"))
            ov = ins.get("overviewStats") or {}
            m1_ov = ((ins.get("statsModes") or {}).get("allEcosystem") or {}).get("overviewStats") or {}
            stats_summary = (
                f", mode2_posts={ov.get('totalPosts')}, eng={ov.get('totalEngagement')}, "
                f"react={ov.get('totalReactions')}, comm={ov.get('totalComments')}, share={ov.get('totalShares')}"
            )
            if m1_ov:
                stats_summary += f", mode1_posts={m1_ov.get('totalPosts')}, mode1_eng={m1_ov.get('totalEngagement')}"
    except Exception:
        pass
    print(
        f"Insights refresh complete at {meta['scraped_at_utc']}: "
        f"{len(sorted_posts)} posts (+{len(y1_posts_by_id)} y1), "
        f"ssr={ssr_updated}, refreshed={refreshed_count}, "
        f"new_queued={len(new_season_posts)}, old_queued={len(old_batch_posts)}, "
        f"new_processed={new_processed}, old_processed={old_processed}, "
        f"soft_limit_hit={soft_limit_hit}{stats_summary}, followers={meta.get('followers_text')}"
    )


if __name__ == "__main__":
    main()
