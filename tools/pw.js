const { chromium } = require('playwright');
const paths = require(process.argv[4] || './paths.json');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 1024, height: 640 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('file://' + require('path').resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: 'shot-menu.png' });
  const lv = +(process.argv[2] || 0);
  const shots = (process.argv[3] || '').split(',').filter(Boolean).map(Number);
  await pg.evaluate(([p]) => { const DT = 1 / 240, step = 8 * DT; window.__bot = (t) => { const i = Math.floor((t - DT / 2) / step); return p[i] === '1'; }; }, [paths[lv]]);
  await pg.click(`.card[data-i="${lv}"]`);
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < 100000) {
    await pg.waitForTimeout(250);
    const st = await pg.evaluate(() => [window.__toto.state, window.__toto.simT, window.__toto.P && window.__toto.P.x]);
    const el = (Date.now() - t0) / 1000;
    if (k < shots.length && el >= shots[k]) { await pg.screenshot({ path: `shot-L${lv}-${shots[k]}.png` }); k++; }
    if (st[0] === 'dead') { console.log('DIED at', st); break; }
    if (st[0] === 'won') { await pg.waitForTimeout(2200); await pg.screenshot({ path: `shot-L${lv}-win.png` }); console.log('WON', el.toFixed(1)); break; }
  }
  console.log('errors', errs);
  await b.close();
})();
