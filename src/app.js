// ===== 앱: 렌더링 · 게임 루프 · 메뉴 · 에디터 =====
{
const { K } = CORE;
const $ = (id) => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, cell = 40, camX = 0, camY = 0, viewB = 0;
const FLOORM = 1.7;

const PALS = [
  { sky: ['#0b1f3a', '#16506e'], skyD: ['#1d1454', '#0b6a72'], acc: '#5ff2c4', acc2: '#ff8a5c', block: '#0e2e47', blockIn: '#12395a', hi: '#5ff2c4', spA: '#ff7a50', spB: '#ffd36b', ground: '#06142a', hill1: '#0d2a47', hill2: '#103a57', aur: ['#5ff2c4', '#7aa8ff'] },
  { sky: ['#160a2e', '#3b1462'], skyD: ['#2c0a4c', '#0c4038'], acc: '#b6ff3b', acc2: '#ff4fd8', block: '#230d45', blockIn: '#2f1258', hi: '#b6ff3b', spA: '#ff3fcf', spB: '#ffd0f5', ground: '#0e051c', hill1: '#240c42', hill2: '#321158', aur: ['#b6ff3b', '#ff4fd8'] },
  { sky: ['#22050d', '#581322'], skyD: ['#3a0720', '#6e3a06'], acc: '#ffcc33', acc2: '#ff3355', block: '#340a15', blockIn: '#46101e', hi: '#ffcc33', spA: '#ff3355', spB: '#ffe6a0', ground: '#160308', hill1: '#380a15', hill2: '#4a0e1d', aur: ['#ff3355', '#ffcc33'] },
];
const MODE_COL = { hop: '#6cc6ff', jet: '#ff9f43', flip: '#ff5fa2', zip: '#7dff8a' };
const MODE_NAME = { hop: '점프', jet: '로켓', flip: '뒤집기', zip: '지그재그' };
const SPEED_COL = { 0.8: '#7aa8ff', 1: '#7dff8a', 1.2: '#ffd34d', 1.25: '#ffd34d', 1.4: '#ff9f43', 1.5: '#ff5f7a' };

// ---- 저장 ----
const SAVE_KEY = 'toto-beat-run.v1';
let save = { best: {}, coins: {}, tries: {}, vol: 0.8, offset: 0, custom: null };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) {}
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };
AUDIO.setVolume(save.vol);

