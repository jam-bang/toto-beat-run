// ===== 오디오: Web Audio 절차 생성 음악 + 효과음 =====
const AUDIO = (() => {
  let ctx = null, master, comp, sfxBus, verb, verbIn, delay, noiseBuf;
  let volume = 0.8;
  const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 리버브 (노이즈 임펄스)
    verb = ctx.createConvolver();
    const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir; verbIn = ctx.createGain(); verbIn.gain.value = 0.35; verbIn.connect(verb); verb.connect(master);
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function setVolume(v) { volume = v; if (master) master.gain.value = v; }
  function latency() { if (!ctx) return 0; return (ctx.outputLatency || 0) + (ctx.baseLatency || 0); }

  // ---- 악기 ----
  function env(g, t, a, peak, d, sus = 0.0001) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + d);
  }
  function kick(out, t, v = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    env(g, t, 0.002, 1.0 * v, 0.32); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    const c = ctx.createOscillator(), cg = ctx.createGain(); c.type = 'square'; c.frequency.value = 1800;
    env(cg, t, 0.001, 0.08 * v, 0.012); c.connect(cg); cg.connect(out); c.start(t); c.stop(t + 0.03);
  }
  function noise(out, t, dur, type, freq, q, peak, a = 0.002) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, a, peak, dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
    return { f, g };
  }
  function snare(out, t, v = 1) {
    noise(out, t, 0.16, 'bandpass', 1900, 0.8, 0.55 * v);
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    env(g, t, 0.001, 0.35 * v, 0.09); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15);
  }
  function clap(out, t, v = 1) {
    for (let i = 0; i < 3; i++) noise(out, t + i * 0.011, 0.05, 'bandpass', 1300, 1.2, 0.45 * v);
    const n = noise(out, t + 0.033, 0.2, 'bandpass', 1200, 0.9, 0.4 * v); n.g.connect(verbIn);
  }
  function hat(out, t, v = 1, open = false) { noise(out, t, open ? 0.22 : 0.035, 'highpass', 7500, 0.7, 0.22 * v); }
  function crash(out, t) { const n = noise(out, t, 1.4, 'highpass', 4000, 0.5, 0.3); n.g.connect(verbIn); }
  function riser(out, t, dur) {
    const n = noise(out, t, dur, 'bandpass', 400, 2, 0.25, dur * 0.95);
    n.f.frequency.setValueAtTime(400, t); n.f.frequency.exponentialRampToValueAtTime(7000, t + dur);
  }
  function bass(out, t, note, dur, bright = 1) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(500 + 900 * bright, t + 0.012); f.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain(); env(g, t, 0.004, 0.5, dur, 0.001);
    for (const [type, det, oct] of [['sawtooth', -6, 0], ['sawtooth', 6, 0], ['square', 0, -12]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(note + oct); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
    f.connect(g); g.connect(out);
  }
  function lead(out, t, note, dur, v = 1) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200; f.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.006);
    g.gain.setValueAtTime(0.13 * v, t + Math.max(0.01, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    for (const [type, det] of [['sawtooth', -9], ['sawtooth', 9], ['square', 0]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(note); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.12);
    }
    f.connect(g); g.connect(out); g.connect(delay.in); g.connect(verbIn);
  }
  function pluck(out, t, note, v = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'square'; o.frequency.value = mtof(note); f.type = 'lowpass'; f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.15);
    env(g, t, 0.002, 0.09 * v, 0.16); o.connect(f); f.connect(g); g.connect(out); g.connect(delay.in); o.start(t); o.stop(t + 0.2);
  }
  function pad(out, t, notes, dur, v = 1) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.25); g.gain.setValueAtTime(0.05 * v, t + dur - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
    for (const n of notes) for (const det of [-12, 12]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.4);
    }
    f.connect(g); g.connect(out); g.connect(verbIn);
  }

  // ---- 작곡 (시드 고정 → 매번 같은 곡) ----
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const SCALE = [0, 2, 3, 5, 7, 8, 10];
  function compose(song) {
    const R = rng(song.seed);
    const rhythms = [[1, 0, 1, 0, 1, 1, 0, 1], [1, 0, 0, 1, 0, 0, 1, 0], [1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 1, 1, 0, 1, 1, 0], [1, 0, 0, 1, 0, 1, 0, 1]];
    const phrase = (bar0) => { // 2마디, 8분음표 16칸
      const notes = []; let deg = 7 + Math.floor(R() * 3);
      for (let b = 0; b < 2; b++) {
        const rh = rhythms[Math.floor(R() * rhythms.length)], chord = song.prog[(bar0 + b) % 4];
        for (let i = 0; i < 8; i++) {
          if (!rh[i]) continue;
          if (i % 2 === 0) { // 강박: 코드톤
            const ct = chord[Math.floor(R() * 3)] % 12; let best = deg, bd = 99;
            for (let d = 3; d < 14; d++) { const st = SCALE[d % 7] + 12 * Math.floor(d / 7); if (st % 12 === ct && Math.abs(d - deg) < bd) { bd = Math.abs(d - deg); best = d; } }
            deg = best;
          } else deg += [-2, -1, 1, 1, 2][Math.floor(R() * 5)];
          deg = Math.max(3, Math.min(13, deg));
          let len = 1; while (i + len < 8 && !rh[i + len] && len < 3) len++;
          notes.push({ s: b * 16 + i * 2, n: song.root + 12 + SCALE[deg % 7] + 12 * Math.floor(deg / 7), l: len * 2 });
        }
      }
      return notes;
    };
    const A = phrase(0), B = phrase(2), A2 = A.map(x => ({ ...x })), C = phrase(0);
    if (A2.length > 2) { A2[A2.length - 1].n += 2; A2[A2.length - 2].n -= 1; }
    return [A, A2, B, C]; // 8마디 = 4프레이즈
  }

  // ---- 시퀀서 ----
  let run = null;
  const ENERGY = { intro: 0.35, verse: 0.65, build: 0.8, drop: 1, break: 0.25, outro: 0.35, end: 0 };
  function start(L, fromT, onStep) {
    stop(0.01);
    if (!init()) return null;
    const sd = L.beatDur / 4; // 16분음표
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    const dl = ctx.createDelay(1); dl.delayTime.value = L.beatDur * 0.75; const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dIn = ctx.createGain(); dIn.gain.value = 0.25; dIn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(bus);
    delay = { in: dIn };
    const t0 = ctx.currentTime + 0.08 - fromT;
    const r = { L, bus, t0, sd, step: Math.max(0, Math.ceil((fromT - 0.001) / sd)), mel: compose(L.song), timer: 0, onStep };
    r.timer = setInterval(() => pump(r), 20);
    run = r; pump(r);
    return r;
  }
  function pump(r) {
    if (run !== r) return;
    const now = ctx.currentTime;
    while (r.t0 + r.step * r.sd < now + 0.16) { play(r, r.step, r.t0 + r.step * r.sd); r.step++; }
  }
  function play(r, s, t) {
    const L = r.L, song = L.song, beat = s / 4, bar = Math.floor(s / 16), pos = s % 16;
    const st = CORE.sectionAt(L, beat); if (st === 'end') return;
    const nextSt = CORE.sectionAt(L, beat + 4);
    const out = r.bus, chord = song.prog[bar % 4], root = song.root - 12 + chord[0];
    const secStart = CORE.sectionAt(L, beat - 0.25) !== st;
    if (secStart && st === 'drop') crash(out, t);
    // 드럼
    if (st === 'drop' || st === 'verse') { if (pos % 4 === 0) kick(out, t, st === 'drop' ? 1 : 0.85); }
    else if (st === 'build') { const barsLeft = nextSt !== 'build'; if (barsLeft ? pos % 2 === 0 : pos % 4 === 0) kick(out, t, 0.9); }
    else if (st === 'intro' || st === 'outro') { if (pos === 0 || pos === 8) kick(out, t, 0.7); }
    if (st === 'drop') { if (pos === 4 || pos === 12) clap(out, t); hat(out, t, pos % 4 === 2 ? 1 : 0.45, pos % 4 === 2); }
    else if (st === 'verse') { if (pos === 4 || pos === 12) snare(out, t, 0.6); if (pos % 4 === 2) hat(out, t, 0.8); }
    else if (st === 'build') {
      const toDrop = nextSt !== 'build';
      if (toDrop ? true : pos % 4 === 0) snare(out, t, toDrop ? 0.25 + 0.5 * (pos / 16) : 0.5);
      if (pos === 0 && toDrop) riser(out, t, L.beatDur * 4);
    }
    else if (st === 'intro' || st === 'outro' || st === 'break') { if (pos % 4 === 2) hat(out, t, 0.4); }
    // 베이스
    if (st === 'drop') { if (pos % 4 === 2) bass(out, t, root, r.sd * 1.8, 1); if (pos === 7 || pos === 15) bass(out, t, root + 12, r.sd * 0.9, 0.8); }
    else if (st === 'verse' || st === 'build') { if ([0, 3, 6, 10, 13].includes(pos)) bass(out, t, root, r.sd * 1.6, 0.4); }
    // 패드
    if (pos === 0 && st !== 'drop') pad(out, t, chord.map(c => song.root + c), L.beatDur * 4, st === 'break' ? 1.3 : 0.9);
    if (pos === 0 && st === 'drop') pad(out, t, chord.map(c => song.root + c), L.beatDur * 4, 0.6);
    // 아르페지오
    if (st === 'verse' || st === 'intro' || st === 'break' || st === 'outro') {
      if (pos % 2 === 0) { const arp = [0, 1, 2, 1]; pluck(out, t, song.root + 12 + chord[arp[(pos / 2) % 4]] + (pos >= 8 ? 12 : 0), st === 'verse' ? 1 : 0.7); }
    }
    // 리드 멜로디
    if (st === 'drop' || st === 'break') {
      const ph = r.mel[Math.floor(bar / 2) % 4], local = (bar % 2) * 16 + pos;
      for (const n of ph) if (n.s === local) lead(out, t, n.n + (st === 'break' ? 12 : 0), n.l * r.sd * 0.92, st === 'break' ? 0.5 : 1);
    }
    if (r.onStep) r.onStep(s, t, st);
  }
  function stop(fade = 0.08) {
    if (!run) return; const r = run; run = null; clearInterval(r.timer);
    if (!ctx) return;
    const g = r.bus.gain; g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(0, ctx.currentTime + fade);
    setTimeout(() => { try { r.bus.disconnect(); } catch (e) {} }, fade * 1000 + 400);
  }
  function songTime() { return run && ctx ? ctx.currentTime - run.t0 - latency() : null; }

  // ---- 효과음 ----
  const sfx = {
    die() { if (!ctx) return; const t = ctx.currentTime; noise(sfxBus, t, 0.45, 'lowpass', 2500, 0.7, 0.7); const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35); env(g, t, 0.002, 0.25, 0.35); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.4); },
    coin() { if (!ctx) return; const t = ctx.currentTime; [88, 95, 100].forEach((n, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(n); env(g, t + i * 0.06, 0.003, 0.25, 0.25); o.connect(g); g.connect(sfxBus); g.connect(verbIn); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.3); }); },
    portal() { if (!ctx) return; const t = ctx.currentTime; const n = noise(sfxBus, t, 0.35, 'bandpass', 600, 3, 0.35, 0.05); n.f.frequency.exponentialRampToValueAtTime(5000, t + 0.35); },
    win() { if (!ctx) return; const t = ctx.currentTime; [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = mtof(n); env(g, t + i * 0.08, 0.003, 0.14, 0.5); o.connect(g); g.connect(sfxBus); g.connect(verbIn); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.6); }); },
    click() { if (!ctx) return; const t = ctx.currentTime; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1500; env(g, t, 0.001, 0.4, 0.05); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.08); },
    tick(t) { if (!ctx) return; kick(sfxBus, t, 0.9); },
  };
  return { init, start, stop, songTime, latency, setVolume, sfx, get ctx() { return ctx; } };
})();
