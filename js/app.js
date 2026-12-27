/**
 * المنسّق الرئيسي لمختبر البطل أناناس V8 (ES Modules — بدون Build)
 */
import { toAr, localDateStr, escHtml, showToast, burstConfetti, ICONS, renderSpeakBtn, renderLabeledSpeakBtn } from './utils.js';
import { playPop, playChime, playFanfare, toggleSFX, stopAudio, playAudioKey, unlockAudio } from './audio.js';
import {
  loadLocalState, getState, setParentTestMode, setExamMode,
  setFoundationReturn, clearFoundationReturn, recordLessonResult,
  resetSessionState, computeMetrics, exportProgressJson, importProgressJson
} from './store.js';
import {
  loadCloudConfig, setCloudChangeListener, openCloudModal, closeCloudModal,
  saveCloudConfigFromModal, testCloudConnection, loadFromCloud,
  syncToCloud, scheduleAutoSave, copyShareableWhatsAppLink,
  getCloudConfig, getCloudHistory
} from './cloud.js';
import { parseRoute, navigate } from './router.js';
import { renderQuizLab } from './labs/quiz.js';
import { renderOrderLab } from './labs/order.js';
import { renderArrayLab } from './labs/array.js';
import { renderNoorLab } from './labs/noor-lab.js';
import { renderPhonicsLab } from './labs/phonics-lab.js';
import { renderMathInteractiveLab } from './labs/math-interactive.js';
import { renderWordBuilderLab } from './labs/word-builder.js';
import { renderJourneyView, renderTeachMeCard } from './journey.js';
import { computeOverallLeitnerStats } from './leitner.js';

let indexData = null;
let lessonCache = new Map();
let activeStoryIdx = 0;
let activeExampleIdx = 0;
let activeManualExample = null;
let currentLessonObj = null;

const appEl = document.getElementById('app');

async function loadIndex() {
  if (indexData) return indexData;
  const res = await fetch('data/index.json?v=9a', { cache: 'no-store' });
  if (!res.ok) throw new Error('تعذر تحميل فهرس المنهج data/index.json');
  indexData = await res.json();
  return indexData;
}

