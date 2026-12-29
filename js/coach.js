/**
 * اليد المتحركة الإرشادية (Coach Overlay) — مختبر البطل أناناس V9-D
 * - تحفظ حالة الفهم في localStorage تحت مفتاح مستقل تمامًا: "coach.v1" (دون لمس store.js أو ananas:v1).
 * - لا تختفي نهائيًا إلا بعد أن يضغط الطفل فعليًا على العنصر المستهدف.
 * - تنظّف نفسها فورًا عند hashchange.
 */
import { playAudioKey } from './audio.js';

const COACH_STORAGE_KEY = 'coach.v1';

const COACH_STEPS = {
  path: {
    text: 'اضغط هنا لتبدأ',
    audioKey: 'coach.path',
    events: ['click']
  },
  blend: {
    text: 'اسحب إصبعك هنا لدمج الأصوات',
    audioKey: 'coach.blend',
    events: ['pointerdown', 'click', 'keydown']
  },
  listen: {
    text: 'اضغط للاستماع ثم اختر',
    audioKey: 'coach.listen',
    events: ['click']
  }
};

let activeOverlay = null;
let activeCleanup = null;
let activeAudioPlayed = new Set();

function loadCoachState() {
  try {
    const raw = localStorage.getItem(COACH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveCoachDone(stepId) {
  const st = loadCoachState();
  st[stepId] = true;
  try {
    localStorage.setItem(COACH_STORAGE_KEY, JSON.stringify(st));
  } catch {
    // Ignore storage quota errors
  }
}

export function isCoachStepDone(stepId) {
  return Boolean(loadCoachState()[stepId]);
}

export function clearCoach() {
  if (typeof activeCleanup === 'function') {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
  if (activeOverlay) {
    activeOverlay.remove();
    activeOverlay = null;
  }
}

/**
 * يعرض اليد المتحركة وفقاعة التوجيه فوق العنصر المستهدف ولا يُخفيها نهائيًا إلا بعد تفاعل الطفل الفعلي معه.
 */
export function showCoach(stepId, targetSelectorOrEl) {
  const cfg = COACH_STEPS[stepId];
  if (!cfg || isCoachStepDone(stepId)) return false;

  const targetEl = typeof targetSelectorOrEl === 'string'
    ? document.querySelector(targetSelectorOrEl)
    : targetSelectorOrEl;
  if (!targetEl || !document.body.contains(targetEl)) return false;

  clearCoach();

  const overlay = document.createElement('div');
  overlay.className = 'coach-overlay';
  overlay.dataset.coachStep = stepId;
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML = `
    <div class="coach-hand" aria-hidden="true">👆</div>
    <div class="coach-bubble" dir="rtl">${cfg.text}</div>
  `;
  document.body.appendChild(overlay);
  activeOverlay = overlay;

  let rafId = null;
  const position = () => {
    if (!activeOverlay || !document.body.contains(targetEl)) {
      clearCoach();
      return;
    }
    const r = targetEl.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      overlay.style.opacity = '0';
      return;
    }
    overlay.style.opacity = '1';
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const centerX = r.left + r.width / 2;
    const clampedX = Math.max(84, Math.min(vw - 84, centerX));
    // إذا كان العنصر قريبًا من أسفل الشاشة ضع الفقاعة فوقه
    const placeBelow = r.bottom + 88 < vh;
    overlay.classList.toggle('is-above', !placeBelow);
    overlay.style.left = `${clampedX}px`;
    overlay.style.top = placeBelow ? `${Math.max(76, r.bottom + 4)}px` : `${Math.max(84, r.top - 8)}px`;
  };

  const schedulePos = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(position);
  };

  // تشغيل الصوت التوجيهي مرة واحدة في الجلسة لكل خطوة (إن لم يكن مقيدًا بالمتصفح)
  if (cfg.audioKey && !activeAudioPlayed.has(stepId)) {
    activeAudioPlayed.add(stepId);
    setTimeout(() => {
      if (activeOverlay === overlay) {
        playAudioKey(cfg.audioKey, { silentPop: true }).catch(() => {});
      }
    }, 350);
  }

  overlay.addEventListener('click', (e) => {
    e.stopPropagation();
    if (cfg.audioKey) playAudioKey(cfg.audioKey, { silentPop: true }).catch(() => {});
  });

  const handleTargetInteract = () => {
    saveCoachDone(stepId);
    clearCoach();
  };

  cfg.events.forEach((ev) => targetEl.addEventListener(ev, handleTargetInteract, { once: true, capture: true }));
  window.addEventListener('scroll', schedulePos, { passive: true });
  window.addEventListener('resize', schedulePos, { passive: true });
  window.addEventListener('hashchange', clearCoach, { once: true });

  activeCleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    cfg.events.forEach((ev) => targetEl.removeEventListener(ev, handleTargetInteract, { capture: true }));
    window.removeEventListener('scroll', schedulePos);
    window.removeEventListener('resize', schedulePos);
    window.removeEventListener('hashchange', clearCoach);
  };

  position();
  return true;
}

window.addEventListener('hashchange', clearCoach);
