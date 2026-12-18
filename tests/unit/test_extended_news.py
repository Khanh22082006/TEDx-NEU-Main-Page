import datetime as dt
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import sync_extended_news as ext  # noqa: E402

CFG = {
    "maxItemsPerSource": 3,
    "maxAgeDays": 60,
    "keywords": ["tedx", "sinh viên", "neu"],
}
TODAY = dt.date(2026, 11, 30)


def _src(require=True):
    return {
        "sourceId": "s1",
        "tag": "NGUỒN",
        "name": {"vi": "Nguồn", "en": "Source"},
        "requireKeywords": require,
    }


def _item(title, date, url, summary=""):
    return {"title": title, "summary": summary, "url": url, "publishedAt": date}


class TestTedxCasingAndKeywords(unittest.TestCase):
    def test_tedx_casing_with_space_accepts_spaced_and_unspaced(self):
        self.assertEqual(ext.normalize_tedx("TEDX NEU 2026"), "TEDx NEU 2026")
        self.assertEqual(ext.normalize_tedx("TEDxNEU 2026"), "TEDx NEU 2026")
        self.assertEqual(ext.normalize_tedx("TED x NEU"), "TEDx NEU")
        self.assertEqual(ext.normalize_tedx("TEDx"), "TEDx")
        self.assertEqual(
            ext.normalize_tedx("TEDxFTU || Email: tedxftuhanoi.event@gmail.com https://facebook.com/tedxneu"),
            "TEDx FTU || Email: tedxftuhanoi.event@gmail.com https://facebook.com/tedxneu",
        )

    def test_ecosystem_ticker_summarizer_excludes_email_and_contact_footers(self):
        import sync_ecosystem_ticker as eco

        line = eco.summarize_post_for_ticker(
            "TEDx FTU",
            "[TEDxFTUHanoi 2026] ANH SIXTYUPTOWN\nEmail: tedxftuhanoi.event@gmail.com\nHotline: 0912345678",
            "2026-10-24",
        )
        self.assertNotIn("@gmail.com", line)
        self.assertNotIn("Email:", line)
        self.assertIn("TEDx FTU", line)

    def test_keyword_match_is_accent_insensitive_and_whole_word_for_short_terms(self):
        self.assertTrue(ext.matches_keywords("Sinh viên NEU tham gia", ["sinh viên"]))
        self.assertTrue(ext.matches_keywords("SINH VIEN", ["sinh viên"]))
        self.assertTrue(ext.matches_keywords("Sự kiện TEDxNEU", ["tedx"]))
        self.assertFalse(ext.matches_keywords("Kinh doanh nhiều", ["neu"]))
        self.assertTrue(ext.matches_keywords("Trường NEU hôm nay", ["neu"]))


class TestSelection(unittest.TestCase):
    def test_limits_age_keywords_dedup_and_per_source_cap(self):
        raw = [
            _item("TEDx talk 1", "2026-11-29", "https://a.com/1?utm_source=x"),
            _item("TEDx talk 1 dup", "2026-11-28", "https://a.com/1"),
            _item("TEDx talk 2", "2026-11-27", "https://a.com/2"),
            _item("TEDx talk 3", "2026-11-26", "https://a.com/3"),
            _item("TEDx talk 4", "2026-11-25", "https://a.com/4"),
            _item("TEDx old", "2026-08-01", "https://a.com/old"),
            _item("Chuyện khác", "2026-11-29", "https://a.com/other"),
        ]
        out = ext.select_items(raw, _src(), CFG, TODAY)
        self.assertEqual([o["href"] for o in out], ["https://a.com/1?utm_source=x", "https://a.com/2", "https://a.com/3"])
        self.assertTrue(all(o["kind"] == "extended" and o["tag"] == "NGUỒN" for o in out))

    def test_title_gets_tedx_casing(self):
        out = ext.select_items([_item("TEDX NEU ra mắt", "2026-11-29", "https://a.com/1")], _src(False), CFG, TODAY)
        self.assertEqual(out[0]["title"], "TEDx NEU ra mắt")

    def test_extended_cap_keeps_share_at_most_30_percent(self):
        for official in (1, 5, 8, 15):
            cap = ext.extended_cap(official, 0.3)
            self.assertLessEqual(cap / (cap + official), 0.3 + 1e-9)
        self.assertEqual(ext.extended_cap(15, 0.3), 6)
        self.assertEqual(ext.extended_cap(0, 0.3), 0)


