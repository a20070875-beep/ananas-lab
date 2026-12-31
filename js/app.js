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
import { renderOrderLabEnhanced } from './labs/order-lab.js';
import { renderNumberSenseLab } from './labs/number-sense-lab.js';
import { renderScenarioLab } from './labs/scenario-lab.js';
import { renderArrayLab } from './labs/array.js';
import { renderNoorLab } from './labs/noor-lab.js';
import { renderPhonicsLab } from './labs/phonics-lab.js';
import { renderMathInteractiveLab } from './labs/math-interactive.js';
import { renderWordBuilderLab } from './labs/word-builder.js';
import { renderWritingLab } from './labs/writing-lab.js';
import { renderQuranPlayer, stopQuranPlayer } from './labs/quran-player.js';
import { renderJourneyView, renderTeachMeCard } from './journey.js';
import { computeOverallLeitnerStats } from './leitner.js';
import { renderEnglishPathMap } from './ui/path-map.js';
import { showCoach, clearCoach, isCoachStepDone } from './coach.js';

let indexData = null;
let lessonCache = new Map();
let activeStoryIdx = 0;
let activeExampleIdx = 0;
let activeManualExample = null;
let currentLessonObj = null;
let lessonMastery = { id: '', mergedDone: false, celebrated: false };
let coachLabObserver = null;
let activeWritingLab = null;

const PROFILE_STORAGE_KEY = 'ananas:profile:v1';
const HELP_TIPS = {
  journey: {
    icon: '🚀',
    title: 'رحلة اليوم',
    text: 'تختار لك تلقائيًا أهم الأسئلة التي حان وقت مراجعتها من الدروس التي بدأتها فقط (حتى ١٠ أسئلة يوميًا).'
  },
  'subj.religion': {
    icon: '🕌',
    title: 'التربية الدينية الإسلامية',
    text: 'دروس الوحدة الأولى (نسبة النجاح المطلوبة ٧٠٪) مع تلاوة قرآنية يدوية بدون صوت آلي.'
  },
  'subj.arabic': {
    icon: '📖',
    title: 'اللغة العربية',
    text: 'دروس الوحدات الثلاث (قراءة، قواعد، تحليل صوتي، وتعبير) مرتبطة بمعمل نور البيان.'
  },
  'subj.math': {
    icon: '🔢',
    title: 'الرياضيات (منهج ياباني)',
    text: 'دروس تفاعلية بالأرقام العربية (٠-٩) مع معامل للمصفوفات والساعة ٦٠ دقيقة والكسور.'
  },
  'subj.english': {
    icon: '🔤',
    title: 'English',
    text: '٦ وحدات إنجليزية باتجاه من اليسار لليمين (LTR) مع معمل الاستماع وبناء الكلمات.'
  },
  'subj.discover': {
    icon: '🧭',
    title: 'اكتشف والقيم',
    text: '٤ محاور تفاعلية (الصحة، المغناطيس، البيئة، المواطنة) عبر معمل «موقف وقرار».'
  },
  'subj.foundation': {
    icon: '🪜',
    title: 'مسار التأسيس الموازي',
    text: 'خطوات مبسّطة تضم نور البيان والفونيكس والجمع المتكرر لدعم الطفل خطوة بخطوة.'
  },
  'parent.guide': {
    icon: '🧭',
    title: 'كيف أبدأ؟ (خريطة الاستخدام)',
    text: 'يفتح خريطة الاستخدام المبسّطة للطفل وولي الأمر في ٣ خطوات واضحة.'
  },
  'parent.mode': {
    icon: '🍍',
    title: 'وضع أنس / تجربة ولي الأمر',
    text: 'يبدّل بين اللعب الفعلي (يُحفظ التقدم) ووضع التجربة (للمعاينة دون احتساب أو إرسال للسحابة).'
  },
  'parent.exam': {
    icon: '📝',
    title: 'وضع الامتحان',
    text: 'يُخفي الصوت التلقائي لتدريب الطفل على قراءة السؤال بنفسه وحل جزء بسيط بخط اليد.'
  },
  'parent.cloud': {
    icon: '☁️',
    title: 'السحابة (Google Sheets)',
    text: 'يربط التطبيق بملف Google Sheets لحفظ التقدم تلقائيًا ومزامنته بين الموبايل والكمبيوتر.'
  },
  'parent.report': {
    icon: '🏆',
    title: 'التقرير',
    text: 'يعرض نسب المواد ومؤشر ثبات الحفظ في صناديق لايتنر وسجل الجلسات السابقة.'
  },
  'parent.export': {
    icon: '📥',
    title: 'تصدير التقدم JSON',
    text: 'يُنزّل نسخة احتياطية كاملة لتقدم الطفل في ملف JSON لحفظها أو نقلها لجهاز آخر.'
  },
  'parent.share': {
    icon: '🔗',
    title: 'مشاركة التطبيق النظيف',
    text: 'ينسخ رابط التطبيق النظيف دون أي بيانات شخصية أو رابط سحابة لإرساله لطفل آخر.'
  },
  'parent.onboard': {
    icon: '👤',
    title: 'تغيير المسار/الاسم',
    text: 'يفتح بطاقة الترحيب لتعديل اسم الطفل أو التبديل بين مسار التأسيس فقط ومنهج الصف الثالث.'
  },
  'parent.reset': {
    icon: '🔄',
    title: 'تصفير الجلسة',
    text: 'يبدأ جلسة نشاط جديدة مع حفظ نسخة احتياطية محلية من التقدم السابق تلقائيًا.'
  },
  'parent.sfx': {
    icon: '🔊',
    title: 'المؤثرات الصوتية',
    text: 'يشغّل أو يوقف المؤثرات الصوتية الخفيفة للنقر والتشجيع دون التأثير على صوت الدروس.'
  },
  'parent.writeRec': {
    icon: '🛠️',
    title: 'معايرة رخصة القلم',
    text: 'أداة خاصة بولي الأمر لتسجيل إحداثيات أي حرف أو رمز جديد ونسخها بصيغة JSON.'
  }
};

