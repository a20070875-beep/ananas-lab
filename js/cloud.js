/**
 * محرك المزامنة السحابية المحصّن — معزول تحت "ananas:v1" + Write-Only افتراضيًا + طابور أوفلاين مصفوفي
 * - لا يحتوي على أي رابط Google Apps Script أو مفتاح API أو رمز سري داخل الكود العام.
 * - لا يقبل ?cloud= إلا المطابق لنمط script.google.com الرسمي وبعد تأكيد ولي الأمر، ثم ينظف شريط العنوان.
 * - يعقّم جميع النصوص بشكل متكرر (recursive) ضد Formula Injection (= + - @ \t \r).
 * - لا يمسح الطابور عند الفشل أو استجابة غير ok (بدون no-cors أعمى).
 */
import { toAr, localDateStr, showToast, burstConfetti } from './utils.js';
import { playPop, playChime, playFanfare, playBoop } from './audio.js';
import {
  readRootStore, writeRootStore, getState, computeMetrics,
  mergeStateFromCloud, getOrCreateStudentId, makeEventId, isPlainObject
} from './store.js';

const FORMULA_PREFIX_RE = /^[\s\t\r]*[=+\-@]/;
const ALLOWED_CLOUD_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

export function isValidCloudUrl(url) {
  return ALLOWED_CLOUD_URL_RE.test(String(url || '').trim());
}

/**
 * تعقيم صارم ضد Formula Injection في Google Sheets
 */
export function sanitizeSheetValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  if (FORMULA_PREFIX_RE.test(s) || /^[\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

/**
 * تعقيم متكرر (Recursive) على كل القيم النصية داخل الكائنات والمصفوفات
 */
export function sanitizeDeep(val) {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') return sanitizeSheetValue(val);
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (Array.isArray(val)) return val.map((item) => sanitizeDeep(item));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = sanitizeDeep(v);
    }
    return out;
  }
  return val;
}

let cloudConfig = {
  url: '',
  cloudToken: '', // Optional local-only secret to enable action=load; empty => Write-Only mode
  studentName: 'أنس (أناناس)',
  sessionTitle: 'التقدم الشامل V9-A — الصف الثالث الابتدائي',
  autoSave: true
};

let cloudStatus = 'unlinked'; // unlinked | synced | saving | offline
let cloudHistory = [];
let autoSaveTimer = null;
let flushingQueue = false;
let onChangeCallback = null;

export function setCloudChangeListener(fn) {
  onChangeCallback = fn;
}

function notifyChange() {
  updateCloudPillUI();
  if (typeof onChangeCallback === 'function') onChangeCallback();
}

export function getCloudConfig() {
  return cloudConfig;
}

export function getCloudHistory() {
  return cloudHistory;
}

function getQueueFromStore() {
  const root = readRootStore();
  const q = root.cloud?.queue;
  return Array.isArray(q) ? q : (q ? [q] : []);
}

function saveCloudSection(patch = {}) {
  const root = readRootStore();
  const prevCloud = isPlainObject(root.cloud) ? root.cloud : { config: null, queue: [], history: [] };
  root.cloud = {
    config: cloudConfig,
    queue: Array.isArray(prevCloud.queue) ? prevCloud.queue : [],
    history: cloudHistory,
    ...patch
  };
  writeRootStore(root);
}

function enqueuePayload(payload) {
  const queue = getQueueFromStore();
  const evId = payload?.eventId;
  if (evId && queue.some((p) => p?.eventId === evId)) {
    return queue;
  }
  const next = [...queue, payload];
  // Cap queue reasonably at 50 entries so localStorage stays healthy
  const trimmed = next.length > 50 ? next.slice(next.length - 50) : next;
  saveCloudSection({ queue: trimmed });
  return trimmed;
}

function stripCloudParamsFromAddressBar() {
  try {
    if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
      const clean = `${window.location.pathname}${window.location.hash || ''}`;
      window.history.replaceState(null, '', clean);
    }
  } catch { /* ignore */ }
}

