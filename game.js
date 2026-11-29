'use strict';

/* ============================================================
   Blockbreak — colourful block puzzle
   Levels 1–10000 + endless mode, coins, boosters, auto-save,
   and in-app updates (no uninstall / reinstall needed).
   ============================================================ */

const APP_VERSION = '1.0.4';
const SAVE_KEY = 'blockbreak.save.v1';
const ROWS = 8, COLS = 8, TOTAL_LEVELS = 10000;
const CELLS = ROWS * COLS;

const BLOCK_COLORS = [
  '#ff4d8d', '#ffb020', '#38d39f', '#3aa0ff',
  '#a06bff', '#ff7a45', '#22d3ee', '#f7d046'
];

const $ = (id) => document.getElementById(id);
const index = (r, c) => r * COLS + c;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const randInt = (n) => Math.floor(Math.random() * n);

/* ------------------------------------------------------------
   Block shapes. tier 0 = easiest, tier 3 = hardest.
   ------------------------------------------------------------ */
function defShape(rows, tier) {
  const cells = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === 'X') cells.push([r, c]);
  });
  return {
    rows,
    cells,
    h: rows.length,
    w: Math.max(...rows.map((row) => row.length)),
    tier
  };
}

const SHAPES = [
  // tier 0 — small and friendly
  defShape(['X'], 0),
  defShape(['XX'], 0),
  defShape(['X', 'X'], 0),
  defShape(['XX', 'XX'], 0),
  defShape(['XXX'], 0),
  defShape(['X', 'X', 'X'], 0),
  // tier 1 — corners and chunky bits
  defShape(['XX', 'X.'], 1),
  defShape(['XX', '.X'], 1),
  defShape(['X.', 'XX'], 1),
  defShape(['.X', 'XX'], 1),
  defShape(['XXX', '.X.'], 1),
  defShape(['.X.', 'XXX'], 1),
  defShape(['X.', 'XX', 'X.'], 1),
  defShape(['.X', 'XX', '.X'], 1),
  defShape(['XX.', '.XX'], 1),
  defShape(['.XX', 'XX.'], 1),
  // tier 2 — big Ls and rectangles
  defShape(['XXXX'], 2),
  defShape(['X', 'X', 'X', 'X'], 2),
  defShape(['X..', 'X..', 'XXX'], 2),
  defShape(['XXX', 'X..', 'X..'], 2),
  defShape(['XXX', '..X', '..X'], 2),
  defShape(['..X', '..X', 'XXX'], 2),
  defShape(['XXX', 'XXX'], 2),
  defShape(['XX', 'XX', 'XX'], 2),
  defShape(['XXX', 'X.X'], 2),
  defShape(['X.X', 'XXX'], 2),
  // tier 3 — the nasty ones
  defShape(['XXXXX'], 3),
  defShape(['X', 'X', 'X', 'X', 'X'], 3),
  defShape(['XXX', 'XXX', 'XXX'], 3),
  defShape(['XXXX', 'X...', 'X...'], 3)
];

const TIER_WEIGHT = [8, 5, 3, 1.4];

function weightedPick(list) {
  const total = list.reduce((sum, s) => sum + s.weight, 0);
  let roll = Math.random() * total;
  for (const s of list) {
    roll -= s.weight;
    if (roll <= 0) return s;
  }
  return list[list.length - 1];
}

function maxTierForLevel(level) {
  if (level <= 3) return 0;
  if (level <= 12) return 1;
  if (level <= 35) return 2;
  return 3;
}

function maxTierForRun() {
  if (!run) return 1;
  if (run.mode === 'level') return maxTierForLevel(run.level);
  if (run.score < 600) return 1;
  if (run.score < 3000) return 2;
  return 3;
}

function levelTarget(level) {
  return Math.round(450 + 70 * level + 12 * Math.pow(level, 1.35));
}

function makePiece(shape, color) {
  return {
    cells: shape.cells.map(([r, c]) => [r, c]),
    h: shape.h,
    w: shape.w,
    color
  };
}

function canPlace(grid, piece, r0, c0) {
  for (const [dr, dc] of piece.cells) {
    const r = r0 + dr, c = c0 + dc;
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    if (grid[index(r, c)]) return false;
  }
  return true;
}

function canPlaceAnywhere(grid, piece) {
  if (!piece) return false;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (canPlace(grid, piece, r, c)) return true;
  }
  return false;
}

function hasAnyMove(grid, pieces) {
  return pieces.some((p) => p && canPlaceAnywhere(grid, p));
}

function newPieces(grid, maxTier) {
  const pool = SHAPES
    .filter((s) => s.tier <= maxTier)
    .map((s) => ({ ...s, weight: TIER_WEIGHT[s.tier] || 1 }));
  const colors = BLOCK_COLORS.slice().sort(() => Math.random() - 0.5);

  // Try hard to hand out a set where at least one piece fits somewhere.
  for (let attempt = 0; attempt < 90; attempt++) {
    const pieces = [0, 1, 2].map((i) => makePiece(weightedPick(pool), colors[i % colors.length]));
    if (pieces.some((p) => canPlaceAnywhere(grid, p))) return pieces;
  }

  const tiny = SHAPES[0];
  return [0, 1, 2].map((i) => makePiece(tiny, colors[i % colors.length]));
}

/* ------------------------------------------------------------
   Boosters / shop
   ------------------------------------------------------------ */