// ---- 유틸 ----
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const rgba = (h, a) => { const A = hex(h); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; };
const glowCache = {};
function glowSprite(col) {
  if (glowCache[col]) return glowCache[col];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.25, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0));
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return (glowCache[col] = c);
}
function glow(x, y, r, col, a = 1) { if (r <= 0 || a <= 0) return; g.globalAlpha = a; g.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }
const stars = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 140; i++) { const r = R() < 0.9 ? 0.8 + R() : 1.8; x.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.6})`; x.beginPath(); x.arc(R() * 512, R() * 512, r, 0, 7); x.fill(); }
  return c;
})();

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
addEventListener('resize', resize); resize();
const sx = (x) => (x - camX) * cell;
const sy = (y) => viewB - (y - camY + FLOORM) * cell;

// ---- 게임 상태 ----
let state = 'menu', L = null, P = null, simT = 0, level = null, levelKey = '', practice = false, fromEditor = false;
let attempts = 0, best = 0, cps = [], lastCpT = 0, attemptStartT = 0, deadT = 0, wonT = 0;
let held = false, pressQ = 0, pointers = new Set();
let particles = [], rings = [], trail = [], popups = [];
let shake = 0, flash = 0, flashCol = '#ffffff', pulse = 0, dropMix = 0, ceilA = 0, rot = 0, squash = 0, sectionNow = 'intro';
let fb = null; // 오디오 없을 때 대체 시계
let realT = performance.now() / 1000;

function clock() {
  const s = AUDIO.songTime();
  if (s !== null) return s - save.offset / 1000;
  if (!fb) return simT;
  return fb.from + (performance.now() / 1000 - fb.start);
}

function startLevel(json, key, opts = {}) {
  level = json; levelKey = key; practice = !!opts.practice; fromEditor = !!opts.fromEditor;
  L = CORE.prep(json); attempts = 0; cps = []; best = save.best[key] || 0;
  hideAll(); $('hud').hidden = false;
  AUDIO.init();
  beginAttempt();
}
function beginAttempt() {
  attempts++;
  if (!practice) { save.tries[levelKey] = (save.tries[levelKey] || 0) + 1; persist(); }
  const cp = practice && cps.length ? cps[cps.length - 1] : null;
  P = cp ? CORE.clone(cp.P) : CORE.newPlayer(L);
  simT = cp ? cp.t : 0; lastCpT = simT; attemptStartT = simT;
  trail = []; rot = 0; squash = 0; held = pointers.size > 0; pressQ = 0;
  camX = P.x - (W / cell) * 0.32;
  if (cp) countdown(); else goPlay();
}
// 연습 체크포인트·일시정지 후에는 바로 출발하지 않고 3·2·1 카운트다운
let readyT = 0, readyBd = 0.5;
function countdown() {
  state = 'ready'; readyBd = Math.max(0.45, L.beatDur); readyT = readyBd * 3;
  const ctx = AUDIO.init(); if (ctx) for (let i = 0; i < 3; i++) AUDIO.sfx.tick(ctx.currentTime + 0.03 + i * readyBd);
}
function goPlay() {
  const r = AUDIO.start(L, simT);
  fb = r ? null : { from: simT - 0.1, start: performance.now() / 1000 };
  held = pointers.size > 0; pressQ = 0; attemptStartT = simT;
  state = 'play';
}
// 체크포인트 안전 검사: 출발 직후 0.45초는 아무것도 안 눌러도 살아야 하고, 0.8초까지는 (안 누르기/계속 누르기 중 하나로) 살아남는 지점만 저장
function survive(P0, t0, h, steps) {
  const Q = CORE.clone(P0); let t = t0;
  for (let i = 0; i < steps; i++) { t += K.DT; CORE.step(L, Q, t, h, false); if (Q.dead) return false; if (Q.won) return true; }
  return true;
}
function safeSpot(P0, t0) {
  if (!survive(P0, t0, false, 108)) return false;
  return survive(P0, t0, false, 192) || survive(P0, t0, true, 192);
}
function die() {
  state = 'dead'; deadT = practice ? 0.45 : 0.62;
  AUDIO.stop(0.06); AUDIO.sfx.die();
  shake = 0.55; flash = 0.5; flashCol = '#ffffff';
  const col = MODE_COL[P.mode], pal = PALS[L.song.pal];
  burst(P.x, P.y, 46, [col, '#ffffff', pal.acc, pal.acc2], 5, 17, 0.5, 1.0, 0.16, 0);
  rings.push({ x: P.x, y: P.y, r: 0, life: 0.5, max: 0.5, col });
  if (practice) { if (simT - attemptStartT < 0.6 && cps.length > 1) cps.pop(); return; }
  const pct = Math.min(99, Math.floor(P.x / L.endX * 100));
  if (pct > best) { if (best > 0 || pct >= 10) popups.push({ text: `새 기록 ${pct}%`, t: 1.2, big: true }); best = pct; save.best[levelKey] = pct; persist(); }
}
function win() {
  state = 'won'; wonT = 0;
  AUDIO.stop(1.6); AUDIO.sfx.win();
  flash = 0.7; flashCol = PALS[L.song.pal].acc;
  for (let i = 0; i < 90; i++) particles.push({ x: camX + Math.random() * W / cell, y: camY + (H / cell) - FLOORM + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 4, life: 2.5, max: 2.5, col: ['#ffd34d', '#ff5fa2', '#6cc6ff', '#7dff8a', '#ffffff'][i % 5], size: 0.16, g: -3, conf: Math.random() * 6 });
  if (!practice) {
    best = 100; save.best[levelKey] = 100;
    const prev = new Set(save.coins[levelKey] || []); P.coins.forEach(c => prev.add(c)); save.coins[levelKey] = [...prev];
    persist();
  }
  setTimeout(() => { if (state === 'won') showWin(); }, 1500);
}

function burst(x, y, n, cols, s0, s1, l0, l1, size, gr = 20) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = s0 + Math.random() * (s1 - s0), l = l0 + Math.random() * (l1 - l0); particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, col: cols[i % cols.length], size: size * (0.6 + Math.random() * 0.8), g: gr }); }
}
function handleEvents(ev) {
  for (const e of ev) {
    const pal = PALS[L.song.pal];
    switch (e.e) {
      case 'die': die(); return;
      case 'win': win(); return;
      case 'jump': squash = -0.25; break;
      case 'land': squash = 0.3; burst(P.x, P.y - 0.45 * P.gs, 7, ['#ffffff', pal.acc], 1, 4, 0.2, 0.4, 0.08, 10 * P.gs); break;
      case 'flip': burst(P.x, P.y, 10, [MODE_COL.flip, '#ffffff'], 2, 6, 0.2, 0.4, 0.08, 0); break;
      case 'portal': case 'speed': {
        const col = e.o.t === 'M' ? MODE_COL[e.o.p] : e.o.t === 'G' ? (e.o.p > 0 ? '#ffe14d' : '#4dd2ff') : (SPEED_COL[e.o.p] || '#7dff8a');
        rings.push({ x: P.x, y: P.y, r: 0, life: 0.45, max: 0.45, col }); flash = 0.25; flashCol = col; AUDIO.sfx.portal();
        burst(P.x, P.y, 16, [col, '#ffffff'], 3, 9, 0.3, 0.6, 0.1, 0);
        if (e.o.t === 'M') popups.push({ text: MODE_NAME[e.o.p], t: 0.8, col });
        break; }
      case 'pad': burst(e.o.x + 0.5, e.o.y + 0.2, 14, ['#ffe14d', '#ffffff'], 3, 8, 0.25, 0.5, 0.09, 12); squash = -0.3; break;
      case 'ring': rings.push({ x: e.o.x + 0.5, y: e.o.y + 0.5, r: 0, life: 0.35, max: 0.35, col: e.o.p === 'g' ? '#4dd2ff' : '#ffe14d' }); break;
      case 'coin': AUDIO.sfx.coin(); burst(e.o.x + 0.5, e.o.y + 0.5, 20, ['#ffd34d', '#ffffff'], 2, 8, 0.4, 0.8, 0.1, 0); popups.push({ text: '별 코인!', t: 0.9, col: '#ffd34d' }); break;
    }
  }
}

// ---- 물리 진행 ----
function update(dt) {
  if (state === 'play') {
    const target = clock(); let n = 0;
    while (simT + K.DT <= target && n < 240) {
      simT += K.DT; n++;
      if (window.__bot) { const h = window.__bot(simT); if (h && !held) pressQ = 1; held = h; }
      const pressed = pressQ > 0; if (pressed) pressQ--;
      const ev = CORE.step(L, P, simT, held || pressed, pressed);
      if (ev.length) handleEvents(ev);
      if (state !== 'play') break;
      if (practice && simT - lastCpT >= L.beatDur * 4 && (P.grounded || P.mode === 'jet' || P.mode === 'zip') && safeSpot(P, simT)) {
        cps.push({ t: simT, P: CORE.clone(P) }); lastCpT = simT;
      }
    }
    if (target - simT > 0.5) { simT = target; } // 탭 전환 등 큰 지연
  } else if (state === 'ready') {
    const before = Math.ceil(readyT / readyBd);
    readyT -= dt;
    if (readyT <= 0) { popups.push({ text: '출발!', t: 0.6, col: '#7dff8a', big: true }); goPlay(); }
    else if (Math.ceil(readyT / readyBd) !== before) pulse = 1;
  } else if (state === 'dead') {
    deadT -= dt; if (deadT <= 0) beginAttempt();
  } else if (state === 'won') {
    wonT += dt; P.x += (12 + wonT * 30) * dt; P.y += (2 + wonT * 8) * dt;
  }
  // 시각 상태
  const vis = state === 'play' || state === 'dead' || state === 'won' || state === 'pause' || state === 'ready';
  if (vis && P) {
    if (state !== 'won') camX = P.x - (W / cell) * 0.32;
    const corr = P.mode !== 'hop' || P.gs < 0;
    ceilA += ((corr ? 1 : 0) - ceilA) * Math.min(1, dt * 6);
    const viewH = H / cell;
    const ty = corr ? 0 : Math.max(0, P.y - (viewH - FLOORM) * 0.6);
    camY += (ty - camY) * Math.min(1, dt * 5);
    const t = Math.max(0, simT), bd = L.beatDur, beat = t / bd;
    sectionNow = CORE.sectionAt(L, beat);
    const en = { intro: 0.35, verse: 0.6, build: 0.75, drop: 1, break: 0.2, outro: 0.3, end: 0 }[sectionNow] || 0.3;
    pulse = state === 'play' ? Math.exp(-(beat % 1) * 6) * en : pulse * 0.9;
    dropMix += ((sectionNow === 'drop' ? 1 : 0) - dropMix) * Math.min(1, dt * 2.5);
    if (state === 'play') {
      if (P.mode === 'hop') { if (!P.grounded) rot += dt * (Math.PI * 2 / 0.42) * P.gs; else rot += (Math.round(rot / (Math.PI * 2)) * Math.PI * 2 - rot) * Math.min(1, dt * 22); }
      else if (P.mode === 'flip') rot += dt * L.v0 * 1.4 * P.gs;
      else rot = 0;
      trail.push({ x: P.x, y: P.y }); if (trail.length > 28) trail.shift();
      if (P.mode === 'jet' && held && Math.random() < 0.8) particles.push({ x: P.x - 0.7, y: P.y - 0.05 * P.gs, vx: -6 - Math.random() * 4, vy: (Math.random() - 0.5) * 3, life: 0.35, max: 0.35, col: Math.random() < 0.5 ? '#ffd34d' : '#ff6a3d', size: 0.14, g: 0 });
      if (P.mode === 'hop' && P.grounded && Math.random() < 0.35) particles.push({ x: P.x - 0.4, y: P.y - 0.5 * P.gs, vx: -2 - Math.random() * 2, vy: Math.random() * 1.5 * P.gs, life: 0.3, max: 0.3, col: PALS[L.song.pal].acc, size: 0.06, g: 0 });
    }
  }
  squash *= Math.pow(0.0005, dt);
  shake *= Math.pow(0.002, dt); flash *= Math.pow(0.004, dt);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= (p.g || 0) * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
  for (const r of rings) { r.life -= dt; r.r = (1 - r.life / r.max) * 2.6; }
  rings = rings.filter(r => r.life > 0);
  for (const p of popups) p.t -= dt;
  popups = popups.filter(p => p.t > 0);
}

// ---- 렌더링 ----
function drawBackground(pal, scrollX) {
  const sk = g.createLinearGradient(0, 0, 0, H);
  sk.addColorStop(0, mix(pal.sky[0], pal.skyD[0], dropMix)); sk.addColorStop(1, mix(pal.sky[1], pal.skyD[1], dropMix));
  g.fillStyle = sk; g.fillRect(0, 0, W, H);
  const so = (scrollX * cell * 0.04) % 512;
  g.globalAlpha = 0.8; for (let x = -so; x < W; x += 512) for (let y = 0; y < H; y += 512) g.drawImage(stars, x, y); g.globalAlpha = 1;
  // 오로라
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 2; k++) {
    g.strokeStyle = rgba(pal.aur[k], 0.07 + pulse * 0.07); g.lineWidth = H * (0.09 - k * 0.025); g.lineCap = 'round';
    g.beginPath();
    for (let px = -40; px <= W + 40; px += 30) {
      const wx = px + scrollX * cell * (0.08 + k * 0.04);
      const y = H * (0.22 + k * 0.1) + Math.sin(wx * 0.0035 + realT * 0.35 + k * 2) * H * 0.07 + Math.sin(wx * 0.011 - realT * 0.6) * H * 0.02;
      px < 0 ? g.moveTo(px, y) : g.lineTo(px, y);
    }
    g.stroke();
  }
  glow(W * 0.5, sy(0), W * 0.55, pal.acc, 0.12 + pulse * 0.25);
  g.globalCompositeOperation = 'source-over';
  // 언덕 2겹 (패럴랙스)
  hills(scrollX, 0.18, 3.2, 3.5, pal.hill1, 1.3, 2.2, false);
  hills(scrollX, 0.42, 1.2, 2.6, pal.hill2, 4.1, 1.5, true);
}
function hills(scrollX, par, base, amp, col, seed, step, crystal) {
  const off = scrollX * par, baseY = sy(0) + camY * cell * (1 - par) * 0.6;
  g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
  const w0 = Math.floor(off / step) * step;
  for (let wx = w0 - step; (wx - off) * cell < W + step * cell; wx += step) {
    let h = base + amp * (0.5 + 0.5 * Math.sin(wx * 0.13 + seed) * Math.cos(wx * 0.047 + seed * 2));
    if (crystal && Math.round(wx / step) % 2) h *= 0.55;
    g.lineTo((wx - off) * cell, baseY - h * cell);
  }
  g.lineTo(W, H); g.closePath(); g.fill();
}
function drawGround(pal) {
  const fy = sy(0);
  g.fillStyle = pal.ground; g.fillRect(0, fy, W, H - fy);
  g.strokeStyle = rgba(pal.hi, 0.12); g.lineWidth = 1;
  const o = (camX % 2) * cell;
  g.beginPath(); for (let x = -o; x < W; x += cell * 2) { g.moveTo(x, fy); g.lineTo(x - cell * 0.8, H); } g.stroke();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rgba(pal.hi, 0.18 + pulse * 0.3); g.fillRect(0, fy - 3, W, 8);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = mix(pal.hi, '#ffffff', 0.4); g.fillRect(0, fy - 1.5, W, 3);
  if (ceilA > 0.02) {
    const cy = sy(K.CEIL);
    g.globalAlpha = ceilA; g.fillStyle = pal.ground; g.fillRect(0, 0, W, cy);
    g.fillStyle = mix(pal.hi, '#ffffff', 0.4); g.fillRect(0, cy - 1.5, W, 3);
    g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(pal.hi, 0.18 + pulse * 0.3); g.fillRect(0, cy - 5, W, 8); g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }
}
function drawGate(o, pal) {
  const x = sx(o.x + 0.5), y0 = sy(0), y1 = sy(K.CEIL);
  const col = o.t === 'M' ? MODE_COL[o.p] : o.t === 'G' ? (o.p > 0 ? '#ffe14d' : '#4dd2ff') : o.t === 'V' ? (SPEED_COL[o.p] || '#7dff8a') : '#ffffff';
  g.globalCompositeOperation = 'lighter';
  const gr = g.createLinearGradient(x - cell * 0.7, 0, x + cell * 0.7, 0);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.5, rgba(col, 0.32 + pulse * 0.2)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - cell * 0.7, y1, cell * 1.4, y0 - y1);
  g.fillStyle = rgba(col, 0.9); g.fillRect(x - 1.5, y1, 3, y0 - y1);
  const cy = sy(o.t === 'E' ? 5 : 5);
  glow(x, cy, cell * 1.6, col, 0.6);
  g.globalCompositeOperation = 'source-over';
  // 아이콘 원판
  g.fillStyle = 'rgba(8,10,30,0.75)'; g.beginPath(); g.arc(x, cy, cell * 0.62, 0, 7); g.fill();
  g.strokeStyle = col; g.lineWidth = Math.max(2, cell * 0.09); g.stroke();
  g.save(); g.translate(x, cy); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(2, cell * 0.08); g.lineCap = 'round'; g.lineJoin = 'round';
  const s = cell * 0.3;
  g.beginPath();
  if (o.t === 'M') {
    if (o.p === 'hop') { g.moveTo(-s, s * 0.6); g.quadraticCurveTo(0, -s * 1.6, s, s * 0.6); }
    else if (o.p === 'jet') { g.moveTo(-s, s * 0.5); g.lineTo(s, 0); g.lineTo(-s, -s * 0.5); g.closePath(); }
    else if (o.p === 'flip') { g.moveTo(0, -s); g.lineTo(0, s); g.moveTo(-s * 0.5, -s * 0.5); g.lineTo(0, -s); g.lineTo(s * 0.5, -s * 0.5); g.moveTo(-s * 0.5, s * 0.5); g.lineTo(0, s); g.lineTo(s * 0.5, s * 0.5); }
    else { g.moveTo(-s, s * 0.5); g.lineTo(-s * 0.33, -s * 0.5); g.lineTo(s * 0.33, s * 0.5); g.lineTo(s, -s * 0.5); }
    g.stroke();
  } else if (o.t === 'G') { const d = o.p > 0 ? 1 : -1; g.moveTo(-s * 0.7, -s * 0.3 * d); g.lineTo(0, s * 0.6 * d); g.lineTo(s * 0.7, -s * 0.3 * d); g.stroke(); }
  else if (o.t === 'V') { const n = o.p < 1 ? 1 : o.p < 1.2 ? 2 : o.p < 1.45 ? 3 : 4; for (let i = 0; i < n; i++) { const ox = (i - (n - 1) / 2) * s * 0.5; g.moveTo(ox - s * 0.25, -s * 0.5); g.lineTo(ox + s * 0.2, 0); g.lineTo(ox - s * 0.25, s * 0.5); } g.stroke(); }
  else { // 결승선: 체크 무늬 깃발
    g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.fillRect(-s * 0.6 + i * s * 0.4, -s * 0.6 + j * s * 0.4, s * 0.4, s * 0.4);
    g.fillRect(-s * 0.65, -s * 0.6, s * 0.08, s * 1.4);
  }
  g.restore();
}
function drawObj(o, pal, collected) {
  const x = sx(o.x), y = sy(o.y);
  switch (o.t) {
    case 'B': {
      const w = o.w * cell, h = o.h * cell, top = y - h;
      g.fillStyle = pal.block; g.fillRect(x, top, w, h);
      g.fillStyle = pal.blockIn; const m = cell * 0.18;
      for (let i = 0; i < o.w; i++) for (let j = 0; j < o.h; j++) g.fillRect(x + i * cell + m, top + j * cell + m, cell - m * 2, cell - m * 2);
      g.strokeStyle = rgba(pal.hi, 0.85); g.lineWidth = 2; g.strokeRect(x + 1, top + 1, w - 2, h - 2);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(pal.hi, 0.25 + pulse * 0.25); g.fillRect(x, top - 2, w, 5); g.globalCompositeOperation = 'source-over';
      break; }
    case 'S': case 's': case 'D': {
      const down = o.t === 'D', hh = (o.t === 's' ? 0.5 : 1) * cell * (1 + pulse * 0.05);
      const bx = x + cell * 0.08, bw = cell * 0.84, base = down ? y - cell : y, tip = down ? base + hh : base - hh, mid = bx + bw / 2;
      g.fillStyle = pal.spA; g.beginPath(); g.moveTo(bx, base); g.lineTo(mid, tip); g.lineTo(mid, base); g.closePath(); g.fill();
      g.fillStyle = pal.spB; g.beginPath(); g.moveTo(mid, base); g.lineTo(mid, tip); g.lineTo(bx + bw, base); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx, base); g.lineTo(mid, tip); g.lineTo(bx + bw, base); g.stroke();
      g.globalCompositeOperation = 'lighter'; glow(mid, tip, cell * 0.35, pal.spB, 0.35 + pulse * 0.4); g.globalCompositeOperation = 'source-over';
      break; }
    case 'P': {
      const cx = x + cell / 2, b = y, r = cell * 0.42;
      // 위로 솟는 빛기둥 + 화살표: "밟으면 높이 튀어 올라요"
      const colH = cell * 2.5, gr = g.createLinearGradient(0, b, 0, b - colH);
      gr.addColorStop(0, 'rgba(255,225,77,0.35)'); gr.addColorStop(1, 'rgba(255,225,77,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(x + cell * 0.12, b - colH, cell * 0.76, colH);
      g.strokeStyle = 'rgba(255,240,170,0.9)'; g.lineWidth = Math.max(2, cell * 0.07); g.lineCap = 'round';
      for (let k = 0; k < 2; k++) { const ph = ((realT * 1.6 + k * 0.5) % 1), ay = b - cell * (0.5 + ph * 1.8); g.globalAlpha = 1 - ph;
        g.beginPath(); g.moveTo(cx - cell * 0.22, ay + cell * 0.14); g.lineTo(cx, ay - cell * 0.08); g.lineTo(cx + cell * 0.22, ay + cell * 0.14); g.stroke(); }
      g.globalAlpha = 1;
      glow(cx, b - r * 0.3, cell * (0.9 + pulse * 0.3), '#ffe14d', 0.7); g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ffe14d'; g.beginPath(); g.ellipse(cx, b, r, r * 0.5, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#fff6c0'; g.beginPath(); g.ellipse(cx, b - r * 0.12, r * 0.55, r * 0.2, 0, Math.PI, 0); g.fill();
      break; }
    case 'R': {
      if (collected) break;
      const cx = x + cell / 2, cy = y - cell / 2, col = o.p === 'g' ? '#4dd2ff' : '#ffe14d', r = cell * (0.36 + pulse * 0.05);
      g.globalCompositeOperation = 'lighter'; glow(cx, cy, cell * 1.1, col, 0.55); g.globalCompositeOperation = 'source-over';
      g.strokeStyle = col; g.lineWidth = cell * 0.11; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = cell * 0.04; g.beginPath(); g.arc(cx, cy, r, realT * 3, realT * 3 + 1.4); g.stroke();
      g.fillStyle = rgba(col, 0.35); g.beginPath(); g.arc(cx, cy, r * 0.55, 0, 7); g.fill();
      break; }
    case 'C': {
      const cx = x + cell / 2, cy = y - cell / 2 + Math.sin(realT * 3 + o.x) * cell * 0.08, sc = Math.cos(realT * 2.5 + o.x);
      if (!collected) { g.globalCompositeOperation = 'lighter'; glow(cx, cy, cell * 1.2, '#ffd34d', 0.6); g.globalCompositeOperation = 'source-over'; }
      g.save(); g.translate(cx, cy); g.scale(Math.max(0.15, Math.abs(sc)), 1); g.globalAlpha = collected ? 0.25 : 1;
      star(0, 0, cell * 0.42, cell * 0.2, '#ffd34d', '#fff3b0'); g.restore(); g.globalAlpha = 1;
      break; }
    case 'M': case 'G': case 'V': case 'E': drawGate(o, pal); break;
  }
}
function star(x, y, R, r, fill, line) {
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath();
  g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = 2; g.stroke();
}
function drawObjects(pal, x0, x1) {
  const pass = (fn) => CORE.forRange(L, x0, x1, fn);
  pass(o => { if ('MGVE'.includes(o.t)) drawObj(o, pal); });
  pass(o => { if (!'MGVE'.includes(o.t)) drawObj(o, pal, P && (o.t === 'C' ? P.coins.includes(o.i) : o.t === 'R' ? P.used[o.i] : false)); });
}

// 캐릭터 토토
function drawFace(r, look = 1) {
  // 몸
  const gr = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#d7efff'); gr.addColorStop(1, '#8fcbff');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.strokeStyle = '#2f7fd0'; g.lineWidth = Math.max(2, r * 0.12); g.stroke();
  // 눈
  for (const ex of [-0.05, 0.42]) {
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(r * ex, -r * 0.12, r * 0.2, r * 0.27, 0, 0, 7); g.fill();
    g.fillStyle = '#1b2440'; g.beginPath(); g.ellipse(r * (ex + 0.07 * look), -r * 0.08, r * 0.11, r * 0.16, 0, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(r * (ex + 0.1 * look), -r * 0.16, r * 0.045, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(255,120,160,0.55)'; g.beginPath(); g.ellipse(-r * 0.38, r * 0.22, r * 0.14, r * 0.08, 0, 0, 7); g.ellipse(r * 0.7, r * 0.22, r * 0.1, r * 0.07, 0, 0, 7); g.fill();
  g.strokeStyle = '#1b2440'; g.lineWidth = Math.max(1.5, r * 0.07); g.beginPath(); g.arc(r * 0.2, r * 0.25, r * 0.14, 0.2, Math.PI - 0.2); g.stroke();
}
function drawAntenna(r, swing) {
  g.strokeStyle = '#2f7fd0'; g.lineWidth = Math.max(2, r * 0.1); g.lineCap = 'round';
  const tx = -swing * r * 0.5, ty = -r * 1.55;
  g.beginPath(); g.moveTo(0, -r * 0.95); g.quadraticCurveTo(tx * 0.2, -r * 1.3, tx, ty); g.stroke();
  g.globalCompositeOperation = 'lighter'; glow(tx, ty, r * 0.9, '#ffd34d', 0.8); g.globalCompositeOperation = 'source-over';
  star(tx, ty, r * 0.3, r * 0.14, '#ffd34d', '#fff3b0');
}
function drawToto(x, y, r, mode, opt = {}) {
  g.save(); g.translate(x, y);
  const gs = opt.gs || 1, vy = opt.vy || 0;
  if (mode === 'hop') {
    const sq = opt.squash || 0;
    g.scale(1 + sq * 0.6, 1 - sq * 0.6); if (gs < 0) g.scale(1, -1);
    g.rotate(opt.rot || 0); drawAntenna(r, Math.max(-1, Math.min(1, vy / 15))); drawFace(r);
  } else if (mode === 'jet') {
    g.rotate(-Math.atan2(vy, 14) * 0.8); if (gs < 0) g.scale(1, -1);
    // 로켓 캡슐
    g.fillStyle = '#ff9f43'; g.beginPath(); g.ellipse(0, r * 0.35, r * 1.35, r * 0.55, 0, 0, 7); g.fill();
    g.strokeStyle = '#a34a12'; g.lineWidth = r * 0.1; g.stroke();
    g.fillStyle = '#ffd34d'; g.fillRect(-r * 1.1, r * 0.25, r * 2.2, r * 0.16);
    g.fillStyle = '#ff6a3d'; g.beginPath(); g.moveTo(-r * 1.2, r * 0.1); g.lineTo(-r * 1.7, -r * 0.35); g.lineTo(-r * 1.55, r * 0.45); g.closePath(); g.fill();
    g.save(); g.translate(r * 0.1, -r * 0.2); g.scale(0.72, 0.72); drawAntenna(r, Math.max(-1, Math.min(1, vy / 8))); drawFace(r); g.restore();
  } else if (mode === 'flip') {
    if (gs < 0) g.scale(1, -1);
    g.save(); g.rotate(opt.rot || 0); g.strokeStyle = '#ff5fa2'; g.lineWidth = r * 0.24; g.setLineDash([r * 0.42, r * 0.28]); g.beginPath(); g.arc(0, 0, r * 1.05, 0, 7); g.stroke(); g.setLineDash([]); g.restore();
    g.globalCompositeOperation = 'lighter'; glow(0, 0, r * 1.8, '#ff5fa2', 0.35); g.globalCompositeOperation = 'source-over';
    g.scale(0.8, 0.8); drawFace(r);
  } else {
    const a = -Math.atan2(vy, opt.v || 10);
    g.rotate(a);
    g.fillStyle = '#7dff8a'; g.beginPath(); g.moveTo(r * 1.2, 0); g.lineTo(-r * 0.9, -r * 0.8); g.lineTo(-r * 0.5, 0); g.lineTo(-r * 0.9, r * 0.8); g.closePath(); g.fill();
    g.strokeStyle = '#1f8a3a'; g.lineWidth = r * 0.12; g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(r * 0.25, -r * 0.08, r * 0.22, r * 0.26, 0, 0, 7); g.fill();
    g.fillStyle = '#1b2440'; g.beginPath(); g.arc(r * 0.33, -r * 0.05, r * 0.12, 0, 7); g.fill();
  }
  g.restore();
}
function drawTrail() {
  if (trail.length < 2) return;
  const col = MODE_COL[P.mode];
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const a = i / trail.length;
    g.strokeStyle = rgba(col, a * (P.mode === 'zip' ? 0.9 : 0.45)); g.lineWidth = cell * (P.mode === 'zip' ? 0.3 : 0.5) * a;
    g.beginPath(); g.moveTo(sx(trail[i - 1].x), sy(trail[i - 1].y)); g.lineTo(sx(trail[i].x), sy(trail[i].y)); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
}
function drawParticles() {
  g.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max), x = sx(p.x), y = sy(p.y), s = p.size * cell;
    if (p.conf !== undefined) { g.globalAlpha = Math.min(1, a * 2); g.fillStyle = p.col; g.save(); g.translate(x, y); g.rotate(realT * 4 + p.conf); g.fillRect(-s, -s * 0.5, s * 2, s); g.restore(); continue; }
    g.globalAlpha = a; g.fillStyle = p.col; g.fillRect(x - s / 2, y - s / 2, s, s);
  }
  g.globalAlpha = 1;
  for (const r of rings) { g.strokeStyle = rgba(r.col, r.life / r.max); g.lineWidth = cell * 0.18 * (r.life / r.max); g.beginPath(); g.arc(sx(r.x), sy(r.y), r.r * cell, 0, 7); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
}
function drawHUD(pal) {
  const pct = Math.max(0, Math.min(100, P.x / L.endX * 100));
  const bw = Math.min(W * 0.46, 420), bx = (W - bw) / 2, by = 16;
  g.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(bx, by, bw, 12, 6); g.fill();
  g.fillStyle = pal.acc; roundRect(bx, by, Math.max(12, bw * pct / 100), 12, 6); g.fill();
  if (!practice && best > 0) { g.fillStyle = '#ffffff'; g.fillRect(bx + bw * best / 100 - 1, by - 3, 2, 18); }
  g.font = `20px Jua, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  g.fillText(`${Math.floor(pct)}%`, bx + bw + 10, by + 7);
  g.textAlign = 'left'; g.font = `18px Jua, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText(`시도 ${attempts}`, 16, 24);
  if (practice) { g.fillStyle = '#7dff8a'; g.fillText('연습 모드', 16, 48); }
  for (const c of cps) { if (state === 'ready' && c === cps[cps.length - 1]) continue; const x = sx(c.P.x), y = sy(c.P.y); if (x < -20 || x > W + 20) continue; g.fillStyle = '#7dff8a'; g.beginPath(); g.moveTo(x, y - cell * 0.35); g.lineTo(x + cell * 0.22, y); g.lineTo(x, y + cell * 0.35); g.lineTo(x - cell * 0.22, y); g.closePath(); g.globalAlpha = 0.7; g.fill(); g.globalAlpha = 1; }
  if (state === 'ready') {
    const n = Math.ceil(readyT / readyBd), f = (readyT / readyBd) % 1, sc = 1 + f * 0.35;
    g.save(); g.translate(W / 2, H * 0.42); g.scale(sc, sc); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${Math.round(Math.min(W, H) * 0.22)}px "Black Han Sans", Jua, sans-serif`;
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.strokeText(String(n), 0, 0); g.fillStyle = pal.acc; g.fillText(String(n), 0, 0);
    g.font = '22px Jua, sans-serif'; g.fillStyle = '#ffffff'; g.lineWidth = 5; g.strokeText('준비!', 0, Math.min(W, H) * 0.16); g.fillText('준비!', 0, Math.min(W, H) * 0.16);
    g.restore(); g.textBaseline = 'middle';
  }
  let py = H * 0.3;
  g.textAlign = 'center';
  for (const p of popups) {
    const a = Math.min(1, p.t * 3), s = p.big ? 44 : 30;
    g.globalAlpha = a; g.font = `${s}px "Black Han Sans", Jua, sans-serif`;
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.strokeText(p.text, W / 2, py); g.fillStyle = p.col || '#ffffff'; g.fillText(p.text, W / 2, py);
    py += s + 8;
  }
  g.globalAlpha = 1;
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function render() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  viewB = H;
  if (state === 'menu' || state === 'settings' || state === 'calib' || !L) return renderMenu();
  if (state === 'edit' || state === 'code') return renderEditor();
  const pal = PALS[L.song.pal];
  cell = Math.min(H / 12.8, W / 15);
  const sh = shake * cell;
  const zoom = 1 + pulse * 0.018 * dropMix;
  g.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * ((Math.random() - 0.5) * sh - W * (zoom - 1) * 0.3), DPR * ((Math.random() - 0.5) * sh - H * (zoom - 1) * 0.6));
  drawBackground(pal, camX);
  drawObjects(pal, camX - 2, camX + W / cell + 2);
  drawGround(pal);
  drawTrail();
  if (state !== 'dead') drawToto(sx(P.x), sy(P.y), cell * 0.5, P.mode, { rot, squash, gs: P.gs, vy: P.vy, v: CORE.vAt(L, simT) });
  drawParticles();
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (flash > 0.01) { g.fillStyle = rgba(flashCol.startsWith('#') ? flashCol : '#ffffff', flash * 0.5); g.fillRect(0, 0, W, H); }
  drawHUD(pal);
  if (state === 'pause') { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, W, H); }
}
let menuPal = 0;
function renderMenu() {
  const pal = PALS[menuPal];
  cell = Math.min(H / 12.8, W / 15); camY = 0; ceilA = 0;
  const scroll = realT * 3; camX = scroll;
  pulse = Math.exp(-((realT * 2) % 1) * 5) * 0.5; dropMix = 0.3 + 0.3 * Math.sin(realT * 0.3);
  drawBackground(pal, scroll);
  drawGround(pal);
  const ph = (realT * 2) % 1, hop = 4 * ph * (1 - ph) * 2.2;
  const tx = W < 700 ? W * 0.5 : W * 0.24, ty = sy(hop + 0.5);
  g.globalCompositeOperation = 'lighter'; glow(tx, ty, cell * 3, '#6cc6ff', 0.25); g.globalCompositeOperation = 'source-over';
  drawToto(tx, ty, cell * (W < 700 ? 0.9 : 1.3), 'hop', { rot: ph < 0.95 ? ph * Math.PI * 2 : 0, squash: ph > 0.93 ? 0.2 : 0, vy: (0.5 - ph) * 20 });
}

