/**
 * معمل «رتّب الخطوات» بالنقر بالترتيب (Order Lab) — مختبر البطل أناناس V9-B
 * مناسب لخطوات الوضوء والصلاة، أحداث السيرة النبوية، وأركان الإيمان، وتسلسل المقاطع.
 * جميع الأرقام عربية هندية (٠-٩) عبر toAr().
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function deterministicShuffle(items) {
  const arr = items.map((item, idx) => ({ ...item, originalIdx: idx }));
  if (arr.length <= 1) return arr;
  if (arr.length === 2) return [arr[1], arr[0]];
  const out = [];
  for (let i = 1; i < arr.length; i += 2) out.push(arr[i]);
  for (let i = 0; i < arr.length; i += 2) out.push(arr[i]);
  return out.reverse();
}

export function renderOrderLabEnhanced(container, { lesson, activeExample, onComplete } = {}) {
  const orderTask = activeExample?.orderTask || lesson.orderTask;
  if (!orderTask || !Array.isArray(orderTask.items) || !orderTask.items.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800;">لا توجد مهمة ترتيب في هذا الدرس.</p>`;
    return;
  }

  const targetItems = orderTask.items.map((it) => (typeof it === 'string' ? { text: it } : it));
  const bankItems = deterministicShuffle(targetItems);
  let chosen = [];
  let checked = false;
  let lastResults = [];
  let hintShown = false;
  let completedOnce = false;

  const draw = () => {
    const firstItem = targetItems[0];
    container.innerHTML = `
      <div class="lab-header">
        <h3>🔢 ${escHtml(orderTask.title || 'رتّب الخطوات بالترتيب الصحيح')}</h3>
        ${orderTask.audioKey ? renderSpeakBtn(orderTask.audioKey, 'اسمع التعليمات') : ''}
      </div>
      <p class="ol-subtitle">
        اضغط على البطاقات بالترتيب الصحيح من <strong>${toAr(1)}</strong> إلى <strong>${toAr(targetItems.length)}</strong>:
      </p>

      <div class="order-slots ol-slots">
        ${targetItems.map((_, slotIdx) => {
          const bankIdx = chosen[slotIdx];
          const item = bankIdx !== undefined ? bankItems[bankIdx] : null;
          const resCls = checked
            ? (lastResults[slotIdx] ? 'correct' : 'wrong')
            : (item ? 'filled' : '');
          return `
            <div class="order-slot ol-slot ${resCls}">
              <span class="slot-num">${toAr(slotIdx + 1)}</span>
              ${item?.icon ? `<span class="ol-slot-ico" aria-hidden="true">${escHtml(item.icon)}</span>` : ''}
              <span class="ol-slot-txt">${item ? escHtml(item.text) : 'اختر الخطوة المناسبة...'}</span>
              ${item?.audioKey ? renderSpeakBtn(item.audioKey, `استمع: ${item.text}`) : ''}
              ${checked ? `<span aria-hidden="true">${lastResults[slotIdx] ? '✅' : '❌'}</span>` : ''}
            </div>
          `;
        }).join('')}
      </div>

      <div class="order-bank ol-bank">
        ${bankItems.map((it, bIdx) => {
          const used = chosen.includes(bIdx);
          return `
            <div class="ol-chip-wrap ${used ? 'is-used' : ''}">
              <button class="order-chip ol-chip ${used ? 'is-used' : ''}" type="button" data-bank-idx="${bIdx}" ${used ? 'disabled' : ''}>
                ${escHtml(it.icon ? `${it.icon} ` : '')}${escHtml(it.text)}
              </button>
              ${it.audioKey ? renderSpeakBtn(it.audioKey, `استمع: ${it.text}`) : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${hintShown ? `<div class="ol-hint">💡 تلميح: أول خطوة هي <strong>${escHtml(firstItem.icon || '')} ${escHtml(firstItem.text)}</strong>.</div>` : ''}
      <div id="orderFeedback" class="mt-10"></div>

      <div class="ns-controls-row mt-10">
        <button class="btn btn-outline btn-sm" type="button" id="orderUndoBtn" ${!chosen.length ? 'disabled' : ''}>↩️ تراجع</button>
        <button class="btn btn-outline btn-sm" type="button" id="orderResetBtn">🔄 إعادة</button>
        <button class="btn btn-outline btn-sm" type="button" id="orderHintBtn">💡 تلميح</button>
        <button class="btn btn-green btn-sm" type="button" id="orderCheckBtn" ${chosen.length < targetItems.length ? 'disabled' : ''}>✅ تحقّق</button>
        ${orderTask.audioKey ? renderLabeledSpeakBtn(orderTask.audioKey, 'اسمع المطلوب', 'btn btn-blue btn-sm') : ''}
      </div>
    `;

    container.querySelectorAll('.ol-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const bIdx = Number(chip.dataset.bankIdx);
        if (chosen.includes(bIdx) || chosen.length >= targetItems.length) return;
        playPop();
        checked = false;
        chosen.push(bIdx);
        draw();
      });
    });

    container.querySelector('#orderUndoBtn')?.addEventListener('click', () => {
      playPop(); checked = false; chosen.pop(); draw();
    });
    container.querySelector('#orderResetBtn')?.addEventListener('click', () => {
      playPop(); checked = false; chosen = []; lastResults = []; draw();
    });
    container.querySelector('#orderHintBtn')?.addEventListener('click', () => {
      playPop(); hintShown = true; draw();
    });
    container.querySelector('#orderCheckBtn')?.addEventListener('click', () => {
      checked = true;
      lastResults = chosen.map((bIdx, slotIdx) => bankItems[bIdx].originalIdx === slotIdx);
      const correctCount = lastResults.filter(Boolean).length;
      draw();
      const fb = container.querySelector('#orderFeedback');
      if (correctCount === targetItems.length) {
        playChime();
        fb.innerHTML = `<div class="quiz-feedback ok">🌟 ممتاز يا بطل! رتّبت جميع الخطوات (${toAr(correctCount)} / ${toAr(targetItems.length)}) بالترتيب الصحيح!</div>`;
        if (!completedOnce) {
          completedOnce = true;
          onComplete?.({ score: 100, starsEarned: 3 });
        }
      } else {
        playBoop();
        fb.innerHTML = `<div class="quiz-feedback bad">👏 أحسنت! أصبت في ${toAr(correctCount)} من ${toAr(targetItems.length)}. راجع الأماكن التي عليها ❌ وأعد الترتيب!</div>`;
      }
    });
  };

  draw();
}
