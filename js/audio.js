/**
 * محرك الصوت والـ SFX — مختبر البطل أناناس V8
 * - ممنوع الموسيقى الخلفية تمامًا (مؤثرات Web Audio بسيطة ونطق صوتي مسجل فقط).
 * - ممنوع Web Speech API نهائيًا.
 * - ممنوع توليد أو نطق أي آية قرآنية بصوت آلي (تلاوة يدوية عبر audioPath فقط).
 * - يدعم كسر كاش GitHub Pages عبر ?v=<hash> لكل ملف MP3 من audio/manifest.json.
 * - يدعم فتح قفل الصوت على الموبايل (Android/iOS) عبر unlockAudio().
 */
import { showToast } from './utils.js';

let sfxEnabled = true;
let audioUnlocked = false;
let audioCtx = null;
let sharedPlayer = null;
let sequenceToken = 0;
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
    // Also prime the single shared <audio> element on user gesture for iOS Safari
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
  if (sharedPlayer) {
    try {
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
    const res = await fetch(`audio/manifest.json?v=9c2`, { cache: 'no-store' });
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
    const res = await fetch(`data/phonemes-map.json?v=9c2`, { cache: 'no-store' });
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
    return meta.hash ? `${meta.file}?v=${encodeURIComponent(meta.hash)}` : `${meta.file}?v=9c2`;
  }
  const hb = pmap?.humanBase?.[key];
  if (hb?.file) return `${hb.file}?v=9c2`;
  return `audio/${String(key).replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp3?v=9c2`;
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

export async function playAudioKey(audioKey, { examMode = false } = {}) {
  if (!audioKey) return;
  if (String(audioKey).startsWith('quran.')) {
    showToast('📖 هذه سورة قرآنية — شغّل التلاوة اليدوية من مشغّل السورة.');
    return;
  }
  playPop();
  stopAudio();

  const [manifest, pmap] = await Promise.all([loadAudioManifest(), loadPhonemesMap()]);
  const expanded = expandAudioKeys([audioKey], pmap);
  if (expanded.length > 1) {
    return playAudioSequence(expanded, { gapMs: 140, examMode });
  }
  const resolvedKey = expanded[0] || audioKey;
  const src = resolveKeyToSrc(resolvedKey, manifest, pmap);
  const myToken = sequenceToken;

  try {
    const player = getSharedPlayer();
    player.muted = false;
    player.src = src;
    player.onended = () => {
      if (myToken === sequenceToken) player.onended = null;
    };
    player.onerror = () => {
      if (myToken === sequenceToken) {
        player.onerror = null;
        showToast('🎙️ ملف الصوت غير موجود بعد.');
      }
    };
    await player.play();
    if (examMode) {
      showToast('📝 استمع جيدًا ثم حاول القراءة بنفسك!');
    }
  } catch (err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
      showTapToPlayFallback(audioKey);
    } else {
      showToast('🎙️ اضغط زر الصوت مرة أخرى للتشغيل.');
    }
  }
}

/** يشغّل سلسلة مفاتيح صوتية متتابعة بفاصل زمني واضح عبر عنصر <audio> واحد مشترك (متوافق مع iOS Safari). */
export async function playAudioSequence(audioKeys, { gapMs = 350, examMode = false } = {}) {
  const raw = Array.isArray(audioKeys) ? audioKeys.filter(Boolean) : [];
  if (!raw.length) return;
  if (raw.some((k) => String(k).startsWith('quran.'))) {
    showToast('📖 هذه سورة قرآنية — شغّل التلاوة اليدوية من مشغّل السورة.');
    return;
  }
  playPop();
  stopAudio();
  const myToken = sequenceToken;
  const [manifest, pmap] = await Promise.all([loadAudioManifest(), loadPhonemesMap()]);
  const keys = expandAudioKeys(raw, pmap);
  const player = getSharedPlayer();
  player.muted = false;

  for (let i = 0; i < keys.length; i += 1) {
    if (myToken !== sequenceToken) return;
    const key = keys[i];
    const src = resolveKeyToSrc(key, manifest, pmap);
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          player.onended = null;
          player.onerror = null;
          resolve();
        }
      };
      const safety = setTimeout(finish, 4500);
      player.onended = () => { clearTimeout(safety); finish(); };
      player.onerror = () => { clearTimeout(safety); finish(); };
      player.src = src;
      player.currentTime = 0;
      const playPromise = player.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          clearTimeout(safety);
          if (err && err.name === 'NotAllowedError') {
            showTapToPlayFallback(key);
          }
          finish();
        });
      }
    });
    if (myToken !== sequenceToken) return;
    if (i < keys.length - 1 && gapMs > 0) {
      await new Promise((r) => setTimeout(r, gapMs));
    }
  }
  if (myToken === sequenceToken && examMode) {
    showToast('📝 استمع للأصوات وادمجها بنفسك!');
  }
}