// ---- 에디터 ----
const TOOLS = [['B', '블록'], ['S', '가시'], ['s', '작은 가시'], ['D', '천장 가시'], ['P', '점프 패드'], ['Ry', '점프 링'], ['Rg', '중력 링'], ['C', '별 코인'],
  ['Mhop', '점프 게이트'], ['Mjet', '로켓 게이트'], ['Mflip', '뒤집기 게이트'], ['Mzip', '지그재그 게이트'], ['G-1', '중력 위로'], ['G1', '중력 아래로'],
  ['V0.8', '느리게'], ['V1', '보통 속도'], ['V1.25', '빠르게'], ['V1.5', '아주 빠르게'], ['E', '결승선'], ['X', '지우개']];
let edTool = 'B', edCamX = -3, edDown = false, edLast = '';
let ed = save.custom || { name: '내 레벨', song: 0, objects: [['E', 160, 0, 1, 10]] };
const edSave = () => { save.custom = ed; persist(); L = CORE.prep(ed); };
function edWorld(e) { const r = cv.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; return { x: edCamX + px / cell, y: camY - FLOORM + (viewB - py) / cell }; }
function edApply(w) {
  const cx = Math.floor(w.x), cy = Math.max(0, Math.min(K.CEIL - 1, Math.floor(w.y)));
  if (cx < 2) return;
  const key = edTool + cx + ',' + cy; if (key === edLast) return; edLast = key;
  const isGate = (t) => 'MGVE'.includes(t);
  const t = edTool[0];
  if (edTool === 'X') {
    ed.objects = ed.objects.filter(o => { if (isGate(o[0])) return Math.floor(o[1]) !== cx; const w2 = o[3] ?? 1, h2 = o[4] ?? 1; return !(cx >= Math.floor(o[1]) && cx < o[1] + w2 && cy >= Math.floor(o[2]) && cy < o[2] + h2); });
  } else if (isGate(t)) {
    ed.objects = ed.objects.filter(o => !(isGate(o[0]) && Math.floor(o[1]) === cx) && !(t === 'E' && o[0] === 'E'));
    const p = edTool.slice(1); const o = [t, cx, 0, 1, 10];
    if (t === 'M') o.push(p); else if (t === 'G' || t === 'V') o.push(+p);
    ed.objects.push(o);
  } else {
    ed.objects = ed.objects.filter(o => isGate(o[0]) || !(Math.floor(o[1]) === cx && Math.floor(o[2]) === cy));
    if (t === 'R') ed.objects.push(['R', cx, cy, 1, 1, edTool[1]]); else ed.objects.push([t, cx, t === 'D' ? Math.max(cy, 0) : cy]);
  }
  ed.objects.sort((a, b) => a[1] - b[1]);
  edSave(); AUDIO.sfx.click();
}
function renderEditor() {
  L = L && L.json === ed ? L : CORE.prep(ed);
  const pal = PALS[L.song.pal];
  viewB = H - ($('edBar').offsetHeight || 120); cell = Math.min((viewB - 8) / (K.CEIL + FLOORM + 0.4), W / 14); camY = 0; camX = edCamX; ceilA = 1; pulse = 0; dropMix = 0; P = null;
  drawBackground(pal, camX);
  // 격자
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath();
  for (let x = Math.floor(camX); x < camX + W / cell + 1; x++) { g.moveTo(sx(x), sy(0)); g.lineTo(sx(x), sy(K.CEIL)); }
  for (let y = 0; y <= K.CEIL; y++) { g.moveTo(0, sy(y)); g.lineTo(W, sy(y)); }
  g.stroke();
  const bd = L.beatDur; g.font = '13px Jua, sans-serif'; g.textAlign = 'center';
  for (let b = Math.max(0, Math.floor(CORE.tAt(L, camX) / bd)); ; b++) {
    const x = CORE.xAt(L, b * bd); if (x > camX + W / cell + 1) break;
    g.strokeStyle = b % 4 === 0 ? rgba(pal.acc, 0.5) : 'rgba(255,255,255,0.16)'; g.lineWidth = b % 4 === 0 ? 2 : 1;
    g.beginPath(); g.moveTo(sx(x), sy(0)); g.lineTo(sx(x), sy(K.CEIL)); g.stroke();
    if (b % 4 === 0) { g.fillStyle = pal.acc; g.fillText(`${b / 4 + 1}마디`, sx(x), sy(K.CEIL) - 10); }
  }
  drawObjects(pal, camX - 2, camX + W / cell + 2);
  drawGround(pal);
  drawToto(sx(0), sy(0.5), cell * 0.5, 'hop', {});
}

