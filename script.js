/* ==========================================================================
   DevrəLab — script.js
   1) Dark mode toggle (persisted in localStorage)
   2) Ohm's Law calculator (any 2 of V/I/R/P known -> compute the other 2)
   3) LED resistor calculator
   ========================================================================== */

/* ---------------------------------------------------------------------- */
/* 1) DARK MODE TOGGLE                                                     */
/* ---------------------------------------------------------------------- */
(function initTheme() {
  const root = document.documentElement;
  const toggleBtn = document.getElementById('theme-toggle');
  const sunIcon = document.getElementById('icon-sun');
  const moonIcon = document.getElementById('icon-moon');

  // Preference order: saved choice -> OS preference -> light default
  const saved = localStorage.getItem('devrelab-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const startDark = saved ? saved === 'dark' : prefersDark;

  applyTheme(startDark);

  toggleBtn.addEventListener('click', () => {
    const isDark = root.classList.contains('dark');
    applyTheme(!isDark);
    localStorage.setItem('devrelab-theme', !isDark ? 'dark' : 'light');
  });

  function applyTheme(dark) {
    root.classList.toggle('dark', dark);
    sunIcon.classList.toggle('hidden', !dark);
    moonIcon.classList.toggle('hidden', dark);
  }
})();

/* ---------------------------------------------------------------------- */
/* 2) OHM'S LAW CALCULATOR                                                 */
/*    V = I × R      P = V × I      (all other forms derived from these)  */
/* ---------------------------------------------------------------------- */
(function initOhmCalculator() {
  const fields = {
    v: document.getElementById('ohm-v'),
    i: document.getElementById('ohm-i'),
    r: document.getElementById('ohm-r'),
    p: document.getElementById('ohm-p'),
  };
  const outputs = {
    v: document.getElementById('out-v'),
    i: document.getElementById('out-i'),
    r: document.getElementById('out-r'),
    p: document.getElementById('out-p'),
  };
  const units = { v: 'V', i: 'A', r: 'Ω', p: 'W' };
  const statusEl = document.getElementById('ohm-status');
  const resetBtn = document.getElementById('ohm-reset');

  // Tracks which two fields the user has most recently typed valid numbers into.
  // Only the last two are treated as "known" — this lets the user freely
  // change their mind about which pair drives the calculation.
  let knownOrder = [];

  Object.keys(fields).forEach((key) => {
    fields[key].addEventListener('input', () => handleInput(key));
  });

  resetBtn.addEventListener('click', () => {
    Object.values(fields).forEach((el) => (el.value = ''));
    knownOrder = [];
    Object.keys(outputs).forEach((k) => resetOutput(k));
    setActiveFieldStyles();
    statusEl.textContent = 'İki dəyər daxil et...';
  });

  function handleInput(key) {
    const value = parseFloat(fields[key].value);
    const hasValue = fields[key].value !== '' && !isNaN(value);

    if (hasValue) {
      // Move this field to the front of the "known" order, cap at 2
      knownOrder = [key, ...knownOrder.filter((k) => k !== key)].slice(0, 2);
    } else {
      knownOrder = knownOrder.filter((k) => k !== key);
    }

    setActiveFieldStyles();
    tryCalculate();
  }

  function tryCalculate() {
    if (knownOrder.length < 2) {
      statusEl.textContent = 'İki dəyər daxil et...';
      Object.keys(outputs).forEach((k) => {
        if (!knownOrder.includes(k)) resetOutput(k);
      });
      return;
    }

    const [a, b] = knownOrder;
    const va = parseFloat(fields[a].value);
    const vb = parseFloat(fields[b].value);

    const known = { [a]: va, [b]: vb };
    const result = solve(known);

    if (!result) {
      statusEl.textContent = 'Bu kombinasiya üçün hesablama mümkün deyil (məs. sıfıra bölmə).';
      return;
    }

    statusEl.textContent = `Hesablandı: ${a.toUpperCase()} və ${b.toUpperCase()} əsasında`;

    Object.keys(outputs).forEach((k) => {
      if (k === a || k === b) {
        // Show the user's own input in the readout too, for consistency
        outputs[k].textContent = `${formatNumber(known[k])} ${units[k]}`;
      } else if (result[k] !== undefined && isFinite(result[k])) {
        outputs[k].textContent = `${formatNumber(result[k])} ${units[k]}`;
      } else {
        resetOutput(k);
      }
    });
  }

  // Given exactly two known values among {v, i, r, p}, return the other two.
  function solve(known) {
    const keys = Object.keys(known).sort().join('');
    const { v, i, r, p } = known;

    try {
      switch (keys) {
        case 'iv': // V, I known
          return { r: v / i, p: v * i };
        case 'rv': // V, R known
          return { i: v / r, p: (v * v) / r };
        case 'pv': // V, P known
          return { i: p / v, r: (v * v) / p };
        case 'ir': // I, R known
          return { v: i * r, p: i * i * r };
        case 'ip': // I, P known
          return { v: p / i, r: p / (i * i) };
        case 'pr': // R, P known
          return { v: Math.sqrt(p * r), i: Math.sqrt(p / r) };
        default:
          return null;
      }
    } catch (e) {
      return null;
    }
  }

  function resetOutput(key) {
    outputs[key].textContent = `— ${units[key]}`;
  }

  function setActiveFieldStyles() {
    Object.keys(fields).forEach((k) => {
      fields[k].classList.toggle('field-active', knownOrder.includes(k));
    });
  }

  function formatNumber(n) {
    if (!isFinite(n)) return '—';
    // Trim to 4 significant-ish decimals without trailing zeros
    const rounded = Math.round(n * 10000) / 10000;
    return rounded.toString();
  }
})();

/* ---------------------------------------------------------------------- */
/* 3) LED RESISTOR CALCULATOR                                              */
/*    R = (Vsource − Vled) / Iled                                         */
/* ---------------------------------------------------------------------- */
(function initLedCalculator() {
  const vsInput = document.getElementById('led-vs');
  const vfInput = document.getElementById('led-vf');
  const ifInput = document.getElementById('led-if');

  const outR = document.getElementById('led-out-r');
  const outStd = document.getElementById('led-out-std');
  const outP = document.getElementById('led-out-p');
  const outRating = document.getElementById('led-out-rating');
  const statusEl = document.getElementById('led-status');
  const resetBtn = document.getElementById('led-reset');

  // Common E12-series resistor values (one decade); scaled up/down as needed
  const E12_BASE = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  // Standard resistor power ratings available to hobbyists (in watts)
  const STANDARD_WATTAGES = [0.125, 0.25, 0.5, 1, 2];

  [vsInput, vfInput, ifInput].forEach((el) => el.addEventListener('input', calculate));

  resetBtn.addEventListener('click', () => {
    [vsInput, vfInput, ifInput].forEach((el) => (el.value = ''));
    outR.textContent = '— Ω';
    outStd.textContent = 'ən yaxın standart: —';
    outP.textContent = '— W';
    outRating.textContent = '—';
    statusEl.textContent = 'Bütün sahələri doldur.';
  });

  function calculate() {
    const vs = parseFloat(vsInput.value);
    const vf = parseFloat(vfInput.value);
    const ifMa = parseFloat(ifInput.value);

    const complete = [vs, vf, ifMa].every((n) => !isNaN(n));
    if (!complete) {
      statusEl.textContent = 'Bütün sahələri doldur.';
      return;
    }

    if (vs <= vf) {
      statusEl.textContent = 'Xəta: mənbə gərginliyi LED gərginliyindən böyük olmalıdır.';
      outR.textContent = '— Ω';
      outStd.textContent = 'ən yaxın standart: —';
      outP.textContent = '— W';
      outRating.textContent = '—';
      return;
    }
    if (ifMa <= 0) {
      statusEl.textContent = 'Xəta: cərəyan sıfırdan böyük olmalıdır.';
      return;
    }

    const ifAmps = ifMa / 1000;
    const rExact = (vs - vf) / ifAmps;          // Ohm's law
    const pExact = (vs - vf) * ifAmps;           // power dissipated in resistor

    const rStandard = nearestStandardResistor(rExact);
    const wattageRec = recommendedWattage(pExact);

    statusEl.textContent = 'Hesablandı.';
    outR.textContent = `${formatNumber(rExact)} Ω`;
    outStd.textContent = `ən yaxın standart: ${formatResistor(rStandard)}`;
    outP.textContent = `${formatNumber(pExact)} W`;
    outRating.textContent = `${wattageRec} W rezistor`;
  }

  // Rounds up to the nearest common E12-series resistor value (never rounds down —
  // a slightly higher resistance is safe for the LED, a lower one is not).
  function nearestStandardResistor(target) {
    if (target <= 0) return 0;
    const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
    for (const decade of [magnitude, magnitude * 10]) {
      for (const base of E12_BASE) {
        const candidate = base * decade;
        if (candidate >= target * 0.999) return candidate;
      }
    }
    return target;
  }

  // Picks the smallest standard wattage rating that's safely above the
  // calculated dissipation, with a ~2x safety margin as is common practice.
  function recommendedWattage(pExact) {
    const withMargin = pExact * 2;
    return STANDARD_WATTAGES.find((w) => w >= withMargin) || STANDARD_WATTAGES[STANDARD_WATTAGES.length - 1];
  }

  function formatResistor(value) {
    if (value >= 1000) return `${formatNumber(value / 1000)} kΩ`;
    return `${formatNumber(value)} Ω`;
  }

  function formatNumber(n) {
    if (!isFinite(n)) return '—';
    const rounded = Math.round(n * 100) / 100;
    return rounded.toString();
  }
})();
