/**
 * معامل الرياضيات التفاعلية — مختبر البطل أناناس V9-A
 * جميع الأرقام الظاهرة بالأرقام العربية الهندية (٠-٩) إلزاميًا.
 * الوحدات:
 * 1. division   : توزيع العناصر بالتساوي + النموذج الشريطي
 * 2. placevalue : بيوت القيمة المكانية (آحاد، عشرات، مئات، ألوف)
 * 3. perimeter  : شبكة المحيط والمساحة بالنقر على المربعات
 * 4. clock      : ساعة تفاعلية بـ ٦٠ شرطة واضحة وأرقام العدّ بالخمسات الخارجية
 * 5. fractions  : شريط ودائرة الكسور بالتلوين بالنقر
 */
import { toAr, escHtml, renderSpeakBtn } from '../utils.js';
import { playPop, playChime, playBoop } from '../audio.js';

function renderDivisionLab(container, { lesson, activeExample, onComplete }) {
  const total = Math.min(24, Math.max(4, Number(activeExample?.total ?? lesson.defaultTotal ?? 12)));
  const groups = Math.min(6, Math.max(2, Number(activeExample?.groups ?? lesson.defaultGroups ?? 3)));
  let assigned = []; // array of group indices for each distributed item
  let completed = false;

  const draw = () => {
    const remaining = total - assigned.length;
    const perGroup = Math.floor(total / groups);
    const counts = Array(groups).fill(0);
    assigned.forEach((g) => { counts[g] += 1; });

    container.innerHTML = `
      <div class="lab-header">
        <h3>➗ معمل القسمة والتوزيع بالتساوي</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="array-equation">
        <div class="array-eq-main">${toAr(total)} ÷ ${toAr(groups)} = <span>${remaining === 0 && counts.every((c) => c === perGroup) ? toAr(perGroup) : '؟'}</span></div>
        <div class="array-eq-sub">وزّع <strong>${toAr(total)}</strong> حبّة أناناس بالتساوي على <strong>${toAr(groups)}</strong> سلال — الباقي للتوزيع: <strong>${toAr(remaining)}</strong></div>
      </div>

      <div class="text-center" style="margin:10px 0;">
        <button class="btn btn-gold btn-sm" type="button" id="divOneBtn" ${remaining === 0 ? 'disabled' : ''}>➕ وزّع حبة في الدور التالي</button>
        <button class="btn btn-blue btn-sm" type="button" id="divRoundBtn" ${remaining < groups ? 'disabled' : ''}>🎁 وزّع دورة كاملة (${toAr(groups)})</button>
        <button class="btn btn-outline btn-sm" type="button" id="divResetBtn">🔄 إعادة التوزيع</button>
      </div>

      <div class="div-baskets-grid">
        ${counts.map((cnt, gi) => `
          <div class="div-basket">
            <div class="div-basket-title">سلة ${toAr(gi + 1)} (${toAr(cnt)})</div>
            <div class="div-basket-items">${cnt ? '🍍'.repeat(cnt) : '<small style="color:#94a3b8;">فارغة</small>'}</div>
          </div>
        `).join('')}
      </div>

      ${remaining === 0 ? `
        <div class="quiz-feedback ok mt-10">
          🌟 ممتاز يا بطل! كل سلة فيها <strong>${toAr(perGroup)}</strong> حبات بالتساوي، إذن ${toAr(total)} ÷ ${toAr(groups)} = <strong>${toAr(perGroup)}</strong>.
        </div>
      ` : ''}
    `;

    container.querySelector('#divOneBtn')?.addEventListener('click', () => {
      if (assigned.length < total) {
        const nextGroup = assigned.length % groups;
        assigned.push(nextGroup);
        playPop();
        if (assigned.length === total && !completed) {
          completed = true;
          playChime();
          onComplete?.({ score: 100, starsEarned: 3 });
        }
        draw();
      }
    });
    container.querySelector('#divRoundBtn')?.addEventListener('click', () => {
      for (let i = 0; i < groups && assigned.length < total; i += 1) {
        assigned.push(assigned.length % groups);
      }
      playPop();
      if (assigned.length === total && !completed) {
        completed = true;
        playChime();
        onComplete?.({ score: 100, starsEarned: 3 });
      }
      draw();
    });
    container.querySelector('#divResetBtn')?.addEventListener('click', () => {
      assigned = [];
      playPop();
      draw();
    });
  };
  draw();
}