// ---- 입력 ----
function press() {
  if (state === 'play') { held = true; pressQ = Math.min(pressQ + 1, 2); }
}
function release() { if (pointers.size === 0) held = false; }
const isUI = (e) => e.target.closest && e.target.closest('.ui');
addEventListener('pointerdown', (e) => {
  if (isUI(e)) return;
  if (state === 'edit') { edDown = true; edLast = ''; edApply(edWorld(e)); return; }
  pointers.add(e.pointerId); press();
}, { passive: true });
addEventListener('pointermove', (e) => { if (state === 'edit' && edDown && 'BXSD'.includes(edTool[0]) && !isUI(e)) edApply(edWorld(e)); }, { passive: true });
const up = (e) => { edDown = false; pointers.delete(e.pointerId); release(); };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
  const k = e.code;
  if ((k === 'Space' || k === 'Enter') && state !== 'play' && e.target.closest && e.target.closest('button,label')) return; // 포커스된 버튼은 기본 동작
  if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') { e.preventDefault(); if (!e.repeat) { pointers.add('k'); press(); } }
  if ((k === 'Escape' || k === 'KeyP') && (state === 'play' || state === 'ready' || state === 'dead')) pause();
  else if (k === 'Escape' && state === 'pause') resume();
  if (k === 'KeyR' && (state === 'play' || state === 'ready')) { AUDIO.stop(0.03); beginAttempt(); }
  if (state === 'edit') { if (k === 'ArrowRight') edPan(4); if (k === 'ArrowLeft') edPan(-4); }
});
addEventListener('keyup', (e) => { if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { pointers.delete('k'); release(); } });
addEventListener('wheel', (e) => { if (state === 'edit') edPan((e.deltaY + e.deltaX) / 30); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });

// ---- 화면 전환 ----
const OVS = ['menu', 'pauseOv', 'winOv', 'setOv', 'edBar', 'codeOv', 'hud', 'calOv'];
function hideAll() { OVS.forEach(id => $(id).hidden = true); }
let pausedDead = false;
function pause() { if (state !== 'play' && state !== 'ready' && state !== 'dead') return; pausedDead = state === 'dead'; state = 'pause'; AUDIO.stop(0.05); held = false; pointers.clear(); $('pauseOv').hidden = false; }
function resume() { $('pauseOv').hidden = true; if (pausedDead) beginAttempt(); else countdown(); }
function toMenu() { AUDIO.stop(0.1); hideAll(); if (fromEditor) return openEditor(); state = 'menu'; buildMenu(); $('menu').hidden = false; }
function showWin() {
  $('hud').hidden = true;
  const coinTotal = L.objs.filter(o => o.t === 'C').length;
  $('winTitle').textContent = practice ? '연습 완주!' : '클리어!';
  $('winInfo').textContent = practice ? '이제 연습 모드를 끄고 실전에 도전해 보세요.' : `${attempts}번 만에 성공  ·  별 코인 ${P.coins.length}/${coinTotal}`;
  const idx = levelKey.startsWith('L') ? +levelKey.slice(1) : -1;
  $('btnNext').hidden = fromEditor || idx < 0 || idx >= CORE.LEVELS.length - 1;
  $('winOv').hidden = false;
}
const DIFF = ['', '쉬움', '보통', '어려움'];
function buildMenu() {
  const list = CORE.LEVELS.map((lv, i) => ({ lv, key: 'L' + i, diff: lv.diff }));
  if (save.custom) list.push({ lv: save.custom, key: 'custom', diff: 0 });
  $('levels').innerHTML = list.map(({ lv, key, diff }, i) => {
    const b = save.best[key] || 0, total = lv.objects.filter(o => o[0] === 'C').length, got = (save.coins[key] || []).length;
    const pal = PALS[CORE.SONGS[lv.song || 0].pal];
    const name = String(lv.name || '내 레벨').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    return `<button class="card" data-i="${i}" style="--a:${pal.acc};--b:${pal.sky[1]}">
      <span class="cname">${name}</span>
      <span class="cdiff">${diff ? DIFF[diff] : '직접 만든 레벨'}${diff ? `<i>${'●'.repeat(diff)}${'○'.repeat(3 - diff)}</i>` : ''}</span>
      <span class="cbar"><span style="width:${b}%"></span></span>
      <span class="cmeta"><span>${b === 100 ? '완주!' : `최고 ${b}%`}</span><span class="stars">${'★'.repeat(got)}<s>${'★'.repeat(Math.max(0, total - got))}</s></span></span>
    </button>`;
  }).join('');
  [...document.querySelectorAll('.card')].forEach(el => {
    const it = list[+el.dataset.i];
    el.onclick = () => { AUDIO.init(); startLevel(it.lv, it.key, { practice: $('practice').checked }); };
    el.onmouseenter = () => menuPal = CORE.SONGS[it.lv.song || 0].pal;
  });
}
function openEditor() {
  hideAll(); state = 'edit'; L = CORE.prep(ed); $('edBar').hidden = false;
  $('edSong').value = ed.song || 0; $('edName').value = ed.name || '내 레벨';
  buildTools(); edPan(0);
}
function edPan(d) { const max = Math.max(60, ...ed.objects.map(o => o[1])) + 20; edCamX = Math.max(-3, Math.min(max, edCamX + d)); $('edScroll').max = max; $('edScroll').value = edCamX; }
function buildTools() {
  $('tools').innerHTML = TOOLS.map(([k, n]) => `<button class="tool${k === edTool ? ' on' : ''}" data-k="${k}">${n}</button>`).join('');
  [...document.querySelectorAll('.tool')].forEach(b => b.onclick = () => { edTool = b.dataset.k; buildTools(); });
}
const enc = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const dec = (s) => JSON.parse(decodeURIComponent(escape(atob(s.trim()))));
function validLevel(o) {
  if (!o || !Array.isArray(o.objects) || o.objects.length > 5000) return null;
  const ok = o.objects.filter(a => Array.isArray(a) && 'BSsDPRCMGVE'.includes(a[0]) && a[0].length === 1 && isFinite(a[1]) && isFinite(a[2]));
  return { name: String(o.name || '받은 레벨').slice(0, 30), song: [0, 1, 2].includes(o.song) ? o.song : 0, objects: ok };
}

