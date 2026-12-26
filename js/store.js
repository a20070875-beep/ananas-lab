/**
 * إدارة الحالة المحلية — مختبر البطل أناناس V8
 * تحفظ التقدم لكل درس بمعرّفه الثابت مع دعم:
 * - وضع تجربة ولي الأمر (لا يُحتسب ولا يُحفظ ولا يُرسل للسحابة)
 * - وضع الامتحان (تذكير بالمهمة الورقية وتقليل الاعتماد على الصوت)
 * - العودة بعد درس التأسيس الموازي (foundationReturn)
 */

export const STATE_STORAGE_KEY = 'ananas_v8_local_state';
export const STUDENT_ID_KEY = 'ananas_v8_student_id';

function makeRandomId(prefix = 'id') {
  try {
    if (crypto && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch { /* fallback */ }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateStudentId() {
  try {
    let sid = localStorage.getItem(STUDENT_ID_KEY);
    if (!sid) {
      sid = makeRandomId('stu');
      localStorage.setItem(STUDENT_ID_KEY, sid);
    }
    return sid;
  } catch {
    return makeRandomId('stu');
  }
}

export function makeEventId() {
  return makeRandomId('evt');
}

function defaultState() {
  return {
    version: '8',
    studentId: getOrCreateStudentId(),
    parentTestMode: false,
    examMode: false,
    lastLessonId: '',
    foundationReturn: null, // { route, lessonId, title }
    lessonProgress: {}, // { [lessonId]: { completed, bestScore, stars, attempts, lastUpdated } }
    stars: 0,
    obstacles: []
  };
}

let state = defaultState();

export function loadLocalState() {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state = {
          ...defaultState(),
          ...parsed,
          parentTestMode: false,
          lessonProgress: parsed.lessonProgress && typeof parsed.lessonProgress === 'object'
            ? parsed.lessonProgress
            : {}
        };
      }
    }
  } catch {
    state = defaultState();
  }
  return state;
}

export function getState() {
  return state;
}

export function replaceStateFromCloud(cloudState) {
  if (!cloudState || typeof cloudState !== 'object') return false;
  if (!cloudState.lessonProgress && typeof cloudState !== 'object') return false;
  state = {
    ...defaultState(),
    ...cloudState,
    parentTestMode: false,
    lessonProgress: cloudState.lessonProgress && typeof cloudState.lessonProgress === 'object'
      ? cloudState.lessonProgress
      : state.lessonProgress
  };
  persistState();
  return true;
}

export function persistState() {
  if (state.parentTestMode) return;
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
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
  const prev = state.lessonProgress[lessonId] || {
    completed: false,
    bestScore: 0,
    stars: 0,
    attempts: 0
  };
  const next = {
    completed: prev.completed || completed,
    bestScore: Math.max(prev.bestScore || 0, Math.round(score)),
    stars: Math.max(prev.stars || 0, starsEarned),
    attempts: (prev.attempts || 0) + 1,
    lastUpdated: new Date().toISOString()
  };
  state.lessonProgress[lessonId] = next;
  state.lastLessonId = lessonId;

  // Recompute total stars cleanly
  state.stars = Object.values(state.lessonProgress).reduce((sum, p) => sum + (p.stars || 0), 0);

  if (obstacle) {
    if (!state.obstacles.includes(obstacle)) {
      state.obstacles.push(obstacle);
    }
  }
  persistState();
  return { saved: true, progress: next };
}

export function resetSessionState() {
  state = defaultState();
  persistState();
  return state;
}

export function exportProgressJson() {
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    version: '8',
    studentId: getOrCreateStudentId(),
    state: getState()
  }, null, 2);
}

export function importProgressJson(rawJsonText) {
  const parsed = JSON.parse(rawJsonText);
  const incoming = parsed?.state || parsed;
  if (!incoming || typeof incoming !== 'object' || typeof incoming.lessonProgress !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح.');
  }
  state = {
    ...defaultState(),
    ...incoming,
    parentTestMode: false
  };
  if (parsed?.studentId) {
    try { localStorage.setItem(STUDENT_ID_KEY, String(parsed.studentId)); } catch { /* ignore */ }
    state.studentId = String(parsed.studentId);
  }
  state.stars = Object.values(state.lessonProgress || {}).reduce((sum, p) => sum + (p.stars || 0), 0);
  persistState();
  return state;
}

export function computeMetrics(indexData = null) {
  const prog = state.lessonProgress || {};
  const calcSubject = (subjKey) => {
    const entries = Object.entries(prog).filter(([id]) => id.startsWith(`${subjKey}.`));
    if (!entries.length) return 0;
    const avg = entries.reduce((acc, [, p]) => acc + (p.bestScore || 0), 0) / entries.length;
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
    completedCount: Object.values(prog).filter((p) => p.completed).length,
    readyCounts
  };
}