export function loadCloudConfig() {
  try {
    const root = readRootStore();
    const saved = isPlainObject(root.cloud?.config) ? root.cloud.config : {};
    cloudConfig = {
      url: isValidCloudUrl(saved.url) ? saved.url.trim() : '',
      cloudToken: typeof saved.cloudToken === 'string' ? saved.cloudToken : '',
      studentName: saved.studentName || 'أنس (أناناس)',
      sessionTitle: saved.sessionTitle || 'التقدم الشامل V9-A — الصف الثالث الابتدائي',
      autoSave: saved.autoSave !== undefined ? Boolean(saved.autoSave) : true
    };
    cloudHistory = Array.isArray(root.cloud?.history) ? root.cloud.history : [];
  } catch {
    cloudHistory = [];
  }

  // Safely handle ?cloud= / ?sync= / ?student= shareable links
  try {
    const params = new URLSearchParams(window.location.search);
    const qCloud = params.get('cloud') || params.get('sync');
    const qStudent = params.get('student');
    if (qCloud || qStudent) {
      const candidateUrl = qCloud ? qCloud.trim() : '';
      if (candidateUrl && !isValidCloudUrl(candidateUrl)) {
        showToast('⚠️ رابط السحابة في العنوان غير صالح وتم تجاهله لحماية البيانات.');
      } else if (candidateUrl && candidateUrl !== cloudConfig.url) {
        const msg = cloudConfig.url
          ? `هل تريد استبدال رابط السحابة المحفوظ برابط Google Apps Script جديد؟\n\n${candidateUrl}`
          : `هل توافق على ربط الجهاز برابط Google Apps Script التالي؟\n\n${candidateUrl}`;
        const ok = typeof window.confirm === 'function' ? window.confirm(msg) : false;
        if (ok) {
          cloudConfig.url = candidateUrl;
          cloudConfig.cloudToken = ''; // Clear old token when switching to a different URL
          if (qStudent) cloudConfig.studentName = qStudent.trim();
          saveCloudSection({ config: cloudConfig });
          showToast('✅ تم ربط رابط السحابة الجديد (تم مسح الرمز السري القديم لحماية الخصوصية).');
        } else {
          showToast('تم الاحتفاظ بإعدادات السحابة الحالية.');
        }
      } else if (qStudent && !candidateUrl) {
        cloudConfig.studentName = qStudent.trim();
        saveCloudSection({ config: cloudConfig });
      }
      // ALWAYS strip query params from address bar after handling
      stripCloudParamsFromAddressBar();
    }
  } catch {
    // Ignore invalid URL search
  }

  cloudStatus = cloudConfig.url ? (navigator.onLine ? 'synced' : 'offline') : 'unlinked';
  updateCloudPillUI();
}

export function updateCloudPillUI() {
  const pill = document.getElementById('cloudPill');
  const sub = document.getElementById('heroStudentSub');
  if (sub) {
    sub.textContent = `البطل: ${cloudConfig.studentName} • الفيوم ٢٠٢٦ / ٢٠٢٧`;
  }
  if (!pill) return;
  pill.className = 'pill-btn cloud-pill';
  const pendingCount = getQueueFromStore().length;
  if (!cloudConfig.url) {
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">☁️</span><span>غير مربوط</span>';
  } else if (cloudStatus === 'saving') {
    pill.classList.add('saving');
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">⏳</span><span>جارٍ الحفظ...</span>';
  } else if (cloudStatus === 'offline' || pendingCount > 0) {
    pill.classList.add('offline');
    pill.innerHTML = `<span class="pill-ico" aria-hidden="true">📴</span><span>محلي${pendingCount ? ` (${toAr(pendingCount)})` : ''}</span>`;
  } else {
    pill.classList.add('synced');
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">🟢</span><span>متصل</span>';
  }
}

