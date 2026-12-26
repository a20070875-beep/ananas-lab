/**
 * معمل مصفوفات الضرب (Array Lab) — مختبر البطل أناناس V8
 * - جميع الأرقام بالأرقام العربية (٠-٩) إلزاميًا.
 * - وضع المصفوفة البصرية (عدّ الصفوف والأعمدة بالنقر).
 * - لعبة التحقق بالخطوط المتقاطعة (نقاط تقاطع خطوط أفقية ورأسية — أسلوب ياباني ممتع).
 * - وضع الجمع المتكرر الموازي للتأسيس.
 */
import { toAr, arToEnDigits, escHtml, renderSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function buildCrossLinesSvg(rows, cols, tappedSet) {
  const padX = 48;
  const padY = 44;
  const stepX = cols > 1 ? Math.min(58, 280 / (cols - 1)) : 0;
  const stepY = rows > 1 ? Math.min(48, 190 / (rows - 1)) : 0;
  const gridW = stepX * Math.max(0, cols - 1);
  const gridH = stepY * Math.max(0, rows - 1);
  const width = Math.max(260, gridW + padX * 2);
  const height = Math.max(180, gridH + padY * 2);
  const startX = (width - gridW) / 2;
  const startY = (height - gridH) / 2;

  let lines = '';
  // Horizontal lines (rows) — Teal
  for (let r = 0; r < rows; r += 1) {
    const y = startY + r * stepY;
    lines += `<line x1="${startX - 24}" y1="${y}" x2="${startX + gridW + 24}" y2="${y}" stroke="#0f766e" stroke-width="5" stroke-linecap="round" opacity="0.78" />`;
    lines += `<text x="${startX - 32}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="900" fill="#0f766e">${toAr(r + 1)}</text>`;
  }
  // Vertical lines (cols) — Amber/Orange
  for (let c = 0; c < cols; c += 1) {
    const x = startX + c * stepX;
    lines += `<line x1="${x}" y1="${startY - 22}" x2="${x}" y2="${startY + gridH + 22}" stroke="#d97706" stroke-width="5" stroke-linecap="round" opacity="0.78" />`;
    lines += `<text x="${x}" y="${startY - 28}" text-anchor="middle" font-size="14" font-weight="900" fill="#b45309">${toAr(c + 1)}</text>`;
  }

  // Intersection nodes
  let nodes = '';
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const id = `${r}-${c}`;
      const cx = startX + c * stepX;
      const cy = startY + r * stepY;
      const active = tappedSet.has(id);
      nodes += `
        <circle class="cross-node" data-node-id="${id}" cx="${cx}" cy="${cy}"
          r="${active ? 12 : 9}" fill="${active ? '#16a34a' : '#fff'}"
          stroke="${active ? '#14532d' : '#0284c7'}" stroke-width="3" />
      `;
    }
  }

  return `<svg class="cross-lines-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="لعبة الخطوط المتقاطعة">${lines}${nodes}</svg>`;
}

