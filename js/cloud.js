/**
 * محرك المزامنة السحابية — متوافق ١٠٠٪ مع CLOUD_CONTRACT.md (V7 -> V8)
 * لا يحتوي على أي رابط Google Apps Script أو مفتاح API داخل الكود العام.
 */
import { toAr, showToast, burstConfetti } from './utils.js';
import { playPop, playChime, playFanfare, playBoop } from './audio.js';
import { getState, computeMetrics, replaceStateFromCloud, getOrCreateStudentId, makeEventId } from './store.js';

export const CLOUD_KEYS = {
  CONFIG_V8: 'ananas_v8_cloud_config',
  CONFIG_V7: 'ananas_v7_cloud_config',
  QUEUE: 'ananas_v8_offline_queue',
  HISTORY: 'ananas_v8_cloud_history'
};

let cloudConfig = {
  url: '',
  studentName: 'أنس (أناناس)',
  sessionTitle: 'التقدم الشامل V8 — الصف الثالث الابتدائي',
  autoSave: true
};

let cloudStatus = 'unlinked'; // unlinked | synced | saving | offline
let cloudHistory = [];
let autoSaveTimer = null;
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

export function loadCloudConfig() {
  try {
    const raw =
      localStorage.getItem(CLOUD_KEYS.CONFIG_V8) ||
      localStorage.getItem(CLOUD_KEYS.CONFIG_V7) ||
      localStorage.getItem('ananas_v6_cloud_config') ||
      localStorage.getItem('ananas_v5_cloud_config') ||
      '{}';
    const saved = JSON.parse(raw);
    cloudConfig = {
      url: saved.url || '',
      studentName: saved.studentName || 'أنس (أناناس)',
      sessionTitle: saved.sessionTitle || 'التقدم الشامل V8 — الصف الثالث الابتدائي',
      autoSave: saved.autoSave !== undefined ? saved.autoSave : true
    };
  } catch {
    // Keep defaults
  }

  // Auto-import from WhatsApp shareable link (?cloud=...&student=...)
  try {
    const params = new URLSearchParams(window.location.search);
    const qCloud = params.get('cloud') || params.get('sync');
    const qStudent = params.get('student');
    if (qCloud) cloudConfig.url = qCloud.trim();
    if (qStudent) cloudConfig.studentName = qStudent.trim();
    if (qCloud || qStudent) {
      localStorage.setItem(CLOUD_KEYS.CONFIG_V8, JSON.stringify(cloudConfig));
      localStorage.setItem(CLOUD_KEYS.CONFIG_V7, JSON.stringify(cloudConfig));
    }
  } catch {
    // Ignore invalid URL search
  }

  try {
    cloudHistory = JSON.parse(
      localStorage.getItem(CLOUD_KEYS.HISTORY) ||
      localStorage.getItem('ananas_v7_cloud_history') ||
      '[]'
    );
    if (!Array.isArray(cloudHistory)) cloudHistory = [];
  } catch {
    cloudHistory = [];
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
  if (!cloudConfig.url) {
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">☁️</span><span>غير مربوط</span>';
  } else if (cloudStatus === 'saving') {
    pill.classList.add('saving');
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">⏳</span><span>جارٍ الحفظ...</span>';
  } else if (cloudStatus === 'offline') {
    pill.classList.add('offline');
    pill.innerHTML = '<span class="pill-ico" aria-hidden="true">📴</span><span>حفظ محلي</span>';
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
  document.getElementById('cfgAutoSave').checked = cloudConfig.autoSave;
  document.getElementById('cloudModalMsg').textContent = '';
  document.getElementById('cloudModal').classList.add('open');
}

export function closeCloudModal() {
  playPop();
  document.getElementById('cloudModal').classList.remove('open');
}

export function saveCloudConfigFromModal() {
  playChime();
  cloudConfig.studentName = document.getElementById('cfgStudent').value.trim() || 'أنس (أناناس)';
  cloudConfig.sessionTitle = document.getElementById('cfgSession').value.trim() || 'التقدم الشامل V8 — الصف الثالث الابتدائي';
  cloudConfig.url = document.getElementById('cfgUrl').value.trim();
  cloudConfig.autoSave = document.getElementById('cfgAutoSave').checked;
  localStorage.setItem(CLOUD_KEYS.CONFIG_V8, JSON.stringify(cloudConfig));
  localStorage.setItem(CLOUD_KEYS.CONFIG_V7, JSON.stringify(cloudConfig));
  cloudStatus = cloudConfig.url ? (navigator.onLine ? 'synced' : 'offline') : 'unlinked';
  notifyChange();
  document.getElementById('cloudModalMsg').textContent = '✅ تم حفظ إعدادات السحابة بنجاح!';
  if (cloudConfig.url) {
    loadFromCloud(false);
  }
}

export function buildCloudPayload(mode = 'autosave', lessonId = '', indexData = null) {
  const m = computeMetrics(indexData);
  const st = getState();
  const todayId = `${new Date().toISOString().slice(0, 10)}_${cloudConfig.sessionTitle.slice(0, 14)}`;
  const summaryText = `V8 | دين:${m.religionPct}% عربي:${m.arabicPct}% حساب:${m.mathPct}% إنجليزي:${m.englishPct}% تأسيس:${m.writingPct}%`;
  return {
    version: '8',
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
    mode,
    state: st
  };
}

export function scheduleAutoSave(lessonId = '', indexData = null) {
  const st = getState();
  if (st.parentTestMode || !cloudConfig.url || !cloudConfig.autoSave) return;
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    syncToCloud('autosave', false, lessonId, indexData);
  }, 2200);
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
    localStorage.setItem(CLOUD_KEYS.QUEUE, JSON.stringify(payload));
    cloudStatus = 'offline';
    notifyChange();
    if (verbose) showToast('📴 لا يوجد إنترنت — تم الحفظ محليًا.');
    return;
  }

  cloudStatus = 'saving';
  notifyChange();

  try {
    await fetch(cloudConfig.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    localStorage.removeItem(CLOUD_KEYS.QUEUE);
    cloudStatus = 'synced';
    notifyChange();
    if (mode === 'final_session') {
      playFanfare();
      burstConfetti();
      showToast('✅ تم حفظ الجلسة رسميًا في Google Sheet!');
      setTimeout(() => loadFromCloud(false, true), 900);
    } else if (verbose) {
      showToast('🟢 تمت المزامنة السحابية بنجاح!');
    }
  } catch {
    try {
      await fetch(cloudConfig.url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      localStorage.removeItem(CLOUD_KEYS.QUEUE);
      cloudStatus = 'synced';
      notifyChange();
      if (verbose) showToast('✅ تم إرسال البيانات للسحابة بنجاح!');
    } catch {
      localStorage.setItem(CLOUD_KEYS.QUEUE, JSON.stringify(payload));
      cloudStatus = 'offline';
      notifyChange();
      if (verbose) showToast('⚠️ تعذّر الاتصال — تم الحفظ محليًا.');
    }
  }
}

export async function loadFromCloud(verbose = false, historyOnly = false) {
  if (!cloudConfig.url || !navigator.onLine) return;
  cloudStatus = 'saving';
  notifyChange();
  try {
    const sep = cloudConfig.url.includes('?') ? '&' : '?';
    const res = await fetch(`${cloudConfig.url}${sep}action=load&student=${encodeURIComponent(cloudConfig.studentName)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data.history)) {
      cloudHistory = data.history;
      localStorage.setItem(CLOUD_KEYS.HISTORY, JSON.stringify(cloudHistory));
    }
    if (!historyOnly && data.latestState && data.latestState.lessonProgress) {
      replaceStateFromCloud(data.latestState);
    }
    cloudStatus = 'synced';
    notifyChange();
    if (verbose) {
      playChime();
      const msg = `✅ تم استرجاع التقدم (${toAr(cloudHistory.length)} جلسة)!`;
      const el = document.getElementById('cloudModalMsg');
      if (el) el.textContent = msg;
      showToast(msg);
    }
  } catch {
    cloudStatus = 'offline';
    notifyChange();
    if (verbose) {
      const el = document.getElementById('cloudModalMsg');
      if (el) el.textContent = '⚠️ تعذّر قراءة السحابة — تأكد من صلاحية (Anyone).';
    }
  }
}

export async function testCloudConnection() {
  const urlVal = document.getElementById('cfgUrl').value.trim();
  const msgEl = document.getElementById('cloudModalMsg');
  if (!urlVal) {
    msgEl.textContent = '⚠️ الصق رابط Google Apps Script أولًا.';
    return;
  }
  msgEl.textContent = '⏳ جارٍ اختبار الاتصال...';
  try {
    const sep = urlVal.includes('?') ? '&' : '?';
    const res = await fetch(`${urlVal}${sep}action=load&student=${encodeURIComponent(cloudConfig.studentName)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    playChime();
    msgEl.textContent = '🟢 الاتصال ناجح ١٠٠٪! اضغط «💾 حفظ الإعدادات».';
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
  msgEl.textContent = '✅ تم نسخ رابط واتساب! أي جهاز يفتحه سيتصل بالجدول تلقائيًا.';
  showToast('🔗 تم نسخ رابط واتساب الجاهز!');
}

window.addEventListener('online', () => {
  if (localStorage.getItem(CLOUD_KEYS.QUEUE) && cloudConfig.url) {
    syncToCloud('autosave', false);
  }
});
