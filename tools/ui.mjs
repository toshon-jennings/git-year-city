// node tools/ui.mjs outdir   drives the real page and checks each control
import {chromium} from 'playwright-core'; import {pathToFileURL} from 'node:url'; import {resolve} from 'node:path';
const out = process.argv[2], url = pathToFileURL(resolve('Year City.html')).href, b = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']});
const ok = (n, v) => console.log(v ? 'ok  ' : 'FAIL', n);
async function desk() {
  const p = await b.newPage({viewport: {width: 1440, height: 900}}), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 400)));
  await p.goto(url); await p.waitForTimeout(1500); await p.screenshot({path: out + '/u-home.jpg', type: 'jpeg'});
  await p.click('summary'); await p.waitForTimeout(300); await p.screenshot({path: out + '/u-legend.jpg', type: 'jpeg'});
  const project = await p.locator('#find option:not([value=""])').first().getAttribute('value');
  await p.selectOption('#find', project); await p.waitForTimeout(2600); await p.screenshot({path: out + '/u-visit.jpg', type: 'jpeg'}); ok('find opens panel', await p.textContent('#pn') === await p.locator(`#find option[value="${project}"]`).textContent());
  await p.keyboard.press('Escape'); ok('escape closes panel', await p.isHidden('#panel'));
  await p.mouse.click(720, 500); await p.waitForTimeout(300); console.log('     clicked building:', await p.isVisible('#panel') ? await p.textContent('#pn') : 'none'); await p.keyboard.press('Escape');
  await p.click('#play'); await p.waitForTimeout(2500); const d1 = +await p.inputValue('#scrub'); await p.waitForTimeout(6000); const d2 = +await p.inputValue('#scrub'); ok(`play advances ${d1.toFixed(1)} to ${d2.toFixed(1)}`, d1 < 5 && d2 > d1);
  await p.mouse.move(700, 300); await p.mouse.down(); await p.mouse.move(800, 320, {steps: 4}); await p.mouse.up(); ok('drag frees camera', await p.isVisible('#follow')); await p.click('#follow'); await p.waitForTimeout(100); ok('follow returns', await p.isHidden('#follow'));
  await p.click('#play'); const d3 = await p.inputValue('#scrub'); await p.waitForTimeout(400); ok('pause holds', d3 === await p.inputValue('#scrub'));
  await p.locator('#scrub').fill('200'); await p.waitForTimeout(400); const expectedDate = await p.evaluate(() => new Date(Number(document.title.match(/\d{4}/)?.[0]), 0, 201).toLocaleDateString('en-US', {month: 'short', day: 'numeric'})); ok('scrub sets date', (await p.textContent('#date')) === expectedDate); await p.click('#night'); await p.waitForTimeout(500); await p.screenshot({path: out + '/u-night.jpg', type: 'jpeg'});
  const fps = await p.evaluate(() => new Promise(r => { let n = 0, t = performance.now(); const f = () => ++n && performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2); f(); })); console.log('     fps', fps); ok('no errors ' + errs.join(' | '), !errs.length);
}
async function phone() { const p = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2}); await p.goto(url); await p.waitForTimeout(1500); await p.screenshot({path: out + '/u-phone.jpg', type: 'jpeg'}); const project = await p.locator('#find option:not([value=""])').first().getAttribute('value'); await p.selectOption('#find', project); await p.waitForTimeout(2600); await p.screenshot({path: out + '/u-phone2.jpg', type: 'jpeg'}); ok('phone has no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
await desk(); await phone(); await b.close();
