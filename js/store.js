/**
 * إدارة الحالة المحلية المعزولة والمحصّنة — مختبر البطل أناناس (ananas:v1)
 * - تفريق صارم بين غياب المفتاح وتلف JSON باستخدام علم readOnly
 * - نسخ احتياطي تلقائي عند تلف البيانات أو قبل الاستيراد/التصفير
 * - إعادة قراءة أحدث نسخة قبل الدمج لتقليل تعارض التبويبات المتعددة
 * - ترحيل آمن وتلقائي من بيانات V8 دون تغيير معرّفات الدروس
 * - جميع التواريخ بالتوقيت المحلي YYYY-MM-DD (دون toISOString)
 */
import { localDateStr, localDateTimeStr } from './utils.js';

export const ROOT_STORAGE_KEY = 'ananas:v1';
export const LEGACY_STATE_KEY = 'ananas_v8_local_state';
export const LEGACY_STUDENT_ID_KEY = 'ananas_v8_student_id';

let readOnly = false;
let memoryFallback = null;

export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

export function isStorageReadOnly() {
  return readOnly;
}

function makeRandomId(prefix = 'id') {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch { /* fallback */ }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readLegacyJsonSafe(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

function makeEmptyRoot(migratedFrom = 'fresh') {
  return {
    schema: 1,
    migratedFrom,
    migratedAt: localDateStr(),
    studentId: makeRandomId('stu'),
    state: null,
    leitner: null,
    cloud: {
      config: null,
      queue: [],
      history: []
    }
  };
}

export function readRootStore() {
  let raw = null;
  try {
    raw = localStorage.getItem(ROOT_STORAGE_KEY);
  } catch {
    readOnly = true;
    if (!memoryFallback) memoryFallback = makeEmptyRoot('readonly');
    return memoryFallback;
  }

  // Case 1: Key exists -> NEVER silently treat as empty/migrate
  if (raw !== null) {
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Corrupt JSON: attempt backup before allowing any future writes
      const backupKey = `${ROOT_STORAGE_KEY}:corrupt:${Date.now()}`;
      try {
        localStorage.setItem(backupKey, raw);
      } catch {
        readOnly = true;
        if (!memoryFallback) memoryFallback = makeEmptyRoot('corrupt-readonly');
        return memoryFallback;
      }
      readOnly = false;
      if (!memoryFallback) memoryFallback = makeEmptyRoot('recovered-from-corrupt');
      return memoryFallback;
    }

    if (isPlainObject(parsed) && parsed.schema === 1) {
      readOnly = false;
      // Normalize cloud.queue to array safely
      if (!isPlainObject(parsed.cloud)) {
        parsed.cloud = { config: null, queue: [], history: [] };
      } else if (!Array.isArray(parsed.cloud.queue)) {
        parsed.cloud.queue = parsed.cloud.queue ? [parsed.cloud.queue] : [];
      }
      return parsed;
    }

    // Unknown schema version: lock readOnly and DO NOT touch existing data!
    readOnly = true;
    if (!memoryFallback) memoryFallback = makeEmptyRoot('unknown-schema-readonly');
    return memoryFallback;
  }

  // Case 2: Key genuinely absent (raw === null) -> safe one-way migration from V8/V7
  const legacyState = readLegacyJsonSafe(LEGACY_STATE_KEY);
  let legacySid = '';
  try { legacySid = localStorage.getItem(LEGACY_STUDENT_ID_KEY) || ''; } catch { /* ignore */ }
  const legacyCloudCfg =
    readLegacyJsonSafe('ananas_v8_cloud_config') ||
    readLegacyJsonSafe('ananas_v7_cloud_config') ||
    readLegacyJsonSafe('ananas_v6_cloud_config') ||
    readLegacyJsonSafe('ananas_v5_cloud_config') ||
    null;
  const legacyQueue = readLegacyJsonSafe('ananas_v8_offline_queue');
  const legacyHistory =
    readLegacyJsonSafe('ananas_v8_cloud_history') ||
    readLegacyJsonSafe('ananas_v7_cloud_history') ||
    [];

  const migrated = {
    schema: 1,
    migratedFrom: legacyState || legacyCloudCfg ? 'v8' : 'fresh',
    migratedAt: localDateStr(),
    studentId: legacySid || (isPlainObject(legacyState) && legacyState.studentId) || makeRandomId('stu'),
    state: isPlainObject(legacyState) ? legacyState : null,
    leitner: null,
    cloud: {
      config: isPlainObject(legacyCloudCfg) ? legacyCloudCfg : null,
      queue: Array.isArray(legacyQueue) ? legacyQueue : (legacyQueue ? [legacyQueue] : []),
      history: Array.isArray(legacyHistory) ? legacyHistory : []
    }
  };
  writeRootStore(migrated);
  return migrated;
}

export function writeRootStore(rootObj) {
  if (readOnly) return false;
  if (!isPlainObject(rootObj) || rootObj.schema !== 1) return false;

  try {
    // Multi-tab merge guard: re-read latest snapshot right before writing
    const latestRaw = localStorage.getItem(ROOT_STORAGE_KEY);
    let toWrite = rootObj;
    if (latestRaw !== null) {
      try {
        const latest = JSON.parse(latestRaw);
        if (isPlainObject(latest) && latest.schema !== 1) {
          // Another tab or newer version owns this key
          readOnly = true;
          return false;
        }
        if (isPlainObject(latest) && latest.schema === 1) {
          toWrite = {
            ...latest,
            ...rootObj,
            // Preserve non-null sections when caller didn't overwrite them
            state: rootObj.state !== undefined ? rootObj.state : latest.state,
            leitner: rootObj.leitner !== undefined ? rootObj.leitner : latest.leitner,
            cloud: rootObj.cloud !== undefined ? rootObj.cloud : latest.cloud,
            studentId: latest.studentId || rootObj.studentId
          };
        }
      } catch {
        // Leave latest intact under backup if unparseable
        try {
          localStorage.setItem(`${ROOT_STORAGE_KEY}:corrupt:${Date.now()}`, latestRaw);
        } catch {
          readOnly = true;
          return false;
        }
      }
    }
    localStorage.setItem(ROOT_STORAGE_KEY, JSON.stringify(toWrite));
    memoryFallback = toWrite;
    return true;
  } catch {
    return false;
  }
}

export function updateRootSection(section, value) {
  const root = readRootStore();
  root[section] = value;
  writeRootStore(root);
  return root;
}

export function getOrCreateStudentId() {
  const root = readRootStore();
  if (!root.studentId) {
    root.studentId = makeRandomId('stu');
    writeRootStore(root);
  }
  return root.studentId;
}

export function makeEventId() {
  return makeRandomId('evt');
}

function defaultState() {
  return {
    version: '9-a',
    studentId: getOrCreateStudentId(),
    parentTestMode: false,
    examMode: false,
    lastLessonId: '',
    lastActiveDate: localDateStr(),
    foundationReturn: null,
    lessonProgress: {},
    stars: 0,
    obstacles: []
  };
}

let state = defaultState();

export function loadLocalState() {
  try {
    const root = readRootStore();
    const saved = root.state;
    if (isPlainObject(saved)) {
      state = {
        ...defaultState(),
        ...saved,
        studentId: root.studentId || saved.studentId || getOrCreateStudentId(),
        parentTestMode: false,
        lessonProgress: isPlainObject(saved.lessonProgress) ? saved.lessonProgress : {}
      };
      state.stars = Object.values(state.lessonProgress).reduce((sum, p) => sum + (Number(p?.stars) || 0), 0);
    }
  } catch {
    state = defaultState();
  }
  return state;
}

export function getState() {
  return state;
}

/**
 * دمج التقدم السحابي بأعلى قيمة فقط لكل درس (بدون مسح الدروس أو تغيير studentId المحلي)
 */
export function mergeStateFromCloud(cloudState) {
  if (!isPlainObject(cloudState)) return false;
  const incomingProg = cloudState.lessonProgress;
  if (!isPlainObject(incomingProg)) return false;

  const mergedProg = isPlainObject(state.lessonProgress) ? { ...state.lessonProgress } : {};
  let changed = false;

  for (const [lessonId, inc] of Object.entries(incomingProg)) {
    if (!isPlainObject(inc)) continue;
    const prev = isPlainObject(mergedProg[lessonId]) ? mergedProg[lessonId] : null;
    const nextEntry = {
      completed: Boolean(prev?.completed || inc.completed),
      bestScore: Math.max(Number(prev?.bestScore) || 0, Math.round(Number(inc.bestScore) || 0)),
      stars: Math.max(Number(prev?.stars) || 0, Math.round(Number(inc.stars) || 0)),
      attempts: Math.max(Number(prev?.attempts) || 0, Math.round(Number(inc.attempts) || 0)),
      lastUpdated: String(prev?.lastUpdated || '') >= String(inc.lastUpdated || '')
        ? (prev?.lastUpdated || localDateTimeStr())
        : (inc.lastUpdated || localDateTimeStr())
    };
    if (!prev || JSON.stringify(prev) !== JSON.stringify(nextEntry)) {
      mergedProg[lessonId] = nextEntry;
      changed = true;
    }
  }

  state.lessonProgress = mergedProg;
  // NEVER take studentId from cloud — keep local studentId intact!
  state.stars = Object.values(state.lessonProgress).reduce((sum, p) => sum + (Number(p?.stars) || 0), 0);
  if (changed) persistState();
  return changed;
}

export function replaceStateFromCloud(cloudState) {
  return mergeStateFromCloud(cloudState);
}

export function persistState() {
  if (state.parentTestMode || readOnly) return false;
  const root = readRootStore();
  root.state = state;
  root.studentId = root.studentId || state.studentId;
  return writeRootStore(root);
}

export function setParentTestMode(enabled) {
  state.parentTestMode = Boolean(enabled);
}

export function setExamMode(enabled) {
  state.examMode = Boolean(enabled);
  persistState();
}

export function setFoundationReturn(returnObj) {
  state.foundationReturn = returnObj || null;
  persistState();
}

export function clearFoundationReturn() {
  state.foundationReturn = null;
  persistState();
}

export function recordLessonResult(lessonId, { score = 100, completed = true, starsEarned = 3, obstacle = '' } = {}) {
  if (state.parentTestMode) {
    return { saved: false, reason: 'test-mode' };
  }
  const prev = isPlainObject(state.lessonProgress[lessonId]) ? state.lessonProgress[lessonId] : {
    completed: false,
    bestScore: 0,
    stars: 0,
    attempts: 0
  };
  const next = {
    completed: prev.completed || completed,
    bestScore: Math.max(Number(prev.bestScore) || 0, Math.round(score)),
    stars: Math.max(Number(prev.stars) || 0, starsEarned),
    attempts: (Number(prev.attempts) || 0) + 1,
    lastUpdated: localDateTimeStr()
  };
  state.lessonProgress[lessonId] = next;
  state.lastLessonId = lessonId;
  state.lastActiveDate = localDateStr();

  state.stars = Object.values(state.lessonProgress).reduce((sum, p) => sum + (Number(p?.stars) || 0), 0);

  if (obstacle && !state.obstacles.includes(obstacle)) {
    state.obstacles.push(obstacle);
  }
  persistState();
  return { saved: true, progress: next };
}

/**
 * تصفير الجلسة بأمان:
 * - لا يمسح التقدم الحقيقي إطلاقًا في وضع تجربة ولي الأمر!
 * - يأخذ نسخة احتياطية محلية قبل بدء جلسة جديدة، ويحافظ على studentId وسجل لايتنر.
 */
export function resetSessionState() {
  if (state.parentTestMode) {
    return { reset: false, reason: 'test-mode' };
  }
  if (!readOnly) {
    try {
      const currentRaw = localStorage.getItem(ROOT_STORAGE_KEY);
      if (currentRaw !== null) {
        localStorage.setItem(`${ROOT_STORAGE_KEY}:pre-reset:${Date.now()}`, currentRaw);
      }
    } catch { /* ignore quota */ }
  }
  // Keep earned lessonProgress & leitner intact in backup; start a fresh active view flag only
  state = {
    ...state,
    parentTestMode: false,
    foundationReturn: null,
    lastLessonId: '',
    lastActiveDate: localDateStr(),
    obstacles: []
  };
  persistState();
  return { reset: true, state };
}

export function exportProgressJson() {
  const root = readRootStore();
  return JSON.stringify({
    exportedAt: localDateTimeStr(),
    schema: 1,
    version: '9-a',
    studentId: getOrCreateStudentId(),
    state: getState(),
    leitner: root.leitner || null
  }, null, 2);
}

export function importProgressJson(rawJsonText) {
  let parsed;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    throw new Error('ملف النسخة الاحتياطية ليس JSON صالحًا.');
  }
  if (!isPlainObject(parsed)) {
    throw new Error('بنية ملف النسخة الاحتياطية غير صالحة.');
  }
  const incoming = isPlainObject(parsed.state) ? parsed.state : parsed;
  if (!isPlainObject(incoming) || !isPlainObject(incoming.lessonProgress)) {
    throw new Error('ملف النسخة الاحتياطية يفتقد lessonProgress ككائن سليم (لا يُقبل null أو مصفوفة).');
  }

  // Backup existing data locally BEFORE importing
  if (!readOnly) {
    try {
      const prevRaw = localStorage.getItem(ROOT_STORAGE_KEY);
      if (prevRaw !== null) {
        localStorage.setItem(`${ROOT_STORAGE_KEY}:backup:${Date.now()}`, prevRaw);
      }
    } catch { /* ignore quota */ }
  }

  const root = readRootStore();
  state = {
    ...defaultState(),
    ...incoming,
    studentId: root.studentId || state.studentId,
    parentTestMode: false,
    lessonProgress: incoming.lessonProgress
  };
  if (isPlainObject(parsed.leitner) && parsed.leitner.schema === 1 && isPlainObject(parsed.leitner.skills)) {
    root.leitner = parsed.leitner;
  }
  state.stars = Object.values(state.lessonProgress).reduce((sum, p) => sum + (Number(p?.stars) || 0), 0);
  root.state = state;
  writeRootStore(root);
  return state;
}

