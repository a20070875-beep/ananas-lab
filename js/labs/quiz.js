/**
 * معمل الاختيار التفاعلي (Quiz Lab) — مختبر البطل أناناس V8
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

export function renderQuizLab(container, { lesson, heading = '🎯 هيا نختبر فهمنا!', examMode = false, onComplete } = {}) {
  const questions = Array.isArray(lesson.questions) ? lesson.questions : [];
  if (!questions.length) {
    container.innerHTML = `<p class="text-center" style="font-weight:800; color:#475569;">لا توجد أسئلة لهذا النشاط بعد.</p>`;
    return;
  }

  let currentIdx = 0;
  let correctCount = 0;
  let answeredCorrectly = new Set();
  let wrongAttemptOnCurrent = false;

  const draw = () => {
    const q = questions[currentIdx];
    const isMath = lesson.subject === 'math' || lesson.subject === 'foundation';
    const numDisp = (v) => (isMath ? toAr(v) : toAr(v));

    container.innerHTML = `
      <div class="lab-header">
        <h3>${escHtml(heading)}</h3>
        <span class="quiz-progress">سؤال ${numDisp(currentIdx + 1)} من ${numDisp(questions.length)}</span>
      </div>
      <div class="quiz-question-card">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
          <p class="quiz-prompt">${escHtml(q.prompt || '')}</p>
          ${!lesson.audioPath && q.audioKey ? renderSpeakBtn(q.audioKey, 'اسمع السؤال') : ''}
        </div>
        ${examMode ? `<div style="font-size:0.82rem; font-weight:800; color:#4338ca; margin-bottom:8px;">📝 حاول قراءة السؤال بنفسك أولًا ثم اضغط 🔊 إن احتجت.</div>` : ''}
        ${q.visual ? `<div class="quiz-visual">${escHtml(q.visual)}</div>` : ''}
      </div>
      <div class="quiz-options">
        ${(q.options || []).map((opt, idx) => {
          const optText = typeof opt === 'string' ? opt : opt.text;
          const optAudio = typeof opt === 'object' ? opt.audioKey : '';
          return `
            <div class="quiz-opt-row">
              <button class="quiz-opt-btn" type="button" data-opt-idx="${idx}">${escHtml(optText)}</button>
              ${!lesson.audioPath && optAudio ? renderSpeakBtn(optAudio, `استمع: ${optText}`) : ''}
            </div>
          `;
        }).join('')}
      </div>
      <div id="quizFeedbackMount"></div>
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:14px;">
        <button class="btn btn-outline btn-sm" type="button" id="quizPrevBtn" ${currentIdx === 0 ? 'disabled' : ''}>➡️ السابق</button>
        ${!lesson.audioPath && q.audioKey ? renderLabeledSpeakBtn(q.audioKey, 'أعد سماع السؤال', 'btn btn-blue btn-sm') : ''}
        <button class="btn btn-primary btn-sm" type="button" id="quizNextBtn">${currentIdx === questions.length - 1 ? '🏁 إنهاء التحدي' : 'السؤال التالي ⬅️'}</button>
      </div>
    `;

    const fbMount = container.querySelector('#quizFeedbackMount');

    container.querySelectorAll('.quiz-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosenIdx = Number(btn.dataset.optIdx);
        const isCorrect = chosenIdx === q.answerIndex;

        container.querySelectorAll('.quiz-opt-btn').forEach((b) => b.classList.remove('wrong'));
        if (isCorrect) {
          playChime();
          btn.classList.add('correct');
          if (!answeredCorrectly.has(currentIdx)) {
            answeredCorrectly.add(currentIdx);
            if (!wrongAttemptOnCurrent) correctCount += 1;
          }
          container.querySelectorAll('.quiz-opt-btn').forEach((b) => { b.disabled = true; });
          fbMount.innerHTML = `
            <div class="quiz-feedback ok">
              🌟 إجابة صحيحة يا بطل! ${escHtml(q.explain || '')}
              ${!lesson.audioPath && q.explainAudioKey ? renderSpeakBtn(q.explainAudioKey, 'اسمع الشرح') : ''}
            </div>
          `;
        } else {
          playBoop();
          wrongAttemptOnCurrent = true;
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
      playPop();
      if (currentIdx > 0) {
        currentIdx -= 1;
        wrongAttemptOnCurrent = false;
        draw();
      }
    });

    container.querySelector('#quizNextBtn')?.addEventListener('click', () => {
      playPop();
      if (currentIdx < questions.length - 1) {
        currentIdx += 1;
        wrongAttemptOnCurrent = false;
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
