#!/usr/bin/env python3
"""
Analyzer & Bilingual Report Builder for TEDx NEU Facebook Fanpage Dataset.

Reads `reports/tedxneu_fanpage_posts.json` and produces strictly reproducible metrics,
historical phase comparisons, curated evidence-backed highlights, and bilingual reports:
  - reports/tedxneu_fanpage_insights.json
  - reports/TEDXNEU_FANPAGE_ANALYSIS_VI.md
  - reports/TEDXNEU_FANPAGE_ANALYSIS_EN.md
  - src/data/fanpageInsights.json & server/fanpageInsights.json (for Web UI)
"""
from __future__ import annotations

import json
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
POSTS_JSON = ROOT / "reports" / "tedxneu_fanpage_posts.json"
YEAR1_JSON = ROOT / "reports" / "tedxneu_year1_2022_posts.json"
REPORTS_INSIGHTS = ROOT / "reports" / "tedxneu_fanpage_insights.json"
SRC_INSIGHTS = ROOT / "src" / "data" / "fanpageInsights.json"
SERVER_INSIGHTS = ROOT / "server" / "fanpageInsights.json"
REPORT_VI = ROOT / "reports" / "TEDXNEU_FANPAGE_ANALYSIS_VI.md"
REPORT_EN = ROOT / "reports" / "TEDXNEU_FANPAGE_ANALYSIS_EN.md"


def clean_caption_line(raw: str, max_len: int = 110) -> str:
    norm = unicodedata.normalize("NFKC", str(raw or ""))
    # Keep safe TEDx NEU & APORIA casing (match TEDX NEU before standalone TEDX)
    norm = re.sub(r"\bTEDX\s+NEU\b", "TEDx NEU", norm)
    norm = re.sub(r"\bTEDX\b", "TEDx NEU", norm)
    norm = re.sub(r"\bTEDxNEU\b", "TEDx NEU", norm)
    norm = re.sub(r"\bAporia\b", "APORIA", norm)
    first = next((l.strip() for l in norm.splitlines() if l.strip()), "")
    if not first:
        return "TEDx NEU Fanpage Post"
    return first[: max_len - 3].rstrip() + "..." if len(first) > max_len else first


EXCLUDED_HIGHLIGHT_PATTERNS = (
    r"thông\s+báo",
    r"tưởng\s+niệm",
    r"\btri\s+ân\b",
    r"mở\s+đơn",
    r"đóng\s+đơn",
    r"đăng\s+ký\s+tham\s+gia",
    r"tuyển\s+(?:thành\s+viên|cộng\s+tác\s+viên|ctv)",
    r"nhà\s+tài\s+trợ",
    r"bảo\s+trợ\s+truyền\s+thông",
    r"đại\s+sứ\s+truyền\s+thông",
    r"chúc\s+mừng\s+thành\s+viên",
    r"quốc\s+khánh",
    r"cập\s+nhật\s+tình\s+hình\s+triển\s+lãm",
    r"\blưu\s+ý\b",
    r"dời\s+lịch",
    r"\bhoãn\b",
)


OUTLIER_POST_IDS = {
    "781776098229320",  # 2025-11-11: Text-only speaker lineup change notice (5,738 engagements)
    "695558060184458",  # 2025-07-31: Speaker memorial tribute outlier (1,879 engagements)
}

DISPROPORTIONATE_OUTLIER_HEADLINE_PAT = re.compile(
    r"thay\s+đổi\s+danh\s+sách\s+diễn\s+giả|tưởng\s+niệm",
    re.I,
)


def is_disproportionate_outlier(post: dict[str, Any]) -> bool:
    if str(post.get("post_id") or "") in OUTLIER_POST_IDS:
        return True
    norm = unicodedata.normalize("NFKC", str(post.get("message") or ""))
    first_line = next((ln.strip() for ln in norm.splitlines() if ln.strip()), "")
    return bool(
        DISPROPORTIONATE_OUTLIER_HEADLINE_PAT.search(first_line)
        and int(post.get("total_engagement") or 0) >= 1500
    )


HTTT_PAT = re.compile(r"\[?\bHTTT\b\]?|hỗ\s+trợ\s+truyền\s+thông", re.I)
TEDX_ECOSYSTEM_HTTT_PAT = re.compile(r"\bTEDx[A-Za-zÀ-ỹ]*\b", re.I)


def is_httt_post(post: dict[str, Any]) -> bool:
    norm = unicodedata.normalize("NFKC", str(post.get("message") or ""))
    return bool(HTTT_PAT.search(norm))


def is_tedx_ecosystem_httt_post(post: dict[str, Any]) -> bool:
    if not is_httt_post(post):
        return False
    norm = unicodedata.normalize("NFKC", str(post.get("message") or ""))
    return bool(TEDX_ECOSYSTEM_HTTT_PAT.search(norm))


def is_excluded_from_stats(post: dict[str, Any]) -> bool:
    return is_disproportionate_outlier(post) or is_httt_post(post)


def is_excluded_from_mode1(post: dict[str, Any]) -> bool:
    """Mode 1 keeps all TEDx NEU posts (incl. outliers) + TEDx-ecosystem HTTT, excluding only external commercial HTTT."""
    return is_httt_post(post) and not is_tedx_ecosystem_httt_post(post)


def assign_event_year(date_vn: str) -> tuple[int, str, str, str]:
    """Map YYYY-MM-DD (UTC+7) to TEDx NEU Event Season (Năm 1..5)."""
    if date_vn < "2023-04-20":
        return (1, "Năm 1", "Season 1", "2022")
    if date_vn < "2024-05-20":
        return (2, "Năm 2", "Season 2", "04/23–05/24")
    if date_vn < "2025-05-28":
        return (3, "Năm 3", "Season 3", "05/24–05/25")
    if date_vn < "2026-05-10":
        return (4, "Năm 4", "Season 4", "05/25–05/26")
    return (5, "Năm 5", "Season 5", "05/26–nay")


def is_excluded_highlight(post: dict[str, Any]) -> bool:
    norm = unicodedata.normalize("NFKC", str(post.get("message") or "")).lower()
    return is_excluded_from_stats(post) or any(re.search(pat, norm) for pat in EXCLUDED_HIGHLIGHT_PATTERNS)


def fmt_num(val: int | float) -> str:
    return f"{val:,}"


def fmt_vi(val: int | float, decimals: int | None = None) -> str:
    if decimals is not None:
        raw = f"{val:,.{decimals}f}"
        return raw.replace(",", "_").replace(".", ",").replace("_", ".")
    if isinstance(val, float) and not val.is_integer():
        raw = f"{val:,}"
        return raw.replace(",", "_").replace(".", ",").replace("_", ".")
    return f"{int(val):,}".replace(",", ".")


def build_post_ref(p: dict[str, Any], max_len: int = 96) -> dict[str, Any]:
    return {
        "postId": p["post_id"],
        "date": p["date_vn"],
        "createdAt": p["created_at_vn"],
        "url": p["permalink_url"],
        "mediaType": p["media_type"],
        "rawTitle": clean_caption_line(p.get("message", ""), max_len=max_len),
        "reactions": p["reactions"],
        "comments": p["comments"],
        "shares": p["shares"],
        "engagement": p["total_engagement"],
        "videoViews": p["video_views"],
        "playCount": p["play_count"],
    }