const TOOLS = {
  bomb: { name: 'Bomb', icon: '💣', cost: 150, desc: 'Blow up a 3×3 area of blocks.' },
  hammer: { name: 'Hammer', icon: '🔨', cost: 100, desc: 'Smash any single block.' },
  shuffle: { name: 'Shuffle', icon: '🔄', cost: 200, desc: 'Swap the tray for 3 fresh pieces.' },
  undo: { name: 'Undo', icon: '↩️', cost: 120, desc: 'Take back your last move.' },
  hint: { name: 'Hint', icon: '💡', cost: 80, desc: 'Highlights a strong next move.' }
};
const TOOL_ORDER = ['bomb', 'hammer', 'shuffle', 'undo', 'hint'];

/* ------------------------------------------------------------
   Sound effects — synthesised with Web Audio, so no audio
   files are needed and everything works offline.
   ------------------------------------------------------------ */
let audioCtx = null;

function audio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { audioCtx = new Ctx(); } catch (err) { return null; }
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function beep(freq, delay, dur, opts) {
  const ctx = audio();
  if (!ctx) return;
  const o = opts || {};
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  const peak = o.gain == null ? 0.14 : o.gain;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.012));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/* picking a block up out of the tray */
function sfxPick() {
  beep(780, 0, 0.09, { type: 'triangle', gain: 0.09, to: 1040 });
}

/* letting the block go */
function sfxDrop() {
  beep(210, 0, 0.13, { type: 'sine', gain: 0.17, to: 140 });
  beep(540, 0.012, 0.07, { type: 'triangle', gain: 0.07 });
}

/* one row or one column cleared */
function sfxClear() {
  beep(880, 0, 0.1, { type: 'triangle', gain: 0.12 });
  beep(1320, 0.075, 0.18, { type: 'triangle', gain: 0.1 });
}

/* two or more lines in a single move — cross or multi clear */
function sfxCombo() {
  [660, 880, 1100, 1320, 1760].forEach((f, i) => beep(f, i * 0.055, 0.22, { type: 'triangle', gain: 0.07 }));
  beep(330, 0, 0.32, { type: 'sine', gain: 0.1, to: 700 });
}

/* level finished */
function sfxLevelPass() {
  [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.11, 0.3, { type: 'triangle', gain: 0.11 }));
  beep(523, 0.46, 0.55, { type: 'sine', gain: 0.09 });
  beep(784, 0.46, 0.55, { type: 'sine', gain: 0.075 });
  beep(1047, 0.46, 0.6, { type: 'sine', gain: 0.065 });
}

/* a coin lands in the purse — or leaves it in the shop */
function sfxCoin() {
  beep(988, 0, 0.08, { type: 'square', gain: 0.06 });
  beep(1319, 0.06, 0.2, { type: 'triangle', gain: 0.11 });
  beep(1976, 0.12, 0.16, { type: 'sine', gain: 0.05 });
}

/* ------------------------------------------------------------
   State
   ------------------------------------------------------------ */
function defaultState() {
  return {
    coins: 250,
    best: 0,
    level: 1,
    unlocked: 1,
    inv: { bomb: 1, hammer: 1, shuffle: 0, undo: 0, hint: 0 },
    run: null
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

let state = (() => {
  const base = defaultState();
  const saved = loadState();
  if (!saved) return base;
  const merged = Object.assign(base, saved);
  merged.inv = Object.assign(defaultState().inv, saved.inv || {});
  merged.coins = Number(saved.coins) || 0;
  merged.best = Number(saved.best) || 0;
  merged.level = clamp(Number(saved.level) || 1, 1, TOTAL_LEVELS);
  merged.unlocked = clamp(Number(saved.unlocked) || 1, 1, TOTAL_LEVELS);
  return merged;
})();

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (err) {
    /* storage full or blocked — the game still works for this session */
  }
}

/* ------------------------------------------------------------
   Runtime
   ------------------------------------------------------------ */
let run = null;
let selected = -1;
let pendingTool = null;
let hintPiece = -1;
let hintCells = new Set();
let flash = new Set();
let levelPage = 1;
const PER_PAGE = 100;

const boardEl = $('board');
const cellEls = [];

function buildBoard() {
  boardEl.innerHTML = '';
  cellEls.length = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      boardEl.appendChild(cell);
      cellEls.push(cell);
    }
  }
}

function normalizeRun(candidate) {
  if (!candidate || typeof candidate !== 'object') return null;
  if (!Array.isArray(candidate.grid) || candidate.grid.length !== CELLS) return null;
  if (candidate.mode !== 'level' && candidate.mode !== 'endless') return null;
  if (!Array.isArray(candidate.pieces) || candidate.pieces.length !== 3) return null;
  if (!Array.isArray(candidate.history)) candidate.history = [];
  candidate.score = Number(candidate.score) || 0;
  candidate.coins = Number(candidate.coins) || 0;
  candidate.level = Number(candidate.level) || 0;
  return candidate;
}

/* ------------------------------------------------------------
   Screen helpers
   ------------------------------------------------------------ */
function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const target = $('screen-' + name);
  if (target) target.classList.add('active');
  window.scrollTo(0, 0);
}

let toastTimer = null;
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2100);
}

function setHintLine(text) {
  $('hint-line').textContent = text;
}

/* ------------------------------------------------------------
   Overlay
   ------------------------------------------------------------ */
function showOverlay(html) {
  $('overlay-card').innerHTML = html;
  $('overlay').hidden = false;
}
function closeOverlay() {
  $('overlay').hidden = true;
  $('overlay-card').innerHTML = '';
}

