/**
 * خريطة السير المرئية لتأسيس الإنجليزي — مختبر البطل أناناس V9-D
 * ١٨ محطة متعرّجة في ٤ جزر (الأصوات ١–٦، دمج الحروف ٧–١٠، الحركات الطويلة ١١–١٦، القراءة ١٧–١٨)
 * مناسبة تمامًا لعرض 390px دون أي تمرير أفقي (إزاحة ±48px بحد أقصى).
 */
import { toAr, escHtml } from '../utils.js';

const ISLANDS = [
  { id: 'sounds', title: '🏝️ جزيرة الأصوات', range: [1, 6], cls: 'island-1' },
  { id: 'blend', title: '🤝 جزيرة دمج الحروف', range: [7, 10], cls: 'island-2' },
  { id: 'vowels', title: '🪄 جزيرة الحركات الطويلة', range: [11, 16], cls: 'island-3' },
  { id: 'read', title: '📖 جزيرة القراءة', range: [17, 18], cls: 'island-4' }
];

const ZIGZAG_OFFSETS = [0, 44, 0, -44];

function shortStationLabel(title) {
  const cleaned = String(title || '').replace(/^\d+\.\s*/, '').trim();
  if (cleaned.length <= 26) return cleaned;
  return `${cleaned.slice(0, 24).trim()}…`;
}

export function renderEnglishPathMap(lessons, lessonProgress = {}) {
  const ready = (lessons || []).filter((l) => Boolean(l.path));
  if (!ready.length) return '';

  // تحديد المحطة الحالية (أول درس غير مكتمل — دون أي قفل على الباقي)
  let currentIdx = ready.findIndex((l) => !lessonProgress?.[l.id]?.completed);
  if (currentIdx === -1) currentIdx = ready.length - 1;
  const currentLesson = ready[currentIdx];
  const currentHref = `#/foundation/${currentLesson.slug}`;

  const completedCount = ready.filter((l) => Boolean(lessonProgress?.[l.id]?.completed)).length;
  const pct = Math.round((completedCount / ready.length) * 100);

  let stationsGlobalIdx = 0;
  const islandsHtml = ISLANDS.map((isl) => {
    const slice = ready.slice(isl.range[0] - 1, isl.range[1]);
    if (!slice.length) return '';
    const nodesHtml = slice.map((l) => {
      const idx = stationsGlobalIdx;
      const num = idx + 1;
      stationsGlobalIdx += 1;
      const isDone = Boolean(lessonProgress?.[l.id]?.completed);
      const isCurrent = idx === currentIdx && !isDone;
      const offset = ZIGZAG_OFFSETS[idx % ZIGZAG_OFFSETS.length];
      const href = `#/foundation/${l.slug}`;
      const stateCls = isDone ? 'is-done' : isCurrent ? 'is-current' : 'is-upcoming';
      const marker = isDone ? '⭐' : toAr(num);
      const coachAttr = isCurrent ? ' data-coach-target="path-current"' : '';

      return `
        <div class="pm-node-row" style="--pm-offset:${offset}px;">
          <a class="pm-node ${stateCls}" href="${href}"${coachAttr} aria-label="محطة ${toAr(num)}: ${escHtml(l.title)}">
            ${isCurrent ? `<span class="pm-start-pill">ابدأ هنا</span>` : ''}
            <span class="pm-circle">${marker}</span>
            <span class="pm-label">
              <strong>${toAr(num)}. <bdi dir="ltr">${escHtml(shortStationLabel(l.title))}</bdi></strong>
              ${isDone ? `<small>مكتمل (${toAr(lessonProgress[l.id]?.bestScore || 100)}٪)</small>` : ''}
            </span>
          </a>
        </div>
      `;
    }).join('');

    return `
      <div class="pm-island ${isl.cls}">
        <div class="pm-island-head">
          <h4>${isl.title}</h4>
          <span>${toAr(isl.range[0])}–${toAr(isl.range[1])}</span>
        </div>
        <div class="pm-track">
          ${nodesHtml}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="path-map-wrap" dir="rtl">
      <div class="pm-top-card">
        <div class="pm-progress-meta">
          <strong>رحلة تأسيس الإنجليزي (${toAr(completedCount)} / ${toAr(ready.length)})</strong>
          <span>${toAr(pct)}٪</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <a class="btn btn-gold btn-lg btn-full pm-continue-btn" href="${currentHref}">
          ▶️ أكمل رحلتي (${toAr(currentIdx + 1)}. <bdi dir="ltr">${escHtml(shortStationLabel(currentLesson.title))}</bdi>)
        </a>
      </div>
      <div class="pm-islands-stack">
        ${islandsHtml}
      </div>
    </div>
  `;
}