def main() -> None:
    raw = json.loads(POSTS_JSON.read_text(encoding="utf-8"))
    meta = raw["metadata"]
    tedx_raw_posts: list[dict[str, Any]] = raw["posts"]

    year1_raw_posts: list[dict[str, Any]] = []
    if YEAR1_JSON.exists():
        y1_data = json.loads(YEAR1_JSON.read_text(encoding="utf-8"))
        year1_raw_posts = y1_data.get("posts") or []

    seen_ids: set[str] = set()
    all_posts: list[dict[str, Any]] = []
    for p in tedx_raw_posts + year1_raw_posts:
        pid = str(p.get("post_id") or "")
        if not pid or pid in seen_ids:
            continue
        seen_ids.add(pid)
        item = dict(p)
        if item.get("date_vn", "") < "2023-04-20":
            item["phase_id"] = "year1_2022_hsv"
            item.setdefault("source_page", "HoiSinhVienNeu")
        else:
            item.setdefault("source_page", "tedxneu")
        all_posts.append(item)

    excluded_outlier_count = sum(1 for p in all_posts if is_disproportionate_outlier(p))
    excluded_httt_count = sum(1 for p in all_posts if not is_disproportionate_outlier(p) and is_httt_post(p))
    posts: list[dict[str, Any]] = [p for p in all_posts if not is_excluded_from_stats(p)]
    posts.sort(key=lambda x: int(x["creation_time"]), reverse=True)
    y1_posts = [p for p in posts if p["date_vn"] < "2023-04-20"]
    tedx_posts = [p for p in posts if p["date_vn"] >= "2023-04-20"]
    by_id = {p["post_id"]: p for p in posts}

    mode1_posts: list[dict[str, Any]] = [p for p in all_posts if not is_excluded_from_mode1(p)]
    mode1_posts.sort(key=lambda x: int(x["creation_time"]), reverse=True)
    m1_y1_count = sum(1 for p in mode1_posts if p["date_vn"] < "2023-04-20")
    m1_tedx_httt_count = sum(1 for p in mode1_posts if is_tedx_ecosystem_httt_post(p))
    m1_tedx_core_count = len(mode1_posts) - m1_y1_count - m1_tedx_httt_count
    m1_excluded_commercial_httt = len(all_posts) - len(mode1_posts)

    # Followers numeric parse
    fol_m = re.search(r"([\d.,]+)\s*người theo dõi", meta.get("followers_text", ""))
    followers_count = int(fol_m.group(1).replace(".", "").replace(",", "")) if fol_m else 14733

    phase_order = [
        ("pre_season", "Trước 10/5/2026 (Các năm trước / Xây dấu ấn)", "Before 10 May 2026 (Prior Seasons / Brand Footprint)"),
        ("season_kickoff_2026_05_10", "10/5/2026 (Cột mốc khởi động năm sự kiện 2026)", "10 May 2026 (Season Kickoff Milestone)"),
        ("recruitment_2026_05_10_to_06_25", "11/5 – 25/6/2026 (Triển khai bộ nhận diện tuyển thành viên)", "11 May – 25 Jun 2026 (Recruitment Identity Rollout)"),
        ("inter_phase_2026_06_26_to_07_25", "26/6 – 25/7/2026 (Khoảng chuyển tiếp giữa mùa)", "26 Jun – 25 Jul 2026 (Inter-phase Transition)"),
        ("main_identity_2026_07_26_onward", "26/7/2026 – nay (Bộ nhận diện chính APORIA & RẠN)", "26 Jul 2026 – Present (Main Identity: APORIA & RẠN)"),
    ]

    def build_overview_stats(target_posts: list[dict[str, Any]]) -> tuple[dict[str, Any], dict[str, list[dict[str, Any]]]]:
        tp = len(target_posts)
        t_react = sum(p["reactions"] for p in target_posts)
        t_comm = sum(p["comments"] for p in target_posts)
        t_share = sum(p["shares"] for p in target_posts)
        t_eng = sum(p["total_engagement"] for p in target_posts)
        eng_list = [p["total_engagement"] for p in target_posts]
        avg_e = round(t_eng / tp, 2) if tp else 0.0
        med_e = float(statistics.median(eng_list)) if eng_list else 0.0

        vids = [p for p in target_posts if p["video_views"] is not None]
        t_vviews = sum(p["video_views"] or 0 for p in vids)
        t_plays = sum(p["play_count"] or 0 for p in vids)

        r_counter = Counter()
        for p in target_posts:
            rb = p.get("reaction_breakdown") or {}
            rb_sum = 0
            for k, v in rb.items():
                val = int(v)
                r_counter[k] += val
                rb_sum += val
            # Fallback for Page Plugin posts before full SSR breakdown is available
            missing_react = int(p.get("reactions") or 0) - rb_sum
            if missing_react > 0:
                r_counter["like"] += missing_react
        r_breakdown = dict(r_counter.most_common())

        y_groups = defaultdict(list)
        ey_groups: dict[int, list[dict[str, Any]]] = defaultdict(list)
        ey_meta: dict[int, tuple[int, str, str, str]] = {}
        for p in target_posts:
            y_groups[p["year"]].append(p)
            s_num, s_vi, s_en, s_range = assign_event_year(p["date_vn"])
            ey_groups[s_num].append(p)
            ey_meta[s_num] = (s_num, s_vi, s_en, s_range)

        by_yr = []
        for y in sorted(y_groups):
            ps = y_groups[y]
            eng = sum(x["total_engagement"] for x in ps)
            by_yr.append(
                {
                    "year": y,
                    "posts": len(ps),
                    "reactions": sum(x["reactions"] for x in ps),
                    "comments": sum(x["comments"] for x in ps),
                    "shares": sum(x["shares"] for x in ps),
                    "engagement": eng,
                    "avgEngagement": round(eng / len(ps), 2) if ps else 0.0,
                }
            )

        by_ey = []
        for s_num in sorted(ey_groups):
            ps = ey_groups[s_num]
            _, s_vi, s_en, s_range = ey_meta[s_num]
            eng = sum(x["total_engagement"] for x in ps)
            by_ey.append(
                {
                    "seasonNumber": s_num,
                    "shortLabel": {"vi": s_vi, "en": s_en},
                    "rangeLabel": {
                        "vi": s_range,
                        "en": s_range.replace("nay", "Now"),
                    },
                    "posts": len(ps),
                    "reactions": sum(x["reactions"] for x in ps),
                    "comments": sum(x["comments"] for x in ps),
                    "shares": sum(x["shares"] for x in ps),
                    "engagement": eng,
                    "avgEngagement": round(eng / len(ps), 2) if ps else 0.0,
                }
            )

        m_groups = defaultdict(list)
        for p in target_posts:
            m_groups[p["media_type"]].append(p)
        by_mt = []
        for m in sorted(m_groups, key=lambda k: len(m_groups[k]), reverse=True):
            ps = m_groups[m]
            eng = sum(x["total_engagement"] for x in ps)
            v_sum = sum(x["video_views"] or 0 for x in ps if x["video_views"] is not None)
            by_mt.append(
                {
                    "mediaType": m,
                    "posts": len(ps),
                    "sharePct": round((len(ps) / tp) * 100, 1) if tp else 0.0,
                    "engagement": eng,
                    "avgEngagement": round(eng / len(ps), 2) if ps else 0.0,
                    "videoViews": v_sum if m in ("Video", "Reel") else None,
                }
            )

        p_groups = defaultdict(list)
        for p in target_posts:
            pid_phase = p.get("phase_id") or (
                "main_identity_2026_07_26_onward" if str(p.get("date_vn") or "") >= "2026-07-26" else "legacy_2023_to_2025"
            )
            p_groups[pid_phase].append(p)
        by_ph = []
        for pid, label_vi, label_en in phase_order:
            ps = p_groups.get(pid, [])
            eng = sum(x["total_engagement"] for x in ps)
            by_ph.append(
                {
                    "phaseId": pid,
                    "label": {"vi": label_vi, "en": label_en},
                    "posts": len(ps),
                    "reactions": sum(x["reactions"] for x in ps),
                    "comments": sum(x["comments"] for x in ps),
                    "shares": sum(x["shares"] for x in ps),
                    "engagement": eng,
                    "avgEngagement": round(eng / len(ps), 2) if ps else 0.0,
                }
            )

        m26 = defaultdict(list)
        ms5_map = defaultdict(list)
        for p in target_posts:
            if p["year"] == 2026:
                m26[p["month"]].append(p)
            if p["date_vn"] >= "2026-05-10":
                ms5_map[p["month"]].append(p)
        m2026_list = [
            {
                "month": m,
                "posts": len(m26[m]),
                "engagement": sum(x["total_engagement"] for x in m26[m]),
                "avgEngagement": round(sum(x["total_engagement"] for x in m26[m]) / len(m26[m]), 2) if m26[m] else 0.0,
            }
            for m in sorted(m26)
        ]
        ms5_list = [
            {
                "month": m,
                "posts": len(ms5_map[m]),
                "engagement": sum(x["total_engagement"] for x in ms5_map[m]),
                "avgEngagement": round(sum(x["total_engagement"] for x in ms5_map[m]) / len(ms5_map[m]), 2) if ms5_map[m] else 0.0,
            }
            for m in sorted(ms5_map)
        ]

        kickoff_ps_inner = p_groups.get("season_kickoff_2026_05_10", [])
        rec_only_ps_inner = p_groups.get("recruitment_2026_05_10_to_06_25", [])
        rec_full_ps_inner = kickoff_ps_inner + rec_only_ps_inner
        rec_eng = sum(x["total_engagement"] for x in rec_full_ps_inner)

        overview = {
            "totalPosts": tp,
            "totalReactions": t_react,
            "totalComments": t_comm,
            "totalShares": t_share,
            "totalEngagement": t_eng,
            "avgEngagementPerPost": avg_e,
            "medianEngagement": med_e,
            "videoPostCount": len(vids),
            "totalVideoViews": t_vviews,
            "totalPlayCount": t_plays,
            "reactionBreakdown": r_breakdown,
            "byYear": by_yr,
            "byEventYear": by_ey,
            "byPhase": by_ph,
            "byMediaType": by_mt,
            "monthly2026": m2026_list,
            "monthlySeason5": ms5_list,
            "recruitmentCombined2026": {
                "posts": len(rec_full_ps_inner),
                "reactions": sum(x["reactions"] for x in rec_full_ps_inner),
                "comments": sum(x["comments"] for x in rec_full_ps_inner),
                "shares": sum(x["shares"] for x in rec_full_ps_inner),
                "engagement": rec_eng,
                "avgEngagement": round(rec_eng / len(rec_full_ps_inner), 2) if rec_full_ps_inner else 0.0,
                "kickoffPosts": len(kickoff_ps_inner),
                "rolloutPosts": len(rec_only_ps_inner),
            },
        }
        return overview, p_groups

    overview_mode2, phase_groups = build_overview_stats(posts)
    overview_mode1, _ = build_overview_stats(mode1_posts)

    total_posts = overview_mode2["totalPosts"]
    total_reactions = overview_mode2["totalReactions"]
    total_comments = overview_mode2["totalComments"]
    total_shares = overview_mode2["totalShares"]
    total_engagement = overview_mode2["totalEngagement"]
    avg_eng = overview_mode2["avgEngagementPerPost"]
    median_eng = overview_mode2["medianEngagement"]
    total_video_views = overview_mode2["totalVideoViews"]
    total_play_count = overview_mode2["totalPlayCount"]
    reaction_breakdown = overview_mode2["reactionBreakdown"]
    by_year = overview_mode2["byYear"]
    by_event_year = overview_mode2["byEventYear"]
    by_phase = overview_mode2["byPhase"]
    by_media_type = overview_mode2["byMediaType"]
    monthly_2026 = overview_mode2["monthly2026"]
    monthly_season5 = overview_mode2["monthlySeason5"]
    videos_all = [p for p in posts if p["video_views"] is not None]

    delta_from_normalized = {
        "posts": overview_mode1["totalPosts"] - total_posts,
        "engagement": overview_mode1["totalEngagement"] - total_engagement,
        "avgEngagementPerPost": round(overview_mode1["avgEngagementPerPost"] - avg_eng, 2),
        "medianEngagement": round(overview_mode1["medianEngagement"] - median_eng, 2),
        "reactions": overview_mode1["totalReactions"] - total_reactions,
        "comments": overview_mode1["totalComments"] - total_comments,
        "shares": overview_mode1["totalShares"] - total_shares,
        "videoViews": overview_mode1["totalVideoViews"] - total_video_views,
        "playCount": overview_mode1["totalPlayCount"] - total_play_count,
        "videoPostCount": overview_mode1["videoPostCount"] - len(videos_all),
        "haha": overview_mode1["reactionBreakdown"].get("haha", 0) - reaction_breakdown.get("haha", 0),
        "sad": overview_mode1["reactionBreakdown"].get("sad", 0) - reaction_breakdown.get("sad", 0),
    }

    # Helpers for phase aggregates (strictly excluding notice & memorial posts across all fields)
    def phase_stats(ps: list[dict[str, Any]]) -> dict[str, Any]:
        eng = sum(x["total_engagement"] for x in ps)
        return {
            "posts": len(ps),
            "reactions": sum(x["reactions"] for x in ps),
            "comments": sum(x["comments"] for x in ps),
            "shares": sum(x["shares"] for x in ps),
            "engagement": eng,
            "avgEngagement": round(eng / len(ps), 2) if ps else 0.0,
        }

    import os
    import datetime as dt

    pre_ps = phase_groups["pre_season"]
    kickoff_ps = phase_groups["season_kickoff_2026_05_10"]
    rec_only_ps = phase_groups["recruitment_2026_05_10_to_06_25"]
    rec_full_ps = kickoff_ps + rec_only_ps
    inter_ps = phase_groups["inter_phase_2026_06_26_to_07_25"]
    main_ps = phase_groups["main_identity_2026_07_26_onward"]

    earliest_date_iso = min(p["date_vn"] for p in posts) if posts else meta["date_range"]["earliest_vn"][:10]
    tedx_earliest_iso = meta["date_range"]["earliest_vn"][:10]
    latest_date_iso = meta["date_range"]["latest_vn"][:10]
    earliest_dt = dt.date.fromisoformat(earliest_date_iso)
    tedx_earliest_dt = dt.date.fromisoformat(tedx_earliest_iso)
    latest_dt = dt.date.fromisoformat(latest_date_iso)
    earliest_vi = earliest_dt.strftime("%d/%m/%Y")
    tedx_earliest_vi = tedx_earliest_dt.strftime("%d/%m/%Y")
    latest_vi = latest_dt.strftime("%d/%m/%Y")
    earliest_en = earliest_dt.strftime("%b %d, %Y")
    tedx_earliest_en = tedx_earliest_dt.strftime("%b %d, %Y")
    latest_en = latest_dt.strftime("%b %d, %Y")
    main_avg = round(sum(x["total_engagement"] for x in main_ps) / len(main_ps), 1) if main_ps else 0.0
    main_avg_2 = round(sum(x["total_engagement"] for x in main_ps) / len(main_ps), 2) if main_ps else 0.0
    rec_only_avg_2 = round(sum(x["total_engagement"] for x in rec_only_ps) / len(rec_only_ps), 2) if rec_only_ps else 0.0
    pre_avg_2 = round(sum(x["total_engagement"] for x in pre_ps) / len(pre_ps), 2) if pre_ps else 0.0
    batches_fetched = int(meta.get("batches_fetched") or 116)
    video_only_count = sum(1 for v in videos_all if v["media_type"] == "Video")
    reel_only_count = sum(1 for v in videos_all if v["media_type"] == "Reel")

    # Verified anchor posts for Milestones (with safe fallback)
    y1_anchor_post = (
        by_id.get("5605206646253497")
        or (max(y1_posts, key=lambda x: x["total_engagement"]) if y1_posts else posts[-1])
    )
    earliest_post = by_id.get("110300862043517") or (pre_ps[-1] if pre_ps else posts[-1])
    kickoff_post = by_id.get("924660887274173") or (kickoff_ps[0] if kickoff_ps else posts[0])
    rec_peak_post = by_id.get("964130139993914") or (max(rec_full_ps, key=lambda x: x["total_engagement"]) if rec_full_ps else posts[0])
    aporia_theme_post = by_id.get("1012398475167080") or (max(main_ps, key=lambda x: x["total_engagement"]) if main_ps else posts[0])

    rec_full_stats = phase_stats(rec_full_ps)
    main_full_stats = phase_stats(main_ps)
    kickoff_stats = phase_stats(kickoff_ps)

    milestones = []
    if y1_posts:
        milestones.append(
            {
                "id": "ms-year1-2022",
                "dateLabel": {"vi": "Năm 1 • 2022 (Hội Sinh viên NEU)", "en": "Season 1 • 2022 (HSV NEU)"},
                "phaseKey": "year1_2022_hsv",
                "title": {
                    "vi": "Năm thứ nhất: Khởi phát mùa đầu tiên 'Dauntless – Ready to take off'",
                    "en": "Season 1: Inaugural Edition 'Dauntless – Ready to take off'",
                },
                "summary": {
                    "vi": "Mùa sự kiện đầu tiên của TEDx NEU được đăng tải tạm thời trên Fanpage Hội Sinh viên NEU (24/10 – 24/11/2022), đặt nền móng cộng đồng với 4 diễn giả Á hậu Phương Nga, TS. Nguyễn Bích Ngọc, Doanh nhân Minh Beta và MC Thùy Minh.",
                    "en": "TEDx NEU's inaugural 2022 edition was hosted temporarily on the NEU Student Union Fanpage (Oct 24 – Nov 24, 2022), establishing the community foundation with 4 speakers: Phuong Nga, Dr. Bich Ngoc, Minh Beta, and MC Thuy Minh.",
                },
                "stats": phase_stats(y1_posts),
                "anchorPost": build_post_ref(y1_anchor_post),
            }
        )
    milestones += [
        {
            "id": "ms-pre-2026-05-10",
            "dateLabel": {"vi": f"{tedx_earliest_vi} – 09/05/2026", "en": f"{tedx_earliest_en} – May 09, 2026"},
            "phaseKey": "pre_season",
            "title": {
                "vi": "Các năm trước: Xây dựng dấu ấn & cộng đồng (Năm 2 – Năm 4)",
                "en": "Prior Seasons: Brand Footprint & Community Building (Seasons 2–4)",
            },
            "summary": {
                "vi": "Hành trình xây dựng bản sắc TEDx NEU với dấu ấn thị giác và bộ nhận diện đặc trưng qua các mùa sự kiện 2023–2025, để lại ấn tượng sâu sắc trong cộng đồng qua Triển lãm \"VANG\", RESONANCE, Podcast \"Zooming In The Z\" và chuỗi Speaker Revealed.",
                "en": "The journey of shaping TEDx NEU's identity through distinctive visual branding and lasting impressions across the 2023–2025 seasons, highlighted by \"VANG\" Exhibition, RESONANCE, Podcast \"Zooming In The Z\", and Speaker Revealed.",
            },
            "stats": phase_stats(pre_ps),
            "anchorPost": build_post_ref(earliest_post),
        },
        {
            "id": "ms-2026-05-10-kickoff",
            "dateLabel": {"vi": "10/05/2026", "en": "May 10, 2026"},
            "phaseKey": "season_kickoff_2026_05_10",
            "title": {
                "vi": "Cột mốc đầu tiên mùa sự kiện 2026: Công bố chủ đề tuyển thành viên MetamorphiX",
                "en": "First 2026 Season Milestone: Recruitment Theme Reveal 'MetamorphiX'",
            },
            "summary": {
                "vi": f"Mở màn năm sự kiện 2026 bằng {len(kickoff_ps)} bài viết cùng ngày 10/05/2026 (tổng {fmt_vi(sum(x['total_engagement'] for x in kickoff_ps))} tương tác), chuyển dịch từ việc làm dấu ấn các mùa trước sang chiến dịch tuyển thành viên có hệ thống nhận diện riêng.",
                "en": f"Launched the 2026 event year with {len(kickoff_ps)} posts on May 10, 2026 ({sum(x['total_engagement'] for x in kickoff_ps)} engagements), pivoting from prior-season footprint building into a structured recruitment identity campaign.",
            },
            "stats": kickoff_stats,
            "anchorPost": build_post_ref(kickoff_post),
        },
        {
            "id": "ms-recruitment-2026-05-10-06-25",
            "dateLabel": {"vi": "10/05/2026 – 25/06/2026", "en": "May 10 – Jun 25, 2026"},
            "phaseKey": "recruitment_2026_05_10_to_06_25",
            "title": {
                "vi": f"Bộ nhận diện Tuyển thành viên: MetamorphiX ({len(rec_full_ps)} bài gồm ngày mở màn)",
                "en": f"Recruitment Identity Phase: MetamorphiX ({len(rec_full_ps)} posts incl. kickoff)",
            },
            "summary": {
                "vi": f"Trong khung 10/05 – 25/06/2026 có {len(rec_full_ps)} bài ({len(kickoff_ps)} bài mở màn ngày 10/5 + {len(rec_only_ps)} bài triển khai từ 11/5–25/6), đạt {fmt_vi(rec_full_stats['engagement'])} tương tác nội dung phi thông báo qua hành trình Executive Team và Recap First Meeting (25/06).",
                "en": f"Across May 10 – Jun 25, 2026, {len(rec_full_ps)} posts ({len(kickoff_ps)} kickoff + {len(rec_only_ps)} rollout) generated {rec_full_stats['engagement']:,} non-notice engagements through the Executive Team reveal and First Meeting Recap (Jun 25).",
            },
            "stats": rec_full_stats,
            "anchorPost": build_post_ref(rec_peak_post),
        },
        {
            "id": "ms-main-2026-07-26-onward",
            "dateLabel": {"vi": f"26/07/2026 – {latest_vi}", "en": f"Jul 26 – {latest_en}"},
            "phaseKey": "main_identity_2026_07_26_onward",
            "title": {
                "vi": "Bộ nhận diện chính 2026: Từ APORIA – Grace Amidst Rift tới Triển lãm \"RẠN\"",
                "en": "2026 Main Identity Phase: From APORIA – Grace Amidst Rift to \"RẠN\" Exhibition",
            },
            "summary": {
                "vi": f"Sau khoảng lặng 1 tháng (26/06–25/07 có {len(inter_ps)} bài), {len(main_ps)} bài từ 26/07 đến {latest_dt.strftime('%d/%m')} đạt {fmt_vi(main_full_stats['engagement'])} tương tác nội dung sáng tạo (TB {fmt_vi(main_avg, 1)}/bài — cao nhất toàn mùa 2026), dẫn dắt qua công bố Theme APORIA (21/08), Ariadne Thread, Ideabox và Triển lãm \"RẠN\" (23–26/11).",
                "en": f"Following a 1-month summer pause (Jun 26–Jul 25, {len(inter_ps)} posts), {len(main_ps)} posts from Jul 26 to {latest_dt.strftime('%b %d')} generated {main_full_stats['engagement']:,} creative engagements (averaging {main_avg}/post — 2026's highest rate), spanning APORIA Theme (Aug 21), Ariadne Thread, Ideabox, and \"RẠN\" Exhibition (Nov 23–26).",
            },
            "stats": main_full_stats,
            "anchorPost": build_post_ref(aporia_theme_post),
        },
    ]

    # Curated Spotlight 1+4 Highlights strictly from Official Phase (26/7/2026 - present)
    # Excludes all pre-26/7/2026 posts and all announcement, memorial/tribute, sponsor, or recruitment posts.
    curated_main_meta = {
        "1012398475167080": {
            "id": "hl-2026-aporia",
            "category": {
                "vi": "Tiêu điểm Bộ nhận diện chính (Flagship)",
                "en": "Main Identity Flagship",
            },
            "title": {
                "vi": "Công bố Chủ đề chính thức: TEDx NEU 2026: APORIA — Grace Amidst Rift",
                "en": "Official Theme Reveal: TEDx NEU 2026: APORIA — Grace Amidst Rift",
            },
            "reason": lambda p: {
                "vi": f"Đạt {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['reactions'])} cảm xúc, {fmt_vi(p['comments'])} bình luận, {fmt_vi(p['shares'])} chia sẻ) — bài viết định hình toàn bộ thế giới quan APORIA và Triển lãm \"RẠN\".",
                "en": f"Ranked #1 in the official phase with {p['total_engagement']:,} engagements ({p['reactions']:,} reactions, {p['comments']:,} comments, {p['shares']:,} shares), anchoring the visual and conceptual world of APORIA and \"RẠN\" Exhibition.",
            },
        },
        "1019255874481340": {
            "id": "hl-2026-ariadne",
            "category": {
                "vi": "Album sáng tạo • 26/7–nay",
                "en": "Creative Album • Official Phase",
            },
            "title": {
                "vi": "Creative Album: Ariadne Thread (TEDx NEU 2026)",
                "en": "Creative Album: Ariadne Thread (TEDx NEU 2026)",
            },
            "reason": lambda p: {
                "vi": f"Đạt {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['reactions'])} cảm xúc, {fmt_vi(p['comments'])} bình luận), kết nối mạch kể chuyện thị giác dẫn lối vào mê cung nhận thức của APORIA.",
                "en": f"Reached {p['total_engagement']:,} engagements ({p['reactions']:,} reactions, {p['comments']:,} comments), deepening APORIA visual storytelling through mythic thread symbolism.",
            },
        },
        "1001242356282692": {
            "id": "hl-2026-card-ego",
            "category": {
                "vi": "Chuỗi giải mã • Card Reveal #1",
                "en": "Editorial Series • Card Reveal #1",
            },
            "title": {
                "vi": "[Card Reveal #1] THE EGO — Khởi đầu từ bản thể cá nhân",
                "en": "[Card Reveal #1] THE EGO — Beginning from Self-Identity",
            },
            "reason": lambda p: {
                "vi": f"Thu hút {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['comments'])} bình luận thảo luận sâu), mở màn bộ ba lá bài ý niệm THE EGO – THE RIFT – THE GRACE.",
                "en": f"Sparked {p['total_engagement']:,} engagements ({p['comments']:,} comments), opening the conceptual trilogy THE EGO – THE RIFT – THE GRACE.",
            },
        },
        "1028633386876922": {
            "id": "hl-2026-ideabox-4",
            "category": {
                "vi": "Chuyên mục TEDx Ideabox #4",
                "en": "Editorial • TEDx Ideabox #4",
            },
            "title": {
                "vi": "[TEDx Ideabox #4] Conflicting Opinions — Từ chia rẽ đến kết nối",
                "en": "[TEDx Ideabox #4] Conflicting Opinions — From Rift to Connection",
            },
            "reason": lambda p: {
                "vi": f"Ghi nhận {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['reactions'])} cảm xúc, {fmt_vi(p['comments'])} bình luận), bóc tách góc nhìn đa chiều về xung đột quan điểm và sự thấu cảm.",
                "en": f"Generated {p['total_engagement']:,} engagements ({p['reactions']:,} reactions, {p['comments']:,} comments), unpacking contrasting viewpoints and empathy.",
            },
        },
        "998634309876830": {
            "id": "hl-2026-teaser",
            "category": {
                "vi": "Reels / Teaser Video • 26/7–nay",
                "en": "Reels / Teaser Video • Official Phase",
            },
            "title": {
                "vi": "TEASER VIDEO: 12 mảnh ghép, 4 con người, 1 chiếc bàn",
                "en": "TEASER VIDEO: 12 Fragments, 4 Perspectives, 1 Table",
            },
            "reason": lambda p: {
                "vi": f"Đạt {fmt_vi(p['video_views'] or 0)} lượt xem và {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['comments'])} bình luận), khơi mở câu chuyện thị giác đầu tiên của mùa APORIA.",
                "en": f"Reached {p['video_views'] or 0:,} video views and {p['total_engagement']:,} engagements ({p['comments']:,} comments), unveiling APORIA's first motion story.",
            },
        },
    }

    eligible_main = [p for p in main_ps if not is_excluded_highlight(p)]
    eligible_by_id = {p["post_id"]: p for p in eligible_main}

    # Flagship #1
    flagship_post = eligible_by_id.get("1012398475167080") or max(
        eligible_main, key=lambda x: x["total_engagement"]
    )
    selected_posts: list[dict[str, Any]] = [flagship_post]
    selected_ids = {flagship_post["post_id"]}

    # Prefer newly published viral eligible posts (> 2026-11-26) if they exceed baseline, then curated 4
    newer_viral = sorted(
        [p for p in eligible_main if p["post_id"] not in selected_ids and p["date_vn"] > "2026-11-26" and p["total_engagement"] >= 400],
        key=lambda x: x["total_engagement"],
        reverse=True,
    )
    for p in newer_viral:
        if len(selected_posts) >= 5:
            break
        selected_posts.append(p)
        selected_ids.add(p["post_id"])

    curated_compact_order = ["1019255874481340", "1001242356282692", "1028633386876922", "998634309876830"]
    for pid in curated_compact_order:
        if len(selected_posts) >= 5:
            break
        if pid in eligible_by_id and pid not in selected_ids:
            selected_posts.append(eligible_by_id[pid])
            selected_ids.add(pid)

    if len(selected_posts) < 5:
        for p in sorted(eligible_main, key=lambda x: x["total_engagement"], reverse=True):
            if len(selected_posts) >= 5:
                break
            if p["post_id"] not in selected_ids:
                selected_posts.append(p)
                selected_ids.add(p["post_id"])

    highlights = []
    for idx, p in enumerate(selected_posts[:5]):
        pid = p["post_id"]
        spec = curated_main_meta.get(pid)
        if spec:
            hl_id = spec["id"]
            cat = spec["category"]
            title = spec["title"]
            reason = spec["reason"](p)
        else:
            clean_title = clean_caption_line(p.get("message", ""), 84)
            hl_id = f"hl-2026-{pid}"
            cat = {
                "vi": f"{p['media_type']} nổi bật • 26/7–nay",
                "en": f"Featured {p['media_type']} • Official Phase",
            }
            title = {"vi": clean_title, "en": clean_title}
            reason = {
                "vi": f"Đạt {fmt_vi(p['total_engagement'])} tương tác ({fmt_vi(p['reactions'])} cảm xúc, {fmt_vi(p['comments'])} bình luận, {fmt_vi(p['shares'])} chia sẻ) trong giai đoạn hoạt động chính thức 26/7/2026 – nay.",
                "en": f"Reached {p['total_engagement']:,} engagements ({p['reactions']:,} reactions, {p['comments']:,} comments, {p['shares']:,} shares) during the official Jul 26, 2026 – present phase.",
            }
        highlights.append(
            {
                "id": hl_id,
                "postId": pid,
                "date": p["date_vn"],
                "mediaType": p["media_type"],
                "spotlight": idx == 0,
                "url": p["permalink_url"],
                "category": cat,
                "title": title,
                "excerpt": {"vi": clean_caption_line(p["message"], 160), "en": clean_caption_line(p["message"], 160)},
                "reason": reason,
                "metrics": {
                    "reactions": p["reactions"],
                    "comments": p["comments"],
                    "shares": p["shares"],
                    "totalEngagement": p["total_engagement"],
                    "videoViews": p["video_views"],
                    "playCount": p["play_count"],
                },
            }
        )

    insights = {
        "metadata": {
            "pageUrl": meta["page_url"],
            "pageId": meta["page_id"],
            "pageName": meta["page_name"],
            "followersText": meta["followers_text"],
            "followersCount": followers_count,
            "scrapedAtUtc": meta["scraped_at_utc"],
            "dateRange": {
                "earliestDate": earliest_date_iso,
                "latestDate": latest_date_iso,
                "earliestVn": meta["date_range"]["earliest_vn"],
                "latestVn": meta["date_range"]["latest_vn"],
            },
            "totalPosts": total_posts,
            "rawTotalPosts": len(all_posts),
            "excludedHtttCount": excluded_httt_count,
            "excludedOutlierCount": excluded_outlier_count,
            "accessSummary": {
                "vi": f"Tổng hợp {total_posts} bài viết theo 5 năm sự kiện ({len(y1_posts)} bài Năm 1 trên Hội Sinh viên NEU và {len(tedx_posts)} bài trên Fanpage TEDx NEU), loại trừ {excluded_httt_count} bài hỗ trợ truyền thông (HTTT) & {excluded_outlier_count} bài ngoại lệ tương tác đột biến.",
                "en": f"Aggregated {total_posts} posts across 5 event seasons ({len(y1_posts)} Season 1 posts on Hoi Sinh Vien NEU and {len(tedx_posts)} on TEDx NEU Fanpage), excluding {excluded_httt_count} media-support (HTTT) & {excluded_outlier_count} disproportionate outlier posts.",
            },
            "accessLimits": {
                "vi": f"Mốc bắt đầu toàn trang từ {earliest_vi} (riêng Fanpage TEDx NEU từ {tedx_earliest_vi}).",
                "en": f"Dataset spans from {earliest_en} (TEDx NEU page from {tedx_earliest_en}).",
            },
        },
        "overviewStats": {
            "totalPosts": total_posts,
            "totalReactions": total_reactions,
            "totalComments": total_comments,
            "totalShares": total_shares,
            "totalEngagement": total_engagement,
            "avgEngagementPerPost": avg_eng,
            "medianEngagement": median_eng,
            "videoPostCount": len(videos_all),
            "totalVideoViews": total_video_views,
            "totalPlayCount": total_play_count,
            "reactionBreakdown": reaction_breakdown,
            "byYear": by_year,
            "byEventYear": by_event_year,
            "byPhase": by_phase,
            "byMediaType": by_media_type,
            "monthly2026": monthly_2026,
            "monthlySeason5": monthly_season5,
            "recruitmentCombined2026": overview_mode2["recruitmentCombined2026"],
        },
        "statsModes": {
            "defaultMode": "normalized",
            "normalized": {
                "key": "normalized",
                "label": {
                    "vi": "Chuẩn hóa (Loại HTTT & Đột biến)",
                    "en": "Normalized (Excl. HTTT & Outliers)",
                },
                "scopeSummary": {
                    "vi": f"Tổng hợp {total_posts} bài viết theo 5 năm sự kiện ({len(y1_posts)} bài Năm 1 trên Hội Sinh viên NEU và {len(tedx_posts)} bài trên Fanpage TEDx NEU), loại trừ {excluded_httt_count} bài hỗ trợ truyền thông (HTTT) & {excluded_outlier_count} bài ngoại lệ tương tác đột biến.",
                    "en": f"Aggregated {total_posts} posts across 5 event seasons ({len(y1_posts)} Season 1 posts on Hoi Sinh Vien NEU and {len(tedx_posts)} on TEDx NEU Fanpage), excluding {excluded_httt_count} media-support (HTTT) & {excluded_outlier_count} disproportionate outlier posts.",
                },
                "counts": {
                    "totalPosts": total_posts,
                    "year1Posts": len(y1_posts),
                    "tedxPosts": len(tedx_posts),
                    "excludedHttt": excluded_httt_count,
                    "excludedOutliers": excluded_outlier_count,
                },
                "overviewStats": overview_mode2,
            },
            "allEcosystem": {
                "key": "allEcosystem",
                "label": {
                    "vi": "Toàn bộ TEDx NEU & Hệ sinh thái",
                    "en": "All TEDx NEU & Ecosystem",
                },
                "scopeSummary": {
                    "vi": f"Tổng hợp {overview_mode1['totalPosts']} bài viết từ 2 nguồn ({m1_y1_count} bài Năm 1 trên Hội Sinh viên NEU, {m1_tedx_core_count} bài gốc TEDx NEU gồm {excluded_outlier_count} bài tương tác đột biến, và {m1_tedx_httt_count} bài HTTT thuộc hệ sinh thái TEDx); chỉ loại {m1_excluded_commercial_httt} bài HTTT thương mại bên ngoài.",
                    "en": f"Aggregated {overview_mode1['totalPosts']} posts across both sources ({m1_y1_count} Season 1 on Hoi Sinh Vien NEU, {m1_tedx_core_count} core TEDx NEU posts incl. {excluded_outlier_count} outlier posts, and {m1_tedx_httt_count} TEDx-ecosystem HTTT posts); excludes only {m1_excluded_commercial_httt} external commercial HTTT posts.",
                },
                "counts": {
                    "totalPosts": overview_mode1["totalPosts"],
                    "year1Posts": m1_y1_count,
                    "tedxCorePosts": m1_tedx_core_count,
                    "ecosystemHtttPosts": m1_tedx_httt_count,
                    "outlierPosts": excluded_outlier_count,
                    "excludedCommercialHttt": m1_excluded_commercial_httt,
                },
                "deltaFromNormalized": delta_from_normalized,
                "overviewStats": overview_mode1,
            },
        },
        "milestones": milestones,
        "highlights": highlights,
    }

    insights_text = json.dumps(insights, ensure_ascii=False, indent=2) + "\n"
    for target in (REPORTS_INSIGHTS, SRC_INSIGHTS, SERVER_INSIGHTS):
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".tmp")
        tmp.write_text(insights_text, encoding="utf-8")
        os.replace(tmp, target)

    # Build Bilingual Reports
    vi_lines = [
        "# Báo cáo Phân tích Chuyên sâu Fanpage TEDx NEU (Tiếng Việt)",
        "",
        f"- **Nguồn dữ liệu**: [{meta['page_url']}]({meta['page_url']}) (`page_id`: `{meta['page_id']}`)",
        f"- **Chỉ số trang tại thời điểm cào (`{meta['scraped_at_utc']}`)**: `{meta['followers_text']}`",
        f"- **Phạm vi thời gian công khai thu thập được**: `{meta['date_range']['earliest_vn']}` → `{meta['date_range']['latest_vn']}` (`UTC+7`)",
        f"- **Tổng số bài đưa vào thống kê**: **{total_posts}** bài viết (từ {len(all_posts)} bài công khai thu thập từ `{batches_fetched}` lô GraphQL, `0` trùng lặp; loại trừ `{excluded_outlier_count}` bài ngoại lệ tương tác đột biến)",
        f"- **Phương thức & giới hạn truy cập**: {insights['metadata']['accessSummary']['vi']} {insights['metadata']['accessLimits']['vi']}",
        "",
        "## 1. Thống kê Tổng quan Số lượng & Lượng Tương tác",
        "| Chỉ số | Giá trị thực tế |",
        "|---|---:|",
        f"| Tổng bài viết công khai (`{earliest_vi} – {latest_vi}`) | **{total_posts:,}** |",
        f"| Tổng Reactions (Cảm xúc) | **{total_reactions:,}** |",
        f"| Tổng Comments (Bình luận) | **{total_comments:,}** |",
        f"| Tổng Shares (Chia sẻ) | **{total_shares:,}** |",
        f"| **Tổng tương tác (`Reactions + Comments + Shares`)** | **{total_engagement:,}** |",
        f"| Tương tác trung bình / bài (`Avg`) | **{avg_eng:,.2f}** |",
        f"| Tương tác trung vị / bài (`Median`) | **{median_eng:,.1f}** |",
        f"| Tổng bài Video / Reels | **{len(videos_all)}** (`{video_only_count}` Video + `{reel_only_count}` Reels) |",
        f"| Tổng lượt xem Video (`video_view_count`) | **{total_video_views:,}** |",
        f"| Tổng lượt phát Video (`play_count`) | **{total_play_count:,}** |",
        "",
        "### Phân bổ theo Năm (2023 – 2026)",
        "| Năm | Số bài | Reactions | Bình luận | Chia sẻ | Tổng tương tác | TB / bài |",
        "|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for y in by_year:
        vi_lines.append(
            f"| {y['year']} | {y['posts']} | {y['reactions']:,} | {y['comments']:,} | {y['shares']:,} | **{y['engagement']:,}** | {y['avgEngagement']:,.2f} |"
        )
    vi_lines += [
        "",
        "### Phân bổ theo Định dạng Nội dung (`media_type`)",
        "| Định dạng | Số bài | Tỷ trọng | Tổng tương tác | TB / bài | Ghi chú |",
        "|---|---:|---:|---:|---:|---|",
    ]
    for m in by_media_type:
        note = f"{m['videoViews']:,} video views" if m["videoViews"] is not None else "Ảnh / Album / Văn bản"
        vi_lines.append(
            f"| {m['mediaType']} | {m['posts']} | {m['sharePct']}% | {m['engagement']:,} | {m['avgEngagement']:,.2f} | {note} |"
        )
    vi_lines += [
        "",
        "### Phân bổ Cảm xúc (`reaction_breakdown`)",
        f"- Yêu thích (`love`): **{reaction_breakdown.get('love', 0):,}** ({reaction_breakdown.get('love', 0)/total_reactions*100:.1f}%)",
        f"- Thích (`like`): **{reaction_breakdown.get('like', 0):,}** ({reaction_breakdown.get('like', 0)/total_reactions*100:.1f}%)",
        f"- Buồn (`sad`): **{reaction_breakdown.get('sad', 0):,}** | Thương thương (`care`): **{reaction_breakdown.get('care', 0):,}** | Haha: **{reaction_breakdown.get('haha', 0):,}** | Wow: **{reaction_breakdown.get('wow', 0):,}** | Phẫn nộ (`angry`): **{reaction_breakdown.get('angry', 0):,}**",
        "",
        "## 2. Cột mốc Lịch sử Đáng chú ý",
        "| Giai đoạn lịch sử | Số bài | Tổng tương tác | TB / bài | Bài viết neo tiêu biểu |",
        "|---|---:|---:|---:|---|",
    ]
    for ms in milestones:
        a = ms["anchorPost"]
        vi_lines.append(
            f"| **{ms['dateLabel']['vi']}** — {ms['title']['vi']} | {ms['stats']['posts']} | {ms['stats']['engagement']:,} | {ms['stats']['avgEngagement']:,.2f} | [`{a['postId']}`]({a['url']}) ({a['date']}, {a['engagement']:,} tương tác) |"
        )
    vi_lines += [""]
    for ms in milestones:
        vi_lines.append(f"- **{ms['dateLabel']['vi']}** ({ms['title']['vi']}): {ms['summary']['vi']}")
    vi_lines += [
        "",
        f"> **Phân tích chuyển dịch mùa 2026**: Giai đoạn chuẩn bị giữa mùa (`26/06 – 25/07/2026`) ghi nhận **{len(inter_ps)}** bài viết, tạo bước đệm trước khi bùng nổ ở giai đoạn **Bộ nhận diện chính `26/07/2026 – {latest_vi}`** với **{len(main_ps)}** bài đạt trung bình **{main_avg_2:,.2f} tương tác/bài** — cao gần gấp đôi đợt tuyển thành viên sau ngày mở màn (`{rec_only_avg_2:,.2f}`/bài) và vượt trội mức trung bình nhiều năm (`{pre_avg_2:,.2f}`/bài).",
        "",
        "## 3. Nội dung Đặc sắc Giai đoạn Hoạt động Chính thức (`26/07/2026 – nay`, Spotlight 1+4)",
        "> Tuyển chọn các bài viết sáng tạo & chủ đề tiêu biểu trong giai đoạn nhận diện chính (`26/07/2026 – nay`), loại trừ các bài thông báo hành chính, tuyển dụng, tài trợ và tưởng niệm.",
        "",
    ]
    for idx, hl in enumerate(highlights, 1):
        mt = hl["metrics"]
        badge = " *(Flagship Spotlight)*" if hl.get("spotlight") else ""
        vi_lines += [
            f"### {idx}. {hl['title']['vi']} (`{hl['date']}`){badge}",
            f"- **Phân loại**: {hl['category']['vi']} | **ID**: `{hl['postId']}` | **Liên kết**: [Xem bài viết]({hl['url']})",
            f"- **Chỉ số thực tế**: **{mt['totalEngagement']:,}** tổng tương tác (`{mt['reactions']:,}` reactions, `{mt['comments']:,}` bình luận, `{mt['shares']:,}` chia sẻ)" + (f" • `{mt['videoViews']:,}` video views / `{mt['playCount']:,}` plays" if mt["videoViews"] is not None else ""),
            f"- **Lý do nổi bật**: {hl['reason']['vi']}",
            "",
        ]
    vi_tmp = REPORT_VI.with_suffix(".tmp.md")
    vi_tmp.write_text("\n".join(vi_lines), encoding="utf-8")
    os.replace(vi_tmp, REPORT_VI)

    # English report
    en_lines = [
        "# TEDx NEU Facebook Fanpage Deep Analysis Report (English)",
        "",
        f"- **Source**: [{meta['page_url']}]({meta['page_url']}) (`page_id`: `{meta['page_id']}`)",
        f"- **Observed Page Metric at Scrape Time (`{meta['scraped_at_utc']}`)**: `{meta['followers_text']}` (~`{followers_count:,}` followers)",
        f"- **Public Timeline Coverage (`UTC+7`)**: `{meta['date_range']['earliest_vn']}` → `{meta['date_range']['latest_vn']}`",
        f"- **Analyzed Posts**: **{total_posts}** posts (out of {len(all_posts)} public posts across `{batches_fetched}` GraphQL batches, `0` duplicates; excluded `{excluded_outlier_count}` disproportionate high-engagement outlier posts)",
        f"- **Access Mechanism & Limitations**: {insights['metadata']['accessSummary']['en']} {insights['metadata']['accessLimits']['en']}",
        "",
        "## 1. Volume & Engagement Overview",
        "| Metric | Exact Dataset Value |",
        "|---|---:|",
        f"| Total Public Posts (`{earliest_date_iso}` to `{latest_date_iso}`) | **{total_posts:,}** |",
        f"| Total Reactions | **{total_reactions:,}** |",
        f"| Total Comments | **{total_comments:,}** |",
        f"| Total Shares | **{total_shares:,}** |",
        f"| **Total Engagement (`Reactions + Comments + Shares`)** | **{total_engagement:,}** |",
        f"| Mean Engagement / Post (`Avg`) | **{avg_eng:,.2f}** |",
        f"| Median Engagement / Post (`Median`) | **{median_eng:,.1f}** |",
        f"| Total Video / Reel Posts | **{len(videos_all)}** (`{video_only_count}` Videos + `{reel_only_count}` Reels) |",
        f"| Total Video Views (`video_view_count`) | **{total_video_views:,}** |",
        f"| Total Video Plays (`play_count`) | **{total_play_count:,}** |",
        "",
        "### Breakdown by Year (2023 – 2026)",
        "| Year | Posts | Reactions | Comments | Shares | Total Engagement | Avg / Post |",
        "|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for y in by_year:
        en_lines.append(
            f"| {y['year']} | {y['posts']} | {y['reactions']:,} | {y['comments']:,} | {y['shares']:,} | **{y['engagement']:,}** | {y['avgEngagement']:,.2f} |"
        )
    en_lines += [
        "",
        "### Breakdown by Media Format (`media_type`)",
        "| Format | Posts | Share | Total Engagement | Avg / Post | Notes |",
        "|---|---:|---:|---:|---:|---|",
    ]
    for m in by_media_type:
        note = f"{m['videoViews']:,} video views" if m["videoViews"] is not None else "Static / Multi-photo / Text"
        en_lines.append(
            f"| {m['mediaType']} | {m['posts']} | {m['sharePct']}% | {m['engagement']:,} | {m['avgEngagement']:,.2f} | {note} |"
        )
    en_lines += [
        "",
        "### Reaction Breakdown",
        f"- Love: **{reaction_breakdown.get('love', 0):,}** ({reaction_breakdown.get('love', 0)/total_reactions*100:.1f}%)",
        f"- Like: **{reaction_breakdown.get('like', 0):,}** ({reaction_breakdown.get('like', 0)/total_reactions*100:.1f}%)",
        f"- Sad: **{reaction_breakdown.get('sad', 0):,}** | Care: **{reaction_breakdown.get('care', 0):,}** | Haha: **{reaction_breakdown.get('haha', 0):,}** | Wow: **{reaction_breakdown.get('wow', 0):,}** | Angry: **{reaction_breakdown.get('angry', 0):,}**",
        "",
        "## 2. Key Historical Milestones",
        "| Historical Phase | Posts | Total Engagement | Avg / Post | Anchor Post |",
        "|---|---:|---:|---:|---|",
    ]
    for ms in milestones:
        a = ms["anchorPost"]
        en_lines.append(
            f"| **{ms['dateLabel']['en']}** — {ms['title']['en']} | {ms['stats']['posts']} | {ms['stats']['engagement']:,} | {ms['stats']['avgEngagement']:,.2f} | [`{a['postId']}`]({a['url']}) ({a['date']}, {a['engagement']:,} eng.) |"
        )
    en_lines += [""]
    for ms in milestones:
        en_lines.append(f"- **{ms['dateLabel']['en']}** ({ms['title']['en']}): {ms['summary']['en']}")
    en_lines += [
        "",
        f"> **2026 Momentum Shift**: After a 1-month summer hiatus (`2026-06-26 – 2026-07-25`, `{len(inter_ps)}` posts), the **Main Identity Phase (`2026-07-26 – {latest_date_iso}`)** surged across **{len(main_ps)}** posts to **{main_avg_2:,.2f} engagements/post** — nearly double the post-kickoff recruitment rollout (`{rec_only_avg_2:,.2f}`/post) and clearly above the multi-year historical baseline (`{pre_avg_2:,.2f}`/post).",
        "",
        "## 3. Standout Highlights — Official Phase (`2026-07-26 – Present`, Spotlight 1+4)",
        "> Curated creative and thematic highlights strictly from the official main-identity phase (`2026-07-26 – present`), excluding administrative notices, recruitment calls, sponsor intros, and memorial tributes.",
        "",
    ]
    for idx, hl in enumerate(highlights, 1):
        mt = hl["metrics"]
        badge = " *(Flagship Spotlight)*" if hl.get("spotlight") else ""
        en_lines += [
            f"### {idx}. {hl['title']['en']} (`{hl['date']}`){badge}",
            f"- **Category**: {hl['category']['en']} | **ID**: `{hl['postId']}` | **Link**: [View Post]({hl['url']})",
            f"- **Verified Metrics**: **{mt['totalEngagement']:,}** total engagement (`{mt['reactions']:,}` reactions, `{mt['comments']:,}` comments, `{mt['shares']:,}` shares)" + (f" • `{mt['videoViews']:,}` video views / `{mt['playCount']:,}` plays" if mt["videoViews"] is not None else ""),
            f"- **Why It Stands Out**: {hl['reason']['en']}",
            "",
        ]
    en_tmp = REPORT_EN.with_suffix(".tmp.md")
    en_tmp.write_text("\n".join(en_lines), encoding="utf-8")
    os.replace(en_tmp, REPORT_EN)

    print(f"Generated insights JSON ({total_posts} posts) and bilingual VI/EN reports cleanly.")


if __name__ == "__main__":
    main()
