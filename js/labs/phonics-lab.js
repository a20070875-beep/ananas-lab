/**
 * معمل القراءة والدمج والفونيكس المتدرّج (Phonics & Reading Lab) — مختبر البطل أناناس V9-D
 * - مسار تدرّجي واحد من ٥ خطوات واضحة بنقاط تقدم:
 *   1. «🔊 اسمع الأصوات» (بطاقات مصنفة: sound / compare / rule + زر 🔊 مستقل لكل كلمة)
 *   2. «🤝 ادمج ببطء» (mountBlender بـ Pointer Capture + touch-action:none، بدون إعادة بناء DOM أثناء السحب!)
 *   3. «🗣️ اقرأ أنت» (بعد التصاق الحروف: زر «اقرأ بصوتك ثم تحقّق 🔊»)
 *   4. «🎯 افهم» (مخفية قبل القراءة حتى لا يخمّن الطفل من الأيقونة أو المعنى!)
 *   5. «📖 اقرأ جملة» (جمل قابلة للفك مع تظليل كلمةً بكلمة عبر readSentence)
 * - تمييز دقيق لنوع الوحدة unitType: single | digraph | blend (حتى لا تُوسم fl/str/nd/mp/qu/es بأنها «صوت واحد»).
 * - عرض Magic E بالحروف الطبيعية (c a p e) مع تلوين e الأخيرة بالرمادي الشفاف كحرف صامت متصل بحرف العلة.
 * - خلط Fisher-Yates حقيقي يُنفَّذ مرة واحدة لكل كلمة/سؤال ولا يطابق الترتيب الأصلي (وطول ٢ يعكس العنصرين).
 * - لا يُظهر explainAr في الأذن الذكية عند الإجابة الخاطئة.
 * - مؤقت Blend Fast ينفّذ clearInterval دائمًا عند البدء الجديد وتبديل الكلمة/الخطوة وhashchange.
 * - إبقاء الإطار dir="rtl" ووضع dir="ltr" فقط على حاويات الكلمات والجمل الإنجليزية.
 */
import { toAr, escHtml, renderSpeakBtn, renderLabeledSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop, playAudioKey, readSentence, stopAudio } from '../audio.js';
import { showCoach, clearCoach } from '../coach.js';

const ALPHABET_KEYS = 'abcdefghijklmnopqrstuvwxyz'.split('');

const BLEND_UNITS = new Set([
  'bl', 'cl', 'fl', 'pl', 'gl', 'sl',
  'br', 'cr', 'dr', 'fr', 'gr', 'pr', 'tr',
  'sm', 'sn', 'sp', 'st', 'sk', 'sw', 'str',
  'nd', 'nt', 'mp', 'nk', 'qu', 'x', 'es', 'ing', 'ed'
]);

const DIGRAPH_UNITS = new Set([
  'sh', 'ch', 'th', 'ph', 'wh', 'ng', 'tch', 'dge',
  'ff', 'll', 'ss', 'zz', 'ck',
  'ai', 'ay', 'ee', 'ea', 'igh', 'ie', 'oa', 'ow',
  'ue', 'ew', 'oo', 'ou', 'oi', 'oy', 'aw', 'au',
  'ar', 'er', 'ir', 'or', 'ur',
  'kn', 'wr', 'mb', 'ce', 'ge'
]);

/** خلط Fisher-Yates حقيقي مع ضمان عدم تطابق الترتيب الأصلي (وحالة طول ٢ تعكس العنصرين). */
export function fisherYatesDerange(list) {
  const arr = list.map((item, origIdx) => ({ item, origIdx }));
  const n = arr.length;
  if (n <= 1) return arr;
  if (n === 2) return [arr[1], arr[0]];
  let sameAsOrig = true;
  let attempts = 0;
  while (sameAsOrig && attempts < 12) {
    attempts += 1;
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    sameAsOrig = arr.every((x, idx) => x.origIdx === idx);
  }
  if (sameAsOrig) {
    const tmp = arr[0];
    arr[0] = arr[1];
    arr[1] = tmp;
  }
  return arr;
}

export function classifyUnitType(rawUnit, explicitType) {
  if (explicitType === 'single' || explicitType === 'digraph' || explicitType === 'blend') {
    return explicitType;
  }
  const clean = String(rawUnit || '').trim().toLowerCase();
  if (!clean || clean.length === 1) return 'single';
  if (BLEND_UNITS.has(clean)) return 'blend';
  if (DIGRAPH_UNITS.has(clean)) return 'digraph';
  return clean.length >= 2 ? 'blend' : 'single';
}

/**
 * يحوّل مصفوفة phonemes إلى وحدات عرض طبيعية بدون شرطة سفلية للطفل (مثل c a p e مع e صامتة متصلة بـ a).
 */
function normalizeBlendUnits(bw) {
  const raw = Array.isArray(bw?.phonemes) ? bw.phonemes : [];
  const word = String(bw?.word || '');
  const out = [];
  let hasMagicLink = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ph = raw[i];
    const obj = typeof ph === 'string' ? { text: ph } : { ...ph };
    const txt = String(obj.text || '');

    // Defense-in-depth: convert any legacy "a_e" / "i_e" / "o_e" / "u_e" / "e_e" token to natural letters!
    if (/^[aeiou]_e$/i.test(txt)) {
      const vowelChar = txt[0];
      const nextRaw = raw[i + 1];
      const nextObj = nextRaw ? (typeof nextRaw === 'string' ? { text: nextRaw } : { ...nextRaw }) : null;
      hasMagicLink = true;
      out.push({
        text: vowelChar,
        audioKey: obj.audioKey || `engp.${txt.toLowerCase()}`,
        unitType: 'single',
        isMagicVowel: true,
        isSilent: false
      });
      if (nextObj) {
        out.push({
          text: String(nextObj.text || ''),
          audioKey: nextObj.audioKey || '',
          unitType: classifyUnitType(nextObj.text, nextObj.unitType),
          isMagicConsonant: true,
          isSilent: false
        });
        i += 1;
      }
      out.push({
        text: 'e',
        audioKey: '',
        unitType: 'single',
        isSilent: true,
        isSilentE: true,
        silentNote: 'صامتة'
      });
      continue;
    }

    const isSilent = Boolean(obj.silent || obj.isSilentE);
    const isMagicVowel = Boolean(obj.magicVowel);
    if (isMagicVowel) hasMagicLink = true;
    out.push({
      text: txt,
      audioKey: obj.audioKey || '',
      unitType: isSilent ? 'single' : classifyUnitType(txt, obj.unitType),
      isMagicVowel,
      isMagicConsonant: Boolean(obj.magicConsonant),
      isSilent,
      isSilentE: Boolean(obj.silent && txt.toLowerCase() === 'e'),
      silentNote: isSilent ? (obj.silentNote || 'صامتة') : ''
    });
  }

  // Ensure if lesson data explicitly marked silent e without magicVowel flag, connect preceding vowel
  if (!hasMagicLink && out.some((u) => u.isSilentE) && word.toLowerCase().endsWith('e')) {
    const eIdx = out.findIndex((u) => u.isSilentE);
    for (let k = eIdx - 1; k >= 0; k -= 1) {
      if (/^[aeiou]$/i.test(out[k].text)) {
        out[k].isMagicVowel = true;
        hasMagicLink = true;
        break;
      }
    }
  }

  return { units: out, hasMagicLink };
}

