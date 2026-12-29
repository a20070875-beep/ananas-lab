/**
 * محرك الصوت والـ SFX — مختبر البطل أناناس V9-D
 * - ممنوع الموسيقى الخلفية تمامًا (مؤثرات Web Audio بسيطة ونطق صوتي مسجل فقط).
 * - ممنوع Web Speech API نهائيًا.
 * - ممنوع توليد أو نطق أي آية قرآنية بصوت آلي (تلاوة يدوية عبر audioPath فقط).
 * - يدعم كسر كاش GitHub Pages عبر ?v=<hash> لكل ملف MP3 من audio/manifest.json.
 * - يدعم فتح قفل الصوت على الموبايل (Android/iOS) عبر unlockAudio().
 * - يُرجِع playAudioKey(key) وعدًا (Promise) يُحل فعليًا عند انتهاء التشغيل (onended/onerror/timeout)
 *   لدعم تظليل الجملة كلمةً بكلمة داخل readSentence مع الإبقاء على عنصر <audio> واحد مشترك لـ iOS Safari.
 */
import { showToast } from './utils.js';

const ASSET_VER = '9d';

let sfxEnabled = true;
let audioUnlocked = false;
let audioCtx = null;
let sharedPlayer = null;
let sequenceToken = 0;
let activeResolve = null;
let manifestCache = null;
let phonemesMapCache = null;

function getSharedPlayer() {
  if (!sharedPlayer) {
    sharedPlayer = new Audio();
    sharedPlayer.preload = 'auto';
  }
  return sharedPlayer;
}

function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** يفتح قفل الصوت على iOS/Android عند أول ضغطة (مثل زر «يلا نبدأ 🚀») */
export function unlockAudio() {
  try {
    const ctx = getAudioCtx();
    if (ctx) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    }
    const p = getSharedPlayer();
    if (p && p.paused && !p.currentSrc) {
      p.muted = true;
      p.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      p.play().then(() => { p.pause(); p.muted = false; }).catch(() => { p.muted = false; });
    }
    audioUnlocked = true;
    playPop();
  } catch {
    audioUnlocked = true;
  }
}

export function isAudioUnlocked() {
  return audioUnlocked;
}

export function isSfxEnabled() {
  return sfxEnabled;
}

export function toggleSFX() {
  sfxEnabled = !sfxEnabled;
  if (sfxEnabled) playPop();
  return sfxEnabled;
}

function tone(freq, startOffset, duration, gainPeak = 0.08, type = 'sine') {
  if (!sfxEnabled) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration + 0.02);
  } catch {
    // Ignore silently
  }
}

export function playPop() { tone(520, 0, 0.09, 0.06, 'triangle'); }
export function playChime() { tone(587.33, 0, 0.14, 0.07, 'sine'); tone(880, 0.09, 0.22, 0.08, 'sine'); }
export function playFanfare() {
  tone(523.25, 0, 0.14, 0.08, 'triangle');
  tone(659.25, 0.11, 0.14, 0.08, 'triangle');
  tone(783.99, 0.22, 0.16, 0.08, 'triangle');
  tone(1046.5, 0.34, 0.34, 0.09, 'triangle');
}
export function playBoop() { tone(220, 0, 0.16, 0.07, 'sawtooth'); }

export function stopAudio() {
  sequenceToken += 1;
  if (typeof activeResolve === 'function') {
    const fn = activeResolve;
    activeResolve = null;
    fn(false);
  }
  if (sharedPlayer) {
    try {
      sharedPlayer.onended = null;
      sharedPlayer.onerror = null;
      sharedPlayer.pause();
      sharedPlayer.currentTime = 0;
    } catch {
      // Ignore
    }
  }
}

export async function loadAudioManifest() {
  if (manifestCache !== null) return manifestCache;
  try {
    const res = await fetch(`audio/manifest.json?v=${ASSET_VER}`, { cache: 'no-store' });
    if (res.ok) {
      manifestCache = await res.json();
    } else {
      manifestCache = { entries: {} };
    }
  } catch {
    manifestCache = { entries: {} };
  }
  return manifestCache;
}

