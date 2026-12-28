/**
 * محرك «رحلة اليوم 🚀» + بطاقة «علّمني أنت 🗣️» — مختبر البطل أناناس V9-A
 * قواعد صارمة:
 * - منع التسجيل المزدوج: تسجيل أول محاولة فقط + كشف التخمين السريع (< 1500ms).
 * - الأولوية للمستحق أولًا (!isNew && isDue) بالأدنى صندوقًا ثم الأكثر تأخرًا.
 * - حد أقصى 3 أسئلة جديدة من الدروس التي بدأها/أكملها الطفل فقط (و 0 بعد غياب >= 3 أيام).
 * - بعد غياب >= 3 أيام: سؤال التهيئة السهل من صندوق 3 فأعلى.
 * - شاشة لطيفة عند خلو القائمة ترشد الطفل لبدء أول درس (دون احتفال بصفر أسئلة).
 * - حفظ عداد الإجابات الصحيحة والمجابة داخل session في ananas:v1 للاستئناف الكامل.
 * - خلط ترتيب خيارات الاختيار من متعدد عشوائيًا عند العرض.
 */
import { toAr, escHtml, localDateStr, diffLocalDays, renderSpeakBtn, renderLabeledSpeakBtn, burstConfetti } from './utils.js';
import { playPop, playChime, playBoop, playFanfare, playAudioSequence, stopAudio } from './audio.js';
import {
  loadLeitner, getOrInitSkill, recordSkillAttempt,
  getAbsenceDays, getTodaySession, saveTodaySession, saveLeitner
} from './leitner.js';
import { getState } from './store.js';

export const MAX_JOURNEY_QUESTIONS = 10;
export const MAX_NEW_PER_JOURNEY = 3;

function makeSkillId(lesson, qIdx) {
  const q = lesson.questions?.[qIdx];
  if (q && q.skillId) return String(q.skillId);
  return `${lesson.id}#q${qIdx + 1}`;
}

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

export async function buildJourneyPool(indexData, loadLessonByPath) {
  const pool = [];
  if (!indexData || !Array.isArray(indexData.subjects)) return pool;

  const fetches = [];
  for (const subj of indexData.subjects) {
    for (const unit of subj.units || []) {
      for (const l of unit.lessons || []) {
        if (!l.path || l.isQuran) continue;
        fetches.push(
          loadLessonByPath(l.path)
            .then((lesson) => ({ lesson, subj }))
            .catch(() => null)
        );
      }
    }
  }
  const loaded = await Promise.all(fetches);
  for (const item of loaded) {
    if (!item || !item.lesson) continue;
    const { lesson } = item;
    if (!Array.isArray(lesson.questions) || !lesson.questions.length) continue;
    lesson.questions.forEach((q, idx) => {
      if (!Array.isArray(q.options) || q.options.length < 2) return;
      if (typeof q.answerIndex !== 'number') return;
      pool.push({
        skillId: makeSkillId(lesson, idx),
        lessonId: lesson.id,
        subject: lesson.subject,
        lessonTitle: lesson.childTitle,
        dir: lesson.subject === 'english' || lesson.dir === 'ltr' ? 'ltr' : 'rtl',
        question: q
      });
    });
  }
  return pool;
}

/**
 * يختار قائمة رحلة اليوم:
 * - الأولوية للمستحق (!isNew && isDue) بالأدنى صندوقًا ثم الأكثر تأخرًا
 * - ثم بحد أقصى 3 أسئلة جديدة من الدروس التي بدأها/أكملها الطفل فقط (0 بعد غياب >= 3 أيام)
 * - بعد غياب >= 3 أيام: ابدأ بسؤال من صندوق 3 فأعلى إن وجد
 */