function renderPlaceValueLab(container, { lesson, activeExample, onComplete }) {
  const initVal = Number(activeExample?.value ?? lesson.defaultValue ?? 2345);
  let digits = [
    Math.floor(initVal / 1000) % 10,
    Math.floor(initVal / 100) % 10,
    Math.floor(initVal / 10) % 10,
    initVal % 10
  ];
  const houses = [
    { label: 'ألوف', color: '#7c3aed', bg: '#f3e8ff', mult: 1000, icon: '🏰' },
    { label: 'مئات', color: '#0284c7', bg: '#e0f2fe', mult: 100, icon: '🏠' },
    { label: 'عشرات', color: '#0f766e', bg: '#f0fdfa', mult: 10, icon: '🏡' },
    { label: 'آحاد', color: '#d97706', bg: '#fef3c7', mult: 1, icon: '⛺' }
  ];
  let moves = 0;

  const draw = () => {
    const val = digits[0] * 1000 + digits[1] * 100 + digits[2] * 10 + digits[3];
    const expanded = houses
      .map((h, i) => (digits[i] > 0 ? toAr(digits[i] * h.mult) : ''))
      .filter(Boolean)
      .join(' + ') || '٠';

    container.innerHTML = `
      <div class="lab-header">
        <h3>🏰 بيوت القيمة المكانية (حتى الألوف)</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="array-equation">
        <div class="array-eq-main" style="letter-spacing:2px;">${toAr(val)}</div>
        <div class="array-eq-sub">الصيغة الممتدة: <strong>${expanded}</strong></div>
      </div>

      <div class="pv-houses-grid">
        ${houses.map((h, i) => `
          <div class="pv-house" style="background:${h.bg}; border-color:${h.color};">
            <div class="pv-house-title" style="color:${h.color};">${h.icon} ${h.label}</div>
            <div class="pv-house-val" style="color:${h.color};">${toAr(digits[i])}</div>
            <div class="pv-house-part">${toAr(digits[i] * h.mult)}</div>
            <div class="stepper-row">
              <button class="stepper-btn" type="button" data-pv-dec="${i}" aria-label="تقليل ${h.label}">−</button>
              <button class="stepper-btn" type="button" data-pv-inc="${i}" aria-label="زيادة ${h.label}">+</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelectorAll('[data-pv-inc]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.pvInc);
        digits[i] = (digits[i] + 1) % 10;
        moves += 1;
        playPop();
        if (moves === 3) {
          playChime();
          onComplete?.({ score: 100, starsEarned: 3 });
        }
        draw();
      });
    });
    container.querySelectorAll('[data-pv-dec]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.pvDec);
        digits[i] = (digits[i] + 9) % 10;
        moves += 1;
        playPop();
        draw();
      });
    });
  };
  draw();
}