export async function loadPhonemesMap() {
  if (phonemesMapCache !== null) return phonemesMapCache;
  try {
    const res = await fetch(`data/phonemes-map.json?v=${ASSET_VER}`, { cache: 'no-store' });
    if (res.ok) {
      phonemesMapCache = await res.json();
    } else {
      phonemesMapCache = { humanBase: {}, aliases: {}, sequences: {} };
    }
  } catch {
    phonemesMapCache = { humanBase: {}, aliases: {}, sequences: {} };
  }
  return phonemesMapCache;
}

function expandAudioKeys(rawKeys, pmap, depth = 0) {
  if (depth > 4) return [];
  const aliases = pmap?.aliases || {};
  const sequences = pmap?.sequences || {};
  const out = [];
  for (const key of rawKeys) {
    if (!key) continue;
    if (Array.isArray(sequences[key])) {
      out.push(...expandAudioKeys(sequences[key], pmap, depth + 1));
    } else if (aliases[key]) {
      out.push(...expandAudioKeys([aliases[key]], pmap, depth + 1));
    } else {
      out.push(key);
    }
  }
  return out;
}

function resolveKeyToSrc(key, manifest, pmap) {
  const entries = manifest?.entries || {};
  const meta = entries[key];
  if (meta?.file) {
    return meta.hash ? `${meta.file}?v=${encodeURIComponent(meta.hash)}` : `${meta.file}?v=${ASSET_VER}`;
  }
  const hb = pmap?.humanBase?.[key];
  if (hb?.file) return `${hb.file}?v=${ASSET_VER}`;
  return `audio/${String(key).replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp3?v=${ASSET_VER}`;
}

function showTapToPlayFallback(audioKey) {
  const bar = document.getElementById('toastBar');
  if (!bar) return;
  bar.innerHTML = `🔊 اضغط هنا لتشغيل الصوت <button type="button" id="retryPlayAudioBtn" style="margin-inline-start:8px; background:#f59e0b; color:#fff; border:none; border-radius:999px; padding:4px 12px; font-weight:900; cursor:pointer;">اسمع 🔊</button>`;
  bar.style.display = 'block';
  bar.querySelector('#retryPlayAudioBtn')?.addEventListener('click', () => {
    unlockAudio();
    playAudioKey(audioKey);
  }, { once: true });
}

function playSingleSrc(player, src, { myToken, timeoutMs = 4500, onMissing } = {}) {
  return new Promise((resolve) => {
    if (myToken !== sequenceToken) {
      resolve(false);
      return;
    }
    let done = false;
    let safety = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      if (safety) clearTimeout(safety);
      if (activeResolve === finish) activeResolve = null;
      if (player.onended === onEnded) player.onended = null;
      if (player.onerror === onError) player.onerror = null;
      resolve(Boolean(ok));
    };
    const onEnded = () => finish(true);
    const onError = () => {
      if (typeof onMissing === 'function') onMissing();
      finish(false);
    };

    activeResolve = finish;
    safety = setTimeout(() => finish(false), timeoutMs);

    player.muted = false;
    player.onended = onEnded;
    player.onerror = onError;
    player.src = src;
    try { player.currentTime = 0; } catch { /* ignore */ }

    const playPromise = player.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        finish(false);
        if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
          if (err.name === 'NotAllowedError' && typeof onMissing === 'function') onMissing('blocked');
        }
      });
    }
  });
}

/**
 * يشغّل مفتاحًا صوتيًا واحدًا (أو متسلسلًا إن كان sequence) عبر عنصر <audio> مشترك.
 * يُرجِع Promise<boolean> يُحل دائمًا عند انتهاء التشغيل (onended / onerror / timeout / stopAudio).
 */
