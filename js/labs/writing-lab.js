/**
 * معمل «✍️ رخصة القلم» — تأسيس الكتابة والخط التفاعلي (V9-E)
 * الهوية: رخصة القلم | الرتب: متدرب ← قائد ← خطّاط
 * - الإحداثيات في مربع 300×300 وخط السطر y=200
 * - يحافظ على النواة المرجعية: GLYPHS، resample، createValidator،
 *   DOMPoint/getScreenCTM، getCoalescedEvents، تجاهل راحة اليد !e.isPrimary،
 *   تحديث <polyline> مستقل للحبر الحي أثناء pointermove، ووضع المعايرة record.
 * - بوابة «تأكيد الورقة والقلم»: لا يُحفظ الإتقان في ananas:writing:v1
 *   إلا بعد تحديد مربعات التحقق الثلاثة ثم الضغط على «✅ اعتمد الشارة».
 * - زر المعايرة مخفي تمامًا عن شاشة الطفل، ويُفتح فقط عبر وضع المعايرة من ولي الأمر أو #/foundation/write-rec.
 * - بدون Web Speech API وبدون موسيقى وبتاريخ محلي عبر localDateStr().
 */
import { toAr, localDateStr, escHtml, showToast } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

const STORAGE_KEY = 'ananas:writing:v1';
const VIEW_SIZE = 300;
const BASELINE_Y = 200;

export const TOLERANCE_LEVELS = [
  { value: 26, label: 'سهل', arVal: '٢٦' },
  { value: 20, label: 'متوسط', arVal: '٢٠' },
  { value: 14, label: 'متقن', arVal: '١٤' }
];

export const GLYPHS = {
  // === النواة المرجعية المعتمدة (لا تُعدّل) ===
  alif: { name: 'ألف', sample: 'ا', strokes: [{ pts: [[150, 60], [150, 200]] }] },
  ba: {
    name: 'باء',
    sample: 'ب',
    strokes: [
      { pts: [[240, 160], [245, 188], [225, 203], [150, 208], [75, 203], [55, 188], [62, 155]] },
      { dot: [150, 245] }
    ]
  },
  check: { name: 'صح', sample: '✓', strokes: [{ sharp: true, pts: [[70, 160], [125, 220], [240, 70]] }] },
  cross: {
    name: 'خطأ',
    sample: '✕',
    anyOrder: true,
    strokes: [
      { pts: [[80, 80], [220, 220]] },
      { pts: [[220, 80], [80, 220]] }
    ]
  },
  qmark: {
    name: 'علامة استفهام',
    sample: '؟',
    strokes: [
      { pts: [[185, 95], [170, 70], [140, 65], [115, 85], [120, 115], [145, 135], [150, 160], [150, 178]] },
      { dot: [150, 218] }
    ]
  },

  // === خطوط الإحماء الأساسية ===
  line_v: {
    name: 'خط رأسي',
    sample: '│',
    strokes: [{ sharp: true, pts: [[150, 60], [150, 240]] }]
  },
  line_h: {
    name: 'خط أفقي عربي',
    sample: '←',
    strokes: [{ sharp: true, pts: [[240, 200], [60, 200]] }]
  },
  line_h_en: {
    name: 'خط أفقي إنجليزي',
    sample: '→',
    strokes: [{ sharp: true, pts: [[60, 200], [240, 200]] }]
  },
  slash_r: {
    name: 'خط مائل',
    sample: '／',
    strokes: [{ sharp: true, pts: [[210, 70], [90, 210]] }]
  },
  arc: {
    name: 'قوس',
    sample: '⌒',
    strokes: [{ pts: [[225, 180], [200, 132], [150, 114], [100, 132], [75, 180]] }]
  },
  circle: {
    name: 'دائرة',
    sample: '○',
    strokes: [{ pts: [[150, 88], [104, 110], [88, 156], [108, 200], [150, 214], [192, 200], [212, 156], [196, 110], [150, 88]] }]
  },

  // === علامات الترقيم ===
  excl: {
    name: 'علامة تعجب',
    sample: '!',
    strokes: [
      { pts: [[150, 62], [150, 176]] },
      { dot: [150, 216] }
    ]
  },
  comma_ar: {
    name: 'فاصلة عربية',
    sample: '،',
    strokes: [
      { pts: [[162, 192], [146, 168], [134, 188], [144, 214], [166, 228]] }
    ]
  },
  period: {
    name: 'نقطة',
    sample: '.',
    strokes: [
      { dot: [150, 200] }
    ]
  },
  colon: {
    name: 'نقطتان',
    sample: ':',
    strokes: [
      { dot: [150, 148] },
      { dot: [150, 200] }
    ]
  },
  parens: {
    name: 'القوسان',
    sample: '()',
    anyOrder: true,
    strokes: [
      { pts: [[124, 92], [92, 150], [124, 208]] },
      { pts: [[176, 92], [208, 150], [176, 208]] }
    ]
  },
  quotes: {
    name: 'علامتا تنصيص',
    sample: '«»',
    anyOrder: true,
    strokes: [
      { sharp: true, pts: [[110, 128], [80, 156], [110, 184]] },
      { sharp: true, pts: [[190, 128], [220, 156], [190, 184]] }
    ]
  },

  // === الحروف العربية ===
  ta: {
    name: 'تاء',
    sample: 'ت',
    strokes: [
      { pts: [[240, 160], [245, 188], [225, 203], [150, 208], [75, 203], [55, 188], [62, 155]] },
      { dot: [172, 140] },
      { dot: [128, 140] }
    ]
  },
  tha: {
    name: 'ثاء',
    sample: 'ث',
    strokes: [
      { pts: [[240, 160], [245, 188], [225, 203], [150, 208], [75, 203], [55, 188], [62, 155]] },
      { dot: [176, 144] },
      { dot: [124, 144] },
      { dot: [150, 112] }
    ]
  },
  dal: {
    name: 'دال',
    sample: 'د',
    strokes: [
      { pts: [[182, 112], [206, 146], [212, 186], [182, 202], [134, 202], [98, 194]] }
    ]
  },
  thal: {
    name: 'ذال',
    sample: 'ذ',
    strokes: [
      { pts: [[182, 112], [206, 146], [212, 186], [182, 202], [134, 202], [98, 194]] },
      { dot: [156, 86] }
    ]
  },
  ra: {
    name: 'راء',
    sample: 'ر',
    strokes: [
      { pts: [[190, 144], [202, 174], [195, 212], [165, 244], [118, 258], [82, 252]] }
    ]
  },
  zay: {
    name: 'زاي',
    sample: 'ز',
    strokes: [
      { pts: [[190, 144], [202, 174], [195, 212], [165, 244], [118, 258], [82, 252]] },
      { dot: [162, 114] }
    ]
  },
  lam: {
    name: 'لام',
    sample: 'ل',
    strokes: [
      { pts: [[198, 60], [198, 166], [192, 216], [168, 244], [130, 248], [94, 234], [82, 200]] }
    ]
  },
  nun: {
    name: 'نون',
    sample: 'ن',
    strokes: [
      { pts: [[214, 155], [218, 195], [196, 232], [152, 248], [108, 236], [82, 204], [82, 160]] },
      { dot: [150, 152] }
    ]
  },
  waw: {
    name: 'واو',
    sample: 'و',
    strokes: [
      { pts: [[188, 168], [162, 138], [134, 158], [146, 188], [182, 188], [194, 174], [190, 208], [164, 242], [122, 256], [88, 250]] }
    ]
  },
  sin: {
    name: 'سين',
    sample: 'س',
    strokes: [
      { pts: [[248, 160], [244, 196], [224, 198], [216, 162], [210, 196], [190, 198], [182, 162], [176, 204], [152, 242], [108, 250], [68, 234], [54, 196]] }
    ]
  },
  mim: {
    name: 'ميم',
    sample: 'م',
    strokes: [
      { pts: [[198, 176], [180, 144], [146, 154], [144, 186], [178, 200], [200, 186], [176, 202], [126, 202], [92, 202], [92, 260]] }
    ]
  },
  ha_end: {
    name: 'هاء',
    sample: 'هـ',
    strokes: [
      { pts: [[188, 150], [150, 130], [112, 158], [118, 196], [156, 204], [194, 192], [192, 158]] }
    ]
  }
};

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function polylineLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i += 1) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * (
    (2 * p1[0]) +
    (-p0[0] + p2[0]) * t +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
  );
  const y = 0.5 * (
    (2 * p1[1]) +
    (-p0[1] + p2[1]) * t +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
  );
  return [x, y];
}