export function openCloudModal() {
  playPop();
  document.getElementById('cfgStudent').value = cloudConfig.studentName;
  document.getElementById('cfgSession').value = cloudConfig.sessionTitle;
  document.getElementById('cfgUrl').value = cloudConfig.url;
  const tokEl = document.getElementById('cfgToken');
  if (tokEl) tokEl.value = cloudConfig.cloudToken || '';
  document.getElementById('cfgAutoSave').checked = cloudConfig.autoSave;
  document.getElementById('cloudModalMsg').textContent = '';
  document.getElementById('cloudModal').classList.add('open');
}

export function closeCloudModal() {
  playPop();
  document.getElementById('cloudModal').classList.remove('open');
}

export function saveCloudConfigFromModal() {
  const rawUrl = document.getElementById('cfgUrl').value.trim();
  const msgEl = document.getElementById('cloudModalMsg');
  if (rawUrl && !isValidCloudUrl(rawUrl)) {
    playBoop();
    msgEl.textContent = '❌ رابط غير صالح! يجب أن يبدأ بـ https://script.google.com/macros/s/.../exec';
    return;
  }

  playChime();
  const prevUrl = cloudConfig.url;
  const urlChanged = Boolean(prevUrl) && rawUrl !== prevUrl;
  cloudConfig.studentName = document.getElementById('cfgStudent').value.trim() || 'أنس (أناناس)';
  cloudConfig.sessionTitle = document.getElementById('cfgSession').value.trim() || 'التقدم الشامل V9-A — الصف الثالث الابتدائي';
  cloudConfig.url = rawUrl;
  const tokEl = document.getElementById('cfgToken');
  // Clear old token automatically whenever URL changes so it is never sent to a new server
  if (urlChanged) {
    cloudConfig.cloudToken = '';
    if (tokEl) tokEl.value = '';
  } else {
    cloudConfig.cloudToken = tokEl ? tokEl.value.trim() : '';
  }
  cloudConfig.autoSave = document.getElementById('cfgAutoSave').checked;
  saveCloudSection({ config: cloudConfig });
  cloudStatus = cloudConfig.url ? (navigator.onLine ? 'synced' : 'offline') : 'unlinked';
  notifyChange();
  msgEl.textContent = urlChanged && rawUrl
    ? '✅ تم تغيير الرابط ومسح الرمز السري القديم تلقائيًا (وضع Write-Only).'
    : (cloudConfig.cloudToken
      ? '✅ تم حفظ الإعدادات وتفعيل الاسترجاع بالرمز السري.'
      : '✅ تم حفظ الإعدادات بوضع الكتابة فقط (Write-Only) لحماية الخصوصية.');

  if (cloudConfig.url && navigator.onLine) {
    flushOfflineQueue(false);
    if (cloudConfig.cloudToken) {
      loadFromCloud(false);
    }
  }
}

export function buildCloudPayload(mode = 'autosave', lessonId = '', indexData = null) {
  const m = computeMetrics(indexData);
  const st = getState();
  const todayId = `${localDateStr()}_${cloudConfig.sessionTitle.slice(0, 14)}`;
  const summaryText = `V9-A | دين:${m.religionPct}% عربي:${m.arabicPct}% حساب:${m.mathPct}% إنجليزي:${m.englishPct}% تأسيس:${m.writingPct}%`;

  const rawPayload = {
    version: '9-a',
    studentId: getOrCreateStudentId(),
    eventId: makeEventId(),
    lessonId: lessonId || st.lastLessonId || '',
    student: cloudConfig.studentName,
    studentName: cloudConfig.studentName,
    sessionId: todayId,
    sessionTitle: cloudConfig.sessionTitle,
    overallPct: m.overallPct,
    arabicPct: m.arabicPct,
    writingPct: m.writingPct,
    mathPct: m.mathPct,
    englishPct: m.englishPct,
    religionPct: m.religionPct,
    discoverPct: m.discoverPct,
    summary: summaryText,
    obstacles: m.obstacles.join(' | ') || 'لا توجد عقبات',
    stars: m.stars,
    mode
  };
  return sanitizeDeep(rawPayload);
}