async function loadLessonByPath(path) {
  if (lessonCache.has(path)) return lessonCache.get(path);
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${path}${sep}v=9a`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`تعذر تحميل الدرس: ${path}`);
  const data = await res.json();
  lessonCache.set(path, data);
  return data;
}

function findLessonMeta(route) {
  if (!indexData) return null;
  if (route.name === 'foundation') {
    const fSubj = indexData.subjects.find((s) => s.id === 'foundation');
    if (!fSubj) return null;
    for (const u of fSubj.units || []) {
      for (const l of u.lessons || []) {
        if (l.slug === route.slug || l.id === `foundation.${route.slug}`) {
          return { subject: fSubj, unit: u, lesson: l };
        }
      }
    }
    return null;
  }
  const subj = indexData.subjects.find((s) => s.id === route.subject);
  if (!subj) return null;
  for (const u of subj.units || []) {
    if (u.code === route.unit) {
      for (const l of u.lessons || []) {
        if (l.code === route.lesson) {
          return { subject: subj, unit: u, lesson: l };
        }
      }
    }
  }
  return null;
}

function findFoundationById(foundationId) {
  if (!indexData || !foundationId) return null;
  const fSubj = indexData.subjects.find((s) => s.id === 'foundation');
  if (!fSubj) return null;
  for (const u of fSubj.units || []) {
    for (const l of u.lessons || []) {
      if (l.id === foundationId || l.slug === foundationId) return l;
    }
  }
  return null;
}

function updateHeaderUI() {
  const st = getState();
  const modeBtn = document.getElementById('modeBtn');
  const examBtn = document.getElementById('examBtn');
  const testBanner = document.getElementById('testBanner');
  const examBanner = document.getElementById('examBanner');
  const starsChip = document.getElementById('starsChip');

  document.body.classList.toggle('is-test-mode', st.parentTestMode);
  if (modeBtn) {
    modeBtn.classList.toggle('is-test', st.parentTestMode);
    modeBtn.innerHTML = st.parentTestMode
      ? '<span class="pill-ico" aria-hidden="true">🧪</span><span>تجربة ولي الأمر</span>'
      : '<span class="pill-ico" aria-hidden="true">🍍</span><span>وضع أنس</span>';
  }
  if (testBanner) testBanner.hidden = !st.parentTestMode;

  if (examBtn) {
    examBtn.classList.toggle('is-exam', st.examMode);
    examBtn.innerHTML = st.examMode
      ? '<span class="pill-ico" aria-hidden="true">📝</span><span>الامتحان مفعّل</span>'
      : '<span class="pill-ico" aria-hidden="true">📝</span><span>وضع الامتحان</span>';
  }
  if (examBanner) examBanner.hidden = !st.examMode;

  if (starsChip) {
    starsChip.textContent = `⭐ ${toAr(st.stars || 0)}`;
  }

  // Compact active-mode reminder badge in the simplified bar so Dad never forgets Test/Exam mode is ON
  const activeBadge = document.getElementById('activeModeBadge');
  if (activeBadge) {
    if (st.parentTestMode && st.examMode) {
      activeBadge.hidden = false;
      activeBadge.className = 'active-mode-badge is-test';
      activeBadge.textContent = '🧪📝';
    } else if (st.parentTestMode) {
      activeBadge.hidden = false;
      activeBadge.className = 'active-mode-badge is-test';
      activeBadge.textContent = '🧪 تجربة';
    } else if (st.examMode) {
      activeBadge.hidden = false;
      activeBadge.className = 'active-mode-badge is-exam';
      activeBadge.textContent = '📝 امتحان';
    } else {
      activeBadge.hidden = true;
      activeBadge.textContent = '';
    }
  }
  syncParentStatusDot();
}

function syncParentStatusDot() {
  const dot = document.getElementById('parentStatusDot');
  const pill = document.getElementById('cloudPill');
  if (!dot || !pill) return;
  dot.className = 'status-dot';
  if (pill.classList.contains('synced')) {
    dot.classList.add('is-synced');
    dot.title = 'السحابة متصلة';
  } else if (pill.classList.contains('saving')) {
    dot.classList.add('is-saving');
    dot.title = 'جارٍ الحفظ...';
  } else if (pill.classList.contains('offline')) {
    dot.classList.add('is-offline');
    dot.title = 'حفظ محلي / طابور معلّق';
  } else {
    dot.title = 'غير مربوط بالسحابة';
  }
}

function renderQuickNav(route) {
  const nav = document.getElementById('quickNav');
  if (!nav) return;
  const tabs = [
    { href: '#/', label: 'الرئيسية', key: 'home', icon: ICONS.home, audio: 'ui.tab.home' },
    { href: '#/religion', label: 'الدين', key: 'religion', icon: ICONS.religion, audio: 'ui.tab.religion' },
    { href: '#/arabic', label: 'العربي', key: 'arabic', icon: ICONS.arabic, audio: 'ui.tab.arabic' },
    { href: '#/math', label: 'الرياضيات', key: 'math', icon: ICONS.math, audio: 'ui.tab.math' },
    { href: '#/english', label: 'English', key: 'english', icon: ICONS.english, audio: 'ui.tab.english' },
    { href: '#/foundation', label: 'التأسيس', key: 'foundation', icon: ICONS.foundation, audio: 'ui.tab.foundation' },
    { href: '#/report', label: 'التقرير', key: 'report', icon: ICONS.report, audio: 'ui.tab.report' }
  ];
  const activeKey = route.name === 'home'
    ? 'home'
    : route.name === 'report'
      ? 'report'
      : route.subject || 'home';

  nav.innerHTML = tabs.map((t) => `
    <div class="nav-tab ${activeKey === t.key ? 'active' : ''}" role="link" tabindex="0" data-nav="${t.href}">
      ${t.icon}
      <span>${escHtml(t.label)}</span>
      ${renderSpeakBtn(t.audio, `استمع: ${t.label}`)}
    </div>
  `).join('');
}

function renderHomeView() {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
  const st = getState();
  const subjects = indexData?.subjects || [];

  const cardsHtml = subjects.map((s) => {
    let total = 0;
    let ready = 0;
    let done = 0;
    (s.units || []).forEach((u) => {
      (u.lessons || []).forEach((l) => {
        total += 1;
        if (l.path) ready += 1;
        if (st.lessonProgress?.[l.id]?.completed) done += 1;
      });
    });
    const pct = ready ? Math.round((done / ready) * 100) : 0;
    const iconSvg = ICONS[s.id] || ICONS.home;
    const isLtr = s.id === 'english';
    return `
      <div class="subject-card subj-${escHtml(s.id)}" ${isLtr ? 'dir="ltr"' : ''}>
        <div class="subject-card-head">
          <div class="subject-icon">${iconSvg}</div>
          <span class="exam-date-badge">${s.examDate ? `📅 ${escHtml(s.examDate)}` : '🪜 مسار داعم'}</span>
        </div>
        <h3>${escHtml(s.title)}</h3>
        <p>${escHtml(s.subtitle || '')}</p>
        <div class="progress-track" aria-label="نسبة الإنجاز">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <small style="font-weight:800; color:#475569;">
          جاهز للتشغيل: ${toAr(ready)} من ${toAr(total)} درس • المنجز: ${toAr(done)}
        </small>
        <div class="subject-card-actions">
          <a class="btn btn-primary btn-sm" style="flex:1;" href="#/${escHtml(s.id)}">ابدأ الآن</a>
          ${renderLabeledSpeakBtn(s.audioKey || `ui.subj.${s.id}`, 'استمع', 'btn btn-outline btn-sm')}
        </div>
      </div>
    `;
  }).join('');

  appEl.innerHTML = `
    <section class="card home-welcome">
      <h1>أهلًا يا بطل أناناس! 🍍✨</h1>
      <p>
        تنقّل بحرية بين كل المواد والدروس بدون أي أقفال. كل زر بجانبه 🔊 ليساعدك على الفهم بسهولة.
        جدول امتحانات محافظة الفيوم: <strong>الدين ٣ يناير</strong> • <strong>العربي ٩ يناير</strong> •
        <strong>الرياضيات ١٠ يناير</strong> • <strong>الإنجليزي ١١ يناير</strong>.
      </p>
      <div class="journey-cta-wrap">
        <a class="btn btn-gold btn-lg journey-cta-btn" href="#/journey">رحلة اليوم 🚀</a>
      </div>
      <div class="welcome-actions">
        <a class="btn btn-primary btn-sm" href="#/math/u5/l1">⏰ الساعة ٦٠ دقيقة</a>
        <a class="btn btn-blue btn-sm" href="#/math/u1/l1">🔢 مصفوفات الضرب</a>
        <a class="btn btn-purple btn-sm" href="#/english/u1/l1">🧩 English Word Builder</a>
        ${renderLabeledSpeakBtn('ui.home.welcome', 'اسمع الترحيب', 'btn btn-outline btn-sm')}
      </div>
    </section>

    <div class="section-title">
      <h2>📚 المواد الدراسية ومسار التأسيس</h2>
      ${renderSpeakBtn('ui.home.subjects', 'المواد الدراسية')}
    </div>
    <section class="subject-grid">${cardsHtml}</section>

    <section class="card mt-16">
      <div class="story-head">
        <h3>📅 جدول امتحانات الصف الثالث الابتدائي (الفيوم — ٢٠٢٦ / ٢٠٢٧)</h3>
      </div>
      <div style="overflow-x:auto;">
        <table class="history-table">
          <thead>
            <tr><th>المادة</th><th>موعد الامتحان</th><th>ملاحظة مهمة</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>التربية الدينية</strong></td><td>٣ يناير ٢٠٢٧</td><td>نسبة النجاح المطلوبة <strong>٧٠٪</strong></td></tr>
            <tr><td><strong>اللغة العربية</strong></td><td>٩ يناير ٢٠٢٧</td><td>مع تأسيس نور البيان الموازي</td></tr>
            <tr><td><strong>الرياضيات (ياباني)</strong></td><td>١٠ يناير ٢٠٢٧</td><td>بالأرقام العربية (٠-٩) وساعة ٦٠ شرطة</td></tr>
            <tr><td><strong>اللغة الإنجليزية</strong></td><td>١١ يناير ٢٠٢٧</td><td>عرض LTR للوحدات الست</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderSubjectView(subjectId) {
  const subj = (indexData?.subjects || []).find((s) => s.id === subjectId);
  if (!subj) {
    appEl.innerHTML = `<div class="card text-center"><h2>المادة غير موجودة</h2><a class="btn btn-primary" href="#/">العودة للرئيسية</a></div>`;
    return;
  }
  const isLtr = subjectId === 'english';
  document.documentElement.dir = isLtr ? 'ltr' : 'rtl';
  document.documentElement.lang = isLtr ? 'en' : 'ar';

  const st = getState();
  const unitsHtml = (subj.units || []).map((u) => {
    // Strictly hide any incomplete lesson without a real data path
    const readyLessons = (u.lessons || []).filter((l) => Boolean(l.path));
    if (!readyLessons.length) return '';
    const lessonsHtml = readyLessons.map((l) => {
      const prog = st.lessonProgress?.[l.id];
      const isDone = Boolean(prog?.completed);
      const href = l.subject === 'foundation'
        ? `#/foundation/${l.slug}`
        : `#/${subj.id}/${u.code}/${l.code}`;
      const statusBadge = isDone
        ? `<span class="lesson-badge done">✅ منجز (${toAr(prog.bestScore || 100)}٪)</span>`
        : l.isQuran
          ? `<span class="lesson-badge quran">📖 تلاوة يدوية</span>`
          : `<span class="lesson-badge ready">🎯 جاهز الآن</span>`;
      return `
        <article class="lesson-item ${isDone ? 'is-done' : 'is-ready'}">
          <div class="lesson-item-top">
            ${statusBadge}
            ${l.audioKey ? renderSpeakBtn(l.audioKey, `استمع: ${l.title}`) : ''}
          </div>
          <h4>${escHtml(l.title)}</h4>
          ${l.note ? `<small>${escHtml(l.note)}</small>` : ''}
          <a class="btn btn-primary btn-sm mt-10" href="${href}">${isDone ? '🔁 راجع الدرس' : '▶️ افتح الدرس'}</a>
        </article>
      `;
    }).join('');
    return `
      <section class="unit-box">
        <div class="unit-header">
          <h3>${escHtml(u.title)}</h3>
          ${u.note ? `<small style="font-weight:800; color:#0f766e;">${escHtml(u.note)}</small>` : ''}
        </div>
        <div class="lesson-list">${lessonsHtml}</div>
      </section>
    `;
  }).join('');

  appEl.innerHTML = `
    <div class="lesson-toolbar">
      <a class="btn btn-outline btn-sm" href="#/">${isLtr ? '← Home' : '↩️ الرئيسية'}</a>
      ${renderLabeledSpeakBtn(subj.audioKey || `ui.subj.${subj.id}`, isLtr ? 'Listen' : 'اسمع اسم المادة', 'btn btn-blue btn-sm')}
    </div>
    <section class="card lesson-hero">
      <div style="display:flex; align-items:center; gap:12px;">
        <div class="subject-icon">${ICONS[subj.id] || ICONS.home}</div>
        <div>
          <h1>${escHtml(subj.title)}</h1>
          <p style="margin:0; font-weight:700; color:#475569;">${escHtml(subj.subtitle || '')} ${subj.examDate ? `• موعد الامتحان: ${escHtml(subj.examDate)}` : ''}</p>
        </div>
      </div>
    </section>
    ${unitsHtml}
  `;
}

function renderStoryBlock(lesson) {
  const stations = Array.isArray(lesson.story) ? lesson.story : [];
  if (!stations.length) return '';
  if (activeStoryIdx >= stations.length) activeStoryIdx = 0;
  const st = stations[activeStoryIdx];
  return `
    <section class="card story-card" id="storySection">
      <div class="story-head">
        <h3>📖 قصة الدرس (${toAr(activeStoryIdx + 1)} / ${toAr(stations.length)})</h3>
        <div class="story-dots">
          ${stations.map((_, i) => `
            <button class="story-dot ${i === activeStoryIdx ? 'active' : ''}" type="button" data-story-idx="${i}" aria-label="محطة ${toAr(i + 1)}"></button>
          `).join('')}
        </div>
      </div>
      <div class="story-station">
        <div class="story-visual" aria-hidden="true">${escHtml(st.icon || '🍍')}</div>
        <div class="story-content">
          <h4>${escHtml(st.title || '')}</h4>
          <p>${escHtml(st.text || '')}</p>
        </div>
      </div>
      <div class="story-nav">
        <button class="btn btn-outline btn-sm" type="button" id="storyPrevBtn" ${activeStoryIdx === 0 ? 'disabled' : ''}>➡️ السابق</button>
        ${st.audioKey ? renderLabeledSpeakBtn(st.audioKey, 'اسمع هذه المحطة', 'btn btn-blue btn-sm') : ''}
        <button class="btn btn-gold btn-sm" type="button" id="storyNextBtn" ${activeStoryIdx === stations.length - 1 ? 'disabled' : ''}>التالي ⬅️</button>
      </div>
    </section>
  `;
}

function renderQuranBlock(lesson) {
  if (!lesson.audioPath) return '';
  const verses = Array.isArray(lesson.versesPreview) ? lesson.versesPreview : [];
  return `
    <section class="card quran-card">
      <h3>📖 التلاوة اليدوية لسورة الغاشية (ممنوع الصوت الآلي)</h3>
      ${verses.length ? `<div class="quran-text">${verses.map((v) => `<div>${escHtml(v)}</div>`).join('')}</div>` : ''}
      <audio class="quran-audio" id="quranAudioPlayer" controls preload="metadata" src="${escHtml(lesson.audioPath)}"></audio>
      <div class="quran-note" id="quranAudioStatus">
        📂 مسار التلاوة المعتمد: <code>${escHtml(lesson.audioPath)}</code> — ضع ملف تلاوة قارئ أو تسجيلك الشخصي بهذا المسار وسيعمل مباشرة.
      </div>
    </section>
  `;
}

function renderExampleBar(lesson) {
  const examples = Array.isArray(lesson.examples) ? lesson.examples : [];
  if (!examples.length && !lesson.allowManualExample) return '';
  const ex = activeManualExample || examples[activeExampleIdx] || null;
  const labelText = ex
    ? (ex.label || (ex.rows && ex.cols ? `مثال: ${toAr(ex.rows)} صفوف × ${toAr(ex.cols)} أعمدة` : 'مثال تدريبي'))
    : '';
  return `
    <div class="example-bar" id="exampleBar">
      <div class="example-info">
        🎯 <strong>${escHtml(labelText)}</strong>
        ${ex?.audioKey ? renderSpeakBtn(ex.audioKey, 'اسمع المثال') : ''}
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px;">
        ${examples.length > 1 ? `<button class="btn btn-purple btn-sm" type="button" id="nextExampleBtn">🎲 مثال آخر</button>` : ''}
        ${lesson.allowManualExample ? `<button class="btn btn-outline btn-sm" type="button" id="toggleManualExBtn">✏️ مثال يدوي</button>` : ''}
      </div>
      ${lesson.allowManualExample ? `
        <div class="example-manual-panel" id="manualExPanel" hidden>
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; justify-content:center;">
            <label style="font-weight:800;">الصفوف:
              <input type="number" id="manualRows" min="1" max="9" value="${ex?.rows || 2}" class="array-answer-input" style="width:68px;" />
            </label>
            <label style="font-weight:800;">الأعمدة:
              <input type="number" id="manualCols" min="1" max="9" value="${ex?.cols || 3}" class="array-answer-input" style="width:68px;" />
            </label>
            <button class="btn btn-primary btn-sm" type="button" id="applyManualExBtn">تطبيق بصريًا</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

async function renderLessonView(route) {
  const meta = findLessonMeta(route);
  if (!meta || !meta.lesson.path) {
    appEl.innerHTML = `<div class="card text-center"><h2>الدرس قيد التجهيز</h2><p>يمكنك العودة واختيار درس آخر متاح الآن.</p><a class="btn btn-primary" href="#/${escHtml(route.subject || '')}">العودة للمادة</a></div>`;
    return;
  }

  appEl.innerHTML = `<div class="loading-card">جارٍ فتح الدرس...</div>`;
  const lesson = await loadLessonByPath(meta.lesson.path);
  currentLessonObj = lesson;
  activeStoryIdx = 0;
  activeExampleIdx = 0;
  activeManualExample = null;

  const isLtr = lesson.subject === 'english' || lesson.dir === 'ltr';
  document.documentElement.dir = isLtr ? 'ltr' : 'rtl';
  document.documentElement.lang = isLtr ? 'en' : 'ar';

  const st = getState();
  const isFoundationLesson = lesson.subject === 'foundation';
  const foundationMeta = findFoundationById(lesson.foundationId);
  const backHref = isFoundationLesson ? '#/foundation' : `#/${meta.subject.id}`;

  const returnBarHtml = (st.foundationReturn && isFoundationLesson) ? `
    <div class="foundation-return-bar">
      <strong>🪜 أنت تتدرّب الآن على التأسيس الموازي لدرس: «${escHtml(st.foundationReturn.title)}»</strong>
      <button class="btn btn-orange btn-sm" type="button" id="returnFromFoundationBtn">↩️ ارجع لنفس الدرس</button>
    </div>
  ` : '';

  const examReminderHtml = st.examMode ? `
    <div class="exam-paper-box">
      📝 <strong>تذكير وضع الامتحان:</strong> حاول قراءة السؤال أولًا قبل الضغط على الصوت.
      ${lesson.paperTask ? `<br/>✍️ مهمة ورقية قصيرة: ${escHtml(lesson.paperTask)}` : '<br/>✍️ اكتب إجابة سؤال واحد على الأقل بخط يدك في كراستك.'}
    </div>
  ` : '';

  const foundationBtnHtml = (!isFoundationLesson && foundationMeta && foundationMeta.slug) ? `
    <button class="btn btn-orange btn-sm" type="button" id="stepDownFoundationBtn" data-target-slug="${escHtml(foundationMeta.slug)}">
      🪜 انزل خطوة للتأسيس
    </button>
  ` : '';

  appEl.innerHTML = `
    ${returnBarHtml}
    <div class="lesson-toolbar">
      <a class="btn btn-outline btn-sm" href="${backHref}">↩️ العودة للقائمة</a>
      ${foundationBtnHtml}
      ${!lesson.audioPath && lesson.audioKeys?.title ? renderLabeledSpeakBtn(lesson.audioKeys.title, 'اسمع عنوان الدرس', 'btn btn-blue btn-sm') : ''}
    </div>
    ${examReminderHtml}

    <section class="card lesson-hero ${isFoundationLesson ? 'is-foundation' : ''}">
      <span class="parent-subtitle">👨‍👦 لولي الأمر: ${escHtml(lesson.parentTitle || lesson.childTitle)}</span>
      <h1>${escHtml(lesson.childTitle)}</h1>
      <div class="lesson-goal">
        🎯 <strong>الهدف:</strong> ${escHtml(lesson.goal || '')}
        ${!lesson.audioPath && lesson.audioKeys?.goal ? renderSpeakBtn(lesson.audioKeys.goal, 'اسمع الهدف') : ''}
      </div>
    </section>

    ${renderQuranBlock(lesson)}
    ${renderStoryBlock(lesson)}
    <div id="exampleBarMount">${renderExampleBar(lesson)}</div>
    <section class="card lab-box" id="labMount"></section>
    <section class="card lab-box" id="extraQuizMount" hidden></section>
    <div id="lessonDoneMount"></div>
  `;

  // Handle Quran audio file missing gracefully
  const qPlayer = document.getElementById('quranAudioPlayer');
  if (qPlayer) {
    qPlayer.addEventListener('error', () => {
      const status = document.getElementById('quranAudioStatus');
      if (status) {
        status.innerHTML = `ℹ️ لم يُضَف ملف التلاوة بعد في <code>${escHtml(lesson.audioPath)}</code> — يمكنك إضافة تسجيل قارئ أو تسجيلك الشخصي بأي وقت (ممنوع توليد القرآن بصوت آلي).`;
      }
    });
  }

  bindLessonChromeEvents(lesson, route);
  mountLessonLab(lesson);
}

function bindLessonChromeEvents(lesson, route) {
  const stepDownBtn = document.getElementById('stepDownFoundationBtn');
  if (stepDownBtn) {
    stepDownBtn.addEventListener('click', () => {
      playPop();
      setFoundationReturn({
        route: route.raw,
        lessonId: lesson.id,
        title: lesson.childTitle
      });
      navigate(`/foundation/${stepDownBtn.dataset.targetSlug}`);
    });
  }

  const returnBtn = document.getElementById('returnFromFoundationBtn');
  if (returnBtn) {
    returnBtn.addEventListener('click', () => {
      playChime();
      const ret = getState().foundationReturn;
      clearFoundationReturn();
      navigate(ret?.route || '#/');
    });
  }

  bindStoryNav(lesson);
  bindExampleControls(lesson);
}

function bindStoryNav(lesson) {
  const prevBtn = document.getElementById('storyPrevBtn');
  const nextBtn = document.getElementById('storyNextBtn');
  const dots = document.querySelectorAll('[data-story-idx]');

  const redrawStory = () => {
    const oldEl = document.getElementById('storySection');
    if (!oldEl) return;
    oldEl.outerHTML = renderStoryBlock(lesson);
    bindStoryNav(lesson);
  };

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      playPop();
      if (activeStoryIdx > 0) {
        activeStoryIdx -= 1;
        redrawStory();
      }
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      playPop();
      if (activeStoryIdx < (lesson.story?.length || 1) - 1) {
        activeStoryIdx += 1;
        redrawStory();
      }
    });
  }
  dots.forEach((d) => {
    d.addEventListener('click', () => {
      playPop();
      activeStoryIdx = Number(d.dataset.storyIdx) || 0;
      redrawStory();
    });
  });
}