export function selectDailyQueue(pool, today = localDateStr()) {
  const data = loadLeitner();
  const st = getState();
  const prog = st.lessonProgress || {};
  const absenceDays = getAbsenceDays(today);

  // Resume existing session for today if not finished yet
  const existing = getTodaySession();
  if (existing && Array.isArray(existing.queue) && existing.queue.length > 0 && existing.pos < existing.queue.length) {
    const byId = new Map(pool.map((p) => [p.skillId, p]));
    const restored = existing.queue.map((id) => byId.get(id)).filter(Boolean);
    if (restored.length > 0) {
      return {
        queue: restored,
        pos: Math.min(existing.pos, restored.length - 1),
        answered: Number(existing.answered) || existing.pos,
        correct: Number(existing.correct) || 0,
        resumed: true,
        warmStart: false
      };
    }
  }

  const dueExisting = [];
  const newFromStarted = [];
  const warmCandidates = [];

  for (const item of pool) {
    const sk = data.skills[item.skillId];
    const isNew = !sk;
    const box = sk ? (Number(sk.box) || 1) : 1;
    const due = sk?.due || today;
    const isDue = !isNew && due <= today;

    if (!isNew && box >= 3) {
      warmCandidates.push({ item, box, due });
    }

    if (!isNew && isDue) {
      dueExisting.push({ item, box, due });
    } else if (isNew && Boolean(prog[item.lessonId])) {
      // ONLY pull new items from lessons the child already started or completed!
      newFromStarted.push({ item, box: 1, due: today });
    }
  }

  // Sort due items: lowest box first, then earliest due date (most overdue)
  dueExisting.sort((a, b) => {
    if (a.box !== b.box) return a.box - b.box;
    return a.due.localeCompare(b.due);
  });

  const chosen = [];
  const usedIds = new Set();

  for (const r of dueExisting) {
    if (chosen.length >= MAX_JOURNEY_QUESTIONS) break;
    chosen.push(r.item);
    usedIds.add(r.item.skillId);
  }

  // Add up to 3 new questions from started/completed lessons (0 new if absence >= 3 days!)
  const newCap = absenceDays >= 3 ? 0 : Math.min(MAX_NEW_PER_JOURNEY, MAX_JOURNEY_QUESTIONS - chosen.length);
  for (let i = 0; i < newFromStarted.length && i < newCap; i += 1) {
    const it = newFromStarted[i].item;
    if (!usedIds.has(it.skillId)) {
      chosen.push(it);
      usedIds.add(it.skillId);
    }
  }

  // After absence >= 3 days: start warmly with a box >= 3 skill
  let warmStart = false;
  if (absenceDays >= 3 && warmCandidates.length > 0 && chosen.length > 0) {
    warmCandidates.sort((a, b) => b.box - a.box);
    const easyItem = warmCandidates[0].item;
    const filtered = chosen.filter((it) => it.skillId !== easyItem.skillId);
    chosen.length = 0;
    chosen.push(easyItem, ...filtered.slice(0, MAX_JOURNEY_QUESTIONS - 1));
    warmStart = true;
  }

  if (chosen.length > 0 && !getState().parentTestMode) {
    const freshData = loadLeitner();
    chosen.forEach((it) => getOrInitSkill(freshData, it.skillId, today));
    saveLeitner(freshData);
    saveTodaySession(chosen.map((c) => c.skillId), 0, { answered: 0, correct: 0 });
  }

  return { queue: chosen, pos: 0, answered: 0, correct: 0, resumed: false, warmStart };
}