export function scheduleAutoSave(lessonId = '', indexData = null) {
  const st = getState();
  if (st.parentTestMode || !cloudConfig.url || !cloudConfig.autoSave) return;
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    syncToCloud('autosave', false, lessonId, indexData);
  }, 2200);
}

export async function postSinglePayload(payload) {
  const res = await fetch(cloudConfig.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  // Strict JSON verification so an HTML error page with HTTP 200 never drops queued data
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.ok !== true) throw new Error('not saved');
  return data;
}

export async function flushOfflineQueue(verbose = false) {
  if (flushingQueue || !cloudConfig.url || !navigator.onLine) return;
  const snapshot = getQueueFromStore();
  if (!snapshot.length) return;

  flushingQueue = true;
  cloudStatus = 'saving';
  notifyChange();

  let sentCount = 0;

  for (const item of snapshot) {
    try {
      await postSinglePayload(item);
      sentCount += 1;
      // Re-read current queue and remove ONLY this delivered item by eventId
      // so any new item enqueued during flight is never lost!
      const liveQueue = getQueueFromStore();
      const filtered = item?.eventId
        ? liveQueue.filter((q) => q?.eventId !== item.eventId)
        : liveQueue.slice(1);
      saveCloudSection({ queue: filtered });
    } catch {
      // Leave failed item in queue untouched for next retry
    }
  }

  const remainingCount = getQueueFromStore().length;
  flushingQueue = false;
  cloudStatus = remainingCount === 0 ? 'synced' : 'offline';
  notifyChange();

  if (verbose && sentCount > 0) {
    showToast(`🟢 تم إرسال ${toAr(sentCount)} عملية معلّقة للسحابة!`);
  }
}

export async function syncToCloud(mode = 'autosave', verbose = false, lessonId = '', indexData = null) {
  const st = getState();
  if (st.parentTestMode) {
    if (verbose) showToast('🧪 أنت في وضع تجربة ولي الأمر — لا يُرسل أي شيء للسحابة.');
    return;
  }
  if (!cloudConfig.url) {
    if (verbose) {
      showToast('☁️ أضف رابط Google Apps Script أولًا.');
      openCloudModal();
    }
    return;
  }

  const payload = buildCloudPayload(mode, lessonId, indexData);
  if (!navigator.onLine) {
    enqueuePayload(payload);
    cloudStatus = 'offline';
    notifyChange();
    if (verbose) showToast('📴 لا يوجد إنترنت — أُضيفت العملية لطابور الانتظار المحلي.');
    return;
  }

  cloudStatus = 'saving';
  notifyChange();

  try {
    await postSinglePayload(payload);
    cloudStatus = 'synced';
    notifyChange();
    // Try flushing any previously queued items too
    if (getQueueFromStore().length > 0) {
      flushOfflineQueue(false);
    }
    if (mode === 'final_session') {
      playFanfare();
      burstConfetti();
      showToast('✅ تم حفظ الجلسة رسميًا في Google Sheet!');
      if (cloudConfig.cloudToken) {
        setTimeout(() => loadFromCloud(false, true), 900);
      }
    } else if (verbose) {
      showToast('🟢 تمت المزامنة السحابية بنجاح!');
    }
  } catch {
    // Keep payload safely in offline array queue — NEVER drop on failure!
    enqueuePayload(payload);
    cloudStatus = 'offline';
    notifyChange();
    if (verbose) showToast('⚠️ تعذّر تأكيد الاستلام — حُفظت العملية بأمان في الطابور لإعادة الإرسال.');
  }
}

/**
 * الاسترجاع من السحابة معطل افتراضيًا (Write-Only) ما لم يُدخل ولي الأمر رمز cloudToken محليًا
 */