export async function playAudioKey(audioKey, { examMode = false, silentToast = false, silentPop = false, timeoutMs = 4500, keepSequence = false } = {}) {
  const quiet = silentToast || silentPop;
  if (!audioKey) return false;
  if (String(audioKey).startsWith('quran.')) {
    showToast('📖 هذه سورة قرآنية — شغّل التلاوة اليدوية من مشغّل السورة.');
    return false;
  }
  if (!quiet) playPop();
  if (!keepSequence) stopAudio();

  const myToken = sequenceToken;
  const [manifest, pmap] = await Promise.all([loadAudioManifest(), loadPhonemesMap()]);
  if (myToken !== sequenceToken) return false;

  const expanded = expandAudioKeys([audioKey], pmap);
  if (expanded.length > 1) {
    return playAudioSequence(expanded, { gapMs: 140, examMode, silentToast: quiet, keepSequence });
  }
  const resolvedKey = expanded[0] || audioKey;
  const src = resolveKeyToSrc(resolvedKey, manifest, pmap);
  const player = getSharedPlayer();

  const ok = await playSingleSrc(player, src, {
    myToken,
    timeoutMs,
    onMissing: (reason) => {
      if (quiet || myToken !== sequenceToken) return;
      if (reason === 'blocked') {
        showTapToPlayFallback(audioKey);
      } else {
        showToast('🎙️ ملف الصوت غير موجود بعد.');
      }
    }
  });

  if (ok && myToken === sequenceToken && examMode && !quiet) {
    showToast('📝 استمع جيدًا ثم حاول القراءة بنفسك!');
  }
  return ok;
}

/** يشغّل سلسلة مفاتيح صوتية متتابعة بفاصل زمني واضح عبر عنصر <audio> واحد مشترك (متوافق مع iOS Safari). */
export async function playAudioSequence(audioKeys, { gapMs = 350, examMode = false, silentToast = false, keepSequence = false } = {}) {
  const raw = Array.isArray(audioKeys) ? audioKeys.filter(Boolean) : [];
  if (!raw.length) return false;
  if (raw.some((k) => String(k).startsWith('quran.'))) {
    showToast('📖 هذه سورة قرآنية — شغّل التلاوة اليدوية من مشغّل السورة.');
    return false;
  }
  if (!silentToast) playPop();
  if (!keepSequence) stopAudio();
  const myToken = sequenceToken;
  const [manifest, pmap] = await Promise.all([loadAudioManifest(), loadPhonemesMap()]);
  if (myToken !== sequenceToken) return false;

  const keys = expandAudioKeys(raw, pmap);
  const player = getSharedPlayer();

  for (let i = 0; i < keys.length; i += 1) {
    if (myToken !== sequenceToken) return false;
    const key = keys[i];
    const src = resolveKeyToSrc(key, manifest, pmap);
    await playSingleSrc(player, src, {
      myToken,
      timeoutMs: 4500,
      onMissing: (reason) => {
        if (!silentToast && reason === 'blocked') showTapToPlayFallback(key);
      }
    });
    if (myToken !== sequenceToken) return false;
    if (i < keys.length - 1 && gapMs > 0) {
      await new Promise((r) => setTimeout(r, gapMs));
    }
  }
  if (myToken === sequenceToken && examMode && !silentToast) {
    showToast('📝 استمع للأصوات وادمجها بنفسك!');
  }
  return true;
}

/** يقرأ جملة كلمةً بكلمة مع استدعاء onWord(index) لتظليل كل كلمة أثناء نطقها بالتتابع. */
export async function readSentence(words, { onWord, gapMs = 150, examMode = false } = {}) {
  const list = Array.isArray(words) ? words : [];
  if (!list.length) return false;
  stopAudio();
  const myToken = sequenceToken;

  for (let i = 0; i < list.length; i += 1) {
    if (myToken !== sequenceToken) {
      if (typeof onWord === 'function') onWord(-1);
      return false;
    }
    if (typeof onWord === 'function') onWord(i);
    const w = list[i];
    const key = typeof w === 'string' ? w : w?.audioKey;
    if (key) {
      await playAudioKey(key, { examMode, silentToast: true, keepSequence: true, timeoutMs: 2800 });
    } else {
      await new Promise((r) => setTimeout(r, 420));
    }
    if (myToken !== sequenceToken) {
      if (typeof onWord === 'function') onWord(-1);
      return false;
    }
    if (i < list.length - 1 && gapMs > 0) {
      await new Promise((r) => setTimeout(r, gapMs));
    }
  }

  if (typeof onWord === 'function') onWord(-1);
  return true;
}
