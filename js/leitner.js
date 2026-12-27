/**
 * محرك صناديق لايتنر (Leitner Spaced Repetition Engine) — مختبر البطل أناناس V9-A
 * معزول تحت مفتاح "ananas:v1" → .leitner
 * البنية الرسمية:
 * {
 *   schema: 1,
 *   skills: {
 *     "<skillId>": { box: 1, due: "YYYY-MM-DD", base: [], hist: [] }
 *   },
 *   session: { date: "YYYY-MM-DD", queue: [], pos: 0, answered: 0, correct: 0 }
 * }
 */
import { localDateStr, addLocalDays, diffLocalDays } from './utils.js';
import { readRootStore, writeRootStore, getState } from './store.js';

export const BOX_INTERVALS = [1, 3, 7, 16, 35];
const MAX_BOX = 5;
const MIN_BOX = 1;
const MAX_HIST = 30;

function defaultLeitner() {
  return {
    schema: 1,
    skills: {},
    session: {
      date: localDateStr(),
      queue: [],
      pos: 0,
      answered: 0,
      correct: 0
    }
  };
}

export function loadLeitner() {
  const root = readRootStore();
  const data = root.leitner;
  if (!data || typeof data !== 'object' || data.schema !== 1) {
    const fresh = defaultLeitner();
    root.leitner = fresh;
    writeRootStore(root);
    return fresh;
  }
  if (!data.skills || typeof data.skills !== 'object') data.skills = {};
  if (!data.session || typeof data.session !== 'object') {
    data.session = { date: localDateStr(), queue: [], pos: 0, answered: 0, correct: 0 };
  }
  if (!Array.isArray(data.session.queue)) data.session.queue = [];
  if (typeof data.session.pos !== 'number') data.session.pos = 0;
  if (typeof data.session.answered !== 'number') data.session.answered = 0;
  if (typeof data.session.correct !== 'number') data.session.correct = 0;
  return data;
}

export function saveLeitner(data) {
  if (getState().parentTestMode) return;
  const root = readRootStore();
  root.leitner = data;
  writeRootStore(root);
}

export function getOrInitSkill(data, skillId, today = localDateStr()) {
  if (!data.skills[skillId]) {
    data.skills[skillId] = {
      box: 1,
      due: today,
      base: [],
      hist: []
    };
  }
  const s = data.skills[skillId];
  if (typeof s.box !== 'number' || s.box < MIN_BOX || s.box > MAX_BOX) s.box = 1;
  if (!s.due) s.due = today;
  if (!Array.isArray(s.base)) s.base = [];
  if (!Array.isArray(s.hist)) s.hist = [];
  return s;
}

export function ensureSkillRegistered(skillId) {
  if (!skillId || getState().parentTestMode) return;
  const data = loadLeitner();
  if (!data.skills[skillId]) {
    getOrInitSkill(data, skillId);
    saveLeitner(data);
  }
}

/**
 * تسجيل أول محاولة فقط على مهارة:
 * - last = s.hist[s.hist.length - 1]
 * - seenToday = last?.date === today
 * - isDue = s.due <= today
 * - الأساس (base): أول 3 محاولات دون تلميح ودون تخمين سريع (!usedHint && !tooFast)
 * - عند الخطأ: s.box = Math.max(1, s.box - 1); s.due = addLocalDays(today, 1);
 * - عند الصواب: يصعد الصندوق فقط إذا (!usedHint && !tooFast && isDue && !seenToday)
 */
