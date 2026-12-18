import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import analyze_tedxneu_fb  # noqa: E402
import collage_utils  # noqa: E402
import refresh_insights_vps  # noqa: E402
import sync_ecosystem_ticker  # noqa: E402
import sync_latest_feed  # noqa: E402
import text_spellfix  # noqa: E402


def make_jpeg_bytes(width: int, height: int, color: tuple[int, int, int] = (20, 40, 80)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


class TestSyncLatestFeedImages(unittest.TestCase):
    def test_preserves_crisp_cached_images_and_collage_on_unchanged_post(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist_dir = Path(tmp) / "dist" / "assets" / "images"
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            dist_dir.mkdir(parents=True)
            pub_dir.mkdir(parents=True)

            collage_bytes = make_jpeg_bytes(1200, 720, (120, 10, 30))
            photo1_bytes = make_jpeg_bytes(2048, 2048, (30, 50, 90))
            reel2_bytes = make_jpeg_bytes(1000, 563, (60, 80, 40))

            (pub_dir / "news-post-1.jpg").write_bytes(photo1_bytes)
            (pub_dir / "news-post-2.jpg").write_bytes(reel2_bytes)
            (pub_dir / "news-post-3.jpg").write_bytes(collage_bytes)
            # Even if dist had a degraded 590x590 copy, stage_existing_images picks crisp pub_dir
            (dist_dir / "news-post-3.jpg").write_bytes(make_jpeg_bytes(590, 590, (0, 0, 0)))

            staged = sync_latest_feed.stage_existing_images([dist_dir, pub_dir])
            self.assertEqual(staged["assets/images/news-post-3.jpg"], collage_bytes)

            with mock.patch.object(sync_latest_feed, "fetch_image", side_effect=AssertionError("Should not re-fetch")), \
                 mock.patch.object(sync_latest_feed, "fetch_og_image_url", side_effect=AssertionError("Should not fetch og")):
                for idx, (pid, path_key, expected_bytes, expected_size) in enumerate(
                    [
                        ("1104231602650433", "assets/images/news-post-1.jpg", photo1_bytes, (2048, 2048)),
                        ("1103194786087448", "assets/images/news-post-2.jpg", reel2_bytes, (1000, 563)),
                        ("1102080632865530", "assets/images/news-post-3.jpg", collage_bytes, (1200, 720)),
                    ],
                    1,
                ):
                    item = {
                        "postId": pid,
                        "mediaType": "Album" if idx != 2 else "Reel",
                        "attachmentCount": 19 if idx == 3 else 1,
                        "thumbnailUrl": "https://example.com/lowres-590.jpg",
                        "url": f"https://www.facebook.com/tedxneu/posts/{pid}",
                        "rawStory": None,
                        "existingImagePath": path_key,
                    }
                    ok = sync_latest_feed.resolve_and_save_item_image(
                        item=item,
                        img_dirs=[dist_dir, pub_dir],
                        img_filename=f"news-post-{idx}.jpg",
                        staged_prev_images=staged,
                    )
                    self.assertTrue(ok)
                    for d in (dist_dir, pub_dir):
                        out_bytes = (d / f"news-post-{idx}.jpg").read_bytes()
                        self.assertEqual(out_bytes, expected_bytes)
                        self.assertEqual(sync_latest_feed.get_image_size_from_bytes(out_bytes), expected_size)

    def test_brand_new_album_without_sub_urls_builds_fbid_collage(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)

            item = {
                "postId": "999999999999999",
                "mediaType": "Album",
                "attachmentCount": 20,
                "thumbnailUrl": "https://example.com/lowres-590.jpg",
                "url": "https://www.facebook.com/tedxneu/posts/pfbidTEST",
                "rawStory": None,
                "existingImagePath": None,
            }
            fake_fbids = ["100000000000001", "100000000000002", "100000000000003", "100000000000004", "100000000000005"]

            def fake_fetch_image(url: str, headers=None) -> Image.Image:
                if "lowres-590" in url:
                    raise AssertionError("Should build collage instead of settling for thumbnailUrl")
                return Image.new("RGB", (1200, 1200), (40, 60, 100))

            with mock.patch.object(sync_latest_feed, "extract_post_fbids", return_value=fake_fbids), \
                 mock.patch.object(sync_latest_feed, "fetch_image", side_effect=fake_fetch_image):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=item,
                    img_dirs=[pub_dir],
                    img_filename="news-post-1.jpg",
                    staged_prev_images={},
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-1.jpg") as saved:
                self.assertEqual(saved.size, (1200, 720))

    def test_brand_new_single_post_prefers_highres_og_over_lowres_thumbnail_and_upgrades_degraded_cache(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            degraded_bytes = make_jpeg_bytes(590, 590, (10, 10, 10))
            (pub_dir / "news-post-1.jpg").write_bytes(degraded_bytes)
            staged = sync_latest_feed.stage_existing_images([pub_dir])

            item = {
                "postId": "888888888888888",
                "mediaType": "Photo",
                "attachmentCount": 1,
                "thumbnailUrl": "https://example.com/thumb-590.jpg",
                "url": "https://www.facebook.com/tedxneu/posts/pfbidSINGLE",
                "rawStory": None,
                "existingImagePath": "assets/images/news-post-1.jpg",
            }

            def fake_fetch_image(url: str, headers=None) -> Image.Image:
                if "og-highres" in url:
                    return Image.new("RGB", (2048, 2048), (90, 20, 30))
                return Image.new("RGB", (590, 590), (10, 10, 10))

            with mock.patch.object(sync_latest_feed, "fetch_og_image_url", return_value="https://example.com/og-highres.jpg"), \
                 mock.patch.object(sync_latest_feed, "fetch_image", side_effect=fake_fetch_image):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=item,
                    img_dirs=[pub_dir],
                    img_filename="news-post-1.jpg",
                    staged_prev_images=staged,
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-1.jpg") as saved:
                self.assertEqual(saved.size, (2048, 2048))

    def test_shifted_post_copies_crisp_bytes_to_new_slot(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            photo1_bytes = make_jpeg_bytes(2048, 2048, (30, 50, 90))
            (pub_dir / "news-post-1.jpg").write_bytes(photo1_bytes)
            staged = sync_latest_feed.stage_existing_images([pub_dir])

            shifted_item = {
                "postId": "1104231602650433",
                "mediaType": "Album",
                "attachmentCount": 7,
                "thumbnailUrl": "https://example.com/lowres-590.jpg",
                "url": "https://www.facebook.com/tedxneu/posts/1104231602650433",
                "rawStory": None,
                "existingImagePath": "assets/images/news-post-1.jpg",
            }
            with mock.patch.object(sync_latest_feed, "fetch_image", side_effect=AssertionError("Should not re-fetch")):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=shifted_item,
                    img_dirs=[pub_dir],
                    img_filename="news-post-2.jpg",
                    staged_prev_images=staged,
                )
            self.assertTrue(ok)
            self.assertEqual((pub_dir / "news-post-2.jpg").read_bytes(), photo1_bytes)

    def test_extract_post_fbids_excludes_post_id_and_skips_failing_fbid(self) -> None:
        html_body = (
            'href="/photo/?fbid=1102080632865530&set=a.1" '
            'href="/photo/?fbid=100000000000001&set=pcb.1" '
            'href="/photo/?fbid=100000000000002&set=pcb.1" '
            'href="/photo/?fbid=100000000000001&set=pcb.1" '
            'href="/photo/?fbid=100000000000003&set=pcb.1" '
            'href="/photo/?fbid=100000000000004&set=pcb.1" '
            'href="/photo/?fbid=100000000000005&set=pcb.1" '
            'href="/photo/?fbid=100000000000006&set=pcb.1" '
        )

        class FakeResp:
            def __init__(self, text: str) -> None:
                self._text = text

            def read(self) -> bytes:
                return self._text.encode("utf-8")

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        with mock.patch("urllib.request.urlopen", return_value=FakeResp(html_body)):
            extracted = sync_latest_feed.extract_post_fbids(
                "https://www.facebook.com/tedxneu/posts/pfbidTEST",
                limit=10,
                exclude_ids={"1102080632865530"},
            )
        self.assertEqual(
            extracted,
            [
                "100000000000001",
                "100000000000002",
                "100000000000003",
                "100000000000004",
                "100000000000005",
                "100000000000006",
            ],
        )

        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            item = {
                "postId": "1102080632865530",
                "mediaType": "Album",
                "attachmentCount": 19,
                "thumbnailUrl": "https://example.com/lowres-590.jpg",
                "url": "https://www.facebook.com/tedxneu/posts/pfbidTEST",
                "rawStory": None,
                "existingImagePath": None,
            }

            def fake_fetch_image(url: str, headers=None) -> Image.Image:
                if "100000000000002" in url:
                    raise RuntimeError("HTTP 404 for non-photo fbid")
                return Image.new("RGB", (1000, 1000), (40, 80, 120))

            with mock.patch("urllib.request.urlopen", return_value=FakeResp(html_body)), \
                 mock.patch.object(sync_latest_feed, "fetch_image", side_effect=fake_fetch_image):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=item,
                    img_dirs=[pub_dir],
                    img_filename="news-post-3.jpg",
                    staged_prev_images={},
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-3.jpg") as saved:
                self.assertEqual(saved.size, (1200, 720))


class TestAnalyzeMilestoneCopy(unittest.TestCase):
    def test_ms_pre_2026_05_10_excludes_post_count_and_matches_all_outputs(self) -> None:
        analyze_tedxneu_fb.main()
        src_data = json.loads((ROOT / "src" / "data" / "fanpageInsights.json").read_text(encoding="utf-8"))
        srv_data = json.loads((ROOT / "server" / "fanpageInsights.json").read_text(encoding="utf-8"))
        rep_data = json.loads((ROOT / "reports" / "tedxneu_fanpage_insights.json").read_text(encoding="utf-8"))
        self.assertEqual(src_data, srv_data)
        self.assertEqual(src_data, rep_data)

        pre_ms = next(m for m in src_data["milestones"] if m["id"] == "ms-pre-2026-05-10")
        self.assertNotIn("Tổng cộng 304 bài viết", pre_ms["summary"]["vi"])
        self.assertNotIn("tương tác", pre_ms["summary"]["vi"].lower())
        self.assertNotIn("engagements", pre_ms["summary"]["en"].lower())
        self.assertIn("bản sắc", pre_ms["summary"]["vi"].lower())
        self.assertIn("VANG", pre_ms["summary"]["vi"])
        self.assertIn("RESONANCE", pre_ms["summary"]["vi"])
        self.assertIn("Zooming In The Z", pre_ms["summary"]["vi"])
        self.assertIn("Speaker Revealed", pre_ms["summary"]["vi"])

        vi_md = (ROOT / "reports" / "TEDXNEU_FANPAGE_ANALYSIS_VI.md").read_text(encoding="utf-8")
        en_md = (ROOT / "reports" / "TEDXNEU_FANPAGE_ANALYSIS_EN.md").read_text(encoding="utf-8")
        self.assertIn(pre_ms["summary"]["vi"], vi_md)
        self.assertIn(pre_ms["summary"]["en"], en_md)

    def test_refresh_insights_vps_preserves_ms_pre_copy(self) -> None:
        posts_path = ROOT / "reports" / "tedxneu_fanpage_posts.json"
        y1_path = ROOT / "reports" / "tedxneu_year1_2022_posts.json"
        orig_posts_text = posts_path.read_text(encoding="utf-8")
        orig_y1_text = y1_path.read_text(encoding="utf-8") if y1_path.exists() else None
        try:
            with mock.patch.object(refresh_insights_vps, "fetch_html", return_value="<html></html>"), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None):
                refresh_insights_vps.main()
        finally:
            posts_path.write_text(orig_posts_text, encoding="utf-8")
            if orig_y1_text is not None:
                y1_path.write_text(orig_y1_text, encoding="utf-8")
            analyze_tedxneu_fb.main()

        srv_data = json.loads((ROOT / "server" / "fanpageInsights.json").read_text(encoding="utf-8"))
        pre_ms = next(m for m in srv_data["milestones"] if m["id"] == "ms-pre-2026-05-10")
        self.assertNotIn("Tổng cộng 304 bài viết", pre_ms["summary"]["vi"])
        self.assertIn("Hành trình xây dựng bản sắc TEDx NEU", pre_ms["summary"]["vi"])

    def test_httt_and_outliers_excluded_and_event_years_computed(self) -> None:
        raw_posts = json.loads((ROOT / "reports" / "tedxneu_fanpage_posts.json").read_text(encoding="utf-8"))["posts"]
        y1_posts = json.loads((ROOT / "reports" / "tedxneu_year1_2022_posts.json").read_text(encoding="utf-8"))["posts"]
        all_posts = raw_posts + y1_posts
        metric_posts = [p for p in all_posts if not analyze_tedxneu_fb.is_excluded_from_stats(p)]
        insights = json.loads((ROOT / "reports" / "tedxneu_fanpage_insights.json").read_text(encoding="utf-8"))
        ov = insights["overviewStats"]
        httt_count = sum(1 for p in raw_posts if analyze_tedxneu_fb.is_httt_post(p))
        self.assertEqual(httt_count, 22)
        self.assertEqual(ov["totalPosts"], len(metric_posts))
        self.assertEqual(sum(s["posts"] for s in ov["byEventYear"]), len(metric_posts))
        self.assertEqual([s["seasonNumber"] for s in ov["byEventYear"]], [1, 2, 3, 4, 5])
        self.assertEqual(sum(m["posts"] for m in ov["byMediaType"]), len(metric_posts))
        self.assertTrue(all(m["month"] >= "2026-05" for m in ov["monthlySeason5"]))
        expected_eng = sum(p["total_engagement"] for p in metric_posts)
        self.assertEqual(ov["totalEngagement"], expected_eng)


class TestCollageSixLayoutsAndExtraFormula(unittest.TestCase):
    def test_compute_extra_overlay_count_matches_remaining_including_5th_tile(self) -> None:
        self.assertEqual(collage_utils.compute_extra_overlay_count(5, 5), 0)
        self.assertEqual(collage_utils.compute_extra_overlay_count(6, 5), 2)
        self.assertEqual(collage_utils.compute_extra_overlay_count(7, 5), 3)
        self.assertEqual(collage_utils.compute_extra_overlay_count(19, 5), 15)
        self.assertEqual(collage_utils.compute_extra_overlay_count(4, 4), 0)

    def test_compose_post_thumbnail_supports_all_six_photo_counts(self) -> None:
        colors = [
            (220, 40, 40),
            (40, 160, 220),
            (60, 200, 100),
            (230, 190, 40),
            (210, 210, 220),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            # 1 image
            size1 = collage_utils.compose_post_thumbnail(
                [Image.new("RGB", (1400, 900), colors[0])],
                tmp_dir / "n1.jpg",
                total_attachments=1,
            )
            self.assertEqual(size1, (1400, 900))

            # 2, 3, 4, 5, 6, 7, 19 images -> all 1200x720
            imgs5 = [Image.new("RGB", (800, 800), c) for c in colors]
            for n_imgs, total_att in [(2, 2), (3, 3), (4, 4), (5, 5), (5, 6), (5, 7), (5, 19)]:
                out = tmp_dir / f"n{total_att}.jpg"
                sz = collage_utils.compose_post_thumbnail(imgs5[:n_imgs], out, total_attachments=total_att)
                self.assertEqual(sz, (1200, 720))

            # For 5 images: bottom-right tile remains bright (no dark +X overlay)
            # Compare bottom-right average luminance of n5 vs n6
            with Image.open(tmp_dir / "n5.jpg") as im5, Image.open(tmp_dir / "n6.jpg") as im6:
                br5 = im5.crop((820, 400, 1180, 700))
                br6 = im6.crop((820, 400, 1180, 700))
                lum5 = sum(sum(px) for px in br5.getdata())
                lum6 = sum(sum(px) for px in br6.getdata())
                self.assertGreater(lum5, lum6)

            self.assertEqual(collage_utils.compute_extra_overlay_count(5, 4), 2)
            self.assertEqual(collage_utils.compute_extra_overlay_count(9, 4), 6)
            collage_utils.compose_post_thumbnail(imgs5[:4], tmp_dir / "n4_of_5.jpg", total_attachments=5)
            with Image.open(tmp_dir / "n4.jpg") as im4, Image.open(tmp_dir / "n4_of_5.jpg") as im4_5:
                lum4 = sum(sum(px) for px in im4.crop((700, 420, 1150, 680)).getdata())
                lum4_5 = sum(sum(px) for px in im4_5.crop((700, 420, 1150, 680)).getdata())
                self.assertGreater(lum4, lum4_5)


class TestVietnameseSpellfix(unittest.TestCase):
    def test_fixes_common_typos_while_preserving_casing_and_brands(self) -> None:
        raw = (
            'Chiều tối ngày 26/11, triển lãm “RẠN” của TEDx NEU 2026 '
            'đã chính thức diễn ta . Xem thêm tại https://tedxneu.freedynamicdns.net/news'
        )
        fixed = text_spellfix.fix_vietnamese_spelling(raw)
        self.assertIn("đã chính thức diễn ra.", fixed)
        self.assertIn("TEDx NEU 2026", fixed)
        self.assertIn("https://tedxneu.freedynamicdns.net/news", fixed)

        upper = text_spellfix.fix_vietnamese_spelling("CHÍNH THỨC DIỄN TA TRIỄN LÃM APORIA")
        self.assertEqual(upper, "CHÍNH THỨC DIỄN RA TRIỂN LÃM APORIA")

    def test_format_card_copy_and_ticker_summarizer_apply_spellfix(self) -> None:
        msg = "RECAP TRIỄN LÃM “RẠN”\nTriển lãm của TEDx NEU 2026 đã chính thức diễn ta , chia sẽ nhiều góc nhìn."
        title, summary, ticker_text = sync_latest_feed.format_card_copy(msg, 1)
        self.assertEqual(title, "RECAP TRIỂN LÃM “RẠN”")
        self.assertIn("đã chính thức diễn ra, chia sẻ nhiều góc nhìn.", summary)
        self.assertIn("TRIỂN LÃM", ticker_text)

        eco = sync_ecosystem_ticker.summarize_post_for_ticker(
            "HSV NEU",
            "CHÍNH THỨC DIỄN TA NGÀY HỘI\nChia sẽ thông tin tại https://example.com/diễn_ta",
            "2026-11-27",
        )
        self.assertIn("DIỄN RA", eco)


def _make_synthetic_post(
    post_id: str,
    date_vn: str,
    creation_time: int,
    reactions: int = 10,
    permalink_url: str | None = None,
    source_page: str | None = None,
    last_refreshed_at: str | None = None,
) -> dict:
    post = {
        "post_id": post_id,
        "permalink_url": permalink_url or f"https://www.facebook.com/tedxneu/posts/{post_id}",
        "creation_time": creation_time,
        "created_at_vn": f"{date_vn} 12:00:00",
        "date_vn": date_vn,
        "year": int(date_vn[:4]),
        "month": date_vn[:7],
        "phase_id": "main_identity_2026_07_26_onward" if date_vn >= "2026-07-26" else "pre_season",
        "message": f"Post {post_id}",
        "media_type": "Photo",
        "attachment_count": 1,
        "thumbnail_url": None,
        "reactions": reactions,
        "reaction_breakdown": {"like": reactions},
        "comments": 1,
        "shares": 1,
        "total_engagement": reactions + 2,
        "video_views": None,
        "play_count": None,
    }
    if source_page:
        post["source_page"] = source_page
    if last_refreshed_at:
        post["last_refreshed_at"] = last_refreshed_at
    return post


def _make_story_html(
    post_id: str,
    creation_time: int,
    reactions: int,
    comments: int = 2,
    shares: int = 1,
    permalink_url: str | None = None,
) -> str:
    story = {
        "post_id": post_id,
        "creation_time": creation_time,
        "comet_sections": {
            "content": {"story": {"message": {"text": f"Post {post_id}"}, "attachments": []}},
            "feedback": {
                "story": {
                    "feedback_context": {
                        "feedback_target_with_context": {
                            "comet_ufi_summary_and_actions_renderer": {
                                "feedback": {
                                    "reaction_count": {"count": reactions},
                                    "comment_rendering_instance": {"comments": {"total_count": comments}},
                                    "share_count": {"count": shares},
                                    "top_reactions": {
                                        "edges": [
                                            {
                                                "node": {"id": "1635855486666999", "localized_name": "Like"},
                                                "reaction_count": reactions,
                                            }
                                        ]
                                    },
                                }
                            }
                        }
                    }
                }
            },
        },
    }
    if permalink_url:
        story["permalink_url"] = permalink_url
    return f'<html><script type="application/json">{json.dumps({"story": story})}</script></html>'


class TestRefreshInsightsVpsRotation(unittest.TestCase):
    def test_selects_all_new_season_posts_plus_40_oldest_old_posts_including_year1(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            posts_path = tmp_dir / "tedxneu_fanpage_posts.json"
            y1_path = tmp_dir / "tedxneu_year1_2022_posts.json"
            updates_path = tmp_dir / "fanpageUpdates.json"

            new_posts = [
                _make_synthetic_post(
                    f"900{i}",
                    f"2026-08-0{i + 1}",
                    1785600000 + i * 100,
                    reactions=50,
                    permalink_url=f"https://www.facebook.com/reel/8800{i}/" if i == 0 else None,
                )
                for i in range(5)
            ]
            # 30 never-refreshed main old posts + 30 previously-refreshed main old posts
            old_main_posts = []
            for i in range(60):
                day = (i % 28) + 1
                refreshed = f"2026-11-27T00:{i % 60:02d}:00Z" if i >= 30 else None
                old_main_posts.append(
                    _make_synthetic_post(
                        f"200{i:02d}",
                        f"2024-05-{day:02d}",
                        1714500000 + i * 100,
                        reactions=20,
                        last_refreshed_at=refreshed,
                    )
                )

            # 25 Year 1 posts: 10 never-refreshed, 15 already refreshed earlier
            y1_posts = []
            for i in range(25):
                day = (i % 20) + 1
                refreshed = f"2026-11-27T01:{i:02d}:00Z" if i >= 10 else None
                y1_posts.append(
                    _make_synthetic_post(
                        f"100{i:02d}",
                        f"2022-11-{day:02d}",
                        1667260000 + i * 100,
                        reactions=30,
                        permalink_url=(
                            f"https://www.facebook.com/HoiSinhVienNeu/videos/{7000 + i}/"
                            if i % 2 == 0
                            else f"https://www.facebook.com/HoiSinhVienNeu/posts/pfbidY1{i:02d}"
                        ),
                        source_page="HoiSinhVienNeu",
                        last_refreshed_at=refreshed,
                    )
                )

            # Direct pure-helper check
            selected_new, selected_old = refresh_insights_vps.select_posts_for_refresh(
                new_posts + old_main_posts + y1_posts
            )
            self.assertEqual([p["post_id"] for p in selected_new], ["9004", "9003", "9002", "9001", "9000"])
            self.assertEqual(len(selected_old), 40)
            # 10 never-refreshed Year 1 (2022) + 30 never-refreshed main old (2024) = 40
            selected_old_ids = [p["post_id"] for p in selected_old]
            self.assertEqual(selected_old_ids[:10], [f"100{i:02d}" for i in range(10)])
            self.assertEqual(selected_old_ids[10:], [f"200{i:02d}" for i in range(30)])

            posts_path.write_text(
                json.dumps({"metadata": {"page_name": "TEDx NEU"}, "posts": new_posts + old_main_posts}, indent=2),
                encoding="utf-8",
            )
            y1_path.write_text(
                json.dumps({"metadata": {"page_name": "Hội Sinh viên NEU"}, "posts": y1_posts}, indent=2),
                encoding="utf-8",
            )

            all_by_url = {p["permalink_url"]: p for p in new_posts + old_main_posts + y1_posts}
            fetched_urls: list[str] = []

            def fake_fetch_html(url: str) -> str:
                fetched_urls.append(url)
                if url in (refresh_insights_vps.PAGE_URL, refresh_insights_vps.PAGE_URL + "/reels/"):
                    return "<html></html>"
                post = all_by_url.get(url)
                if not post:
                    return "<html></html>"
                # Deliberately omit permalink_url so normalize_story falls back to /posts/{pid}
                return _make_story_html(post["post_id"], post["creation_time"], post["reactions"] + 5)

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", side_effect=fake_fetch_html), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                 mock.patch.object(refresh_insights_vps, "_utc_now_iso", return_value="2026-11-28T05:25:10Z"), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main") as mock_analyze:
                refresh_insights_vps.main()

            mock_analyze.assert_called_once()
            per_post_fetches = [
                u for u in fetched_urls
                if u not in (refresh_insights_vps.PAGE_URL, refresh_insights_vps.PAGE_URL + "/reels/")
            ]
            self.assertEqual(len(per_post_fetches), 45)

            saved_main = json.loads(posts_path.read_text(encoding="utf-8"))
            saved_y1 = json.loads(y1_path.read_text(encoding="utf-8"))

            main_by_id = {p["post_id"]: p for p in saved_main["posts"]}
            y1_by_id = {p["post_id"]: p for p in saved_y1["posts"]}

            # Year 1 posts must stay out of POSTS_JSON
            self.assertEqual(len(main_by_id), 65)
            self.assertFalse(any(pid in main_by_id for pid in y1_by_id))
            self.assertTrue(saved_main["metadata"]["date_range"]["earliest_vn"].startswith("2024-05-"))

            # New-season posts refreshed & /reel/ permalink preserved
            for p in new_posts:
                saved = main_by_id[p["post_id"]]
                self.assertEqual(saved["last_refreshed_at"], "2026-11-28T05:25:10Z")
                self.assertEqual(saved["reactions"], 55)
            self.assertEqual(main_by_id["9000"]["permalink_url"], "https://www.facebook.com/reel/88000/")

            # Selected Year 1 posts updated in YEAR1_JSON with source_page & HoiSinhVienNeu permalink preserved
            for i in range(10):
                saved = y1_by_id[f"100{i:02d}"]
                self.assertEqual(saved["last_refreshed_at"], "2026-11-28T05:25:10Z")
                self.assertEqual(saved["reactions"], 35)
                self.assertEqual(saved["source_page"], "HoiSinhVienNeu")
                self.assertIn("HoiSinhVienNeu", saved["permalink_url"])
            for i in range(10, 25):
                self.assertEqual(y1_by_id[f"100{i:02d}"]["last_refreshed_at"], f"2026-11-27T01:{i:02d}:00Z")

            # Selected 30 old main posts updated; remaining 30 untouched
            for i in range(30):
                self.assertEqual(main_by_id[f"200{i:02d}"]["last_refreshed_at"], "2026-11-28T05:25:10Z")
            for i in range(30, 60):
                self.assertEqual(main_by_id[f"200{i:02d}"]["last_refreshed_at"], f"2026-11-27T00:{i % 60:02d}:00Z")

    def test_consecutive_cycles_rotate_through_old_posts_via_last_refreshed_at(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            posts_path = tmp_dir / "tedxneu_fanpage_posts.json"
            y1_path = tmp_dir / "tedxneu_year1_2022_posts.json"
            updates_path = tmp_dir / "fanpageUpdates.json"

            new_posts = [
                _make_synthetic_post(f"910{i}", f"2026-09-0{i + 1}", 1788200000 + i * 100, reactions=40)
                for i in range(2)
            ]
            old_main_posts = [
                _make_synthetic_post(f"210{i:02d}", f"2024-06-{(i % 28) + 1:02d}", 1717200000 + i * 100, reactions=15)
                for i in range(65)
            ]
            y1_posts = [
                _make_synthetic_post(
                    f"110{i:02d}",
                    f"2022-10-{(i % 25) + 1:02d}",
                    1666000000 + i * 100,
                    reactions=25,
                    permalink_url=f"https://www.facebook.com/HoiSinhVienNeu/videos/{8000 + i}/",
                    source_page="HoiSinhVienNeu",
                )
                for i in range(25)
            ]
            # 65 + 25 = 90 old posts total

            posts_path.write_text(
                json.dumps({"metadata": {}, "posts": new_posts + old_main_posts}, indent=2),
                encoding="utf-8",
            )
            y1_path.write_text(
                json.dumps({"metadata": {}, "posts": y1_posts}, indent=2),
                encoding="utf-8",
            )

            all_by_url = {p["permalink_url"]: p for p in new_posts + old_main_posts + y1_posts}
            new_urls = {p["permalink_url"] for p in new_posts}
            # Simulate one deleted/unparseable old post returning empty HTML (should still rotate!)
            unparseable_old_pid = "11000"

            cycle_stamps = [
                "2026-11-28T05:25:00Z",
                "2026-11-28T13:25:00Z",
                "2026-11-28T21:25:00Z",
            ]
            cycle_fetched_new: list[set[str]] = []
            cycle_fetched_old: list[set[str]] = []

            for stamp in cycle_stamps:
                seen_new: set[str] = set()
                seen_old: set[str] = set()

                def fake_fetch_html(url: str) -> str:
                    if url in (refresh_insights_vps.PAGE_URL, refresh_insights_vps.PAGE_URL + "/reels/"):
                        return "<html></html>"
                    post = all_by_url[url]
                    pid = post["post_id"]
                    if url in new_urls:
                        seen_new.add(pid)
                    else:
                        seen_old.add(pid)
                    if pid == unparseable_old_pid:
                        return "<html><body>Unavailable</body></html>"
                    return _make_story_html(pid, post["creation_time"], post["reactions"] + 1)

                with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                     mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                     mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                     mock.patch.object(refresh_insights_vps, "fetch_html", side_effect=fake_fetch_html), \
                     mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                     mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                     mock.patch.object(refresh_insights_vps, "_utc_now_iso", return_value=stamp), \
                     mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None), \
                     mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main"):
                    refresh_insights_vps.main()

                cycle_fetched_new.append(seen_new)
                cycle_fetched_old.append(seen_old)

            # New-season posts refreshed every cycle
            for seen in cycle_fetched_new:
                self.assertEqual(seen, {"9100", "9101"})

            c1_old, c2_old, c3_old = cycle_fetched_old
            self.assertEqual(len(c1_old), 40)
            self.assertEqual(len(c2_old), 40)
            self.assertEqual(len(c3_old), 40)

            # Cycle 1 and Cycle 2 batches are completely disjoint (80 distinct old posts)
            self.assertEqual(len(c1_old & c2_old), 0)

            # Cycle 3 picks remaining 10 never-refreshed + 30 oldest from Cycle 1 (0 from Cycle 2)
            all_old_ids = {p["post_id"] for p in old_main_posts + y1_posts}
            remaining_never_refreshed = all_old_ids - (c1_old | c2_old)
            self.assertEqual(len(remaining_never_refreshed), 10)
            self.assertTrue(remaining_never_refreshed.issubset(c3_old))
            self.assertEqual(len(c3_old & c1_old), 30)
            self.assertEqual(len(c3_old & c2_old), 0)

            # All 90 old posts (including unparseable Year 1 post 11000) now have last_refreshed_at
            final_main = json.loads(posts_path.read_text(encoding="utf-8"))["posts"]
            final_y1 = json.loads(y1_path.read_text(encoding="utf-8"))["posts"]
            for p in final_main + final_y1:
                self.assertTrue(p.get("last_refreshed_at"), f"Missing last_refreshed_at on {p['post_id']}")

    def test_soft_time_limit_stops_gracefully_and_persists_partial_progress(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            posts_path = tmp_dir / "tedxneu_fanpage_posts.json"
            y1_path = tmp_dir / "tedxneu_year1_2022_posts.json"
            updates_path = tmp_dir / "fanpageUpdates.json"

            new_posts = [
                _make_synthetic_post(f"920{i}", f"2026-10-0{i + 1}", 1790800000 + i * 100, reactions=10)
                for i in range(3)
            ]
            old_main_posts = [
                _make_synthetic_post(f"220{i:02d}", f"2024-07-{(i % 28) + 1:02d}", 1720000000 + i * 100, reactions=10)
                for i in range(50)
            ]
            y1_posts = [
                _make_synthetic_post(
                    f"120{i:02d}",
                    f"2022-11-{(i % 20) + 1:02d}",
                    1667300000 + i * 100,
                    reactions=10,
                    permalink_url=f"https://www.facebook.com/HoiSinhVienNeu/videos/{9000 + i}/",
                    source_page="HoiSinhVienNeu",
                )
                for i in range(10)
            ]

            posts_path.write_text(
                json.dumps({"metadata": {}, "posts": new_posts + old_main_posts}, indent=2),
                encoding="utf-8",
            )
            y1_path.write_text(
                json.dumps({"metadata": {}, "posts": y1_posts}, indent=2),
                encoding="utf-8",
            )

            all_by_url = {p["permalink_url"]: p for p in new_posts + old_main_posts + y1_posts}
            fetched_pids: list[str] = []

            def fake_fetch_html(url: str) -> str:
                if url in (refresh_insights_vps.PAGE_URL, refresh_insights_vps.PAGE_URL + "/reels/"):
                    return "<html></html>"
                post = all_by_url[url]
                fetched_pids.append(post["post_id"])
                return _make_story_html(post["post_id"], post["creation_time"], 99)

            # start_mono = 0.0; allow 10 iterations (each checks monotonic before fetch + before sleep),
            # then cross >= 210.0 right before iteration 11 fetch.
            mono_values = [0.0] + [float(i * 10) for i in range(22)] + [211.0] * 20

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", side_effect=fake_fetch_html), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                 mock.patch.object(refresh_insights_vps, "_utc_now_iso", return_value="2026-11-28T05:28:30Z"), \
                 mock.patch.object(refresh_insights_vps.time, "monotonic", side_effect=mono_values), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main") as mock_analyze:
                refresh_insights_vps.main()

            mock_analyze.assert_called_once()
            # 3 new-season posts first + 7 Year 1 old posts = 10 total before hitting >= 210s
            self.assertEqual(len(fetched_pids), 10)
            self.assertEqual(fetched_pids[:3], ["9202", "9201", "9200"])
            self.assertEqual(fetched_pids[3:], [f"120{i:02d}" for i in range(7)])

            saved_main = {p["post_id"]: p for p in json.loads(posts_path.read_text(encoding="utf-8"))["posts"]}
            saved_y1 = {p["post_id"]: p for p in json.loads(y1_path.read_text(encoding="utf-8"))["posts"]}

            for pid in fetched_pids[:3]:
                self.assertEqual(saved_main[pid]["reactions"], 99)
                self.assertEqual(saved_main[pid]["last_refreshed_at"], "2026-11-28T05:28:30Z")
            for pid in fetched_pids[3:]:
                self.assertEqual(saved_y1[pid]["reactions"], 99)
                self.assertEqual(saved_y1[pid]["last_refreshed_at"], "2026-11-28T05:28:30Z")
            # Unprocessed posts remain untouched
            for i in range(7, 10):
                self.assertEqual(saved_y1[f"120{i:02d}"]["reactions"], 10)
                self.assertIsNone(saved_y1[f"120{i:02d}"].get("last_refreshed_at"))
            for p in old_main_posts:
                self.assertEqual(saved_main[p["post_id"]]["reactions"], 10)
                self.assertIsNone(saved_main[p["post_id"]].get("last_refreshed_at"))

    def test_network_exception_does_not_stamp_last_refreshed_at(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            posts_path = tmp_dir / "tedxneu_fanpage_posts.json"
            y1_path = tmp_dir / "tedxneu_year1_2022_posts.json"
            updates_path = tmp_dir / "fanpageUpdates.json"

            old_err = _make_synthetic_post("3001", "2024-01-01", 1704067200, reactions=10)
            old_empty = _make_synthetic_post("3002", "2024-01-02", 1704153600, reactions=10)
            posts_path.write_text(
                json.dumps({"metadata": {}, "posts": [old_err, old_empty]}, indent=2),
                encoding="utf-8",
            )

            def fake_fetch_html(url: str) -> str:
                if url == old_err["permalink_url"]:
                    raise OSError("timed out")
                return "<html></html>"

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", side_effect=fake_fetch_html), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                 mock.patch.object(refresh_insights_vps, "_utc_now_iso", return_value="2026-11-28T05:25:00Z"), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main"):
                refresh_insights_vps.main()

            saved = {p["post_id"]: p for p in json.loads(posts_path.read_text(encoding="utf-8"))["posts"]}
            self.assertIsNone(saved["3001"].get("last_refreshed_at"))
            self.assertEqual(saved["3002"].get("last_refreshed_at"), "2026-11-28T05:25:00Z")

    def test_schedule_and_config_invariants(self) -> None:
        self.assertEqual(refresh_insights_vps.OLD_POSTS_PER_CYCLE, 40)
        self.assertEqual(refresh_insights_vps.NEW_SEASON_START_DATE, "2026-07-26")
        self.assertEqual(refresh_insights_vps.SOFT_TIME_LIMIT_SECONDS, 210.0)
        self.assertEqual(refresh_insights_vps.INSIGHTS_SCHEDULE_VN, ("05:30", "13:30", "21:30"))
        self.assertEqual(refresh_insights_vps.CRON_SCHEDULE_VN, ("05:25", "13:25", "21:25"))

        insights_jsx = (ROOT / "src" / "components" / "landing" / "FanpageInsightsSection.jsx").read_text(encoding="utf-8")
        self.assertIn("{ hour: 5, minute: 30 }", insights_jsx)
        self.assertIn("{ hour: 13, minute: 30 }", insights_jsx)
        self.assertIn("{ hour: 21, minute: 30 }", insights_jsx)
        self.assertIn("PRE_UPDATE_LEAD_SEC = 5 * 60", insights_jsx)
        self.assertIn("05:30 · 13:30 · 21:30", insights_jsx)

        deploy_src = (ROOT / "scripts" / "deploy_update.py").read_text(encoding="utf-8")
        self.assertIn('"reports/tedxneu_year1_2022_posts.json"', deploy_src)
        # Ensure it appears both in tar extras and in preserve_files
        self.assertGreaterEqual(deploy_src.count('"reports/tedxneu_year1_2022_posts.json"'), 2)

    def test_dual_stats_modes_include_ecosystem_httt_and_outliers_in_mode1_only(self) -> None:
        insights = json.loads((ROOT / "reports" / "tedxneu_fanpage_insights.json").read_text(encoding="utf-8"))
        modes = insights["statsModes"]
        self.assertEqual(modes["defaultMode"], "normalized")
        m2 = modes["normalized"]
        m1 = modes["allEcosystem"]
        self.assertEqual(m2["overviewStats"], insights["overviewStats"])
        self.assertEqual(
            m1["counts"]["totalPosts"] - m2["counts"]["totalPosts"],
            m1["counts"]["ecosystemHtttPosts"] + m1["counts"]["outlierPosts"],
        )
        self.assertGreater(m1["counts"]["ecosystemHtttPosts"], 0)
        self.assertEqual(m1["counts"]["outlierPosts"], 2)
        self.assertEqual(m1["deltaFromNormalized"]["posts"], m1["counts"]["totalPosts"] - m2["counts"]["totalPosts"])
        self.assertGreater(m1["deltaFromNormalized"]["haha"], 1000)
        self.assertGreater(m1["deltaFromNormalized"]["sad"], 1000)

    def test_english_card_copy_builder_covers_caption_and_vietnamese_posts(self) -> None:
        tag_en, title_en, summary_en = sync_latest_feed.build_english_card_copy(
            "RECAP TRIỂN LÃM “RẠN”\nChiều tối ngày 26/11...",
            "RECAP TRIỂN LÃM “RẠN”",
            "Chiều tối ngày 26/11, tại Sảnh ngoài phòng Hội thảo B101-102, Hầm B1 triển lãm “RẠN” của TEDx NEU 2026 đã chính thức diễn ra.",
            "Triển lãm RẠN",
        )
        self.assertEqual(tag_en, "RẠN Exhibition")
        self.assertEqual(title_en, "RẠN EXHIBITION RECAP")
        self.assertIn("officially took place", summary_en)

        tag_en2, title_en2, summary_en2 = sync_latest_feed.build_english_card_copy(
            "Tiêu đề Việt\nNội dung Việt\n(English caption)\nENGLISH HEADLINE\nEnglish summary sentence one. Second sentence.",
            "Tiêu đề Việt",
            "Nội dung Việt",
            "TEDx NEU 2026: APORIA",
        )
        self.assertEqual(title_en2, "ENGLISH HEADLINE")
        self.assertIn("English summary sentence one.", summary_en2)

    def test_ssr_zero_falls_back_to_playwright_and_adds_new_post(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            posts_path = tmp_dir / "tedxneu_fanpage_posts.json"
            y1_path = tmp_dir / "tedxneu_year1_2022_posts.json"
            updates_path = tmp_dir / "fanpageUpdates.json"

            posts_path.write_text(
                json.dumps(
                    {
                        "metadata": {
                            "page_url": "https://www.facebook.com/tedxneu",
                            "page_id": "tedxneu",
                            "page_name": "TEDx NEU",
                            "followers_text": "14.733 người theo dõi",
                            "scraped_at_utc": "2026-11-28T06:00:00Z",
                            "date_range": {"earliest_vn": "2023-04-20T00:00:00+07:00", "latest_vn": "2026-11-27T00:00:00+07:00"},
                        },
                        "posts": [
                            {
                                "post_id": "1105373000000000",
                                "creation_time": 1795700000,
                                "created_at_vn": "2026-11-27T19:00:00+07:00",
                                "date_vn": "2026-11-27",
                                "year": 2026,
                                "month": "2026-11",
                                "phase_id": "main_identity_2026_07_26_onward",
                                "permalink_url": "https://www.facebook.com/tedxneu/posts/pfbidOLD",
                                "media_type": "Photo",
                                "message": "RECAP TRIỂN LÃM “RẠN”",
                                "reactions": 50,
                                "comments": 5,
                                "shares": 2,
                                "total_engagement": 57,
                                "reaction_breakdown": {"like": 50},
                                "video_views": None,
                                "play_count": None,
                            }
                        ],
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            y1_path.write_text(json.dumps({"metadata": {}, "posts": []}), encoding="utf-8")
            updates_path.write_text(
                json.dumps(
                    {
                        "posts": [
                            {
                                "postId": "1106424215764505",
                                "url": "https://www.facebook.com/photo/?fbid=1106424215764505&set=a.118059684600964",
                                "publishedAt": "2026-11-28",
                                "title": "TEDx NEU 2026 || INTRO - SOI CHIẾU",
                            }
                        ]
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )

            pw_story = {
                "post_id": "1106424759097784",
                "creation_time": 1795860000,
                "permalink_url": "https://www.facebook.com/tedxneu/posts/pfbidNEW",
                "comet_sections": {
                    "content": {
                        "story": {
                            "message": {"text": "TEDx NEU 2026 || INTRO - SOI CHIẾU\nBạn có bao giờ tự hỏi?"},
                            "attachments": [],
                        }
                    },
                    "feedback": {
                        "story": {
                            "feedback_context": {
                                "feedback_target_with_context": {
                                    "comet_ufi_summary_and_actions_renderer": {
                                        "feedback": {
                                            "reaction_count": {"count": 120},
                                            "comment_rendering_instance": {"comments": {"total_count": 10}},
                                            "share_count": {"count": 4},
                                            "top_reactions": {
                                                "edges": [{"node": {"id": "1635855486666999", "localized_name": "Like"}, "reaction_count": 120}]
                                            },
                                        }
                                    }
                                }
                            }
                        }
                    },
                },
            }

            fetch_calls = []

            def fake_fetch_html(url: str) -> str:
                fetch_calls.append(url)
                return "<html></html>"

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", side_effect=fake_fetch_html), \
                 mock.patch.object(
                     refresh_insights_vps,
                     "fetch_playwright_stories",
                     return_value=({"followers_text": "14.740 người theo dõi"}, {"1106424759097784": pw_story}),
                 ), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main"), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None):
                refresh_insights_vps.main()

            saved = json.loads(posts_path.read_text(encoding="utf-8"))
            saved_ids = [p["post_id"] for p in saved["posts"]]
            self.assertIn("1106424759097784", saved_ids)
            # Photo fbid from updates_path must NOT create a duplicate entry
            self.assertNotIn("1106424215764505", saved_ids)
            self.assertEqual(len(saved_ids), 2)
            self.assertNotIn(
                "https://www.facebook.com/photo/?fbid=1106424215764505&set=a.118059684600964",
                fetch_calls,
            )

    def test_ssr_zero_uses_page_plugin_fallback_without_duplicates(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            posts_path = root / "posts.json"
            y1_path = root / "year1.json"
            updates_path = root / "updates.json"

            existing_post = {
                "post_id": "1105373799000000",
                "creation_time": 1795700000,
                "created_at_vn": "2026-11-27T19:00:00+07:00",
                "date_vn": "2026-11-27",
                "year": 2026,
                "month": "2026-11",
                "phase_id": "main_identity_2026_07_26_onward",
                "permalink_url": "https://www.facebook.com/tedxneu/posts/pfbid03?__cft__",
                "media_type": "Photo",
                "message": 'RECAP TRIỂN LÃM "RẠN"',
                "reactions": 81,
                "comments": 22,
                "shares": 3,
                "total_engagement": 106,
                "reaction_breakdown": {"like": 81},
                "video_views": None,
                "play_count": None,
            }
            posts_path.write_text(
                json.dumps({
                    "metadata": {
                        "page_url": "https://www.facebook.com/tedxneu",
                        "page_id": "100091908103987",
                        "page_name": "TEDx NEU",
                        "followers_text": "14.733 người theo dõi",
                        "scraped_at_utc": "2026-11-28T06:00:00Z",
                    },
                    "posts": [existing_post],
                }),
                encoding="utf-8",
            )
            y1_path.write_text(json.dumps({"metadata": {}, "posts": []}), encoding="utf-8")
            updates_path.write_text(
                json.dumps({
                    "posts": [
                        {
                            "postId": "1105373799202880",
                            "date": "2026-11-27",
                            "title": 'RECAP TRIỂN LÃM "RẠN"',
                            "url": "https://www.facebook.com/photo/?fbid=1105373799202880",
                        },
                        {
                            "postId": "1106424215764505",
                            "date": "2026-11-28",
                            "title": "INTRO - SOI CHIẾU",
                            "url": "https://www.facebook.com/photo/?fbid=1106424215764505",
                        },
                    ]
                }),
                encoding="utf-8",
            )

            plugin_posts = [
                {
                    "post_id": "1106424215764505",
                    "creation_time": 1795860000,
                    "created_at_vn": "2026-11-28T17:00:00+07:00",
                    "date_vn": "2026-11-28",
                    "year": 2026,
                    "month": "2026-11",
                    "permalink_url": "https://www.facebook.com/photo/?fbid=1106424215764505",
                    "media_type": "Photo",
                    "message": "INTRO - SOI CHIẾU",
                    "reactions": 62,
                    "comments": 30,
                    "shares": 2,
                    "total_engagement": 94,
                    "video_views": None,
                    "play_count": None,
                },
                {
                    "post_id": "1105373799202880",
                    "creation_time": 1795700000,
                    "created_at_vn": "2026-11-27T19:00:00+07:00",
                    "date_vn": "2026-11-27",
                    "year": 2026,
                    "month": "2026-11",
                    "phase_id": "main_identity_2026_07_26_onward",
                    "permalink_url": "https://www.facebook.com/photo/?fbid=1105373799202880",
                    "media_type": "Photo",
                    "message": 'RECAP TRIỂN LÃM "RẠN"',
                    "reactions": 81,
                    "comments": 22,
                    "shares": 3,
                    "total_engagement": 106,
                    "reaction_breakdown": {"like": 81},
                    "video_views": None,
                    "play_count": None,
                },
            ]

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", return_value="<html></html>"), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=plugin_posts), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main"), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None):
                refresh_insights_vps.main()

            saved = json.loads(posts_path.read_text(encoding="utf-8"))
            saved_ids = [p["post_id"] for p in saved["posts"]]
            self.assertIn("1106424215764505", saved_ids)
            self.assertNotIn("1105373799202880", saved_ids)
            self.assertEqual(len(saved_ids), 2)
            added = next(p for p in saved["posts"] if p["post_id"] == "1106424215764505")
            self.assertEqual(added.get("phase_id"), "main_identity_2026_07_26_onward")
            self.assertEqual(added.get("reaction_breakdown"), {})

            # Verify reactionBreakdown sum matches totalReactions even with empty Page Plugin breakdown
            insights_out = root / "insights_out.json"
            with mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "REPORTS_INSIGHTS", insights_out), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "SRC_INSIGHTS", root / "src_ins.json"), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "SERVER_INSIGHTS", root / "srv_ins.json"), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "REPORT_VI", root / "r_vi.md"), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "REPORT_EN", root / "r_en.md"):
                refresh_insights_vps.analyze_tedxneu_fb.main()
            ins = json.loads(insights_out.read_text(encoding="utf-8"))
            ov = ins["overviewStats"]
            self.assertEqual(ov["totalReactions"], sum(ov["reactionBreakdown"].values()))

            # Verify merging real SSR post_id replaces the temporary Page Plugin photo-fbid entry
            real_norm = {
                "post_id": "1106424759097784",
                "creation_time": 1795860000,
                "created_at_vn": "2026-11-28T20:00:12+07:00",
                "date_vn": "2026-11-28",
                "year": 2026,
                "month": "2026-11",
                "phase_id": "main_identity_2026_07_26_onward",
                "permalink_url": "https://www.facebook.com/tedxneu/posts/pfbidREAL",
                "media_type": "Photo",
                "message": "INTRO - SOI CHIẾU",
                "reactions": 73,
                "comments": 30,
                "shares": 2,
                "total_engagement": 105,
                "reaction_breakdown": {"love": 51, "like": 15, "care": 5, "wow": 2},
                "video_views": None,
                "play_count": None,
            }
            posts_map = {p["post_id"]: p for p in saved["posts"]}
            self.assertTrue(refresh_insights_vps.merge_story(real_norm, posts_map))
            self.assertIn("1106424759097784", posts_map)
            self.assertNotIn("1106424215764505", posts_map)
            self.assertEqual(len(posts_map), 2)


    def test_seed_file_upgrades_temp_page_plugin_post_in_single_run(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            posts_path = root / "posts.json"
            y1_path = root / "year1.json"
            updates_path = root / "updates.json"
            seed_path = root / "ssr_seed.json"

            def mk(pid, url, reactions, breakdown):
                return {
                    "post_id": pid, "creation_time": 1795860000, "created_at_vn": "2026-11-28T20:00:12+07:00",
                    "date_vn": "2026-11-28", "year": 2026, "month": "2026-11",
                    "phase_id": "main_identity_2026_07_26_onward", "permalink_url": url,
                    "media_type": "Photo", "message": "INTRO - SOI CHIẾU", "reactions": reactions,
                    "comments": 30, "shares": 2, "total_engagement": reactions + 32,
                    "reaction_breakdown": breakdown, "video_views": None, "play_count": None,
                }

            temp = mk("1106424215764505", "https://www.facebook.com/photo/?fbid=1106424215764505", 62, {})
            real = mk("1106424759097784", "https://www.facebook.com/tedxneu/posts/pfbidREAL", 74,
                      {"love": 52, "like": 15, "care": 5, "wow": 2})
            posts_path.write_text(json.dumps({"metadata": {}, "posts": [temp]}), encoding="utf-8")
            y1_path.write_text(json.dumps({"metadata": {}, "posts": []}), encoding="utf-8")
            updates_path.write_text(json.dumps({"posts": []}), encoding="utf-8")
            seed_path.write_text(json.dumps([real]), encoding="utf-8")

            with mock.patch.object(refresh_insights_vps, "POSTS_JSON", posts_path), \
                 mock.patch.object(refresh_insights_vps, "YEAR1_JSON", y1_path), \
                 mock.patch.object(refresh_insights_vps, "UPDATES_JSON", updates_path), \
                 mock.patch.object(refresh_insights_vps, "SEED_JSON", seed_path), \
                 mock.patch.object(refresh_insights_vps, "fetch_html", return_value="<html></html>"), \
                 mock.patch.object(refresh_insights_vps, "fetch_playwright_stories", return_value=({}, {})), \
                 mock.patch.object(refresh_insights_vps, "fetch_page_plugin_posts", return_value=[]), \
                 mock.patch.object(refresh_insights_vps.analyze_tedxneu_fb, "main"), \
                 mock.patch.object(refresh_insights_vps.time, "sleep", return_value=None):
                refresh_insights_vps.main()

            saved = json.loads(posts_path.read_text(encoding="utf-8"))
            ids = [p["post_id"] for p in saved["posts"]]
            self.assertEqual(ids, ["1106424759097784"])
            self.assertEqual(saved["posts"][0]["reaction_breakdown"]["love"], 52)
            self.assertFalse(seed_path.exists())

    def test_page_plugin_always_uses_page_url_for_all_media_types(self) -> None:
        import fb_page_plugin_parser

        fake_posts = [
            {
                "message": "Album post",
                "createdTime": 1796478042,
                "attachmentType": "album",
                "photoURL": "https://scontent.xx.fbcdn.net/v/1_1113972925009634_2_n.jpg",
                "albumPhotoURLs": [
                    "https://scontent.xx.fbcdn.net/v/1_1113972925009634_2_n.jpg",
                    "https://scontent.xx.fbcdn.net/v/1_1113972925009635_2_n.jpg",
                ],
                "albumPhotoCount": 5,
                "reactionCount": 18,
                "commentCount": 7,
                "shareCount": 0,
            },
            {
                "message": "Single photo post",
                "createdTime": 1796400000,
                "attachmentType": "photo",
                "photoURL": "https://scontent.xx.fbcdn.net/v/1_2223972925009634_2_n.jpg",
                "albumPhotoURLs": [],
                "reactionCount": 10,
                "commentCount": 1,
                "shareCount": 0,
            },
        ]
        html = f'<html><script>var x={{"timelinePosts":{json.dumps(fake_posts)}}};</script></html>'.encode("utf-8")

        class _FakeResp:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return html

        with mock.patch("urllib.request.urlopen", return_value=_FakeResp()):
            parsed = fb_page_plugin_parser.fetch_page_plugin_posts("https://www.facebook.com/tedxneu")

        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["media_type"], "Album")
        self.assertEqual(parsed[0]["permalink_url"], "https://www.facebook.com/tedxneu")
        self.assertEqual(parsed[1]["media_type"], "Photo")
        self.assertEqual(parsed[1]["permalink_url"], "https://www.facebook.com/tedxneu")

    def test_canonical_post_url_detection_and_dom_permalink_matching(self) -> None:
        self.assertFalse(sync_latest_feed.is_canonical_post_url("https://www.facebook.com/tedxneu"))
        self.assertFalse(sync_latest_feed.is_canonical_post_url("https://www.facebook.com/photo/?fbid=1234567890"))
        self.assertTrue(
            sync_latest_feed.is_canonical_post_url(
                "https://www.facebook.com/tedxneu/posts/pfbid034KmNdApMAcwqoDXiaWcXqBLJkAqzdaqP1XWy2BdzqNtJeePptAYWWrf5WS3HvphMl"
            )
        )
        dom_links = [
            {
                "url": "https://www.facebook.com/tedxneu/posts/pfbid034KmNdApMAcwqoDXiaWcXqBLJkAqzdaqP1XWy2BdzqNtJeePptAYWWrf5WS3HvphMl",
                "text": "TEDx NEU 2026 || MEET OUR SPEAKER #2: Diễn giả Tô Minh Chí - Edutainment Creator & Social Expert",
            },
            {
                "url": "https://www.facebook.com/tedxneu/posts/pfbid02Q3k2yLZjGTkvuXwt34tLG49ySgwe8RRipShZz6sTMfKTwd9JUpU71Fkv9bAg6iuMl",
                "text": "TEDx NEU 2026 || MEET OUR SPEAKER #1: Diễn giả Trần Mai Anh - Giám đốc Giải thưởng Hành động vì Cộng đồng",
            },
        ]
        matched = sync_latest_feed.match_dom_permalink_for_message(
            "TEDx NEU 2026 || MEET OUR SPEAKER #1: Diễn giả Trần Mai Anh - Giám đốc Giải thưởng Hành động vì Cộng đồng",
            dom_links,
        )
        self.assertEqual(
            matched,
            "https://www.facebook.com/tedxneu/posts/pfbid02Q3k2yLZjGTkvuXwt34tLG49ySgwe8RRipShZz6sTMfKTwd9JUpU71Fkv9bAg6iuMl",
        )

    def test_permalink_seed_upgrades_url_and_triggers_5_photo_collage_upgrade(self) -> None:
        real_url = "https://www.facebook.com/tedxneu/posts/pfbid06EPzugXGdWCr8ydgYdFEc1uw939SAdj1bNoMTNmUSJ6KK2o9K4Gb49hKVorE5itfl"
        candidates = {
            "1119602374446689": {
                "postId": "1119602374446689",
                "creationTime": 1796909400,
                "publishedAt": "2026-12-10",
                "url": "https://www.facebook.com/tedxneu",
                "title": "MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ EARLY BIRD",
                "mediaType": "Album",
                "attachmentCount": 5,
                "albumPhotoFbids": ["100000000000001", "100000000000002", "100000000000003", "100000000000004"],
                "rawStory": None,
                "existingImagePath": "assets/images/news-post-1119602374446689.jpg",
            }
        }
        seeds = [
            {
                "sourceId": "tedx-neu",
                "permalinkUrl": real_url,
                "creationTime": 1796909420,
                "dateVn": "2026-12-10",
                "albumPhotoFbids": [
                    "100000000000001",
                    "100000000000002",
                    "100000000000003",
                    "100000000000004",
                    "100000000000005",
                ],
                "attachmentCount": 5,
            }
        ]
        upgraded = sync_latest_feed.apply_permalink_seeds_to_candidates(candidates, seeds)
        self.assertGreaterEqual(upgraded, 2)
        cand = candidates["1119602374446689"]
        self.assertEqual(cand["url"], real_url)
        self.assertEqual(len(cand["albumPhotoFbids"]), 5)
        self.assertTrue(cand.get("upgradedAlbumFbids"))

        # Verify resolve_and_save_item_image rebuilds the cached 4-tile collage into a 5-tile collage
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            old_collage = make_jpeg_bytes(1200, 720, (5, 5, 5))
            (pub_dir / "news-post-1119602374446689.jpg").write_bytes(old_collage)
            staged = sync_latest_feed.stage_existing_images([pub_dir])
            fetched_ids: list[str] = []

            def fake_fetch(url: str, headers=None) -> Image.Image:
                fetched_ids.append(url)
                return Image.new("RGB", (1000, 1000), (180, 40, 60))

            with mock.patch.object(sync_latest_feed, "fetch_image", side_effect=fake_fetch):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=cand,
                    img_dirs=[pub_dir],
                    img_filename="news-post-1119602374446689.jpg",
                    staged_prev_images=staged,
                )
            self.assertTrue(ok)
            self.assertEqual(len(fetched_ids), 5)

    def test_single_photo_post_never_converted_to_album_and_auto_heals_poisoned_collage(self) -> None:
        real_url = "https://www.facebook.com/tedxneu/posts/pfbidSINGLEPOSTTEST1234567890"
        candidates = {
            "1120000000000001": {
                "postId": "1120000000000001",
                "creationTime": 1796990000,
                "publishedAt": "2026-12-11",
                "url": "https://www.facebook.com/tedxneu",
                "title": "MEET OUR SPEAKER #3: Diễn giả Nguyễn Thị Huyền",
                "mediaType": "Photo",
                "attachmentCount": 1,
                "thumbnailUrl": "https://example.com/speaker3.jpg",
                "albumPhotoFbids": [],
                "rawStory": None,
                "existingImagePath": "assets/images/news-post-1120000000000001.jpg",
            }
        }
        seeds = [
            {
                "sourceId": "tedx-neu",
                "permalinkUrl": real_url,
                "creationTime": 1796990010,
                "dateVn": "2026-12-11",
                "albumPhotoFbids": [
                    "1119600057780254",
                    "1119600154446911",
                    "1119600247780235",
                    "1119600104446916",
                    "1119600351113558",
                ],
                "attachmentCount": 5,
            }
        ]
        sync_latest_feed.apply_permalink_seeds_to_candidates(candidates, seeds)
        cand = candidates["1120000000000001"]
        # URL upgraded, but mediaType and albumPhotoFbids remain strictly single-photo!
        self.assertEqual(cand["url"], real_url)
        self.assertEqual(cand["mediaType"], "Photo")
        self.assertEqual(cand["attachmentCount"], 1)
        self.assertEqual(cand["albumPhotoFbids"], [])

        # Poisoned 1200x720 cached collage must be replaced by the crisp single photo
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            (pub_dir / "news-post-1120000000000001.jpg").write_bytes(make_jpeg_bytes(1200, 720, (5, 5, 5)))
            staged = sync_latest_feed.stage_existing_images([pub_dir])
            with mock.patch.object(sync_latest_feed, "fetch_og_image_url", return_value=None), \
                 mock.patch.object(sync_latest_feed, "fetch_image", return_value=Image.new("RGB", (565, 377), (20, 60, 140))):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=cand,
                    img_dirs=[pub_dir],
                    img_filename="news-post-1120000000000001.jpg",
                    staged_prev_images=staged,
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-1120000000000001.jpg") as saved:
                self.assertEqual(saved.size, (565, 377))

    def test_extract_general_ticket_status_open_ignores_earlybird_and_auto_closes(self) -> None:
        import datetime as dt

        vn_tz = dt.timezone(dt.timedelta(hours=7))
        sample_general_msg = (
            "𝐓𝐄𝐃𝐱 𝐍𝐄𝐔 𝟐𝟎𝟐𝟔 || MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ GENERAL CHƯƠNG TRÌNH DIỄN THUYẾT TEDx NEU 2026: APORIA\n"
            "► Link đăng ký vé General: tinyurl.com/showcasetedxneu26-general?fbclid=IwZXh0bgNhZW0CMTAA\n"
            "► Thời gian đăng ký: 13/12/2026 - 12h00 17/12/2026 (Ban Tổ chức có thể đóng đơn sớm nếu hết vé)\n"
            "Contact us:\n"
            "► Fanpage: https://www.facebook.com/tedxneu/\n"
            "► Youtube: https://www.youtube.com/@TEDxNEUsince2022\n"
        )
        old_eb_item = {
            "publishedAt": "2026-12-10",
            "creationTime": 1796908393,
            "url": "https://www.facebook.com/tedxneu/posts/pfbidEB",
            "rawMessage": "MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ EARLY BIRD\n► Link đăng ký vé Early Bird: https://tinyurl.com/showcasetedxneu26-earlybird",
        }
        speaker_item = {
            "publishedAt": "2026-12-13",
            "creationTime": 1797140000,
            "url": "https://www.facebook.com/tedxneu/posts/pfbidSPK",
            "rawMessage": "MEET OUR SPEAKER #5\n► Fanpage: https://www.facebook.com/tedxneu/",
        }
        # Before tonight's General post: awaiting-general
        res_before = sync_latest_feed.extract_general_ticket_status(
            [speaker_item, old_eb_item],
            now_vn=dt.datetime(2026, 12, 13, 19, 30, tzinfo=vn_tz),
        )
        self.assertEqual(res_before["phase"], "awaiting-general")
        self.assertEqual(res_before["url"], "")

        # When tonight's General post is published: general-open with clean URL
        general_item = {
            "publishedAt": "2026-12-13",
            "creationTime": 1797166800,
            "url": "https://www.facebook.com/tedxneu/posts/pfbidGEN",
            "rawMessage": sample_general_msg,
        }
        res_open = sync_latest_feed.extract_general_ticket_status(
            [general_item, speaker_item, old_eb_item],
            now_vn=dt.datetime(2026, 12, 13, 20, 5, tzinfo=vn_tz),
        )
        self.assertEqual(res_open["phase"], "general-open")
        self.assertEqual(res_open["url"], "https://tinyurl.com/showcasetedxneu26-general")
        self.assertEqual(res_open["closesAt"], "2026-12-17T12:00:00+07:00")
        self.assertIn("13/12/2026 - 12h00 17/12/2026", res_open["windowText"])

        # After closesAt: general-closed
        res_expired = sync_latest_feed.extract_general_ticket_status(
            [general_item, old_eb_item],
            now_vn=dt.datetime(2026, 12, 17, 12, 5, tzinfo=vn_tz),
        )
        self.assertEqual(res_expired["phase"], "general-closed")

        # When a newer post announces General sold out / closed: general-closed
        closing_item = {
            "publishedAt": "2026-12-15",
            "creationTime": 1797330000,
            "url": "https://www.facebook.com/tedxneu/posts/pfbidGENCLOSE",
            "rawMessage": "TEDx NEU 2026 || CHÍNH THỨC ĐÓNG ĐƠN VÉ GENERAL\nCảm ơn khán giả đã quan tâm!",
        }
        res_closed_post = sync_latest_feed.extract_general_ticket_status(
            [closing_item, general_item, old_eb_item],
            now_vn=dt.datetime(2026, 12, 15, 18, 0, tzinfo=vn_tz),
        )
        self.assertEqual(res_closed_post["phase"], "general-closed")

        # Regression: real opening post with divider line & disclaimer "(Ban Tổ chức có thể đóng đơn sớm nếu hết vé...)"
        # even if URL is missing from cached title+summary must NEVER be misclassified as general-closed.
        cached_summary_only = {
            "publishedAt": "2026-12-13",
            "creationTime": 1797166800,
            "url": "https://www.facebook.com/tedxneu",
            "title": "MỞ ĐƠN ĐĂNG KÝ NHẬN VÉ CHƯƠNG TRÌNH DIỄN THUYẾT TEDx NEU 2026: APORIA - GENERAL TICKET",
            "summary": "► Thời gian đăng ký: 13/12/2026 - 12h00 18/12/2026 (Ban Tổ chức có thể đóng đơn sớm nếu hết vé trước thời gian trên)",
        }
        res_cached = sync_latest_feed.extract_general_ticket_status(
            [cached_summary_only],
            now_vn=dt.datetime(2026, 12, 13, 21, 0, tzinfo=vn_tz),
        )
        self.assertEqual(res_cached["phase"], "awaiting-general")

    def test_same_day_empty_titlehint_seed_never_cross_matches_and_heals_swapped_urls_and_images(self) -> None:
        url_mc = "https://www.facebook.com/tedxneu/posts/pfbidMCANHMINH"
        url_booth = "https://www.facebook.com/tedxneu/posts/pfbidBANTRUYENTHONG"

        # 1. apply_permalink_seeds_to_candidates must NOT match empty-titleHint seed by dateVn alone
        candidates = {
            "1125103580563235": {
                "postId": "1125103580563235",
                "creationTime": 1797339611,
                "publishedAt": "2026-12-15",
                "url": "https://www.facebook.com/tedxneu",
                "title": "CÔNG BỐ MC DẪN CHƯƠNG TRÌNH ĐÊM DIỄN THUYẾT TEDx NEU 2026: APORIA - MC Ánh Minh",
                "mediaType": "Photo",
                "attachmentCount": 1,
            }
        }
        seeds_only_booth = [
            {
                "sourceId": "tedx-neu",
                "permalinkUrl": url_booth,
                "creationTime": 1797317278,
                "dateVn": "2026-12-15",
                "titleHint": "",
                "albumPhotoFbids": [],
                "attachmentCount": 0,
            }
        ]
        upgraded = sync_latest_feed.apply_permalink_seeds_to_candidates(candidates, seeds_only_booth)
        self.assertEqual(upgraded, 0)
        self.assertEqual(candidates["1125103580563235"]["url"], "https://www.facebook.com/tedxneu")

        # 2. verify_and_heal_item_urls must detect swapped URLs via og:description, repair both, and force image refresh
        items = [
            {
                "postId": "1125103580563235",
                "creationTime": 1797339611,
                "publishedAt": "2026-12-15",
                "url": url_booth,  # WRONG URL inherited from poisoned cache!
                "title": "CÔNG BỐ MC DẪN CHƯƠNG TRÌNH ĐÊM DIỄN THUYẾT TEDx NEU 2026: APORIA - MC Ánh Minh",
                "rawMessage": "TEDx NEU 2026 || CÔNG BỐ MC DẪN CHƯƠNG TRÌNH ĐÊM DIỄN THUYẾT TEDx NEU 2026: APORIA - MC Ánh Minh",
                "mediaType": "Photo",
                "attachmentCount": 1,
                "thumbnailUrl": "https://example.com/mc-thumb.jpg",
                "existingImagePath": "assets/images/news-post-1125103580563235.jpg",
            },
            {
                "postId": "1124819363924990",
                "creationTime": 1797317278,
                "publishedAt": "2026-12-15",
                "url": url_mc,  # WRONG URL inherited from poisoned cache!
                "title": "THÔNG BÁO MỞ BÀN TRUYỀN THÔNG TEDx NEU 2026: APORIA",
                "rawMessage": "TEDx NEU 2026 || THÔNG BÁO MỞ BÀN TRUYỀN THÔNG TEDx NEU 2026: APORIA",
                "mediaType": "Album",
                "attachmentCount": 4,
            },
        ]
        both_seeds = [
            {"sourceId": "tedx-neu", "permalinkUrl": url_mc, "creationTime": 1797339611, "dateVn": "2026-12-15"},
            {"sourceId": "tedx-neu", "permalinkUrl": url_booth, "creationTime": 1797317278, "dateVn": "2026-12-15"},
        ]

        def fake_fetch_og_meta(u: str, cache=None):
            if "MCANHMINH" in u:
                return ("TEDx NEU", "TEDx NEU 2026 || CÔNG BỐ MC DẪN CHƯƠNG TRÌNH ĐÊM DIỄN THUYẾT TEDx NEU 2026: APORIA - MC Ánh Minh", "https://example.com/mc-og.jpg")
            return ("TEDx NEU", "TEDx NEU 2026 || THÔNG BÁO MỞ BÀN TRUYỀN THÔNG TEDx NEU 2026: APORIA", "https://example.com/booth-og.jpg")

        with mock.patch.object(sync_latest_feed, "fetch_og_meta", side_effect=fake_fetch_og_meta):
            healed, verified = sync_latest_feed.verify_and_heal_item_urls(items, both_seeds)
        self.assertEqual(healed, 2)
        self.assertEqual(verified, 2)
        self.assertEqual(items[0]["url"], url_mc)
        self.assertEqual(items[1]["url"], url_booth)
        self.assertTrue(items[0].get("forceImageRefresh"))

        # 3. forceImageRefresh overwrites even a larger contaminated cached image
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            (pub_dir / "news-post-1125103580563235.jpg").write_bytes(make_jpeg_bytes(1440, 1800, (99, 0, 0)))
            staged = sync_latest_feed.stage_existing_images([pub_dir])
            with mock.patch.object(sync_latest_feed, "fetch_og_image_url", return_value="https://example.com/mc-og.jpg"), \
                 mock.patch.object(sync_latest_feed, "fetch_image", return_value=Image.new("RGB", (1080, 1080), (10, 200, 30))):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=items[0],
                    img_dirs=[pub_dir],
                    img_filename="news-post-1125103580563235.jpg",
                    staged_prev_images=staged,
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-1125103580563235.jpg") as saved:
                self.assertEqual(saved.size, (1080, 1080))

    def test_generic_page_url_never_fetches_fanpage_og_image(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            pub_dir = Path(tmp) / "public" / "assets" / "images"
            pub_dir.mkdir(parents=True)
            item = {
                "postId": "1122900357450224",
                "mediaType": "Photo",
                "attachmentCount": 1,
                "thumbnailUrl": "https://example.com/general-ticket-thumb.jpg",
                "url": "https://www.facebook.com/tedxneu",
                "rawStory": None,
                "existingImagePath": None,
            }
            with mock.patch.object(sync_latest_feed, "fetch_og_image_url", side_effect=AssertionError("Must not fetch og:image from generic page URL")), \
                 mock.patch.object(sync_latest_feed, "fetch_image", return_value=Image.new("RGB", (590, 738), (200, 30, 40))):
                ok = sync_latest_feed.resolve_and_save_item_image(
                    item=item,
                    img_dirs=[pub_dir],
                    img_filename="news-post-1122900357450224.jpg",
                    staged_prev_images={},
                )
            self.assertTrue(ok)
            with Image.open(pub_dir / "news-post-1122900357450224.jpg") as saved:
                self.assertEqual(saved.size, (590, 738))

    def test_verify_and_heal_falls_back_to_title_hint_when_og_meta_rate_limited(self) -> None:
        items = [
            {
                "postId": "1125974737142786",
                "creationTime": 1797404400,
                "publishedAt": "2026-12-16",
                "url": "https://www.facebook.com/tedxneu",
                "title": "GIỚI THIỆU NHÀ TÀI TRỢ VÀNG: BẢO NGỌC BAKERY",
                "rawMessage": "TEDx NEU 2026 || GIỚI THIỆU NHÀ TÀI TRỢ VÀNG: BẢO NGỌC BAKERY",
            }
        ]
        seeds = [
            {
                "sourceId": "tedx-neu",
                "permalinkUrl": "https://www.facebook.com/tedxneu/posts/pfbidBAONGOC",
                "creationTime": 1797400000,
                "dateVn": "2026-12-16",
                "titleHint": "GIỚI THIỆU NHÀ TÀI TRỢ VÀNG: BẢO NGỌC BAKERY",
            }
        ]
        with mock.patch.object(sync_latest_feed, "fetch_og_meta", return_value=("", "", None)):
            healed, verified = sync_latest_feed.verify_and_heal_item_urls(items, seeds)
        self.assertEqual(healed, 0)
        self.assertEqual(verified, 1)
        self.assertEqual(items[0]["url"], "https://www.facebook.com/tedxneu/posts/pfbidBAONGOC")

    def test_sync_ecosystem_ticker_falls_back_to_page_plugin_when_playwright_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cache_path = Path(tmp) / "ecosystem_ticker_cache.json"
            fake_pp = [
                {
                    "post_id": "999111",
                    "permalink_url": "https://www.facebook.com/NEU.EEC/posts/pfbidTEST",
                    "creation_time": 1797500000,
                    "date_vn": "2026-12-17",
                    "message": "EEC-NEU || Thông báo sự kiện mới năm 2026.",
                }
            ]
            with mock.patch.object(sync_ecosystem_ticker, "CACHE_PATH", cache_path), \
                 mock.patch.object(sync_ecosystem_ticker, "sync_playwright", side_effect=RuntimeError("Executable doesn't exist")), \
                 mock.patch.object(sync_ecosystem_ticker, "fetch_page_plugin_posts", return_value=fake_pp):
                payload = sync_ecosystem_ticker.build_ecosystem_payload()
            self.assertTrue(cache_path.exists())
            self.assertGreaterEqual(len(payload["items"]), 4)
            eec_item = next(it for it in payload["items"] if it["sourceId"] == "eec-neu")
            self.assertTrue(eec_item["live"])
            self.assertEqual(eec_item["publishedAt"], "2026-12-17")


if __name__ == "__main__":
    unittest.main()
