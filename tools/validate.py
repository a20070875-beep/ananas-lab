#!/usr/bin/env python3
"""
أداة التحقق الشامل — مختبر البطل أناناس V9-D (tools/validate.py)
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
    "numbersense", "scenario", "writing"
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


def collect_strict_lesson_checks(rel: str, data: dict, all_declared_keys: set[str], errors: List[str]) -> None:
    """فحوص صارمة إضافية: wordIndex, dictationWords, audioSequence/phonemes/minimalPairs audioKeys."""
    blending = data.get("blendingWords") or []
    examples = data.get("examples") or []
    builder = data.get("builderWords") or []

    # 1. examples[].wordIndex bounds & matching word (blendingWords / builderWords / words)
    words_list = data.get("words") or []
    target_list = blending if blending else (builder if builder else words_list)
    for i, ex in enumerate(examples):
        if "wordIndex" not in ex:
            continue
        wi = ex["wordIndex"]
        if isinstance(wi, bool) or not isinstance(wi, int) or wi < 0 or wi >= len(target_list):
            errors.append(f"[wordIndex خارج النطاق] {rel} examples[{i}]: wordIndex={wi} (المتاح 0..{max(0, len(target_list)-1)})")
            continue
        if blending and isinstance(ex.get("label"), str):
            lbl = ex["label"].strip()
            expected_word = str(blending[wi].get("word", "")).strip()
            first_tok = re.split(r"[\s(:—–-]+", lbl)[0].strip()
            if expected_word and not re.search(rf"\b{re.escape(expected_word)}\b", lbl, re.IGNORECASE):
                errors.append(f"[wordIndex غير مطابق] {rel} examples[{i}]: label='{lbl}' لا يحتوي الكلمة blendingWords[{wi}]='{expected_word}'")

    # 2. dictationWords[].missingIndex bounds & answer in missingOptions
    for i, dw in enumerate(data.get("dictationWords") or []):
        phs = dw.get("phonemes") or []
        mi = dw.get("missingIndex")
        opts = dw.get("missingOptions") or []
        if not isinstance(phs, list) or not phs:
            errors.append(f"[dictation فارغ] {rel} dictationWords[{i}] بدون phonemes.")
            continue
        if isinstance(mi, bool) or not isinstance(mi, int) or mi < 0 or mi >= len(phs):
            errors.append(f"[missingIndex خارج النطاق] {rel} dictationWords[{i}]: missingIndex={mi} (phonemes len={len(phs)})")
            continue
        correct_unit = str(phs[mi]).strip().lower()
        opt_lows = [str(o).strip().lower() for o in opts]
        if correct_unit not in opt_lows:
            errors.append(f"[إجابة إملاء مفقودة] {rel} dictationWords[{i}]: الوحدة الصحيحة '{phs[mi]}' غير موجودة داخل missingOptions={opts}")
        joined = "".join(str(x) for x in phs).lower()
        if joined != str(dw.get("word", "")).strip().lower():
            errors.append(f"[تفكك phonemes] {rel} dictationWords[{i}]: مجموع phonemes '{joined}' لا يطابق الكلمة '{dw.get('word')}'")

    # 3. audioSequence, blendingWords[].phonemes[].audioKey, minimalPairs[].audioKey, sentences[] audioKeys exist
    for qi, q in enumerate(data.get("questions") or []):
        for k in q.get("audioSequence") or []:
            if k not in all_declared_keys:
                errors.append(f"[مفتاح audioSequence مفقود] {rel} questions[{qi}]: '{k}' غير موجود في ttsTexts أو audio/human/")
    for bi, bw in enumerate(blending):
        for pi, ph in enumerate(bw.get("phonemes") or []):
            if isinstance(ph, dict):
                txt = str(ph.get("text", ""))
                if "_" in txt:
                    errors.append(f"[شرطة سفلية في بلاطة دمج] {rel} blendingWords[{bi}] ({bw.get('word')}).phonemes[{pi}]: '{txt}' — اعرض الحروف الطبيعية بدون شرطة سفلية!")
                ak = ph.get("audioKey", "")
                is_silent = bool(ph.get("silent")) or ph.get("unitType") == "silent"
                if not ak and not is_silent:
                    errors.append(f"[صوت مقطع ناقص] {rel} blendingWords[{bi}] ({bw.get('word')}).phonemes[{pi}] بدون audioKey")
                elif ak and ak not in all_declared_keys:
                    errors.append(f"[مفتاح مقطع مفقود] {rel} blendingWords[{bi}].phonemes[{pi}]: '{ak}' غير موجود في ttsTexts أو audio/human/")
    for i, ex in enumerate(examples):
        if "blendIdx" in ex:
            bxi = ex["blendIdx"]
            if isinstance(bxi, bool) or not isinstance(bxi, int) or bxi < 0 or bxi >= len(target_list):
                errors.append(f"[blendIdx خارج النطاق] {rel} examples[{i}]: blendIdx={bxi} (المتاح 0..{max(0, len(target_list)-1)})")
    for si, sent in enumerate(data.get("sentences") or []):
        sak = sent.get("audioKey", "")
        if sak and sak not in all_declared_keys:
            errors.append(f"[مفتاح جملة مفقود] {rel} sentences[{si}]: '{sak}' غير موجود في ttsTexts")
        for ti, tok in enumerate(sent.get("tokens") or []):
            tak = tok.get("audioKey", "")
            if tak and tak not in all_declared_keys:
                errors.append(f"[مفتاح كلمة جملة مفقود] {rel} sentences[{si}].tokens[{ti}]: '{tak}' غير موجود في ttsTexts أو audio/human/")
        for wi, tok in enumerate(sent.get("words") or []):
            tak = tok.get("audioKey", "") if isinstance(tok, dict) else ""
            if tak and tak not in all_declared_keys:
                errors.append(f"[مفتاح كلمة جملة مفقود] {rel} sentences[{si}].words[{wi}]: '{tak}' غير موجود في ttsTexts أو audio/human/")
    for mi, mp in enumerate(data.get("minimalPairs") or []):
        ak = mp.get("audioKey", "")
        if ak and ak not in all_declared_keys:
            errors.append(f"[مفتاح minimalPair مفقود] {rel} minimalPairs[{mi}]: '{ak}' غير موجود في ttsTexts أو audio/human/")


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

        if path.name == "phonemes-map.json":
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

        if data.get("quran"):
            qdata = data["quran"]
            snum = int(qdata.get("surahNumber") or 0)
            exp = {88: 26, 87: 19, 86: 17}.get(snum)
            ayahs = qdata.get("ayahs") or []
            if not exp or len(ayahs) != exp:
                errors.append(f"[عدد آيات خاطئ] {rel}: سورة {snum} تحتوي {len(ayahs)} آية (المتوقع {exp})")
            if ayahs and snum != 1 and "بِسْمِ" in str(ayahs[0].get("text", "")):
                errors.append(f"[بسملة مكررة] {rel}: البسملة ملتصقة ببداية الآية الأولى!")
            for rec in ("husary", "minshawi"):
                bas_fp = ROOT / "audio" / "quran" / rec / "001_001.mp3"
                if not bas_fp.exists() or bas_fp.stat().st_size <= 3000:
                    errors.append(f"[صوت بسملة مفقود/تالف] {bas_fp.relative_to(ROOT).as_posix()}")
                for a_num in range(1, (exp or 0) + 1):
                    afp = ROOT / "audio" / "quran" / rec / f"{snum:03d}_{a_num:03d}.mp3"
                    if not afp.exists() or afp.stat().st_size <= 3000:
                        errors.append(f"[صوت آية مفقود/تالف] {afp.relative_to(ROOT).as_posix()}")
        elif data.get("audioPath"):
            qpath = ROOT / data["audioPath"]
            if not qpath.exists():
                warnings.append(f"[تلاوة يدوية معلّقة] {rel}: ضع ملف القارئ في {data['audioPath']}")

    # Global declared keys check (UI_TTS_TEXTS + all ttsTexts/ttsSay + audio/human/en/*)
    all_declared_keys: set[str] = set(referenced_audio_keys)
    try:
        import sys as _sys
        if str(ROOT / "tools") not in _sys.path:
            _sys.path.insert(0, str(ROOT / "tools"))
        import tts as _tts_mod
        all_declared_keys.update(_tts_mod.UI_TTS_TEXTS.keys())
    except Exception:
        pass
    pmap_path = DATA_DIR / "phonemes-map.json"
    pmap = {"humanBase": {}, "aliases": {}, "sequences": {}}
    if pmap_path.exists():
        try:
            pmap = json.loads(pmap_path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"[phonemes-map خطأ] {exc}")
    human_base = pmap.get("humanBase") or {}
    # Allow all base human keys, aliases, and sequences without treating them as missing-TTS errors
    all_declared_keys.update(human_base.keys())
    all_declared_keys.update((pmap.get("aliases") or {}).keys())
    all_declared_keys.update((pmap.get("sequences") or {}).keys())
    # Exclude engp.* from Gemini TTS pending list
    referenced_audio_keys = {k for k in referenced_audio_keys if not k.startswith("engp.")}
    if MANIFEST_PATH.exists():
        try:
            _m = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            for _k, _v in (_m.get("entries") or {}).items():
                if str(_v.get("engine", "")).startswith("human:") or str(_v.get("file", "")).startswith("audio/human/"):
                    all_declared_keys.add(_k)
        except Exception:
            pass
    for path in json_files:
        if path.name == "phonemes-map.json":
            continue
        if path.name == "index.json":
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        collect_strict_lesson_checks(path.relative_to(ROOT).as_posix(), data, all_declared_keys, errors)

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
                warnings.append(f"[مقاطع TTS معلّقة — بدون engp.*] {len(missing_audio)} مقطعًا صوتيًا لم يُولَّد بعد.")
            missing_human = sorted(
                k for k, meta in human_base.items()
                if not (ROOT / str(meta.get("file", ""))).exists()
            )
            if missing_human:
                warnings.append(f"[ملفات بشرية مطلوبة في audio/human/en/] {len(missing_human)} صوتًا أساسيًا متبقيًا (راجع tools/HUMAN_PHONEMES_CHECKLIST.md).")
            used_files = {str(v.get("file", "")).replace("\\", "/") for v in entries.values()}
            orphan_mp3s = [p.relative_to(ROOT).as_posix() for p in sorted((ROOT / "audio").glob("*.mp3")) if p.relative_to(ROOT).as_posix() not in used_files]
            if orphan_mp3s:
                errors.append(f"[ملفات صوت يتيمة] {len(orphan_mp3s)} ملفًا غير مستخدم في manifest: {orphan_mp3s[:5]}")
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
            for bad_ico in ("👧", "🙋"):
                if bad_ico in src:
                    errors.append(f"[أيقونة محظورة] تم العثور على {bad_ico} في {rel_js}")

    for fp in json_files:
        rel_f = fp.relative_to(ROOT).as_posix()
        raw_f = fp.read_text(encoding="utf-8")
        for bad_ico in ("👧", "🙋"):
            if bad_ico in raw_f:
                errors.append(f"[أيقونة محظورة] تم العثور على {bad_ico} في {rel_f}")

    index_html = ROOT / "index.html"
    if index_html.exists():
        ih_txt = index_html.read_text(encoding="utf-8")
        for bad_ico in ("👧", "🙋"):
            if bad_ico in ih_txt:
                errors.append(f"[أيقونة محظورة] تم العثور على {bad_ico} في index.html")

    validate_images_and_secrets(errors)
    return errors, warnings, stats


def main() -> int:
    errors, warnings, stats = validate_all()
    print("=== تقرير التحقق — مختبر البطل أناناس V9-E ===")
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