function inferCardType(card) {
  if (card.cardType === 'sound' || card.cardType === 'compare' || card.cardType === 'rule') {
    return card.cardType;
  }
  const sym = String(card.symbol || '').toLowerCase();
  if (sym.includes('vs') || sym.includes('→')) return 'compare';
  if (sym.includes('am / is') || sym.includes('a / an') || sym.includes('a / the') || sym.includes('this / that') || sym.includes('. / ?') || sym.includes('-s / -es')) return 'rule';
  return 'sound';
}

function getCardWordButtons(card) {
  if (Array.isArray(card.wordButtons) && card.wordButtons.length) {
    return card.wordButtons;
  }
  const exWord = String(card.exampleWord || '').trim();
  const keys = [card.nameAudioKey, card.exampleAudioKey, card.soundAudioKey].filter(Boolean);
  if (exWord.includes('/')) {
    const parts = exWord.split('/').map((s) => s.trim()).filter(Boolean);
    return parts.map((w, idx) => ({
      word: w,
      audioKey: idx === 0 ? (card.nameAudioKey || card.exampleAudioKey || '') : (card.exampleAudioKey || card.soundAudioKey || '')
    }));
  }
  if (exWord) {
    return [{ word: exWord, audioKey: card.exampleAudioKey || keys[0] || '' }];
  }
  return [];
}

function getCardTypeBadge(cardType) {
  if (cardType === 'compare') return { label: '⚖️ مقارنة صوتية', cls: 'ct-compare' };
  if (cardType === 'rule') return { label: '📌 قاعدة قراءة', cls: 'ct-rule' };
  return { label: '🔊 صوت نقي', cls: 'ct-sound' };
}

