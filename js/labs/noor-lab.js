/**
 * معمل نور البيان العالمي (Noor Al-Bayan Lab) — مختبر البطل أناناس V8
 * ألوان ثابتة للحركات:
 * - فتحة: أحمر | كسرة: أزرق | ضمة: أخضر | مد: أصفر | سكون: إشارة قف حمراء | شدة: توأم بنفسجي
 * يشمل ٤ أوضاع متدرجة:
 * 1. 🚂 قطار التجميع المغناطيسي
 * 2. ✂️ مقص التحليل الصوتي التفاعلي
 * 3. 🧲 بناء الكلمة بالإملاء المسموع (Montessori Movable Alphabet)
 * 4. ✍️ سبورة التتبع والكتابة باللمس (Canvas)
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop, playAudioKey } from '../audio.js';

function tagClass(tag) {
  const map = {
    fatha: 'hl-fatha',
    kasra: 'hl-kasra',
    damma: 'hl-damma',
    madd: 'hl-madd',
    sukoon: 'hl-sukoon',
    shadda: 'hl-shadda',
    tanween: 'hl-tanween'
  };
  return map[tag] || 'hl-fatha';
}

function tagBadge(tag) {
  const map = {
    fatha: 'فتحة',
    kasra: 'كسرة',
    damma: 'ضمة',
    madd: 'مد',
    sukoon: '✋ سكون',
    shadda: 'توأم شدة',
    tanween: '🔔 تنوين'
  };
  return map[tag] || '';
}

function shuffleTiles(arr) {
  const copy = arr.map((it, i) => ({ ...it, origIdx: i }));
  if (copy.length <= 1) return copy;
  const out = [];
  for (let i = 1; i < copy.length; i += 2) out.push(copy[i]);
  for (let i = 0; i < copy.length; i += 2) out.push(copy[i]);
  return out.reverse();
}

export function renderNoorLab(container, { lesson, activeExample, examMode = false, onComplete } = {}) {
  const words = Array.isArray(lesson.words) ? lesson.words : [];
  const defaultWordIdx = activeExample?.wordIndex !== undefined
    ? Math.min(Math.max(0, Number(activeExample.wordIndex)), Math.max(0, words.length - 1))
    : 0;

  let activeMode = 'train'; // train | scissors | dictation | trace
  let wordIdx = defaultWordIdx;
  let merged = false;
  let selectedCuts = new Set();
  let cutChecked = false;
  let builtTiles = [];
  let builtChecked = false;
  let guideVisible = true;
  let strokeColor = '#0f766e';
  let strokeSize = 7;
  let completedModes = new Set();

  const markModeDone = (modeName) => {
    completedModes.add(modeName);
    if (completedModes.size >= 2 && typeof onComplete === 'function') {
      onComplete({ score: Math.min(100, completedModes.size * 35), starsEarned: completedModes.size >= 3 ? 3 : 2 });
    }
  };

  const renderLegend = () => `
    <div class="noor-legend" aria-label="دليل ألوان الحركات">
      <span class="lg-chip hl-fatha">فتحة</span>
      <span class="lg-chip hl-kasra">كسرة</span>
      <span class="lg-chip hl-damma">ضمة</span>
      <span class="lg-chip hl-madd">مد</span>
      <span class="lg-chip hl-sukoon">✋ سكون</span>
      <span class="lg-chip hl-shadda">شدة</span>
    </div>
  `;

  const renderWordPicker = () => {
    if (words.length <= 1) return '';
    return `
      <div class="noor-word-strip">
        ${words.map((w, i) => `
          <button class="noor-word-pill ${i === wordIdx ? 'active' : ''}" type="button" data-noor-word="${i}">
            <span>${escHtml(w.icon || '🔤')}</span>
            <span>${escHtml(w.word)}</span>
          </button>
        `).join('')}
      </div>
    `;
  };

  const draw = () => {
    if (!words.length) {
      container.innerHTML = `<p class="text-center" style="font-weight:800;">لا توجد كلمات في هذا الدرس بعد.</p>`;
      return;
    }
    const w = words[wordIdx];
    const trainCards = Array.isArray(w.train) ? w.train : [];
    const cutLetters = Array.isArray(w.letters) ? w.letters : [];
    const correctCuts = new Set(w.correctCuts || []);
    const dictTiles = shuffleTiles(
      (Array.isArray(w.syllables) ? w.syllables : trainCards.map((c) => ({ text: c.text, audioKey: c.audioKey })))
        .map((s) => (typeof s === 'string' ? { text: s } : s))
    );

    const tabs = [
      { id: 'train', label: '🚂 قطار التجميع' },
      { id: 'scissors', label: '✂️ مقص التحليل' },
      { id: 'dictation', label: '🧲 الإملاء المسموع' },
      { id: 'trace', label: '✍️ سبورة التتبع' }
    ];

    let bodyHtml = '';

    if (activeMode === 'train') {
      bodyHtml = `
        <div class="noor-stage">
          <div class="noor-stage-head">
            <span class="noor-meaning-ico" aria-hidden="true">${escHtml(w.icon || '🍍')}</span>
            <div>
              <strong style="font-size:1.05rem;">اضغط كل عربة لتسمع الصوت بالحركة، ثم ادمج القطار!</strong>
              ${w.tip ? `<div class="noor-tip">💡 ${escHtml(w.tip)}</div>` : ''}
            </div>
          </div>

          <div class="train-track ${merged ? 'is-merged' : ''}" id="noorTrainTrack">
            ${trainCards.map((c, idx) => `
              <button class="train-car ${tagClass(c.tag)}" type="button" data-car-idx="${idx}" data-car-audio="${escHtml(c.audioKey || '')}">
                <span class="train-char">${escHtml(c.text)}</span>
                <span class="train-tag">${escHtml(tagBadge(c.tag))}</span>
              </button>
            `).join('')}
          </div>

          ${merged ? `
            <div class="merged-word-box">
              <div class="merged-word">${escHtml(w.word)}</div>
              <div class="merged-sub">${escHtml(w.meaning || '')} ${w.compare ? `• مقارنة: <strong>${escHtml(w.compare)}</strong>` : ''}</div>
            </div>
          ` : ''}

          <div class="noor-actions">
            <button class="btn btn-gold btn-lg" type="button" id="noorMergeBtn">⚡ ${merged ? 'فك العربات' : 'ادمج الكلمة'}</button>
            ${w.audioKey ? renderLabeledSpeakBtn(w.audioKey, 'اسمع الكلمة كاملة', 'btn btn-blue btn-sm') : ''}
          </div>
          ${examMode ? `<div class="noor-exam-hint">📝 حاول دمج الكلمة وقراءتها بصوتك أولًا قبل الضغط على زر الصوت!</div>` : ''}
        </div>
      `;
    } else if (activeMode === 'scissors') {
      bodyHtml = `
        <div class="noor-stage">
          <div class="noor-stage-head">
            <span class="noor-meaning-ico" aria-hidden="true">${escHtml(w.icon || '✂️')}</span>
            <div>
              <strong style="font-size:1.02rem;">اضغط علامة ✂️ بين الحروف لتقص الكلمة إلى مقاطع صوتية صحيحة:</strong>
              ${w.cutHint ? `<div class="noor-tip">💡 ${escHtml(w.cutHint)}</div>` : ''}
            </div>
          </div>

          <div class="scissors-rail">
            ${cutLetters.map((lt, idx) => {
              const obj = typeof lt === 'string' ? { text: lt, tag: '' } : lt;
              const cutBtn = idx < cutLetters.length - 1
                ? `<button class="scissor-gate ${selectedCuts.has(idx) ? 'is-cut' : ''} ${cutChecked ? (selectedCuts.has(idx) === correctCuts.has(idx) ? 'gate-ok' : 'gate-bad') : ''}" type="button" data-cut-idx="${idx}" aria-label="قص بعد الحرف ${toAr(idx + 1)}">✂️</button>`
                : '';
              return `<span class="cut-letter ${tagClass(obj.tag)}">${escHtml(obj.text)}</span>${cutBtn}`;
            }).join('')}
          </div>

          ${cutChecked && w.syllablesText ? `
            <div class="quiz-feedback ${[...selectedCuts].sort().join(',') === [...correctCuts].sort().join(',') ? 'ok' : 'bad'}">
              ${[...selectedCuts].sort().join(',') === [...correctCuts].sort().join(',')
                ? `🌟 رائع يا بطل! التحليل الصحيح: <strong>${escHtml(w.syllablesText)}</strong>`
                : `💪 اقتربت! التقطيع الصحيح هو: <strong>${escHtml(w.syllablesText)}</strong>`}
              ${w.shaddaSplit ? `<div style="margin-top:6px;">تذكّر فك الشدة إلى حرفين: <strong>${escHtml(w.shaddaSplit)}</strong></div>` : ''}
            </div>
          ` : ''}

          <div class="noor-actions">
            <button class="btn btn-green btn-sm" type="button" id="noorCheckCutBtn">✅ تحقّق من التقطيع</button>
            <button class="btn btn-outline btn-sm" type="button" id="noorResetCutBtn">🔄 إعادة المقص</button>
            ${w.audioKey ? renderLabeledSpeakBtn(w.audioKey, 'اسمع الكلمة', 'btn btn-blue btn-sm') : ''}
          </div>
        </div>
      `;
    } else if (activeMode === 'dictation') {
      const targetSeq = (Array.isArray(w.syllables) ? w.syllables : trainCards)
        .map((s) => (typeof s === 'string' ? s : s.text));
      const builtText = builtTiles.map((bi) => dictTiles[bi]?.text || '');
      const isRight = builtChecked && builtText.length === targetSeq.length &&
        builtText.every((t, i) => t === targetSeq[i]);

      bodyHtml = `
        <div class="noor-stage">
          <div class="noor-stage-head">
            <span class="noor-meaning-ico" aria-hidden="true">${escHtml(w.icon || '🧲')}</span>
            <div>
              <strong>استمع للكلمة وابنِها بترتيب المقاطع (من اليمين لليسار):</strong>
              <div class="noor-tip">${escHtml(w.meaning || 'اضغط البطاقات لبناء الكلمة كاملة')}</div>
            </div>
          </div>

          <div class="noor-actions" style="margin-bottom:12px;">
            ${w.audioKey ? renderLabeledSpeakBtn(w.audioKey, 'اسمع الكلمة للإملاء', 'btn btn-blue btn-lg') : ''}
          </div>

          <div class="magnet-slots">
            ${targetSeq.map((_, sIdx) => {
              const bIdx = builtTiles[sIdx];
              const tile = bIdx !== undefined ? dictTiles[bIdx] : null;
              return `<div class="magnet-slot ${tile ? 'filled' : ''} ${builtChecked ? (tile && tile.text === targetSeq[sIdx] ? 'correct' : 'wrong') : ''}">${tile ? escHtml(tile.text) : toAr(sIdx + 1)}</div>`;
            }).join('')}
          </div>

          <div class="order-bank" style="justify-content:center;">
            ${dictTiles.map((t, bi) => `
              <button class="order-chip magnet-tile" type="button" data-dict-idx="${bi}" ${builtTiles.includes(bi) ? 'disabled' : ''}>
                ${escHtml(t.text)}
              </button>
            `).join('')}
          </div>

          ${builtChecked ? `
            <div class="quiz-feedback ${isRight ? 'ok' : 'bad'}">
              ${isRight
                ? `🌟 عبقري يا أنس! بنيت كلمة <strong>${escHtml(w.word)}</strong> بشكل صحيح!`
                : `💪 حاول مرة أخرى! استمع جيدًا ثم أعد ترتيب البطاقات لكلمة <strong>${escHtml(w.word)}</strong>.`}
            </div>
          ` : ''}

          <div class="noor-actions">
            <button class="btn btn-outline btn-sm" type="button" id="noorDictUndoBtn" ${!builtTiles.length ? 'disabled' : ''}>↩️ تراجع</button>
            <button class="btn btn-outline btn-sm" type="button" id="noorDictResetBtn">🔄 إعادة</button>
            <button class="btn btn-green btn-sm" type="button" id="noorDictCheckBtn" ${builtTiles.length < targetSeq.length ? 'disabled' : ''}>✅ تحقّق من الإملاء</button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="noor-stage">
          <div class="noor-stage-head">
            <span class="noor-meaning-ico" aria-hidden="true">${escHtml(w.icon || '✍️')}</span>
            <div>
              <strong>اكتب كلمة «${escHtml(w.word)}» بإصبعك أو الماوس:</strong>
              <div class="noor-tip">يمكنك إظهار أو إخفاء الخط الباهت لتدريب يدك على الكتابة بثقة.</div>
            </div>
          </div>

          <div class="trace-canvas-wrap">
            <canvas id="noorTraceCanvas" width="600" height="240" class="trace-canvas"></canvas>
          </div>

          <div class="trace-tools">
            <button class="btn btn-outline btn-sm" type="button" id="traceToggleGuideBtn">${guideVisible ? '🙈 إخفاء الخط الباهت' : '👁️ إظهار الخط الباهت'}</button>
            <button class="btn btn-outline btn-sm" type="button" id="traceClearBtn">🧹 مسح السبورة</button>
            <div class="color-dots">
              ${['#0f766e', '#dc2626', '#2563eb', '#7c3aed'].map((col) => `
                <button class="color-dot ${strokeColor === col ? 'active' : ''}" type="button" data-trace-color="${col}" style="background:${col};" aria-label="اختيار لون"></button>
              `).join('')}
            </div>
            <button class="btn btn-green btn-sm" type="button" id="traceDoneBtn">⭐ أنهيت الكتابة</button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="lab-header">
        <h3>🌟 معمل نور البيان التفاعلي</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      ${renderLegend()}
      ${renderWordPicker()}
      <div class="lab-mode-tabs">
        ${tabs.map((t) => `
          <button class="btn btn-sm ${activeMode === t.id ? 'btn-primary' : 'btn-outline'}" type="button" data-noor-mode="${t.id}">${t.label}</button>
        `).join('')}
      </div>
      ${bodyHtml}
    `;

    bindEvents(w, dictTiles);
    if (activeMode === 'trace') initTraceCanvas(w.word);
  };

  const bindEvents = (w, dictTiles) => {
    container.querySelectorAll('[data-noor-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        activeMode = btn.dataset.noorMode;
        draw();
      });
    });

    container.querySelectorAll('[data-noor-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        wordIdx = Number(btn.dataset.noorWord) || 0;
        merged = false;
        selectedCuts.clear();
        cutChecked = false;
        builtTiles = [];
        builtChecked = false;
        draw();
      });
    });

    container.querySelectorAll('[data-car-idx]').forEach((car) => {
      car.addEventListener('click', () => {
        car.classList.add('car-bounce');
        setTimeout(() => car.classList.remove('car-bounce'), 280);
        const key = car.dataset.carAudio;
        if (key) playAudioKey(key, { examMode });
        else playPop();
      });
    });

    container.querySelector('#noorMergeBtn')?.addEventListener('click', () => {
      merged = !merged;
      if (merged) {
        playChime();
        markModeDone('train');
        if (w.audioKey) setTimeout(() => playAudioKey(w.audioKey, { examMode }), 260);
      } else {
        playPop();
      }
      draw();
    });

    container.querySelectorAll('[data-cut-idx]').forEach((gate) => {
      gate.addEventListener('click', () => {
        const idx = Number(gate.dataset.cutIdx);
        playPop();
        cutChecked = false;
        if (selectedCuts.has(idx)) selectedCuts.delete(idx);
        else selectedCuts.add(idx);
        draw();
      });
    });

    container.querySelector('#noorCheckCutBtn')?.addEventListener('click', () => {
      cutChecked = true;
      const correct = (w.correctCuts || []).slice().sort().join(',');
      const mine = [...selectedCuts].sort().join(',');
      if (correct === mine) {
        playChime();
        markModeDone('scissors');
      } else {
        playBoop();
      }
      draw();
    });

    container.querySelector('#noorResetCutBtn')?.addEventListener('click', () => {
      playPop();
      selectedCuts.clear();
      cutChecked = false;
      draw();
    });

    container.querySelectorAll('[data-dict-idx]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const bi = Number(tile.dataset.dictIdx);
        if (builtTiles.includes(bi)) return;
        playPop();
        builtChecked = false;
        builtTiles.push(bi);
        const audioKey = dictTiles[bi]?.audioKey;
        if (audioKey) playAudioKey(audioKey, { examMode });
        draw();
      });
    });

    container.querySelector('#noorDictUndoBtn')?.addEventListener('click', () => {
      playPop();
      builtChecked = false;
      builtTiles.pop();
      draw();
    });

    container.querySelector('#noorDictResetBtn')?.addEventListener('click', () => {
      playPop();
      builtChecked = false;
      builtTiles = [];
      draw();
    });

    container.querySelector('#noorDictCheckBtn')?.addEventListener('click', () => {
      builtChecked = true;
      const targetSeq = (Array.isArray(w.syllables) ? w.syllables : w.train || [])
        .map((s) => (typeof s === 'string' ? s : s.text));
      const builtText = builtTiles.map((bi) => dictTiles[bi]?.text || '');
      const ok = builtText.length === targetSeq.length && builtText.every((t, i) => t === targetSeq[i]);
      if (ok) {
        playChime();
        markModeDone('dictation');
        if (w.audioKey) setTimeout(() => playAudioKey(w.audioKey, { examMode }), 260);
      } else {
        playBoop();
      }
      draw();
    });

    container.querySelector('#traceDoneBtn')?.addEventListener('click', () => {
      playChime();
      markModeDone('trace');
    });
  };

  const initTraceCanvas = (wordText) => {
    const canvas = container.querySelector('#noorTraceCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const drawGuide = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Writing baseline
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(24, canvas.height * 0.68);
      ctx.lineTo(canvas.width - 24, canvas.height * 0.68);
      ctx.stroke();
      ctx.setLineDash([]);

      if (guideVisible) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 118, 110, 0.16)';
        ctx.font = '900 108px Cairo, Tajawal, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = 'rtl';
        ctx.fillText(wordText, canvas.width / 2, canvas.height / 2 + 4);
        ctx.restore();
      }
    };

    drawGuide();

    let drawing = false;
    const getPos = (evt) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const { x, y } = getPos(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const { x, y } = getPos(e);
      ctx.lineTo(x, y);
      ctx.stroke();
    });

    const stop = () => { drawing = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);

    container.querySelector('#traceToggleGuideBtn')?.addEventListener('click', () => {
      playPop();
      guideVisible = !guideVisible;
      const btn = container.querySelector('#traceToggleGuideBtn');
      if (btn) btn.textContent = guideVisible ? '🙈 إخفاء الخط الباهت' : '👁️ إظهار الخط الباهت';
      drawGuide();
    });

    container.querySelector('#traceClearBtn')?.addEventListener('click', () => {
      playPop();
      drawGuide();
    });

    container.querySelectorAll('[data-trace-color]').forEach((dot) => {
      dot.addEventListener('click', () => {
        playPop();
        strokeColor = dot.dataset.traceColor;
        container.querySelectorAll('[data-trace-color]').forEach((d) => d.classList.remove('active'));
        dot.classList.add('active');
      });
    });
  };

  draw();
}
