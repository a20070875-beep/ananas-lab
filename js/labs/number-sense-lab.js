/**
 * معمل الحس العددي التأسيسي من الصفر (Number Sense Lab) — مختبر البطل أناناس V9-B
 * مستوحى من مناهج سنغافورة (CPA)، اليابان (Sakurambo)، ومونتيسوري (مكعبات دينز).
 * جميع الأرقام الظاهرة عربية هندية (٠-٩) بنسبة ١٠٠٪ عبر toAr().
 * الأوضاع الـ ٥ عبر lesson.labMode:
 *  - "tenframe": إطار العشرة السنغافوري (٠ إلى ١٠)
 *  - "bonds"   : مكونات العدد وأصدقاء الـ ٥ والـ ١٠
 *  - "compare" : ميزان المقارنة التفاعلي (> / < / =) والسابق والتالي
 *  - "make10"  : الجمع بإكمال العشرة الياباني (Sakurambo) والطرح بالشطب
 *  - "regroup" : الآحاد والعشرات بمكعبات دينز مع زر تبديل ١٠ آحاد ↔ ١ عشرة
 */
import { toAr, escHtml, renderSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function renderTenFrameMode(container, { lesson, activeExample, onComplete }) {
  const target = Math.min(10, Math.max(0, Number(activeExample?.target ?? lesson.defaultTarget ?? 7)));
  const filled = new Set();
  const initCount = Math.min(10, Math.max(0, Number(activeExample?.initial ?? 0)));
  for (let i = 0; i < initCount; i += 1) filled.add(i);
  let solvedOnce = false;

  const draw = () => {
    const count = filled.size;
    const empty = 10 - count;
    const row1 = Array.from({ length: 5 }, (_, i) => i);
    const row2 = Array.from({ length: 5 }, (_, i) => i + 5);

    const makeCell = (idx) => {
      const on = filled.has(idx);
      return `<button class="ns-tf-cell ${on ? 'is-on' : ''}" type="button" data-tf-cell="${idx}" aria-label="خانة ${toAr(idx + 1)}">${on ? '🍍' : ''}</button>`;
    };

    container.innerHTML = `
      <div class="lab-header">
        <h3>🔢 إطار العشرة السنغافوري (٠ إلى ١٠)</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="array-equation">
        <div class="array-eq-main">العدد الآن: <span>${toAr(count)}</span></div>
        <div class="array-eq-sub">ممتلئ: <strong>${toAr(count)}</strong> • فارغ ليكمل ١٠: <strong>${toAr(empty)}</strong></div>
      </div>

      <div class="ns-tenframe" role="group" aria-label="إطار العشرة">
        <div class="ns-tf-row">${row1.map(makeCell).join('')}</div>
        <div class="ns-tf-row">${row2.map(makeCell).join('')}</div>
      </div>

      <div class="ns-controls-row">
        <button class="btn btn-gold btn-sm" type="button" id="tfAddOne" ${count >= 10 ? 'disabled' : ''}>➕ أضف ثمرة</button>
        <button class="btn btn-outline btn-sm" type="button" id="tfSubOne" ${count <= 0 ? 'disabled' : ''}>➖ أزل ثمرة</button>
        <button class="btn btn-outline btn-sm" type="button" id="tfClear">🧹 صفّر الإطار (٠)</button>
      </div>

      <div class="array-challenge-box">
        <div style="font-weight:900; color:#166534;">
          🎯 تحدّي البطل: ضع بالضبط <strong>${toAr(target)}</strong> ${target === 0 ? 'ثمار (إطار فارغ!)' : target === 1 ? 'ثمرة أناناس' : 'ثمار أناناس'} داخل الإطار!
        </div>
        <button class="btn btn-green btn-sm mt-10" type="button" id="tfCheckBtn">✅ تحقّق من عددي</button>
        <div id="tfFeedback" class="mt-10"></div>
      </div>
    `;

    container.querySelectorAll('[data-tf-cell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.tfCell);
        if (filled.has(idx)) filled.delete(idx);
        else filled.add(idx);
        playPop();
        draw();
      });
    });

    container.querySelector('#tfAddOne')?.addEventListener('click', () => {
      for (let i = 0; i < 10; i += 1) {
        if (!filled.has(i)) { filled.add(i); break; }
      }
      playPop();
      draw();
    });

    container.querySelector('#tfSubOne')?.addEventListener('click', () => {
      for (let i = 9; i >= 0; i -= 1) {
        if (filled.has(i)) { filled.delete(i); break; }
      }
      playPop();
      draw();
    });

    container.querySelector('#tfClear')?.addEventListener('click', () => {
      filled.clear();
      playPop();
      draw();
    });

    container.querySelector('#tfCheckBtn')?.addEventListener('click', () => {
      const fb = container.querySelector('#tfFeedback');
      if (filled.size === target) {
        playChime();
        fb.innerHTML = `<div class="quiz-feedback ok">🌟 رائع يا بطل! كوّنت العدد <strong>${toAr(target)}</strong> بدقة، وباقي <strong>${toAr(10 - target)}</strong> لتصل إلى ١٠!</div>`;
        if (!solvedOnce) {
          solvedOnce = true;
          onComplete?.({ score: 100, starsEarned: 3 });
        }
      } else {
        playBoop();
        const diff = target - filled.size;
        const tip = diff > 0
          ? `أضف <strong>${toAr(diff)}</strong> ${diff === 1 ? 'ثمرة' : 'ثمار'} أخرى!`
          : `أزل <strong>${toAr(-diff)}</strong> ${-diff === 1 ? 'ثمرة' : 'ثمار'}!`;
        fb.innerHTML = `<div class="quiz-feedback bad">💪 الآن معك ${toAr(filled.size)}. ${tip}</div>`;
      }
    });
  };

  draw();
}