function bindExampleControls(lesson) {
  const nextExBtn = document.getElementById('nextExampleBtn');
  const toggleManualBtn = document.getElementById('toggleManualExBtn');
  const applyManualBtn = document.getElementById('applyManualExBtn');
  const manualPanel = document.getElementById('manualExPanel');

  if (nextExBtn) {
    nextExBtn.addEventListener('click', () => {
      playPop();
      activeManualExample = null;
      const list = lesson.examples || [];
      activeExampleIdx = (activeExampleIdx + 1) % list.length;
      document.getElementById('exampleBarMount').innerHTML = renderExampleBar(lesson);
      bindExampleControls(lesson);
      mountLessonLab(lesson);
    });
  }
  if (toggleManualBtn && manualPanel) {
    toggleManualBtn.addEventListener('click', () => {
      playPop();
      manualPanel.hidden = !manualPanel.hidden;
    });
  }
  if (applyManualBtn) {
    applyManualBtn.addEventListener('click', () => {
      const r = Math.min(9, Math.max(1, Number(document.getElementById('manualRows')?.value) || 2));
      const c = Math.min(9, Math.max(1, Number(document.getElementById('manualCols')?.value) || 3));
      activeManualExample = {
        rows: r,
        cols: c,
        label: `مثال يدوي: ${toAr(r)} صفوف × ${toAr(c)} أعمدة`
      };
      playChime();
      document.getElementById('exampleBarMount').innerHTML = renderExampleBar(lesson);
      bindExampleControls(lesson);
      mountLessonLab(lesson);
    });
  }
}