/**
 * أخذ عينات متساوية الطول من المسار عبر منحنى Catmull-Rom (أو خطي عند sharp)
 */
export function resample({ pts, sharp } = {}, step = 6) {
  if (!Array.isArray(pts) || pts.length === 0) return [];
  if (pts.length === 1) return [[pts[0][0], pts[0][1]]];
  const safeStep = Math.max(1, Number(step) || 6);

  const dense = [[pts[0][0], pts[0][1]]];
  const n = pts.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const segDist = dist(p1, p2);
    if (segDist < 1e-6) continue;
    if (sharp || n < 3) {
      const sub = Math.max(1, Math.ceil(segDist / 2));
      for (let s = 1; s <= sub; s += 1) {
        const t = s / sub;
        dense.push([p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]);
      }
    } else {
      const p0 = pts[Math.max(0, i - 1)];
      const p3 = pts[Math.min(n - 1, i + 2)];
      const sub = Math.max(12, Math.ceil(segDist / 2));
      for (let s = 1; s <= sub; s += 1) {
        dense.push(catmullRomPoint(p0, p1, p2, p3, s / sub));
      }
    }
  }

  const out = [[dense[0][0], dense[0][1]]];
  let accum = 0;
  let prev = dense[0];
  for (let i = 1; i < dense.length; i += 1) {
    const cur = dense[i];
    let d = dist(prev, cur);
    while (accum + d >= safeStep) {
      const remain = safeStep - accum;
      const t = d > 0 ? remain / d : 0;
      const nx = prev[0] + (cur[0] - prev[0]) * t;
      const ny = prev[1] + (cur[1] - prev[1]) * t;
      out.push([nx, ny]);
      prev = [nx, ny];
      d = dist(prev, cur);
      accum = 0;
    }
    accum += d;
    prev = cur;
  }

  const lastInput = pts[pts.length - 1];
  const lastOut = out[out.length - 1];
  if (dist(lastOut, lastInput) > 0.5) {
    out.push([lastInput[0], lastInput[1]]);
  }
  return out;
}

/**
 * مدقّق مسار الكتابة التفاعلي:
 * - يفحص البداية ضمن tol
 * - يستوفي move كل 4 وحدات
 * - يمنع القفز والكتابة العكسية (k من min(i+3, len-1) إلى i)
 * - يرفض عند الخروج عن tol * 2
 * - في up(): يحسب totalLen الفعلي ويشترط i >= path.length - 1 && travel >= totalLen * 0.6
 */
