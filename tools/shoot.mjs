// node tools/shoot.mjs outdir t1 t2 ...   stills from the film, for checking
import {chromium} from 'playwright-core'; import {pathToFileURL} from 'node:url'; import {resolve} from 'node:path';
const [out, ...ts] = process.argv.slice(2), b = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']});
const p = await b.newPage({viewport: {width: 1440, height: 810}}); p.on('console', m => /error|warn/.test(m.type()) && console.log(m.text().slice(0, 700))); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(pathToFileURL(resolve('Year City.html')) + '?film');
for (const t of ts) { const a = Date.now(); await p.evaluate(t => yearCity.frame(+t), t); await p.screenshot({path: `${out}/f${t}.jpg`, type: 'jpeg', quality: 85}); console.log(t, Date.now() - a, 'ms'); }
await b.close();