export async function loadFromCloud(verbose = false, historyOnly = false) {
  if (!cloudConfig.url || !navigator.onLine) return;
  if (!cloudConfig.cloudToken) {
    if (verbose) {
      const msg = '🔒 وضع الكتابة فقط (Write-Only) مفعّل: أضف رمز القراءة السري في الإعدادات لتفعيل الاسترجاع.';
      const el = document.getElementById('cloudModalMsg');
      if (el) el.textContent = msg;
      showToast(msg);
    }
    return;
  }

  cloudStatus = 'saving';
  notifyChange();
  try {
    const sep = cloudConfig.url.includes('?') ? '&' : '?';
    const url = `${cloudConfig.url}${sep}action=load&token=${encodeURIComponent(cloudConfig.cloudToken)}&student=${encodeURIComponent(cloudConfig.studentName)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data.history)) {
      cloudHistory = data.history;
      saveCloudSection({ history: cloudHistory });
    }
    if (!historyOnly && isPlainObject(data.latestState) && isPlainObject(data.latestState.lessonProgress)) {
      // Safe merge keeping highest score/stars per lesson — never wipe local progress or studentId
      mergeStateFromCloud(data.latestState);
    }
    cloudStatus = 'synced';
    notifyChange();
    if (verbose) {
      playChime();
      const msg = `✅ تم الدمج الآمن للتقدم (${toAr(cloudHistory.length)} جلسة)!`;
      const el = document.getElementById('cloudModalMsg');
      if (el) el.textContent = msg;
      showToast(msg);
    }
  } catch {
    cloudStatus = 'offline';
    notifyChange();
    if (verbose) {
      const el = document.getElementById('cloudModalMsg');
      if (el) el.textContent = '⚠️ تعذّر قراءة السحابة — تأكد من الرمز السري وصلاحية الرابط.';
    }
  }
}

export async function testCloudConnection() {
  const urlVal = document.getElementById('cfgUrl').value.trim();
  const tokVal = document.getElementById('cfgToken')?.value.trim() || '';
  const msgEl = document.getElementById('cloudModalMsg');
  if (!urlVal) {
    msgEl.textContent = '⚠️ الصق رابط Google Apps Script أولًا.';
    return;
  }
  if (!isValidCloudUrl(urlVal)) {
    msgEl.textContent = '❌ رابط غير صالح! يجب أن يطابق https://script.google.com/macros/s/.../exec';
    return;
  }
  msgEl.textContent = '⏳ جارٍ اختبار الاتصال...';
  try {
    const sep = urlVal.includes('?') ? '&' : '?';
    const checkUrl = tokVal
      ? `${urlVal}${sep}action=load&token=${encodeURIComponent(tokVal)}&student=${encodeURIComponent(cloudConfig.studentName)}`
      : urlVal;
    const res = await fetch(checkUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    playChime();
    msgEl.textContent = tokVal
      ? '🟢 الاتصال والقراءة بالرمز السري ناجحان!'
      : '🟢 الاتصال ناجح بوضع الكتابة فقط (Write-Only)!';
  } catch {
    playBoop();
    msgEl.textContent = '❌ تعذّر الاتصال — تأكد من الرابط وصلاحية Anyone.';
  }
}

export function copyShareableWhatsAppLink() {
  playPop();
  const msgEl = document.getElementById('cloudModalMsg');
  const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  if (!isHttp) {
    msgEl.textContent = 'ℹ️ ارفع الملف أولًا على GitHub Pages ثم انسخ رابط واتساب.';
    return;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  if (cloudConfig.url) params.set('cloud', cloudConfig.url);
  if (cloudConfig.studentName) params.set('student', cloudConfig.studentName);
  const fullUrl = params.toString() ? `${base}?${params.toString()}` : base;

  const fallbackCopy = () => {
    const tmp = document.createElement('textarea');
    tmp.value = fullUrl;
    document.body.appendChild(tmp);
    tmp.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    document.body.removeChild(tmp);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(fullUrl).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
  playChime();
  msgEl.textContent = '✅ تم نسخ رابط واتساب (بدون الرمز السري)!';
  showToast('🔗 تم نسخ رابط واتساب الجاهز!');
}

window.addEventListener('online', () => {
  if (cloudConfig.url && getQueueFromStore().length > 0) {
    flushOfflineQueue(true);
  }
});