// 박자 보정
let cal = null;
function startCal() {
  AUDIO.init(); const ctx = AUDIO.ctx; if (!ctx) return;
  hideAll(); $('calOv').hidden = false; state = 'calib';
  const bd = 0.5, t0 = ctx.currentTime + 0.5; cal = { t0, bd, taps: [] };
  for (let i = 0; i < 16; i++) AUDIO.sfx.tick(t0 + i * bd);
  $('calMsg').textContent = '“쿵” 소리에 맞춰 아래 버튼을 톡톡 눌러 주세요 (8번)';
}
$('calTap').addEventListener('pointerdown', () => {
  if (!cal) return; const ctx = AUDIO.ctx;
  const t = ctx.currentTime - AUDIO.latency() - cal.t0; const n = Math.round(t / cal.bd);
  if (n < 0 || n > 15) return;
  cal.taps.push(t - n * cal.bd);
  $('calTap').textContent = `${cal.taps.length} / 8`;
  if (cal.taps.length >= 8) {
    const arr = cal.taps.slice(2).sort((a, b) => a - b), med = arr[Math.floor(arr.length / 2)];
    save.offset = Math.round(Math.max(-200, Math.min(250, med * 1000))); persist(); cal = null;
    $('calMsg').textContent = `보정 완료: ${save.offset}ms`; $('calTap').textContent = '완료';
    setTimeout(openSettings, 900);
  }
});
function openSettings() {
  hideAll(); state = 'settings'; $('setOv').hidden = false;
  $('vol').value = save.vol; $('volVal').textContent = `${Math.round(save.vol * 100)}%`; $('off').value = save.offset; $('offVal').textContent = `${save.offset}ms`;
}