export function createValidator(glyph, tol = 26) {
  const strokes = Array.isArray(glyph?.strokes) ? glyph.strokes : [];
  const anyOrder = Boolean(glyph?.anyOrder);
  const compiled = strokes.map((s) => {
    if (Array.isArray(s.dot)) {
      return { kind: 'dot', dot: [s.dot[0], s.dot[1]], path: [[s.dot[0], s.dot[1]]], totalLen: 0 };
    }
    const path = resample(s, 6);
    const totalLen = polylineLength(path);
    return { kind: 'path', sharp: Boolean(s.sharp), path, totalLen };
  });

  const done = new Set();
  let active = null;

  const getCandidateIndices = () => {
    if (anyOrder) {
      const rem = [];
      for (let idx = 0; idx < compiled.length; idx += 1) {
        if (!done.has(idx)) rem.push(idx);
      }
      return rem;
    }
    for (let idx = 0; idx < compiled.length; idx += 1) {
      if (!done.has(idx)) return [idx];
    }
    return [];
  };

  const resetAttempt = () => { active = null; };
  const reset = () => {
    done.clear();
    active = null;
  };

  const down = (x, y) => {
    const pt = [Number(x), Number(y)];
    const cands = getCandidateIndices();
    if (!cands.length) return { ok: false, reason: 'done', complete: true };

    let bestIdx = -1;
    let bestD = Infinity;
    for (const idx of cands) {
      const s = compiled[idx];
      const anchor = s.kind === 'dot' ? s.dot : s.path[0];
      if (!anchor) continue;
      const d = dist(pt, anchor);
      if (d <= tol && d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    }

    if (bestIdx === -1) {
      const firstCand = compiled[cands[0]];
      return {
        ok: false,
        reason: 'start',
        hintPoint: firstCand ? (firstCand.kind === 'dot' ? firstCand.dot : firstCand.path[0]) : null
      };
    }

    const chosen = compiled[bestIdx];
    active = {
      idx: bestIdx,
      kind: chosen.kind,
      dot: chosen.dot || null,
      path: chosen.path,
      totalLen: chosen.totalLen,
      i: 0,
      travel: 0,
      last: pt,
      failed: false
    };

    return {
      ok: true,
      kind: chosen.kind,
      strokeIdx: bestIdx,
      progress: chosen.kind === 'dot' ? 1 : (chosen.path.length > 1 ? 0 : 1)
    };
  };

  const checkSample = (p) => {
    if (!active || active.failed) return { ok: false, reason: 'inactive' };
    if (active.kind === 'dot') {
      const d = dist(p, active.dot);
      if (d > tol * 2) {
        active.failed = true;
        return { ok: false, reason: 'offpath', dist: d };
      }
      return { ok: true, progress: 1, i: 0 };
    }

    const path = active.path;
    const len = path.length;
    const upper = Math.min(active.i + 3, len - 1);
    let matchedK = -1;
    for (let k = upper; k >= active.i; k -= 1) {
      if (dist(p, path[k]) <= tol) {
        matchedK = k;
        break;
      }
    }
    if (matchedK !== -1) {
      active.i = matchedK;
    }

    let minD = dist(p, path[active.i]);
    for (let k = active.i; k <= upper; k += 1) {
      const dk = dist(p, path[k]);
      if (dk < minD) minD = dk;
    }
    if (minD > tol * 2) {
      active.failed = true;
      return { ok: false, reason: 'offpath', dist: minD };
    }

    return { ok: true, i: active.i, progress: len > 1 ? active.i / (len - 1) : 1 };
  };

  const move = (x, y) => {
    if (!active) return { ok: false, reason: 'inactive' };
    if (active.failed) return { ok: false, reason: 'offpath' };
    const cur = [Number(x), Number(y)];
    const prev = active.last;
    const segLen = dist(prev, cur);
    const interpStep = 4;

    if (segLen <= 0.001) return checkSample(cur);

    const steps = Math.max(1, Math.ceil(segLen / interpStep));
    let lastRes = { ok: true, i: active.i, progress: 0 };
    let stepPrev = prev;

    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const p = [
        prev[0] + (cur[0] - prev[0]) * t,
        prev[1] + (cur[1] - prev[1]) * t
      ];
      active.travel += dist(stepPrev, p);
      stepPrev = p;
      lastRes = checkSample(p);
      if (!lastRes.ok) {
        active.last = cur;
        return lastRes;
      }
    }

    active.last = cur;
    return lastRes;
  };

  const up = () => {
    if (!active) return { ok: false, reason: 'inactive', complete: done.size === compiled.length };
    const cur = active;
    active = null;

    if (cur.failed) {
      return {
        ok: false,
        reason: 'offpath',
        strokeIdx: cur.idx,
        complete: done.size === compiled.length,
        doneCount: done.size,
        totalStrokes: compiled.length
      };
    }

    if (cur.kind === 'dot') {
      done.add(cur.idx);
      const complete = done.size === compiled.length;
      return {
        ok: true,
        kind: 'dot',
        strokeIdx: cur.idx,
        complete,
        doneCount: done.size,
        totalStrokes: compiled.length
      };
    }

    const totalLen = polylineLength(cur.path);
    const passed = cur.i >= cur.path.length - 1 && cur.travel >= totalLen * 0.6;
    if (passed) {
      done.add(cur.idx);
      return {
        ok: true,
        kind: 'path',
        strokeIdx: cur.idx,
        complete: done.size === compiled.length,
        doneCount: done.size,
        totalStrokes: compiled.length,
        travel: cur.travel,
        totalLen,
        i: cur.i,
        pathLen: cur.path.length
      };
    }

    return {
      ok: false,
      reason: cur.i < cur.path.length - 1 ? 'incomplete' : 'short',
      strokeIdx: cur.idx,
      complete: false,
      doneCount: done.size,
      totalStrokes: compiled.length,
      travel: cur.travel,
      totalLen,
      i: cur.i,
      pathLen: cur.path.length
    };
  };

  return {
    tol,
    anyOrder,
    compiled,
    down,
    move,
    up,
    reset,
    resetAttempt,
    getCandidateIndices,
    getDoneIndices: () => [...done],
    isComplete: () => compiled.length > 0 && done.size === compiled.length,
    getPath: (idx) => compiled[idx]?.path || [],
    getTotalLen: (idx) => compiled[idx]?.totalLen || 0
  };
}

function defaultWritingStore() {
  return {
    schema: 1,
    glyphs: {},
    prefs: { tolerance: 26, hand: 'right' },
    updatedAt: localDateStr()
  };
}

function readWritingStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultWritingStore();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const tol = [26, 20, 14].includes(Number(parsed.prefs?.tolerance)) ? Number(parsed.prefs.tolerance) : 26;
      const hand = parsed.prefs?.hand === 'left' ? 'left' : 'right';
      return {
        schema: 1,
        glyphs: parsed.glyphs && typeof parsed.glyphs === 'object' ? parsed.glyphs : {},
        prefs: { tolerance: tol, hand },
        updatedAt: parsed.updatedAt || localDateStr()
      };
    }
  } catch { /* ignore */ }
  return defaultWritingStore();
}

