#!/usr/bin/env python3
"""
أداة التحقق الشامل — مختبر البطل أناناس V9-A (tools/validate.py)
تفحص:
1. صحة صياغة كل ملفات JSON داخل data/.
2. عدم تكرار معرّفات الدروس (id) واكتمال الحقول الإلزامية.
3. استخدام الأرقام العربية (٠-٩) فقط داخل النصوص الظاهرة في دروس الرياضيات.
4. أن كل سؤال (question) له إجابة صحيحة واحدة صالحة بالضبط (answerIndex واحد صحيح داخل النطاق).
5. خلو قائمة TTS تمامًا من أي آية قرآنية أو دروس قرآنية.
6. سلامة ملفات الصوت المرجعية في audio/manifest.json + فحص جميع المدد الزمنية.
7. عدم استخدام Web Speech API وعدم استخدام toISOString() داخل js/.
8. خلو المستودع من أسرار مكشوفة (API Keys / Apps Script URLs) أو صور خام كبيرة (JPG/PNG أو WebP > 60KB).
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, List, Optional

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MANIFEST_PATH = ROOT / "audio" / "manifest.json"
IMAGES_DIR = ROOT / "assets" / "images"

REQUIRED_FIELDS = [
    "id", "subject", "unit", "childTitle", "parentTitle",
    "goal", "story", "labType", "examples", "questions",
    "foundationId", "audioKeys"
]

WESTERN_DIGIT_RE = re.compile(r"[0-9]")
QURAN_BRACKET_RE = re.compile(r"[﴿﴾]")
SECRET_PATTERNS = [
    (re.compile(r"AIza[0-9A-Za-z\-_]{35}"), "مفتاح Google API مكشوف"),
    (re.compile(r"https://script\.google\.com/macros/s/[A-Za-z0-9_\-]{20,}/exec"), "رابط Apps Script حي مكشوف"),
]
ALLOWED_LABS = {
    "quiz", "order", "array", "noor", "phonics",
    "division", "placevalue", "perimeter", "clock", "fractions", "wordbuilder",
    "numbersense", "scenario"
}
MAX_IMAGE_BYTES = 60 * 1024  # 60 KB


def find_ffmpeg() -> Optional[str]:
    direct = shutil.which("ffmpeg")
    if direct:
        return direct
    pkg_dir = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if pkg_dir.exists():
        for exe in pkg_dir.rglob("ffmpeg.exe"):
            return str(exe)
    return None


def probe_duration_sec(ffmpeg_bin: Optional[str], file_path: Path) -> float:
    if not ffmpeg_bin or not file_path.exists():
        return 0.0
    res = subprocess.run([ffmpeg_bin, "-i", str(file_path)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def collect_visible_math_strings(obj: Any, path: str, out: List[tuple[str, str]]) -> None:
    skip_keys = {
        "id", "subject", "unit", "foundationId", "audioKeys", "audioPath", "audioKey",
        "labType", "labMode", "make10SubMode", "regroupMode", "mode",
        "rows", "cols", "answerIndex", "defaultRows", "defaultCols",
        "defaultArrayMode", "allowManualExample", "ttsTexts", "ttsSay",
        "defaultTotal", "defaultGroups", "defaultValue", "total", "groups", "value",
        "hour", "minute", "targetHour", "targetMin", "denom", "skillId", "dir",
        "defaultTarget", "target", "initial", "defaultWhole", "whole", "partA",
        "left", "right", "a", "b", "tens", "ones"
    }
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in skip_keys:
                continue
            collect_visible_math_strings(v, f"{path}.{k}", out)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            collect_visible_math_strings(v, f"{path}[{i}]", out)
    elif isinstance(obj, str):
        out.append((path, obj))


def check_duration_sanity(key: str, spoken_text: str, dur: float) -> Optional[str]:
    if dur <= 0:
        return f"مدة غير مقروءة للملف ({key})"
    clean = re.sub(r"[\s\u064B-\u065F.,!?؛:،ـ]+", "", spoken_text or "")
    n = max(1, len(clean))
    if dur < 0.16:
        return f"مقطع قصير جدًا ({dur:.2f}s لـ {n} حرفًا): {key}"
    max_expected = max(6.5, n * 0.28 + 3.2)
    if dur > max_expected:
        return f"مقطع أطول من المتوقع ({dur:.2f}s لـ {n} حرفًا — راجع يدويًا): {key}"
    return None


def validate_questions(rel: str, data: dict, errors: List[str]) -> int:
    qs = data.get("questions") or []
    count = 0
    for idx, q in enumerate(qs):
        count += 1
        opts = q.get("options")
        if not isinstance(opts, list) or len(opts) < 2:
            errors.append(f"[سؤال غير مكتمل] {rel} سؤال #{idx + 1} يفتقد الخيارات (>=2).")
            continue
        if "answerIndex" not in q or "answerIndices" in q or "correctIndexes" in q:
            errors.append(f"[إجابة غير واحدة] {rel} سؤال #{idx + 1} يجب أن يحتوي answerIndex واحدًا فقط.")
            continue
        ai = q.get("answerIndex")
        if isinstance(ai, bool) or not isinstance(ai, int) or ai < 0 or ai >= len(opts):
            errors.append(f"[فهرس إجابة خاطئ] {rel} سؤال #{idx + 1}: answerIndex={ai} خارج النطاق 0..{len(opts)-1}.")
    return count


def validate_images_and_secrets(errors: List[str]) -> None:
    if IMAGES_DIR.exists():
        for img in IMAGES_DIR.iterdir():
            if not img.is_file():
                continue
            ext = img.suffix.lower()
            if ext in {".jpg", ".jpeg", ".png", ".bmp"}:
                errors.append(f"[صورة خام ممنوعة] {img.relative_to(ROOT).as_posix()} — حوّلها إلى WebP خفيف واحذف الخام.")
            elif ext == ".webp" and img.stat().st_size > MAX_IMAGE_BYTES:
                errors.append(f"[حجم صورة كبير] {img.relative_to(ROOT).as_posix()} ({img.stat().st_size} بايت > 60KB).")

    # Scan tracked/public source files for accidental secrets (exclude .env and source/)
    scan_dirs = [ROOT / "js", ROOT / "css", ROOT / "data", ROOT / "tools"]
    scan_files = [ROOT / "index.html", ROOT / "CLOUD_CONTRACT.md", ROOT / "PROJECT_BRAIN.md"]
    for d in scan_dirs:
        if d.exists():
            for fp in d.rglob("*"):
                if fp.is_file() and fp.suffix.lower() in {".js", ".css", ".json", ".py", ".html", ".md"}:
                    scan_files.append(fp)

    for fp in scan_files:
        if not fp.exists():
            continue
        try:
            text = fp.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        rel = fp.relative_to(ROOT).as_posix()
        for pat, desc in SECRET_PATTERNS:
            if pat.search(text):
                errors.append(f"[أمان — سر مكشوف] {desc} في {rel}")


def validate_all() -> tuple[List[str], List[str], dict]:
    errors: List[str] = []
    warnings: List[str] = []
    stats = {
        "lessons_count": 0,
        "questions_count": 0,
        "manifest_count": 0,
        "duration_checked": 0,
        "duration_flagged": 0
    }
    seen_ids: dict[str, Path] = {}
    referenced_audio_keys: set[str] = set()

    if not DATA_DIR.exists():
        return ["مجلد data/ غير موجود."], warnings, stats

    json_files = sorted(DATA_DIR.rglob("*.json"))
    if not json_files:
        return ["لا توجد ملفات JSON داخل data/."], warnings, stats

    for path in json_files:
        rel = path.relative_to(ROOT).as_posix()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"[JSON خطأ] {rel}: {exc}")
            continue

        if path.name == "index.json":
            index_ids: set[str] = set()
            for subj in data.get("subjects", []):
                for unit in subj.get("units", []):
                    for lesson in unit.get("lessons", []):
                        lid = lesson.get("id", "")
                        if not lid:
                            errors.append(f"[فهرس] درس بدون id في {rel}")
                        elif lid in index_ids:
                            errors.append(f"[فهرس] تكرار المعرّف {lid} في {rel}")
                        index_ids.add(lid)
                        lpath = lesson.get("path")
                        if lpath and not (ROOT / lpath).exists():
                            errors.append(f"[فهرس] المسار غير موجود: {lpath} (للدرس {lid})")
            continue

        stats["lessons_count"] += 1
        for field in REQUIRED_FIELDS:
            if field not in data:
                errors.append(f"[حقل ناقص] {rel} يفتقد الحقل '{field}'")

        lid = str(data.get("id", "")).strip()
        if not lid:
            errors.append(f"[معرّف] {rel} يحتوي id فارغًا")
        elif lid in seen_ids:
            errors.append(f"[تكرار id] المعرّف '{lid}' مكرر بين {seen_ids[lid].name} و{path.name}")
        else:
            seen_ids[lid] = path

        lab_type = data.get("labType")
        if lab_type and lab_type not in ALLOWED_LABS:
            errors.append(f"[معمل غير معروف] {rel}: labType='{lab_type}'")

        stats["questions_count"] += validate_questions(rel, data, errors)

        if data.get("subject") == "math" or (data.get("subject") == "foundation" and data.get("unit") == "math"):
            visible_strs: List[tuple[str, str]] = []
            collect_visible_math_strings(data, rel, visible_strs)
            for field_path, text in visible_strs:
                if WESTERN_DIGIT_RE.search(text):
                    errors.append(f"[أرقام غربية في الرياضيات] {field_path}: '{text}' — يجب استخدام ٠-٩")

        is_quran = bool(data.get("isQuran"))
        tts_texts = data.get("ttsTexts") or {}
        tts_say = data.get("ttsSay") or {}
        if is_quran and (tts_texts or tts_say):
            errors.append(f"[أمان قرآني] {rel} درس قرآني ويحتوي نصوص TTS غير فارغة!")

        for map_obj in (tts_texts, tts_say):
            if not isinstance(map_obj, dict):
                continue
            for k, v in map_obj.items():
                referenced_audio_keys.add(k)
                if k.startswith("quran."):
                    errors.append(f"[أمان قرآني] مفتاح TTS محظور '{k}' في {rel}")
                if isinstance(v, str) and QURAN_BRACKET_RE.search(v):
                    errors.append(f"[أمان قرآني] نص يحتوي أقواس آية قرآنية داخل TTS ({k}) في {rel}")

        if data.get("audioPath"):
            qpath = ROOT / data["audioPath"]
            if not qpath.exists():
                warnings.append(f"[تلاوة يدوية معلّقة] {rel}: ضع ملف القارئ في {data['audioPath']}")

    ffmpeg_bin = find_ffmpeg()
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            entries = manifest.get("entries", {})
            stats["manifest_count"] = len(entries)
            for k, meta in entries.items():
                if k.startswith("quran."):
                    errors.append(f"[أمان قرآني] manifest.json يحتوي مفتاحًا محظورًا: {k}")
                fpath = meta.get("file", "")
                abs_fp = ROOT / fpath if fpath else None
                if not fpath or not abs_fp or not abs_fp.exists():
                    errors.append(f"[صوت مفقود] {k} يشير إلى ملف غير موجود: {fpath}")
                    continue
                if abs_fp.stat().st_size < 500:
                    errors.append(f"[صوت تالف] حجم {fpath} صغير جدًا ({abs_fp.stat().st_size} بايت)")
                    continue
                dur = float(meta.get("durationSec") or 0.0)
                if dur <= 0:
                    dur = probe_duration_sec(ffmpeg_bin, abs_fp)
                if dur > 0:
                    stats["duration_checked"] += 1
                    spoken = meta.get("say") or meta.get("text") or ""
                    flag = check_duration_sanity(k, spoken, dur)
                    if flag:
                        stats["duration_flagged"] += 1
                        warnings.append(f"[فحص المدة] {flag}")
                else:
                    errors.append(f"[مدة مفقودة] تعذّر قراءة مدة الملف الصوتي: {k}")

            missing_audio = sorted(k for k in referenced_audio_keys if k not in entries)
            if missing_audio:
                warnings.append(f"[صوت قيد التوليد] {len(missing_audio)} مقطعًا صوتيًا لم يُولَّد بعد.")
        except Exception as exc:
            errors.append(f"[manifest خطأ] تعذر قراءة audio/manifest.json: {exc}")
    elif referenced_audio_keys:
        warnings.append(f"[صوت قيد التوليد] لا يوجد audio/manifest.json بعد ({len(referenced_audio_keys)} مقطعًا).")

    js_dir = ROOT / "js"
    if js_dir.exists():
        for js_file in js_dir.rglob("*.js"):
            src = js_file.read_text(encoding="utf-8")
            rel_js = js_file.relative_to(ROOT).as_posix()
            if "speechSynthesis" in src or "SpeechSynthesisUtterance" in src:
                errors.append(f"[قاعدة صارمة] تم العثور على Web Speech API في {rel_js}")
            if "toISOString(" in src:
                errors.append(f"[توقيت غير محلي] تم العثور على toISOString() في {rel_js} — استخدم localDateStr().")

    validate_images_and_secrets(errors)
    return errors, warnings, stats


def main() -> int:
    errors, warnings, stats = validate_all()
    print("=== تقرير التحقق — مختبر البطل أناناس V9-A ===")
    print(f"الدروس: {stats['lessons_count']} | الأسئلة المفحوصة: {stats['questions_count']}")
    print(f"ملفات الصوت في manifest: {stats['manifest_count']} | تم فحص مدتها: {stats['duration_checked']} | تنبيهات مدة: {stats['duration_flagged']}")
    for w in warnings:
        print(f"⚠️  {w}")
    if errors:
        for e in errors:
            print(f"❌ {e}")
        print(f"\nفشل التحقق: {len(errors)} خطأ، {len(warnings)} تحذير.")
        return 1
    print(f"✅ نجح التحقق ١٠٠٪! (٠ أخطاء، {len(warnings)} تحذيرات اختيارية)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