function renderBondsMode(container, { lesson, activeExample, onComplete }) {
  const defaultWhole = Number(activeExample?.whole ?? lesson.defaultWhole ?? 10);
  let whole = Math.min(10, Math.max(2, defaultWhole));
  let partA = Math.min(whole, Math.max(0, Number(activeExample?.partA ?? Math.floor(whole / 2))));
  const discovered = new Set([`${partA}+${whole - partA}`]);
  let completed = false;

  const draw = () => {
    const partB = whole - partA;
    const needed = Math.min(3, whole);
    const friendLabel = whole === 10 ? 'أصدقاء الـ ١٠' : whole === 5 ? 'أصدقاء الـ ٥' : `مكونات العدد ${toAr(whole)}`;

    container.innerHTML = `
      <div class="lab-header">
        <h3>🤝 معمل مكونات العدد (${friendLabel})</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>

      <div class="ns-controls-row" style="margin-bottom:10px;">
        ${[5, 6, 7, 8, 9, 10].map((w) => `
          <button class="btn btn-sm ${whole === w ? 'btn-primary' : 'btn-outline'}" type="button" data-bond-w="${w}">${toAr(w)}</button>
        `).join('')}
      </div>

      <div class="ns-bonds-diagram">
        <div class="ns-bond-whole">
          <small>الكل</small>
          <strong>${toAr(whole)}</strong>
        </div>
        <div class="ns-bond-lines" aria-hidden="true"><span>╱</span><span>╲</span></div>
        <div class="ns-bond-parts">
          <div class="ns-bond-part is-a">
            <small>الجزء الأول</small>
            <strong>${toAr(partA)}</strong>
            <div class="ns-bond-dots">${partA ? '🍍'.repeat(partA) : '٠'}</div>
          </div>
          <div class="ns-bond-part is-b">
            <small>الجزء الثاني</small>
            <strong>${toAr(partB)}</strong>
            <div class="ns-bond-dots">${partB ? '🍓'.repeat(partB) : '٠'}</div>
          </div>
        </div>
      </div>

      <div class="array-equation">
        <div class="array-eq-main">${toAr(partA)} + ${toAr(partB)} = <span>${toAr(whole)}</span></div>
        <div class="array-eq-sub">حرّك ثمرة بين الكوبين لتكتشف زوجًا جديدًا من ${friendLabel}!</div>
      </div>

      <div class="ns-controls-row">
        <button class="btn btn-outline btn-sm" type="button" id="bondToB" ${partA <= 0 ? 'disabled' : ''}>⬅️ انقل ثمرة للجزء الثاني</button>
        <button class="btn btn-gold btn-sm" type="button" id="bondToA" ${partB <= 0 ? 'disabled' : ''}>انقل ثمرة للجزء الأول ➡️</button>
      </div>

      <div class="ns-discovered">
        <strong>الأزواج التي اكتشفتها (${toAr(discovered.size)} / ${toAr(needed)} للتحدي):</strong>
        <div class="ns-pair-chips">
          ${Array.from(discovered).map((p) => {
            const [a, b] = p.split('+');
            return `<span class="ns-pair-chip">${toAr(a)} + ${toAr(b)}</span>`;
          }).join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-bond-w]').forEach((b) => {
      b.addEventListener('click', () => {
        whole = Number(b.dataset.bondW);
        partA = Math.min(partA, whole);
        discovered.clear();
        discovered.add(`${partA}+${whole - partA}`);
        playPop();
        draw();
      });
    });

    const recordPair = () => {
      discovered.add(`${partA}+${whole - partA}`);
      playPop();
      if (discovered.size >= needed && !completed) {
        completed = true;
        playChime();
        onComplete?.({ score: 100, starsEarned: 3 });
      }
      draw();
    };

    container.querySelector('#bondToB')?.addEventListener('click', () => {
      if (partA > 0) { partA -= 1; recordPair(); }
    });
    container.querySelector('#bondToA')?.addEventListener('click', () => {
      if (partA < whole) { partA += 1; recordPair(); }
    });
  };

  draw();
}

function renderCompareMode(container, { lesson, activeExample, onComplete }) {
  const examples = Array.isArray(lesson.examples) && lesson.examples.length
    ? lesson.examples
    : [{ left: 6, right: 4 }, { left: 3, right: 8 }, { left: 5, right: 5 }];
  let exLeft = Number(activeExample?.left ?? examples[0]?.left ?? 6);
  let exRight = Number(activeExample?.right ?? examples[0]?.right ?? 4);
  let solved = false;
  let picked = '';

  const trueSym = () => (exLeft > exRight ? '>' : exLeft < exRight ? '<' : '=');

  const draw = () => {
    const tilt = exLeft > exRight ? 'tilt-left' : exLeft < exRight ? 'tilt-right' : 'tilt-even';
    const prevNum = Math.max(0, exLeft - 1);
    const nextNum = exLeft + 1;

    container.innerHTML = `
      <div class="lab-header">
        <h3>⚖️ ميزان المقارنة (أكبر / أصغر / يساوي)</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>

      <div class="ns-scale ${tilt}">
        <div class="ns-pan">
          <div class="ns-pan-num">${toAr(exLeft)}</div>
          <div class="ns-pan-items">${exLeft ? '🍍'.repeat(Math.min(exLeft, 12)) : '٠'}</div>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="cmpLDec" aria-label="نقص اليمين">−</button>
            <button class="stepper-btn" type="button" id="cmpLInc" aria-label="زد اليمين">+</button>
          </div>
        </div>
        <div class="ns-scale-mid">
          <span class="ns-sym-badge">${picked || '؟'}</span>
        </div>
        <div class="ns-pan">
          <div class="ns-pan-num">${toAr(exRight)}</div>
          <div class="ns-pan-items">${exRight ? '🍍'.repeat(Math.min(exRight, 12)) : '٠'}</div>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="cmpRDec" aria-label="نقص اليسار">−</button>
            <button class="stepper-btn" type="button" id="cmpRInc" aria-label="زد اليسار">+</button>
          </div>
        </div>
      </div>

      <div class="ns-controls-row">
        <button class="btn ${picked === '>' ? 'btn-gold' : 'btn-outline'} ns-sym-btn" type="button" data-cmp-sym=">">&gt; أكبر</button>
        <button class="btn ${picked === '=' ? 'btn-green' : 'btn-outline'} ns-sym-btn" type="button" data-cmp-sym="=">= يساوي</button>
        <button class="btn ${picked === '<' ? 'btn-blue' : 'btn-outline'} ns-sym-btn" type="button" data-cmp-sym="<">&lt; أصغر</button>
      </div>

      <div id="cmpFeedback" class="mt-10"></div>

      <div class="ns-neighbors-box">
        <strong>🚂 السابق والتالي للعدد ${toAr(exLeft)}:</strong>
        <div class="ns-neighbors-row">
          <span class="ns-nb-chip">السابق: <strong>${toAr(prevNum)}</strong></span>
          <span class="ns-nb-chip is-curr">${toAr(exLeft)}</span>
          <span class="ns-nb-chip">التالي: <strong>${toAr(nextNum)}</strong></span>
        </div>
      </div>
    `;

    const clamp = (n) => Math.min(12, Math.max(0, n));
    container.querySelector('#cmpLDec')?.addEventListener('click', () => { exLeft = clamp(exLeft - 1); picked = ''; playPop(); draw(); });
    container.querySelector('#cmpLInc')?.addEventListener('click', () => { exLeft = clamp(exLeft + 1); picked = ''; playPop(); draw(); });
    container.querySelector('#cmpRDec')?.addEventListener('click', () => { exRight = clamp(exRight - 1); picked = ''; playPop(); draw(); });
    container.querySelector('#cmpRInc')?.addEventListener('click', () => { exRight = clamp(exRight + 1); picked = ''; playPop(); draw(); });

    container.querySelectorAll('[data-cmp-sym]').forEach((btn) => {
      btn.addEventListener('click', () => {
        picked = btn.dataset.cmpSym;
        const ok = picked === trueSym();
        draw();
        const fb = container.querySelector('#cmpFeedback');
        if (ok) {
          playChime();
          const words = picked === '>' ? 'أكبر من' : picked === '<' ? 'أصغر من' : 'يساوي';
          fb.innerHTML = `<div class="quiz-feedback ok">🌟 ممتاز يا بطل! ${toAr(exLeft)} <strong>${words}</strong> ${toAr(exRight)} — فم التمساح يفتح دائمًا جهة الأكبر!</div>`;
          if (!solved) {
            solved = true;
            onComplete?.({ score: 100, starsEarned: 3 });
          }
        } else {
          playBoop();
          fb.innerHTML = `<div class="quiz-feedback bad">💪 عدّ الثمار في الكفتين جيدًا! فم العلامة يفتح نحو العدد الأكبر.</div>`;
        }
      });
    });
  };

  draw();
}

function renderMake10Mode(container, { lesson, activeExample, onComplete }) {
  const defaultSub = activeExample?.mode === 'subtract' || lesson.make10SubMode === 'subtract';
  let subMode = defaultSub ? 'sub' : 'add';
  let a = Number(activeExample?.a ?? (subMode === 'sub' ? 9 : 8));
  let b = Number(activeExample?.b ?? (subMode === 'sub' ? 4 : 5));
  let stepDone = false;
  let moved = 0; // for addition: how many transferred to fill 10
  const crossed = new Set(); // for subtraction: which cells crossed out

  const draw = () => {
    if (subMode === 'add') {
      const needFor10 = Math.max(0, 10 - a);
      const canMove = Math.min(needFor10, b);
      const total = a + b;
      const inFirst = a + moved;
      const inSecond = b - moved;
      const isComplete10 = needFor10 > 0 && moved === needFor10;
      const sumUnder10 = total < 10;
      const allMovedUnder10 = sumUnder10 && moved === canMove;

      container.innerHTML = `
        <div class="lab-header">
          <h3>🌸 الجمع بإكمال العشرة الياباني (Sakurambo)</h3>
          ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
        </div>
        <div class="ns-controls-row" style="margin-bottom:8px;">
          <button class="btn btn-sm btn-primary" type="button" id="m10TabAdd">➕ إكمال العشرة</button>
          <button class="btn btn-sm btn-outline" type="button" id="m10TabSub">➖ الطرح بالشطب</button>
        </div>

        <div class="array-equation">
          <div class="array-eq-main">${toAr(a)} + ${toAr(b)} = <span>${(isComplete10 || allMovedUnder10) ? toAr(total) : '؟'}</span></div>
          <div class="array-eq-sub">
            ${sumUnder10
              ? `المجموع أقل من ١٠: انقل <strong>${toAr(canMove)}</strong> لتجمعهم معًا في إطار واحد!`
              : `الكرزة اليابانية: قسّم <strong>${toAr(b)}</strong> إلى (<strong>${toAr(canMove)}</strong> لتكمل ١٠) + (<strong>${toAr(b - canMove)}</strong>)`}
          </div>
        </div>

        <div class="ns-sakurambo-card">
          <span class="ns-sk-pill">${toAr(a)}</span>
          <span class="ns-sk-op">+</span>
          <span class="ns-sk-split">
            <strong>${toAr(b)}</strong>
            <small>↓ ${toAr(canMove)} + ${toAr(b - canMove)}</small>
          </span>
          <span class="ns-sk-op">=</span>
          <span class="ns-sk-res">${isComplete10 ? `١٠ + ${toAr(b - canMove)} = ${toAr(total)}` : allMovedUnder10 ? toAr(total) : sumUnder10 ? 'اجمع الكل' : 'أكمل العشرة أولًا'}</span>
        </div>

        <div class="ns-dual-frames">
          <div>
            <div class="ns-frame-lbl">الإطار الأول (${toAr(inFirst)} / ١٠)</div>
            <div class="ns-tenframe compact">
              <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => `<span class="ns-tf-cell static ${i < inFirst ? 'is-on' : ''}">${i < a ? '🍍' : i < inFirst ? '🍓' : ''}</span>`).join('')}</div>
              <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => { const idx = i + 5; return `<span class="ns-tf-cell static ${idx < inFirst ? 'is-on' : ''}">${idx < a ? '🍍' : idx < inFirst ? '🍓' : ''}</span>`; }).join('')}</div>
            </div>
          </div>
          <div>
            <div class="ns-frame-lbl">الإطار الثاني (${toAr(inSecond)})</div>
            <div class="ns-tenframe compact">
              <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => `<span class="ns-tf-cell static ${i < inSecond ? 'is-b' : ''}">${i < inSecond ? '🍓' : ''}</span>`).join('')}</div>
              <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => { const idx = i + 5; return `<span class="ns-tf-cell static ${idx < inSecond ? 'is-b' : ''}">${idx < inSecond ? '🍓' : ''}</span>`; }).join('')}</div>
            </div>
          </div>
        </div>

        <div class="ns-controls-row">
          <button class="btn btn-gold btn-sm" type="button" id="m10MoveBtn" ${moved >= canMove ? 'disabled' : ''}>🌸 انقل ثمرة لإكمال الـ ١٠ (${toAr(moved)} / ${toAr(canMove)})</button>
          <button class="btn btn-outline btn-sm" type="button" id="m10ResetBtn">🔄 إعادة</button>
        </div>

        ${isComplete10 ? `<div class="quiz-feedback ok mt-10">🌟 عبقري! كوّنا <strong>١٠</strong> كاملة + <strong>${toAr(inSecond)}</strong> = <strong>${toAr(total)}</strong>!</div>` : ''}
        ${allMovedUnder10 ? `<div class="quiz-feedback ok mt-10">🌟 ممتاز! جمعنا <strong>${toAr(a)} + ${toAr(b)} = ${toAr(total)}</strong> (أقل من ١٠)!</div>` : ''}
      `;

      container.querySelector('#m10TabSub')?.addEventListener('click', () => {
        subMode = 'sub'; a = Math.min(10, Math.max(4, a)); b = Math.min(a - 1, Math.max(1, b)); crossed.clear(); playPop(); draw();
      });
      container.querySelector('#m10MoveBtn')?.addEventListener('click', () => {
        if (moved < canMove) {
          moved += 1;
          playPop();
          if (((needFor10 > 0 && moved === needFor10) || (a + b < 10 && moved === canMove)) && !stepDone) {
            stepDone = true;
            playChime();
            onComplete?.({ score: 100, starsEarned: 3 });
          }
          draw();
        }
      });
      container.querySelector('#m10ResetBtn')?.addEventListener('click', () => {
        moved = 0; playPop(); draw();
      });
    } else {
      const startTotal = Math.min(10, Math.max(2, a));
      const takeAway = Math.min(startTotal, Math.max(1, b));
      const left = startTotal - crossed.size;
      const goal = startTotal - takeAway;

      container.innerHTML = `
        <div class="lab-header">
          <h3>✂️ الطرح بالشطب من إطار العشرة</h3>
          ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
        </div>
        <div class="ns-controls-row" style="margin-bottom:8px;">
          <button class="btn btn-sm btn-outline" type="button" id="m10TabAdd">➕ إكمال العشرة</button>
          <button class="btn btn-sm btn-primary" type="button" id="m10TabSub">➖ الطرح بالشطب</button>
        </div>

        <div class="array-equation">
          <div class="array-eq-main">${toAr(startTotal)} − ${toAr(takeAway)} = <span>${crossed.size === takeAway ? toAr(goal) : '؟'}</span></div>
          <div class="array-eq-sub">اشطب بالنقر على <strong>${toAr(takeAway)}</strong> ثمار لترى كم تبقى! (الباقي الآن: <strong>${toAr(left)}</strong>)</div>
        </div>

        <div class="ns-tenframe">
          <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => {
            if (i >= startTotal) return `<span class="ns-tf-cell static"></span>`;
            const isX = crossed.has(i);
            return `<button class="ns-tf-cell ${isX ? 'is-crossed' : 'is-on'}" type="button" data-sub-cell="${i}">${isX ? '✖️' : '🍍'}</button>`;
          }).join('')}</div>
          <div class="ns-tf-row">${Array.from({ length: 5 }, (_, i) => {
            const idx = i + 5;
            if (idx >= startTotal) return `<span class="ns-tf-cell static"></span>`;
            const isX = crossed.has(idx);
            return `<button class="ns-tf-cell ${isX ? 'is-crossed' : 'is-on'}" type="button" data-sub-cell="${idx}">${isX ? '✖️' : '🍍'}</button>`;
          }).join('')}</div>
        </div>

        <div class="ns-controls-row">
          <button class="btn btn-outline btn-sm" type="button" id="subResetBtn">🔄 إعادة الكل</button>
          <button class="btn btn-green btn-sm" type="button" id="subCheckBtn">✅ تحقّق</button>
        </div>
        <div id="subFeedback" class="mt-10"></div>
      `;

      container.querySelector('#m10TabAdd')?.addEventListener('click', () => {
        subMode = 'add'; moved = 0; playPop(); draw();
      });
      container.querySelectorAll('[data-sub-cell]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.subCell);
          if (crossed.has(i)) crossed.delete(i);
          else crossed.add(i);
          playPop();
          draw();
        });
      });
      container.querySelector('#subResetBtn')?.addEventListener('click', () => {
        crossed.clear(); playPop(); draw();
      });
      container.querySelector('#subCheckBtn')?.addEventListener('click', () => {
        const fb = container.querySelector('#subFeedback');
        if (crossed.size === takeAway) {
          playChime();
          fb.innerHTML = `<div class="quiz-feedback ok">🌟 أحسنت! شطبت <strong>${toAr(takeAway)}</strong> فتبقى <strong>${toAr(goal)}</strong>! وعلاقة الجمع بها: <strong>${toAr(goal)} + ${toAr(takeAway)} = ${toAr(startTotal)}</strong>.</div>`;
          if (!stepDone) {
            stepDone = true;
            onComplete?.({ score: 100, starsEarned: 3 });
          }
        } else {
          playBoop();
          fb.innerHTML = `<div class="quiz-feedback bad">💪 المطلوب شطب <strong>${toAr(takeAway)}</strong> ثمار، أنت شطبت <strong>${toAr(crossed.size)}</strong>.</div>`;
        }
      });
    }
  };

  draw();
}

function renderRegroupMode(container, { lesson, activeExample, onComplete }) {
  const isOps = lesson.regroupMode === 'ops' || activeExample?.mode === 'ops';
  let tens = Math.max(0, Number(activeExample?.tens ?? (isOps ? 2 : 3)));
  let ones = Math.max(0, Number(activeExample?.ones ?? (isOps ? 14 : 12)));
  let trades = 0;
  let solved = false;

  const targetNum = activeExample?.target !== undefined ? Number(activeExample.target) : null;
  const opLabel = activeExample?.opLabel || '';

  const draw = () => {
    const value = tens * 10 + ones;
    const canBundle = ones >= 10;
    const canBreak = tens >= 1;

    container.innerHTML = `
      <div class="lab-header">
        <h3>🧱 مكعبات دينز (الآحاد والعشرات والتبديل)</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>

      ${opLabel ? `<div class="ns-op-banner">🎯 المسألة: <strong>${escHtml(opLabel)}</strong></div>` : ''}

      <div class="array-equation">
        <div class="array-eq-main">${toAr(value)}</div>
        <div class="array-eq-sub">
          العشرات: <strong>${toAr(tens)}</strong> (${toAr(tens * 10)}) +
          الآحاد: <strong>${toAr(ones)}</strong>
        </div>
      </div>

      <div class="ns-dienes-board">
        <div class="ns-dienes-col is-tens">
          <div class="ns-dienes-title">📦 أعمدة العشرات (${toAr(tens)})</div>
          <div class="ns-rods-wrap">
            ${tens ? Array.from({ length: Math.min(tens, 9) }, () => `<span class="ns-rod" title="عمود عشرة"></span>`).join('') : '<small style="color:#94a3b8;">لا توجد أعمدة</small>'}
          </div>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="dgTensDec">−</button>
            <button class="stepper-btn" type="button" id="dgTensInc">+</button>
          </div>
        </div>
        <div class="ns-dienes-col is-ones">
          <div class="ns-dienes-title">🟡 مكعبات الآحاد (${toAr(ones)})</div>
          <div class="ns-cubes-wrap">
            ${ones ? Array.from({ length: Math.min(ones, 25) }, () => `<span class="ns-cube" title="مكعب واحد"></span>`).join('') : '<small style="color:#94a3b8;">لا توجد مكعبات</small>'}
          </div>
          <div class="stepper-row">
            <button class="stepper-btn" type="button" id="dgOnesDec">−</button>
            <button class="stepper-btn" type="button" id="dgOnesInc">+</button>
          </div>
        </div>
      </div>

      <div class="ns-controls-row">
        <button class="btn btn-gold btn-sm" type="button" id="dgBundleBtn" ${canBundle ? '' : 'disabled'}>
          🔄 تبديل ١٠ آحاد ← ١ عشرة
        </button>
        <button class="btn btn-blue btn-sm" type="button" id="dgBreakBtn" ${canBreak ? '' : 'disabled'}>
          🔄 تبديل ١ عشرة ← ١٠ آحاد
        </button>
      </div>

      <div id="dgFeedback" class="mt-10">
        ${canBundle ? `<div class="quiz-feedback ok" style="background:#fef3c7; border-color:#f59e0b; color:#92400e;">💡 عندك ${toAr(ones)} آحاد! اضغط زر «تبديل ١٠ آحاد ← ١ عشرة» لترى الحمل السحري!</div>` : ''}
      </div>

      ${targetNum !== null ? `
        <div class="text-center mt-10">
          <button class="btn btn-green btn-sm" type="button" id="dgCheckBtn">✅ تحقّق من تكوين ${toAr(targetNum)}</button>
        </div>
      ` : ''}
    `;

    const finishCheck = () => {
      if (trades >= 1 && !solved && targetNum === null) {
        solved = true;
        playChime();
        onComplete?.({ score: 100, starsEarned: 3 });
      }
    };

    container.querySelector('#dgTensInc')?.addEventListener('click', () => { if (tens < 9) tens += 1; playPop(); draw(); });
    container.querySelector('#dgTensDec')?.addEventListener('click', () => { if (tens > 0) tens -= 1; playPop(); draw(); });
    container.querySelector('#dgOnesInc')?.addEventListener('click', () => { if (ones < 25) ones += 1; playPop(); draw(); });
    container.querySelector('#dgOnesDec')?.addEventListener('click', () => { if (ones > 0) ones -= 1; playPop(); draw(); });

    container.querySelector('#dgBundleBtn')?.addEventListener('click', () => {
      if (ones >= 10 && tens < 9) {
        ones -= 10;
        tens += 1;
        trades += 1;
        playChime();
        draw();
        const fb = container.querySelector('#dgFeedback');
        if (fb) fb.innerHTML = `<div class="quiz-feedback ok">🌟 تم الحمل! ١٠ آحاد اتجمّعت وصارت <strong>١ عشرة</strong>! العدد نفسه ما تغيّر: <strong>${toAr(tens * 10 + ones)}</strong>.</div>`;
        finishCheck();
      }
    });

    container.querySelector('#dgBreakBtn')?.addEventListener('click', () => {
      if (tens >= 1 && ones <= 15) {
        tens -= 1;
        ones += 10;
        trades += 1;
        playChime();
        draw();
        const fb = container.querySelector('#dgFeedback');
        if (fb) fb.innerHTML = `<div class="quiz-feedback ok">🌟 تم الاستلاف! فككنا <strong>١ عشرة</strong> إلى <strong>١٠ آحاد</strong>! العدد نفسه: <strong>${toAr(tens * 10 + ones)}</strong>.</div>`;
        finishCheck();
      }
    });

    container.querySelector('#dgCheckBtn')?.addEventListener('click', () => {
      const fb = container.querySelector('#dgFeedback');
      const val = tens * 10 + ones;
      if (val === targetNum) {
        playChime();
        fb.innerHTML = `<div class="quiz-feedback ok">🌟 ممتاز يا بطل! كوّنت العدد <strong>${toAr(targetNum)}</strong> بمكعبات دينز!</div>`;
        if (!solved) {
          solved = true;
          onComplete?.({ score: 100, starsEarned: 3 });
        }
      } else {
        playBoop();
        fb.innerHTML = `<div class="quiz-feedback bad">💪 العدد الحالي ${toAr(val)}. المطلوب تكوين <strong>${toAr(targetNum)}</strong>!</div>`;
      }
    });
  };

  draw();
}

export function renderNumberSenseLab(container, ctx = {}) {
  const mode = ctx.lesson?.labMode || ctx.activeExample?.labMode || 'tenframe';
  if (mode === 'tenframe') return renderTenFrameMode(container, ctx);
  if (mode === 'bonds') return renderBondsMode(container, ctx);
  if (mode === 'compare') return renderCompareMode(container, ctx);
  if (mode === 'make10') return renderMake10Mode(container, ctx);
  if (mode === 'regroup') return renderRegroupMode(container, ctx);
  return renderTenFrameMode(container, ctx);
}