export function renderArrayLab(container, { lesson, activeExample, onComplete } = {}) {
  let rows = Math.min(9, Math.max(1, Number(activeExample?.rows ?? lesson.defaultRows ?? 3)));
  let cols = Math.min(9, Math.max(1, Number(activeExample?.cols ?? lesson.defaultCols ?? 4)));
  let mode = lesson.defaultArrayMode === 'lines' ? 'lines' : 'grid'; // 'grid' | 'lines'
  let countedDots = new Set();
  let countedNodes = new Set();
  let verifiedCount = 0;

  const isFoundation = lesson.subject === 'foundation';

  const draw = () => {
    const product = rows * cols;
    const repeatedSum = Array(rows).fill(toAr(cols)).join(' + ');

    let visualHtml = '';
    if (mode === 'grid') {
      visualHtml = `
        <div class="array-grid-wrap">
          <div style="font-size:0.88rem; font-weight:800; color:#475569; margin-bottom:8px;">
            اضغط على كل قطعة أناناس لتعدّها! تم عدّ: <strong style="color:#0f766e;">${toAr(countedDots.size)}</strong> من <strong>${toAr(product)}</strong>
          </div>
          ${Array.from({ length: rows }).map((_, r) => `
            <div class="array-row">
              <span class="array-row-label" title="الصف ${toAr(r + 1)}">${toAr(r + 1)}</span>
              ${Array.from({ length: cols }).map((__, c) => {
                const key = `${r}-${c}`;
                const isCounted = countedDots.has(key);
                return `<button class="array-dot ${isCounted ? 'counted' : ''}" type="button" data-dot-id="${key}" aria-label="عنصر ${toAr(r + 1)}، ${toAr(c + 1)}">${isCounted ? '✓' : '🍍'}</button>`;
              }).join('')}
            </div>
          `).join('')}
        </div>
      `;
    } else {
      visualHtml = `
        <div class="cross-lines-wrap">
          <div style="font-size:0.9rem; font-weight:800; color:#0c4a6e; margin-bottom:8px;">
            ✖️ <strong>لعبة التحقق بالخطوط المتقاطعة:</strong>
            <span style="color:#0f766e;">${toAr(rows)} خطوط أفقية</span> ×
            <span style="color:#b45309;">${toAr(cols)} خطوط رأسية</span> —
            اضغط كل نقطة تقاطع! (${toAr(countedNodes.size)} / ${toAr(product)})
          </div>
          ${buildCrossLinesSvg(rows, cols, countedNodes)}
          <div style="margin-top:8px;">
            <button class="btn btn-outline btn-sm" type="button" id="linesRevealBtn">✨ عدّ كل النقاط تلقائيًا</button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="lab-header">
        <h3>${isFoundation ? '➕ معمل الجمع المتكرر' : '🧮 معمل المصفوفات والخطوط المتقاطعة'}</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>

      <div class="array-controls">
        <div class="stepper-box">
          <label>عدد الصفوف (المجموعات)</label>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="rowsMinusBtn" aria-label="تقليل الصفوف">−</button>
            <span class="stepper-val">${toAr(rows)}</span>
            <button class="stepper-btn" type="button" id="rowsPlusBtn" aria-label="زيادة الصفوف">+</button>
          </div>
        </div>
        <div class="stepper-box">
          <label>عدد الأعمدة (في كل صف)</label>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="colsMinusBtn" aria-label="تقليل الأعمدة">−</button>
            <span class="stepper-val">${toAr(cols)}</span>
            <button class="stepper-btn" type="button" id="colsPlusBtn" aria-label="زيادة الأعمدة">+</button>
          </div>
        </div>
      </div>

      <div class="array-equation">
        <div class="array-eq-main">
          ${isFoundation
            ? `${repeatedSum} = <span id="eqResult">؟</span>`
            : `${toAr(rows)} × ${toAr(cols)} = <span id="eqResult">${countedDots.size === product || countedNodes.size === product ? toAr(product) : '؟'}</span>`}
        </div>
        <div class="array-eq-sub">
          ${isFoundation
            ? `(${toAr(rows)} مجموعات × ${toAr(cols)} في كل مجموعة)`
            : `بالجمع المتكرر: ${repeatedSum}`}
        </div>
      </div>

      <div class="array-stage-tabs">
        <button class="btn btn-sm ${mode === 'grid' ? 'btn-primary' : 'btn-outline'}" type="button" id="tabGridBtn">🍍 مصفوفة القطع</button>
        <button class="btn btn-sm ${mode === 'lines' ? 'btn-orange' : 'btn-outline'}" type="button" id="tabLinesBtn">✖️ لعبة الخطوط المتقاطعة</button>
      </div>

      ${visualHtml}

      <div class="array-challenge-box">
        <div style="font-weight:900; margin-bottom:8px; color:#166534;">
          ✍️ اكتب الناتج بالأرقام لتحصل على نجمة التحقق:
        </div>
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:8px;">
          <input class="array-answer-input" id="arrayAnsInput" inputmode="numeric" placeholder="؟" aria-label="اكتب الناتج" />
          <button class="btn btn-green btn-sm" type="button" id="arrayCheckBtn">✅ تحقّق</button>
          <button class="btn btn-outline btn-sm" type="button" id="arraySwapBtn">🔁 بدّل الصف والأعمدة</button>
        </div>
        <div id="arrayCheckMsg" style="margin-top:8px; font-weight:800;"></div>
      </div>
    `;

    container.querySelector('#rowsMinusBtn')?.addEventListener('click', () => {
      if (rows > 1) { rows -= 1; countedDots.clear(); countedNodes.clear(); playPop(); draw(); }
    });
    container.querySelector('#rowsPlusBtn')?.addEventListener('click', () => {
      if (rows < 7) { rows += 1; countedDots.clear(); countedNodes.clear(); playPop(); draw(); }
    });
    container.querySelector('#colsMinusBtn')?.addEventListener('click', () => {
      if (cols > 1) { cols -= 1; countedDots.clear(); countedNodes.clear(); playPop(); draw(); }
    });
    container.querySelector('#colsPlusBtn')?.addEventListener('click', () => {
      if (cols < 8) { cols += 1; countedDots.clear(); countedNodes.clear(); playPop(); draw(); }
    });

    container.querySelector('#tabGridBtn')?.addEventListener('click', () => {
      playPop(); mode = 'grid'; draw();
    });
    container.querySelector('#tabLinesBtn')?.addEventListener('click', () => {
      playPop(); mode = 'lines'; draw();
    });

    container.querySelector('#arraySwapBtn')?.addEventListener('click', () => {
      const tmp = rows; rows = Math.min(7, cols); cols = Math.min(8, tmp);
      countedDots.clear(); countedNodes.clear();
      playChime(); draw();
    });

    container.querySelectorAll('[data-dot-id]').forEach((dot) => {
      dot.addEventListener('click', () => {
        const id = dot.dataset.dotId;
        if (countedDots.has(id)) countedDots.delete(id);
        else countedDots.add(id);
        playPop();
        if (countedDots.size === product) playChime();
        draw();
      });
    });

    container.querySelectorAll('[data-node-id]').forEach((node) => {
      node.addEventListener('click', () => {
        const id = node.dataset.nodeId;
        countedNodes.add(id);
        playPop();
        if (countedNodes.size === product) playChime();
        draw();
      });
    });

    container.querySelector('#linesRevealBtn')?.addEventListener('click', () => {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) countedNodes.add(`${r}-${c}`);
      }
      playChime();
      draw();
    });

    container.querySelector('#arrayCheckBtn')?.addEventListener('click', () => {
      const raw = container.querySelector('#arrayAnsInput')?.value || '';
      const val = Number(arToEnDigits(raw).trim());
      const msg = container.querySelector('#arrayCheckMsg');
      if (val === product) {
        playChime();
        verifiedCount += 1;
        const eq = container.querySelector('#eqResult');
        if (eq) eq.textContent = toAr(product);
        msg.innerHTML = `<span style="color:#166534;">🌟 رائع يا بطل! ${toAr(rows)} × ${toAr(cols)} = ${toAr(product)} صحيح تمامًا!</span>`;
        if (typeof onComplete === 'function' && verifiedCount >= 1) {
          onComplete({ score: 100, starsEarned: 3 });
        }
      } else {
        playBoop();
        msg.innerHTML = `<span style="color:#9a3412;">💪 جرّب عدّ النقاط في ${mode === 'lines' ? 'الخطوط المتقاطعة' : 'المصفوفة'} ثم اكتب الناتج مرة أخرى!</span>`;
      }
    });
  };

  draw();
}