/* ------------------------------------------------------------
   Rendering
   ------------------------------------------------------------ */
function renderBoard() {
  for (let i = 0; i < CELLS; i++) {
    const el = cellEls[i];
    const color = run && run.grid[i] ? run.grid[i] : null;
    let cls = 'cell';
    if (color) cls += ' filled';
    if (flash.has(i)) cls += ' flash';
    if (hintCells.has(i)) cls += ' hint';
    el.className = cls;
    if (color) el.style.setProperty('--c', color);
  }
}

function renderTray() {
  const tray = $('tray');
  tray.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const piece = run ? run.pieces[i] : null;
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'tray-slot' + (piece ? '' : ' empty');

    if (piece) {
      if (i === selected) slot.classList.add('selected');
      else if (!canPlaceAnywhere(run.grid, piece)) slot.classList.add('cant');
      if (i === hintPiece) slot.classList.add('hinted');

      const size = piece.w >= 5 ? 13 : piece.w === 4 ? 16 : 20;
      const mini = document.createElement('div');
      mini.className = 'piece-mini';
      mini.style.setProperty('--s', size + 'px');
      mini.style.gridTemplateColumns = `repeat(${piece.w}, var(--s))`;

      const filled = new Set(piece.cells.map(([r, c]) => r + ',' + c));
      for (let r = 0; r < piece.h; r++) {
        for (let c = 0; c < piece.w; c++) {
          const chip = document.createElement('i');
          if (filled.has(r + ',' + c)) chip.style.setProperty('--c', piece.color);
          else chip.className = 'blank';
          mini.appendChild(chip);
        }
      }
      slot.appendChild(mini);
      slot.addEventListener('pointerdown', (e) => beginDrag(i, e));
      slot.addEventListener('click', () => {
        if (Date.now() - lastDragAt < 400) return;
        toast('Drag this block onto the board');
      });
    } else {
      slot.disabled = true;
    }
    tray.appendChild(slot);
  }
}

function renderBoosters() {
  const box = $('boosters');
  box.innerHTML = '';
  TOOL_ORDER.forEach((id) => {
    const tool = TOOLS[id];
    const owned = state.inv[id] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'booster' + (owned > 0 ? '' : ' none') + (pendingTool === id ? ' active' : '');
    btn.innerHTML = `
      <span class="b-icon">${tool.icon}</span>
      <span class="b-count">${owned > 0 ? owned : '+'}</span>
      <span class="b-name">${tool.name}</span>`;
    btn.addEventListener('click', () => useTool(id));
    box.appendChild(btn);
  });
}

function renderAll() {
  renderBoard();
  renderTray();
  renderBoosters();
  updateHud();
}

function updateHud() {
  const coins = state.coins + (run ? run.coins : 0);
  $('game-coins').textContent = fmt(coins);
  $('game-score').textContent = fmt(run ? run.score : 0);
  $('game-best').textContent = fmt(Math.max(state.best, run ? run.score : 0));
  let lines = 0;
  if (run) lines = run.lines || 0;
  $('game-streak').textContent = fmt(lines);

  if (run) {
    if (run.mode === 'level') {
      $('game-mode-label').textContent = 'Level ' + fmt(run.level);
      const target = levelTarget(run.level);
      $('game-target').textContent = `Target ${fmt(target)} · ${Math.max(0, target - run.score).toLocaleString('en-IN')} to go`;
    } else {
      $('game-mode-label').textContent = 'Endless';
      $('game-target').textContent = 'Survive as long as you can';
    }
  }
}

function renderHome() {
  $('home-best').textContent = fmt(state.best);
  $('home-level').textContent = fmt(clamp(state.level, 1, TOTAL_LEVELS));
  $('home-coins').textContent = fmt(state.coins);
  $('version-tag').textContent = 'v' + APP_VERSION;

  const hasRun = !!state.run;
  const continueBtn = $('btn-continue');
  const playBtn = $('btn-play');

  continueBtn.hidden = !hasRun;
  continueBtn.classList.add('btn-play');
  continueBtn.classList.remove('btn-soft');

  playBtn.classList.toggle('btn-play', !hasRun);
  playBtn.classList.toggle('btn-soft', hasRun);
  $('play-sub').textContent = hasRun
    ? `Start Level ${fmt(state.level)} fresh`
    : `Level ${fmt(state.level)}`;

  if (hasRun) {
    const r = state.run;
    const label = r.mode === 'endless' ? 'Endless' : 'Level ' + fmt(r.level);
    $('continue-sub').textContent = `${label} · ${fmt(r.score)} pts`;
  }
}

/* ------------------------------------------------------------
   Starting a game
   ------------------------------------------------------------ */
function freshRun(mode, level) {
  return {
    mode,
    level: mode === 'level' ? level : 0,
    score: 0,
    coins: 0,
    lines: 0,
    grid: new Array(CELLS).fill(null),
    pieces: null,
    history: []
  };
}

function beginRun(nextRun) {
  run = nextRun;
  selected = -1;
  pendingTool = null;
  hintPiece = -1;
  hintCells = new Set();
  flash = new Set();
  boardEl.classList.remove('tool-active');
  if (!run.pieces) run.pieces = newPieces(run.grid, maxTierForRun());
  state.run = run;
  save();
  showScreen('game');
  renderAll();
  setHintLine('Drag a piece onto the board.');
}

