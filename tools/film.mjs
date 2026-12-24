// node tools/film.mjs   renders "Year City.mp4" (1920x1080, 30 fps) with four browsers side by side
import {chromium} from 'playwright-core'; import {spawn, execFileSync} from 'node:child_process'; import {pathToFileURL} from 'node:url'; import {resolve, join} from 'node:path'; import {mkdtempSync, writeFileSync} from 'node:fs'; import {tmpdir} from 'node:os';
const W = 4, FPS = 30, dir = mkdtempSync(join(tmpdir(), 'yearcity-')), url = pathToFileURL(resolve('Year City.html')).href + '?film';
const open = async () => { const b = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']}), p = await b.newPage({viewport: {width: 1920, height: 1080}}); await p.goto(url); return [b, p]; };
const [b0, p0] = await open(), total = await p0.evaluate(() => yearCity.TOTAL) + 2, N = total * FPS;
const wav = p0.evaluate(() => yearCity.wav()).then(s => { writeFileSync(join(dir, 'a.pcm'), Buffer.from(s, 'base64')); return b0.close(); });
await Promise.all([wav, ...Array.from({length: W}, async (_, w) => {
  const [b, p] = await open(), ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-b:v', '18M', '-pix_fmt', 'yuv420p', join(dir, w + '.mp4')], {stdio: ['pipe', 'inherit', 'inherit']});
  for (let i = Math.floor(N * w / W); i < Math.floor(N * (w + 1) / W); i++) { await p.evaluate(t => yearCity.frame(t), Math.min(i / FPS, total - 2)); if (!ff.stdin.write(await p.screenshot({type: 'jpeg', quality: 93}))) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); })]);
writeFileSync(join(dir, 'l.txt'), Array.from({length: W}, (_, w) => `file '${join(dir, w + '.mp4')}'`).join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'l.txt'), '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', join(dir, 'a.pcm'), '-c:v', 'copy', '-af', `loudnorm=I=-16:TP=-1.5,afade=t=out:st=${total - 3}:d=3`, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', 'Year City.mp4'], {stdio: 'inherit'});
console.log('done', dir);
