/**
 * معمل «موقف وقرار» (Scenario Lab) — مختبر البطل أناناس V9-B
 * قصة موقف حياتي يختار فيها الطفل تصرفًا ويرى نتيجته الفورية،
 * لمادة «اكتشف والقيم» ودروس الأخلاق والسلوك الصحيح.
 */
import { toAr, escHtml, renderSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function shuffleChoicesOnce(choices) {
  const arr = (Array.isArray(choices) ? choices : []).map((ch, origIdx) => ({ ...ch, origIdx }));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function renderScenarioLab(container, { lesson, onComplete } = {}) {
  const scenarios = Array.isArray(lesson.scenarios) ? lesson.scenarios : [];
  if (!scenarios.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800;">لا توجد مواقف مضافة لهذا الدرس بعد.</p>`;
    return;
  }

  let idx = 0;
  let pickedIdx = -1;
  const solvedSet = new Set();
  const shuffledCache = new Map();
  let completedOnce = false;

  const getShuffledChoices = (scIdx) => {
    if (!shuffledCache.has(scIdx)) {
      shuffledCache.set(scIdx, shuffleChoicesOnce(scenarios[scIdx]?.choices));
    }
    return shuffledCache.get(scIdx);
  };

  const draw = () => {
    const sc = scenarios[idx];
    const choices = getShuffledChoices(idx);
    const chosen = pickedIdx >= 0 ? choices[pickedIdx] : null;
    const isRight = Boolean(chosen?.isBest);

    container.innerHTML = `
      <div class="lab-header">
        <h3>🧭 معمل موقف وقرار (${toAr(idx + 1)} / ${toAr(scenarios.length)})</h3>
        ${sc.audioKey ? renderSpeakBtn(sc.audioKey, 'اسمع الموقف') : ''}
      </div>

      <div class="scn-card">
        <div class="scn-icon" aria-hidden="true">${escHtml(sc.icon || '🌟')}</div>
        <div class="scn-body">
          <h4>${escHtml(sc.title || 'فكّر قبل أن تختار')}</h4>
          <p>${escHtml(sc.situation || '')}</p>
        </div>
      </div>

      <div class="scn-choices">
        ${choices.map((ch, cIdx) => {
          let cls = 'scn-choice-btn';
          if (pickedIdx === cIdx) cls += ch.isBest ? ' is-best' : ' is-retry';
          return `
            <button class="${cls}" type="button" data-scn-choice="${cIdx}">
              <span class="scn-choice-ico" aria-hidden="true">${escHtml(ch.icon || '🔹')}</span>
              <span class="scn-choice-txt">${escHtml(ch.label || '')}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${chosen ? `
        <div class="scn-result ${isRight ? 'is-ok' : 'is-warn'}">
          <div class="scn-result-title">${isRight ? '🌟 نتيجة رائعة!' : '🤔 فكّر مرة أخرى:'}</div>
          <p>${escHtml(chosen.outcome || '')}</p>
        </div>
      ` : ''}

      <div class="ns-controls-row mt-10">
        <button class="btn btn-outline btn-sm" type="button" id="scnPrevBtn" ${idx === 0 ? 'disabled' : ''}>➡️ الموقف السابق</button>
        <span class="quiz-progress">أنجزت: ${toAr(solvedSet.size)} / ${toAr(scenarios.length)}</span>
        <button class="btn btn-primary btn-sm" type="button" id="scnNextBtn" ${idx === scenarios.length - 1 ? 'disabled' : ''}>الموقف التالي ⬅️</button>
      </div>
    `;

    container.querySelectorAll('[data-scn-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedIdx = Number(btn.dataset.scnChoice);
        const choice = choices[pickedIdx];
        if (choice?.isBest) {
          playChime();
          solvedSet.add(idx);
          if (solvedSet.size === scenarios.length && !completedOnce) {
            completedOnce = true;
            onComplete?.({ score: 100, starsEarned: 3 });
          }
        } else {
          playBoop();
        }
        draw();
      });
    });

    container.querySelector('#scnPrevBtn')?.addEventListener('click', () => {
      if (idx > 0) { idx -= 1; pickedIdx = -1; playPop(); draw(); }
    });
    container.querySelector('#scnNextBtn')?.addEventListener('click', () => {
      if (idx < scenarios.length - 1) { idx += 1; pickedIdx = -1; playPop(); draw(); }
    });
  };

  draw();
}