function renderPerimeterLab(container, { lesson, activeExample, onComplete }) {
  const rows = 5;
  const cols = 6;
  const initR = Math.min(rows, Math.max(1, Number(activeExample?.rows ?? 2)));
  const initC = Math.min(cols, Math.max(1, Number(activeExample?.cols ?? 3)));
  let active = new Set();
  for (let r = 0; r < initR; r += 1) {
    for (let c = 0; c < initC; c += 1) active.add(`${r}-${c}`);
  }
  let toggled = 0;

  const computeStats = () => {
    const area = active.size;
    let perimeter = 0;
    active.forEach((key) => {
      const [r, c] = key.split('-').map(Number);
      if (!active.has(`${r - 1}-${c}`)) perimeter += 1;
      if (!active.has(`${r + 1}-${c}`)) perimeter += 1;
      if (!active.has(`${r}-${c - 1}`)) perimeter += 1;
      if (!active.has(`${r}-${c + 1}`)) perimeter += 1;
    });
    return { area, perimeter };
  };

  const draw = () => {
    const { area, perimeter } = computeStats();
    container.innerHTML = `
      <div class="lab-header">
        <h3>📐 شبكة المحيط والمساحة بالنقر</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="metrics-grid" style="margin-top:0;">
        <div class="metric-card" style="background:#fef3c7; border-color:#f59e0b;">
          <div class="metric-val" style="color:#b45309;">${toAr(perimeter)}</div>
          <div class="metric-lbl">المحيط (السور الخارجي)</div>
        </div>
        <div class="metric-card" style="background:#dcfce7; border-color:#22c55e;">
          <div class="metric-val" style="color:#15803d;">${toAr(area)}</div>
          <div class="metric-lbl">المساحة (عدد المربعات)</div>
        </div>
      </div>
      <p style="font-size:0.86rem; font-weight:800; color:#475569; text-align:center; margin:4px 0 10px;">
        اضغط على المربعات لبناء شكل جديد ولاحظ الفرق بين <strong>السور (المحيط)</strong> و<strong>الداخل (المساحة)</strong>!
      </p>
      <div class="perim-grid" style="grid-template-columns: repeat(${cols}, minmax(36px, 46px));">
        ${Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => {
            const k = `${r}-${c}`;
            const on = active.has(k);
            return `<button class="perim-cell ${on ? 'is-on' : ''}" type="button" data-cell="${k}" aria-label="مربع ${toAr(r + 1)} ${toAr(c + 1)}">${on ? '■' : ''}</button>`;
          }).join('')
        ).join('')}
      </div>
      <div class="text-center mt-10">
        <button class="btn btn-outline btn-sm" type="button" id="perimClearBtn">🧹 مسح الشبكة</button>
      </div>
    `;

    container.querySelectorAll('[data-cell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.cell;
        if (active.has(k)) active.delete(k);
        else active.add(k);
        toggled += 1;
        playPop();
        if (toggled === 3) {
          playChime();
          onComplete?.({ score: 100, starsEarned: 3 });
        }
        draw();
      });
    });
    container.querySelector('#perimClearBtn')?.addEventListener('click', () => {
      active.clear();
      playPop();
      draw();
    });
  };
  draw();
}