let userProfile = { onboarded: false, childName: 'أنس', track: 'full' };

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      userProfile = { onboarded: false, childName: 'أنس', track: 'full' };
      return userProfile;
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cleanName = String(parsed.childName || '').trim().slice(0, 24) || 'أنس';
      userProfile = {
        onboarded: Boolean(parsed.onboarded),
        childName: cleanName,
        track: parsed.track === 'foundation' ? 'foundation' : 'full'
      };
    }
  } catch {
    userProfile = { onboarded: false, childName: 'أنس', track: 'full' };
  }
  return userProfile;
}

function saveProfile(patch = {}) {
  const nextName = String(patch.childName !== undefined ? patch.childName : userProfile.childName).trim().slice(0, 24) || 'أنس';
  userProfile = {
    onboarded: patch.onboarded !== undefined ? Boolean(patch.onboarded) : userProfile.onboarded,
    childName: nextName,
    track: (patch.track || userProfile.track) === 'foundation' ? 'foundation' : 'full'
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(userProfile));
  } catch { /* ignore storage quota errors */ }
  updateChildGreetingUI();
  return userProfile;
}

function getChildDisplayName() {
  return String(userProfile.childName || '').trim() || 'أنس';
}

function updateChildGreetingUI() {
  const name = getChildDisplayName();
  const gateTitle = document.getElementById('startGateTitle');
  if (gateTitle) {
    gateTitle.textContent = userProfile.onboarded && name !== 'أنس'
      ? `أهلًا يا ${name}!`
      : 'أهلًا يا بطل أناناس!';
  }
}

function renderHelpBtn(helpKey, label = 'شرح') {
  if (!helpKey || !HELP_TIPS[helpKey]) return '';
  return `<button class="help-q-btn" type="button" data-help-key="${escHtml(helpKey)}" aria-label="${escHtml(label)}" title="${escHtml(label)}">❓</button>`;
}

function openHelpTipModal(helpKey) {
  const tip = HELP_TIPS[helpKey];
  if (!tip) return;
  playPop();
  const iconEl = document.getElementById('helpTipIcon');
  const titleEl = document.getElementById('helpTipTitle');
  const textEl = document.getElementById('helpTipText');
  if (iconEl) iconEl.textContent = tip.icon || '❓';
  if (titleEl) titleEl.textContent = tip.title || 'شرح سريع';
  if (textEl) textEl.textContent = tip.text || '';
  document.getElementById('helpTipModal')?.classList.add('open');
}

function closeHelpTipModal() {
  document.getElementById('helpTipModal')?.classList.remove('open');
}

