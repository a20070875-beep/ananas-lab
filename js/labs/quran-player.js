/**
 * مشغّل «المصحف المعلّم» التفاعلي — مختبر البطل أناناس V9-C3
 * - يعيد استخدام عنصر <audio> واحد مشترك للتوافق الكامل مع iPhone (iOS Safari).
 * - يستدعي stopAudio() قبل تشغيل التلاوة لمنع التداخل مع أي صوت آخر.
 * - يوقف التلاوة ويلغي جميع المؤقتات فورًا عند مغادرة الدرس (hashchange).
 * - يدعم الشيخ الحصري (المعلّم) والشيخ المنشاوي، النقر على أي آية، التكرار (١×|٣×|٥×|∞)،
 *   تحديد مقطع للحفظ (من آية ... إلى آية ...)، ووقفة الترديد خلف الشيخ.
 */
import { toAr, escHtml } from '../utils.js';
import { playPop, stopAudio } from '../audio.js';

const RECITERS = [
  { id: 'husary', label: '🎙️ الشيخ الحصري (المعلّم)' },
  { id: 'minshawi', label: '🎙️ الشيخ المنشاوي' }
];

let sharedQuranAudio = null;
let activeCleanup = null;

function getSharedQuranAudio() {
  if (!sharedQuranAudio) {
    sharedQuranAudio = new Audio();
    sharedQuranAudio.preload = 'auto';
  }
  return sharedQuranAudio;
}

export function stopQuranPlayer() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
}

function pad3(n) {
  return String(Number(n) || 0).padStart(3, '0');
}

function audioSrc(reciter, surahNum, ayahNum) {
  return `audio/quran/${reciter}/${pad3(surahNum)}_${pad3(ayahNum)}.mp3?v=9c3`;
}

