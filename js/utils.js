/**
 * أدوات مساعدة عامة — مختبر البطل أناناس V8
 * جميع الأرقام في الرياضيات تُعرض بالأرقام العربية (٠-٩)
 */

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toAr(val) {
  return String(val ?? '').replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}

export function arToEnDigits(str) {
  return String(str ?? '').replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

/**
 * تنسيق التاريخ المحلي بصيغة YYYY-MM-DD (دون استخدام toISOString لتفادي فرق التوقيت UTC)
 */
export function localDateStr(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function localDateTimeStr(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${localDateStr(dt)} ${hh}:${mm}:${ss}`;
}

export function addLocalDays(dateStr, days) {
  const parts = String(dateStr || localDateStr()).split('-').map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  dt.setDate(dt.getDate() + Number(days || 0));
  return localDateStr(dt);
}

export function diffLocalDays(fromDateStr, toDateStr = localDateStr()) {
  if (!fromDateStr) return 0;
  const a = String(fromDateStr).slice(0, 10).split('-').map(Number);
  const b = String(toDateStr).slice(0, 10).split('-').map(Number);
  if (a.length < 3 || b.length < 3) return 0;
  const dtA = new Date(a[0], a[1] - 1, a[2]);
  const dtB = new Date(b[0], b[1] - 1, b[2]);
  return Math.round((dtB.getTime() - dtA.getTime()) / 86400000);
}

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(msg, duration = 3200) {
  const el = document.getElementById('toastBar');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.style.display = 'none';
  }, duration);
}

export function burstConfetti(count = 26) {
  const layer = document.getElementById('confettiLayer');
  if (!layer) return;
  const colors = ['#14b8a6', '#f59e0b', '#38bdf8', '#22c55e', '#a855f7', '#fb7185'];
  for (let i = 0; i < count; i += 1) {
    const p = document.createElement('span');
    p.className = 'confetti-piece';
    p.style.left = `${Math.random() * 100}vw`;
    p.style.top = '-12px';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.25}s`;
    layer.appendChild(p);
    setTimeout(() => p.remove(), 1500);
  }
}

/** أيقونات SVG معبّرة وواضحة للطفل (بدون أي صور أو رسوم لنساء) */
export const ICONS = {
  home: `<svg class="tab-svg" viewBox="0 0 64 64"><path d="M10 30 L32 10 L54 30 V54 H10 Z" fill="#fef3c7" stroke="#b45309" stroke-width="3" stroke-linejoin="round"/><rect x="25" y="36" width="14" height="18" rx="3" fill="#0f766e"/><path d="M6 31 L32 8 L58 31" fill="none" stroke="#d97706" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  religion: `<svg class="tab-svg" viewBox="0 0 64 64"><path d="M14 52 V32 Q32 12 50 32 V52 Z" fill="#10b981" stroke="#065f46" stroke-width="2.5"/><path d="M32 6 A12 12 0 1 0 42 18 A9 9 0 1 1 32 6 Z" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/><rect x="26" y="38" width="12" height="14" rx="6" fill="#fef3c7"/></svg>`,
  arabic: `<svg class="tab-svg" viewBox="0 0 64 64"><rect x="10" y="12" width="21" height="40" rx="4" fill="#fef3c7" stroke="#b45309" stroke-width="2.5"/><rect x="33" y="12" width="21" height="40" rx="4" fill="#fde68a" stroke="#b45309" stroke-width="2.5"/><path d="M16 24 H25 M16 32 H25 M39 24 H48 M39 32 H48" stroke="#92400e" stroke-width="3" stroke-linecap="round"/></svg>`,
  math: `<svg class="tab-svg" viewBox="0 0 64 64"><rect x="10" y="10" width="44" height="44" rx="10" fill="#e0f2fe" stroke="#0284c7" stroke-width="3"/><circle cx="24" cy="24" r="5" fill="#0284c7"/><circle cx="40" cy="24" r="5" fill="#f59e0b"/><circle cx="24" cy="40" r="5" fill="#f59e0b"/><circle cx="40" cy="40" r="5" fill="#0284c7"/></svg>`,
  english: `<svg class="tab-svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="#e9d5ff" stroke="#7c3aed" stroke-width="3"/><ellipse cx="32" cy="32" rx="10" ry="22" fill="none" stroke="#7c3aed" stroke-width="2.5"/><path d="M12 24 H52 M12 40 H52" stroke="#7c3aed" stroke-width="2.5"/></svg>`,
  discover: `<svg class="tab-svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="#dcfce7" stroke="#15803d" stroke-width="3"/><path d="M32 16 L38 32 L32 48 L26 32 Z" fill="#f59e0b" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/><circle cx="32" cy="32" r="3" fill="#fff"/></svg>`,
  foundation: `<svg class="tab-svg" viewBox="0 0 64 64"><path d="M18 54 V10 M46 54 V10" stroke="#ea580c" stroke-width="5" stroke-linecap="round"/><path d="M18 46 H46 M18 34 H46 M18 22 H46" stroke="#fb923c" stroke-width="5" stroke-linecap="round"/></svg>`,
  report: `<svg class="tab-svg" viewBox="0 0 64 64"><path d="M18 12 H46 L42 32 Q32 42 22 32 Z" fill="#fbbf24" stroke="#b45309" stroke-width="2.5"/><rect x="28" y="38" width="8" height="10" fill="#f59e0b"/><rect x="20" y="48" width="24" height="6" rx="3" fill="#b45309"/></svg>`,
  mosque: `<svg viewBox="0 0 64 64" width="44" height="44"><path d="M12 54 V34 Q32 14 52 34 V54 Z" fill="#10b981" stroke="#065f46" stroke-width="2.5"/><rect x="6" y="24" width="8" height="30" rx="2" fill="#059669"/><rect x="50" y="24" width="8" height="30" rx="2" fill="#059669"/><path d="M27 54 V42 Q32 36 37 42 V54 Z" fill="#fef3c7"/></svg>`,
  star: `<svg viewBox="0 0 36 36" width="24" height="24"><path d="M18 3 L22.6 12.4 L33 13.9 L25.5 21.2 L27.3 31.6 L18 26.7 L8.7 31.6 L10.5 21.2 L3 13.9 L13.4 12.4 Z" fill="#fbbf24" stroke="#b45309" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  speaker: `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor"/><path d="M16 9 Q19 12 16 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18.5 6.5 Q23 12 18.5 17.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  ladder: `<svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 21 V3 M17 21 V3 M7 17 H17 M7 12 H17 M7 7 H17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  dice: `<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>`,
  pineapple: `<svg viewBox="0 0 64 64" width="32" height="32"><path d="M32 6 L26 20 L38 20 Z" fill="#16a34a"/><ellipse cx="32" cy="40" rx="16" ry="18" fill="#fbbf24" stroke="#b45309" stroke-width="2.5"/><circle cx="26" cy="38" r="2.5" fill="#1e293b"/><circle cx="38" cy="38" r="2.5" fill="#1e293b"/><path d="M26 46 Q32 51 38 46" fill="none" stroke="#92400e" stroke-width="2.5" stroke-linecap="round"/></svg>`
};

export function renderSpeakBtn(audioKey, label = 'استمع', extraClass = '') {
  if (!audioKey) return '';
  return `<button class="mini-spk ${extraClass}" type="button" data-audio-key="${escHtml(audioKey)}" aria-label="${escHtml(label)}" title="${escHtml(label)}">🔊</button>`;
}

export function renderLabeledSpeakBtn(audioKey, text, cls = 'btn btn-blue btn-sm') {
  if (!audioKey) return '';
  return `<button class="${cls}" type="button" data-audio-key="${escHtml(audioKey)}">🔊 ${escHtml(text)}</button>`;
}
