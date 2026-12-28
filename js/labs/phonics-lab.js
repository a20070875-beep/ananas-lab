/**
 * معمل الفونيكس والإملاء الإنجليزي العالمي (Phonics & Spelling Lab) — مختبر البطل أناناس V8
 * مصمّم خصيصًا لطفل عربي يتعلّم أصوات وإملاء الإنجليزية (LTR للكلمات + إرشادات عربية واضحة).
 * يشمل ٤ أوضاع متدرجة:
 * 1. 🔊 بطاقة الصوت النقي (Letter Name vs Pure Sound)
 * 2. 🤐 سحّاب الدمج وصناديق الأصوات (Elkonin Sound Boxes + Blending Zipper)
 * 3. 👂 مختبر الأذن الذكية (Minimal Pairs / Sound Discrimination)
 * 4. 🧩 استوديو الإملاء الإنجليزي المتدرج (٣ مستويات: مكعبات / حرف ناقص / لوحة حروف كاملة)
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop, playAudioKey } from '../audio.js';

const ALPHABET_KEYS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function shuffleCopy(list) {
  const arr = list.map((it, i) => ({ item: it, origIdx: i }));
  if (arr.length <= 1) return arr;
  if (arr.length === 2) return [arr[1], arr[0]];
  const out = [];
  for (let i = 1; i < arr.length; i += 2) out.push(arr[i]);
  for (let i = 0; i < arr.length; i += 2) out.push(arr[i]);
  return out.reverse();
}

export function renderPhonicsLab(container, { lesson, activeExample, examMode = false, onComplete } = {}) {
  const cards = Array.isArray(lesson.soundCards) ? lesson.soundCards : [];
  const blendWords = Array.isArray(lesson.blendingWords) ? lesson.blendingWords : [];
  const earItems = Array.isArray(lesson.minimalPairs) ? lesson.minimalPairs : [];
  const dictItems = Array.isArray(lesson.dictationWords) ? lesson.dictationWords : [];

  let activeMode = cards.length ? 'card' : blendWords.length ? 'zipper' : earItems.length ? 'ear' : 'dictation';
  let cardIdx = activeExample?.wordIndex !== undefined ? Math.min(Math.max(0, Number(activeExample.wordIndex)), Math.max(0, cards.length - 1)) : 0;
  let blendIdx = 0;
  let zipperPos = -1;
  let earIdx = 0;
  let earChoice = -1;
  let dictLevel = 1; // 1 | 2 | 3
  let dictIdx = 0;
  let droppedBlocks = [];
  let typedWord = '';
  let missingChoice = '';
  let shakeError = false;
  let dictStatus = ''; // '' | 'ok' | 'bad'
  let completedModes = new Set();

  const markDone = (modeName) => {
    completedModes.add(modeName);
    if (completedModes.size >= 2 && typeof onComplete === 'function') {
      onComplete({ score: Math.min(100, completedModes.size * 35), starsEarned: completedModes.size >= 3 ? 3 : 2 });
    }
  };

  const draw = () => {
    const tabs = [
      { id: 'card', label: '🔊 بطاقة الصوت النقي', enabled: cards.length > 0 },
      { id: 'zipper', label: '🤐 سحّاب الدمج', enabled: blendWords.length > 0 },
      { id: 'ear', label: '👂 الأذن الذكية', enabled: earItems.length > 0 },
      { id: 'dictation', label: '🧩 استوديو الإملاء', enabled: dictItems.length > 0 }
    ].filter((t) => t.enabled);

    let bodyHtml = '';

    if (activeMode === 'card' && cards.length) {
      const c = cards[cardIdx];
      bodyHtml = `
        <div class="phonics-stage">
          <div class="noor-word-strip" dir="ltr">
            ${cards.map((it, i) => `
              <button class="noor-word-pill ${i === cardIdx ? 'active' : ''}" type="button" data-ph-card="${i}">
                <span>${escHtml(it.icon || '🔤')}</span>
                <strong>${escHtml(it.symbol)}</strong>
              </button>
            `).join('')}
          </div>

          <div class="sound-compare-card" dir="ltr">
            <div class="sc-col sc-name">
              <div class="sc-lbl">Letter Name (اسمه)</div>
              <div class="sc-big">${escHtml(c.symbol)}</div>
              ${c.nameAudioKey ? renderLabeledSpeakBtn(c.nameAudioKey, 'Name', 'btn btn-outline btn-sm') : ''}
            </div>
            <div class="sc-divider">VS</div>
            <div class="sc-col sc-sound">
              <div class="sc-lbl">Pure Sound (صوته النقي)</div>
              <div class="sc-big">${escHtml(c.soundLabel || c.symbol)}</div>
              ${c.soundAudioKey ? renderLabeledSpeakBtn(c.soundAudioKey, 'Sound', 'btn btn-purple btn-sm') : ''}
            </div>
          </div>

          <div class="sc-example" dir="ltr">
            <span class="sc-ex-ico" aria-hidden="true">${escHtml(c.icon || '⭐')}</span>
            <div>
              <div class="sc-ex-word">${escHtml(c.exampleWord || '')}</div>
              <div class="sc-ex-ar" dir="rtl">${escHtml(c.exampleAr || '')}</div>
            </div>
            ${c.exampleAudioKey ? renderLabeledSpeakBtn(c.exampleAudioKey, 'Hear Word', 'btn btn-blue btn-sm') : ''}
          </div>

          ${c.tipAr ? `<div class="phonics-ar-tip" dir="rtl">💡 ${escHtml(c.tipAr)}</div>` : ''}
          <div class="text-center mt-10">
            <button class="btn btn-green btn-sm" type="button" id="phCardNextBtn">${cardIdx < cards.length - 1 ? 'البطاقة التالية ⬅️' : '⭐ فهمت الأصوات!'}</button>
          </div>
        </div>
      `;
    } else if (activeMode === 'zipper' && blendWords.length) {
      const bw = blendWords[blendIdx];
      const boxes = Array.isArray(bw.phonemes) ? bw.phonemes : [];
      bodyHtml = `
        <div class="phonics-stage">
          <div class="noor-word-strip" dir="ltr">
            ${blendWords.map((it, i) => `
              <button class="noor-word-pill ${i === blendIdx ? 'active' : ''}" type="button" data-ph-blend="${i}">
                <span>${escHtml(it.icon || '🔤')}</span>
                <strong>${escHtml(it.word)}</strong>
              </button>
            `).join('')}
          </div>

          <p class="phonics-ar-tip" dir="rtl">
            اسحب السحّاب من اليسار لليمين (←) أو اضغط كل صندوق؛ الحروف المركبة مثل <strong>sh / ch / th / wh / ck</strong> تجلس معًا في صندوق واحد!
          </p>

          <div class="elkonin-row" dir="ltr">
            ${boxes.map((ph, idx) => {
              const obj = typeof ph === 'string' ? { text: ph } : ph;
              const isLit = zipperPos >= idx;
              const isDigraph = (obj.text || '').length > 1;
              return `
                <button class="elkonin-box ${isLit ? 'is-lit' : ''} ${isDigraph ? 'is-digraph' : ''}" type="button" data-box-idx="${idx}" data-box-audio="${escHtml(obj.audioKey || '')}">
                  <span>${escHtml(obj.text)}</span>
                  ${isDigraph ? '<small class="dg-tag">صوت واحد</small>' : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="zipper-wrap" dir="ltr">
            <span class="zip-ico" aria-hidden="true">🤐</span>
            <input type="range" class="zipper-slider" id="phZipperSlider" min="-1" max="${boxes.length}" value="${zipperPos}" aria-label="Blending Zipper" />
            <button class="btn btn-gold btn-sm" type="button" id="phAutoZipBtn">▶️ Blend Fast!</button>
          </div>

          <div class="merged-word-box" dir="ltr">
            <span style="font-size:2rem;" aria-hidden="true">${escHtml(bw.icon || '⭐')}</span>
            <div class="merged-word">${zipperPos >= boxes.length ? escHtml(bw.word) : boxes.map((p) => (typeof p === 'string' ? p : p.text)).join(' · ')}</div>
            <div class="merged-sub" dir="rtl">${escHtml(bw.meaningAr || '')}</div>
          </div>

          <div class="noor-actions" dir="ltr">
            ${bw.audioKey ? renderLabeledSpeakBtn(bw.audioKey, 'Hear Full Word', 'btn btn-blue btn-sm') : ''}
          </div>
        </div>
      `;
    } else if (activeMode === 'ear' && earItems.length) {
      const ep = earItems[earIdx];
      const isRight = earChoice >= 0 && earChoice === ep.answerIndex;
      bodyHtml = `
        <div class="phonics-stage">
          <div class="lab-header" dir="rtl">
            <strong>👂 اسمع الصوت واختر الإجابة الصحيحة (${toAr(earIdx + 1)} / ${toAr(earItems.length)})</strong>
          </div>
          <div class="text-center" style="margin:12px 0;">
            ${ep.audioKey ? renderLabeledSpeakBtn(ep.audioKey, '🔊 اسمع الكلمة / الصوت الآن', 'btn btn-purple btn-lg') : ''}
          </div>
          <div class="phonics-ar-tip" dir="rtl">${escHtml(ep.promptAr || 'ركّز في الفرق بين الصوتين!')}</div>
          <div class="quiz-options" dir="ltr" style="margin-top:12px;">
            ${(ep.options || []).map((opt, idx) => `
              <button class="quiz-opt-btn ${earChoice === idx ? (idx === ep.answerIndex ? 'correct' : 'wrong') : ''}" type="button" data-ear-opt="${idx}">
                ${escHtml(opt)}
              </button>
            `).join('')}
          </div>
          ${earChoice >= 0 ? `
            <div class="quiz-feedback ${isRight ? 'ok' : 'bad'}" dir="rtl">
              ${isRight ? `🌟 أذن ذكية يا بطل! ${escHtml(ep.explainAr || '')}` : `💪 جرّب مرة أخرى! اضغط 🔊 واستمع للفرق: ${escHtml(ep.explainAr || '')}`}
            </div>
          ` : ''}
          <div class="noor-actions" dir="rtl">
            <button class="btn btn-outline btn-sm" type="button" id="earPrevBtn" ${earIdx === 0 ? 'disabled' : ''}>➡️ السابق</button>
            <button class="btn btn-primary btn-sm" type="button" id="earNextBtn" ${earIdx === earItems.length - 1 ? 'disabled' : ''}>التالي ⬅️</button>
          </div>
        </div>
      `;
    } else if (dictItems.length) {
      const dw = dictItems[dictIdx];
      const blocks = Array.isArray(dw.phonemes) && dw.phonemes.length ? dw.phonemes : dw.word.split('');
      const shuffled = shuffleCopy(blocks);
      const missingIdx = dw.missingIndex !== undefined ? Math.min(Math.max(0, Number(dw.missingIndex)), blocks.length - 1) : Math.min(1, blocks.length - 1);
      const missingUnit = String(blocks[missingIdx] ?? '');
      const missingChoices = Array.isArray(dw.missingOptions) && dw.missingOptions.length
        ? dw.missingOptions
        : shuffleCopy([missingUnit, missingUnit === 'a' ? 'e' : 'a', missingUnit === 'i' ? 'o' : 'i']).map((x) => x.item);

      let levelHtml = '';
      if (dictLevel === 1) {
        levelHtml = `
          <div class="phonics-ar-tip" dir="rtl">المستوى ١: اسمع الكلمة ثم اضغط المكعبات لإسقاطها في صناديق الأصوات بالترتيب (من اليسار لليمين).</div>
          <div class="elkonin-row ${shakeError ? 'shake-it' : ''}" dir="ltr">
            ${blocks.map((_, i) => {
              const bi = droppedBlocks[i];
              const txt = bi !== undefined ? shuffled[bi].item : '';
              return `<div class="elkonin-box ${txt ? 'is-lit' : ''}">${escHtml(txt || '?')}</div>`;
            }).join('')}
          </div>
          <div class="order-bank" dir="ltr" style="justify-content:center;">
            ${shuffled.map((s, bi) => `
              <button class="order-chip magnet-tile" type="button" data-ph-block="${bi}" ${droppedBlocks.includes(bi) ? 'disabled' : ''}>
                ${escHtml(s.item)}
              </button>
            `).join('')}
          </div>
          <div class="noor-actions" dir="rtl">
            <button class="btn btn-outline btn-sm" type="button" id="phD1UndoBtn" ${!droppedBlocks.length ? 'disabled' : ''}>↩️ تراجع</button>
            <button class="btn btn-outline btn-sm" type="button" id="phD1ResetBtn">🔄 إعادة</button>
            <button class="btn btn-green btn-sm" type="button" id="phD1CheckBtn" ${droppedBlocks.length < blocks.length ? 'disabled' : ''}>✅ تحقّق</button>
          </div>
        `;
      } else if (dictLevel === 2) {
        levelHtml = `
          <div class="phonics-ar-tip" dir="rtl">المستوى ٢ (مطابق لسؤال Listening): اختر الوحدة الصوتية الناقصة لإكمال الكلمة!</div>
          <div class="missing-word-display" dir="ltr">
            ${blocks.map((unit, i) => `
              <span class="mw-ch ${i === missingIdx ? 'mw-blank' : ''}">${i === missingIdx ? escHtml(missingChoice || '___') : escHtml(unit)}</span>
            `).join('')}
          </div>
          <div class="quiz-options" dir="ltr">
            ${missingChoices.map((opt) => `
              <button class="quiz-opt-btn ${missingChoice === opt ? (String(opt).toLowerCase() === missingUnit.toLowerCase() ? 'correct' : 'wrong') : ''}" type="button" data-ph-miss="${escHtml(opt)}">
                ${escHtml(opt)}
              </button>
            `).join('')}
          </div>
        `;
      } else {
        levelHtml = `
          <div class="phonics-ar-tip" dir="rtl">المستوى ٣: اكتب الكلمة كاملة باستخدام لوحة الحروف الكبيرة، ثم اكتبها بخط يدك في كراستك!</div>
          <div class="typed-word-box ${shakeError ? 'shake-it' : ''}" dir="ltr">${escHtml(typedWord || '_ '.repeat(dw.word.length).trim())}</div>
          <div class="big-kbd" dir="ltr">
            ${ALPHABET_KEYS.map((ch) => `<button class="kbd-key" type="button" data-kbd="${ch}">${ch}</button>`).join('')}
          </div>
          <div class="noor-actions" dir="rtl">
            <button class="btn btn-outline btn-sm" type="button" id="phKbdBackBtn">⌫ مسح حرف</button>
            <button class="btn btn-outline btn-sm" type="button" id="phKbdClearBtn">🧹 مسح الكل</button>
            <button class="btn btn-green btn-sm" type="button" id="phD3CheckBtn" ${!typedWord ? 'disabled' : ''}>✅ تحقّق من الإملاء</button>
          </div>
        `;
      }

      bodyHtml = `
        <div class="phonics-stage">
          <div class="lab-mode-tabs" dir="rtl">
            <button class="btn btn-sm ${dictLevel === 1 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="1">مستوى ١: مكعبات</button>
            <button class="btn btn-sm ${dictLevel === 2 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="2">مستوى ٢: حرف ناقص</button>
            <button class="btn btn-sm ${dictLevel === 3 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="3">مستوى ٣: لوحة كاملة</button>
          </div>

          <div class="sc-example" dir="ltr" style="justify-content:center; flex-wrap:wrap;">
            <span class="sc-ex-ico" aria-hidden="true">${escHtml(dw.icon || '📝')}</span>
            <div class="sc-ex-ar" dir="rtl" style="font-size:1.05rem;">${escHtml(dw.meaningAr || '')}</div>
            ${dw.audioKey ? renderLabeledSpeakBtn(dw.audioKey, 'Hear Word', 'btn btn-blue btn-sm') : ''}
          </div>

          ${levelHtml}

          ${dictStatus === 'ok' ? `<div class="quiz-feedback ok" dir="rtl">🌟 ممتاز يا بطل! كتبت <strong>${escHtml(dw.word)}</strong> بشكل صحيح! ✍️ اكتبها الآن مرة في كراستك.</div>` : ''}
          ${dictStatus === 'bad' ? `<div class="quiz-feedback bad" dir="rtl">💪 استمع للصوت مرة أخرى وجرّب!</div>` : ''}

          <div class="noor-actions" dir="rtl" style="margin-top:12px;">
            <button class="btn btn-outline btn-sm" type="button" id="dictPrevBtn" ${dictIdx === 0 ? 'disabled' : ''}>➡️ كلمة سابقة</button>
            <button class="btn btn-primary btn-sm" type="button" id="dictNextBtn" ${dictIdx === dictItems.length - 1 ? 'disabled' : ''}>كلمة تالية ⬅️</button>
          </div>
          ${examMode ? `<div class="noor-exam-hint" dir="rtl">📝 وضع الامتحان: اكتب كلمة <strong>${escHtml(dw.word)}</strong> بخط يدك في الكراسة بعد الحل!</div>` : ''}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="lab-header" dir="rtl">
        <h3>🎧 معمل الفونيكس والإملاء الإنجليزي</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="lab-mode-tabs" dir="rtl">
        ${tabs.map((t) => `
          <button class="btn btn-sm ${activeMode === t.id ? 'btn-primary' : 'btn-outline'}" type="button" data-ph-mode="${t.id}">${t.label}</button>
        `).join('')}
      </div>
      ${bodyHtml}
    `;

    bindEvents();
  };

  const resetDictWordState = () => {
    droppedBlocks = [];
    typedWord = '';
    missingChoice = '';
    dictStatus = '';
    shakeError = false;
  };

  const bindEvents = () => {
    container.querySelectorAll('[data-ph-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        activeMode = b.dataset.phMode;
        draw();
      });
    });

    container.querySelectorAll('[data-ph-card]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        cardIdx = Number(b.dataset.phCard) || 0;
        draw();
      });
    });

    container.querySelector('#phCardNextBtn')?.addEventListener('click', () => {
      if (cardIdx < cards.length - 1) {
        playPop();
        cardIdx += 1;
      } else {
        playChime();
        markDone('card');
      }
      draw();
    });

    container.querySelectorAll('[data-ph-blend]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        blendIdx = Number(b.dataset.phBlend) || 0;
        zipperPos = -1;
        draw();
      });
    });

    const bw = blendWords[blendIdx];
    const boxes = bw && Array.isArray(bw.phonemes) ? bw.phonemes : [];

    container.querySelectorAll('[data-box-idx]').forEach((box) => {
      box.addEventListener('click', () => {
        const idx = Number(box.dataset.boxIdx);
        zipperPos = Math.max(zipperPos, idx);
        const key = box.dataset.boxAudio;
        if (key) playAudioKey(key, { examMode });
        else playPop();
        draw();
      });
    });

    container.querySelector('#phZipperSlider')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (val !== zipperPos) {
        zipperPos = val;
        if (val >= 0 && val < boxes.length) {
          const obj = boxes[val];
          if (typeof obj === 'object' && obj.audioKey) playAudioKey(obj.audioKey, { examMode });
          else playPop();
        } else if (val >= boxes.length && bw?.audioKey) {
          playChime();
          markDone('zipper');
          playAudioKey(bw.audioKey, { examMode });
        }
        draw();
      }
    });

    container.querySelector('#phAutoZipBtn')?.addEventListener('click', () => {
      if (!bw) return;
      zipperPos = -1;
      let step = 0;
      const timer = setInterval(() => {
        if (step < boxes.length) {
          zipperPos = step;
          const obj = boxes[step];
          if (typeof obj === 'object' && obj.audioKey) playAudioKey(obj.audioKey, { examMode });
          else playPop();
          draw();
          step += 1;
        } else {
          clearInterval(timer);
          zipperPos = boxes.length;
          playChime();
          markDone('zipper');
          if (bw.audioKey) playAudioKey(bw.audioKey, { examMode });
          draw();
        }
      }, 650);
    });

    container.querySelectorAll('[data-ear-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.earOpt);
        earChoice = idx;
        if (idx === earItems[earIdx].answerIndex) {
          playChime();
          markDone('ear');
        } else {
          playBoop();
        }
        draw();
      });
    });

    container.querySelector('#earPrevBtn')?.addEventListener('click', () => {
      playPop(); earIdx = Math.max(0, earIdx - 1); earChoice = -1; draw();
    });
    container.querySelector('#earNextBtn')?.addEventListener('click', () => {
      playPop(); earIdx = Math.min(earItems.length - 1, earIdx + 1); earChoice = -1; draw();
    });

    container.querySelectorAll('[data-dlevel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop(); dictLevel = Number(btn.dataset.dlevel) || 1; resetDictWordState(); draw();
      });
    });

    const dw = dictItems[dictIdx];
    if (dw) {
      const blocks = Array.isArray(dw.phonemes) ? dw.phonemes : dw.word.split('');
      const shuffled = shuffleCopy(blocks);

      container.querySelectorAll('[data-ph-block]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const bi = Number(btn.dataset.phBlock);
          if (droppedBlocks.includes(bi)) return;
          playPop();
          dictStatus = '';
          droppedBlocks.push(bi);
          draw();
        });
      });

      container.querySelector('#phD1UndoBtn')?.addEventListener('click', () => {
        playPop(); droppedBlocks.pop(); dictStatus = ''; draw();
      });
      container.querySelector('#phD1ResetBtn')?.addEventListener('click', () => {
        playPop(); resetDictWordState(); draw();
      });
      container.querySelector('#phD1CheckBtn')?.addEventListener('click', () => {
        const attempt = droppedBlocks.map((bi) => shuffled[bi].item).join('').toLowerCase();
        if (attempt === dw.word.toLowerCase()) {
          dictStatus = 'ok';
          playChime();
          markDone('dictation');
        } else {
          dictStatus = 'bad';
          shakeError = true;
          playBoop();
          if (dw.audioKey) setTimeout(() => playAudioKey(dw.audioKey, { examMode }), 300);
          setTimeout(() => { shakeError = false; }, 500);
        }
        draw();
      });

      container.querySelectorAll('[data-ph-miss]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.phMiss;
          missingChoice = val;
          const mIdx = dw.missingIndex !== undefined ? Math.min(Math.max(0, Number(dw.missingIndex)), blocks.length - 1) : Math.min(1, blocks.length - 1);
          const targetUnit = String(blocks[mIdx] ?? '');
          if (String(val).toLowerCase() === targetUnit.toLowerCase()) {
            dictStatus = 'ok';
            playChime();
            markDone('dictation');
          } else {
            dictStatus = 'bad';
            playBoop();
            if (dw.audioKey) setTimeout(() => playAudioKey(dw.audioKey, { examMode }), 300);
          }
          draw();
        });
      });

      container.querySelectorAll('[data-kbd]').forEach((k) => {
        k.addEventListener('click', () => {
          playPop();
          dictStatus = '';
          typedWord += k.dataset.kbd;
          draw();
        });
      });
      container.querySelector('#phKbdBackBtn')?.addEventListener('click', () => {
        playPop(); typedWord = typedWord.slice(0, -1); draw();
      });
      container.querySelector('#phKbdClearBtn')?.addEventListener('click', () => {
        playPop(); typedWord = ''; dictStatus = ''; draw();
      });
      container.querySelector('#phD3CheckBtn')?.addEventListener('click', () => {
        if (typedWord.trim().toLowerCase() === dw.word.toLowerCase()) {
          dictStatus = 'ok';
          playChime();
          markDone('dictation');
        } else {
          dictStatus = 'bad';
          shakeError = true;
          playBoop();
          if (dw.audioKey) setTimeout(() => playAudioKey(dw.audioKey, { examMode }), 300);
          setTimeout(() => { shakeError = false; }, 500);
        }
        draw();
      });
    }

    container.querySelector('#dictPrevBtn')?.addEventListener('click', () => {
      playPop(); dictIdx = Math.max(0, dictIdx - 1); resetDictWordState(); draw();
    });
    container.querySelector('#dictNextBtn')?.addEventListener('click', () => {
      playPop(); dictIdx = Math.min(dictItems.length - 1, dictIdx + 1); resetDictWordState(); draw();
    });
  };

  draw();
}