export function renderQuranPlayer(container, lesson) {
  stopQuranPlayer();
  const quran = lesson?.quran;
  if (!quran || !Array.isArray(quran.ayahs) || !quran.ayahs.length) {
    container.innerHTML = '';
    return;
  }

  const surahNum = Number(quran.surahNumber);
  const ayahs = quran.ayahs;
  const maxAyah = ayahs.length;
  const basmalah = quran.basmalah || 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';

  let reciter = 'husary';
  let isPlaying = false;
  let currentAyah = 0; // 0 = basmalah, 1..maxAyah = ayah number
  let repeatPerAyah = 1; // 1 | 3 | 5 | 0 (infinity)
  let repeatDone = 0;
  let rangeStart = 1;
  let rangeEnd = maxAyah;
  let repeatRange = false;
  let echoPause = false;
  let echoActive = false;
  let echoTimer = null;
  let echoCountdown = 0;
  let echoInterval = null;
  let playToken = 0;
  let destroyed = false;

  const clearTimers = () => {
    if (echoTimer) { clearTimeout(echoTimer); echoTimer = null; }
    if (echoInterval) { clearInterval(echoInterval); echoInterval = null; }
    echoActive = false;
    echoCountdown = 0;
  };

  const stopPlayback = (updateUi = true) => {
    playToken += 1;
    clearTimers();
    isPlaying = false;
    const p = getSharedQuranAudio();
    try {
      p.onended = null;
      p.onerror = null;
      p.pause();
      p.currentTime = 0;
    } catch { /* ignore */ }
    if (updateUi && !destroyed) syncHighlight();
  };

  const onHashLeave = () => {
    destroyed = true;
    stopPlayback(false);
    window.removeEventListener('hashchange', onHashLeave);
  };
  window.addEventListener('hashchange', onHashLeave);
  activeCleanup = () => {
    destroyed = true;
    stopPlayback(false);
    window.removeEventListener('hashchange', onHashLeave);
  };

  const syncHighlight = () => {
    const playBtn = container.querySelector('#qpPlayPauseBtn');
    if (playBtn) playBtn.innerHTML = isPlaying ? '⏸️ إيقاف مؤقت' : '▶️ تشغيل التلاوة';

    const statusBadge = container.querySelector('#qpStatusBadge');
    if (statusBadge) {
      if (echoActive) {
        statusBadge.hidden = false;
        statusBadge.className = 'qp-status-badge is-echo';
        statusBadge.textContent = `🗣️ ردّد الآن يا بطل (${toAr(echoCountdown)} ث)`;
      } else if (isPlaying) {
        statusBadge.hidden = false;
        statusBadge.className = 'qp-status-badge is-playing';
        const label = currentAyah === 0 ? 'البسملة' : `الآية ﴿${toAr(currentAyah)}﴾`;
        const repLabel = repeatPerAyah === 0 ? 'تكرار مستمر ∞' : (repeatPerAyah > 1 ? `مرة ${toAr(repeatDone + 1)}/${toAr(repeatPerAyah)}` : '');
        statusBadge.textContent = `🎧 يتلو الآن: ${label}${repLabel ? ` • ${repLabel}` : ''}`;
      } else {
        statusBadge.hidden = true;
      }
    }

    container.querySelectorAll('[data-ayah-num]').forEach((el) => {
      const num = Number(el.dataset.ayahNum);
      const isCur = num === currentAyah && (isPlaying || echoActive);
      const inRange = num >= rangeStart && num <= rangeEnd;
      el.classList.toggle('is-active', isCur);
      el.classList.toggle('is-in-range', inRange && (rangeStart > 1 || rangeEnd < maxAyah));
    });
  };

  const scrollToCurrent = () => {
    const el = container.querySelector(`[data-ayah-num="${currentAyah}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const scheduleNextStep = (finishedAyahNum, clipDurationSec, myToken) => {
    if (destroyed || myToken !== playToken) return;

    const proceed = () => {
      if (destroyed || myToken !== playToken) return;
      clearTimers();
      // Basmalah always plays once before moving to rangeStart
      if (finishedAyahNum === 0) {
        repeatDone = 0;
        playSingle(rangeStart, myToken);
        return;
      }
      // Repeat single ayah if configured
      if (repeatPerAyah === 0) {
        repeatDone += 1;
        playSingle(finishedAyahNum, myToken);
        return;
      }
      if (repeatDone + 1 < repeatPerAyah) {
        repeatDone += 1;
        playSingle(finishedAyahNum, myToken);
        return;
      }
      // Move to next ayah in selected memorization range
      repeatDone = 0;
      if (finishedAyahNum < rangeEnd) {
        playSingle(finishedAyahNum + 1, myToken);
      } else if (repeatRange) {
        playSingle(rangeStart, myToken);
      } else {
        isPlaying = false;
        syncHighlight();
      }
    };

    if (echoPause) {
      const pauseSec = Math.max(3, Math.ceil(clipDurationSec || 3));
      echoActive = true;
      echoCountdown = pauseSec;
      syncHighlight();
      echoInterval = setInterval(() => {
        if (destroyed || myToken !== playToken) { clearTimers(); return; }
        echoCountdown = Math.max(0, echoCountdown - 1);
        syncHighlight();
      }, 1000);
      echoTimer = setTimeout(proceed, pauseSec * 1000);
    } else {
      echoTimer = setTimeout(proceed, 180);
    }
  };

  const playSingle = (ayahNum, myToken) => {
    if (destroyed || myToken !== playToken) return;
    stopAudio();
    clearTimers();
    currentAyah = ayahNum;
    isPlaying = true;
    const p = getSharedQuranAudio();
    const sNum = ayahNum === 0 ? 1 : surahNum;
    const aNum = ayahNum === 0 ? 1 : ayahNum;
    p.src = audioSrc(reciter, sNum, aNum);
    p.currentTime = 0;

    p.onended = () => {
      if (destroyed || myToken !== playToken) return;
      const dur = Number.isFinite(p.duration) && p.duration > 0 ? p.duration : 3;
      scheduleNextStep(ayahNum, dur, myToken);
    };
    p.onerror = () => {
      if (destroyed || myToken !== playToken) return;
      isPlaying = false;
      syncHighlight();
    };

    syncHighlight();
    scrollToCurrent();
    const pr = p.play();
    if (pr && typeof pr.catch === 'function') {
      pr.catch(() => {
        if (destroyed || myToken !== playToken) return;
        isPlaying = false;
        syncHighlight();
      });
    }
  };

  const startFromAyah = (ayahNum, fromUser = true) => {
    if (fromUser) playPop();
    playToken += 1;
    repeatDone = 0;
    const myToken = playToken;
    playSingle(ayahNum, myToken);
  };

  const draw = () => {
    const rangeOpts = ayahs.map((a) => `<option value="${a.number}">آية ${toAr(a.number)}</option>`).join('');
    const vocabHtml = Array.isArray(quran.vocabulary) && quran.vocabulary.length ? `
      <div class="qp-vocab-box">
        <h4>💡 معاني كلمات السورة</h4>
        <div class="qp-vocab-grid">
          ${quran.vocabulary.map((v) => `
            <div class="qp-vocab-item">
              <strong>${escHtml(v.word)}</strong>
              <span>${escHtml(v.meaning)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    container.innerHTML = `
      <section class="card quran-card qp-wrapper" dir="rtl">
        <div class="qp-head">
          <h3>📖 المصحف المعلّم — ${escHtml(quran.surahName || lesson.childTitle)}</h3>
          <span class="qp-meta">${toAr(maxAyah)} آية • اضغط على أي آية للاستماع إليها</span>
        </div>

        <div class="qp-reciters" role="group" aria-label="اختيار القارئ">
          ${RECITERS.map((r) => `
            <button type="button" class="btn btn-sm ${reciter === r.id ? 'btn-primary' : 'btn-outline'} qp-reciter-btn" data-reciter="${r.id}">
              ${escHtml(r.label)}
            </button>
          `).join('')}
        </div>

        <div class="qp-controls">
          <button type="button" class="btn btn-gold btn-sm" id="qpPlayPauseBtn">▶️ تشغيل التلاوة</button>
          <button type="button" class="btn btn-outline btn-sm" id="qpStopBtn">⏹️ إيقاف</button>
          <button type="button" class="btn btn-sm ${echoPause ? 'btn-green' : 'btn-outline'}" id="qpEchoToggleBtn" aria-pressed="${echoPause}">
            🗣️ وقفة للترديد خلف الشيخ: ${echoPause ? 'مفعّلة' : 'مغلقة'}
          </button>
        </div>

        <div class="qp-repeat-row">
          <span class="qp-lbl">تكرار الآية:</span>
          ${[
            { val: 1, lbl: '١×' },
            { val: 3, lbl: '٣×' },
            { val: 5, lbl: '٥×' },
            { val: 0, lbl: 'مستمر ∞' }
          ].map((o) => `
            <button type="button" class="qp-chip ${repeatPerAyah === o.val ? 'active' : ''}" data-rep-val="${o.val}">${o.lbl}</button>
          `).join('')}
        </div>

        <div class="qp-range-row">
          <label>مقطع الحفظ: من
            <select id="qpRangeStart" aria-label="من آية">${rangeOpts}</select>
          </label>
          <label>إلى
            <select id="qpRangeEnd" aria-label="إلى آية">${rangeOpts}</select>
          </label>
          <label class="qp-range-loop">
            <input type="checkbox" id="qpRepeatRangeChk" ${repeatRange ? 'checked' : ''} />
            <span>تكرار المقطع</span>
          </label>
        </div>

        <div class="qp-status-badge" id="qpStatusBadge" hidden aria-live="polite"></div>

        <div class="qp-mushaf" id="qpMushaf" lang="ar">
          <button type="button" class="qp-basmalah" data-ayah-num="0" title="اضغط لسماع البسملة">
            ${escHtml(basmalah)}
          </button>
          <div class="qp-ayahs-flow">
            ${ayahs.map((a) => `
              <span class="qp-ayah" role="button" tabindex="0" data-ayah-num="${a.number}" aria-label="الآية ${toAr(a.number)}">
                ${escHtml(a.text)} <span class="qp-ayah-mark">﴿${toAr(a.number)}﴾</span>
              </span>
            `).join(' ')}
          </div>
        </div>

        ${vocabHtml}
      </section>
    `;

    const selStart = container.querySelector('#qpRangeStart');
    const selEnd = container.querySelector('#qpRangeEnd');
    if (selStart) selStart.value = String(rangeStart);
    if (selEnd) selEnd.value = String(rangeEnd);

    container.querySelectorAll('[data-reciter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playPop();
        const nextRec = btn.dataset.reciter;
        if (nextRec === reciter) return;
        const wasPlaying = isPlaying || echoActive;
        const cur = currentAyah;
        reciter = nextRec;
        container.querySelectorAll('[data-reciter]').forEach((b) => {
          b.classList.toggle('btn-primary', b.dataset.reciter === reciter);
          b.classList.toggle('btn-outline', b.dataset.reciter !== reciter);
        });
        if (wasPlaying) startFromAyah(cur, false);
      });
    });

    container.querySelector('#qpPlayPauseBtn')?.addEventListener('click', () => {
      if (isPlaying || echoActive) {
        playPop();
        stopPlayback(true);
      } else {
        const startAt = currentAyah >= rangeStart && currentAyah <= rangeEnd ? currentAyah : 0;
        startFromAyah(startAt, true);
      }
    });

    container.querySelector('#qpStopBtn')?.addEventListener('click', () => {
      playPop();
      currentAyah = 0;
      repeatDone = 0;
      stopPlayback(true);
    });

    container.querySelector('#qpEchoToggleBtn')?.addEventListener('click', (e) => {
      playPop();
      echoPause = !echoPause;
      const b = e.currentTarget;
      b.classList.toggle('btn-green', echoPause);
      b.classList.toggle('btn-outline', !echoPause);
      b.setAttribute('aria-pressed', String(echoPause));
      b.textContent = `🗣️ وقفة للترديد خلف الشيخ: ${echoPause ? 'مفعّلة' : 'مغلقة'}`;
      if (!echoPause && echoActive) {
        clearTimers();
        syncHighlight();
      }
    });

    container.querySelectorAll('[data-rep-val]').forEach((chip) => {
      chip.addEventListener('click', () => {
        playPop();
        repeatPerAyah = Number(chip.dataset.repVal);
        repeatDone = 0;
        container.querySelectorAll('[data-rep-val]').forEach((c) => c.classList.toggle('active', c === chip));
        syncHighlight();
      });
    });

    selStart?.addEventListener('change', () => {
      rangeStart = Number(selStart.value) || 1;
      if (rangeEnd < rangeStart) { rangeEnd = rangeStart; if (selEnd) selEnd.value = String(rangeEnd); }
      syncHighlight();
    });
    selEnd?.addEventListener('change', () => {
      rangeEnd = Number(selEnd.value) || maxAyah;
      if (rangeEnd < rangeStart) { rangeStart = rangeEnd; if (selStart) selStart.value = String(rangeStart); }
      syncHighlight();
    });
    container.querySelector('#qpRepeatRangeChk')?.addEventListener('change', (e) => {
      repeatRange = Boolean(e.target.checked);
    });

    container.querySelectorAll('[data-ayah-num]').forEach((el) => {
      const trigger = () => {
        const num = Number(el.dataset.ayahNum);
        startFromAyah(num, true);
      };
      el.addEventListener('click', trigger);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });
    });

    syncHighlight();
  };

  draw();
}