export function renderPhonicsLab(container, { lesson, activeExample, examMode = false, onComplete, onBlendComplete, onPracticeComplete } = {}) {
  const cards = Array.isArray(lesson.soundCards) ? lesson.soundCards : [];
  const blendWords = Array.isArray(lesson.blendingWords) ? lesson.blendingWords : [];
  const earItems = Array.isArray(lesson.minimalPairs) ? lesson.minimalPairs : [];
  const dictItems = Array.isArray(lesson.dictationWords) ? lesson.dictationWords : [];
  const sentences = Array.isArray(lesson.sentences) ? lesson.sentences : [];

  const STEPS = [
    { id: 'listen', num: '١', label: 'اسمع الأصوات', icon: '🔊', enabled: cards.length > 0 },
    { id: 'blend', num: '٢', label: 'ادمج ببطء', icon: '🤝', enabled: blendWords.length > 0 },
    { id: 'read', num: '٣', label: 'اقرأ أنت', icon: '🗣️', enabled: blendWords.length > 0 },
    { id: 'understand', num: '٤', label: 'افهم', icon: '🎯', enabled: blendWords.length > 0 },
    { id: 'sentence', num: '٥', label: 'اقرأ جملة', icon: '📖', enabled: sentences.length > 0 }
  ].filter((s) => s.enabled);

  // Example selection opens the exact blending word using blendIdx (fallback wordIndex for compatibility)
  const initialBlendIdx = activeExample?.blendIdx !== undefined
    ? Math.min(Math.max(0, Number(activeExample.blendIdx)), Math.max(0, blendWords.length - 1))
    : (activeExample?.wordIndex !== undefined && activeExample?.blendIdx === undefined
      ? Math.min(Math.max(0, Number(activeExample.wordIndex)), Math.max(0, blendWords.length - 1))
      : 0);

  let activeStep = activeExample ? (blendWords.length ? 'blend' : 'listen') : (STEPS[0]?.id || 'listen');
  let cardIdx = 0;
  let blendIdx = initialBlendIdx;
  let blendProgress = 0; // 0..1
  let isSnapped = false;
  let readCheckedWords = new Set(); // words where child clicked "اقرأ بصوتك ثم تحقّق"
  let understoodWords = new Set();  // words where child picked correct meaning in Step 4
  let blendedWords = new Set();     // words where child dragged slider to completion
  let understandChoice = -1;
  let understandCache = new Map();  // wordIdx -> shuffled options array (computed ONCE per word!)
  let sentIdx = 0;
  let activeWordHighlight = -1;
  let readingSentence = false;

  // Optional practice drawers (Smart Ear & Spelling Studio) — NOT top tabs!
  let openPractice = ''; // '' | 'ear' | 'dictation'
  let earIdx = 0;
  let earChoice = -1;
  let earShuffledCache = new Map(); // earIdx -> shuffled array
  let dictLevel = 1;
  let dictIdx = 0;
  let droppedBlocks = [];
  let typedWord = '';
  let missingChoice = '';
  let shakeError = false;
  let dictStatus = '';
  let dictBlocksCache = new Map(); // dictIdx -> shuffled array
  let dictMissingCache = new Map(); // dictIdx -> shuffled array

  let autoZipTimer = null;
  let blendNotified = false;
  let cleanupHashFn = null;

  const stopAutoZip = () => {
    if (autoZipTimer) {
      clearInterval(autoZipTimer);
      autoZipTimer = null;
    }
  };

  const cleanupAll = () => {
    stopAutoZip();
    stopAudio();
    readingSentence = false;
    activeWordHighlight = -1;
    clearCoach();
  };

  if (typeof window !== 'undefined') {
    if (cleanupHashFn) window.removeEventListener('hashchange', cleanupHashFn);
    cleanupHashFn = () => {
      cleanupAll();
      window.removeEventListener('hashchange', cleanupHashFn);
    };
    window.addEventListener('hashchange', cleanupHashFn);
  }

  const getShuffledEar = (idx) => {
    if (!earShuffledCache.has(idx)) {
      const ep = earItems[idx];
      earShuffledCache.set(idx, fisherYatesDerange(ep?.options || []));
    }
    return earShuffledCache.get(idx);
  };

  const getShuffledDictBlocks = (idx) => {
    if (!dictBlocksCache.has(idx)) {
      const dw = dictItems[idx];
      const blocks = Array.isArray(dw?.phonemes) && dw.phonemes.length ? dw.phonemes : String(dw?.word || '').split('');
      dictBlocksCache.set(idx, fisherYatesDerange(blocks));
    }
    return dictBlocksCache.get(idx);
  };

  const getShuffledDictMissing = (idx) => {
    if (!dictMissingCache.has(idx)) {
      const dw = dictItems[idx];
      const blocks = Array.isArray(dw?.phonemes) && dw.phonemes.length ? dw.phonemes : String(dw?.word || '').split('');
      const mIdx = dw?.missingIndex !== undefined ? Math.min(Math.max(0, Number(dw.missingIndex)), blocks.length - 1) : 0;
      const unit = String(blocks[mIdx] ?? '');
      const rawOpts = Array.isArray(dw?.missingOptions) && dw.missingOptions.length
        ? dw.missingOptions
        : [unit, unit === 'a' ? 'e' : 'a', unit === 'i' ? 'o' : 'i'];
      dictMissingCache.set(idx, fisherYatesDerange(rawOpts).map((x) => x.item));
    }
    return dictMissingCache.get(idx);
  };

  const getUnderstandChoices = (wIdx) => {
    if (!understandCache.has(wIdx)) {
      const target = blendWords[wIdx];
      const distractors = blendWords
        .map((bw, i) => ({ bw, i }))
        .filter((x) => x.i !== wIdx && x.bw.meaningAr && x.bw.meaningAr !== target.meaningAr)
        .slice(0, 2);
      // Fallback distractors if lesson has fewer than 3 blending words
      const fallback = [
        { meaningAr: 'قمر', icon: '🌙' },
        { meaningAr: 'شمس', icon: '☀️' },
        { meaningAr: 'كتاب', icon: '📘' }
      ];
      const pool = [{ bw: target, isCorrect: true }];
      for (const d of distractors) pool.push({ bw: d.bw, isCorrect: false });
      for (const f of fallback) {
        if (pool.length >= 3) break;
        if (!pool.some((p) => p.bw.meaningAr === f.meaningAr)) {
          pool.push({ bw: f, isCorrect: false });
        }
      }
      understandCache.set(wIdx, fisherYatesDerange(pool).map((x) => x.item));
    }
    return understandCache.get(wIdx);
  };

  const markBlendAchieved = () => {
    blendedWords.add(blendIdx);
    if (!blendNotified && blendedWords.size >= 1) {
      blendNotified = true;
      if (typeof onBlendComplete === 'function') {
        onBlendComplete({ blendedCount: blendedWords.size });
      }
      if (typeof onComplete === 'function') {
        onComplete({ kind: 'lab_blend_done', blendedCount: blendedWords.size });
      }
    }
  };

  const isStepUnlocked = (stepId) => {
    if (stepId === 'listen' || stepId === 'blend' || stepId === 'sentence') return true;
    if (stepId === 'read') return blendedWords.has(blendIdx) || isSnapped;
    if (stepId === 'understand') return readCheckedWords.has(blendIdx);
    return true;
  };

  const renderProgressDots = () => `
    <div class="pl-stepper" dir="rtl" aria-label="خطوات معمل القراءة والدمج">
      ${STEPS.map((st, idx) => {
        const unlocked = isStepUnlocked(st.id);
        const isDone = (st.id === 'blend' && blendedWords.has(blendIdx))
          || (st.id === 'read' && readCheckedWords.has(blendIdx))
          || (st.id === 'understand' && understoodWords.has(blendIdx));
        const isActive = activeStep === st.id;
        return `
          ${idx > 0 ? '<span class="pl-step-line" aria-hidden="true"></span>' : ''}
          <button
            class="pl-step-dot ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${!unlocked ? 'is-locked' : ''}"
            type="button"
            data-pl-step="${st.id}"
            ${!unlocked ? 'aria-disabled="true"' : ''}
            title="${escHtml(st.label)}"
          >
            <span class="pl-dot-circle">${isDone ? '✓' : st.num}</span>
            <span class="pl-dot-label">${st.label}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  const renderWordPicker = (activeIdx, attrName) => `
    <div class="noor-word-strip" dir="ltr">
      ${blendWords.map((it, i) => `
        <button class="noor-word-pill ${i === activeIdx ? 'active' : ''} ${blendedWords.has(i) ? 'is-word-done' : ''}" type="button" ${attrName}="${i}">
          <strong>${escHtml(it.word)}</strong>
          ${understoodWords.has(i) ? '<span aria-hidden="true">✅</span>' : ''}
        </button>
      `).join('')}
    </div>
  `;

  const renderStep1Listen = () => {
    const c = cards[cardIdx];
    const cardType = inferCardType(c);
    const badge = getCardTypeBadge(cardType);
    const wordBtns = getCardWordButtons(c);

    let mainHtml = '';
    if (cardType === 'sound') {
      mainHtml = `
        <div class="sound-compare-card" dir="ltr">
          <div class="sc-col sc-name">
            <div class="sc-lbl" dir="rtl">اسم الحرف (Name)</div>
            <div class="sc-big">${escHtml(c.symbol)}</div>
            ${c.nameAudioKey ? renderLabeledSpeakBtn(c.nameAudioKey, 'Name', 'btn btn-outline btn-sm') : ''}
          </div>
          <div class="sc-divider">VS</div>
          <div class="sc-col sc-sound">
            <div class="sc-lbl" dir="rtl">صوته النقي (Sound)</div>
            <div class="sc-big">${escHtml(c.soundLabel || c.symbol)}</div>
            ${c.soundAudioKey ? renderLabeledSpeakBtn(c.soundAudioKey, 'Sound', 'btn btn-purple btn-sm') : ''}
          </div>
        </div>
      `;
    } else if (cardType === 'compare') {
      mainHtml = `
        <div class="pl-rule-card is-compare" dir="ltr">
          <div class="pl-card-big">${escHtml(c.symbol)}</div>
          <div class="pl-card-sub" dir="rtl">${escHtml(c.soundLabel || '')}</div>
          <div class="pl-compare-btns">
            ${c.nameAudioKey ? renderLabeledSpeakBtn(c.nameAudioKey, wordBtns[0]?.word || '1st', 'btn btn-outline btn-sm') : ''}
            ${c.soundAudioKey ? renderLabeledSpeakBtn(c.soundAudioKey, wordBtns[1]?.word || '2nd', 'btn btn-purple btn-sm') : ''}
          </div>
        </div>
      `;
    } else {
      mainHtml = `
        <div class="pl-rule-card is-rule" dir="ltr">
          <div class="pl-card-big">${escHtml(c.symbol)}</div>
          <div class="pl-card-sub" dir="rtl">${escHtml(c.soundLabel || '')}</div>
        </div>
      `;
    }

    const multiBtnsHtml = wordBtns.length > 0 ? `
      <div class="pl-word-btns" dir="ltr">
        ${wordBtns.map((wb) => `
          <div class="pl-word-chip">
            <span class="pl-word-chip-txt">${escHtml(wb.word)}</span>
            ${wb.audioKey ? renderSpeakBtn(wb.audioKey, `اسمع ${wb.word}`, 'pl-word-spk') : ''}
          </div>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="phonics-stage">
        <div class="noor-word-strip" dir="ltr">
          ${cards.map((it, i) => `
            <button class="noor-word-pill ${i === cardIdx ? 'active' : ''}" type="button" data-ph-card="${i}">
              <span aria-hidden="true">${escHtml(it.icon || '🔤')}</span>
              <strong>${escHtml(it.symbol)}</strong>
            </button>
          `).join('')}
        </div>

        <div class="pl-card-type-row" dir="rtl">
          <span class="pl-card-type-badge ${badge.cls}">${badge.label}</span>
          <span class="pl-card-counter">بطاقة ${toAr(cardIdx + 1)} / ${toAr(cards.length)}</span>
        </div>

        ${mainHtml}

        <div class="sc-example pl-example-box" dir="rtl">
          <div class="pl-ex-head">
            <span class="sc-ex-ico" aria-hidden="true">${escHtml(c.icon || '⭐')}</span>
            <div class="sc-ex-ar">${escHtml(c.exampleAr || '')}</div>
          </div>
          ${multiBtnsHtml}
        </div>

        ${c.tipAr ? `<div class="phonics-ar-tip" dir="rtl">💡 ${escHtml(c.tipAr)}</div>` : ''}

        <div class="pl-nav-row" dir="rtl">
          <button class="btn btn-outline btn-sm" type="button" id="phCardPrevBtn" ${cardIdx === 0 ? 'disabled' : ''}>➡️ السابقة</button>
          ${cardIdx < cards.length - 1
            ? `<button class="btn btn-primary btn-sm" type="button" id="phCardNextBtn">البطاقة التالية ⬅️</button>`
            : `<button class="btn btn-gold btn-sm" type="button" id="phGoBlendBtn">🤝 هيا ندمج ببطء ⬅️</button>`}
        </div>
      </div>
    `;
  };

  const renderStep2Blend = () => {
    const bw = blendWords[blendIdx];
    const { units, hasMagicLink } = normalizeBlendUnits(bw);
    const spokenUnits = units.filter((u) => !u.isSilent);
    const snapped = isSnapped || blendedWords.has(blendIdx);

    return `
      <div class="phonics-stage" id="blenderStage">
        ${renderWordPicker(blendIdx, 'data-ph-blend')}

        <p class="phonics-ar-tip" dir="rtl">
          اسحب المؤشر من اليسار لليمين ببطء لتضيء الحروف بالترتيب وتلتصق في كلمة واحدة!
          ${hasMagicLink ? ' <strong>(حرف e الرمادي صامت ويجعل حرف العلة قبله طويلًا!)</strong>' : ''}
        </p>

        <div class="elkonin-row pl-blend-row ${snapped ? 'is-snapped' : ''} ${hasMagicLink ? 'has-magic-link' : ''}" id="blendTilesRow" dir="ltr" style="gap:${snapped ? '2px' : '12px'};">
          ${units.map((u, idx) => {
            const typeCls = u.isSilentE
              ? 'is-silent-e'
              : (u.isMagicVowel ? 'is-magic-vowel' : (u.unitType === 'digraph' ? 'is-digraph' : (u.unitType === 'blend' ? 'is-blend-unit' : '')));
            const tag = u.isSilentE
              ? `<small class="dg-tag silent-tag">${escHtml(u.silentNote || 'صامتة')}</small>`
              : u.isMagicVowel
                ? `<small class="dg-tag magic-tag">طويل ✨</small>`
                : u.unitType === 'digraph'
                  ? `<small class="dg-tag">صوت واحد</small>`
                  : u.unitType === 'blend'
                    ? `<small class="dg-tag blend-tag">دمج سريع</small>`
                    : '';
            return `
              <button
                class="elkonin-box pl-tile ${typeCls} ${snapped ? 'is-lit' : ''}"
                type="button"
                data-tile-idx="${idx}"
                data-tile-audio="${escHtml(u.audioKey || '')}"
                data-silent="${u.isSilent ? '1' : '0'}"
                data-unit-type="${escHtml(u.unitType)}"
              >
                <span class="pl-tile-txt">${escHtml(u.text)}</span>
                ${tag}
              </button>
            `;
          }).join('')}
        </div>

        ${hasMagicLink ? `
          <div class="pl-magic-hint" dir="rtl">🪄 السهم السحري: حرف <strong>e</strong> الصامت (رمادي شفاف) يرسل طاقته لحرف العلة قبله ليقول اسمه الطويل!</div>
        ` : ''}

        <!-- Custom Pointer-Capture Blending Zipper (NO DOM rebuild during drag!) -->
        <div class="pl-zipper-shell" dir="ltr">
          <div class="pl-zipper-track" id="zipTrack" role="slider" aria-label="Blending Zipper" aria-valuemin="0" aria-valuemax="${spokenUnits.length}" aria-valuenow="${snapped ? spokenUnits.length : 0}" tabindex="0" style="touch-action:none;">
            <div class="pl-zipper-fill" id="plZipFill" style="width:${snapped ? '100%' : '0%'};"></div>
            <div class="pl-zipper-thumb" id="plZipThumb" style="left:${snapped ? '100%' : '0%'};">🤝</div>
          </div>
          <button class="btn btn-gold btn-sm" type="button" id="phAutoZipBtn">▶️ دمج سريع</button>
        </div>

        <div class="pl-blend-cta-box" id="plBlendAfterBox" dir="rtl" ${snapped ? '' : 'hidden'}>
          <div class="pl-snapped-word" dir="ltr">${escHtml(bw.word)}</div>
          <button class="btn btn-green btn-lg btn-full" type="button" id="plGoReadBtn">
            🗣️ اقرأ بصوتك ثم تحقّق 🔊
          </button>
        </div>
      </div>
    `;
  };

  const renderStep3Read = () => {
    const bw = blendWords[blendIdx];
    const checked = readCheckedWords.has(blendIdx);
    const { units } = normalizeBlendUnits(bw);
    return `
      <div class="phonics-stage" id="readAloudStage">
        ${renderWordPicker(blendIdx, 'data-ph-read-word')}

        <div class="pl-read-card" dir="rtl">
          <p class="pl-read-prompt">اقرأ الكلمة بصوتك أولًا قبل سماع الصوت! (المعنى والأيقونة مخفيّان حتى تقرأها بنفسك)</p>
          <div class="pl-read-word-display" dir="ltr">
            ${units.map((u) => `<span class="pl-read-ch ${u.isSilentE ? 'is-silent-e' : (u.isMagicVowel ? 'is-magic-vowel' : '')}">${escHtml(u.text)}</span>`).join('')}
          </div>
          <button class="btn btn-purple btn-lg btn-full" type="button" id="plCheckReadBtn">
            ${checked ? '🔊 أعد سماع الكلمة الصحيحة' : 'اقرأ بصوتك ثم تحقّق 🔊'}
          </button>
          ${checked ? `
            <div class="quiz-feedback ok mt-10" dir="rtl">
              🌟 رائع! سمعت الكلمة الصحيحة. الآن انتقل لخطوة «افهم» واختر معناها!
            </div>
            <button class="btn btn-gold btn-sm mt-10" type="button" id="plGoUnderstandBtn">🎯 هيا نفهم المعنى ⬅️</button>
          ` : ''}
        </div>
      </div>
    `;
  };

  const renderStep4Understand = () => {
    const bw = blendWords[blendIdx];
    const choices = getUnderstandChoices(blendIdx);
    const picked = understandChoice >= 0 ? choices[understandChoice] : null;
    const isOk = Boolean(picked?.isCorrect);

    return `
      <div class="phonics-stage" id="understandStage">
        ${renderWordPicker(blendIdx, 'data-ph-und-word')}

        <div class="pl-understand-card" dir="rtl">
          <div class="pl-und-word" dir="ltr">${escHtml(bw.word)}</div>
          <p class="phonics-ar-tip">ما معنى كلمة <strong dir="ltr">${escHtml(bw.word)}</strong>؟</p>
          <div class="quiz-options" dir="rtl">
            ${choices.map((ch, idx) => `
              <button
                class="quiz-opt-btn pl-meaning-opt ${understandChoice === idx ? (ch.isCorrect ? 'correct' : 'wrong') : ''}"
                type="button"
                data-und-opt="${idx}"
              >
                <span class="pl-m-ico" aria-hidden="true">${escHtml(ch.bw.icon || '⭐')}</span>
                <span>${escHtml(ch.bw.meaningAr || '')}</span>
              </button>
            `).join('')}
          </div>
          ${understandChoice >= 0 ? `
            <div class="quiz-feedback ${isOk ? 'ok' : 'bad'} mt-10" dir="rtl">
              ${isOk
                ? `🎉 ممتاز يا بطل! <strong dir="ltr">${escHtml(bw.word)}</strong> معناها <strong>${escHtml(bw.meaningAr)}</strong>!`
                : '💪 حاول مرة أخرى! اضغط 🔊 وتذكّر الكلمة.'}
            </div>
          ` : ''}
          <div class="pl-nav-row mt-10" dir="rtl">
            ${bw.audioKey ? renderLabeledSpeakBtn(bw.audioKey, '🔊 اسمع الكلمة', 'btn btn-blue btn-sm') : ''}
            ${blendIdx < blendWords.length - 1
              ? `<button class="btn btn-primary btn-sm" type="button" id="plNextBlendBtn">كلمة جديدة ⬅️</button>`
              : (sentences.length ? `<button class="btn btn-gold btn-sm" type="button" id="plGoSentenceBtn">📖 اقرأ جملة ⬅️</button>` : '')}
          </div>
        </div>
      </div>
    `;
  };

  const renderStep5Sentence = () => {
    const s = sentences[sentIdx];
    const words = Array.isArray(s?.words) ? s.words : [];
    return `
      <div class="phonics-stage" id="sentenceStage">
        <div class="noor-word-strip" dir="rtl">
          ${sentences.map((_, i) => `
            <button class="noor-word-pill ${i === sentIdx ? 'active' : ''}" type="button" data-pl-sent="${i}">
              <strong>جملة ${toAr(i + 1)}</strong>
            </button>
          `).join('')}
        </div>

        <div class="pl-sentence-card" dir="rtl">
          <p class="phonics-ar-tip">اقرأ الجملة من اليسار لليمين، ثم اضغط «اسمع الجملة كلمةً بكلمة» لتضيء كل كلمة أثناء نطقها!</p>
          <div class="pl-sentence-words" id="plSentenceWords" dir="ltr">
            ${words.map((w, wi) => `
              <button
                class="pl-sent-word ${activeWordHighlight === wi ? 'is-speaking' : ''}"
                type="button"
                data-sent-word-idx="${wi}"
                data-audio-key="${escHtml(w.audioKey || '')}"
              >${escHtml(w.text)}</button>
            `).join('')}
          </div>
          ${s.meaningAr ? `<div class="pl-sentence-ar" dir="rtl">💡 المعنى: ${escHtml(s.meaningAr)}</div>` : ''}
          <div class="noor-actions mt-10" dir="rtl">
            <button class="btn btn-purple btn-lg" type="button" id="plReadSentenceBtn">
              ${readingSentence ? '⏹️ إيقاف' : '📖 اسمع الجملة كلمةً بكلمة 🔊'}
            </button>
          </div>
        </div>
      </div>
    `;
  };

  const renderPracticeDrawer = () => {
    if (!earItems.length && !dictItems.length) return '';
    let content = '';
    if (openPractice === 'ear' && earItems.length) {
      const ep = earItems[earIdx];
      const shuffled = getShuffledEar(earIdx);
      const picked = earChoice >= 0 ? shuffled[earChoice] : null;
      const isRight = Boolean(picked && picked.origIdx === ep.answerIndex);
      const isArOpts = shuffled.some((o) => /[\u0600-\u06FF]/.test(String(o.item)));
      content = `
        <div class="pl-practice-body" dir="rtl">
          <div class="lab-header">
            <strong>👂 الأذن الذكية (${toAr(earIdx + 1)} / ${toAr(earItems.length)})</strong>
          </div>
          <div class="text-center" style="margin:10px 0;">
            ${ep.audioKey ? `<button class="btn btn-purple btn-lg" type="button" id="plEarPlayBtn" data-audio-key="${escHtml(ep.audioKey)}">🔊 اسمع الكلمة / الصوت الآن</button>` : ''}
          </div>
          <div class="phonics-ar-tip">${escHtml(ep.promptAr || 'ركّز في الفرق بين الصوتين!')}</div>
          <div class="quiz-options" dir="${isArOpts ? 'rtl' : 'ltr'}" style="margin-top:10px;">
            ${shuffled.map((entry, idx) => `
              <button class="quiz-opt-btn ${earChoice === idx ? (entry.origIdx === ep.answerIndex ? 'correct' : 'wrong') : ''}" type="button" data-ear-opt="${idx}">
                ${escHtml(entry.item)}
              </button>
            `).join('')}
          </div>
          ${earChoice >= 0 ? `
            <div class="quiz-feedback ${isRight ? 'ok' : 'bad'}" dir="rtl">
              ${isRight
                ? `🌟 أذن ذكية يا بطل! ${escHtml(ep.explainAr || '')}`
                : '💪 ليست هذه الكلمة — اضغط 🔊 واستمع بدقة ثم حاول مرة أخرى!'}
            </div>
          ` : ''}
          <div class="noor-actions">
            <button class="btn btn-outline btn-sm" type="button" id="earPrevBtn" ${earIdx === 0 ? 'disabled' : ''}>➡️ السابق</button>
            <button class="btn btn-primary btn-sm" type="button" id="earNextBtn" ${earIdx === earItems.length - 1 ? 'disabled' : ''}>التالي ⬅️</button>
          </div>
        </div>
      `;
    } else if (openPractice === 'dictation' && dictItems.length) {
      const dw = dictItems[dictIdx];
      const blocks = Array.isArray(dw.phonemes) && dw.phonemes.length ? dw.phonemes : dw.word.split('');
      const shuffled = getShuffledDictBlocks(dictIdx);
      const missingIdx = dw.missingIndex !== undefined ? Math.min(Math.max(0, Number(dw.missingIndex)), blocks.length - 1) : 0;
      const missingUnit = String(blocks[missingIdx] ?? '');
      const missingChoices = getShuffledDictMissing(dictIdx);

      let levelHtml = '';
      if (dictLevel === 1) {
        levelHtml = `
          <div class="phonics-ar-tip" dir="rtl">اسمع الكلمة ثم اضغط المكعبات بالترتيب من اليسار لليمين.</div>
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
          <div class="noor-actions">
            <button class="btn btn-outline btn-sm" type="button" id="phD1UndoBtn" ${!droppedBlocks.length ? 'disabled' : ''}>↩️ تراجع</button>
            <button class="btn btn-outline btn-sm" type="button" id="phD1ResetBtn">🔄 إعادة</button>
            <button class="btn btn-green btn-sm" type="button" id="phD1CheckBtn" ${droppedBlocks.length < blocks.length ? 'disabled' : ''}>✅ تحقّق</button>
          </div>
        `;
      } else if (dictLevel === 2) {
        levelHtml = `
          <div class="phonics-ar-tip" dir="rtl">اختر الوحدة الصوتية الناقصة لإكمال الكلمة!</div>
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
          <div class="phonics-ar-tip" dir="rtl">اكتب الكلمة كاملة بلوحة الحروف، ثم اكتبها في كراستك!</div>
          <div class="typed-word-box ${shakeError ? 'shake-it' : ''}" dir="ltr">${escHtml(typedWord || '_ '.repeat(dw.word.length).trim())}</div>
          <div class="big-kbd" dir="ltr">
            ${ALPHABET_KEYS.map((ch) => `<button class="kbd-key" type="button" data-kbd="${ch}">${ch}</button>`).join('')}
          </div>
          <div class="noor-actions">
            <button class="btn btn-outline btn-sm" type="button" id="phKbdBackBtn">⌫ مسح حرف</button>
            <button class="btn btn-outline btn-sm" type="button" id="phKbdClearBtn">🧹 مسح الكل</button>
            <button class="btn btn-green btn-sm" type="button" id="phD3CheckBtn" ${!typedWord ? 'disabled' : ''}>✅ تحقّق</button>
          </div>
        `;
      }

      content = `
        <div class="pl-practice-body" dir="rtl">
          <div class="lab-mode-tabs">
            <button class="btn btn-sm ${dictLevel === 1 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="1">مكعبات</button>
            <button class="btn btn-sm ${dictLevel === 2 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="2">حرف ناقص</button>
            <button class="btn btn-sm ${dictLevel === 3 ? 'btn-purple' : 'btn-outline'}" type="button" data-dlevel="3">لوحة كاملة</button>
          </div>
          <div class="sc-example" dir="ltr" style="justify-content:center; flex-wrap:wrap;">
            <span class="sc-ex-ico" aria-hidden="true">${escHtml(dw.icon || '📝')}</span>
            <div class="sc-ex-ar" dir="rtl">${escHtml(dw.meaningAr || '')}</div>
            ${dw.audioKey ? renderLabeledSpeakBtn(dw.audioKey, 'Hear Word', 'btn btn-blue btn-sm') : ''}
          </div>
          ${levelHtml}
          ${dictStatus === 'ok' ? `<div class="quiz-feedback ok" dir="rtl">🌟 ممتاز يا بطل! كتبت <strong dir="ltr">${escHtml(dw.word)}</strong> بشكل صحيح!</div>` : ''}
          ${dictStatus === 'bad' ? `<div class="quiz-feedback bad" dir="rtl">💪 استمع للصوت مرة أخرى وجرّب!</div>` : ''}
          <div class="noor-actions mt-10">
            <button class="btn btn-outline btn-sm" type="button" id="dictPrevBtn" ${dictIdx === 0 ? 'disabled' : ''}>➡️ السابقة</button>
            <button class="btn btn-primary btn-sm" type="button" id="dictNextBtn" ${dictIdx === dictItems.length - 1 ? 'disabled' : ''}>التالية ⬅️</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="pl-extra-practice" dir="rtl">
        <div class="pl-extra-toggles">
          ${earItems.length ? `<button class="btn btn-sm ${openPractice === 'ear' ? 'btn-purple' : 'btn-outline'}" type="button" data-pl-prac="ear">👂 تدريب الأذن الذكية</button>` : ''}
          ${dictItems.length ? `<button class="btn btn-sm ${openPractice === 'dictation' ? 'btn-purple' : 'btn-outline'}" type="button" data-pl-prac="dictation">🧩 تدريب الإملاء</button>` : ''}
        </div>
        ${content}
      </div>
    `;
  };

  const resetDictWordState = () => {
    droppedBlocks = [];
    typedWord = '';
    missingChoice = '';
    dictStatus = '';
    shakeError = false;
  };

  const draw = () => {
    stopAutoZip();
    let stageHtml = '';
    if (activeStep === 'listen' && cards.length) stageHtml = renderStep1Listen();
    else if (activeStep === 'blend' && blendWords.length) stageHtml = renderStep2Blend();
    else if (activeStep === 'read' && blendWords.length) stageHtml = renderStep3Read();
    else if (activeStep === 'understand' && blendWords.length) stageHtml = renderStep4Understand();
    else if (activeStep === 'sentence' && sentences.length) stageHtml = renderStep5Sentence();

    container.innerHTML = `
      <div class="lab-header" dir="rtl">
        <h3>🎧 معمل القراءة والدمج</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      ${renderProgressDots()}
      ${stageHtml}
      ${renderPracticeDrawer()}
    `;

    bindEvents();
  };

  /**
   * mountBlender: يربط السحّاب بـ Pointer Capture و touch-action:none.
   * مهم جدًا: لا يستدعي draw() ولا يعيد بناء DOM أثناء السحب أبدًا!
   */
  const mountBlender = () => {
    const bw = blendWords[blendIdx];
    const row = container.querySelector('#blendTilesRow');
    const track = container.querySelector('#zipTrack');
    const fill = container.querySelector('#plZipFill');
    const thumb = container.querySelector('#plZipThumb');
    const afterBox = container.querySelector('#plBlendAfterBox');
    if (!bw || !row || !track || !fill || !thumb) return;

    const tileEls = Array.from(row.querySelectorAll('.pl-tile'));
    const spokenTileEls = tileEls.filter((el) => el.dataset.silent !== '1');
    let lastLitIdx = -1;
    let dragging = false;

    const applyProgressVisuals = (pct, triggerAudio = false) => {
      const clamped = Math.min(1, Math.max(0, pct));
      blendProgress = clamped;
      const pctStr = `${Math.round(clamped * 100)}%`;
      fill.style.width = pctStr;
      thumb.style.left = pctStr;

      // Shrink gap smoothly from 12px down to 2px as tiles snap together
      const gapPx = Math.round(12 - clamped * 10);
      row.style.gap = `${Math.max(2, gapPx)}px`;

      const litCount = Math.floor(clamped * spokenTileEls.length + 0.15);
      const curIdx = Math.min(spokenTileEls.length - 1, litCount - 1);

      tileEls.forEach((el) => {
        if (el.dataset.silent === '1') {
          el.classList.toggle('is-lit', clamped >= 0.85);
          return;
        }
        const sIdx = spokenTileEls.indexOf(el);
        el.classList.toggle('is-lit', sIdx <= curIdx && curIdx >= 0);
      });

      track.setAttribute('aria-valuenow', String(Math.max(0, curIdx + 1)));

      if (triggerAudio && curIdx > lastLitIdx && curIdx >= 0 && curIdx < spokenTileEls.length) {
        lastLitIdx = curIdx;
        const aKey = spokenTileEls[curIdx].dataset.tileAudio;
        if (aKey) playAudioKey(aKey, { examMode, silentToast: true }).catch(() => {});
        else playPop();
      }

      if (clamped >= 0.94) {
        if (!isSnapped) {
          isSnapped = true;
          row.classList.add('is-snapped');
          row.style.gap = '2px';
          if (afterBox) afterBox.hidden = false;
          markBlendAchieved();
          // Also unlock Step 3 button in stepper via classList without rebuilding DOM
          const readDot = container.querySelector('[data-pl-step="read"]');
          if (readDot) {
            readDot.classList.remove('is-locked');
            readDot.removeAttribute('aria-disabled');
          }
          playChime();
          if (triggerAudio && bw.audioKey) {
            playAudioKey(bw.audioKey, { examMode, silentToast: true }).catch(() => {});
          }
        }
      }
    };

    const pctFromClientX = (clientX) => {
      const r = track.getBoundingClientRect();
      if (!r.width) return 0;
      return (clientX - r.left) / r.width;
    };

    track.addEventListener('pointerdown', (e) => {
      stopAutoZip();
      dragging = true;
      try { track.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      applyProgressVisuals(pctFromClientX(e.clientX), true);
    });

    track.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      applyProgressVisuals(pctFromClientX(e.clientX), true);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      try { track.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);

    // Individual tile tap plays that sound and lights it up without DOM rebuild
    tileEls.forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.silent === '1') {
          playPop();
          el.classList.add('is-lit');
          return;
        }
        el.classList.add('is-lit');
        const key = el.dataset.tileAudio;
        if (key) playAudioKey(key, { examMode }).catch(() => {});
        else playPop();
      });
    });

    // Blend Fast helper timer — ALWAYS clearInterval before starting!
    container.querySelector('#phAutoZipBtn')?.addEventListener('click', () => {
      stopAutoZip();
      isSnapped = false;
      lastLitIdx = -1;
      row.classList.remove('is-snapped');
      if (afterBox) afterBox.hidden = true;
      applyProgressVisuals(0, false);

      let step = 0;
      const totalSteps = Math.max(1, spokenTileEls.length);
      autoZipTimer = setInterval(() => {
        if (!document.body.contains(row)) {
          stopAutoZip();
          return;
        }
        if (step < totalSteps) {
          const pct = (step + 0.85) / totalSteps;
          applyProgressVisuals(Math.min(0.92, pct), true);
          step += 1;
        } else {
          stopAutoZip();
          applyProgressVisuals(1, true);
        }
      }, 600);
    });

    container.querySelector('#plGoReadBtn')?.addEventListener('click', () => {
      playPop();
      stopAutoZip();
      activeStep = 'read';
      draw();
    });

    // Trigger coach hand on the blending zipper once until child actually drags/touches it
    if (!blendedWords.has(blendIdx) && !document.querySelector('.coach-overlay[data-coach-step="blend"]')) {
      showCoach('blend', track);
    }
  };

  const bindEvents = () => {
    container.querySelectorAll('[data-pl-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetStep = btn.dataset.plStep;
        if (!isStepUnlocked(targetStep)) {
          playBoop();
          return;
        }
        playPop();
        stopAutoZip();
        stopAudio();
        readingSentence = false;
        activeWordHighlight = -1;
        activeStep = targetStep;
        draw();
      });
    });

    // Step 1 events
    container.querySelectorAll('[data-ph-card]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        cardIdx = Number(b.dataset.phCard) || 0;
        draw();
      });
    });
    container.querySelector('#phCardPrevBtn')?.addEventListener('click', () => {
      playPop();
      cardIdx = Math.max(0, cardIdx - 1);
      draw();
    });
    container.querySelector('#phCardNextBtn')?.addEventListener('click', () => {
      playPop();
      cardIdx = Math.min(cards.length - 1, cardIdx + 1);
      draw();
    });
    container.querySelector('#phGoBlendBtn')?.addEventListener('click', () => {
      playPop();
      activeStep = blendWords.length ? 'blend' : 'sentence';
      draw();
    });

    // Step 2 events
    container.querySelectorAll('[data-ph-blend]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        stopAutoZip();
        blendIdx = Number(b.dataset.phBlend) || 0;
        isSnapped = blendedWords.has(blendIdx);
        blendProgress = isSnapped ? 1 : 0;
        understandChoice = -1;
        draw();
      });
    });
    if (activeStep === 'blend') {
      mountBlender();
    }

    // Step 3 events
    container.querySelectorAll('[data-ph-read-word]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        blendIdx = Number(b.dataset.phReadWord) || 0;
        if (!blendedWords.has(blendIdx)) {
          isSnapped = false;
          activeStep = 'blend';
        }
        draw();
      });
    });
    container.querySelector('#plCheckReadBtn')?.addEventListener('click', () => {
      const bw = blendWords[blendIdx];
      readCheckedWords.add(blendIdx);
      playChime();
      if (bw?.audioKey) playAudioKey(bw.audioKey, { examMode }).catch(() => {});
      draw();
    });
    container.querySelector('#plGoUnderstandBtn')?.addEventListener('click', () => {
      playPop();
      understandChoice = -1;
      activeStep = 'understand';
      draw();
    });

    // Step 4 events
    container.querySelectorAll('[data-ph-und-word]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        blendIdx = Number(b.dataset.phUndWord) || 0;
        understandChoice = -1;
        if (!readCheckedWords.has(blendIdx)) {
          activeStep = blendedWords.has(blendIdx) ? 'read' : 'blend';
        }
        draw();
      });
    });
    container.querySelectorAll('[data-und-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.undOpt);
        understandChoice = idx;
        const choices = getUnderstandChoices(blendIdx);
        if (choices[idx]?.isCorrect) {
          understoodWords.add(blendIdx);
          playChime();
          if (understoodWords.size >= Math.min(2, blendWords.length) && typeof onPracticeComplete === 'function') {
            onPracticeComplete({ understood: understoodWords.size });
          }
        } else {
          playBoop();
        }
        draw();
      });
    });
    container.querySelector('#plNextBlendBtn')?.addEventListener('click', () => {
      playPop();
      blendIdx = Math.min(blendWords.length - 1, blendIdx + 1);
      isSnapped = blendedWords.has(blendIdx);
      blendProgress = isSnapped ? 1 : 0;
      understandChoice = -1;
      activeStep = 'blend';
      draw();
    });
    container.querySelector('#plGoSentenceBtn')?.addEventListener('click', () => {
      playPop();
      activeStep = 'sentence';
      draw();
    });

    // Step 5 events (readSentence word-by-word highlighting!)
    container.querySelectorAll('[data-pl-sent]').forEach((b) => {
      b.addEventListener('click', () => {
        playPop();
        stopAudio();
        readingSentence = false;
        activeWordHighlight = -1;
        sentIdx = Number(b.dataset.plSent) || 0;
        draw();
      });
    });
    container.querySelector('#plReadSentenceBtn')?.addEventListener('click', async () => {
      const s = sentences[sentIdx];
      const wordEls = Array.from(container.querySelectorAll('[data-sent-word-idx]'));
      const btn = container.querySelector('#plReadSentenceBtn');
      if (readingSentence) {
        stopAudio();
        readingSentence = false;
        activeWordHighlight = -1;
        wordEls.forEach((el) => el.classList.remove('is-speaking'));
        if (btn) btn.textContent = '📖 اسمع الجملة كلمةً بكلمة 🔊';
        return;
      }
      readingSentence = true;
      if (btn) btn.textContent = '⏹️ إيقاف';
      await readSentence(s?.words || [], {
        examMode,
        gapMs: 140,
        onWord: (wi) => {
          activeWordHighlight = wi;
          wordEls.forEach((el) => {
            el.classList.toggle('is-speaking', Number(el.dataset.sentWordIdx) === wi);
          });
        }
      });
      readingSentence = false;
      activeWordHighlight = -1;
      if (btn && document.body.contains(btn)) {
        btn.textContent = '📖 اسمع الجملة كلمةً بكلمة 🔊';
      }
    });

    // Practice drawer toggles
    container.querySelectorAll('[data-pl-prac]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        const mode = btn.dataset.plPrac;
        openPractice = openPractice === mode ? '' : mode;
        draw();
      });
    });

    // Smart Ear coach & handlers
    if (openPractice === 'ear') {
      const earPlayBtn = container.querySelector('#plEarPlayBtn');
      if (earPlayBtn) showCoach('listen', earPlayBtn, { autoAudio: !examMode });

      container.querySelectorAll('[data-ear-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.earOpt);
          earChoice = idx;
          const shuffled = getShuffledEar(earIdx);
          const isOk = shuffled[idx]?.origIdx === earItems[earIdx].answerIndex;
          if (isOk) {
            playChime();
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
    }

    // Spelling Studio handlers
    if (openPractice === 'dictation' && dictItems.length) {
      container.querySelectorAll('[data-dlevel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playPop(); dictLevel = Number(btn.dataset.dlevel) || 1; resetDictWordState(); draw();
        });
      });

      const dw = dictItems[dictIdx];
      const blocks = Array.isArray(dw.phonemes) ? dw.phonemes : dw.word.split('');
      const shuffled = getShuffledDictBlocks(dictIdx);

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
          const mIdx = dw.missingIndex !== undefined ? Math.min(Math.max(0, Number(dw.missingIndex)), blocks.length - 1) : 0;
          const targetUnit = String(blocks[mIdx] ?? '');
          if (String(val).toLowerCase() === targetUnit.toLowerCase()) {
            dictStatus = 'ok';
            playChime();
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
        } else {
          dictStatus = 'bad';
          shakeError = true;
          playBoop();
          if (dw.audioKey) setTimeout(() => playAudioKey(dw.audioKey, { examMode }), 300);
          setTimeout(() => { shakeError = false; }, 500);
        }
        draw();
      });
      container.querySelector('#dictPrevBtn')?.addEventListener('click', () => {
        playPop(); dictIdx = Math.max(0, dictIdx - 1); resetDictWordState(); draw();
      });
      container.querySelector('#dictNextBtn')?.addEventListener('click', () => {
        playPop(); dictIdx = Math.min(dictItems.length - 1, dictIdx + 1); resetDictWordState(); draw();
      });
    }
  };

  draw();
}