function startLevel(level) {
  closeOverlay();
  beginRun(freshRun('level', clamp(level, 1, TOTAL_LEVELS)));
}

function startEndless() {
  closeOverlay();
  beginRun(freshRun('endless', 0));
}

function resumeRun() {
  if (!state.run) return;
  beginRun(state.run);
}

/* ------------------------------------------------------------
   Playing — drag and drop
   ------------------------------------------------------------ */
let drag = null;
let lastDragAt = 0;

function beginDrag(pieceIndex, event) {
  if (!run || pendingTool || drag) return;
  const piece = run.pieces[pieceIndex];
  if (!piece) return;

  const source = event.currentTarget.querySelector('.piece-mini') || event.currentTarget;
  const rect = source.getBoundingClientRect();
  const fx = clamp((event.clientX - rect.left) / (rect.width || 1), 0, 0.9999);
  const fy = clamp((event.clientY - rect.top) / (rect.height || 1), 0, 0.9999);
  const grabC = Math.floor(fx * piece.w);
  const grabR = Math.floor(fy * piece.h);

  const base = cellEls[0].getBoundingClientRect();
  const right = cellEls[1].getBoundingClientRect();
  const below = cellEls[COLS].getBoundingClientRect();
  const size = base.width;
  const pitchX = right.left - base.left;
  const pitchY = below.top - base.top;
  if (!size || !pitchX || !pitchY) return;

  drag = {
    pointerId: event.pointerId,
    index: pieceIndex,
    started: false,
    piece,
    grabR,
    grabC,
    pitchX,
    pitchY,
    target: null,
    el: buildDragGhost(piece, size, pitchX - size, pitchY - size)
  };

  selected = pieceIndex;
  hintPiece = -1;
  hintCells = new Set();
  renderTray();
  renderBoard();
  document.body.appendChild(drag.el);
  moveDragGhost(event.clientX, event.clientY);
  setHintLine('Drop it on the board.');

  window.addEventListener('pointermove', onDragMove, { passive: false });
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', onDragCancel);
  event.preventDefault();
}

function buildDragGhost(piece, size, gapX, gapY) {
  const el = document.createElement('div');
  el.className = 'drag-ghost';
  el.style.gridTemplateColumns = `repeat(${piece.w}, ${size}px)`;
  el.style.gridTemplateRows = `repeat(${piece.h}, ${size}px)`;
  el.style.columnGap = gapX + 'px';
  el.style.rowGap = gapY + 'px';

  const filled = new Set(piece.cells.map(([r, c]) => r + ',' + c));
  for (let r = 0; r < piece.h; r++) {
    for (let c = 0; c < piece.w; c++) {
      const chip = document.createElement('i');
      if (filled.has(r + ',' + c)) chip.style.setProperty('--c', piece.color);
      else chip.className = 'blank';
      el.appendChild(chip);
    }
  }
  return el;
}

function moveDragGhost(x, y) {
  if (!drag || !drag.el) return;
  const left = x - (drag.grabC + 0.5) * drag.pitchX;
  const top = y - (drag.grabR + 0.5) * drag.pitchY;
  drag.el.style.transform = `translate(${left}px, ${top}px)`;
  drag.el.classList.toggle('over-board', !!drag.target);
}

function onDragMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  event.preventDefault();
  if (!drag.started) { drag.started = true; sfxPick(); }

  const under = document.elementFromPoint(event.clientX, event.clientY);
  const cell = under && under.closest ? under.closest('.cell') : null;

  clearGhost();
  drag.target = null;
  if (cell && run) {
    const r0 = parseInt(cell.dataset.r, 10) - drag.grabR;
    const c0 = parseInt(cell.dataset.c, 10) - drag.grabC;
    drag.target = { r: r0, c: c0 };
    if (drag.piece && drag.index >= 0) showDragGhost(drag.piece, r0, c0);
  }
  moveDragGhost(event.clientX, event.clientY);
}

function onDragEnd(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const index = drag.index;
  const target = drag.target;
  const piece = run && run.pieces[index];
  const fits = !!(target && piece && canPlace(run.grid, piece, target.r, target.c));

  endDrag();

  if (fits) placePiece(index, target.r, target.c);
  else if (target) toast('That piece does not fit there');
}

function onDragCancel(event) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return;
  endDrag();
}

function endDrag() {
  if (!drag) return;
  if (drag.el) drag.el.remove();
  drag = null;
  selected = -1;
  clearGhost();
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragCancel);
  lastDragAt = Date.now();
  if (run) {
    renderTray();
    renderBoard();
    setHintLine('Drag a piece onto the board.');
  }
}

function pushHistory() {
  run.history.push({
    grid: run.grid.slice(),
    pieces: JSON.parse(JSON.stringify(run.pieces)),
    score: run.score,
    coins: run.coins,
    lines: run.lines || 0
  });
  if (run.history.length > 6) run.history.shift();
}

function findLines(grid) {
  const rows = [], cols = [], indices = new Set();
  for (let r = 0; r < ROWS; r++) {
    let full = true;
    for (let c = 0; c < COLS; c++) if (!grid[index(r, c)]) { full = false; break; }
    if (full) {
      rows.push(r);
      for (let c = 0; c < COLS; c++) indices.add(index(r, c));
    }
  }
  for (let c = 0; c < COLS; c++) {
    let full = true;
    for (let r = 0; r < ROWS; r++) if (!grid[index(r, c)]) { full = false; break; }
    if (full) {
      cols.push(c);
      for (let r = 0; r < ROWS; r++) indices.add(index(r, c));
    }
  }
  return { rows, cols, indices };
}