function handleLessonComplete(lesson, result) {
  const st = getState();
  const starsEarned = result.starsEarned || (result.score >= 85 ? 3 : result.score >= 60 ? 2 : 1);
  const doneMount = document.getElementById('lessonDoneMount');

  if (!st.parentTestMode) {
    recordLessonResult(lesson.id, {
      score: result.score ?? 100,
      completed: true,
      starsEarned
    });
    updateHeaderUI();
    scheduleAutoSave(lesson.id, indexData);
    playFanfare();
    burstConfetti();
  } else {
    playChime();
    showToast('🧪 وضع التجربة: لم تُحتسب النتيجة ولم تُرسل للسحابة.');
  }

  if (doneMount) {
    const returnNote = st.foundationReturn && lesson.subject === 'foundation'
      ? `<button class="btn btn-orange btn-sm mt-10" type="button" id="doneReturnBtn">↩️ ارجع الآن إلى: ${escHtml(st.foundationReturn.title)}</button>`
      : '';
    doneMount.innerHTML = `
      <section class="card lesson-done-card celebrate-card mt-16">
        ${!st.parentTestMode ? `<img class="hero-img hero-celebrate" src="assets/images/anas_celebrate.webp" alt="البطل أنس يحتفل بالإنجاز" width="200" height="200" />` : `<div style="font-size:2.6rem;">🧪</div>`}
        <div style="font-size:2.2rem;">${'⭐'.repeat(starsEarned)}</div>
        <h3>${st.parentTestMode ? 'انتهت تجربة ولي الأمر! 🧪' : 'أحسنت يا بطل أناناس! 🎉'}</h3>
        <p style="font-weight:800; margin:6px 0;">
          النتيجة: <strong>${toAr(result.score ?? 100)}٪</strong>
          ${st.parentTestMode ? ' (غير محتسبة)' : ' • تم الحفظ التلقائي محليًا'}
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin-top:10px;">
          <a class="btn btn-primary btn-sm" href="${lesson.subject === 'foundation' ? '#/foundation' : `#/${lesson.subject}`}">📚 قائمة الدروس</a>
          <a class="btn btn-gold btn-sm" href="#/journey">🚀 رحلة اليوم</a>
          ${returnNote}
        </div>
      </section>
      ${renderTeachMeCard(lesson)}
    `;
    const dr = document.getElementById('doneReturnBtn');
    if (dr) {
      dr.addEventListener('click', () => {
        const ret = getState().foundationReturn;
        clearFoundationReturn();
        navigate(ret?.route || '#/');
      });
    }
  }
}

function mountLessonLab(lesson) {
  const labMount = document.getElementById('labMount');
  const extraMount = document.getElementById('extraQuizMount');
  if (!labMount) return;

  const activeEx = activeManualExample || (lesson.examples || [])[activeExampleIdx] || null;
  const ctx = {
    lesson,
    activeExample: activeEx,
    examMode: getState().examMode,
    onComplete: (result) => handleLessonComplete(lesson, result)
  };

  if (lesson.labType === 'order') {
    renderOrderLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 تحدي الفهم السريع',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (lesson.labType === 'array') {
    renderArrayLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '📝 أسئلة سريعة على المصفوفات',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (lesson.labType === 'noor') {
    renderNoorLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 تحدي نور البيان السريع',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (lesson.labType === 'phonics') {
    renderPhonicsLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 Phonics Quick Check',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (['division', 'placevalue', 'perimeter', 'clock', 'fractions'].includes(lesson.labType)) {
    renderMathInteractiveLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '📝 أسئلة سريعة للتحقق من الفهم',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (lesson.labType === 'wordbuilder') {
    renderWordBuilderLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 Quick Exam Check',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else {
    extraMount.hidden = true;
    renderQuizLab(labMount, ctx);
  }
}

function renderReportView() {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
  const m = computeMetrics(indexData);
  const ls = computeOverallLeitnerStats();
  const history = getCloudHistory();
  const cfg = getCloudConfig();
  const st = getState();

  const reportText = [
    `تقرير تقدم البطل: ${cfg.studentName} — مختبر البطل أناناس V9-A`,
    `المعدل العام: ${m.overallPct}% | النجوم: ${m.stars}`,
    `الدين: ${m.religionPct}% | العربي: ${m.arabicPct}% | الرياضيات: ${m.mathPct}% | الإنجليزي: ${m.englishPct}% | التأسيس: ${m.writingPct}%`,
    `عدد الدروس المكتملة: ${m.completedCount}`
  ].join('\n');

  appEl.innerHTML = `
    <div class="lesson-toolbar">
      <a class="btn btn-outline btn-sm" href="#/">↩️ الرئيسية</a>
      <button class="btn btn-blue btn-sm" type="button" id="reportRefreshCloudBtn">🔄 تحديث السجل من السحابة</button>
    </div>
    <section class="card">
      <h2 style="margin-top:0; color:var(--primary-dark);">🏆 تقرير التقدم السحابي — ${escHtml(cfg.studentName)}</h2>
      <div class="metrics-grid">
        <div class="metric-card"><div class="metric-val">${toAr(m.overallPct)}٪</div><div class="metric-lbl">المتوسط العام</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.stars)} ⭐</div><div class="metric-lbl">النجوم</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.religionPct)}٪</div><div class="metric-lbl">الدين (النجاح ٧٠٪)</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.mathPct)}٪</div><div class="metric-lbl">الرياضيات</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.arabicPct)}٪</div><div class="metric-lbl">العربي</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.englishPct)}٪</div><div class="metric-lbl">الإنجليزي</div></div>
      </div>

      <div class="leitner-report-box">
        <strong>📦 مؤشر الثبات الحقيقي (صناديق لايتنر: الأساس مقابل الآن)</strong>
        <div class="metrics-grid" style="margin:10px 0 6px;">
          <div class="metric-card" style="background:#fef3c7; border-color:#f59e0b;">
            <div class="metric-val" style="color:#b45309;">${ls.overallBasePct !== null ? `${toAr(ls.overallBasePct)}٪` : '—'}</div>
            <div class="metric-lbl">الأساس (أول ٣ محاولات دون تلميح)</div>
          </div>
          <div class="metric-card" style="background:#dcfce7; border-color:#22c55e;">
            <div class="metric-val" style="color:#15803d;">${ls.overallNowPct !== null ? `${toAr(ls.overallNowPct)}٪` : '—'}</div>
            <div class="metric-lbl">الآن (آخر ٤ مراجعات مؤجلة)</div>
          </div>
        </div>
        <div class="box-pills-row">
          ${ls.boxCounts.map((cnt, i) => `<span class="box-pill">صندوق ${toAr(i + 1)}: <strong>${toAr(cnt)}</strong></span>`).join('')}
        </div>
      </div>

      <div style="background:#f0f9ff; border:2px solid #38bdf8; border-radius:16px; padding:12px; margin:14px 0;">
        <strong style="color:#0369a1;">📜 سجل الجلسات السابقة (Google Sheet)</strong>
        ${history.length ? `
          <div style="overflow-x:auto;">
            <table class="history-table">
              <thead><tr><th>التاريخ</th><th>العام</th><th>عربي</th><th>حساب</th><th>إنجليزي</th></tr></thead>
              <tbody>
                ${history.slice().reverse().slice(0, 10).map((r) => `
                  <tr>
                    <td>${escHtml(String(r.timestamp || r.date || '').slice(0, 10))}</td>
                    <td><strong>${toAr(r.overallPct ?? 0)}٪</strong></td>
                    <td>${toAr(r.arabicPct ?? 0)}٪</td>
                    <td>${toAr(r.mathPct ?? 0)}٪</td>
                    <td>${toAr(r.englishPct ?? 0)}٪</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<p style="font-size:0.86rem; color:#475569; margin:6px 0 0;">اربط السحابة ☁️ بالأعلى لحفظ واستعراض كل الجلسات من أي جهاز.</p>`}
      </div>

      <div class="modal-grid">
        <button class="btn btn-blue btn-full" type="button" id="reportSaveCloudBtn">☁️ حفظ الجلسة في Google Sheet</button>
        <button class="btn btn-green btn-full" type="button" id="reportCopyBtn">📋 نسخ ملخص التقرير</button>
      </div>
      <textarea id="reportTextArea" readonly class="field-input mt-10" style="min-height:110px;"></textarea>
      ${st.parentTestMode ? '<p style="color:#b45309; font-weight:800; font-size:0.84rem;">🧪 أنت في وضع تجربة ولي الأمر — لن تُرسل هذه الجلسة للسحابة.</p>' : ''}
    </section>
  `;

  const reportAreaEl = document.getElementById('reportTextArea');
  if (reportAreaEl) reportAreaEl.value = reportText;

  document.getElementById('reportRefreshCloudBtn')?.addEventListener('click', () => loadFromCloud(true, true));
  document.getElementById('reportSaveCloudBtn')?.addEventListener('click', () => syncToCloud('final_session', true, '', indexData));
  document.getElementById('reportCopyBtn')?.addEventListener('click', () => {
    const area = document.getElementById('reportTextArea');
    area.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    playChime();
    showToast('📋 تم نسخ ملخص التقرير!');
  });
}

