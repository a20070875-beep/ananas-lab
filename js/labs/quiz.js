/**
 * معمل الاختيار التفاعلي (Quiz Lab) — مختبر البطل أناناس V9-A
 * - تسجيل أول محاولة فقط في محرك لايتنر (منع التسجيل المزدوج والتخمين السريع < 1500ms).
 * - خلط ترتيب الخيارات عشوائيًا عند عرض كل سؤال.
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop, playAudioSequence, stopAudio } from '../audio.js';
import { recordSkillAttempt } from '../leitner.js';

function shuffleOptions(options, answerIndex) {
  const items = (options || []).map((opt, origIdx) => ({
    opt,
    isCorrect: origIdx === answerIndex
  }));
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function renderQuizLab(container, { lesson, heading = '🎯 هيا نختبر فهمنا!', examMode = false, onComplete } = {}) {
  const questions = Array.isArray(lesson.questions) ? lesson.questions : [];
  if (!questions.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800; color:#475569;">لا توجد أسئلة لهذا النشاط بعد.</p>`;
    return;
  }

  let currentIdx = 0;
  let correctCount = 0;
  let answeredCorrectly = new Set();
  let recordedFirstTry = new Set();
  let usedHintOnCurrent = false;
  let shownAt = 0;

  const draw = () => {
    const q = questions[currentIdx];
    const isMath = lesson.subject === 'math' || lesson.subject === 'foundation';
    const numDisp = (v) => (isMath ? toAr(v) : toAr(v));
    const skillId = q.skillId || `${lesson.id}#q${currentIdx + 1}`;
    const shuffledOpts = shuffleOptions(q.options, q.answerIndex);

    shownAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    container.innerHTML = `
      <div class="lab-header">
        <h3>${escHtml(heading)}</h3>
        <span class="quiz-progress">سؤال ${numDisp(currentIdx + 1)} من ${numDisp(questions.length)}</span>
      </div>
      <div class="quiz-question-card">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
          <p class="quiz-prompt">${escHtml(q.prompt || '')}</p>
          ${!lesson.audioPath && Array.isArray(q.audioSequence) && q.audioSequence.length
            ? `<button class="speak-btn" type="button" data-audio-seq="1" aria-label="اسمع الأصوات بالتتابع" title="اسمع الأصوات بالتتابع">🔊</button>`
            : (!lesson.audioPath && q.audioKey ? renderSpeakBtn(q.audioKey, 'اسمع السؤال') : '')}
        </div>
        ${examMode ? `<div style="font-size:0.82rem; font-weight:800; color:#4338ca; margin-bottom:8px;">📝 حاول قراءة السؤال بنفسك أولًا ثم اضغط 🔊 إن احتجت.</div>` : ''}
        ${q.visual ? `<div class="quiz-visual">${escHtml(q.visual)}</div>` : ''}
        ${q.hint ? `<button class="btn btn-outline btn-sm mt-10" type="button" id="quizHintBtn">💡 تلميح</button><div id="quizHintBox" hidden style="margin-top:8px; padding:8px 12px; background:#fef9c3; border-radius:12px; font-weight:800; color:#854d0e; font-size:0.88rem;">💡 ${escHtml(q.hint)}</div>` : ''}
      </div>
      <div class="quiz-options">
        ${shuffledOpts.map((item, idx) => {
          const optText = typeof item.opt === 'string' ? item.opt : item.opt.text;
          const optAudio = typeof item.opt === 'object' ? item.opt.audioKey : '';
          const optHasAr = /[\u0600-\u06FF]/.test(String(optText || ''));
          return `
            <div class="quiz-opt-row">
              <button class="quiz-opt-btn" type="button" dir="${optHasAr ? 'rtl' : 'ltr'}" data-opt-idx="${idx}" data-is-ok="${item.isCorrect ? '1' : '0'}">${escHtml(optText)}</button>
              ${!lesson.audioPath && optAudio ? renderSpeakBtn(optAudio, `استمع: ${optText}`) : ''}
            </div>
          `;
        }).join('')}
      </div>
      <div id="quizFeedbackMount"></div>
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:14px;">
        <button class="btn btn-outline btn-sm" type="button" id="quizPrevBtn" ${currentIdx === 0 ? 'disabled' : ''}>➡️ السابق</button>
        ${!lesson.audioPath && Array.isArray(q.audioSequence) && q.audioSequence.length
          ? `<button class="btn btn-blue btn-sm" type="button" data-audio-seq="1">🔊 اسمع الأصوات بالتتابع</button>`
          : (!lesson.audioPath && q.audioKey ? renderLabeledSpeakBtn(q.audioKey, 'أعد سماع السؤال', 'btn btn-blue btn-sm') : '')}
        <button class="btn btn-primary btn-sm" type="button" id="quizNextBtn">${currentIdx === questions.length - 1 ? '🏁 إنهاء التحدي' : 'السؤال التالي ⬅️'}</button>
      </div>
    `;

    const fbMount = container.querySelector('#quizFeedbackMount');

    container.querySelectorAll('[data-audio-seq]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        playAudioSequence(q.audioSequence, { gapMs: 350, examMode });
      });
    });

    container.querySelector('#quizHintBtn')?.addEventListener('click', () => {
      usedHintOnCurrent = true;
      const hb = container.querySelector('#quizHintBox');
      if (hb) hb.hidden = false;
      playPop();
    });

    container.querySelectorAll('.quiz-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const isCorrect = btn.dataset.isOk === '1';
        const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const tooFast = (nowTs - shownAt) < 1500;

        container.querySelectorAll('.quiz-opt-btn').forEach((b) => b.classList.remove('wrong'));

        // Record ONLY the very first attempt for this question in this session
        const isFirstTry = !recordedFirstTry.has(currentIdx);
        if (isFirstTry) {
          recordedFirstTry.add(currentIdx);
          recordSkillAttempt(skillId, {
            correct: isCorrect,
            usedHint: usedHintOnCurrent,
            tooFast
          });
          if (isCorrect) correctCount += 1;
        }

        if (isCorrect) {
          playChime();
          btn.classList.add('correct');
          answeredCorrectly.add(currentIdx);
          container.querySelectorAll('.quiz-opt-btn').forEach((b) => { b.disabled = true; });
          fbMount.innerHTML = `
            <div class="quiz-feedback ok">
              🌟 إجابة صحيحة يا بطل! ${escHtml(q.explain || '')}
              ${!lesson.audioPath && q.explainAudioKey ? renderSpeakBtn(q.explainAudioKey, 'اسمع الشرح') : ''}
            </div>
          `;
        } else {
          playBoop();
          btn.classList.add('wrong');
          fbMount.innerHTML = `
            <div class="quiz-feedback bad">
              💪 محاولة شجاعة! جرّب إجابة أخرى. ${q.hint ? `تلميح: ${escHtml(q.hint)}` : ''}
            </div>
          `;
        }
      });
    });

    container.querySelector('#quizPrevBtn')?.addEventListener('click', () => {
      stopAudio();
      playPop();
      if (currentIdx > 0) {
        currentIdx -= 1;
        usedHintOnCurrent = false;
        draw();
      }
    });

    container.querySelector('#quizNextBtn')?.addEventListener('click', () => {
      stopAudio();
      playPop();
      if (currentIdx < questions.length - 1) {
        currentIdx += 1;
        usedHintOnCurrent = false;
        draw();
      } else {
        const rawScore = Math.round(((answeredCorrectly.size > 0 ? Math.max(correctCount, Math.round(answeredCorrectly.size * 0.7)) : 0) / questions.length) * 100);
        const finalScore = Math.min(100, Math.max(0, rawScore));
        const stars = finalScore >= 85 ? 3 : finalScore >= 55 ? 2 : 1;
        if (typeof onComplete === 'function') {
          onComplete({ score: finalScore, starsEarned: stars });
        }
      }
    });
  };

  draw();
}