function showCombo(rowsCleared, colsCleared, gained) {
  const el = $('combo-pop');
  let text;
  if (rowsCleared && colsCleared) text = 'CROSS CLEAR!';
  else if (colsCleared) text = colsCleared > 1 ? `${colsCleared} COLUMNS!` : 'COLUMN CLEAR!';
  else text = rowsCleared > 1 ? `${rowsCleared} ROWS!` : 'ROW CLEAR!';
  el.textContent = `${text} +${fmt(gained)}`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

function afterMove() {
  if (!run) return;
  if (run.mode === 'level' && run.score >= levelTarget(run.level)) {
    completeLevel();
    return;
  }
  if (!hasAnyMove(run.grid, run.pieces)) {
    endRun(false);
  }
}

function placePiece(pieceIndex, r, c) {
  if (!run) return;
  const piece = run.pieces[pieceIndex];
  if (!piece) return;
  if (!canPlace(run.grid, piece, r, c)) {
    const el = cellEls[index(r, c)];
    el.style.transform = 'translateX(-3px)';
    setTimeout(() => { el.style.transform = ''; }, 120);
    return;
  }

  pushHistory();
  sfxDrop();
  const color = piece.color;
  let gained = 0;
  piece.cells.forEach(([dr, dc]) => {
    run.grid[index(r + dr, c + dc)] = color;
  });
  run.pieces[pieceIndex] = null;
  selected = -1;
  hintPiece = -1;
  hintCells = new Set();

  const { rows, cols, indices } = findLines(run.grid);
  const cleared = rows.length + cols.length;
  if (cleared) {
    indices.forEach((i) => flash.add(i));
    indices.forEach((i) => { run.grid[i] = null; });
    gained += 100 * cleared + 60 * cleared * (cleared - 1);
    run.coins += 2 * cleared;
    run.lines = (run.lines || 0) + cleared;
    if (cleared > 1) sfxCombo();
    else sfxClear();
    setTimeout(sfxCoin, 260);
    showCombo(rows.length, cols.length, gained);
    const bits = [];
    if (rows.length) bits.push(rows.length === 1 ? 'a row' : rows.length + ' rows');
    if (cols.length) bits.push(cols.length === 1 ? 'a column' : cols.length + ' columns');
    setHintLine('Cleared ' + bits.join(' + ') + ' — +' + fmt(gained) + ' points');
  }

  run.score += gained;

  if (!run.pieces.some(Boolean)) {
    run.pieces = newPieces(run.grid, maxTierForRun());
  }

  renderAll();
  save();
  setTimeout(() => { flash = new Set(); renderBoard(); }, 420);
  afterMove();
}

/* ------------------------------------------------------------
   Boosters in play
   ------------------------------------------------------------ */
function useTool(id) {
  if (!run) return;
  const owned = state.inv[id] || 0;
  if (owned <= 0) { offerBuy(id); return; }

  if (id === 'bomb' || id === 'hammer') {
    if (pendingTool === id) {
      pendingTool = null;
      boardEl.classList.remove('tool-active');
      setHintLine('Drag a piece onto the board.');
      renderBoosters();
      return;
    }
    pendingTool = id;
    selected = -1;
    hintCells = new Set();
    boardEl.classList.add('tool-active');
    setHintLine(id === 'bomb' ? 'Tap the board to blast a 3×3 area.' : 'Tap a block to smash it.');
    renderBoosters();
    renderTray();
    return;
  }

  if (id === 'shuffle') {
    state.inv.shuffle -= 1;
    run.pieces = newPieces(run.grid, maxTierForRun());
    selected = -1;
    hintPiece = -1;
    hintCells = new Set();
    toast('Fresh pieces!');
    renderAll();
    save();
    afterMove();
    return;
  }

  if (id === 'undo') {
    if (!run.history.length) { toast('Nothing to undo yet'); return; }
    state.inv.undo -= 1;
    const snap = run.history.pop();
    run.grid = snap.grid;
    run.pieces = snap.pieces;
    run.score = snap.score;
    run.coins = snap.coins;
    run.lines = snap.lines;
    selected = -1;
    toast('Move undone');
    renderAll();
    save();
    return;
  }

  if (id === 'hint') {
    const move = bestMove();
    if (!move) { toast('No move fits — try Shuffle'); return; }
    state.inv.hint -= 1;
    selected = move.pieceIndex;
    hintPiece = move.pieceIndex;
    hintCells = new Set();
    run.pieces[move.pieceIndex].cells.forEach(([dr, dc]) => {
      hintCells.add(index(move.r + dr, move.c + dc));
    });
    renderTray();
    renderBoard();
    save();
    setHintLine('Try this spot — the yellow blocks show the fit.');
    setTimeout(() => { hintCells = new Set(); renderBoard(); }, 2600);
  }
}

function bestMove() {
  if (!run) return null;
  let best = null;
  run.pieces.forEach((piece, pieceIndex) => {
    if (!piece) return;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!canPlace(run.grid, piece, r, c)) continue;
        const probe = run.grid.slice();
        piece.cells.forEach(([dr, dc]) => { probe[index(r + dr, c + dc)] = piece.color; });
        const { rows, cols } = findLines(probe);
        const score = (rows.length + cols.length) * 100 + piece.cells.length;
        if (!best || score > best.score) best = { pieceIndex, r, c, score };
      }
    }
  });
  return best;
}

