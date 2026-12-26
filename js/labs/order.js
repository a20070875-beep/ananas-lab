/**
 * معمل الترتيب (Order Lab) — لترتيب أركان الإيمان أو خطوات الصلاة والأحداث
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function deterministicShuffle(items) {
  // خلط واضح وثابت حتى لا تبدو العناصر مرتبة قبل أن يبدأ أنس
  const arr = items.map((item, idx) => ({ ...item, originalIdx: idx }));
  if (arr.length <= 2) return arr.reverse();
  const order = [];
  for (let i = 1; i < arr.length; i += 2) order.push(arr[i]);
  for (let i = 0; i < arr.length; i += 2) order.push(arr[i]);
  return order.reverse();
}

export function renderOrderLab(container, { lesson, activeExample, onComplete } = {}) {
  const orderTask = activeExample?.orderTask || lesson.orderTask;
  if (!orderTask || !Array.isArray(orderTask.items) || !orderTask.items.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800;">لا توجد مهمة ترتيب في هذا الدرس.</p>`;
    return;
  }

  const targetItems = orderTask.items.map((it) => (typeof it === 'string' ? { text: it } : it));
  const bankItems = deterministicShuffle(targetItems);
  let chosen = []; // array of bankIndices
  let checked = false;
  let lastResults = [];

  const draw = () => {
    container.innerHTML = `
      <div class="lab-header">
        <h3>🔢 ${escHtml(orderTask.title || 'رتّب الخطوات بالترتيب الصحيح')}</h3>
        ${orderTask.audioKey ? renderSpeakBtn(orderTask.audioKey, 'اسمع التعليمات') : ''}
      </div>
      <p style="margin:0 0 10px; font-weight:800; color:#475569;">
        اضغط على البطاقات بالترتيب الصحيح من <strong>${toAr(1)}</strong> إلى <strong>${toAr(targetItems.length)}</strong>:
      </p>

      <div class="order-slots">
        ${targetItems.map((_, slotIdx) => {
          const bankIdx = chosen[slotIdx];
          const item = bankIdx !== undefined ? bankItems[bankIdx] : null;
          const resCls = checked
            ? (lastResults[slotIdx] ? 'correct' : 'wrong')
            : (item ? 'filled' : '');
          return `
            <div class="order-slot ${resCls}">
              <span class="slot-num">${toAr(slotIdx + 1)}</span>
              <span style="flex:1;">${item ? escHtml(item.text) : 'اضغط بطاقة لوضعها هنا...'}</span>
              ${item?.audioKey ? renderSpeakBtn(item.audioKey, `استمع: ${item.text}`) : ''}
              ${checked ? `<span aria-hidden="true">${lastResults[slotIdx] ? '✅' : '❌'}</span>` : ''}
            </div>
          `;
        }).join('')}
      </div>

      <div class="order-bank">
        ${bankItems.map((it, bIdx) => {
          const used = chosen.includes(bIdx);
          return `
            <button class="order-chip" type="button" data-bank-idx="${bIdx}" ${used ? 'disabled' : ''}>
              ${escHtml(it.icon ? `${it.icon} ` : '')}${escHtml(it.text)}
            </button>
          `;
        }).join('')}
      </div>

      <div id="orderFeedback"></div>

      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:12px;">
        <button class="btn btn-outline btn-sm" type="button" id="orderUndoBtn" ${!chosen.length ? 'disabled' : ''}>↩️ تراجع عن الأخيرة</button>
        <button class="btn btn-outline btn-sm" type="button" id="orderResetBtn">🔄 إعادة الترتيب</button>
        <button class="btn btn-green btn-sm" type="button" id="orderCheckBtn" ${chosen.length < targetItems.length ? 'disabled' : ''}>✅ تحقّق من ترتيبي</button>
        ${orderTask.audioKey ? renderLabeledSpeakBtn(orderTask.audioKey, 'اسمع المطلوب', 'btn btn-blue btn-sm') : ''}
      </div>
    `;

    container.querySelectorAll('.order-chip').forEach((chip) => {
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
      playPop();
      checked = false;
      chosen.pop();
      draw();
    });

    container.querySelector('#orderResetBtn')?.addEventListener('click', () => {
      playPop();
      checked = false;
      chosen = [];
      lastResults = [];
      draw();
    });

    container.querySelector('#orderCheckBtn')?.addEventListener('click', () => {
      checked = true;
      lastResults = chosen.map((bIdx, slotIdx) => bankItems[bIdx].originalIdx === slotIdx);
      const correctCount = lastResults.filter(Boolean).length;
      const score = Math.round((correctCount / targetItems.length) * 100);
      draw();

      const fb = container.querySelector('#orderFeedback');
      if (correctCount === targetItems.length) {
        playChime();
        fb.innerHTML = `<div class="quiz-feedback ok">🌟 ممتاز يا بطل! رتّبت جميع العناصر بشكل صحيح (${toAr(correctCount)} / ${toAr(targetItems.length)})!</div>`;
        if (typeof onComplete === 'function') {
          onComplete({ score: 100, starsEarned: 3 });
        }
      } else {
        playBoop();
        fb.innerHTML = `<div class="quiz-feedback bad">👏 أحسنت! أصبت في ${toAr(correctCount)} من ${toAr(targetItems.length)}. راجع الأماكن التي عليها ❌ وأعد المحاولة!</div>`;
      }
    });
  };

  draw();
}
