const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [vw='390', vh='844', sc='heavyko', speed='normal', times='-500,300,1300,1700,2000,2600,3300,3600,3900,4250,4700,5200,6000,7100', lang='en'] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +vw, height: +vh }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.join(__dirname, 'index.html') + `?sc=${sc}&speed=${speed}&lang=${lang}&t=-1`);
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => ({ T0: window.T0, TAP: window.TAP_AT }));
  console.log(JSON.stringify(info));
  for (const t of times.split(',').map(Number)) {
    await page.evaluate(t => render(t), t); await page.evaluate(t => render(t), t);
    await page.screenshot({ path: path.join(__dirname, 'shots', `${vw}x${vh}-${sc}-${speed}-${lang}-${String(t).padStart(5, '0')}.png`) });
  }
  // layout checks: overlaps + tap size
  await page.evaluate(t => render(t), info.TAP + 800);
  const L = await page.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    return { tap: r('[data-testid=tap-continue]'), tray: r('[data-testid=dice-tray]'), plA: r('[data-testid=plate-att]'), plD: r('[data-testid=plate-def]'), word: r('[data-testid=res-word]'), dieA: r('[data-testid=die-att]'), dieD: r('[data-testid=die-def]'), sw: document.documentElement.scrollWidth }; });
  console.log(JSON.stringify(L)); console.log('errors', errs);
  await b.close();
})();
