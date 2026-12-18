#!/usr/bin/env python3
"""
Offline Vietnamese spelling/typo correction and punctuation normalizer
used by TEDx NEU sync pipelines (`sync_latest_feed.py` and `sync_ecosystem_ticker.py`).
"""
from __future__ import annotations

import re
import unicodedata

# Ordered longest/most-specific first so multi-word context rules match before single words.
VIETNAMESE_TYPO_RULES: tuple[tuple[str, str], ...] = (
    ("ban tổ chưc", "ban tổ chức"),
    ("cộng tác vien", "cộng tác viên"),
    ("cộng đòng", "cộng đồng"),
    ("chương trinh", "chương trình"),
    ("truyên thông", "truyền thông"),
    ("chính thưc", "chính thức"),
    ("chính thữc", "chính thức"),
    ("chinh thức", "chính thức"),
    ("triễn lãm", "triển lãm"),
    ("trải ngiệm", "trải nghiệm"),
    ("trãi nghiệm", "trải nghiệm"),
    ("giành cho", "dành cho"),
    ("dành giải", "giành giải"),
    ("đồng hanh", "đồng hành"),
    ("hoạt đông", "hoạt động"),
    ("hành trinh", "hành trình"),
    ("thời gian", "thời gian"),
    ("thơi gian", "thời gian"),
    ("thời điêm", "thời điểm"),
    ("địa điêm", "địa điểm"),
    ("thông tín", "thông tin"),
    ("diễn ta", "diễn ra"),
    ("diễn gia", "diễn giả"),
    ("khán gia", "khán giả"),
    ("sự kiên", "sự kiện"),
    ("tham dư", "tham dự"),
    ("đăng kí", "đăng ký"),
    ("chia sẽ", "chia sẻ"),
    ("sữa chữa", "sửa chữa"),
    ("nổ lực", "nỗ lực"),
    ("chao đổi", "trao đổi"),
    ("suất sắc", "xuất sắc"),
    ("kỷ niêm", "kỷ niệm"),
    ("kỉ niêm", "kỷ niệm"),
    ("kỉ niệm", "kỷ niệm"),
    ("bản sác", "bản sắc"),
    ("cơ hôi", "cơ hội"),
    ("kết nôi", "kết nối"),
    ("tuyển đon", "tuyển đơn"),
    ("đăt vé", "đặt vé"),
    ("khám pha", "khám phá"),
    ("ý tương", "ý tưởng"),
    ("giá tri", "giá trị"),
    ("sinh vien", "sinh viên"),
    ("đại hoc", "đại học"),
    ("kinh tê", "kinh tế"),
    ("quôc dân", "quốc dân"),
    ("ngưởi", "người"),
    ("ngừoi", "người"),
    ("khôg", "không"),
    ("nhưg", "nhưng"),
    ("nhìu", "nhiều"),
)

_COMPILED_TYPO_RULES: tuple[tuple[re.Pattern[str], str], ...] = tuple(
    (re.compile(rf"(?<!\w){re.escape(wrong)}(?!\w)", re.IGNORECASE), right)
    for wrong, right in VIETNAMESE_TYPO_RULES
)

_URL_OR_EMAIL_PAT = re.compile(r"https?://\S+|\b[\w.+-]+@[\w-]+\.[\w.-]+\b")


def _match_case(src: str, target: str) -> str:
    if not src:
        return target
    if src.isupper():
        return target.upper()
    if src.islower():
        return target.lower()
    src_words = src.split(" ")
    tgt_words = target.split(" ")
    if len(src_words) == len(tgt_words):
        out: list[str] = []
        for sw, tw in zip(src_words, tgt_words):
            if sw.isupper():
                out.append(tw.upper())
            elif sw and sw[0].isupper():
                out.append(tw[0].upper() + tw[1:].lower())
            else:
                out.append(tw.lower())
        return " ".join(out)
    if src[0].isupper():
        return target[0].upper() + target[1:]
    return target


def _fix_segment(segment: str, preserve_newlines: bool) -> str:
    out = segment
    for pat, right in _COMPILED_TYPO_RULES:
        out = pat.sub(lambda m, r=right: _match_case(m.group(0), r), out)
    # Remove stray spaces before punctuation (e.g. "diễn ra ." -> "diễn ra.")
    out = re.sub(r"[ \t]+([,.;:!?])", r"\1", out)
    if preserve_newlines:
        out = re.sub(r"[ \t]{2,}", " ", out)
    else:
        out = re.sub(r"\s+", " ", out)
    return out


def fix_vietnamese_spelling(text: str, *, preserve_newlines: bool = False) -> str:
    """Fix common Vietnamese typing/spelling errors while preserving casing and URLs/emails."""
    norm = unicodedata.normalize("NFKC", str(text or ""))
    if not norm:
        return ""

    parts: list[str] = []
    last_idx = 0
    for match in _URL_OR_EMAIL_PAT.finditer(norm):
        if match.start() > last_idx:
            parts.append(_fix_segment(norm[last_idx : match.start()], preserve_newlines))
        parts.append(match.group(0))
        last_idx = match.end()
    if last_idx < len(norm):
        parts.append(_fix_segment(norm[last_idx:], preserve_newlines))

    joined = "".join(parts)
    return joined if preserve_newlines else joined.strip()
