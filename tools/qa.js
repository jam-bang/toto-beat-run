// 전체 화면·흐름 점검 (Playwright). node tools/qa.js
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const out = (n) => path.resolve(__dirname, '../qa-' + n + '.png');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [], log = (...a) => console.log(...a);
  const page = async (vp, touch) => { const p = await b.newPage({ viewport: vp, hasTouch: !!touch }); p.on('pageerror', e => errs.push(vp.width + ': ' + e.message)); await p.goto(URL); await p.waitForTimeout(600); return p; };
  const st = (p) => p.evaluate(() => window.__toto.state);
  // 1) 화면 크기별 메뉴
  for (const [n, vp] of [['desk', { width: 1280, height: 720 }], ['tabP', { width: 768, height: 1024 }], ['phoneP', { width: 390, height: 844 }], ['phoneL', { width: 844, height: 390 }]]) {
    const p = await page(vp, n !== 'desk'); await p.screenshot({ path: out('menu-' + n) });
    const over = await p.evaluate(() => { const r = document.querySelector('.mwrap').getBoundingClientRect(); return [Math.round(r.bottom), innerHeight, document.documentElement.scrollWidth > innerWidth]; });
    log('menu', n, 'panelBottom/innerH/hScroll', over);
    await p.close();
  }
  const p = await page({ width: 1024, height: 640 });
  // 2) 키보드: 카드에 포커스 후 Space
  await p.focus('.card[data-i="0"]'); await p.keyboard.press('Space'); await p.waitForTimeout(300);
  log('space on focused card ->', await st(p));
  if (await st(p) === 'play') { await p.keyboard.press('Escape'); await p.click('#btnQuit'); }
  // 3) 설정 · 박자 맞추기
  await p.click('#btnSet'); await p.waitForTimeout(200); await p.screenshot({ path: out('settings') });
  await p.click('#btnCal'); await p.waitForTimeout(400); await p.screenshot({ path: out('calib') });
  log('calib state', await st(p));
  await p.click('#btnCalClose'); await p.click('#btnSetClose');
  // 4) 일반 플레이: 죽음 → 자동 재시작, Esc 일시정지/재개, R
  await p.click('.card[data-i="0"]'); await p.waitForTimeout(4500);
  log('after 4.5s no input: state', await st(p), 'attempts text?');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); log('esc ->', await st(p)); await p.screenshot({ path: out('pause') });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); log('esc again ->', await st(p));
  await p.keyboard.press('KeyR'); await p.waitForTimeout(200); log('R ->', await st(p));
  await p.click('#btnPause'); await p.click('#btnQuit'); log('quit ->', await st(p));
  // 5) 연습 모드: 봇으로 일부 진행 후 죽기 → 체크포인트에서 재시작하는지
  await p.check('#practice');
  const paths = require('./paths.json');
  await p.evaluate(([pp]) => { const DT = 1 / 240, step = 8 * DT; window.__bot = (t) => t > 9 ? false : pp[Math.floor((t - DT / 2) / step)] === '1'; }, [paths[0]]);
  await p.click('.card[data-i="0"]'); await p.waitForTimeout(12000);
  const px = await p.evaluate(() => window.__toto.P.x); log('practice respawn x (should be > 0):', px.toFixed(1), await st(p));
  await p.screenshot({ path: out('practice') });
  await p.evaluate(() => { window.__bot = null; }); await p.click('#btnPause'); await p.click('#btnQuit'); await p.uncheck('#practice');
  // 6) 에디터
  await p.click('#btnEdit'); await p.waitForTimeout(200);
  await p.mouse.click(400, 300); await p.click('.tool[data-k="S"]'); await p.mouse.click(500, 380);
  await p.click('#edCode'); await p.fill('#codeTxt', 'garbage'); await p.click('#codeLoad'); log('bad code msg:', await p.textContent('#codeMsg'));
  await p.click('#codeClose'); await p.click('#edTest'); await p.waitForTimeout(1500); log('editor test ->', await st(p));
  await p.click('#btnPause'); await p.click('#btnQuit'); log('quit from test ->', await st(p));
  await p.click('#edExit'); log('editor exit ->', await st(p)); await p.screenshot({ path: out('menu-after') });
  log('errors', errs);
  await b.close();
})();
