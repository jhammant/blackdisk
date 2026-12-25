import {
  SYSTEM, clumpEinsteinRadius, parsecsToUnits, renderField, sourceBrightness,
  resolutionMas, coinDistanceKm,
} from './lens.js';
import { ember } from './ember.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function fmtMass(m) {
  if (m >= 1e9) return `${(m / 1e9).toPrecision(2)} billion Suns`;
  if (m >= 1e6) return `${(m / 1e6).toPrecision(3).replace(/\.?0+$/, '')} million Suns`;
  return `${Math.round(m).toLocaleString('en-GB')} Suns`;
}
function fmtAngle(mas) {
  if (mas >= 60000) return `${(mas / 60000).toPrecision(2)} arcmin`;
  if (mas >= 1000) return `${(mas / 1000).toPrecision(2)} arcsec`;
  if (mas >= 10) return `${Math.round(mas)} mas`;
  return `${mas.toPrecision(2)} mas`;
}
function fmtKm(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${Math.round(km).toLocaleString('en-GB')} km`;
}
function radio(groupEl, attr, onPick) {
  const buttons = $$(`button[data-${attr}]`, groupEl);
  for (const b of buttons) {
    if (!b.hasAttribute('aria-checked')) b.setAttribute('aria-checked', 'false');
    b.addEventListener('click', () => {
      for (const o of buttons) o.setAttribute('aria-checked', String(o === b));
      onPick(b.dataset[attr]);
    });
  }
}

/* ---------- 1. lens playground ---------- */
const N = 640;                 // internal pixels of the sky canvas
const HALF = 1.45;             // half-width of the field, in Einstein radii
const MAS_PER_PX = (2 * HALF * SYSTEM.thetaE_mas) / N;
const SRC_HALF = 0.3;
const SCOPES = {
  dish: { name: 'one 100 m dish', mas: resolutionMas(0.176, 100) },
  keck: { name: 'Keck infrared', mas: resolutionMas(0.176, 1e7) * 13 },
  vlbi: { name: 'the Earth-sized array', mas: resolutionMas(0.176, 1e7) },
};

const state = {
  logM: 8.28,
  shape: 'measured',
  scope: 'vlbi',
  view: 'image',
  showClump: true,
  source: { x: -0.07, y: 0.045, angle: -0.6, sep: 0.045, width: 0.012 },
  clump: { x: 0, y: 0 },
};
// Start the clump on the big upper arc so the dent is easy to spot.
state.clump.x = Math.cos(70 * Math.PI / 180) * 1.0;
state.clump.y = Math.sin(70 * Math.PI / 180) * 1.0;

const sky = $('#sky');
const skyCtx = sky.getContext('2d');
const srcCanvas = $('#src');
const srcCtx = srcCanvas.getContext('2d');
const work = document.createElement('canvas');
const workCtx = work.getContext('2d');

let baseCache = { key: '', field: null, ss: 0 };

function lensFor(withClump) {
  const m = 10 ** state.logM;
  return {
    shear: [0.06, 0.03],
    clump: withClump ? {
      x: state.clump.x, y: state.clump.y, shape: state.shape,
      b: clumpEinsteinRadius(m),
      R: parsecsToUnits(139),
      a: parsecsToUnits(400),
    } : null,
  };
}

// Average the field over blocks of k×k pixels: what a telescope with that sharpness records.
function blockAverage(field, n, k) {
  const m = Math.ceil(n / k);
  const out = new Float32Array(m * m);
  for (let bj = 0; bj < m; bj++) {
    for (let bi = 0; bi < m; bi++) {
      let s = 0; let c = 0;
      for (let j = bj * k; j < Math.min(n, (bj + 1) * k); j++) {
        for (let i = bi * k; i < Math.min(n, (bi + 1) * k); i++) { s += field[j * n + i]; c++; }
      }
      out[bj * m + bi] = s / c;
    }
  }
  return { data: out, m };
}

function paint(field, m, mode, scale) {
  work.width = m; work.height = m;
  const img = workCtx.createImageData(m, m);
  for (let p = 0; p < m * m; p++) {
    let r; let g; let b;
    if (mode === 'diff') {
      const v = field[p] / scale;
      if (v >= 0) { [r, g, b] = ember(Math.sqrt(v)); } else {
        const t = Math.sqrt(-v); r = 40 * t; g = 212 * t; b = 230 * t;
      }
    } else {
      [r, g, b] = ember(1 - Math.exp(-field[p] * scale));
    }
    img.data[p * 4] = r; img.data[p * 4 + 1] = g; img.data[p * 4 + 2] = b; img.data[p * 4 + 3] = 255;
  }
  workCtx.putImageData(img, 0, 0);
  skyCtx.imageSmoothingEnabled = m < N;
  skyCtx.imageSmoothingQuality = 'high';
  skyCtx.drawImage(work, 0, 0, N, N);
}

const toPx = (x, y) => [(x + HALF) / (2 * HALF) * N, (HALF - y) / (2 * HALF) * N];
const fromPx = (px, py) => [px / N * 2 * HALF - HALF, HALF - py / N * 2 * HALF];

function overlay(bPx) {
  const c = skyCtx;
  c.save();
  const [cx, cy] = toPx(0, 0);
  c.setLineDash([4, 6]);
  c.strokeStyle = 'rgba(255,255,255,.16)';
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, N / (2 * HALF), 0, Math.PI * 2); c.stroke();
  c.setLineDash([]);
  c.strokeStyle = 'rgba(255,255,255,.35)';
  c.beginPath(); c.moveTo(cx - 7, cy); c.lineTo(cx + 7, cy); c.moveTo(cx, cy - 7); c.lineTo(cx, cy + 7); c.stroke();
  c.font = '15px system-ui, sans-serif';
  c.fillStyle = 'rgba(255,255,255,.5)';
  c.textAlign = 'right';
  c.fillText('lensing galaxy', cx - 10, cy + 20);
  c.fillText('(dim at radio wavelengths)', cx - 10, cy + 38);
  c.textAlign = 'left';
  if (state.showClump) {
    const [px, py] = toPx(state.clump.x, state.clump.y);
    const r = Math.max(14, bPx);
    c.strokeStyle = '#5fd4e6'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#5fd4e6';
    c.font = '600 15px system-ui, sans-serif';
    const lx = px + r + 8 > N - 120 ? px - r - 100 : px + r + 8;
    c.fillText('dark clump', lx, py + 5);
  }
  c.restore();
}

function drawSource() {
  const n = srcCanvas.width;
  const img = srcCtx.createImageData(n, n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n * 2 * SRC_HALF - SRC_HALF;
      const y = SRC_HALF - (j + 0.5) / n * 2 * SRC_HALF;
      const [r, g, b] = ember(1 - Math.exp(-sourceBrightness(x, y, state.source) * 1.4));
      const p = (j * n + i) * 4;
      img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
    }
  }
  srcCtx.putImageData(img, 0, 0);
  srcCtx.strokeStyle = 'rgba(255,255,255,.3)';
  srcCtx.beginPath();
  srcCtx.moveTo(n / 2 - 6, n / 2); srcCtx.lineTo(n / 2 + 6, n / 2);
  srcCtx.moveTo(n / 2, n / 2 - 6); srcCtx.lineTo(n / 2, n / 2 + 6);
  srcCtx.stroke();
}

function render(ss) {
  const key = JSON.stringify(state.source) + ss;
  if (baseCache.key !== key) {
    baseCache = { key, field: renderField(N, HALF, lensFor(false), state.source, ss) };
  }
  const withClump = renderField(N, HALF, lensFor(true), state.source, ss);
  const scope = SCOPES[state.scope];
  const k = Math.max(1, Math.round(scope.mas / MAS_PER_PX));
  let maxBase = 0;
  for (const v of blockAverage(baseCache.field, N, k).data) if (v > maxBase) maxBase = v;
  let maxDiff = 0;
  if (state.view === 'diff') {
    const d = new Float32Array(N * N);
    for (let p = 0; p < d.length; p++) d[p] = withClump[p] - baseCache.field[p];
    const { data, m } = blockAverage(d, N, k);
    for (const v of data) maxDiff = Math.max(maxDiff, Math.abs(v));
    paint(data, m, 'diff', maxDiff || 1);
  } else {
    const { data, m } = blockAverage(withClump, N, k);
    let mx = 0; for (const v of data) mx = Math.max(mx, v);
    paint(data, m, 'image', 2.2 / (mx || 1));
    const dd = new Float32Array(N * N);
    for (let p = 0; p < dd.length; p++) dd[p] = withClump[p] - baseCache.field[p];
    for (const v of blockAverage(dd, N, k).data) maxDiff = Math.max(maxDiff, Math.abs(v));
  }
  const b = clumpEinsteinRadius(10 ** state.logM);
  overlay(b * N / (2 * HALF));
  updateReadout(b * SYSTEM.thetaE_mas, scope, maxDiff / (maxBase || 1));
}

function updateReadout(bMas, scope, change) {
  const m = 10 ** state.logM;
  $('#massOut').textContent = fmtMass(m);
  const pct = change * 100;
  const pctTxt = pct >= 10 ? `${Math.round(pct)}%` : pct >= 1 ? `${pct.toFixed(1)}%` : `${pct.toFixed(2)}%`;
  let msg = `The clump's own bending reaches about <b>${fmtAngle(bMas)}</b>. With ${scope.name}, the finest detail is about <b>${fmtAngle(scope.mas)}</b>. The clump changes the brightest pixel by up to <b>${pctTxt}</b>.`;
  if (state.scope === 'dish') msg += ' One dish sees the whole lens as a single blur, so there is nothing to measure.';
  else if (state.scope === 'keck') msg += ' At this sharpness the dent is smeared out.';
  else if (Math.abs(state.logM - 6.053) < 0.02) msg += ' At its real mass the dent is smaller than the array can resolve. The team found it by fitting a model to the whole arc, and located it to about 0.2 thousandths of an arcsecond.';
  $('#readout').innerHTML = msg;
  const barMas = 100;
  $('.scalebar i').style.width = `${(barMas / MAS_PER_PX) / N * sky.clientWidth}px`;
  $('#scaleLabel').textContent = `${barMas} mas`;
}

