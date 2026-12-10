// ===== 토토 비트런 코어: 레벨 데이터 · 물리 · 판정 (DOM 없음, Node에서도 실행) =====
const CORE = (() => {
  const K = { G: 90, JUMP: 19, PAD: 27, RING: 19.5, JET_ACC: 58, JET_MAX: 11, FLIP_G: 95, FLIP_MAX: 24,
    VMAX: 26, CEIL: 10, TOL: 0.32, HX: 0.4, HY: 0.5, HZX: 0.28, HZY: 0.3, DT: 1 / 240, CPB: 4 };

  // 곡: bpm, 조(root midi, 3옥타브), 코드 진행(마이너 기준 반음), 섹션(박자, 스타일)
  const SONGS = [
    { name: '별빛 언덕', bpm: 120, root: 57, seed: 11, pal: 0,
      prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
      sections: [[0, 'intro'], [16, 'verse'], [32, 'build'], [40, 'drop'], [72, 'break'], [80, 'build'], [88, 'drop'], [120, 'outro'], [136, 'end']] },
    { name: '네온 정글', bpm: 132, root: 50, seed: 27, pal: 1,
      prog: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]],
      sections: [[0, 'intro'], [16, 'verse'], [28, 'build'], [32, 'drop'], [64, 'verse'], [76, 'build'], [80, 'drop'], [112, 'break'], [120, 'outro'], [140, 'end']] },
    { name: '폭풍 행성', bpm: 140, root: 52, seed: 93, pal: 2,
      prog: [[0, 3, 7], [5, 8, 12], [8, 12, 15], [7, 11, 14]],
      sections: [[0, 'intro'], [8, 'verse'], [24, 'build'], [32, 'drop'], [64, 'break'], [72, 'build'], [80, 'drop'], [112, 'build'], [116, 'drop'], [132, 'outro'], [148, 'end']] },
  ];

  // ---- 레벨 빌더: 박자 단위로 배치 → 셀 좌표 JSON으로 굽기 ----
  function bake(def) {
    const items = [], speeds = [];
    const add = (t, beat, dx, y, w, h, p) => items.push({ t, beat, dx, y, w, h, p });
    const b = {
      speed: (beat, m) => speeds.push({ beat, m }),
      spike: (beat, n = 1, dx = 1, y = 0) => { for (let i = 0; i < n; i++) add('S', beat, dx + i, y, 1, 1); },
      small: (beat, n = 1, dx = 1, y = 0) => { for (let i = 0; i < n; i++) add('s', beat, dx + i, y, 1, 1); },
      ceil: (beat, n = 1, dx = 1, y = K.CEIL - 1) => { for (let i = 0; i < n; i++) add('D', beat, dx + i, y, 1, 1); },
      block: (beat, w, h, dx = 0, y = 0) => add('B', beat, dx, y, w, h),
      pad: (beat, dx = 1, y = 0) => add('P', beat, dx, y, 1, 1),
      ring: (beat, dx, y, p = 'y') => add('R', beat, dx, y, 1, 1, p),
      coin: (beat, dx, y) => add('C', beat, dx, y, 1, 1),
      mode: (beat, m, dx = 0) => add('M', beat, dx, 3, 1, 3, m),
      grav: (beat, g, dx = 0) => add('G', beat, dx, 3, 1, 3, g),
      end: (beat) => add('E', beat, 0, 0, 1, 10),
    };
    def.build(b);
    speeds.sort((a, c) => a.beat - c.beat);
    const xOfBeat = (beat) => {
      let x = 0, last = 0, m = 1;
      for (const s of speeds) { if (s.beat >= beat) break; x += (s.beat - last) * K.CPB * m; last = s.beat; m = s.m; }
      return x + (beat - last) * K.CPB * m;
    };
    const r = (v) => Math.round(v * 100) / 100;
    const objects = items.map(o => { const a = [o.t, r(xOfBeat(o.beat) + o.dx), o.y]; if (o.w !== 1 || o.h !== 1 || o.p !== undefined) a.push(o.w, o.h); if (o.p !== undefined) a.push(o.p); return a; });
    for (const s of speeds) objects.push(['V', r(xOfBeat(s.beat)), 3, 1, 3, s.m]);
    objects.sort((a, c) => a[1] - c[1]);
    return { name: def.name, song: def.song, objects };
  }

  // ---- 런타임 준비 ----
  function prep(json) {
    const song = SONGS[json.song || 0];
    const v0 = K.CPB * song.bpm / 60;
    const objs = json.objects.map((a, i) => ({ t: a[0], x: +a[1], y: +a[2], w: a[3] ?? 1, h: a[4] ?? 1, p: a[5], id: i }));
    objs.sort((a, c) => a.x - c.x);
    objs.forEach((o, i) => o.i = i);
    let maxW = 1; for (const o of objs) maxW = Math.max(maxW, o.w);
    const segs = [{ x: 0, t: 0, v: v0 }];
    for (const o of objs) if (o.t === 'V') { const p = segs[segs.length - 1]; segs.push({ x: o.x, t: p.t + (o.x - p.x) / p.v, v: v0 * o.p }); }
    const endO = objs.find(o => o.t === 'E');
    const endX = endO ? endO.x : (objs.length ? objs[objs.length - 1].x + 12 : 60);
    const L = { json, song, v0, objs, maxW, segs, endX, beatDur: 60 / song.bpm };
    L.endT = tAt(L, endX);
    return L;
  }
  function segAtT(L, t) { const s = L.segs; let i = s.length - 1; while (i > 0 && s[i].t > t) i--; return s[i]; }
  function xAt(L, t) { if (t < 0) return t * L.v0; const s = segAtT(L, t); return s.x + (t - s.t) * s.v; }
  function vAt(L, t) { return t < 0 ? L.v0 : segAtT(L, t).v; }
  function tAt(L, x) { if (x < 0) return x / L.v0; const s = L.segs; let i = s.length - 1; while (i > 0 && s[i].x > x) i--; return s[i].t + (x - s[i].x) / s[i].v; }
  function sectionAt(L, beat) {
    const sec = L.song.sections, last = sec[sec.length - 1][0];
    if (beat >= last && L.endT / L.beatDur > last) beat = 16 + ((beat - 16) % (last - 16 - 8)); // 커스텀 긴 레벨: 반복
    let s = sec[0][1];
    for (const [b, st] of sec) { if (b <= beat) s = st; else break; }
    return s;
  }
  function forRange(L, x0, x1, fn) {
    const o = L.objs; let lo = 0, hi = o.length, k = x0 - L.maxW;
    while (lo < hi) { const m = (lo + hi) >> 1; if (o[m].x < k) lo = m + 1; else hi = m; }
    for (let i = lo; i < o.length && o[i].x <= x1; i++) if (fn(o[i]) === false) return;
  }

  function newPlayer(L) { return { x: xAt(L, 0), y: K.HY, vy: 0, mode: 'hop', gs: 1, grounded: true, dead: false, won: false, buf: 0, padT: 0, used: {}, coins: [], held: false }; }
  function clone(P) { return { ...P, used: { ...P.used }, coins: P.coins.slice() }; }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // 한 물리 스텝 (t: 스텝 후 시각). 이벤트 배열 반환
  function step(L, P, t, held, pressed) {
    const ev = [], dt = K.DT;
    if (pressed) P.buf = 0.14; else if (P.buf > 0) P.buf -= dt;
    if (P.padT > 0) P.padT -= dt;
    P.held = held;
    const px = P.x; P.x = xAt(L, t); const v = vAt(L, t);
    forRange(L, px - 1, P.x + 1, o => {
      const cx = o.x + 0.5;
      if (!(px < cx && cx <= P.x)) return;
      if (o.t === 'M') { if (P.mode !== o.p) { P.mode = o.p; P.grounded = false; P.vy *= 0.4; ev.push({ e: 'portal', o }); } }
      else if (o.t === 'G') { if (P.gs !== o.p) { P.gs = o.p; P.grounded = false; P.vy *= 0.5; ev.push({ e: 'portal', o }); } }
      else if (o.t === 'V') ev.push({ e: 'speed', o });
      else if (o.t === 'E') { P.won = true; ev.push({ e: 'win' }); }
    });
    if (P.won) return ev;
    const gs = P.gs;
    switch (P.mode) {
      case 'hop':
        if (held && P.grounded) { P.vy = K.JUMP * gs; P.grounded = false; ev.push({ e: 'jump' }); }
        P.vy -= K.G * gs * dt; break;
      case 'jet':
        P.vy += (held ? 1 : -1) * K.JET_ACC * gs * dt; P.vy = clamp(P.vy, -K.JET_MAX, K.JET_MAX); break;
      case 'flip':
        if (P.buf > 0 && P.grounded) { P.gs = -gs; P.buf = 0; P.grounded = false; P.vy = -4 * P.gs; ev.push({ e: 'flip' }); }
        P.vy -= K.FLIP_G * P.gs * dt; P.vy = clamp(P.vy, -K.FLIP_MAX, K.FLIP_MAX); break;
      case 'zip':
        P.vy = (held ? 1 : -1) * gs * v; break;
    }
    P.vy = clamp(P.vy, -K.VMAX, K.VMAX);
    P.y += P.vy * dt;
    const wasG = P.grounded; P.grounded = false;
    const ceilOn = P.mode !== 'hop' || P.gs < 0;
    if (P.y - K.HY < 0) { P.y = K.HY; if (P.vy < 0) P.vy = 0; if (P.gs > 0) P.grounded = true; }
    if (ceilOn && P.y + K.HY > K.CEIL) { P.y = K.CEIL - K.HY; if (P.vy > 0) P.vy = 0; if (P.gs < 0) P.grounded = true; }
    const x0 = P.x - K.HX, x1 = P.x + K.HX;
    forRange(L, x0 - 1.2, x1 + 1.2, o => {
      if (P.dead) return false;
      if (o.t === 'B') {
        if (o.x >= x1 || o.x + o.w <= x0) return;
        const y0 = P.y - K.HY, y1 = P.y + K.HY;
        if (o.y >= y1 || o.y + o.h <= y0) return;
        const penTop = o.y + o.h - y0, penBot = y1 - o.y;
        if (penTop <= K.TOL && P.vy <= 0.5) { P.y = o.y + o.h + K.HY; if (P.vy < 0) P.vy = 0; if (P.gs > 0) P.grounded = true; }
        else if (penBot <= K.TOL && P.vy >= -0.5) { P.y = o.y - K.HY; if (P.vy > 0) P.vy = 0; if (P.gs < 0) P.grounded = true; }
        else { P.dead = true; ev.push({ e: 'die', o }); }
      } else if (o.t === 'S' || o.t === 's' || o.t === 'D') {
        const hx0 = o.x + 0.3, hx1 = o.x + 0.7;
        const hy0 = o.t === 'D' ? o.y + 0.45 : o.y, hy1 = o.t === 'S' ? o.y + 0.55 : o.t === 's' ? o.y + 0.3 : o.y + 1;
        if (P.x + K.HZX > hx0 && P.x - K.HZX < hx1 && P.y + K.HZY > hy0 && P.y - K.HZY < hy1) { P.dead = true; ev.push({ e: 'die', o }); }
      } else if (o.t === 'P') {
        if (P.padT > 0 || (P.mode !== 'hop' && P.mode !== 'flip')) return;
        if (o.x < x1 && o.x + 1 > x0 && o.y < P.y + K.HY && o.y + 2.5 > P.y - K.HY && P.vy * P.gs < 12) { // 패드 위 2.5칸 기둥 안이면 발동 (누르고 있어도 놓치지 않게)
          P.vy = K.PAD * P.gs; P.grounded = false; P.padT = 0.15; ev.push({ e: 'pad', o });
        }
      } else if (o.t === 'R') {
        if (P.used[o.i] || P.buf <= 0) return;
        const dx = P.x - (o.x + 0.5), dy = P.y - (o.y + 0.5);
        if (dx * dx + dy * dy < 1.1) {
          P.used[o.i] = 1; P.buf = 0; P.grounded = false;
          if (o.p === 'g') { P.gs = -P.gs; P.vy = -8 * P.gs; }
          else if (P.mode === 'jet' || P.mode === 'zip') P.vy = K.JET_MAX * P.gs;
          else P.vy = K.RING * P.gs;
          ev.push({ e: 'ring', o });
        }
      } else if (o.t === 'C') {
        if (P.coins.includes(o.i)) return;
        const dx = P.x - (o.x + 0.5), dy = P.y - (o.y + 0.5);
        if (dx * dx + dy * dy < 0.9) { P.coins.push(o.i); ev.push({ e: 'coin', o }); }
      }
    });
    if (!P.dead && !wasG && P.grounded) ev.push({ e: 'land' });
    return ev;
  }

  // ---- 공식 레벨 ----
  const pillars = (b, b0, n, per, lowH, topY, dx = 2) => {
    for (let k = 0; k < n; k++) { const bt = b0 + k * per; if (k % 2 === 0) b.block(bt, 1, lowH, dx, 0); else b.block(bt, 1, K.CEIL - topY, dx, topY); }
  };
  const flipRun = (b, b0, n, per, len) => {
    for (let k = 0; k < n; k++) { const bt = b0 + k * per; if (k % 2 === 0) b.spike(bt, len, 2); else b.ceil(bt, len, 2); }
  };

  const LEVEL_DEFS = [
    { name: '별빛 언덕', song: 0, diff: 1, build(b) {
      [8, 10, 12, 14].forEach(x => b.spike(x));
      b.spike(16, 2); b.spike(18); b.block(20, 2, 1, 1); b.spike(22, 2);
      b.block(24, 10, 1, 1); b.spike(26, 1, 1, 1); b.spike(28); b.spike(30, 2);
      b.pad(32, 1); b.spike(32, 3, 2); b.coin(32, 3.5, 4);
      b.spike(34); b.spike(35); b.spike(36, 2);
      b.mode(38, 'jet');
      pillars(b, 40, 8, 2, 5, 5);
      b.coin(47, 2, 8);
      b.mode(56, 'hop');
      b.spike(58, 4, 1); b.ring(58, 1.5, 1.5);
      b.spike(62); b.spike(63);
      b.pad(64, 1); b.block(64, 6, 2, 5);
      b.spike(68, 2); b.spike(70);
      [72, 74, 76, 78].forEach(x => b.spike(x));
      for (let i = 80; i < 88; i++) b.spike(i);
      b.speed(88, 1.25);
      b.spike(88, 2); b.block(90, 4, 1, 1); b.block(91, 4, 2, 1); b.spike(93, 1, 1);
      b.mode(94, 'jet');
      pillars(b, 96, 8, 2, 5, 5);
      b.coin(98, 3.5, 1.5);
      b.mode(112, 'hop');
      [114, 116, 118, 120].forEach(x => b.spike(x));
      b.end(128);
    } },
    { name: '네온 정글', song: 1, diff: 2, build(b) {
      [8, 10, 12].forEach(x => b.spike(x)); b.spike(14, 2);
      b.block(16, 3, 1, 1); b.block(17, 3, 2, 1); b.spike(18, 2, 2); b.spike(20, 2); b.spike(22); b.spike(23);
      b.pad(24, 1); b.spike(24, 3, 2); b.block(26, 8, 1, 1); b.spike(27, 1, 1, 1);
      b.mode(28, 'flip');
      flipRun(b, 30, 8, 2, 4);
      b.coin(37, 3, 5);
      b.mode(46, 'zip');
      pillars(b, 48, 8, 2, 6, 4);
      b.mode(64, 'hop');
      b.spike(66); b.spike(67, 2);
      b.grav(68, -1); b.ceil(70); b.ceil(72, 2); b.ceil(74); b.grav(76, 1);
      b.spike(78, 2);
      b.spike(80, 4, 1); b.ring(80, 1.5, 1.5);
      b.spike(84); b.ring(86, 1, 1.5, 'g'); b.ceil(87, 2); b.ring(89, 1, 7.5, 'g'); b.spike(90, 2);
      b.mode(92, 'jet');
      pillars(b, 94, 8, 2, 5.5, 4.5);
      b.coin(101, 2, 0.5);
      b.mode(110, 'hop');
      b.speed(112, 1.2);
      [112, 113, 114, 116, 117, 118].forEach(x => b.spike(x));
      b.coin(119, 1, 3.5); b.pad(119, 0);
      b.end(128);
    } },
    { name: '폭풍 행성', song: 2, diff: 3, build(b) {
      [8, 9, 10, 11].forEach(x => b.spike(x)); b.spike(12, 2); b.spike(14, 2);
      b.speed(16, 1.25);
      b.spike(16); b.block(17, 3, 1, 1); b.block(18, 3, 2, 1); b.spike(19, 2, 2); b.spike(21, 3);
      b.mode(24, 'zip');
      pillars(b, 26, 6, 1.5, 6, 4);
      b.mode(35, 'flip');
      flipRun(b, 36, 10, 1.5, 4);
      b.coin(44, 3, 4.5);
      b.mode(51, 'jet');
      b.speed(52, 1.4);
      pillars(b, 53, 7, 2, 5.5, 4.5);
      b.mode(67, 'hop');
      b.spike(68, 2); b.spike(69, 2); b.pad(70, 1); b.spike(70, 3, 2); b.coin(70, 3.5, 4);
      b.grav(72, -1); b.ceil(73); b.ceil(74, 2); b.ceil(75); b.grav(76, 1);
      b.spike(77, 2); b.spike(78, 4, 1); b.ring(78, 1.5, 1.5);
      b.mode(80, 'zip');
      b.speed(80, 1.5);
      pillars(b, 81, 10, 1.25, 6, 4);
      b.coin(88, 1, 5);
      b.mode(94, 'hop');
      b.speed(96, 1.25);
      for (let i = 96; i < 104; i++) b.spike(i, i % 2 ? 1 : 2);
      b.mode(104, 'flip');
      flipRun(b, 106, 6, 1.5, 4);
      b.mode(116, 'jet');
      pillars(b, 117, 6, 2, 5, 5);
      b.mode(129, 'hop');
      b.end(134);
    } },
  ];
  const LEVELS = LEVEL_DEFS.map(d => Object.assign(bake(d), { diff: d.diff }));

  return { K, SONGS, LEVELS, bake, prep, xAt, vAt, tAt, sectionAt, forRange, newPlayer, clone, step };
})();
if (typeof module !== 'undefined') module.exports = CORE;