function applyTool(r, c) {
  if (!run || !pendingTool) return;
  const tool = pendingTool;
  const offsets = tool === 'bomb'
    ? [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 0], [0, 1], [1, -1], [1, 0], [1, 1]]
    : [[0, 0]];

  let hits = 0;
  offsets.forEach(([dr, dc]) => {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return;
    const i = index(rr, cc);
    if (run.grid[i]) { run.grid[i] = null; flash.add(i); hits += 1; }
  });

  if (!hits) { toast('No blocks there — tap a filled block'); return; }

  state.inv[tool] -= 1;
  pendingTool = null;
  boardEl.classList.remove('tool-active');
  setHintLine('Drag a piece onto the board.');
  renderAll();
  save();
  setTimeout(() => { flash = new Set(); renderBoard(); }, 420);
  afterMove();
}

function offerBuy(id) {
  const tool = TOOLS[id];
  showOverlay(`
    <div class="overlay-emoji">${tool.icon}</div>
    <h2>Out of ${tool.name.toLowerCase()}s</h2>
    <p>${tool.desc}<br>You have 🪙 ${fmt(state.coins)} coins.</p>
    <div class="overlay-actions">
      <button class="btn btn-play" data-action="buy" data-tool="${id}">
        <span class="btn-main">Buy for 🪙 ${fmt(tool.cost)}</span>
        <span class="btn-sub">${state.coins >= tool.cost ? 'Instant unlock' : 'Not enough coins yet'}</span>
      </button>
      <button class="btn btn-soft" data-action="close">Maybe later</button>
    </div>
  `);
}

/* ------------------------------------------------------------
   End of a game
   ------------------------------------------------------------ */
function completeLevel() {
  sfxLevelPass();
  setTimeout(sfxCoin, 700);
  const level = run.level;
  const score = run.score;
  const runCoins = run.coins;
  const bonus = 40 + level * 3 + Math.floor(score / 600);
  const totalCoins = runCoins + bonus;

  state.coins += totalCoins;
  state.best = Math.max(state.best, score);
  const nextLevel = Math.min(TOTAL_LEVELS, level + 1);
  state.unlocked = Math.max(state.unlocked, nextLevel);
  state.level = nextLevel;
  state.run = null;
  run = null;
  save();
  renderHome();

  const last = level >= TOTAL_LEVELS;
  showOverlay(`
    <div class="overlay-emoji">🎉</div>
    <h2>Level ${fmt(level)} cleared!</h2>
    <p>${last ? 'You beat all 10,000 levels. Absolute legend.' : 'Next level unlocked — keep the streak going.'}</p>
    <div class="reward-list">
      <div class="reward-row"><span>Level score</span><strong>${fmt(score)}</strong></div>
      <div class="reward-row"><span>Clear bonus</span><strong>🪙 ${fmt(bonus)}</strong></div>
      <div class="reward-row"><span>Coins earned</span><strong>🪙 ${fmt(totalCoins)}</strong></div>
    </div>
    <div class="overlay-actions">
      <button class="btn btn-play" data-action="next-level">
        <span class="btn-main">${last ? 'Play Endless' : 'Continue'}</span>
        <span class="btn-sub">${last ? 'No levels left' : 'Level ' + fmt(nextLevel)}</span>
      </button>
      <button class="btn btn-soft" data-action="shop">Spend coins in shop</button>
      <button class="btn btn-soft" data-action="home">Home</button>
    </div>
  `);
}

function endRun(won) {
  if (!run) return;
  const mode = run.mode;
  const score = run.score;
  const runCoins = run.coins;
  const level = run.level;
  const bonus = mode === 'endless'
    ? 20 + Math.floor(score / 300)
    : 5 + Math.floor(score / 4000);
  const totalCoins = runCoins + bonus;
  const isBest = score > state.best;

  state.coins += totalCoins;
  state.best = Math.max(state.best, score);
  state.run = null;
  run = null;
  save();
  renderHome();
  setTimeout(sfxCoin, 150);

  const title = mode === 'endless' ? 'Run over!' : 'Out of moves';
  showOverlay(`
    <div class="overlay-emoji">${mode === 'endless' ? '🏁' : '😵'}</div>
    <h2>${title}</h2>
    <p>${isBest ? 'New high score! 🏆' : 'Nice try — boosters will help you go further.'}</p>
    <div class="reward-list">
      <div class="reward-row"><span>Score</span><strong>${fmt(score)}</strong></div>
      <div class="reward-row"><span>Best score</span><strong>${fmt(state.best)}</strong></div>
      <div class="reward-row"><span>Coins earned</span><strong>🪙 ${fmt(totalCoins)}</strong></div>
    </div>
    <div class="overlay-actions">
      <button class="btn btn-play" data-action="${mode === 'endless' ? 'endless' : 'retry'}">
        <span class="btn-main">${mode === 'endless' ? 'Play again' : 'Retry level'}</span>
        <span class="btn-sub">${mode === 'endless' ? 'Endless mode' : 'Level ' + fmt(level)}</span>
      </button>
      <button class="btn btn-soft" data-action="shop">Booster shop</button>
      <button class="btn btn-soft" data-action="home">Home</button>
    </div>
  `);
}

/* ------------------------------------------------------------
   Shop
   ------------------------------------------------------------ */
