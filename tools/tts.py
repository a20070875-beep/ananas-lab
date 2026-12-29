#!/usr/bin/env python3
"""
محرك الصوت الرباعي الدفعي الآمن — مختبر البطل أناناس V8 (tools/tts.py)
Gemini TTS فقط + سلسلة تلميع FFmpeg من reels-factory (atempo=1.04, MP3 64kbps mono)
ممنوع edge-tts وممنوع Fenrir في العامية المصرية وممنوع توليد الآيات القرآنية.

فريق الأصوات الرجالية الأربعة:
- Orus   : عامية مصرية مهذّبة ومرحة (القصص، الشرح، الإرشادات، الأمثلة، الترحيب)
- Puck   : فصحى دافئة مشكّلة (نور البيان: الحروف والمقاطع والكلمات، والتبويبات)
- Achird : فصحى رزينة وهادئة (التربية الدينية غير القرآنية + قراءة الأسئلة)
- Charon : إنجليزي واضح + تحديات (جميع الكلمات والجمل والفونيمات الإنجليزية)

قفل أمان التوليد بالدفعات (strict binary split fallback):
- يجمع 6–7 مقاطع من نفس الصوت في طلب واحد بفاصل صمت واضح.
- يقطع بـ FFmpeg silencedetect ويبحث عن عتبة صمت تعطي == len(batch) بالضبط وبمدد منطقية.
- إذا اختلف العدد ولو بمقطع واحد تُرفض الدفعة فورًا وتُقسّم تلقائيًا لنصفين (binary split) حتى len == 1.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import ssl
import subprocess
import time
import wave
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
AUDIO_DIR = ROOT / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
ENV_PATH = ROOT / ".env"

DEFAULT_SPEED = 1.04
BATCH_SIZE = 7

GEMINI_MODELS = [
    "gemini-2.5-flash-preview-tts",
    "gemini-3.1-flash-tts-preview",
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
]

UI_TTS_TEXTS: Dict[str, str] = {
    "ui.tab.home": "الرئيسية.",
    "ui.tab.religion": "التربية الدينية.",
    "ui.tab.arabic": "اللغة العربية.",
    "ui.tab.math": "الرياضيات.",
    "ui.tab.english": "English.",
    "ui.tab.discover": "اكتشف والقيم.",
    "ui.tab.foundation": "مسار التأسيس.",
    "ui.tab.report": "التقرير والسجل.",
    "ui.subj.religion": "التربية الدينية الإسلامية، ثلاث وحدات.",
    "ui.subj.arabic": "اللغة العربية، ثلاث وحدات مع نور البيان.",
    "ui.subj.math": "الرياضيات بالمنهج الياباني والأرقام العربية.",
    "ui.subj.english": "English units one to six.",
    "ui.subj.discover": "مادة اكتشف والقيم، أربعة محاور تفاعلية.",
    "ui.subj.foundation": "مسار التأسيس الموازي للعربي والرياضيات والإنجليزي.",
    "ui.home.welcome": "أهلًا يا بطل أناناس! اختار أي مادة أو درس ويلا نلعب ونتعلم مع بعض.",
    "ui.home.subjects": "المواد الدراسية ومسار التأسيس.",
    "ui.rel.u1l1": "أركان الإيمان.",
    "ui.rel.u1l3": "صلاة الجمعة.",
    "ui.rel.u1l4": "عام الحزن.",
    "ui.rel.u1l5": "نبي الله زكريا عليه السلام.",
    "ui.rel.u1l6": "الثقة بالله.",
    "coach.path": "اضغط هنا يا بطل عشان تبدأ أول محطة!",
    "coach.blend": "اسحب صباعك بالراحة من الشمال لليمين عشان تدمج الأصوات!",
    "coach.listen": "اضغط على زر الصوت الأول عشان تسمع، وبعدها اختار الإجابة!",
}

QURAN_BRACKET_RE = re.compile(r"[﴿﴾]")
ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF]")


def find_ffmpeg() -> Optional[str]:
    direct = shutil.which("ffmpeg")
    if direct:
        return direct
    candidates = [
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Links" / "ffmpeg.exe",
    ]
    pkg_dir = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if pkg_dir.exists():
        for exe in pkg_dir.rglob("ffmpeg.exe"):
            candidates.append(exe)
    for c in candidates:
        if c and c.exists():
            return str(c)
    return None


def load_env_keys(env_path: Path) -> List[str]:
    """يقرأ قائمة GEMINI_API_KEYS (مفصولة بفواصل) مع GEMINI_API_KEY كاحتياطي دون طباعة أي مفتاح."""
    raw_list: List[str] = []
    env_multi = os.environ.get("GEMINI_API_KEYS", "").strip()
    env_single = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_multi:
        raw_list.extend(k.strip().strip('"').strip("'") for k in env_multi.split(","))
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k == "GEMINI_API_KEYS" and v:
                raw_list.extend(part.strip().strip('"').strip("'") for part in v.split(","))
            elif k == "GEMINI_API_KEY" and v:
                raw_list.append(v)
    if env_single:
        raw_list.append(env_single)
    seen: Set[str] = set()
    out: List[str] = []
    for k in raw_list:
        if k and k != "your_gemini_api_key_here" and k not in seen:
            seen.add(k)
            out.append(k)
    return out


def load_manifest() -> dict:
    if MANIFEST_PATH.exists():
        try:
            data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("entries", {})
                return data
        except Exception:
            pass
    return {"version": "8", "engine": "gemini-4voice-batch", "entries": {}}


def save_manifest(manifest: dict) -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    tmp = MANIFEST_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(MANIFEST_PATH)


def text_hash(voice: str, model: str, speed: float, text: str) -> str:
    return hashlib.sha256(f"{voice}|{model}|{speed:.2f}|{text}".encode("utf-8")).hexdigest()[:20]


def is_forbidden_quran_tts(key: str, text: str, lesson_is_quran: bool = False) -> bool:
    return bool(lesson_is_quran or key.startswith("quran.") or QURAN_BRACKET_RE.search(text or ""))


def assign_voice(key: str, text: str) -> str:
    """توزيع كل مقطع على شخصيته الرجالية الثابتة."""
    has_ar = bool(ARABIC_CHAR_RE.search(text or ""))
    # 1. أي نص إنجليزي صافي (كلمات، جمل، فونيمات، عناوين) → Charon
    if not has_ar:
        return "Charon"
    # 2. قراءة نصوص الأسئلة + دروس التربية الدينية (غير القرآنية) → Achird
    if re.search(r"\.q\d+", key) or key.startswith("rel.") or key.startswith("ui.rel."):
        return "Achird"
    # 3. القصص، الإرشادات، الأمثلة، الشرح المصري، المواقف، والترحيب → Orus
    if (
        key == "ui.home.welcome"
        or key.startswith("coach.")
        or re.search(r"\.s\d+$", key)
        or re.search(r"\.sc\d+$", key)
        or key.endswith(".lab")
        or key.endswith(".labhint")
        or re.search(r"\.ex\d+$", key)
    ):
        return "Orus"
    # 4. نور البيان (الحروف/المقاطع/الكلمات/العناوين) والتبويبات → Puck
    return "Puck"


def collect_tts_items() -> Tuple[List[Tuple[str, str]], Dict[str, str]]:
    """يجمع (key, spoken_text) حيث يُفضّل ttsSay للسمع، ويُرجِع eye_texts منفصلة للعرض (فصحى دائمًا)."""
    spoken_items: Dict[str, str] = dict(UI_TTS_TEXTS)
    eye_texts: Dict[str, str] = dict(UI_TTS_TEXTS)
    for path in sorted(DATA_DIR.rglob("*.json")):
        if path.name in ("index.json", "phonemes-map.json"):
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"[تحذير] تعذر قراءة {path}: {exc}")
            continue
        lesson_is_quran = bool(data.get("isQuran"))
        tts_map = data.get("ttsTexts") or {}
        say_map = data.get("ttsSay") or {}
        if isinstance(tts_map, dict):
            for key, text in tts_map.items():
                if not isinstance(text, str) or not text.strip():
                    continue
                if is_forbidden_quran_tts(key, text, lesson_is_quran) or key.startswith("engp."):
                    continue
                eye_texts[key] = text.strip()
                spoken_items[key] = text.strip()
        if isinstance(say_map, dict):
            for key, say_text in say_map.items():
                if not isinstance(say_text, str) or not say_text.strip():
                    continue
                if is_forbidden_quran_tts(key, say_text, lesson_is_quran):
                    continue
                spoken_items[key] = say_text.strip()
    return sorted(spoken_items.items(), key=lambda x: x[0]), eye_texts


def get_duration_sec(ffmpeg_bin: str, file_path: Path) -> float:
    res = subprocess.run([ffmpeg_bin, "-i", str(file_path)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def detect_speech_segments(ffmpeg_bin: str, wav_path: Path, noise_db: int = -34, min_silence: float = 0.65) -> List[Tuple[float, float]]:
    total = get_duration_sec(ffmpeg_bin, wav_path)
    if total <= 0:
        return []
    det = subprocess.run(
        [ffmpeg_bin, "-i", str(wav_path), "-af", f"silencedetect=noise={noise_db}dB:d={min_silence:.2f}", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace"
    )
    silences: List[Tuple[float, float]] = []
    cur: Optional[float] = None
    for line in (det.stderr or "").splitlines():
        ms = re.search(r"silence_start:\s*([\d.]+)", line)
        if ms:
            cur = float(ms.group(1))
        me = re.search(r"silence_end:\s*([\d.]+)", line)
        if me and cur is not None:
            silences.append((cur, float(me.group(1))))
            cur = None
    if cur is not None:
        silences.append((cur, total))

    segs: List[Tuple[float, float]] = []
    cursor = 0.0
    pad = 0.07
    for s, e in silences:
        if s > cursor + 0.06:
            segs.append((max(0.0, cursor - pad), min(total, s + pad)))
        cursor = e
    if total > cursor + 0.06:
        segs.append((max(0.0, cursor - pad), total))
    return segs


def polish_segment_to_mp3(ffmpeg_bin: str, wav_path: Path, start: Optional[float], end: Optional[float],
                          out_mp3: Path, speed: float = DEFAULT_SPEED, bitrate: str = "64k") -> float:
    safe_speed = min(1.35, max(0.90, float(speed)))
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_mp3 = out_mp3.parent / f"{out_mp3.stem}.tmp.mp3"

    trim = f"[0:a]atrim=start={start:.3f}:end={end:.3f},asetpts=PTS-STARTPTS" if (start is not None and end is not None) else "[0:a]asetpts=PTS-STARTPTS"
    # Trim any stray internal long pause inside a single clip cleanly
    polish = (
        f"{trim},atempo={safe_speed:.3f},highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=2.2,"
        f"acompressor=threshold=-18dB:ratio=2.5:attack=15:release=120,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9[out]"
    )
    basic = f"{trim},atempo={safe_speed:.3f},loudnorm=I=-14:TP=-1.0:LRA=9[out]"

    try:
        for expr in (polish, basic):
            res = subprocess.run(
                [ffmpeg_bin, "-y", "-i", str(wav_path), "-filter_complex", expr,
                 "-map", "[out]", "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", bitrate,
                 "-loglevel", "error", str(tmp_mp3)],
                capture_output=True, text=True, encoding="utf-8", errors="replace"
            )
            if res.returncode == 0 and tmp_mp3.exists() and tmp_mp3.stat().st_size > 0:
                for _att in range(6):
                    try:
                        tmp_mp3.replace(out_mp3)
                        break
                    except PermissionError:
                        if _att == 5:
                            raise
                        time.sleep(0.45)
                return get_duration_sec(ffmpeg_bin, out_mp3)
        raise RuntimeError(f"ffmpeg polish failed: {res.stderr[-300:]}")
    finally:
        tmp_mp3.unlink(missing_ok=True)


def extract_audio_bytes(response) -> Tuple[bytes, str]:
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        parts = getattr(content, "parts", None) or []
        for part in parts:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                data = inline.data
                if isinstance(data, str):
                    data = base64.b64decode(data)
                mime = getattr(inline, "mime_type", None) or "audio/pcm"
                return data, mime
    raise RuntimeError("No audio inline_data returned.")


def write_raw_to_wav(raw_bytes: bytes, mime: str, wav_path: Path) -> None:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    if "wav" in mime.lower() or raw_bytes[:4] == b"RIFF":
        wav_path.write_bytes(raw_bytes)
    else:
        rate_match = re.search(r"rate=(\d+)", mime)
        rate = int(rate_match.group(1)) if rate_match else 24000
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(rate)
            wf.writeframes(raw_bytes)


def make_gemini_client(api_key: str):
    from google import genai
    from google.genai import types
    os_ctx = ssl.create_default_context()
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(client_args={"verify": os_ctx}),
    )
    return client, types


def call_gemini_with_rotation(clients: List[Tuple[int, object, object]], models: List[str],
                              exhausted: Set[Tuple[int, str]], voice: str, prompt: str,
                              max_rounds: int = 2) -> Tuple[bytes, str, str, int]:
    """يدوّر تلقائيًا عبر كل النماذج على المفتاح الحالي ثم ينتقل فورًا للمفتاح التالي عند نفاد الحصة."""
    last_err = ""
    for rnd in range(1, max_rounds + 1):
        tried_any = False
        for key_idx, client, types_mod in clients:
            config = types_mod.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types_mod.SpeechConfig(
                    voice_config=types_mod.VoiceConfig(
                        prebuilt_voice_config=types_mod.PrebuiltVoiceConfig(voice_name=voice)
                    )
                ),
            )
            for model in models:
                if (key_idx, model) in exhausted:
                    continue
                tried_any = True
                try:
                    response = client.models.generate_content(
                        model=model, contents=prompt, config=config
                    )
                    raw, mime = extract_audio_bytes(response)
                    return raw, mime, model, key_idx
                except Exception as exc:
                    err_str = str(exc)
                    last_err = f"key#{key_idx}/{model}: {err_str[:180]}"
                    if "PerDay" in err_str or "per day" in err_str.lower():
                        exhausted.add((key_idx, model))
                        print(f"[حد يومي] key#{key_idx}/{model} استُنفد — انتقال فوري للتالي...")
                        continue
                    if any(s in err_str for s in ("429", "503", "UNAVAILABLE", "RESOURCE_EXHAUSTED", "timeout")):
                        print(f"[تدوير مؤقت] key#{key_idx}/{model} (429/503) — تجربة النموذج/المفتاح التالي...")
                        continue
                    print(f"[تخطي] {last_err}")
                    continue
        if not tried_any:
            break
        if rnd < max_rounds:
            print("[انتظار 12ث] قبل جولة ثانية عبر المفاتيح والنماذج المتاحة...")
            time.sleep(12.0)
    raise RuntimeError(f"ALL_KEYS_AND_MODELS_FAILED: {last_err}")


def segments_are_sane(segs: List[Tuple[float, float]], batch: List[Tuple[str, str]]) -> bool:
    if len(segs) != len(batch):
        return False
    for (s, e), (_, txt) in zip(segs, batch):
        dur = e - s
        clean = re.sub(r"[\s\u064B-\u065F.,!?؛:،ـ]+", "", txt or "")
        n = max(1, len(clean))
        min_allowed = max(0.16, n * 0.042)
        max_allowed = max(4.2, n * 0.24 + 2.6)
        if n >= 20:
            max_allowed = max(6.5, n * 0.28 + 3.2)
        if dur < min_allowed or dur > max_allowed:
            return False
    return True


def find_matching_split(ffmpeg_bin: str, wav_path: Path, batch: List[Tuple[str, str]]) -> Optional[List[Tuple[float, float]]]:
    """قفل أمان صارم: يقبل التقطيع فقط إذا طابق عدد المقاطع len(batch) بالضبط وبمدد منطقية."""
    for noise_db in (-34, -30, -38):
        for min_sil in (0.95, 0.80, 0.68, 0.56, 0.46, 0.38):
            segs = detect_speech_segments(ffmpeg_bin, wav_path, noise_db=noise_db, min_silence=min_sil)
            if segments_are_sane(segs, batch):
                return segs
    return None


def generate_batch_safe(clients: List[Tuple[int, object, object]], models: List[str], exhausted: Set[Tuple[int, str]],
                        ffmpeg_bin: str, voice: str, batch: List[Tuple[str, str]],
                        speed: float, manifest: dict, entries: dict, stats: dict, eye_texts: Dict[str, str]) -> None:
    if not batch:
        return

    def build_entry(key: str, spoken: str, model: str, rel: str, dur: float) -> dict:
        eye = eye_texts.get(key, spoken)
        rec = {
            "hash": text_hash(voice, model, speed, spoken),
            "file": rel,
            "text": eye,
            "voice": voice,
            "engine": f"gemini:{model}",
            "durationSec": round(dur, 2),
        }
        if spoken != eye:
            rec["say"] = spoken
        return rec

    tmp_wav = AUDIO_DIR / f"_tmp_{voice}_{len(batch)}_{int(time.time()*1000)}.wav"
    if len(batch) == 1:
        key, txt = batch[0]
        raw, mime, model, key_idx = call_gemini_with_rotation(clients, models, exhausted, voice, txt)
        try:
            write_raw_to_wav(raw, mime, tmp_wav)
            safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", key)
            out_mp3 = AUDIO_DIR / f"{safe_name}.mp3"
            dur = polish_segment_to_mp3(ffmpeg_bin, tmp_wav, None, None, out_mp3, speed=speed)
            rel = out_mp3.relative_to(ROOT).as_posix()
            entries[key] = build_entry(key, txt, model, rel, dur)
            save_manifest(manifest)
            stats["generated"] += 1
            print(f"  [فردي] {voice}/key#{key_idx}/{model} → {rel} ({dur:.2f}s)")
        finally:
            tmp_wav.unlink(missing_ok=True)
        time.sleep(0.4)
        return

    joined = "\n\n\n".join(txt.strip() for _, txt in batch)
    raw, mime, model, key_idx = call_gemini_with_rotation(clients, models, exhausted, voice, joined)
    matched_segs: Optional[List[Tuple[float, float]]] = None
    try:
        write_raw_to_wav(raw, mime, tmp_wav)
        matched_segs = find_matching_split(ffmpeg_bin, tmp_wav, batch)
        if matched_segs is not None:
            saved_now: List[str] = []
            for (key, txt), (s, e) in zip(batch, matched_segs):
                safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", key)
                out_mp3 = AUDIO_DIR / f"{safe_name}.mp3"
                dur = polish_segment_to_mp3(ffmpeg_bin, tmp_wav, s, e, out_mp3, speed=speed)
                rel = out_mp3.relative_to(ROOT).as_posix()
                entries[key] = build_entry(key, txt, model, rel, dur)
                saved_now.append(rel)
            save_manifest(manifest)
            stats["generated"] += len(batch)
            stats["batches_ok"] += 1
            print(f"  ✅ [دفعة {len(batch)}/{len(batch)}] {voice}/key#{key_idx}/{model} → حُفظت ({', '.join(Path(p).stem for p in saved_now[:3])}...)")
            time.sleep(0.5)
            return
    finally:
        tmp_wav.unlink(missing_ok=True)

    stats["splits"] += 1
    mid = len(batch) // 2
    print(f"  🛡️ [قفل الأمان] رفض دفعة {voice} ({len(batch)} مقاطع) لعدم تطابق العدد → تقسيم ({mid} + {len(batch)-mid})")
    generate_batch_safe(clients, models, exhausted, ffmpeg_bin, voice, batch[:mid], speed, manifest, entries, stats, eye_texts)
    generate_batch_safe(clients, models, exhausted, ffmpeg_bin, voice, batch[mid:], speed, manifest, entries, stats, eye_texts)


def load_phonemes_map() -> dict:
    pmap_path = DATA_DIR / "phonemes-map.json"
    if pmap_path.exists():
        try:
            return json.loads(pmap_path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"humanBase": {}, "aliases": {}, "sequences": {}}


def sync_human_en_overrides(manifest: dict, entries: dict, active_keys: Set[str], ffmpeg_bin: str) -> int:
    """Any file placed in audio/human/en/ automatically takes priority in manifest.json and is protected."""
    human_dir = AUDIO_DIR / "human" / "en"
    if not human_dir.exists():
        return 0
    pmap = load_phonemes_map()
    by_filename = {Path(meta.get("file", "")).name: key for key, meta in (pmap.get("humanBase") or {}).items()}
    key_by_safe = {re.sub(r"[^a-zA-Z0-9_-]+", "_", k): k for k in active_keys}
    synced = 0
    for fp in sorted(human_dir.glob("*.mp3")):
        if fp.name in by_filename:
            key = by_filename[fp.name]
        elif fp.stem in key_by_safe:
            key = key_by_safe[fp.stem]
        else:
            continue
        rel = fp.relative_to(ROOT).as_posix()
        cur = entries.get(key) or {}
        if str(cur.get("file", "")) == rel and str(cur.get("engine", "")).startswith("human:") and cur.get("protected"):
            continue
        dur = round(get_duration_sec(ffmpeg_bin, fp), 2)
        h = hashlib.sha256(fp.read_bytes()).hexdigest()[:20]
        hb_label = ((pmap.get("humanBase") or {}).get(key) or {}).get("label") or cur.get("text") or key
        entries[key] = {
            "hash": h,
            "file": rel,
            "text": hb_label,
            "voice": "Human-IPA" if fp.stem.startswith("ipa_vowel_") else "Human-Local",
            "engine": cur.get("engine") if str(cur.get("engine", "")).startswith("human:") else "human:local-override",
            "durationSec": dur,
            "protected": True,
        }
        synced += 1
    if synced:
        save_manifest(manifest)
    return synced


def main() -> int:
    parser = argparse.ArgumentParser(description="مولّد الصوت الرباعي الدفعي الآمن (Gemini TTS فقط)")
    parser.add_argument("--speed", type=float, default=DEFAULT_SPEED, help="السرعة (الافتراضي 1.04)")
    parser.add_argument("--batch-size", type=int, default=BATCH_SIZE, help="عدد المقاطع في الدفعة الواحدة (6–8)")
    parser.add_argument("--voice-only", default="", help="توليد صوت واحد فقط للاختبار (Orus/Puck/Achird/Charon)")
    parser.add_argument("--dry-run", action="store_true", help="عرض توزيع الأصوات دون استدعاء API")
    args = parser.parse_args()

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        print("❌ أداة ffmpeg غير متوفرة.")
        return 1

    items, eye_texts = collect_tts_items()
    manifest = load_manifest()
    entries = manifest.setdefault("entries", {})

    by_voice: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    skipped = 0
    human_skipped = 0
    for key, txt in items:
        # Exclude ALL engp.* keys from Gemini TTS (mapped to audio/human/en/ via data/phonemes-map.json)
        if key.startswith("engp."):
            human_skipped += 1
            continue
        existing = entries.get(key)
        if existing:
            eng = str(existing.get("engine", ""))
            rel_file = str(existing.get("file", ""))
            fp = ROOT / rel_file if rel_file else None
            # حماية الملفات البشرية الأصلية داخل audio/human/ من الكتابة فوقها أبدًا
            if (eng.startswith("human:") or rel_file.startswith("audio/human/")) and fp and fp.exists():
                skipped += 1
                continue
        voice = assign_voice(key, txt)
        if args.voice_only and voice != args.voice_only:
            continue
        if existing and str(existing.get("engine", "")).startswith("gemini:"):
            fp = ROOT / existing.get("file", "")
            spoken_existing = existing.get("say") or existing.get("text") or ""
            if fp.exists() and spoken_existing == txt:
                skipped += 1
                continue
            elif spoken_existing != txt and fp.exists() and not args.dry_run:
                fp.unlink(missing_ok=True)
                entries.pop(key, None)
        by_voice[voice].append((key, txt))

    total_pending = sum(len(v) for v in by_voice.values())
    print(f"الإجمالي المكتشف: {len(items)} | موجود مسبقًا (Gemini): {skipped} | مطلوب توليده: {total_pending}")
    for v in ("Orus", "Puck", "Achird", "Charon"):
        if by_voice.get(v):
            print(f"  - {v}: {len(by_voice[v])} مقطعًا (≈ {(len(by_voice[v]) + args.batch_size - 1) // args.batch_size} دفعات)")

    if args.dry_run:
        return 0
    if total_pending == 0:
        print("✅ كل المقاطع مولّدة بالفعل!")
        return 0

    api_keys = load_env_keys(ENV_PATH)
    if not api_keys:
        print("❌ لم يتم العثور على GEMINI_API_KEYS أو GEMINI_API_KEY صالح في D:\\ananas-lab\\.env")
        return 1

    print(f"عدد مفاتيح Gemini المتاحة للتدوير: {len(api_keys)}")
    clients: List[Tuple[int, object, object]] = []
    for idx, k in enumerate(api_keys, 1):
        c, tmod = make_gemini_client(k)
        clients.append((idx, c, tmod))

    exhausted: Set[Tuple[int, str]] = set()
    stats = {"generated": 0, "batches_ok": 0, "splits": 0}

    for voice in ("Orus", "Puck", "Achird", "Charon"):
        pending = by_voice.get(voice, [])
        if not pending:
            continue
        print(f"\n=== بدء صوت {voice} ({len(pending)} مقطعًا) ===")
        for i in range(0, len(pending), args.batch_size):
            batch = pending[i:i + args.batch_size]
            try:
                generate_batch_safe(
                    clients, GEMINI_MODELS, exhausted,
                    ffmpeg_bin, voice, batch, args.speed, manifest, entries, stats, eye_texts
                )
            except Exception as exc:
                print(f"\n[توقف آمن] تعذر إكمال دفعة {voice}: {exc}")
                print(f"إحصاءات حتى الآن: جديد={stats['generated']} • دفعات ناجحة={stats['batches_ok']} • تقسيمات أمان={stats['splits']}")
                save_manifest(manifest)
                return 2

    print(
        f"\n✅ اكتمل التوليد الآمن بنجاح! "
        f"جديد={stats['generated']} • دفعات متطابقة={stats['batches_ok']} • تقسيمات أمان={stats['splits']} • تم تخطيه={skipped}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
