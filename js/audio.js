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
let currentPlayer = null;
let manifestCache = null;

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
  if (currentPlayer) {
    try {
      currentPlayer.pause();
      currentPlayer.currentTime = 0;
    } catch {
      // Ignore
    }
    currentPlayer = null;
  }
}

export async function loadAudioManifest() {
  if (manifestCache !== null) return manifestCache;
  try {
    const res = await fetch(`audio/manifest.json?v=8`, { cache: 'no-store' });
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

  const manifest = await loadAudioManifest();
  const entries = manifest.entries || {};
  const meta = entries[audioKey];
  const basePath = meta?.file || `audio/${String(audioKey).replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp3`;
  const src = meta?.hash ? `${basePath}?v=${encodeURIComponent(meta.hash)}` : `${basePath}?v=8`;

  try {
    const player = new Audio(src);
    currentPlayer = player;
    player.addEventListener('ended', () => {
      if (currentPlayer === player) currentPlayer = null;
    }, { once: true });
    player.addEventListener('error', () => {
      if (currentPlayer === player) currentPlayer = null;
      showToast('🎙️ ملف الصوت غير موجود بعد.');
    }, { once: true });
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
