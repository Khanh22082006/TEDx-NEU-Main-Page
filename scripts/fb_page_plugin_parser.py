#!/usr/bin/env python3
"""
Official Facebook Page Plugin (`plugins/page.php`) Timeline Parser.
Works reliably from both residential and datacenter (VPS) IPs without login walls.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.parse
import urllib.request
from typing import Any

VN_TZ = dt.timezone(dt.timedelta(hours=7))

PLUGIN_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
}


def extract_fbid_from_scontent(url: str) -> str | None:
    m = re.search(r"/\d+_(\d{10,20})_\d+_[no]\.", str(url or ""))
    return m.group(1) if m else None


def fetch_page_plugin_posts(page_url: str, timeout: int = 20) -> list[dict[str, Any]]:
    quoted = urllib.parse.quote(page_url, safe="")
    plugin_url = (
        f"https://www.facebook.com/plugins/page.php?href={quoted}"
        "&tabs=timeline&width=500&height=700"
    )
    req = urllib.request.Request(plugin_url, headers=PLUGIN_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")

    marker = '"timelinePosts":['
    pos = raw.find(marker)
    if pos == -1:
        return []

    arr, _ = json.JSONDecoder().raw_decode(raw, pos + len('"timelinePosts":'))
    if not isinstance(arr, list):
        return []

    out: list[dict[str, Any]] = []
    for item in arr:
        if not isinstance(item, dict):
            continue
        ct = int(item.get("createdTime") or 0)
        if not ct:
            continue
        created_dt = dt.datetime.fromtimestamp(ct, VN_TZ)
        created_at_vn = created_dt.strftime("%Y-%m-%d %H:%M:%S")
        date_vn = created_at_vn[:10]

        att_type = str(item.get("attachmentType") or "").lower()
        album_urls = [u for u in (item.get("albumPhotoURLs") or []) if isinstance(u, str) and u]
        photo_url = item.get("photoURL") if isinstance(item.get("photoURL"), str) else None
        fbids = [f for f in (extract_fbid_from_scontent(u) for u in album_urls) if f]
        primary_fbid = extract_fbid_from_scontent(photo_url or "") or (fbids[0] if fbids else None)

        if att_type == "video":
            media_type = "Video"
            attachment_count = 1
        elif att_type == "album" or len(album_urls) > 1:
            media_type = "Album"
            attachment_count = max(int(item.get("albumPhotoCount") or 0), len(album_urls), 2)
        elif att_type == "photo" or photo_url:
            media_type = "Photo"
            attachment_count = 1
        else:
            media_type = "Text"
            attachment_count = 0

        post_id = primary_fbid or f"pp_{ct}"
        # Page Plugin does not expose real post_id or pfbid; /photo/?fbid={scontent_id} frequently
        # fails with "content not available" for both Photos and Albums. Point to page_url safely
        # until SSR/GraphQL/seed resolves the real /posts/pfbid... permalink.
        permalink_url = page_url

        reactions = int(item.get("reactionCount") or 0)
        comments = int(item.get("commentCount") or 0)
        shares = int(item.get("shareCount") or 0)
        out.append(
            {
                "post_id": str(post_id),
                "permalink_url": permalink_url,
                "creation_time": ct,
                "created_at_vn": created_at_vn,
                "date_vn": date_vn,
                "year": int(date_vn[:4]),
                "month": date_vn[:7],
                "phase_id": "main_identity_2026_07_26_onward" if date_vn >= "2026-07-26" else "legacy_2023_to_2025",
                "message": str(item.get("message") or "").strip(),
                "media_type": media_type,
                "attachment_count": attachment_count,
                "thumbnail_url": photo_url or (album_urls[0] if album_urls else None),
                "album_photo_urls": album_urls,
                "album_photo_fbids": fbids,
                "reactions": reactions,
                "comments": comments,
                "shares": shares,
                "total_engagement": reactions + comments + shares,
                "reaction_breakdown": {},
                "video_views": None,
                "play_count": None,
            }
        )
    out.sort(key=lambda x: int(x["creation_time"]), reverse=True)
    return out


if __name__ == "__main__":
    for u in (
        "https://www.facebook.com/tedxneu",
        "https://www.facebook.com/NEU.EEC",
        "https://www.facebook.com/HoiSinhVienNeu",
        "https://www.facebook.com/tedxhanoi",
        "https://www.facebook.com/tedxftuhanoi",
    ):
        posts = fetch_page_plugin_posts(u)
        first = posts[0] if posts else {}
        print(u, "-> count:", len(posts), "| latest:", first.get("date_vn"), "| att:", first.get("attachment_count"), "| msg:", repr((first.get("message") or "")[:55]))