function openGuideModal() {
  playPop();
  document.getElementById('guideModal')?.classList.add('open');
}

function closeGuideModal() {
  document.getElementById('guideModal')?.classList.remove('open');
}

function openOnboardingModal(allowClose = false) {
  const input = document.getElementById('onboardNameInput');
  const closeBtn = document.getElementById('closeOnboardModalBtn');
  const fBtn = document.getElementById('trackFoundationBtn');
  const fullBtn = document.getElementById('trackFullBtn');

  if (input) input.value = userProfile.onboarded ? getChildDisplayName() : '';
  if (closeBtn) closeBtn.hidden = !allowClose;
  if (fBtn) fBtn.classList.toggle('is-selected', userProfile.onboarded && userProfile.track === 'foundation');
  if (fullBtn) fullBtn.classList.toggle('is-selected', userProfile.onboarded && userProfile.track === 'full');
  document.getElementById('onboardingModal')?.classList.add('open');
}

function closeOnboardingModal() {
  document.getElementById('onboardingModal')?.classList.remove('open');
}

async function copyCleanShareLink() {
  const cleanUrl = `${window.location.origin}${window.location.pathname}`;
  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(cleanUrl);
      copied = true;
    }
  } catch { /* fallback below */ }
  if (!copied) {
    const ta = document.createElement('textarea');
    ta.value = cleanUrl;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { copied = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  playChime();
  showToast(copied
    ? '🔗 تم نسخ رابط التطبيق النظيف لمشاركته مع طفل آخر!'
    : `🔗 رابط التطبيق النظيف: ${cleanUrl}`);
}

const appEl = document.getElementById('app');

async function loadIndex() {
  if (indexData) return indexData;
  const res = await fetch('data/index.json?v=9e', { cache: 'no-store' });
  if (!res.ok) throw new Error('تعذر تحميل فهرس المنهج data/index.json');
  indexData = await res.json();
  return indexData;
}

async function loadLessonByPath(path) {
  if (lessonCache.has(path)) return lessonCache.get(path);
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${path}${sep}v=9e`, { cache: 'no-store' });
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

const LEGACY_FOUNDATION_MAP = {
  'foundation.eng-00-letter-sounds': 'foundation.eng-01-sounds-g1',
  'foundation.eng-01-sounds-vowels': 'foundation.eng-05-short-vowels-cvc',
  'foundation.eng-02-cvc-blending': 'foundation.eng-05-short-vowels-cvc',
  'foundation.eng-03-tricky-sounds': 'foundation.eng-05-short-vowels-cvc',
  'foundation.eng-04-digraphs': 'foundation.eng-07-digraphs',
  'foundation.eng-05-magic-e': 'foundation.eng-08-magic-e',
  'foundation.eng-06-exam-dictation-punct': 'foundation.eng-12-starter-grammar-sentences',
  'foundation.eng-07-sight-words': 'foundation.eng-11-sight-words'
};

function findFoundationById(foundationId) {
  if (!indexData || !foundationId) return null;
  const targetId = LEGACY_FOUNDATION_MAP[foundationId] || foundationId;
  const fSubj = indexData.subjects.find((s) => s.id === 'foundation');
  if (!fSubj) return null;
  for (const u of fSubj.units || []) {
    for (const l of u.lessons || []) {
      if (l.id === targetId || l.slug === targetId) return l;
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
    { href: '#/discover', label: 'اكتشف', key: 'discover', icon: ICONS.discover, audio: 'ui.tab.discover' },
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
  const childName = getChildDisplayName();
  const greetingText = userProfile.onboarded && childName !== 'أنس'
    ? `أهلًا يا ${escHtml(childName)}! 🍍✨`
    : (userProfile.onboarded ? `أهلًا يا ${escHtml(childName)} (بطل أناناس)! 🍍✨` : 'أهلًا يا بطل أناناس! 🍍✨');
  const firstStepHint = userProfile.track === 'foundation'
    ? `<div class="first-step-banner">🔤 مسارك المختار: <strong>التأسيس فقط</strong> — يمكنك البدء من بطاقة «مسار التأسيس الموازي» بالأسفل في أي وقت.</div>`
    : `<div class="first-step-banner">🎯 <strong>الخطوة الأولى:</strong> اختر أي مادة بالأسفل وابدأ بأول درس عليه علامة «👈 ابدأ من هنا»، أو اضغط «🧭 كيف أبدأ؟».</div>`;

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
    const isTrackPick = userProfile.track === 'foundation' && s.id === 'foundation';
    return `
      <div class="subject-card subj-${escHtml(s.id)} ${isTrackPick ? 'is-track-pick' : ''}" ${isLtr ? 'dir="ltr"' : ''}>
        <div class="subject-card-head">
          <div class="subject-icon">${iconSvg}</div>
          <div class="subject-card-meta">
            <span class="exam-date-badge">${s.examDate ? `📅 ${escHtml(s.examDate)}` : '🪜 مسار داعم'}</span>
            ${renderHelpBtn(`subj.${s.id}`, `شرح قسم ${s.title}`)}
          </div>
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
      <h1>${greetingText}</h1>
      <p>
        تنقّل بحرية بين كل المواد والدروس بدون أي أقفال. كل زر بجانبه 🔊 ليساعدك على الفهم بسهولة.
        جدول امتحانات محافظة الفيوم: <strong>الدين ٣ يناير</strong> • <strong>العربي ٩ يناير</strong> •
        <strong>الرياضيات ١٠ يناير</strong> • <strong>الإنجليزي ١١ يناير</strong>.
      </p>
      ${firstStepHint}
      <div class="journey-cta-wrap">
        <div class="cta-with-help">
          <a class="btn btn-gold btn-lg journey-cta-btn" href="#/journey">رحلة اليوم 🚀</a>
          ${renderHelpBtn('journey', 'شرح رحلة اليوم')}
        </div>
        <button class="btn btn-guide btn-lg" type="button" id="openGuideHomeBtn">🧭 كيف أبدأ؟ (خريطة الاستخدام)</button>
      </div>
      <div class="welcome-actions">
        <a class="btn btn-primary btn-sm" href="#/foundation/writing-01-exam-basics">✍️ رخصة القلم</a>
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
  // Find the very first uncompleted ready lesson in this subject for the «👈 ابدأ من هنا» badge
  let firstUncompletedId = null;
  for (const u of subj.units || []) {
    for (const l of u.lessons || []) {
      if (!l.path) continue;
      if (!st.lessonProgress?.[l.id]?.completed) {
        firstUncompletedId = l.id;
        break;
      }
    }
    if (firstUncompletedId) break;
  }

  const unitsHtml = (subj.units || []).map((u) => {
    // Strictly hide any incomplete lesson without a real data path
    const readyLessons = (u.lessons || []).filter((l) => Boolean(l.path));
    if (!readyLessons.length) return '';
    if (subjectId === 'foundation' && u.code === 'english_foundation') {
      return `
        <section class="unit-box unit-english-path">
          <div class="unit-header">
            <h3>${escHtml(u.title)}</h3>
            ${u.note ? `<small style="font-weight:800; color:#0f766e;">${escHtml(u.note)}</small>` : ''}
          </div>
          ${renderEnglishPathMap(readyLessons, st.lessonProgress)}
        </section>
      `;
    }
    const lessonsHtml = readyLessons.map((l) => {
      const prog = st.lessonProgress?.[l.id];
      const isDone = Boolean(prog?.completed);
      const isStartHere = !isDone && l.id === firstUncompletedId;
      const href = l.subject === 'foundation'
        ? `#/foundation/${l.slug}`
        : `#/${subj.id}/${u.code}/${l.code}`;
      const statusBadge = isDone
        ? `<span class="lesson-badge done">✅ مكتمل (${toAr(prog.bestScore || 100)}٪)</span>`
        : isStartHere
          ? `<span class="lesson-badge start-here">👈 ابدأ من هنا</span>`
          : l.isQuran
            ? `<span class="lesson-badge quran">📖 مصحف معلّم</span>`
            : `<span class="lesson-badge ready">🎯 جاهز الآن</span>`;
      return `
        <article class="lesson-item ${isDone ? 'is-done' : isStartHere ? 'is-start-here' : 'is-ready'}">
          <div class="lesson-item-top">
            ${statusBadge}
            ${l.audioKey ? renderSpeakBtn(l.audioKey, `استمع: ${l.title}`) : ''}
          </div>
          <h4>${escHtml(l.title)}</h4>
          ${l.note ? `<small>${escHtml(l.note)}</small>` : ''}
          <a class="btn ${isStartHere ? 'btn-gold' : 'btn-primary'} btn-sm mt-10" href="${href}">${isDone ? '🔁 راجع الدرس' : isStartHere ? '👈 ابدأ الدرس الآن' : '▶️ افتح الدرس'}</a>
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
      ${renderHelpBtn(`subj.${subj.id}`, isLtr ? 'About this subject' : `شرح ${subj.title}`)}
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
  if (!lesson?.quran?.ayahs?.length) return '';
  return `<div id="quranPlayerMount"></div>`;
}

function renderLetterFormsBlock(lesson) {
  const forms = Array.isArray(lesson.letterForms) ? lesson.letterForms : [];
  if (!forms.length) return '';
  return `
    <section class="card letter-forms-card" aria-label="أشكال الحروف">
      <div class="lab-header">
        <h3>🔤 أشكال الحروف (أوّل / وسط / آخر الكلمة)</h3>
      </div>
      <div class="lf-grid">
        ${forms.map((f) => `
          <div class="lf-row">
            <div class="lf-main">${escHtml(f.letter)}</div>
            <div class="lf-cell">
              <small>أول</small>
              <strong class="lf-glyph">${escHtml(f.start)}</strong>
              <span>${escHtml(f.exStart || '')}</span>
            </div>
            <div class="lf-cell">
              <small>وسط</small>
              <strong class="lf-glyph">${escHtml(f.middle)}</strong>
              <span>${escHtml(f.exMid || '')}</span>
            </div>
            <div class="lf-cell">
              <small>آخر</small>
              <strong class="lf-glyph">${escHtml(f.end)}</strong>
              <span>${escHtml(f.exEnd || '')}</span>
            </div>
          </div>
        `).join('')}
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
  // مسار خاص بولي الأمر لفتح أداة معايرة «رخصة القلم» مباشرة
  if (route.name === 'foundation' && route.slug === 'write-rec') {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
    currentLessonObj = { id: 'foundation.write-rec', subject: 'foundation', labType: 'writing', recordMode: true };
    appEl.innerHTML = `
      <div class="lesson-toolbar">
        <a class="btn btn-outline btn-sm" href="#/foundation/writing-01-exam-basics">↩️ العودة لرخصة القلم</a>
      </div>
      <section class="card lab-box" id="labMount"></section>
    `;
    const labMount = document.getElementById('labMount');
    if (labMount) {
      if (activeWritingLab?.destroy) activeWritingLab.destroy();
      activeWritingLab = renderWritingLab(labMount, {
        lesson: currentLessonObj,
        recordOnly: true,
        examMode: false
      });
    }
    return;
  }

  const meta = findLessonMeta(route);
  if (!meta || !meta.lesson.path) {
    appEl.innerHTML = `<div class="card text-center"><h2>الدرس قيد التجهيز</h2><p>يمكنك العودة واختيار درس آخر متاح الآن.</p><a class="btn btn-primary" href="#/${escHtml(route.subject || '')}">العودة للمادة</a></div>`;
    return;
  }

  appEl.innerHTML = `<div class="loading-card">جارٍ فتح الدرس...</div>`;
  const lesson = await loadLessonByPath(meta.lesson.path);
  currentLessonObj = lesson;
  lessonMastery = { id: lesson.id, mergedDone: false, celebrated: false };
  activeStoryIdx = 0;
  activeExampleIdx = 0;
  activeManualExample = null;

  // أبقِ الصفحة dir="rtl" في دروس تأسيس الإنجليزي كلها حتى لا تنقلب علامات الترقيم العربية
  const isLtr = lesson.subject === 'english';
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
      ${lesson.labType !== 'writing' ? `<div class="mt-10"><a class="btn btn-outline btn-sm paper-helper-btn" href="#/foundation/writing-01-exam-basics">✍️ تدرّب على اتجاه الكتابة أولًا</a></div>` : ''}
    </div>
  ` : (lesson.paperTask && lesson.labType !== 'writing' ? `
    <div class="exam-paper-box paper-soft-box">
      ✍️ <strong>ورقة وقلم:</strong> ${escHtml(lesson.paperTask)}
      <div class="mt-10"><a class="btn btn-outline btn-sm paper-helper-btn" href="#/foundation/writing-01-exam-basics">✍️ تدرّب على اتجاه الكتابة أولًا</a></div>
    </div>
  ` : '');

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
    ${renderLetterFormsBlock(lesson)}
    <div id="exampleBarMount">${renderExampleBar(lesson)}</div>
    <section class="card lab-box" id="labMount"></section>
    <section class="card lab-box" id="extraQuizMount" hidden></section>
    <div id="lessonDoneMount"></div>
  `;

  const qMount = document.getElementById('quranPlayerMount');
  if (qMount && lesson?.quran?.ayahs?.length) {
    renderQuranPlayer(qMount, lesson);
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

function handleLessonComplete(lesson, result = {}) {
  const st = getState();
  const isPhonicsLike = lesson.labType === 'phonics' || lesson.labType === 'wordbuilder';
  const hasQuiz = Array.isArray(lesson.questions) && lesson.questions.length > 0;
  const hasBlend = (Array.isArray(lesson.blendingWords) && lesson.blendingWords.length > 0)
    || (Array.isArray(lesson.builderWords) && lesson.builderWords.length > 0);
  const doneMount = document.getElementById('lessonDoneMount');

  // لا يُحتسب درس القراءة/الدمج مكتملًا بمجرد تقليب البطاقات؛ اشترط إكمال الدمج + ≥ 80% في الاختبار
  if (result.kind === 'lab_blend_done') {
    if (lessonMastery.id === lesson.id) {
      lessonMastery.mergedDone = true;
    }
    if (!lessonMastery.celebrated) {
      showToast('👏 ممتاز! أتممت الدمج — أكمل الاختبار بدرجة ٨٠٪ فأكثر لإتقان الدرس!');
    }
    return;
  }

  if (lessonMastery.id === lesson.id && lessonMastery.celebrated) {
    return;
  }

  const scoreVal = Number(result.score ?? 100);
  if (isPhonicsLike && hasQuiz && hasBlend && (!lessonMastery.mergedDone || scoreVal < 80)) {
    playPop();
    const missingMerge = !lessonMastery.mergedDone;
    const missingScore = scoreVal < 80;
    const tips = [];
    if (missingMerge) tips.push('أكمل سحب شريط الدمج في المعمل حتى تلتصق الحروف');
    if (missingScore) tips.push(`حقّق ٨٠٪ فأكثر في الاختبار (درجتك الحالية: ${toAr(scoreVal)}٪)`);
    if (doneMount) {
      doneMount.innerHTML = `
        <section class="card lesson-pending-card mt-16" dir="rtl">
          <div style="font-size:2rem;">💪</div>
          <h3>اقتربت جدًا من الإتقان!</h3>
          <p style="font-weight:800; color:#475569; margin:6px 0 0;">لإكمال الدرس والحصول على النجوم، بقي عليك:</p>
          <ul class="pending-checklist">
            ${tips.map((t) => `<li>⬜ ${escHtml(t)}</li>`).join('')}
          </ul>
        </section>
      `;
    }
    showToast('💪 أكمل الدمج ودرجة ٨٠٪ في الاختبار لإتقان الدرس!');
    return;
  }

  if (lessonMastery.id === lesson.id) {
    lessonMastery.celebrated = true;
  }

  const starsEarned = result.starsEarned || (scoreVal >= 85 ? 3 : scoreVal >= 60 ? 2 : 1);

  if (!st.parentTestMode) {
    recordLessonResult(lesson.id, {
      score: scoreVal,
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
      <section class="card lesson-done-card celebrate-card mt-16" dir="rtl">
        ${!st.parentTestMode ? `<img class="hero-img hero-celebrate" src="assets/images/anas_celebrate.webp" alt="البطل أنس يحتفل بالإنجاز" width="200" height="200" />` : `<div style="font-size:2.6rem;">🧪</div>`}
        <div style="font-size:2.2rem;">${'⭐'.repeat(starsEarned)}</div>
        <h3>${st.parentTestMode ? 'انتهت تجربة ولي الأمر! 🧪' : 'أحسنت يا بطل أناناس! 🎉'}</h3>
        <p style="font-weight:800; margin:6px 0;">
          النتيجة: <strong>${toAr(scoreVal)}٪</strong>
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

function attachLessonCoach(lesson) {
  if (coachLabObserver) {
    coachLabObserver.disconnect();
    coachLabObserver = null;
  }
  const syncCoach = () => {
    const zipTrack = document.getElementById('zipTrack');
    if (zipTrack && !isCoachStepDone('blend')) {
      showCoach('blend', zipTrack);
      return;
    }
    const listenTarget = document.querySelector('.ear-subcard [data-audio-key], .quiz-question-card [data-audio-seq="1"], .quiz-question-card [data-audio-key]');
    if (listenTarget && !isCoachStepDone('listen') && (!zipTrack || isCoachStepDone('blend'))) {
      showCoach('listen', listenTarget);
    }
  };
  if (lesson.labType === 'phonics' || lesson.labType === 'wordbuilder') {
    const labMount = document.getElementById('labMount');
    if (labMount && typeof MutationObserver !== 'undefined') {
      coachLabObserver = new MutationObserver(() => {
        requestAnimationFrame(syncCoach);
      });
      coachLabObserver.observe(labMount, { childList: true, subtree: true });
    }
    setTimeout(syncCoach, 250);
  }
}

function mountLessonLab(lesson) {
  const labMount = document.getElementById('labMount');
  const extraMount = document.getElementById('extraQuizMount');
  if (!labMount) return;
  if (activeWritingLab?.destroy) {
    activeWritingLab.destroy();
    activeWritingLab = null;
  }

  const activeEx = activeManualExample || (lesson.examples || [])[activeExampleIdx] || null;
  const ctx = {
    lesson,
    activeExample: activeEx,
    examMode: getState().examMode,
    onComplete: (result) => handleLessonComplete(lesson, result)
  };

  if (lesson.labType === 'order') {
    renderOrderLabEnhanced(labMount, ctx);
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
  } else if (lesson.labType === 'numbersense') {
    renderNumberSenseLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 تحدي الحس العددي السريع',
        onComplete: (res) => handleLessonComplete(lesson, res)
      });
    } else {
      extraMount.hidden = true;
    }
  } else if (lesson.labType === 'scenario') {
    renderScenarioLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 أسئلة سريعة للتحقق من الفهم',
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
  } else if (lesson.labType === 'writing') {
    activeWritingLab = renderWritingLab(labMount, ctx);
    if (Array.isArray(lesson.questions) && lesson.questions.length) {
      extraMount.hidden = false;
      renderQuizLab(extraMount, {
        ...ctx,
        heading: '🎯 تحقق سريع — رخصة القلم',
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
  attachLessonCoach(lesson);
}

function renderReportView() {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
  const m = computeMetrics(indexData);
  const ls = computeOverallLeitnerStats();
  const history = getCloudHistory();
  const cfg = getCloudConfig();
  const st = getState();
  const discEntries = Object.entries(st.lessonProgress || {}).filter(([id]) => id.startsWith('discover.'));
  const discoverPct = discEntries.length
    ? Math.round(discEntries.reduce((acc, [, p]) => acc + (Number(p?.bestScore) || 0), 0) / discEntries.length)
    : 0;

  const reportText = [
    `تقرير تقدم البطل: ${cfg.studentName} — مختبر البطل أناناس V9-E`,
    `المعدل العام: ${m.overallPct}% | النجوم: ${m.stars}`,
    `الدين: ${m.religionPct}% | العربي: ${m.arabicPct}% | الرياضيات: ${m.mathPct}% | الإنجليزي: ${m.englishPct}% | اكتشف: ${discoverPct}% | التأسيس: ${m.writingPct}%`,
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
        <div class="metric-card"><div class="metric-val">${toAr(discoverPct)}٪</div><div class="metric-lbl">اكتشف والقيم</div></div>
        <div class="metric-card"><div class="metric-val">${toAr(m.writingPct)}٪</div><div class="metric-lbl">التأسيس</div></div>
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
  stopQuranPlayer();
  clearCoach();
  if (activeWritingLab?.destroy) {
    activeWritingLab.destroy();
    activeWritingLab = null;
  }
  if (coachLabObserver) {
    coachLabObserver.disconnect();
    coachLabObserver = null;
  }
  const route = parseRoute(window.location.hash);
  renderQuickNav(route);
  updateHeaderUI();

  try {
    if (route.name === 'home') renderHomeView();
    else if (route.name === 'journey') await renderJourneyView(appEl, { indexData, loadLessonByPath, onFinish: () => { updateHeaderUI(); scheduleAutoSave('journey', indexData); } });
    else if (route.name === 'report') renderReportView();
    else if (route.name === 'subject') {
      renderSubjectView(route.subject);
      if (route.subject === 'foundation') {
        requestAnimationFrame(() => showCoach('path', '[data-coach-target="path-current"]'));
      }
    }
    else if (route.name === 'lesson' || route.name === 'foundation') await renderLessonView(route);
    else renderHomeView();
  } catch (err) {
    appEl.innerHTML = `<div class="card text-center"><h3>حدث خطأ بسيط</h3><p>${escHtml(err.message)}</p><a class="btn btn-primary" href="#/">العودة للرئيسية</a></div>`;
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindGlobalEvents() {
  document.addEventListener('click', (e) => {
    const helpTarget = e.target.closest('[data-help-key]');
    if (helpTarget) {
      e.stopPropagation();
      e.preventDefault();
      openHelpTipModal(helpTarget.dataset.helpKey);
      return;
    }
    if (e.target.closest('#openGuideHomeBtn')) {
      openGuideModal();
      return;
    }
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

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.getElementById('helpTipModal')?.classList.contains('open')) {
      closeHelpTipModal();
    } else if (document.getElementById('guideModal')?.classList.contains('open')) {
      closeGuideModal();
    } else if (document.getElementById('parentModal')?.classList.contains('open')) {
      document.getElementById('parentModal').classList.remove('open');
    } else if (userProfile.onboarded && document.getElementById('onboardingModal')?.classList.contains('open')) {
      closeOnboardingModal();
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
  document.getElementById('parentWriteRecLink')?.addEventListener('click', () => {
    playPop();
    closeParentModal();
  });
  document.getElementById('parentExportBtn')?.addEventListener('click', () => {
    closeParentModal();
    document.getElementById('exportProgressBtn')?.click();
  });
  document.getElementById('parentGuideBtn')?.addEventListener('click', () => {
    closeParentModal();
    openGuideModal();
  });
  document.getElementById('parentShareCleanBtn')?.addEventListener('click', () => {
    closeParentModal();
    copyCleanShareLink();
  });
  document.getElementById('parentOnboardBtn')?.addEventListener('click', () => {
    playPop();
    closeParentModal();
    openOnboardingModal(true);
  });

  document.getElementById('closeGuideModalBtn')?.addEventListener('click', () => {
    playPop();
    closeGuideModal();
  });
  document.getElementById('guideDoneBtn')?.addEventListener('click', () => {
    playChime();
    closeGuideModal();
  });
  document.getElementById('guideModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'guideModal') closeGuideModal();
  });

  document.getElementById('closeHelpTipBtn')?.addEventListener('click', () => {
    playPop();
    closeHelpTipModal();
  });
  document.getElementById('helpTipModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'helpTipModal') closeHelpTipModal();
  });

  const handleTrackChoice = (track) => {
    unlockAudio();
    const rawName = document.getElementById('onboardNameInput')?.value || '';
    const saved = saveProfile({ onboarded: true, childName: rawName || 'أنس', track });
    closeOnboardingModal();
    playChime();
    if (track === 'foundation') {
      showToast(`🔤 أهلًا يا ${saved.childName}! فتحنا لك قسم التأسيس.`);
      navigate('#/foundation');
    } else {
      showToast(`🎒 أهلًا يا ${saved.childName}! ابدأ بأول خطوة من الرئيسية.`);
      navigate('#/');
    }
  };
  document.getElementById('trackFoundationBtn')?.addEventListener('click', () => handleTrackChoice('foundation'));
  document.getElementById('trackFullBtn')?.addEventListener('click', () => handleTrackChoice('full'));
  document.getElementById('closeOnboardModalBtn')?.addEventListener('click', () => {
    playPop();
    closeOnboardingModal();
  });
  document.getElementById('onboardingModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'onboardingModal' && userProfile.onboarded) closeOnboardingModal();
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
    a.download = `ananas-v9d-backup-${localDateStr()}.json`;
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
    if (!userProfile.onboarded) {
      openOnboardingModal(false);
    } else {
      showToast(`🚀 الصوت جاهز! استمتع باللعب والتعلّم يا ${getChildDisplayName()}.`);
    }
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
  loadProfile();
  loadLocalState();
  loadCloudConfig();
  updateChildGreetingUI();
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
    navigator.serviceWorker.register('./sw.js?v=9e').catch(() => {});
  }
}

init();