function writeWritingStore(store) {
  try {
    store.updatedAt = localDateStr();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch { /* ignore quota */ }
  return store;
}

function saveWritingPrefs(patch = {}) {
  const store = readWritingStore();
  if (patch.tolerance !== undefined && [26, 20, 14].includes(Number(patch.tolerance))) {
    store.prefs.tolerance = Number(patch.tolerance);
  }
  if (patch.hand === 'left' || patch.hand === 'right') {
    store.prefs.hand = patch.hand;
  }
  return writeWritingStore(store);
}

function saveGlyphMastery(glyphKey, mode, checks) {
  const store = readWritingStore();
  const prev = store.glyphs[glyphKey] || {};
  const rankOrder = { guided: 1, start: 2, free: 3 };
  const bestTier = (rankOrder[mode] || 1) >= (rankOrder[prev.bestTier] || 0) ? mode : prev.bestTier;
  store.glyphs[glyphKey] = {
    done: true,
    bestTier,
    toleranceUsed: store.prefs.tolerance,
    hand: store.prefs.hand,
    paperVerified: Boolean(checks?.start && checks?.direction && checks?.baseline),
    attempts: (Number(prev.attempts) || 0) + 1,
    lastDate: localDateStr()
  };
  return writeWritingStore(store);
}

function computeRankInfo(masteryStore, glyphKeys) {
  const keys = glyphKeys.filter((k) => Boolean(GLYPHS[k]));
  const total = Math.max(1, keys.length);
  let doneCount = 0;
  let startOrBetter = 0;
  let freeCount = 0;
  keys.forEach((k) => {
    const rec = masteryStore.glyphs?.[k];
    if (rec?.done && rec?.paperVerified !== false) {
      doneCount += 1;
      if (rec.bestTier === 'start' || rec.bestTier === 'free') startOrBetter += 1;
      if (rec.bestTier === 'free') freeCount += 1;
    }
  });

  if (freeCount >= Math.max(1, Math.ceil(total * 0.6))) {
    return { id: 'calligrapher', label: 'خطّاط', badge: '🏅', next: 'أتقنت الكتابة الحرة وتأكيد الورقة والقلم!', doneCount, total };
  }
  if (startOrBetter >= Math.max(1, Math.ceil(total * 0.5)) || doneCount >= total) {
    return { id: 'leader', label: 'قائد', badge: '🛡️', next: 'جرّب وضع «كتابة حرة» لنيل رتبة خطّاط.', doneCount, total };
  }
  return { id: 'trainee', label: 'متدرب', badge: '✍️', next: 'تتبّع الرمز ثم أكّد كتابته ٣ مرات على الكراسة.', doneCount, total };
}

function clientToSvgPoint(svg, clientX, clientY) {
  const ctm = svg.getScreenCTM();
  if (!ctm) return [0, 0];
  const inv = ctm.inverse();
  if (typeof DOMPoint === 'function') {
    const p = new DOMPoint(clientX, clientY).matrixTransform(inv);
    return [p.x, p.y];
  }
  const p = svg.createSVGPoint();
  p.x = clientX;
  p.y = clientY;
  const transformed = p.matrixTransform(inv);
  return [transformed.x, transformed.y];
}

function pointsToAttr(pts) {
  return pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

function pathToSvgD(pts) {
  if (!pts || !pts.length) return '';
  return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

function simplifyRecordedStroke(pts, minDist = 8) {
  if (pts.length <= 2) return pts.map((p) => [Math.round(p[0]), Math.round(p[1])]);
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    if (dist(out[out.length - 1], pts[i]) >= minDist) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out.map((p) => [Math.round(p[0]), Math.round(p[1])]);
}

function getAllGlyphKeysFromLesson(lesson, activeExample, forceAll = false) {
  if (forceAll) return Object.keys(GLYPHS);
  if (Array.isArray(lesson?.glyphKeys) && lesson.glyphKeys.length) {
    const filtered = lesson.glyphKeys.filter((k) => Boolean(GLYPHS[k]));
    if (filtered.length) return filtered;
  }
  if (activeExample?.glyphKey && GLYPHS[activeExample.glyphKey]) {
    return [activeExample.glyphKey, ...Object.keys(GLYPHS).filter((k) => k !== activeExample.glyphKey)];
  }
  return ['line_v', 'check', 'alif', 'ba', 'cross', 'qmark'];
}

export function renderWritingLab(container, { lesson = {}, activeExample = null, examMode = false, recordOnly = false, onComplete } = {}) {
  const initialStore = readWritingStore();
  const isCalibrationView = Boolean(recordOnly || lesson?.recordMode);
  const glyphKeys = getAllGlyphKeysFromLesson(lesson, activeExample, isCalibrationView);

  let activeIdx = 0;
  if (activeExample?.glyphKey) {
    const found = glyphKeys.indexOf(activeExample.glyphKey);
    if (found >= 0) activeIdx = found;
  } else if (typeof activeExample?.glyphIndex === 'number' && activeExample.glyphIndex >= 0 && activeExample.glyphIndex < glyphKeys.length) {
    activeIdx = activeExample.glyphIndex;
  }

  let supportMode = examMode ? 'free' : 'guided'; // guided | start | free
  let tolerance = initialStore.prefs.tolerance;
  let hand = initialStore.prefs.hand;
  let recordMode = isCalibrationView;
  let recStrokes = [];
  let recSharp = false;
  let recAnyOrder = false;
  let recLivePts = [];
  let recPointerId = null;

  let validator = null;
  let activePointerId = null;
  let livePts = [];
  let demoRafId = 0;
  let statusText = '';
  let statusTone = 'neutral';
  let pendingPaperKey = null;
  let paperChecks = { start: false, direction: false, baseline: false };
  let sessionConfirmed = new Set();
  let completedFired = false;

  const stopDemo = () => {
    if (demoRafId) {
      cancelAnimationFrame(demoRafId);
      demoRafId = 0;
    }
    const bead = container.querySelector('#wlDemoBead');
    if (bead) bead.setAttribute('visibility', 'hidden');
  };

  const getCurrentKey = () => glyphKeys[activeIdx] || glyphKeys[0];
  const getCurrentGlyph = () => GLYPHS[getCurrentKey()];

  const resetValidator = () => {
    stopDemo();
    const g = getCurrentGlyph();
    validator = createValidator(g, tolerance);
    livePts = [];
    activePointerId = null;
  };

  const buildSvgLayersHtml = () => {
    const gridHtml = `
      <g class="wl-grid" aria-hidden="true">
        <line x1="16" y1="60" x2="284" y2="60" class="wl-line-asc" />
        <line x1="16" y1="130" x2="284" y2="130" class="wl-line-mid" />
        <line x1="16" y1="${BASELINE_Y}" x2="284" y2="${BASELINE_Y}" class="wl-line-base" />
        <line x1="16" y1="252" x2="284" y2="252" class="wl-line-desc" />
        <text x="280" y="193" class="wl-base-lbl" direction="rtl" text-anchor="start">السطر</text>
      </g>
    `;
    return `
      <svg id="wlSvg" class="wl-svg" viewBox="0 0 ${VIEW_SIZE} ${VIEW_SIZE}" role="img" aria-label="لوحة كتابة رخصة القلم">
        ${gridHtml}
        <g id="wlGuideLayer" class="wl-guide-layer"></g>
        <g id="wlDoneLayer" class="wl-done-layer"></g>
        <g id="wlRecordLayer" class="wl-record-layer"></g>
        <polyline id="wlLiveInk" class="wl-live-ink" fill="none" stroke-linecap="round" stroke-linejoin="round" points=""></polyline>
        <circle id="wlDemoBead" class="wl-demo-bead" r="9" cx="-30" cy="-30" visibility="hidden"></circle>
      </svg>
    `;
  };

  const svgEl = () => container.querySelector('#wlSvg');

  const createSvgEl = (tag, attrs = {}) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  };

  const paintRecordLayer = () => {
    const layer = container.querySelector('#wlRecordLayer');
    if (!layer) return;
    layer.textContent = '';
    recStrokes.forEach((st) => {
      if (st.dot) {
        layer.appendChild(createSvgEl('circle', {
          cx: st.dot[0],
          cy: st.dot[1],
          r: 10,
          class: 'wl-rec-dot'
        }));
      } else if (st.pts?.length) {
        layer.appendChild(createSvgEl('polyline', {
          points: pointsToAttr(st.pts),
          class: 'wl-rec-stroke',
          fill: 'none'
        }));
        st.pts.forEach((p, idx) => {
          layer.appendChild(createSvgEl('circle', {
            cx: p[0],
            cy: p[1],
            r: idx === 0 ? 5 : 3,
            class: idx === 0 ? 'wl-rec-pt-start' : 'wl-rec-pt'
          }));
        });
      }
    });
    const jsonBox = container.querySelector('#wlRecordJson');
    if (jsonBox) {
      const glyph = getCurrentGlyph();
      const payload = {
        name: glyph.name,
        ...(glyph.sample ? { sample: glyph.sample } : {}),
        ...(recAnyOrder ? { anyOrder: true } : {}),
        strokes: recStrokes.map((st) => (st.dot ? { dot: st.dot } : { ...(st.sharp ? { sharp: true } : {}), pts: st.pts }))
      };
      jsonBox.value = JSON.stringify(payload);
    }
  };

  const paintGuidesAndDone = () => {
    const guideLayer = container.querySelector('#wlGuideLayer');
    const doneLayer = container.querySelector('#wlDoneLayer');
    if (!guideLayer || !doneLayer || !validator) return;

    guideLayer.textContent = '';
    doneLayer.textContent = '';

    if (recordMode) {
      validator.compiled.forEach((s) => {
        if (s.kind === 'dot') {
          guideLayer.appendChild(createSvgEl('circle', { cx: s.dot[0], cy: s.dot[1], r: 10, class: 'wl-guide-dot-faint' }));
        } else {
          guideLayer.appendChild(createSvgEl('path', { d: pathToSvgD(s.path), class: 'wl-guide-path-faint' }));
        }
      });
      paintRecordLayer();
      return;
    }

    const doneSet = new Set(validator.getDoneIndices());
    const candidates = new Set(validator.getCandidateIndices());

    validator.compiled.forEach((s, idx) => {
      const isDone = doneSet.has(idx);
      const isActiveCand = candidates.has(idx);

      if (isDone) {
        if (s.kind === 'dot') {
          doneLayer.appendChild(createSvgEl('circle', { cx: s.dot[0], cy: s.dot[1], r: 12, class: 'wl-done-dot' }));
        } else {
          doneLayer.appendChild(createSvgEl('path', { d: pathToSvgD(s.path), class: 'wl-done-path' }));
        }
        return;
      }

      if (supportMode === 'guided') {
        if (s.kind === 'dot') {
          guideLayer.appendChild(createSvgEl('circle', {
            cx: s.dot[0],
            cy: s.dot[1],
            r: 18,
            class: `wl-guide-dot-ring ${isActiveCand ? 'is-pulse' : ''}`
          }));
          guideLayer.appendChild(createSvgEl('circle', { cx: s.dot[0], cy: s.dot[1], r: 7, class: 'wl-start-core' }));
        } else if (s.path.length) {
          guideLayer.appendChild(createSvgEl('path', {
            d: pathToSvgD(s.path),
            class: `wl-guide-path ${isActiveCand ? 'is-next' : 'is-later'}`
          }));
          if (isActiveCand) {
            const p0 = s.path[0];
            const pEnd = s.path[s.path.length - 1];
            guideLayer.appendChild(createSvgEl('circle', { cx: p0[0], cy: p0[1], r: 15, class: 'wl-start-halo is-pulse' }));
            guideLayer.appendChild(createSvgEl('circle', { cx: p0[0], cy: p0[1], r: 8, class: 'wl-start-core' }));
            const numTxt = createSvgEl('text', { x: p0[0], y: p0[1] + 4, class: 'wl-start-num' });
            numTxt.textContent = toAr(idx + 1);
            guideLayer.appendChild(numTxt);
            guideLayer.appendChild(createSvgEl('circle', { cx: pEnd[0], cy: pEnd[1], r: 5, class: 'wl-end-dot' }));
          }
        }
      } else if (supportMode === 'start' && isActiveCand) {
        const anchor = s.kind === 'dot' ? s.dot : s.path[0];
        if (anchor) {
          guideLayer.appendChild(createSvgEl('circle', { cx: anchor[0], cy: anchor[1], r: 14, class: 'wl-start-halo is-pulse' }));
          guideLayer.appendChild(createSvgEl('circle', { cx: anchor[0], cy: anchor[1], r: 6, class: 'wl-start-core' }));
          const numTxt = createSvgEl('text', { x: anchor[0], y: anchor[1] + 4, class: 'wl-start-num' });
          numTxt.textContent = toAr(idx + 1);
          guideLayer.appendChild(numTxt);
        }
      }
    });
  };

  const setLiveInk = (pts, strokeClass = 'wl-live-ink') => {
    const liveEl = container.querySelector('#wlLiveInk');
    if (!liveEl) return;
    liveEl.setAttribute('class', strokeClass);
    liveEl.setAttribute('points', pts.length ? pointsToAttr(pts) : '');
  };

  const updateStatusBar = (msg, tone = 'neutral') => {
    statusText = msg;
    statusTone = tone;
    const bar = container.querySelector('#wlStatusBar');
    if (!bar) return;
    bar.className = `wl-status wl-status-${tone}`;
    bar.textContent = msg;
  };

  const playStrokeDemo = () => {
    stopDemo();
    const bead = container.querySelector('#wlDemoBead');
    if (!bead || !validator || !validator.compiled.length) return;
    const cands = validator.getCandidateIndices();
    const idx = cands.length ? cands[0] : 0;
    const stroke = validator.compiled[idx];
    if (!stroke) return;

    bead.setAttribute('visibility', 'visible');
    if (stroke.kind === 'dot') {
      bead.setAttribute('cx', String(stroke.dot[0]));
      bead.setAttribute('cy', String(stroke.dot[1]));
      setTimeout(() => bead.setAttribute('visibility', 'hidden'), 650);
      return;
    }

    const path = stroke.path;
    const totalMs = Math.min(1800, Math.max(700, stroke.totalLen * 6));
    const started = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - started) / totalMs);
      const pos = t * (path.length - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(path.length - 1, i0 + 1);
      const frac = pos - i0;
      const x = path[i0][0] + (path[i1][0] - path[i0][0]) * frac;
      const y = path[i0][1] + (path[i1][1] - path[i0][1]) * frac;
      bead.setAttribute('cx', String(x));
      bead.setAttribute('cy', String(y));
      if (t < 1) {
        demoRafId = requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          bead.setAttribute('visibility', 'hidden');
          demoRafId = 0;
        }, 280);
      }
    };
    demoRafId = requestAnimationFrame(tick);
  };

  const pulseStartHint = (hintPt) => {
    const guideLayer = container.querySelector('#wlGuideLayer');
    if (!guideLayer || !hintPt) return;
    const ring = createSvgEl('circle', { cx: hintPt[0], cy: hintPt[1], r: 22, class: 'wl-hint-flash' });
    guideLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 700);
  };

  const paintPaperGate = () => {
    const slot = container.querySelector('#wlPaperGateSlot');
    if (!slot) return;
    if (recordMode || !pendingPaperKey || pendingPaperKey !== getCurrentKey()) {
      slot.innerHTML = '';
      return;
    }
    const g = GLYPHS[pendingPaperKey];
    const allChecked = Boolean(paperChecks.start && paperChecks.direction && paperChecks.baseline);
    slot.innerHTML = `
      <div class="wl-paper-gate" id="wlPaperGate" role="region" aria-label="تأكيد الورقة والقلم">
        <div class="wl-paper-gate-head">
          <span class="wl-paper-sample">${escHtml(g.sample || g.name)}</span>
          <div>
            <strong>📝 انقلها للكراسة الآن</strong>
            <p>اكتب «${escHtml(g.name)}» <strong>٣ مرات على السطر</strong>، والثالثة بلا نموذج، وضع دائرة حول الأجمل.</p>
          </div>
        </div>
        <div class="wl-paper-checks">
          <label class="wl-paper-check">
            <input type="checkbox" data-wl-paper-check="start" ${paperChecks.start ? 'checked' : ''} />
            <span>البداية صحيحة</span>
          </label>
          <label class="wl-paper-check">
            <input type="checkbox" data-wl-paper-check="direction" ${paperChecks.direction ? 'checked' : ''} />
            <span>الاتجاه صحيح</span>
          </label>
          <label class="wl-paper-check">
            <input type="checkbox" data-wl-paper-check="baseline" ${paperChecks.baseline ? 'checked' : ''} />
            <span>على السطر</span>
          </label>
        </div>
        <button class="btn btn-green btn-full mt-10" type="button" id="wlApproveBadgeBtn" ${allChecked ? '' : 'disabled'}>
          ✅ اعتمد الشارة
        </button>
      </div>
    `;

    slot.querySelectorAll('[data-wl-paper-check]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const k = cb.dataset.wlPaperCheck;
        paperChecks[k] = Boolean(e.target.checked);
        const btn = slot.querySelector('#wlApproveBadgeBtn');
        if (btn) {
          btn.disabled = !(paperChecks.start && paperChecks.direction && paperChecks.baseline);
        }
      });
    });

    slot.querySelector('#wlApproveBadgeBtn')?.addEventListener('click', () => {
      if (!(paperChecks.start && paperChecks.direction && paperChecks.baseline)) return;
      const key = pendingPaperKey;
      const approvedGlyph = GLYPHS[key];
      const store = saveGlyphMastery(key, supportMode, paperChecks);
      sessionConfirmed.add(key);
      pendingPaperKey = null;
      paperChecks = { start: false, direction: false, baseline: false };

      const rank = computeRankInfo(store, glyphKeys);
      playChime();
      showToast(`🏅 تم اعتماد شارة «${approvedGlyph.name}»!`);
      updateStatusBar(`تم اعتماد إتقان «${approvedGlyph.name}» — رتبتك الحالية: ${rank.label}.`, 'ok');
      paintPaperGate();
      paintRankCard();
      refreshGlyphStrip();

      if (!completedFired && sessionConfirmed.size >= Math.min(3, glyphKeys.length) && typeof onComplete === 'function') {
        completedFired = true;
        const pct = Math.min(100, Math.round((sessionConfirmed.size / glyphKeys.length) * 100));
        onComplete({
          score: Math.max(85, pct),
          starsEarned: supportMode === 'free' ? 3 : 2
        });
      }
    });
  };

  const renderPrepCardHtml = () => {
    if (recordMode || !lesson?.showPrepCard) return '';
    return `
      <section class="wl-prep-card" id="wlPrepCard" aria-label="تجهيز القلم">
        <div class="wl-prep-head">
          <h3>✏️ تجهيز القلم <small>(دقيقتان قبل الكتابة)</small></h3>
          <div class="wl-hand-toggle" role="group" aria-label="اختيار اليد">
            <button class="wl-chip-btn ${hand === 'right' ? 'is-active' : ''}" type="button" data-wl-hand="right">يمين ✋</button>
            <button class="wl-chip-btn ${hand === 'left' ? 'is-active' : ''}" type="button" data-wl-hand="left">يسار 🤚</button>
          </div>
        </div>
        <div class="wl-tricks-grid">
          <div class="wl-trick-item">
            <span class="wl-trick-num">١</span>
            <strong>اقرص واقلب</strong>
            <small>اقرص القلم بالإبهام والسبابة واقلبه ليستند برفق.</small>
          </div>
          <div class="wl-trick-item">
            <span class="wl-trick-num">٢</span>
            <strong>الكنز المخفي</strong>
            <small>منديل صغير مطوي تحت الخنصر والبنصر لثبات المسكة.</small>
          </div>
          <div class="wl-trick-item">
            <span class="wl-trick-num">٣</span>
            <strong>قلم قصير ٥–٧ سم</strong>
            <small>يساعد على تحكم أدق وتخفيف شدّ الأصابع.</small>
          </div>
        </div>
        <div class="wl-prep-note">
          👨‍👦 <strong>لولي الأمر:</strong> لا تغيّر مسكة القلم بقوة في أسبوع الامتحان — يكفي ٥ دقائق إحماء هادئ يوميًا.
          ${hand === 'left' ? '<br/>🤚 <strong>ملاحظة لليد اليسرى:</strong> أمِل الكراسة قليلًا لليمين حتى يرى السطر بوضوح.' : ''}
        </div>
      </section>
    `;
  };

  const bindCanvasEvents = () => {
    const svg = svgEl();
    if (!svg) return;

    const handleDown = (e) => {
      if (!e.isPrimary) return;
      e.preventDefault();
      stopDemo();
      const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);

      if (recordMode) {
        recPointerId = e.pointerId;
        recLivePts = [[x, y]];
        try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        setLiveInk(recLivePts, 'wl-live-ink is-record');
        return;
      }

      if (!validator || validator.isComplete()) return;
      const res = validator.down(x, y);
      if (!res.ok) {
        if (res.reason === 'start') {
          playBoop();
          updateStatusBar('ابدأ من النقطة المضيئة برقم الحركة.', 'warn');
          pulseStartHint(res.hintPoint);
        }
        return;
      }

      activePointerId = e.pointerId;
      livePts = [[x, y]];
      try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (res.kind === 'dot') {
        setLiveInk([[x, y], [x + 0.1, y + 0.1]], 'wl-live-ink is-ok');
      } else {
        setLiveInk(livePts, 'wl-live-ink is-ok');
      }
      updateStatusBar('ممتاز! واصل الحركة بهدوء على المسار.', 'neutral');
    };

    const handleMove = (e) => {
      if (!e.isPrimary) return;
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      const batch = events.length ? events : [e];

      if (recordMode) {
        if (recPointerId !== e.pointerId) return;
        e.preventDefault();
        batch.forEach((ev) => {
          recLivePts.push(clientToSvgPoint(svg, ev.clientX, ev.clientY));
        });
        setLiveInk(recLivePts, 'wl-live-ink is-record');
        return;
      }

      if (activePointerId !== e.pointerId || !validator) return;
      e.preventDefault();

      let rejected = false;
      for (const ev of batch) {
        const [x, y] = clientToSvgPoint(svg, ev.clientX, ev.clientY);
        livePts.push([x, y]);
        const r = validator.move(x, y);
        if (!r.ok) {
          rejected = true;
          break;
        }
      }

      if (rejected) {
        playBoop();
        validator.resetAttempt();
        activePointerId = null;
        setLiveInk(livePts, 'wl-live-ink is-bad');
        updateStatusBar('خرجت عن المسار قليلًا — حاول مرة أخرى بهدوء.', 'bad');
        setTimeout(() => {
          if (activePointerId === null) setLiveInk([]);
        }, 260);
        return;
      }

      setLiveInk(livePts, 'wl-live-ink is-ok');
    };

    const handleUp = (e) => {
      if (!e.isPrimary) return;

      if (recordMode) {
        if (recPointerId !== e.pointerId) return;
        e.preventDefault();
        const [x, y] = clientToSvgPoint(svg, e.clientX, e.clientY);
        recLivePts.push([x, y]);
        const len = polylineLength(recLivePts);
        if (len < 12) {
          recStrokes.push({ dot: [Math.round(x), Math.round(y)] });
        } else {
          recStrokes.push({ sharp: recSharp, pts: simplifyRecordedStroke(recLivePts, 8) });
        }
        recPointerId = null;
        recLivePts = [];
        setLiveInk([]);
        playPop();
        paintRecordLayer();
        return;
      }

      if (activePointerId !== e.pointerId || !validator) return;
      e.preventDefault();
      activePointerId = null;
      const res = validator.up();
      setLiveInk([]);

      if (!res.ok) {
        playBoop();
        if (res.reason === 'incomplete' || res.reason === 'short') {
          updateStatusBar('أكمل المسار حتى نقطة النهاية بثبات.', 'warn');
        } else if (res.reason === 'offpath') {
          updateStatusBar('خرجت عن المسار — أعد المحاولة بهدوء.', 'bad');
        }
        return;
      }

      paintGuidesAndDone();
      if (res.complete) {
        // بوابة تأكيد الورقة والقلم: لا نحفظ في ananas:writing:v1 قبل اعتماد ولي الأمر للمربعات الثلاثة
        pendingPaperKey = getCurrentKey();
        paperChecks = { start: false, direction: false, baseline: false };
        playPop();
        updateStatusBar(`أحسنت على الشاشة! الآن انقل «${getCurrentGlyph().name}» للكراسة لاعتماد الشارة.`, 'warn');
        paintPaperGate();
      } else {
        playPop();
        updateStatusBar(`خطوة صحيحة (${toAr(res.doneCount)} / ${toAr(res.totalStrokes)}) — أكمل الجزء التالي.`, 'ok');
      }
    };

    const handleCancel = (e) => {
      if (!e.isPrimary) return;
      if (recordMode && recPointerId === e.pointerId) {
        recPointerId = null;
        recLivePts = [];
        setLiveInk([]);
        return;
      }
      if (activePointerId === e.pointerId && validator) {
        validator.resetAttempt();
        activePointerId = null;
        livePts = [];
        setLiveInk([]);
      }
    };

    svg.addEventListener('pointerdown', handleDown);
    svg.addEventListener('pointermove', handleMove);
    svg.addEventListener('pointerup', handleUp);
    svg.addEventListener('pointercancel', handleCancel);
  };

  const refreshGlyphStrip = () => {
    const store = readWritingStore();
    container.querySelectorAll('[data-wl-glyph-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.wlGlyphIdx);
      const key = glyphKeys[idx];
      const rec = store.glyphs?.[key];
      const verified = Boolean(rec?.done && rec?.paperVerified !== false);
      btn.classList.toggle('is-active', idx === activeIdx);
      btn.classList.toggle('is-mastered', verified);
      const mark = btn.querySelector('.wl-g-mark');
      if (mark) mark.textContent = verified ? '✓' : toAr(idx + 1);
    });
  };

  const paintRankCard = () => {
    const slot = container.querySelector('#wlRankSlot');
    if (!slot || recordMode) return;
    const store = readWritingStore();
    const rank = computeRankInfo(store, glyphKeys);
    const pct = Math.round((rank.doneCount / rank.total) * 100);
    const tiers = [
      { id: 'trainee', label: 'متدرب' },
      { id: 'leader', label: 'قائد' },
      { id: 'calligrapher', label: 'خطّاط' }
    ];
    const activeTierIdx = tiers.findIndex((t) => t.id === rank.id);

    slot.innerHTML = `
      <div class="wl-rank-card">
        <div class="wl-rank-head">
          <div class="wl-rank-title">
            <span class="wl-rank-badge" aria-hidden="true">${rank.badge}</span>
            <div>
              <strong>رخصة القلم • الرتبة: ${escHtml(rank.label)}</strong>
              <small>${escHtml(rank.next)}</small>
            </div>
          </div>
          <span class="wl-rank-score">${toAr(rank.doneCount)} / ${toAr(rank.total)}</span>
        </div>
        <div class="wl-tier-track" aria-label="مسار رتب رخصة القلم">
          ${tiers.map((t, i) => `
            <span class="wl-tier-pill ${i <= activeTierIdx ? 'is-reached' : ''} ${i === activeTierIdx ? 'is-current' : ''}">${escHtml(t.label)}</span>
          `).join('<span class="wl-tier-arrow" aria-hidden="true">←</span>')}
        </div>
        <div class="progress-track mt-10" aria-label="نسبة إتقان الرموز">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  };

  const draw = () => {
    const glyph = getCurrentGlyph();
    const store = readWritingStore();
    resetValidator();

    const glyphButtons = glyphKeys.map((k, idx) => {
      const g = GLYPHS[k];
      const rec = store.glyphs?.[k];
      const verified = Boolean(rec?.done && rec?.paperVerified !== false);
      return `
        <button class="wl-glyph-btn ${idx === activeIdx ? 'is-active' : ''} ${verified ? 'is-mastered' : ''}" type="button" data-wl-glyph-idx="${idx}">
          <span class="wl-g-mark">${verified ? '✓' : toAr(idx + 1)}</span>
          <span class="wl-naskh-txt">${escHtml(g.name)}</span>
        </button>
      `;
    }).join('');

    const defaultMsg = recordMode
      ? 'وضع المعايرة (ولي الأمر): ارسم المسار أو انقر لوضع نقطة، ثم انسخ الإحداثيات.'
      : supportMode === 'guided'
        ? `تتبّع «${glyph.name}» من النقطة المضيئة باتجاه السهم.`
        : supportMode === 'start'
          ? `اكتب «${glyph.name}» مستعينًا بنقطة البداية والسطر.`
          : `اختبر ثباتك: اكتب «${glyph.name}» على السطر بدون دليل.`;

    container.innerHTML = `
      <div class="wl-shell" data-hand="${hand}">
        ${renderPrepCardHtml()}

        <div class="lab-header">
          <h3>${recordMode ? '🛠️ معايرة رخصة القلم (خاص بولي الأمر)' : '✍️ رخصة القلم — تدريب الكتابة التفاعلي'}</h3>
          ${recordMode ? `<a class="btn btn-outline btn-sm" href="#/foundation/writing-01-exam-basics">↩️ عودة للتدريب</a>` : ''}
        </div>

        ${recordMode ? '' : '<div id="wlRankSlot"></div>'}

        <div class="wl-glyph-strip" role="tablist" aria-label="اختيار الرمز أو الحرف">
          ${glyphButtons}
        </div>

        ${recordMode ? '' : `
          <div class="wl-prefs-bar">
            <div class="wl-pref-group" role="group" aria-label="مستوى الدقة والتسامح">
              <span class="wl-pref-lbl">الدقة:</span>
              ${TOLERANCE_LEVELS.map((lv) => `
                <button class="wl-chip-btn ${tolerance === lv.value ? 'is-active' : ''}" type="button" data-wl-tol="${lv.value}">${lv.label} ${lv.arVal}</button>
              `).join('')}
            </div>
            <div class="wl-pref-group" role="group" aria-label="اليد المستخدمة">
              <span class="wl-pref-lbl">اليد:</span>
              <button class="wl-chip-btn ${hand === 'right' ? 'is-active' : ''}" type="button" data-wl-hand="right">يمين ✋</button>
              <button class="wl-chip-btn ${hand === 'left' ? 'is-active' : ''}" type="button" data-wl-hand="left">يسار 🤚</button>
            </div>
          </div>

          <div class="wl-mode-row" role="group" aria-label="مستوى المساعدة">
            <button class="btn btn-sm ${supportMode === 'guided' ? 'btn-primary' : 'btn-outline'}" type="button" data-wl-mode="guided">توجيه كامل</button>
            <button class="btn btn-sm ${supportMode === 'start' ? 'btn-primary' : 'btn-outline'}" type="button" data-wl-mode="start">بداية فقط</button>
            <button class="btn btn-sm ${supportMode === 'free' ? 'btn-primary' : 'btn-outline'}" type="button" data-wl-mode="free">كتابة حرة</button>
          </div>
        `}

        <div class="wl-board-wrap">
          <div class="wl-board-head">
            <strong class="wl-naskh-txt">${glyph.sample ? `<span class="wl-head-sample">${escHtml(glyph.sample)}</span> ` : ''}${escHtml(glyph.name)}</strong>
            <span>${toAr(glyph.strokes.length)} ${glyph.strokes.length === 1 ? 'حركة' : 'حركات'}${glyph.anyOrder ? ' • بأي ترتيب' : ''}</span>
          </div>
          <div class="wl-canvas-frame">
            ${buildSvgLayersHtml()}
          </div>
          <div id="wlStatusBar" class="wl-status wl-status-${statusTone}">${escHtml(statusText || defaultMsg)}</div>
        </div>

        <div id="wlPaperGateSlot"></div>

        <div class="wl-actions">
          <button class="btn btn-blue btn-sm" type="button" id="wlDemoBtn" ${recordMode ? 'disabled' : ''}>▶ شاهد الحركة</button>
          <button class="btn btn-outline btn-sm" type="button" id="wlResetBtn">↺ إعادة المحاولة</button>
          <button class="btn btn-gold btn-sm" type="button" id="wlNextBtn">التالي ←</button>
        </div>

        ${recordMode ? `
          <div class="wl-record-panel">
            <div class="wl-rec-controls">
              <label class="wl-check-lbl"><input type="checkbox" id="wlRecSharp" ${recSharp ? 'checked' : ''} /> زوايا حادة (sharp)</label>
              <label class="wl-check-lbl"><input type="checkbox" id="wlRecAnyOrder" ${recAnyOrder ? 'checked' : ''} /> بأي ترتيب (anyOrder)</label>
              <button class="btn btn-outline btn-sm" type="button" id="wlRecUndoBtn">↩️ تراجع</button>
              <button class="btn btn-outline btn-sm" type="button" id="wlRecClearBtn">مسح التسجيل</button>
              <button class="btn btn-green btn-sm" type="button" id="wlRecCopyBtn">📋 نسخ الإحداثيات</button>
            </div>
            <textarea id="wlRecordJson" class="field-input ltr-box wl-rec-json wl-naskh-txt" readonly placeholder='{"name":"...","strokes":[]}'></textarea>
          </div>
        ` : ''}
      </div>
    `;

    paintRankCard();
    paintGuidesAndDone();
    paintPaperGate();
    bindCanvasEvents();
    bindUiEvents();

    if (!recordMode && supportMode === 'guided' && !validator.isComplete() && !pendingPaperKey) {
      setTimeout(() => playStrokeDemo(), 220);
    }
  };

  const bindUiEvents = () => {
    container.querySelectorAll('[data-wl-glyph-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        activeIdx = Number(btn.dataset.wlGlyphIdx) || 0;
        statusText = '';
        statusTone = 'neutral';
        pendingPaperKey = null;
        paperChecks = { start: false, direction: false, baseline: false };
        recStrokes = [];
        draw();
      });
    });

    container.querySelectorAll('[data-wl-tol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        tolerance = Number(btn.dataset.wlTol) || 26;
        saveWritingPrefs({ tolerance });
        statusText = `تم ضبط مستوى الدقة: ${btn.textContent.trim()}`;
        statusTone = 'neutral';
        draw();
      });
    });

    container.querySelectorAll('[data-wl-hand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        hand = btn.dataset.wlHand === 'left' ? 'left' : 'right';
        saveWritingPrefs({ hand });
        draw();
      });
    });

    container.querySelectorAll('[data-wl-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        supportMode = btn.dataset.wlMode;
        statusText = '';
        statusTone = 'neutral';
        pendingPaperKey = null;
        paperChecks = { start: false, direction: false, baseline: false };
        draw();
      });
    });

    container.querySelector('#wlDemoBtn')?.addEventListener('click', () => {
      playPop();
      playStrokeDemo();
    });

    container.querySelector('#wlResetBtn')?.addEventListener('click', () => {
      playPop();
      if (recordMode) {
        recStrokes = [];
        paintRecordLayer();
        return;
      }
      pendingPaperKey = null;
      paperChecks = { start: false, direction: false, baseline: false };
      paintPaperGate();
      resetValidator();
      setLiveInk([]);
      paintGuidesAndDone();
      updateStatusBar(`أعد كتابة «${getCurrentGlyph().name}» بثبات.`, 'neutral');
    });

    container.querySelector('#wlNextBtn')?.addEventListener('click', () => {
      playPop();
      activeIdx = (activeIdx + 1) % glyphKeys.length;
      statusText = '';
      statusTone = 'neutral';
      pendingPaperKey = null;
      paperChecks = { start: false, direction: false, baseline: false };
      recStrokes = [];
      draw();
    });

    container.querySelector('#wlRecSharp')?.addEventListener('change', (e) => {
      recSharp = Boolean(e.target.checked);
    });
    container.querySelector('#wlRecAnyOrder')?.addEventListener('change', (e) => {
      recAnyOrder = Boolean(e.target.checked);
      paintRecordLayer();
    });
    container.querySelector('#wlRecUndoBtn')?.addEventListener('click', () => {
      playPop();
      recStrokes.pop();
      paintRecordLayer();
    });
    container.querySelector('#wlRecClearBtn')?.addEventListener('click', () => {
      playPop();
      recStrokes = [];
      paintRecordLayer();
    });
    container.querySelector('#wlRecCopyBtn')?.addEventListener('click', async () => {
      const box = container.querySelector('#wlRecordJson');
      if (!box) return;
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(box.value);
          copied = true;
        }
      } catch { /* fallback */ }
      if (!copied) {
        box.select();
        try { copied = document.execCommand('copy'); } catch { /* ignore */ }
      }
      playChime();
      showToast(copied ? '📋 تم نسخ إحداثيات المعايرة!' : 'حدّد النص وانسخه يدويًا.');
    });
  };

  draw();

  return {
    getGlyphKey: getCurrentKey,
    getValidator: () => validator,
    destroy: () => stopDemo()
  };
}