class TestLinkHealth(unittest.TestCase):
    NOW = "2026-11-30T11:00:00+07:00"

    def test_hidden_after_two_consecutive_failures_and_recovers(self):
        h = ext.update_health(None, "fail", self.NOW)
        self.assertTrue(h["visible"])
        self.assertEqual(h["failCount"], 1)
        h = ext.update_health(h, "fail", self.NOW)
        self.assertFalse(h["visible"])
        h = ext.update_health(h, "ok", self.NOW)
        self.assertTrue(h["visible"])
        self.assertEqual(h["failCount"], 0)
        self.assertEqual(h["lastOkAt"], self.NOW)

    def test_unknown_keeps_previous_state(self):
        h = ext.update_health(None, "fail", self.NOW)
        h2 = ext.update_health(h, "unknown", self.NOW)
        self.assertEqual(h2["failCount"], 1)
        self.assertTrue(h2["visible"])
        h3 = ext.update_health(ext.update_health(h, "fail", self.NOW), "unknown", self.NOW)
        self.assertFalse(h3["visible"])

    def test_classify_web_responses(self):
        body = b"x" * 500
        self.assertEqual(ext.classify_response(200, "https://a.com/post", body, False), "ok")
        self.assertEqual(ext.classify_response(404, "https://a.com/post", body, False), "fail")
        self.assertEqual(ext.classify_response(200, "https://a.com/login?next=1", body, False), "fail")
        self.assertEqual(ext.classify_response(200, "https://a.com/404", body, False), "fail")
        self.assertEqual(ext.classify_response(200, "https://a.com/post", b"tiny", False), "fail")

    def test_classify_facebook_login_wall_is_unknown_not_dead(self):
        body = b"<meta property='og:title'>" + b"x" * 3000
        self.assertEqual(ext.classify_response(200, "https://www.facebook.com/login/?next=x", body, True), "unknown")
        self.assertEqual(ext.classify_response(200, "https://www.facebook.com/p/1", b"x" * 3000, True), "unknown")
        self.assertEqual(ext.classify_response(200, "https://www.facebook.com/p/1", body, True), "ok")
        self.assertEqual(ext.classify_response(404, "https://www.facebook.com/p/1", body, True), "fail")

    def test_check_url_timeout_and_http_errors(self):
        def boom(url, **kw):
            raise TimeoutError("timed out")

        def http404(url, **kw):
            raise urllib.error.HTTPError(url, 404, "nf", {}, None)

        self.assertEqual(ext.check_url("https://a.com/x", boom), "fail")
        self.assertEqual(ext.check_url("https://www.facebook.com/x", boom), "unknown")
        self.assertEqual(ext.check_url("https://a.com/x", http404), "fail")
        self.assertEqual(ext.check_url("https://www.facebook.com/x", http404), "fail")

    def test_run_link_checks_persists_state_and_visibility_filter(self):
        urls = ["https://a.com/live", "https://a.com/dead", "https://a.com/dead/"]
        checker = lambda u: "ok" if "live" in u else "fail"  # noqa: E731
        h1 = ext.run_link_checks(urls, {}, self.NOW, checker)
        self.assertTrue(ext.is_visible("https://a.com/dead", h1))
        h2 = ext.run_link_checks(urls, h1, self.NOW, checker)
        self.assertFalse(ext.is_visible("https://a.com/dead", h2))
        self.assertFalse(ext.is_visible("https://a.com/dead/?utm_source=z", h2))
        self.assertTrue(ext.is_visible("https://a.com/live", h2))
        self.assertTrue(ext.is_visible("https://never-checked.com", h2))

    def test_rss_parse(self):
        xml = (
            b"<rss><channel><item><title>TEDx hello</title><link>https://a.com/1</link>"
            b"<description>&lt;p&gt;Body&lt;/p&gt;</description>"
            b"<pubDate>Sun, 29 Nov 2026 03:00:00 GMT</pubDate></item></channel></rss>"
        )
        items = ext.parse_rss(xml)
        self.assertEqual(items[0]["summary"], "Body")
        self.assertEqual(items[0]["publishedAt"], "2026-11-29")
        xml_gmt7 = (
            b"<rss><channel><item><title>Tuoi Tre edu</title><link>https://tuoitre.vn/1.htm</link>"
            b"<description>Desc</description>"
            b"<pubDate>Thu, 10 Dec 2026 14:20:00 GMT+7</pubDate></item></channel></rss>"
        )
        self.assertEqual(ext.parse_rss(xml_gmt7)[0]["publishedAt"], "2026-12-10")

    def test_interleave_by_source_balances_categories(self):
        items = [
            {"sourceId": "vnexpress-edu", "publishedAt": "2026-12-10", "id": "v1"},
            {"sourceId": "vnexpress-edu", "publishedAt": "2026-12-09", "id": "v2"},
            {"sourceId": "vnexpress-edu", "publishedAt": "2026-12-08", "id": "v3"},
            {"sourceId": "tuoitre-edu", "publishedAt": "2026-12-09", "id": "t1"},
            {"sourceId": "ted-blog", "publishedAt": "2026-12-05", "id": "b1"},
        ]
        balanced = ext.interleave_by_source(items)
        self.assertEqual([x["id"] for x in balanced[:3]], ["v1", "t1", "b1"])
        self.assertEqual(len(balanced), 5)


if __name__ == "__main__":
    unittest.main()