export function computeMetrics(indexData = null) {
  const prog = isPlainObject(state.lessonProgress) ? state.lessonProgress : {};
  const calcSubject = (subjKey) => {
    const entries = Object.entries(prog).filter(([id]) => id.startsWith(`${subjKey}.`));
    if (!entries.length) return 0;
    const avg = entries.reduce((acc, [, p]) => acc + (Number(p?.bestScore) || 0), 0) / entries.length;
    return Math.round(avg);
  };

  const religionPct = calcSubject('religion');
  const arabicPct = calcSubject('arabic');
  const mathPct = calcSubject('math');
  const englishPct = calcSubject('english');
  const foundationPct = calcSubject('foundation');

  const activePcts = [religionPct, arabicPct, mathPct, englishPct].filter((n) => n > 0);
  const overallPct = activePcts.length
    ? Math.round(activePcts.reduce((a, b) => a + b, 0) / activePcts.length)
    : 0;

  let readyCounts = { religion: 0, arabic: 0, math: 0, english: 0, foundation: 0 };
  if (indexData && Array.isArray(indexData.subjects)) {
    indexData.subjects.forEach((s) => {
      let count = 0;
      (s.units || []).forEach((u) => {
        (u.lessons || []).forEach((l) => {
          if (l.path) count += 1;
        });
      });
      if (s.id in readyCounts) readyCounts[s.id] = count;
    });
  }

  return {
    overallPct,
    arabicPct,
    writingPct: foundationPct,
    mathPct,
    englishPct,
    religionPct,
    discoverPct: 0,
    stars: state.stars || 0,
    obstacles: Array.isArray(state.obstacles) ? state.obstacles : [],
    completedCount: Object.values(prog).filter((p) => p?.completed).length,
    readyCounts
  };
}