// ---- 버튼 연결 ----
$('btnPause').onclick = pause;
$('btnResume').onclick = resume;
$('btnRetry').onclick = () => { $('pauseOv').hidden = true; AUDIO.stop(0.03); cps = []; beginAttempt(); };
$('btnQuit').onclick = toMenu;
$('btnWinRetry').onclick = () => { $('winOv').hidden = true; $('hud').hidden = false; attempts = 0; cps = []; beginAttempt(); };
$('btnWinMenu').onclick = toMenu;
$('btnNext').onclick = () => { const i = +levelKey.slice(1) + 1; startLevel(CORE.LEVELS[i], 'L' + i, { practice }); };
$('btnEdit').onclick = openEditor;
$('btnSet').onclick = openSettings;
$('btnSetClose').onclick = () => { hideAll(); state = 'menu'; buildMenu(); $('menu').hidden = false; };
$('btnCal').onclick = startCal;
$('btnCalClose').onclick = () => { cal = null; openSettings(); };
$('vol').oninput = (e) => { save.vol = +e.target.value; $('volVal').textContent = `${Math.round(save.vol * 100)}%`; AUDIO.setVolume(save.vol); persist(); };
$('off').oninput = (e) => { save.offset = +e.target.value; $('offVal').textContent = `${save.offset}ms`; persist(); };
$('btnFull').onclick = () => { const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen).call(d)?.catch?.(() => {}); } catch (e) {} };
$('edSong').onchange = (e) => { ed.song = +e.target.value; edSave(); };
$('edName').oninput = (e) => { ed.name = e.target.value.slice(0, 30); edSave(); };
$('edScroll').oninput = (e) => { edCamX = +e.target.value; };
$('edLeft').onclick = () => edPan(-10); $('edRight').onclick = () => edPan(10);
$('edTest').onclick = () => { AUDIO.init(); startLevel(ed, 'custom', { practice: $('edPractice').checked, fromEditor: true }); };
$('edExit').onclick = () => { hideAll(); state = 'menu'; buildMenu(); $('menu').hidden = false; };
$('edNew').onclick = () => { $('edConfirm').hidden = false; };
$('edNewYes').onclick = () => { ed = { name: '내 레벨', song: ed.song || 0, objects: [['E', 160, 0, 1, 10]] }; edSave(); $('edConfirm').hidden = true; openEditor(); };
$('edNewNo').onclick = () => { $('edConfirm').hidden = true; };
$('edCode').onclick = () => { hideAll(); state = 'code'; $('codeOv').hidden = false; $('codeTxt').value = enc(ed); $('codeMsg').textContent = '이 코드를 복사해서 친구에게 보내면 같은 레벨을 할 수 있어요.'; };
$('codeCopy').onclick = async () => { try { await navigator.clipboard.writeText($('codeTxt').value); $('codeMsg').textContent = '복사했어요!'; } catch (e) { $('codeTxt').select(); $('codeMsg').textContent = '자동 복사가 막혀 있어요. 선택된 코드를 직접 복사해 주세요.'; } };
$('codeLoad').onclick = () => { try { const v = validLevel(dec($('codeTxt').value)); if (!v) throw 0; ed = v; edSave(); openEditor(); } catch (e) { $('codeMsg').textContent = '코드를 읽을 수 없어요. 전체를 정확히 붙여 넣었는지 확인해 주세요.'; } };
$('codeClose').onclick = openEditor;

// ---- 메인 루프 ----
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); // 오류가 나도 루프가 멈추지 않게 먼저 예약
  const dt = Math.min(0.05, (now - last) / 1000); last = now; realT = now / 1000;
  try { update(dt); render(); } catch (e) { console.error(e); }
}
buildMenu();
if (document.fonts) document.fonts.load('20px Jua').catch(() => {});
requestAnimationFrame(frame);
window.__toto = { get state() { return state; }, get P() { return P; }, get simT() { return simT; }, startLevel, CORE };
}
