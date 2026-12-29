/**
 * معمل تركيب الكلمات الإنجليزية من بطاقات الحروف (Word Builder Lab) — V9-D
 * - خلط عشوائي حقيقي (Fisher-Yates) يُنفَّذ مرة واحدة لكل كلمة مع ضمان عدم تطابق الترتيب الأصلي (وطول ٢ يعكس العنصرين).
 * - الإطار dir="rtl" وبطاقات الحروف/الكلمات فقط dir="ltr".
 * - لا يكرر استدعاء onComplete/onBlendComplete، ويتكامل مع بوابة الإتقان الحقيقي (إكمال + اختبار ≥ ٨٠٪).
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop, playAudioKey } from '../audio.js';
import { fisherYatesDerange } from './phonics-lab.js';
import { showCoach } from '../coach.js';

export function renderWordBuilderLab(container, { lesson, examMode = false, onBlendComplete, onComplete } = {}) {
  const words = Array.isArray(lesson.builderWords) ? lesson.builderWords : [];
  if (!words.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800; color:#475569;">لا توجد كلمات مضافة بعد.</p>`;
    return;
  }

  let wordIdx = 0;
  let pickedCardIndices = [];
  let status = ''; // '' | 'ok' | 'bad'
  let solvedWords = new Set();
  let notifiedPractice = false;
  let notifiedLegacyDone = false;
  const shuffleCache = new Map();

  const getCardsForWord = (idx) => {
    if (!shuffleCache.has(idx)) {
      const letters = String(words[idx]?.word || '').toLowerCase().split('');
      shuffleCache.set(idx, fisherYatesDerange(letters).map((x) => ({ ch: x.item, idx: x.origIdx })));
    }
    return shuffleCache.get(idx);
  };

  const draw = () => {
    const item = words[wordIdx];
    const letters = String(item.word || '').toLowerCase().split('');
    const cards = getCardsForWord(wordIdx);

    container.innerHTML = `
      <div class="lab-header" dir="rtl">
        <h3>🧩 اسمع الكلمة وركّبها من بطاقات الحروف</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>

      <div class="noor-word-strip" dir="ltr">
        ${words.map((w, i) => `
          <button class="noor-word-pill ${i === wordIdx ? 'active' : ''}" type="button" data-wb-idx="${i}">
            <span aria-hidden="true">${escHtml(w.icon || '🔤')}</span>
            <strong>${solvedWords.has(i) ? escHtml(w.word) : `${toAr(i + 1)}`}</strong>
          </button>
        `).join('')}
      </div>

      <div class="wb-listen-card" dir="rtl">
        <div class="wb-emoji" aria-hidden="true">${escHtml(item.icon || '🎧')}</div>
        <div class="wb-meaning">
          <strong>${escHtml(item.meaningAr || '')}</strong>
          <small dir="ltr" style="display:inline-block; text-align:start;">${escHtml(item.hintAr || 'اضغط الزر لتسمع الكلمة ثم رتّب الحروف من اليسار لليمين.')}</small>
        </div>
        ${item.audioKey ? `<button class="btn btn-purple btn-sm" id="wbListenBtn" type="button" data-audio-key="${escHtml(item.audioKey)}">🔊 Listen</button>` : ''}
      </div>

      <div class="elkonin-row" dir="ltr">
        ${letters.map((_, slotIdx) => {
          const cardIdx = pickedCardIndices[slotIdx];
          const ch = cardIdx !== undefined ? cards[cardIdx].ch : '';
          return `<div class="elkonin-box ${ch ? 'is-lit' : ''}">${escHtml(ch || '_')}</div>`;
        }).join('')}
      </div>

      <div class="order-bank" dir="ltr" style="justify-content:center;">
        ${cards.map((c, ci) => `
          <button class="order-chip magnet-tile wb-tile" type="button" data-wb-card="${ci}" ${pickedCardIndices.includes(ci) ? 'disabled' : ''}>
            ${escHtml(c.ch)}
          </button>
        `).join('')}
      </div>

      <div class="noor-actions" dir="rtl">
        <button class="btn btn-outline btn-sm" type="button" id="wbUndoBtn" ${!pickedCardIndices.length ? 'disabled' : ''}>↩️ تراجع</button>
        <button class="btn btn-outline btn-sm" type="button" id="wbResetBtn">🔄 إعادة</button>
        <button class="btn btn-green btn-sm" type="button" id="wbCheckBtn" ${pickedCardIndices.length < letters.length ? 'disabled' : ''}>✅ تحقّق</button>
      </div>

      ${status === 'ok' ? `<div class="quiz-feedback ok" dir="rtl">🌟 ممتاز يا بطل! ركّبت كلمة <strong dir="ltr">${escHtml(item.word)}</strong> بشكل صحيح! ✍️ اكتبها مرة في كراستك.</div>` : ''}
      ${status === 'bad' ? `<div class="quiz-feedback bad" dir="rtl">💪 استمع للكلمة مرة أخرى وحاول إعادة ترتيب الحروف!</div>` : ''}

      <div class="noor-actions" dir="rtl" style="margin-top:12px;">
        <button class="btn btn-outline btn-sm" type="button" id="wbPrevBtn" ${wordIdx === 0 ? 'disabled' : ''}>➡️ السابقة</button>
        <span class="quiz-progress">كلمة ${toAr(wordIdx + 1)} / ${toAr(words.length)}</span>
        <button class="btn btn-primary btn-sm" type="button" id="wbNextBtn" ${wordIdx === words.length - 1 ? 'disabled' : ''}>التالية ⬅️</button>
      </div>
    `;

    const listenBtn = container.querySelector('#wbListenBtn');
    if (listenBtn && wordIdx === 0 && !solvedWords.size) {
      showCoach('listen', listenBtn, { autoAudio: !examMode });
    }

    container.querySelectorAll('[data-wb-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        wordIdx = Number(b.dataset.wbIdx) || 0;
        pickedCardIndices = [];
        status = '';
        playPop();
        draw();
      });
    });

    container.querySelectorAll('[data-wb-card]').forEach((b) => {
      b.addEventListener('click', () => {
        const ci = Number(b.dataset.wbCard);
        if (pickedCardIndices.includes(ci)) return;
        pickedCardIndices.push(ci);
        status = '';
        playPop();
        draw();
      });
    });

    container.querySelector('#wbUndoBtn')?.addEventListener('click', () => {
      pickedCardIndices.pop();
      status = '';
      playPop();
      draw();
    });
    container.querySelector('#wbResetBtn')?.addEventListener('click', () => {
      pickedCardIndices = [];
      status = '';
      playPop();
      draw();
    });
    container.querySelector('#wbCheckBtn')?.addEventListener('click', () => {
      const attempt = pickedCardIndices.map((ci) => cards[ci].ch).join('').toLowerCase();
      if (attempt === item.word.toLowerCase()) {
        status = 'ok';
        solvedWords.add(wordIdx);
        playChime();
        const needed = Math.min(2, words.length);
        if (solvedWords.size >= needed) {
          if (!notifiedPractice) {
            notifiedPractice = true;
            onBlendComplete?.({ solvedCount: solvedWords.size });
            if (lesson.subject === 'foundation') {
              onComplete?.({ kind: 'lab_blend_done', solvedCount: solvedWords.size });
            }
          }
          if (!notifiedLegacyDone && typeof onComplete === 'function' && lesson.subject !== 'foundation') {
            notifiedLegacyDone = true;
            onComplete({ score: Math.round((solvedWords.size / words.length) * 100), starsEarned: 3 });
          }
        }
      } else {
        status = 'bad';
        playBoop();
        if (item.audioKey) setTimeout(() => playAudioKey(item.audioKey, { examMode }), 300);
      }
      draw();
    });

    container.querySelector('#wbPrevBtn')?.addEventListener('click', () => {
      if (wordIdx > 0) { wordIdx -= 1; pickedCardIndices = []; status = ''; playPop(); draw(); }
    });
    container.querySelector('#wbNextBtn')?.addEventListener('click', () => {
      if (wordIdx < words.length - 1) { wordIdx += 1; pickedCardIndices = []; status = ''; playPop(); draw(); }
    });
  };

  draw();
}