export async function renderJourneyView(container, { indexData, loadLessonByPath, onFinish } = {}) {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
  container.innerHTML = `<div class="loading-card">جارٍ تجهيز رحلة اليوم يا بطل...</div>`;

  const pool = await buildJourneyPool(indexData, loadLessonByPath);
  const { queue, pos: initialPos, answered: initAnswered, correct: initCorrect, warmStart } = selectDailyQueue(pool);

  // Friendly empty-queue screen differentiating brand-new learner vs finished reviews today
  if (!queue.length) {
    const hasStartedAny = Object.keys(getState().lessonProgress || {}).length > 0 ||
      Object.keys(loadLeitner().skills || {}).length > 0;
    container.innerHTML = hasStartedAny ? `
      <div class="lesson-toolbar">
        <a class="btn btn-outline btn-sm" href="#/">↩️ الرئيسية</a>
      </div>
      <section class="card text-center">
        <div style="font-size:2.6rem;">🎉</div>
        <h2 style="color:var(--primary-dark); margin:8px 0;">أحسنت يا بطل! لا توجد مراجعة متبقية اليوم 🎉</h2>
        <p style="font-weight:700; color:var(--muted); margin:6px 0 16px;">
          أنهيت مراجعاتك المستحقة لليوم — يمكنك استكشاف درس جديد أو أخذ استراحة ممتعة!
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:8px;">
          <a class="btn btn-primary" href="#/">🏠 العودة للرئيسية</a>
          <a class="btn btn-blue" href="#/report">📊 شاهد تقدّمك</a>
        </div>
      </section>
    ` : `
      <div class="lesson-toolbar">
        <a class="btn btn-outline btn-sm" href="#/">↩️ الرئيسية</a>
      </div>
      <section class="card text-center">
        <div style="font-size:2.6rem;">🌱</div>
        <h2 style="color:var(--primary-dark); margin:8px 0;">ابدأ أول درس لفتح رحلة اليوم!</h2>
        <p style="font-weight:700; color:var(--muted); margin:6px 0 16px;">
          رحلة اليوم تراجع فقط الدروس التي بدأتها أو أكملتها حتى لا تفاجئك أسئلة جديدة لم تدرسها بعد.
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:8px;">
          <a class="btn btn-gold" href="#/religion/u1/l1">🕌 ابدأ: أركان الإيمان</a>
          <a class="btn btn-blue" href="#/math/u1/l1">🔢 ابدأ: مصفوفات الضرب</a>
          <a class="btn btn-purple" href="#/english/u1/l1">🧩 Start: At School</a>
        </div>
      </section>
    `;
    return;
  }

  let pos = initialPos;
  let answeredTotal = initAnswered;
  let correctTotal = initCorrect;
  let firstTryFlag = true;
  let usedHintFlag = false;
  let answeredCorrect = false;
  let celebratePlayed = false;
  let shownAt = 0;

  const draw = () => {
    if (pos >= queue.length) {
      if (!celebratePlayed) {
        celebratePlayed = true;
        if (!getState().parentTestMode) {
          saveTodaySession(queue.map((x) => x.skillId), queue.length, {
            answered: answeredTotal,
            correct: correctTotal
          });
          playFanfare();
          burstConfetti();
        } else {
          playChime();
        }
        const finalPct = answeredTotal ? Math.round((correctTotal / answeredTotal) * 100) : 0;
        if (typeof onFinish === 'function') onFinish({ score: finalPct });
      }
      const pct = answeredTotal ? Math.round((correctTotal / answeredTotal) * 100) : 0;
      container.innerHTML = `
        <div class="lesson-toolbar">
          <a class="btn btn-outline btn-sm" href="#/">↩️ الرئيسية</a>
        </div>
        <section class="card lesson-done-card celebrate-card">
          ${!getState().parentTestMode ? `<img class="hero-img hero-celebrate" src="assets/images/anas_celebrate.webp" alt="البطل أنس يحتفل بالفوز" width="200" height="200" />` : `<div style="font-size:2.6rem;">🧪</div>`}
          <h2>أحسنت يا بطل أناناس! 🎉</h2>
          <p style="font-weight:800; margin:6px 0 12px;">
            أنهيت رحلة اليوم (${toAr(queue.length)} من ${toAr(queue.length)} أسئلة)!
            <br/>إجابات صحيحة من أول محاولة: <strong>${toAr(pct)}٪</strong> (${toAr(correctTotal)} / ${toAr(answeredTotal)})
          </p>
          <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:8px;">
            <a class="btn btn-primary" href="#/">🏠 العودة للرئيسية</a>
            <a class="btn btn-blue" href="#/report">📊 شاهد تقدّمك</a>
          </div>
        </section>
      `;
      return;
    }

    const entry = queue[pos];
    const q = entry.question;
    const isLtr = entry.dir === 'ltr';
    const pctBar = Math.round((pos / queue.length) * 100);
    const shuffledOpts = shuffleOptions(q.options, q.answerIndex);

    shownAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    container.innerHTML = `
      <div class="lesson-toolbar">
        <a class="btn btn-outline btn-sm" href="#/">↩️ الرئيسية</a>
        <span class="quiz-progress">رحلة اليوم: ${toAr(pos + 1)} / ${toAr(queue.length)}</span>
      </div>

      ${warmStart && pos === 0 ? `
        <div class="exam-paper-box" style="background:#f0fdf4; border-color:#4ade80; color:#166534;">
          🌟 أهلًا بعودتك يا بطل! بدأنا بسؤال مألوف لتسخين البطل أنس.
        </div>
      ` : ''}

      <div class="progress-track" style="margin-bottom:14px;" aria-label="تقدم رحلة اليوم">
        <div class="progress-fill" style="width:${pctBar}%"></div>
      </div>

      <section class="card lab-box" dir="${isLtr ? 'ltr' : 'rtl'}">
        <div class="lab-header" dir="rtl">
          <small style="font-weight:900; color:#0f766e;">${escHtml(entry.lessonTitle)}</small>
          ${q.hint ? `<button class="btn btn-outline btn-sm" type="button" id="jHintBtn">💡 تلميح</button>` : ''}
        </div>
        <div class="quiz-question-card">
          <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
            <p class="quiz-prompt">${escHtml(q.prompt || '')}</p>
            ${Array.isArray(q.audioSequence) && q.audioSequence.length
              ? `<button class="speak-btn" type="button" data-j-audio-seq="1" aria-label="اسمع الأصوات بالتتابع">🔊</button>`
              : (q.audioKey ? renderSpeakBtn(q.audioKey, 'اسمع السؤال') : '')}
          </div>
          ${q.visual ? `<div class="quiz-visual">${escHtml(q.visual)}</div>` : ''}
          <div id="jHintBox" hidden style="margin-top:8px; padding:8px 12px; background:#fef9c3; border-radius:12px; font-weight:800; color:#854d0e; font-size:0.9rem;">
            💡 ${escHtml(q.hint || '')}
          </div>
        </div>

        <div class="quiz-options">
          ${shuffledOpts.map((item, idx) => {
            const optText = typeof item.opt === 'string' ? item.opt : item.opt.text;
            return `
              <div class="quiz-opt-row">
                <button class="quiz-opt-btn" type="button" data-j-opt="${idx}" data-is-ok="${item.isCorrect ? '1' : '0'}">${escHtml(optText)}</button>
              </div>
            `;
          }).join('')}
        </div>

        <div id="jFeedbackMount"></div>

        <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-top:14px;">
          ${Array.isArray(q.audioSequence) && q.audioSequence.length
            ? `<button class="btn btn-blue btn-sm" type="button" data-j-audio-seq="1">🔊 ${isLtr ? 'Listen to Sounds' : 'اسمع الأصوات'}</button>`
            : (q.audioKey ? renderLabeledSpeakBtn(q.audioKey, isLtr ? 'Listen' : 'اسمع السؤال', 'btn btn-blue btn-sm') : '<span></span>')}
          <button class="btn btn-primary btn-sm" type="button" id="jNextBtn" disabled>
            ${pos === queue.length - 1 ? '🏁 إنهاء الرحلة' : 'السؤال التالي ⬅️'}
          </button>
        </div>
      </section>
    `;

    const fbMount = container.querySelector('#jFeedbackMount');
    const nextBtn = container.querySelector('#jNextBtn');

    container.querySelectorAll('[data-j-audio-seq]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        playAudioSequence(q.audioSequence, { gapMs: 350 });
      });
    });

    container.querySelector('#jHintBtn')?.addEventListener('click', () => {
      usedHintFlag = true;
      const hb = container.querySelector('#jHintBox');
      if (hb) hb.hidden = false;
      playPop();
    });

    container.querySelectorAll('[data-j-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (answeredCorrect) return;
        const isCorrect = btn.dataset.isOk === '1';
        const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const tooFast = (nowTs - shownAt) < 1500;

        container.querySelectorAll('[data-j-opt]').forEach((b) => b.classList.remove('wrong'));

        // Record ONLY the very first attempt — never double-record on correction!
        if (firstTryFlag) {
          recordSkillAttempt(entry.skillId, {
            correct: isCorrect,
            usedHint: usedHintFlag,
            tooFast
          });
          answeredTotal += 1;
          if (isCorrect && !usedHintFlag && !tooFast) correctTotal += 1;
          firstTryFlag = false;
        }

        if (isCorrect) {
          playChime();
          btn.classList.add('correct');
          answeredCorrect = true;
          saveTodaySession(queue.map((x) => x.skillId), pos + 1, {
            answered: answeredTotal,
            correct: correctTotal
          });
          container.querySelectorAll('[data-j-opt]').forEach((b) => { b.disabled = true; });
          if (nextBtn) nextBtn.disabled = false;
          fbMount.innerHTML = `<div class="quiz-feedback ok" dir="rtl">🌟 إجابة رائعة يا بطل! ${escHtml(q.explain || '')}</div>`;
        } else {
          playBoop();
          btn.classList.add('wrong');
          fbMount.innerHTML = `<div class="quiz-feedback bad" dir="rtl">💪 محاولة شجاعة! جرّب إجابة أخرى.</div>`;
        }
      });
    });

    nextBtn?.addEventListener('click', () => {
      stopAudio();
      playPop();
      pos += 1;
      firstTryFlag = true;
      usedHintFlag = false;
      answeredCorrect = false;
      draw();
    });
  };

  draw();
}

export function renderTeachMeCard(lesson) {
  const promptText = lesson.teachMePrompt ||
    `اشرح لبابا أو ماما فكرة «${lesson.childTitle || 'الدرس'}» بكلماتك البسيطة كأنك أنت المعلم!`;
  const dadQuestion = lesson.dadQuestion ||
    `سؤال مقترح للأب: «يا أستاذ أنس، ممكن تعطيني مثال واحد من الدرس وتشجّعني؟»`;

  return `
    <section class="card teach-me-card mt-16" dir="rtl">
      <div class="teach-me-layout">
        <img class="hero-img hero-teacher" src="assets/images/anas_teacher.webp" alt="المعلم الصغير أنس — علّمني أنت" width="160" height="160" loading="lazy" />
        <div class="teach-bubble">
          <h3>🗣️ علّمني أنت يا أستاذ أنس!</h3>
          <p class="teach-prompt">${escHtml(promptText)}</p>
          <div class="teach-dad-q">👨‍👦 ${escHtml(dadQuestion)}</div>
        </div>
      </div>
    </section>
  `;
}