function buildClock60Svg(hour, minute) {
  const cx = 140;
  const cy = 140;
  const rFace = 104;
  let marks = '';
  let fives = '';
  let nums = '';

  // Exactly 60 tick marks (major every 5, 4 minor ticks between every two numbers)
  for (let i = 0; i < 60; i += 1) {
    const angle = (i * 6 - 90) * (Math.PI / 180);
    const isMajor = i % 5 === 0;
    const rOuter = rFace - 2;
    const rInner = isMajor ? rFace - 14 : rFace - 8;
    const x1 = cx + rOuter * Math.cos(angle);
    const y1 = cy + rOuter * Math.sin(angle);
    const x2 = cx + rInner * Math.cos(angle);
    const y2 = cy + rInner * Math.sin(angle);
    marks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isMajor ? '#0f172a' : '#64748b'}" stroke-width="${isMajor ? 3 : 1.4}" stroke-linecap="round" />`;

    if (isMajor) {
      const fiveVal = i === 0 ? 60 : i;
      const rFive = rFace + 18;
      const fx = cx + rFive * Math.cos(angle);
      const fy = cy + rFive * Math.sin(angle) + 4;
      fives += `<text x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="900" fill="#0284c7">${toAr(fiveVal)}</text>`;

      const hrVal = i === 0 ? 12 : i / 5;
      const rNum = rFace - 26;
      const nx = cx + rNum * Math.cos(angle);
      const ny = cy + rNum * Math.sin(angle) + 5;
      nums += `<text x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" text-anchor="middle" font-size="15" font-weight="900" fill="#0f766e">${toAr(hrVal)}</text>`;
    }
  }

  const minAngle = (minute * 6 - 90) * (Math.PI / 180);
  const hrAngle = (((hour % 12) + minute / 60) * 30 - 90) * (Math.PI / 180);
  const hx = cx + 52 * Math.cos(hrAngle);
  const hy = cy + 52 * Math.sin(hrAngle);
  const mx = cx + 76 * Math.cos(minAngle);
  const my = cy + 76 * Math.sin(minAngle);

  return `
    <svg class="clock60-svg" viewBox="0 0 280 280" role="img" aria-label="ساعة تفاعلية بـ ٦٠ شرطة وأرقام الخمسات">
      <circle cx="${cx}" cy="${cy}" r="${rFace + 28}" fill="#f0f9ff" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="4 4" />
      <circle cx="${cx}" cy="${cy}" r="${rFace}" fill="#ffffff" stroke="#0f766e" stroke-width="5" />
      ${fives}
      ${marks}
      ${nums}
      <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#b45309" stroke-width="7" stroke-linecap="round" />
      <line x1="${cx}" y1="${cy}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="#0284c7" stroke-width="4.5" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="6" fill="#0f172a" />
    </svg>
  `;
}

function renderClockLab(container, { lesson, activeExample, onComplete }) {
  let hour = Number(activeExample?.hour ?? 3);
  let minute = Number(activeExample?.minute ?? 15);
  const targetHour = Number(activeExample?.targetHour ?? 4);
  const targetMin = Number(activeExample?.targetMin ?? 25);

  const fmtTime = (h, m) => `${toAr(h)}:${toAr(String(m).padStart(2, '0'))}`;

  const draw = () => {
    container.innerHTML = `
      <div class="lab-header">
        <h3>⏰ ساعة الـ ٦٠ شرطة والعدّ بالخمسات</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="array-equation">
        <div class="array-eq-main" dir="ltr">${fmtTime(hour, minute)}</div>
        <div class="array-eq-sub">
          <span style="color:#b45309;">عقرب الساعات (القصير): <strong>${toAr(hour)}</strong></span> •
          <span style="color:#0284c7;">عقرب الدقائق (الطويل): <strong>${toAr(minute)}</strong></span>
        </div>
      </div>

      <div class="text-center">${buildClock60Svg(hour, minute)}</div>

      <div class="clock-controls">
        <button class="btn btn-outline btn-sm" type="button" id="clkHrMinus">−١ ساعة</button>
        <button class="btn btn-gold btn-sm" type="button" id="clkHrPlus">+١ ساعة</button>
        <button class="btn btn-outline btn-sm" type="button" id="clkMin1">+١ دقيقة</button>
        <button class="btn btn-blue btn-sm" type="button" id="clkMin5">+٥ دقائق</button>
        <button class="btn btn-purple btn-sm" type="button" id="clkMin15">+١٥ دقيقة</button>
      </div>

      <div class="array-challenge-box">
        <div style="font-weight:900; color:#166534;">
          🎯 تحدّي الضبط: اضبط الساعة على <strong>${fmtTime(targetHour, targetMin)}</strong>!
        </div>
        <button class="btn btn-green btn-sm mt-10" type="button" id="clkCheckBtn">✅ تحقّق من الساعة</button>
        <div id="clkMsg" style="margin-top:8px; font-weight:800;"></div>
      </div>
    `;

    const stepMin = (delta) => {
      let total = minute + delta;
      while (total >= 60) { total -= 60; hour = hour >= 12 ? 1 : hour + 1; }
      while (total < 0) { total += 60; hour = hour <= 1 ? 12 : hour - 1; }
      minute = total;
      playPop();
      draw();
    };

    container.querySelector('#clkHrMinus')?.addEventListener('click', () => {
      hour = hour <= 1 ? 12 : hour - 1; playPop(); draw();
    });
    container.querySelector('#clkHrPlus')?.addEventListener('click', () => {
      hour = hour >= 12 ? 1 : hour + 1; playPop(); draw();
    });
    container.querySelector('#clkMin1')?.addEventListener('click', () => stepMin(1));
    container.querySelector('#clkMin5')?.addEventListener('click', () => stepMin(5));
    container.querySelector('#clkMin15')?.addEventListener('click', () => stepMin(15));

    container.querySelector('#clkCheckBtn')?.addEventListener('click', () => {
      const msg = container.querySelector('#clkMsg');
      if (hour === targetHour && minute === targetMin) {
        playChime();
        msg.innerHTML = `<span style="color:#166534;">🌟 برافو يا بطل! الساعة الآن ${fmtTime(targetHour, targetMin)} بالضبط!</span>`;
        onComplete?.({ score: 100, starsEarned: 3 });
      } else {
        playBoop();
        msg.innerHTML = `<span style="color:#9a3412;">💪 جرّب مرة أخرى! اتبع أرقام الخمسات الزرقاء بالخارج.</span>`;
      }
    });
  };
  draw();
}