let pending = 0;
let idleTimer = 0;
function schedule() {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    render(1);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => render(2), 140);
  });
}

function pointerDrag(canvas, onMove) {
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    onMove(...at(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) onMove(...at(e));
  });
  const end = (e) => { canvas.classList.remove('dragging'); if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

pointerDrag(sky, (u, v) => {
  const [x, y] = fromPx(u * N, v * N);
  state.clump.x = Math.max(-HALF, Math.min(HALF, x));
  state.clump.y = Math.max(-HALF, Math.min(HALF, y));
  schedule();
});
pointerDrag(srcCanvas, (u, v) => {
  const lim = SRC_HALF * 0.85;
  state.source.x = Math.max(-lim, Math.min(lim, u * 2 * SRC_HALF - SRC_HALF));
  state.source.y = Math.max(-lim, Math.min(lim, SRC_HALF - v * 2 * SRC_HALF));
  drawSource();
  schedule();
});

const massInput = $('#mass');
massInput.addEventListener('input', () => { state.logM = +massInput.value; schedule(); });
for (const b of $$('[data-mass]')) {
  b.addEventListener('click', () => { state.logM = +b.dataset.mass; massInput.value = b.dataset.mass; schedule(); });
}
radio($('[aria-label="Clump shape"]'), 'shape', (v) => { state.shape = v; schedule(); });
radio($('[aria-label="Telescope"]'), 'scope', (v) => { state.scope = v; schedule(); });
radio($('[aria-label="View"]'), 'view', (v) => { state.view = v; schedule(); });
$('#showClump').addEventListener('change', (e) => { state.showClump = e.target.checked; schedule(); });

window.addEventListener('resize', schedule);
srcCanvas.width = srcCanvas.height = 200;
drawSource();
render(2);

/* ---------- 2. telescope ---------- */
const ap = $('#aperture');
const apTicks = $('#scope .ticks');
const AP_MIN = +ap.min; const AP_MAX = +ap.max;
apTicks.innerHTML = [
  [100, '100 m<br>Green Bank'], [36000, '36 km<br>VLA'], [8.6e6, '8,600 km<br>VLBA'],
].map(([m, l], i, a) => {
  const pct = (Math.log10(m) - AP_MIN) / (AP_MAX - AP_MIN) * 100;
  const cls = i === 0 ? 'first' : i === a.length - 1 ? 'last' : '';
  return `<span class="${cls}" style="left:${pct}%">${l}</span>`;
}).join('');
function updateScope() {
  const d = 10 ** +ap.value;
  const res = resolutionMas(0.176, d);
  $('#apOut').textContent = d >= 1000 ? fmtKm(d / 1000) : `${Math.round(d)} m`;
  $('#resOut').textContent = fmtAngle(res);
  $('#coinOut').textContent = fmtKm(coinDistanceKm(res));
}
ap.addEventListener('input', updateScope);
updateScope();

/* ---------- shared: dot axis (timeline, mass ladder) ---------- */
function dotAxis(root, detailEl, items, pos, axisLabels, defaultIdx) {
  root.innerHTML = '<div class="axis"></div>' + axisLabels.map(([p, t], i) => `<span class="axis-lab${i % 2 ? ' minor' : ''}" style="left:${p}%">${t}</span>`).join('');
  const marks = items.map((it, i) => {
    const b = document.createElement('button');
    b.className = `mark ${it.row || (i % 2 ? 'down' : 'up')}${it.hl ? ' hl' : ''}`;
    b.style.left = `${pos(it)}%`;
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', it.label);
    b.innerHTML = `<i></i><span>${it.label}</span>`;
    const show = () => {
      for (const o of marks) o.setAttribute('aria-pressed', String(o === b));
      detailEl.innerHTML = it.detail;
    };
    b.addEventListener('click', show);
    b.addEventListener('mouseenter', show);
    b.addEventListener('focus', show);
    root.appendChild(b);
    return b;
  });
  marks[defaultIdx].click();
}

/* ---------- 3. timeline ---------- */
dotAxis($('#timeline'), $('#tlDetail'), [
  { t: 0, label: 'Big Bang', detail: '<b>13.8 billion years ago.</b> The universe begins.' },
  { t: 3.2, label: 'Radio galaxy shines', detail: '<b>~3.2 billion years after the Big Bang</b> (redshift 2.059). The light that will become the arcs leaves a young radio galaxy, a "compact symmetric object" with two bright lobes. That galaxy is now about 17.6 billion light-years away.' },
  { t: 6.5, label: 'Passes the dark object', hl: true, detail: '<b>~6.5 billion years after the Big Bang</b> (redshift 0.881). The light skims past a giant galaxy and the dark clump beside it, and is bent into a ring and arcs. The Max Planck release gives the universe\'s age at this point as 6.5 billion years.' },
  { t: 9.2, label: 'Sun and Earth form', detail: '<b>~9.2 billion years after the Big Bang.</b> The light has been on its way for about 2.7 billion years when the Sun forms.' },
  { t: 13.8, label: 'Today', detail: '<b>Now.</b> The light arrives after more than 7 billion years in transit. Space has kept expanding, so the dark object is about <b>10 billion light-years</b> away today. That is the figure quoted in the press release.' },
], (it) => it.t / 13.8 * 100, [[0, '0'], [36.2, '5 bn yrs'], [72.5, '10 bn'], [100, '13.8 bn']], 2);

/* ---------- 4. mass ladder ---------- */
const LMIN = 0; const LMAX = 12.4;
dotAxis($('#ladder'), $('#ladderDetail'), [
  { m: 0, label: 'The Sun', detail: '<b>1 Sun.</b> Our yardstick.' },
  { m: 5.3, label: 'Globular cluster', detail: '<b>~200,000 Suns.</b> A typical globular cluster: an old, dense ball of stars. The biggest reach a few million. A large globular cluster was one of the first explanations the team ruled out.' },
  { m: 6.053, label: 'This object', hl: true, detail: '<b>1.13 ± 0.04 million Suns</b> inside a radius of 80 parsecs (about 260 light-years), detected at 26σ (Powell et al. 2025). It is the lightest object found by its gravity alone at such a distance, by about a factor of 100.' },
  { m: 6.63, row: 'down2', label: 'Milky Way\'s black hole', detail: '<b>~4.3 million Suns.</b> Sagittarius A*, the black hole at the centre of our galaxy, for scale.' },
  { m: 8.28, label: '2012 clump', detail: '<b>~190 million Suns.</b> A dark satellite found in this same lens system in 2012 (Vegetti et al., Nature). It was the previous record holder for this lens.' },
  { m: 9.54, label: '2010 clump', detail: '<b>~3.5 billion Suns.</b> The first dark lump found by gravitational imaging, in the lens SDSS J0946+1006 (Vegetti et al. 2010).' },
  { m: 11, label: 'Lensing galaxy (core)', detail: '<b>~100 billion Suns</b> (rough figure) inside the lensing galaxy\'s Einstein ring. This is the mass that does most of the bending.' },
  { m: 12.18, label: 'Milky Way', detail: '<b>~1.5 trillion Suns</b>, including its dark matter halo.' },
], (it) => (it.m - LMIN) / (LMAX - LMIN) * 100,
[[0, '1'], [24.2, '1,000'], [48.4, '1 million'], [72.6, '1 billion'], [96.8, '1 trillion']], 2);

/* ---------- 5. profile ---------- */
(function profile() {
  const svg = $('#profile');
  const W = 520; const H = 320; const L = 56; const R = 20; const T = 24; const B = 44;
  const x = (pc) => L + pc / 200 * (W - L - R);
  const y = (v) => H - B - v * (H - T - B);
  const plateau = 0.34;
  const measured = `M${x(0)},${y(0)} L${x(0)},${y(0.97)} L${x(6)},${y(0.97)} L${x(9)},${y(plateau)} L${x(139)},${y(plateau * 0.93)} L${x(141)},${y(0)} Z`;
  let cdm = '';
  for (let pc = 0; pc <= 200; pc += 2) {
    const s = pc / 120;
    const v = 0.62 / (1 + s) ** 1.6 + 0.02;
    cdm += `${pc ? ' L' : 'M'}${x(pc)},${y(v)}`;
  }
  const grid = [0, 50, 100, 150, 200].map((pc) => `<line class="grid" x1="${x(pc)}" x2="${x(pc)}" y1="${y(0)}" y2="${y(1)}"/><text x="${x(pc)}" y="${H - B + 18}" text-anchor="middle">${pc}</text>`).join('');
  svg.innerHTML = `${grid}
    <line class="grid" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>
    <text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">distance from centre (parsecs)</text>
    <text transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">how densely mass is packed</text>
    <path class="c fill" d="${cdm} L${x(200)},${y(0)} L${x(0)},${y(0)} Z"/>
    <path class="c" d="${cdm}" fill="none"/>
    <path class="m" d="${measured}"/>
    <text class="lbl-m" x="${x(14)}" y="${y(0.97) + 4}">unresolved core, ≤10 pc: ~¼ of the mass</text>
    <text class="lbl-m" x="${x(60)}" y="${y(plateau) - 10}">flat disk</text>
    <text class="lbl-m" x="${x(143)}" y="${y(plateau * 0.6)}">sharp edge, 139 pc</text>
    <text class="lbl-c" x="${x(26)}" y="${y(0.6)}">cold dark matter: smooth and gentle</text>`;
  radio($('#shape .seg'), 'prof', (v) => {
    $('#profile .m').classList.toggle('hide', v === 'cdm');
    $$('#profile .lbl-m').forEach((t) => t.classList.toggle('hide', v === 'cdm'));
    $$('#profile .c').forEach((p) => p.classList.toggle('hide', v === 'measured'));
    $$('#profile .lbl-c').forEach((t) => t.classList.toggle('hide', v === 'measured'));
  });
}());

/* ---------- 6. suspects ---------- */
const sidmSteps = `<div class="steps">
  ${[['A dark matter halo forms', 34, 0.25], ['Particles collide and carry heat outward', 30, 0.55], ['The core collapses to a black hole', 30, 1]].map(([t, r, f]) => `
  <div><svg viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="${r}" fill="rgba(95,212,230,${0.1 + 0.05 * f})" stroke="rgba(95,212,230,.35)"/>
    <circle cx="40" cy="40" r="${f === 1 ? 3 : 14 - 8 * f}" fill="${f === 1 ? '#000' : 'rgba(95,212,230,.5)'}" stroke="${f === 1 ? '#ffb454' : 'none'}" stroke-width="2"/>
  </svg>${t}</div>`).join('')}
</div>`;

const suspects = [
  { title: 'A black hole of millions of Suns', v: 'out', vt: 'Ruled out', body: '<p>A lone black hole would put all the mass at one point. The lens shows mass spread across a disk more than 100 parsecs wide, not just at the centre.</p>', src: 'Max Planck release: initial attempts "ruled out a black hole weighing millions of solar masses".' },
  { title: 'A large globular cluster', v: 'out', vt: 'Ruled out', body: '<p>Globular clusters are dense balls of old stars. A big one can weigh about this much, but its mass wouldn\'t be spread like this. It would also give off starlight.</p>', src: 'Max Planck release: ruled out "a large globular cluster".' },
  { title: 'An ultra-compact dwarf galaxy', v: 'maybe', vt: 'Still possible', body: '<p>A small, very dense galaxy with a compact nucleus. The release says the object could belong to this family. Settling it would mean detecting its starlight, which would be extremely faint at this distance.</p>', src: 'Max Planck release: could "fall within the family of ultra-compact dwarf galaxies".' },
  { title: 'A clump of cold dark matter', v: 'bad', vt: 'Doesn\'t fit (if it\'s dark matter)', body: '<p>The standard model predicts many starless dark lumps of about this mass. It also predicts their shape: denser towards the centre, but smooth and gentle, with no flat disk and no sharp edge. If this object is mostly dark matter, its structure doesn\'t match.</p>', src: 'Vegetti et al. 2026: "if the object is dark matter-dominated, its structure is incompatible with cold dark matter models". Simon White: predicted lumps are "much less centrally concentrated".' },
  { title: 'A clump of warm dark matter', v: 'bad', vt: 'Also challenged', body: '<p>Warm dark matter particles move faster and make smoother, puffier lumps, so it is even less suited to such a compact object. The paper\'s title names both.</p>', src: 'Vegetti et al. 2026, "A possible challenge for Cold and Warm Dark Matter".' },
  { title: 'A self-interacting dark matter halo with a collapsed core', v: 'maybe', vt: 'Might fit, needs simulations', body: `<p>Suppose dark matter particles can bump into each other. Collisions carry energy outward. Gravity then makes the core shrink and heat up, and it can run away until the centre collapses into a black hole (physicists call this gravothermal collapse). That could leave a compact centre inside a flatter halo, a bit like what was measured.</p>${sidmSteps}<p>No one has yet simulated this in enough detail to say it fits.</p>`, src: 'Vegetti et al. 2026: "may be compatible with a self-interacting dark matter halo where the central region has collapsed to form a black hole". Max Planck release: "additional numerical simulations are needed".' },
];
$('#cards').innerHTML = suspects.map((s) => `
  <details class="card">
    <summary><h3>${s.title}</h3><span class="verdict v-${s.v}">${s.vt}</span></summary>
    <div class="body">${s.body}<p class="src">${s.src}</p></div>
  </details>`).join('');

/* ---------- 7. claims ---------- */
const claims = [
  ['ok', 'About 1.13 million Suns within 80 parsecs, with a 3.3% uncertainty', 'Matches the Powell et al. abstract: (1.13 ± 0.04) × 10⁶ solar masses within a projected 80 pc.'],
  ['ok', 'Detected at 26 sigma, far above the usual 5-sigma bar', 'Matches the Powell et al. abstract.'],
  ['ok', 'About 10 billion light-years away; the light set out when the universe was 6.5 billion years old', 'Matches the Max Planck release. Both figures fit together once you allow for cosmic expansion (section 3).'],
  ['ok', 'Images about 13 times sharper than Keck\'s infrared views', 'Matches the Max Planck release ("a factor of 13 times better").'],
  ['ok', 'A lone black hole and a globular cluster are ruled out', 'Matches the Max Planck release: a black hole "weighing millions of solar masses" and "a large globular cluster".'],
  ['ok', 'A tiny core no more than 10 parsecs in radius, in a flat spread of mass out to 139 parsecs', 'Matches the Vegetti et al. abstract.'],
  ['ok', 'Lens galaxy at redshift 0.881, radio galaxy at 2.059', 'Consistent. Powell et al. place the object at 0.881, the lens galaxy\'s redshift, and the release cites a companion paper on the source at 2.059.'],
  ['ok', 'The core weighs about 425,000 Suns', 'In the best-fitting model, the compact centre weighs 425,000 ± 21,000 Suns (Table 1, UD+PM row).'],
  ['ok', 'The object is nicknamed V', 'The team calls it detection V (Methods, Data, p. 4).'],
  ['soft', 'An ultra-compact dwarf galaxy is a long shot', 'The release is more open: the object "could fall within the family of ultra-compact dwarf galaxies".'],
  ['soft', 'This knocks out a foundation stone of the standard model', 'The papers are more careful: "a possible challenge", and only "if the object is dark matter-dominated".'],
  ['soft', 'None of 23 explanations fits cleanly', 'Of the 23 models tested (Tables 1 and 2), a flat disk with a compact centre fits the data best. The puzzle is why the disk ends so sharply (p. 3).'],
  ['soft', 'Cold dark matter is ruled out at 8 to 17 sigma, and a CDM clump would need to be over 2,000 times more concentrated', 'The 8 to 17 sigma result holds only if dark matter makes up most of the object. For a clump in the lens galaxy, the fitted concentration is 7.25 on a log scale against a predicted 3.90, a factor of about 2,240 (Supplement, p. 16).'],
  ['soft', 'Dark matter must collide with a cross-section of about 800 cm² per gram', 'One model of self-interacting dark matter gives a lower limit of 796 cm² per gram. That limit depends on the size of the halo and the orbital speeds within it (Supplement, p. 17).'],
  ['soft', 'Two other dark objects were found this way: a 190-million-Sun clump in the same lens and one of about a billion Suns in SDSS J0946+1006', 'The release says this is the third object of its type. The published detections are ~1.9 × 10⁸ Suns in B1938+666 (2012) and ~3.5 × 10⁹ Suns in SDSS J0946+1006 (2010 discovery paper).'],
];
const TAGS = { ok: ['t-ok', 'Matches'], soft: ['t-soft', 'Softer in source'] };
$('#claimList').innerHTML = claims.map(([k, q, note]) => `
  <li data-k="${k}"><span class="tag ${TAGS[k][0]}">${TAGS[k][1]}</span><div><q>${q}</q><p>${note}</p></div></li>`).join('');
for (const b of $$('.filters button')) {
  b.addEventListener('click', () => {
    for (const o of $$('.filters button')) o.setAttribute('aria-pressed', String(o === b));
    for (const li of $$('#claimList li')) li.hidden = b.dataset.f !== 'all' && li.dataset.k !== b.dataset.f;
  });
}