function renderShop() {
  $('shop-coins').textContent = fmt(state.coins);
  const list = $('shop-list');
  list.innerHTML = TOOL_ORDER.map((id) => {
    const tool = TOOLS[id];
    const owned = state.inv[id] || 0;
    const afford = state.coins >= tool.cost;
    return `
      <div class="shop-item">
        <div class="shop-icon">${tool.icon}</div>
        <div class="shop-info">
          <div class="shop-name">${tool.name}${owned ? `<span class="owned">owned ×${owned}</span>` : ''}</div>
          <div class="shop-desc">${tool.desc}</div>
        </div>
        <button class="buy-btn" data-buy="${id}" ${afford ? '' : 'disabled'}>🪙 ${fmt(tool.cost)}</button>
      </div>`;
  }).join('');
}

function buyTool(id) {
  const tool = TOOLS[id];
  if (!tool) return false;
  if (state.coins < tool.cost) { toast('Not enough coins yet'); return false; }
  state.coins -= tool.cost;
  state.inv[id] = (state.inv[id] || 0) + 1;
  save();
  sfxCoin();
  renderShop();
  renderHome();
  renderBoosters();
  updateHud();
  toast(`${tool.icon} ${tool.name} bought!`);
  return true;
}

/* ------------------------------------------------------------
   Level map
   ------------------------------------------------------------ */
function renderLevels() {
  const totalPages = Math.ceil(TOTAL_LEVELS / PER_PAGE);
  levelPage = clamp(levelPage, 1, totalPages);
  const start = (levelPage - 1) * PER_PAGE + 1;
  const end = Math.min(TOTAL_LEVELS, levelPage * PER_PAGE);

  const parts = [];
  for (let l = start; l <= end; l++) {
    const locked = l > state.unlocked;
    const current = l === state.level;
    const cleared = l < state.level && !locked;
    const cls = ['lvl-btn'];
    if (locked) cls.push('locked');
    if (current) cls.push('current');
    else if (cleared) cls.push('done');
    parts.push(`<button class="${cls.join(' ')}" data-level="${l}" ${locked ? 'disabled' : ''}>${locked ? '🔒' : fmt(l)}</button>`);
  }

  $('level-grid').innerHTML = parts.join('');
  $('page-label').textContent = `${fmt(start)} – ${fmt(end)}`;
  $('levels-progress').textContent = `${fmt(Math.max(0, state.unlocked - 1))} cleared`;
  $('levels-coins').textContent = fmt(state.coins);
}

/* ------------------------------------------------------------
   Updates (in-app, no reinstall)
   ------------------------------------------------------------ */
const REMOTE_VERSION_URL = 'https://raw.githubusercontent.com/Samruddhi66/Blockbreak/main/version.json';
const RELEASE_BASE = 'https://github.com/Samruddhi66/Blockbreak/releases/download/';

/* The APK build exposes a small Android bridge; the browser build does not. */
function nativeBridge() {
  const bridge = window.BlockbreakAndroid;
  return bridge && typeof bridge.installApk === 'function' ? bridge : null;
}

let pendingApkUrl = '';

function isNewer(remote, local) {
  const a = String(remote).split('.').map((n) => parseInt(n, 10) || 0);
  const b = String(local).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

async function checkForUpdates(manual) {
  // In the APK the bundled version.json is always "current", so ask GitHub instead.
  const bridge = nativeBridge();
  const url = bridge
    ? REMOTE_VERSION_URL + '?t=' + Date.now()
    : 'version.json?t=' + Date.now();
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('status ' + res.status);
    const data = await res.json();
    if (data && data.version && isNewer(data.version, APP_VERSION)) {
      const apk = data.apk || (RELEASE_BASE + 'v' + data.version + '/Blockbreak-v' + data.version + '.apk');
      showUpdatePopup(data.version, data.notes || '', apk);
      return true;
    }
    if (manual) toast('You are on the latest version ✓');
  } catch (err) {
    if (manual) toast('Could not reach the update server');
  }
  return false;
}

function showUpdatePopup(version, notes, apk) {
  pendingApkUrl = apk || '';
  const bridge = nativeBridge();
  showOverlay(`
    <div class="overlay-emoji">🚀</div>
    <h2>Update available</h2>
    <p>Blockbreak ${version} is ready.${notes ? '<br>' + notes : ''}<br>${bridge
      ? 'The app downloads it for you, then Android installs it in place — no uninstall, and your coins and levels stay.'
      : 'No reinstall needed — tap below and the app updates itself.'}</p>
    <div class="overlay-actions">
      <button class="btn btn-play" data-action="do-update">
        <span class="btn-main">Update now</span>
        <span class="btn-sub">${bridge ? 'One tap, then Install' : 'Takes a few seconds'}</span>
      </button>
      <button class="btn btn-soft" data-action="close">Later</button>
    </div>
  `);
}

function hardReload() {
  const url = new URL(location.href);
  url.searchParams.set('u', Date.now().toString(36));
  location.replace(url.toString());
}