function renderFractionsLab(container, { lesson, activeExample, onComplete }) {
  let denom = Math.min(8, Math.max(2, Number(activeExample?.denom ?? 4)));
  let shaded = new Set([0]);
  let checks = 0;

  const draw = () => {
    const num = shaded.size;
    container.innerHTML = `
      <div class="lab-header">
        <h3>🍕 معمل الكسور التفاعلي</h3>
        ${lesson.audioKeys?.labHint ? renderSpeakBtn(lesson.audioKeys.labHint, 'اسمع شرح المعمل') : ''}
      </div>
      <div class="array-equation">
        <div class="array-eq-main">
          <span class="frac-display">
            <span class="frac-top">${toAr(num)}</span>
            <span class="frac-bar"></span>
            <span class="frac-bot">${toAr(denom)}</span>
          </span>
        </div>
        <div class="array-eq-sub">لوّنت <strong>${toAr(num)}</strong> أجزاء من <strong>${toAr(denom)}</strong> أجزاء متساوية</div>
      </div>

      <div class="clock-controls" style="margin-bottom:12px;">
        ${[2, 3, 4, 6, 8].map((d) => `
          <button class="btn btn-sm ${denom === d ? 'btn-primary' : 'btn-outline'}" type="button" data-frac-d="${d}">مقام ${toAr(d)}</button>
        `).join('')}
      </div>

      <div class="frac-strip">
        ${Array.from({ length: denom }).map((_, i) => {
          const on = shaded.has(i);
          return `<button class="frac-slice ${on ? 'is-on' : ''}" type="button" data-frac-i="${i}">1/${toAr(denom)}</button>`;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-frac-d]').forEach((b) => {
      b.addEventListener('click', () => {
        denom = Number(b.dataset.fracD);
        shaded = new Set([0]);
        playPop();
        draw();
      });
    });
    container.querySelectorAll('[data-frac-i]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.fracI);
        if (shaded.has(i)) shaded.delete(i);
        else shaded.add(i);
        checks += 1;
        playPop();
        if (checks === 3) {
          playChime();
          onComplete?.({ score: 100, starsEarned: 3 });
        }
        draw();
      });
    });
  };
  draw();
}

export function renderMathInteractiveLab(container, ctx) {
  const type = ctx.lesson?.labType;
  if (type === 'division') return renderDivisionLab(container, ctx);
  if (type === 'placevalue') return renderPlaceValueLab(container, ctx);
  if (type === 'perimeter') return renderPerimeterLab(container, ctx);
  if (type === 'clock') return renderClockLab(container, ctx);
  if (type === 'fractions') return renderFractionsLab(container, ctx);
}