export function recordSkillAttempt(
  skillId,
  { correct = false, usedHint = false, tooFast = false, today = localDateStr() } = {}
) {
  if (!skillId) return null;
  if (getState().parentTestMode) {
    return { saved: false, reason: 'test-mode' };
  }

  const ok = Boolean(correct);
  const hint = Boolean(usedHint);
  const fast = Boolean(tooFast);

  const data = loadLeitner();
  const s = getOrInitSkill(data, skillId, today);

  const last = s.hist.length ? s.hist[s.hist.length - 1] : null;
  const seenToday = Boolean(last && last.date === today);
  const isDue = s.due <= today;
  const delayed = Boolean(last) && diffLocalDays(last.date, today) >= 1;

  // Baseline: first 3 valid attempts (no hint, not too fast)
  if (!hint && !fast && s.base.length < 3) {
    s.base.push(ok ? 1 : 0);
  }

  // History entry (keeps errors!)
  s.hist.push({
    ok,
    usedHint: hint,
    tooFast: fast,
    date: today,
    delayed
  });
  if (s.hist.length > MAX_HIST) {
    s.hist = s.hist.slice(s.hist.length - MAX_HIST);
  }

  // Strict box promotion / demotion
  if (!ok) {
    s.box = Math.max(MIN_BOX, s.box - 1);
    s.due = addLocalDays(today, 1);
  } else if (!hint && !fast && isDue && !seenToday) {
    s.box = Math.min(MAX_BOX, s.box + 1);
    s.due = addLocalDays(today, BOX_INTERVALS[s.box - 1]);
  }

  data.lastActiveDate = today;
  saveLeitner(data);
  return { saved: true, skill: s };
}

/**
 * حساب الأساس مقابل الآن (%) لمهارة واحدة:
 * - الأساس = أول 3 محاولات دون تلميح ودون تخمين سريع
 * - الآن = آخر 4 محاولات في مراجعات مؤجلة (delayed && !usedHint && !tooFast) ولا تُستبعد الأخطاء
 */
export function computeSkillComparison(skillObj) {
  if (!skillObj) return { basePct: null, nowPct: null, baseCount: 0, nowCount: 0, box: 1, due: localDateStr() };
  const baseArr = Array.isArray(skillObj.base) ? skillObj.base.slice(0, 3) : [];
  const basePct = baseArr.length
    ? Math.round((baseArr.reduce((acc, v) => acc + (v ? 1 : 0), 0) / baseArr.length) * 100)
    : null;

  const delayedValid = (Array.isArray(skillObj.hist) ? skillObj.hist : [])
    .filter((h) => h && h.delayed && !h.usedHint && !h.tooFast)
    .slice(-4);
  const nowPct = delayedValid.length
    ? Math.round((delayedValid.reduce((acc, h) => acc + (h.ok ? 1 : 0), 0) / delayedValid.length) * 100)
    : null;

  return {
    basePct,
    nowPct,
    baseCount: baseArr.length,
    nowCount: delayedValid.length,
    box: Number(skillObj.box) || 1,
    due: skillObj.due || localDateStr()
  };
}

/**
 * ملخص الأساس مقابل الآن (%) — يقارن فقط المهارات التي لها قيمة صالحة في base و now معًا
 */
export function computeOverallLeitnerStats() {
  const data = loadLeitner();
  const entries = Object.entries(data.skills || {});
  const boxCounts = [0, 0, 0, 0, 0];
  let baseSum = 0;
  let nowSum = 0;
  let comparedCount = 0;

  const skills = entries.map(([id, s]) => {
    const comp = computeSkillComparison(s);
    const b = Math.min(MAX_BOX, Math.max(MIN_BOX, comp.box));
    boxCounts[b - 1] += 1;
    if (comp.basePct !== null && comp.nowPct !== null) {
      baseSum += comp.basePct;
      nowSum += comp.nowPct;
      comparedCount += 1;
    }
    return { id, ...comp };
  });

  return {
    totalSkills: entries.length,
    comparedCount,
    boxCounts,
    overallBasePct: comparedCount ? Math.round(baseSum / comparedCount) : null,
    overallNowPct: comparedCount ? Math.round(nowSum / comparedCount) : null,
    skills
  };
}

export function getAbsenceDays(today = localDateStr()) {
  const data = loadLeitner();
  const st = getState();
  const last = data.lastActiveDate || st.lastActiveDate || '';
  if (!last) return 0;
  return Math.max(0, diffLocalDays(last, today));
}

export function getTodaySession() {
  const data = loadLeitner();
  const today = localDateStr();
  if (data.session && data.session.date === today) {
    return data.session;
  }
  return null;
}

export function saveTodaySession(queue, pos = 0, { answered = 0, correct = 0 } = {}) {
  if (getState().parentTestMode) return;
  const data = loadLeitner();
  data.session = {
    date: localDateStr(),
    queue: Array.isArray(queue) ? queue : [],
    pos: Math.max(0, Number(pos) || 0),
    answered: Math.max(0, Number(answered) || 0),
    correct: Math.max(0, Number(correct) || 0)
  };
  saveLeitner(data);
}