async function applyUpdate() {
  const bridge = nativeBridge();
  if (bridge && pendingApkUrl) {
    showOverlay(`
      <div class="overlay-emoji">⬇️</div>
      <h2>Downloading update…</h2>
      <p>The new version is downloading in the background. When Android opens the installer, tap <strong>Install</strong> — it replaces the old version in place, and your coins, levels and high score all stay.</p>
      <div class="overlay-actions">
        <button class="btn btn-soft" data-action="close">Close</button>
      </div>
    `);
    try { bridge.installApk(pendingApkUrl); } catch (err) { toast('Could not start the download'); }
    return;
  }
  showOverlay(`
    <div class="overlay-emoji">⏳</div>
    <h2>Updating…</h2>
    <p>Hang tight, the app is grabbing the new version.</p>
  `);
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        try { await reg.update(); } catch (err) { /* offline: just reload */ }
        const worker = reg.waiting || reg.installing;
        if (worker) {
          await new Promise((resolve) => {
            const finish = () => resolve();
            worker.addEventListener('statechange', () => {
              if (worker.state === 'activated' || worker.state === 'redundant') finish();
            });
            try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (err) { /* noop */ }
            setTimeout(finish, 2500);
          });
        }
      }
    }
  } catch (err) {
    /* fall through to a plain reload */
  }
  setTimeout(hardReload, 250);
}

/* ------------------------------------------------------------
   Wire up the UI
   ------------------------------------------------------------ */
function wireUi() {
  $('btn-play').addEventListener('click', () => startLevel(state.level));
  $('btn-continue').addEventListener('click', resumeRun);
  $('btn-endless').addEventListener('click', () => { startEndless(); });
  $('btn-levels').addEventListener('click', () => {
    levelPage = Math.ceil(state.level / PER_PAGE);
    renderLevels();
    showScreen('levels');
  });
  $('btn-shop').addEventListener('click', () => {
    renderShop();
    showScreen('shop');
  });

  $('btn-game-back').addEventListener('click', () => {
    if (run) { state.run = run; save(); }
    closeOverlay();
    renderHome();
    showScreen('home');
    if (run) toast('Progress saved — continue any time');
  });

  $('btn-levels-back').addEventListener('click', () => { renderHome(); showScreen('home'); });
  $('btn-shop-back').addEventListener('click', () => { renderHome(); showScreen('home'); });

  $('btn-page-prev').addEventListener('click', () => { levelPage -= 1; renderLevels(); });
  $('btn-page-next').addEventListener('click', () => { levelPage += 1; renderLevels(); });

  const jump = () => {
    const n = parseInt($('level-jump').value, 10);
    if (!n || n < 1 || n > TOTAL_LEVELS) { toast('Enter a level from 1 to 10000'); return; }
    if (n > state.unlocked) { toast('Finish earlier levels to unlock this one'); return; }
    startLevel(n);
  };
  $('btn-jump').addEventListener('click', jump);
  $('level-jump').addEventListener('keydown', (e) => { if (e.key === 'Enter') jump(); });

  $('level-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-level]');
    if (!btn || btn.disabled) return;
    startLevel(parseInt(btn.dataset.level, 10));
  });

  $('shop-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-buy]');
    if (!btn) return;
    buyTool(btn.dataset.buy);
  });

  $('btn-check-update').addEventListener('click', () => checkForUpdates(true));

  boardEl.addEventListener('click', (e) => {
    if (!run || !pendingTool) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    applyTool(parseInt(cell.dataset.r, 10), parseInt(cell.dataset.c, 10));
  });

  $('overlay').addEventListener('click', (e) => {
    if (e.target === $('overlay')) return; // keep focus inside the popup
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'close') { closeOverlay(); return; }
    if (action === 'home') { closeOverlay(); renderHome(); showScreen('home'); return; }
    if (action === 'next-level') { startLevel(state.level); return; }
    if (action === 'retry') { startLevel(run ? run.level : state.level); return; }
    if (action === 'endless') { startEndless(); return; }
    if (action === 'shop') { closeOverlay(); renderShop(); showScreen('shop'); return; }
    if (action === 'buy') {
      const id = btn.dataset.tool;
      if (buyTool(id)) { closeOverlay(); if (!run) { renderShop(); showScreen('shop'); } }
      return;
    }
    if (action === 'do-update') { applyUpdate(); return; }
  });
}

function showDragGhost(piece, r0, c0) {
  clearGhost();
  if (!run || !piece) return;
  const ok = canPlace(run.grid, piece, r0, c0);
  piece.cells.forEach(([dr, dc]) => {
    const r = r0 + dr, c = c0 + dc;
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    const el = cellEls[index(r, c)];
    if (ok) {
      if (!el.classList.contains('filled')) el.classList.add('ghost-ok');
    } else {
      el.classList.add('ghost-bad');
    }
  });
}

function clearGhost() {
  cellEls.forEach((el) => el.classList.remove('ghost-ok', 'ghost-bad'));
}

/* ------------------------------------------------------------
   Boot
   ------------------------------------------------------------ */
let installPrompt = null;

function boot() {
  buildBoard();
  wireUi();

  const restored = normalizeRun(state.run);
  state.run = restored;
  run = null;

  renderHome();
  showScreen('home');
  renderAll();

  if (restored) {
    toast('Saved game found — tap Continue');
  }

  // In-app update checks
  setTimeout(() => checkForUpdates(false), 1200);
  setInterval(() => checkForUpdates(false), 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdates(false);
  });

  // Service worker: makes the app installable and powers self-updates.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    $('btn-install').hidden = false;
  });
  $('btn-install').addEventListener('click', async () => {
    if (!installPrompt) { toast('Use your browser menu → Add to Home screen'); return; }
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (err) { /* noop */ }
    installPrompt = null;
    $('btn-install').hidden = true;
  });
}

document.addEventListener('DOMContentLoaded', boot);