async function handleRouteChange() {
  stopAudio();
  const route = parseRoute(window.location.hash);
  renderQuickNav(route);
  updateHeaderUI();

  try {
    if (route.name === 'home') renderHomeView();
    else if (route.name === 'journey') await renderJourneyView(appEl, { indexData, loadLessonByPath, onFinish: () => { updateHeaderUI(); scheduleAutoSave('journey', indexData); } });
    else if (route.name === 'report') renderReportView();
    else if (route.name === 'subject') renderSubjectView(route.subject);
    else if (route.name === 'lesson' || route.name === 'foundation') await renderLessonView(route);
    else renderHomeView();
  } catch (err) {
    appEl.innerHTML = `<div class="card text-center"><h3>حدث خطأ بسيط</h3><p>${escHtml(err.message)}</p><a class="btn btn-primary" href="#/">العودة للرئيسية</a></div>`;
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindGlobalEvents() {
  document.addEventListener('click', (e) => {
    const speakTarget = e.target.closest('[data-audio-key]');
    if (speakTarget) {
      e.stopPropagation();
      e.preventDefault();
      playAudioKey(speakTarget.dataset.audioKey, { examMode: getState().examMode });
      return;
    }
    const navTarget = e.target.closest('[data-nav]');
    if (navTarget) {
      playPop();
      navigate(navTarget.dataset.nav);
    }
  });

  document.getElementById('modeBtn')?.addEventListener('click', () => {
    playPop();
    const next = !getState().parentTestMode;
    setParentTestMode(next);
    updateHeaderUI();
    showToast(next
      ? '🧪 دخلت وضع تجربة ولي الأمر — لن يُحتسب أي تقدم.'
      : '🍍 عدت إلى وضع اللعب الفعلي لأنس!');
    if (currentLessonObj && (parseRoute().name === 'lesson' || parseRoute().name === 'foundation')) {
      mountLessonLab(currentLessonObj);
    }
  });

  document.getElementById('examBtn')?.addEventListener('click', () => {
    playPop();
    const next = !getState().examMode;
    setExamMode(next);
    updateHeaderUI();
    showToast(next ? '📝 تم تفعيل وضع الامتحان!' : 'تم إيقاف وضع الامتحان.');
    handleRouteChange();
  });

  const openParentModal = () => {
    playPop();
    syncParentStatusDot();
    document.getElementById('parentModal')?.classList.add('open');
  };
  const closeParentModal = () => {
    document.getElementById('parentModal')?.classList.remove('open');
  };

  document.getElementById('parentMenuBtn')?.addEventListener('click', openParentModal);
  document.getElementById('closeParentModalBtn')?.addEventListener('click', () => {
    playPop();
    closeParentModal();
  });
  document.getElementById('parentModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'parentModal') closeParentModal();
  });
  document.getElementById('parentReportLink')?.addEventListener('click', () => {
    playPop();
    closeParentModal();
  });
  document.getElementById('parentExportBtn')?.addEventListener('click', () => {
    closeParentModal();
    document.getElementById('exportProgressBtn')?.click();
  });

  // Mirror cloudPill classes onto the compact corner status dot without touching cloud.js
  const cloudPillEl = document.getElementById('cloudPill');
  if (cloudPillEl && typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(() => syncParentStatusDot());
    mo.observe(cloudPillEl, { attributes: true, attributeFilter: ['class'] });
  }

  document.getElementById('sfxBtn')?.addEventListener('click', () => {
    const enabled = toggleSFX();
    document.getElementById('sfxBtn').textContent = enabled ? '🔊 المؤثرات الصوتية: تعمل' : '🔇 المؤثرات الصوتية: متوقفة';
  });

  document.getElementById('cloudPill')?.addEventListener('click', () => {
    closeParentModal();
    openCloudModal();
  });
  document.getElementById('closeCloudModalBtn')?.addEventListener('click', closeCloudModal);
  document.getElementById('saveCloudBtn')?.addEventListener('click', saveCloudConfigFromModal);
  document.getElementById('testCloudBtn')?.addEventListener('click', testCloudConnection);
  document.getElementById('loadCloudBtn')?.addEventListener('click', () => loadFromCloud(true));
  document.getElementById('syncNowBtn')?.addEventListener('click', () => syncToCloud('final_session', true, '', indexData));
  document.getElementById('copyWhatsAppBtn')?.addEventListener('click', copyShareableWhatsAppLink);

  document.getElementById('exportProgressBtn')?.addEventListener('click', () => {
    playChime();
    const blob = new Blob([exportProgressJson()], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ananas-v9a-backup-${localDateStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('📥 تم تنزيل نسخة احتياطية لتقدم أنس!');
  });

  document.getElementById('importProgressInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      importProgressJson(txt);
      playChime();
      updateHeaderUI();
      handleRouteChange();
      document.getElementById('cloudModalMsg').textContent = '✅ تم استيراد التقدم بنجاح!';
      showToast('📤 تم استعادة التقدم من الملف الاحتياطي!');
    } catch (err) {
      document.getElementById('cloudModalMsg').textContent = `❌ ${err.message}`;
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('startGateBtn')?.addEventListener('click', () => {
    unlockAudio();
    const gate = document.getElementById('startGate');
    if (gate) gate.hidden = true;
    playChime();
    showToast('🚀 الصوت جاهز! استمتع باللعب والتعلّم يا أنس.');
  });

  document.getElementById('resetBtn')?.addEventListener('click', () => {
    playPop();
    document.getElementById('parentModal')?.classList.remove('open');
    document.getElementById('resetModal').classList.add('open');
  });
  document.getElementById('cancelResetBtn')?.addEventListener('click', () => {
    playPop();
    document.getElementById('resetModal').classList.remove('open');
  });
  document.getElementById('confirmResetBtn')?.addEventListener('click', () => {
    const res = resetSessionState();
    document.getElementById('resetModal').classList.remove('open');
    if (res && res.reset === false && res.reason === 'test-mode') {
      playPop();
      showToast('🧪 وضع تجربة ولي الأمر: لم يُمس التقدم الحقيقي لأنس.');
      return;
    }
    playChime();
    updateHeaderUI();
    showToast('✅ تم بدء جلسة جديدة لأنس مع حفظ نسخة احتياطية للتقدم السابق.');
    handleRouteChange();
  });

  window.addEventListener('hashchange', handleRouteChange);
}

async function init() {
  loadLocalState();
  loadCloudConfig();
  setCloudChangeListener(() => {
    if (parseRoute().name === 'report') renderReportView();
  });
  bindGlobalEvents();
  try {
    await loadIndex();
  } catch (err) {
    appEl.innerHTML = `<div class="card text-center"><h3>تعذر تحميل الفهرس</h3><p>${escHtml(err.message)}</p></div>`;
    return;
  }
  await handleRouteChange();
  if (getCloudConfig().url && navigator.onLine) {
    loadFromCloud(false);
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
