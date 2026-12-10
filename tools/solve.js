// 레벨 클리어 가능 여부 자동 검증 (BFS: 일정 간격마다 누름/뗌 결정)
const CORE = require(process.argv[2] || '../src/core.js');
const STEPS = +(process.argv[3] || 8); // 결정 간격 = STEPS/240 초
function solve(json) {
  const L = CORE.prep(json);
  let front = [{ P: CORE.newPlayer(L), held: false, path: '' }];
  let t = 0, best = 0, k = 0;
  const DT = CORE.K.DT;
  while (front.length) {
    const next = new Map();
    for (const n of front) {
      for (const h of [false, true]) {
        const P = CORE.clone(n.P); let tt = t;
        for (let s = 0; s < STEPS; s++) {
          tt += DT; CORE.step(L, P, tt, h, h && !n.held && s === 0);
          if (P.dead || P.won) break;
        }
        if (P.won) return { ok: true, endX: L.endX, coins: P.coins.length };
        if (P.dead) continue;
        best = Math.max(best, P.x);
        const key = [Math.round(P.y * 8), Math.round(P.vy), P.mode, P.gs, P.grounded, h, Object.keys(P.used).length].join();
        if (!next.has(key)) next.set(key, { P, held: h });
      }
    }
    t += STEPS * DT; k++;
    front = [...next.values()];
    if (front.length > 3000) front = front.slice(0, 3000);
  }
  const Lr = CORE.prep(json);
  return { ok: false, reached: best.toFixed(1), beat: (CORE.tAt(Lr, best) / Lr.beatDur).toFixed(2), endX: Lr.endX };
}
for (const lv of CORE.LEVELS) console.log(lv.name, JSON.stringify(solve(lv)));
