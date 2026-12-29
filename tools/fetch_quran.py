#!/usr/bin/env python3
"""
جلب وتحضير «المصحف المعلّم» — مختبر البطل أناناس V9-C3 (tools/fetch_quran.py)
- يجلب النص القرآني الصحيح والمضبوط من api.alquran.cloud (طبعة quran-simple-enhanced أو quran-uthmani).
- يزيل البسملة إذا كانت ملتصقة ببداية الآية الأولى حتى تُعرض البسملة مستقلة بالأعلى مرة واحدة فقط.
- يتحقق برمجيًا من تطابق عدد الآيات بدقة: الغاشية (26)، الأعلى (19)، الطارق (17).
- يحمّل التلاوة الصوتية الحقيقية آية بآية + البسملة (001001.mp3) من everyayah.com للشيخين:
  * الحصري المعلّم (Husary_Muallim_128kbps)
  * المنشاوي (Minshawy_Teacher_128kbps إن وجد وإلا Minshawy_Murattal_128kbps)
- يضغط الملفات عبر FFmpeg إلى 48kbps أحادي (mono) داخل audio/quran/husary/ و audio/quran/minshawi/.
- يتحقق برمجيًا أن كل ملف > 3 KB ومدته > 0.5 ثانية.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO_QURAN = ROOT / "audio" / "quran"
DATA_QURAN_CACHE = ROOT / "tools" / "_quran_texts.json"

SURAHS = [
    {"number": 88, "slug": "ghashiya", "name": "سورة الغاشية", "expected_ayahs": 26},
    {"number": 87, "slug": "ala", "name": "سورة الأعلى", "expected_ayahs": 19},
    {"number": 86, "slug": "tariq", "name": "سورة الطارق", "expected_ayahs": 17},
]

BASMALAH_PLAIN_RE = re.compile(
    r"^\s*ب[\u064B-\u065F\u0670]*س[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*\s+"
    r"ا[\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*[\u0651]?[\u064B-\u065F\u0670]*ه[\u064B-\u065F\u0670]*\s+"
    r"ا[\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ر[\u064B-\u065F\u0670]*[\u0651]?[\u064B-\u065F\u0670]*ح[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*ن[\u064B-\u065F\u0670]*\s+"
    r"ا[\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ر[\u064B-\u065F\u0670]*[\u0651]?[\u064B-\u065F\u0670]*ح[\u064B-\u065F\u0670]*ي[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*\s*"
)

UA = {"User-Agent": "AnanasLabQuran/1.0 (educational kids app)"}


def find_ffmpeg() -> str:
    d = shutil.which("ffmpeg")
    if d:
        return d
    pkg = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    for exe in pkg.rglob("ffmpeg.exe"):
        return str(exe)
    raise RuntimeError("ffmpeg not found!")


def head_ok(url: str) -> bool:
    req = urllib.request.Request(url, method="HEAD", headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return 200 <= r.status < 300
    except Exception:
        return False


def get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def download_bytes(url: str, retries: int = 3) -> bytes:
    last_err = None
    for att in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
                if len(data) < 2000:
                    raise RuntimeError(f"Downloaded file too small ({len(data)} bytes)")
                return data
        except Exception as e:
            last_err = e
            time.sleep(0.8 * att)
    raise RuntimeError(f"Failed downloading {url}: {last_err}")


def probe_dur(ffmpeg: str, fp: Path) -> float:
    r = subprocess.run([ffmpeg, "-i", str(fp)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", r.stderr or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def compress_mp3(ffmpeg: str, src_bytes: bytes, dst: Path) -> tuple[int, float]:
    dst.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
        tf.write(src_bytes)
        tmp_in = Path(tf.name)
    tmp_out = dst.with_suffix(".tmp.mp3")
    try:
        res = subprocess.run(
            [
                ffmpeg, "-y", "-i", str(tmp_in),
                "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k",
                "-loglevel", "error", str(tmp_out),
            ],
            capture_output=True, text=True,
        )
        if res.returncode != 0 or not tmp_out.exists():
            raise RuntimeError(f"ffmpeg failed for {dst.name}: {res.stderr}")
        for _ in range(5):
            try:
                tmp_out.replace(dst)
                break
            except PermissionError:
                time.sleep(0.35)
        sz = dst.stat().st_size
        dur = probe_dur(ffmpeg, dst)
        if sz <= 3000 or dur <= 0.5:
            raise RuntimeError(f"Invalid output {dst.name}: size={sz}, dur={dur:.2f}s")
        return sz, dur
    finally:
        tmp_in.unlink(missing_ok=True)
        tmp_out.unlink(missing_ok=True)


def strip_basmalah_if_attached(text: str, surah_num: int) -> str:
    if surah_num == 1:
        return text.strip()
    t = text.strip().lstrip("\ufeff")
    # Handle both plain and Uthmani basmalah prefixes safely
    if t.startswith("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"):
        t = t[len("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"):].strip()
    elif t.startswith("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"):
        t = t[len("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"):].strip()
    elif t.startswith("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"):
        t = t[len("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"):].strip()
    else:
        m = BASMALAH_PLAIN_RE.match(t)
        if m:
            t = t[m.end():].strip()
    return t


def main() -> int:
    ffmpeg = find_ffmpeg()

    # 1. Pick best verified edition from api.alquran.cloud
    # quran-simple-enhanced renders cleanly in standard Amiri / Cairo web fonts without Uthmani superscript glyph issues!
    edition = "quran-simple-enhanced"
    print(f"Using Quran text edition: {edition}")

    # 2. Fetch Surah texts & verify exact ayah counts + basmalah stripping
    texts_out = {"edition": edition, "basmalah": "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", "surahs": {}}
    for s in SURAHS:
        url = f"https://api.alquran.cloud/v1/surah/{s['number']}/{edition}"
        payload = get_json(url)
        ayahs_raw = payload["data"]["ayahs"]
        assert len(ayahs_raw) == s["expected_ayahs"], (
            f"Surah {s['number']} ayah count mismatch: got {len(ayahs_raw)}, expected {s['expected_ayahs']}"
        )
        ayahs = []
        for idx, a in enumerate(ayahs_raw, 1):
            t = a["text"].strip()
            if idx == 1:
                cleaned = strip_basmalah_if_attached(t, s["number"])
                if cleaned != t:
                    print(f"  [strip] Stripped attached basmalah from {s['slug']} ayah 1")
                t = cleaned
            assert t and "بِسْمِ" not in t if idx == 1 and s["number"] != 1 else bool(t), f"Basmalah still inside {s['slug']} ayah 1: {t}"
            ayahs.append({"number": idx, "text": t})
        texts_out["surahs"][str(s["number"])] = {
            "number": s["number"],
            "slug": s["slug"],
            "name": s["name"],
            "ayahCount": len(ayahs),
            "ayahs": ayahs,
        }
        print(f"  ✅ {s['name']} ({s['number']}): {len(ayahs)} آية — first='{ayahs[0]['text']}'")

    # 3. Probe reciters with HEAD on everyayah.com
    husary_folder = "Husary_Muallim_128kbps"
    assert head_ok(f"https://everyayah.com/data/{husary_folder}/001001.mp3"), "Husary_Muallim_128kbps missing!"
    assert head_ok(f"https://everyayah.com/data/{husary_folder}/088001.mp3"), "Husary_Muallim 088001 missing!"

    minshawi_folder = None
    for cand in ("Minshawy_Teacher_128kbps", "Minshawy_Murattal_128kbps"):
        if head_ok(f"https://everyayah.com/data/{cand}/001001.mp3") and head_ok(f"https://everyayah.com/data/{cand}/088001.mp3"):
            minshawi_folder = cand
            break
    if not minshawi_folder:
        raise RuntimeError("No Minshawi folder found on everyayah.com!")
    print(f"\nVerified reciters:\n  - husary   -> {husary_folder}\n  - minshawi -> {minshawi_folder}")

    texts_out["reciters"] = {
        "husary": {"label": "الشيخ الحصري (المعلّم)", "folder": husary_folder},
        "minshawi": {
            "label": "الشيخ المنشاوي (المعلّم)" if "Teacher" in minshawi_folder else "الشيخ المنشاوي (المرتّل)",
            "folder": minshawi_folder,
        },
    }

    # 4. Download & compress basmalah (001_001.mp3) + all ayahs for both reciters
    total_files = 0
    total_bytes = 0
    for rkey, folder in (("husary", husary_folder), ("minshawi", minshawi_folder)):
        targets = [(1, 1)]  # basmalah
        for s in SURAHS:
            for a_num in range(1, s["expected_ayahs"] + 1):
                targets.append((s["number"], a_num))
        print(f"\n=== Fetching {rkey} ({len(targets)} files from {folder}) ===")
        for snum, anum in targets:
            out_fp = AUDIO_QURAN / rkey / f"{snum:03d}_{anum:03d}.mp3"
            if out_fp.exists() and out_fp.stat().st_size > 3000:
                dur = probe_dur(ffmpeg, out_fp)
                if dur > 0.5:
                    total_files += 1
                    total_bytes += out_fp.stat().st_size
                    continue
            url = f"https://everyayah.com/data/{folder}/{snum:03d}{anum:03d}.mp3"
            raw = download_bytes(url)
            sz, dur = compress_mp3(ffmpeg, raw, out_fp)
            total_files += 1
            total_bytes += sz
            print(f"  {rkey}/{out_fp.name} -> {sz/1024:.1f} KB, {dur:.2f}s")

    DATA_QURAN_CACHE.write_text(json.dumps(texts_out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n✅ Done! {total_files} verified MP3 files | Total audio/quran size = {total_bytes/1024/1024:.2f} MB")
    print(f"Saved text cache: {DATA_QURAN_CACHE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
