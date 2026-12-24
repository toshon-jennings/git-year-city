import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {buildWorld, projects, districts, city, LAST, clamp, smooth, topAt} from './world.js';
import {score} from './music.js';

const $ = id => document.getElementById(id), body = document.body, film = new URLSearchParams(location.search).has('film'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
if (film) body.classList.add('film');
const date = d => new Date(city.year, 0, 1 + Math.floor(d)), fmt = (d, o) => date(d).toLocaleDateString('en-US', o), long = d => fmt(d, d < 0 ? {month: 'long', day: 'numeric', year: 'numeric'} : {month: 'long', day: 'numeric'});
const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`, hourName = h => h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h} am` : `${h - 12} pm`;

const renderer = new THREE.WebGLRenderer({canvas: $('c'), antialias: false, powerPreference: 'high-performance'});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .5, 3200), world = buildWorld(scene);
const target = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4}), comp = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .55, 1);
comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
let dpr = film ? 1 : Math.min(devicePixelRatio, 1.75);
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 62 : 43; cam.updateProjectionMatrix(); drawDays(); }

// The tour: time in seconds, camera, look-at
const T_IN = 6, T_OUT = 76, TOTAL = 102;
const K = [[0, 168, 7, 172, 0, 38, -20], [9, 150, 24, 176, 0, 42, -20], [24, 108, 50, 178, 4, 46, -10], [38, -66, 70, 196, 4, 54, -8], [50, -196, 70, 104, 2, 60, -8], [61, -208, 64, -108, 0, 62, -10], [70, -34, 76, -248, 0, 64, -14], [77, 192, 58, -132, 0, 66, -14], [83, 150, 24, 112, 0, 56, -12], [87.5, 17, 6, 80, 5, 14, 0], [91, 17, 9, 28, 1, 44, -34], [94, 19, 50, 20, 0, 84, -34], [97.5, 90, 84, 104, -10, 80, -24], [102, 172, 26, 206, -44, 62, -8]];
const extent = Math.max(50, ...projects.map(p => Math.max(Math.abs(p.x), Math.abs(p.z))));
const cameraScale = clamp(extent / 100, .45, 1.4);
K.forEach(k => { for (let i = 1; i < k.length; i++) k[i] *= cameraScale; });
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), HOME = {p: new THREE.Vector3(152, 30, 212), t: new THREE.Vector3(-46, 62, -10)};
HOME.p.multiplyScalar(cameraScale); HOME.t.multiplyScalar(cameraScale);
function shot(t) { // Hermite through the keys, so speed never jumps
  t = clamp(t, 0, TOTAL); let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], dt = b[0] - a[0], u = (t - a[0]) / dt, m = (j, c) => { const l = K[Math.max(0, j - 1)], r = K[Math.min(K.length - 1, j + 1)]; return j === 0 || j === K.length - 1 ? 0 : (r[c] - l[c]) / (r[0] - l[0]); };
  const v = c => (2 * u ** 3 - 3 * u * u + 1) * a[c] + (u ** 3 - 2 * u * u + u) * dt * m(i, c) + (-2 * u ** 3 + 3 * u * u) * b[c] + (u ** 3 - u * u) * dt * m(i + 1, c);
  cp.set(v(1), v(2), v(3)); ct.set(v(4), v(5), v(6)); if (innerWidth < innerHeight) cp.multiplyScalar(1.15);
}
const dayOf = t => clamp((t - T_IN) / (T_OUT - T_IN)) * LAST, timeOf = d => T_IN + d / LAST * (T_OUT - T_IN);

// Notes under the date, derived from the configured history
const by = id => projects.find(p => p.id === id), busiest = city.days.indexOf(Math.max(...city.days));
const notes = projects
  .filter(p => p.floors[0][0] >= 0 && p.floors[0][0] <= LAST)
  .map(p => [p.floors[0][0], `${p.name} begins`]);
if (city.days[busiest]) notes.push([busiest, `Your busiest day: ${city.days[busiest]} commits`]);
notes.push([LAST, 'The year ends']);
notes.sort((a, b) => a[0] - b[0]);

let day = LAST, tour = 0, playing = false, free = false, night = false, sel = null, clock = 0, music = null, ac = null, sound = true;
const controls = new OrbitControls(cam, $('c')); Object.assign(controls, {enableDamping: true, dampingFactor: .06, minDistance: 14, maxDistance: 420, maxPolarAngle: 1.535, autoRotate: !calm, autoRotateSpeed: .22}); cam.position.copy(HOME.p); controls.target.copy(HOME.t);

document.title = `Year City, ${city.year}`;
const first = city.total.toLocaleString('en-US');
$('lede').textContent = `${projects.length} projects, raised over ${city.active} working days. Every floor is a day you worked on something. Every bright window is an hour with a commit.`;
$('endline').textContent = `${projects.length} projects. ${first} commits. ${city.active} of ${LAST + 1} days.`;
for (const [k, d] of Object.entries(districts)) { const g = document.createElement('optgroup'); g.label = d.name; projects.filter(p => p.d === k).sort((a, b) => a.name.localeCompare(b.name)).forEach(p => g.append(new Option(p.name, p.id))); $('find').append(g); }
$('scrub').max = LAST; $('scrub').value = LAST;

function drawDays() {
  const c = $('days'), r = c.getBoundingClientRect(), s = devicePixelRatio, x = c.getContext('2d'); c.width = r.width * s; c.height = r.height * s; x.scale(s, s);
  const bw = r.width / (LAST + 1), H = r.height - 15, mx = Math.max(...city.days), here = Math.floor(day);
  city.days.forEach((n, i) => { const h = n ? 2 + Math.sqrt(n / mx) * (H - 4) : 1; x.fillStyle = i <= here ? '#ffc56e' : '#3f6d5d'; x.fillRect(i * bw, H - h, Math.max(1, bw - .7), h); });
  x.fillStyle = '#bcd2c6'; x.font = '12px "DIN Alternate",system-ui'; for (let m = 0; m < 12; m++) if (r.width > 560 || m % 2 === 0) x.fillText(new Date(city.year, m, 1).toLocaleDateString('en-US', {month: 'short'}), Math.round((new Date(city.year, m, 1, 12) - new Date(city.year, 0, 1)) / 864e5 - .5) * bw, r.height - 2);
  x.fillStyle = '#f3f7f2'; x.fillRect(clamp((day + .5) * bw, 1, r.width - 1) - 1, 0, 2, H);
}

// Labels
const layer = $('labels'), v3 = new THREE.Vector3(), mk = (cls, txt) => { const e = document.createElement('div'); e.className = cls; e.textContent = txt; e.style.opacity = 0; layer.append(e); return e; };
const signs = Object.values(districts).map(d => { const n = d.blocks.length, x = d.blocks.reduce((a, b) => a + b[0], 0) / n * 34, z = d.blocks.reduce((a, b) => a + b[1], 0) / n * 34; return {e: mk('sign', d.name), x, z}; });
const tags = projects.map(p => ({e: mk('tag', p.name), p}));
function place(e, x, y, z, op, solid) { v3.set(x, y, z).project(cam); const ok = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 && !(solid && behind(x, y, z)); const X = (v3.x * .5 + .5) * innerWidth, Yy = (-v3.y * .5 + .5) * innerHeight; e.style.opacity = ok ? op : 0; if (ok && op) e.style.transform = `translate(${X.toFixed(1)}px,${Yy.toFixed(1)}px) translate(-50%,-100%)`; return ok ? [X, Yy] : null; }
// Hide names obscured by the tallest building.
const towerBox = new THREE.Box3(), los = new THREE.Ray(), at3 = new THREE.Vector3();
const tower = projects.reduce((best, p) => !best || p.n > best.n ? p : best, null);
function behind(x, y, z) { if (!tower) return false; towerBox.min.set(tower.x - tower.w / 2, 0, tower.z - tower.depth / 2); towerBox.max.set(tower.x + tower.w / 2, topAt(tower, day), tower.z + tower.depth / 2); los.origin.copy(cam.position); los.direction.set(x, y, z).sub(cam.position); const d = los.direction.length(); los.direction.normalize(); return !!los.intersectBox(towerBox, at3) && at3.distanceTo(cam.position) < d; }
let hover = null;
function labels() {
  const onTour = playing || body.classList.contains('touring'), used = [];
  tags.sort((a, b) => b.p.n - a.p.n);
  for (const {e, p} of tags) {
    let op = 0; const age = day - p.floors[0][0];
    if (p === sel || p === hover) op = 1; else if (onTour && age >= 0 && age < 13 && day < LAST) op = smooth(0, 1, age) * smooth(13, 10, age);
    if (!op) { if (e.style.opacity !== '0') e.style.opacity = 0; continue; }
    const at = place(e, p.x, topAt(p, day) + (p === tower ? 12 : p.n > 15 ? 8 : 2.6), p.z, op, p !== tower), w = p.name.length * 11 + 16; if (!at) continue;
    if (used.some(u => Math.abs(u[0] - at[0]) < (u[2] + w) / 2 && Math.abs(u[1] - at[1]) < 32)) e.style.opacity = 0; else used.push([...at, w]);
  }
  const showSigns = !onTour && (free || sel) && !film, placed = [];
  signs.forEach(s => { const at = place(s.e, s.x, 1.5, s.z + 15, showSigns ? 1 : 0); if (!at || !showSigns) return; if (placed.some(q => Math.abs(q[0] - at[0]) < 150 && Math.abs(q[1] - at[1]) < 28)) s.e.style.opacity = 0; else placed.push(at); });
}

function ui() {
  const onTour = playing || body.classList.contains('touring'); $('date').textContent = fmt(day, {month: 'short', day: 'numeric'}); $('play').textContent = playing ? 'Pause' : 'Play'; $('scrub').value = day; $('scrub').setAttribute('aria-valuetext', long(day)); $('follow').hidden = !(playing && free);
  const n = notes.filter(k => day >= k[0] && day < k[0] + 11).pop(); $('note').textContent = n ? n[1] : '';
  const f = onTour ? smooth(T_OUT + 5, T_OUT + 3, tour) : 1; $('when').style.opacity = onTour ? f * smooth(1, 3, tour) : 0; $('end').style.opacity = onTour ? smooth(TOTAL - 5, TOTAL - 3, tour) : 0; drawDays();
}
function show(p) {
  sel = p; $('panel').hidden = !p; $('find').value = p ? p.id : ''; if (!p) return;
  $('pn').textContent = p.name; $('pa').textContent = p.about; const f = p.floors, big = f.reduce((a, b) => b[2] > a[2] ? b : a), end = f[f.length - 1][0], old = f.filter(x => x[0] < 0).length;
  const rows = [['Broke ground', long(f[0][0])], ['Last worked on', long(end)], ['Height', plural(p.n, 'floor') + (old ? `, ${old} from 2025` : '')], ['Commits', p.commits.toLocaleString('en-US') + (p.agents ? `, ${p.agents} by agents` : '')], ['Biggest day', `${long(big[0])}, ${plural(big[2], 'commit')}`], ['Usual hour', hourName(p.hour)]]; if (p.tag) rows.push(['Latest tag', p.tag]);
  $('pf').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  const c = $('pc'); c.replaceChildren(); const h = s => { const e = document.createElement('h3'); e.textContent = s; c.append(e); }; h('Latest work'); p.last.forEach(([d, s]) => { const e = document.createElement('p'), t = document.createElement('time'); t.textContent = long(d) + ' '; e.append(t, s); c.append(e); });
  if (p.next) { h('Still open in its handoff'); const e = document.createElement('p'); e.textContent = p.next; c.append(e); }
}
let fly = null;
function visit(p) { stop(); body.classList.add('visiting'); $('intro').style.display = 'none'; free = true; controls.autoRotate = false; if (day < p.floors[0][0]) day = LAST; show(p); const h = topAt(p, day), r = Math.max(30, h * 1.75), d = new THREE.Vector3(.62, .42, .72).normalize(); const side = innerWidth > 820 ? r * .16 : 0; const to = new THREE.Vector3(p.x + side * .76, h * .52, p.z - side * .65); fly = {t: 0, p0: cam.position.clone(), t0: controls.target.clone(), p1: to.clone().addScaledVector(d, r), t1: to}; if (calm) fly.t = 1; }

function quiet() { music?.stop(); music = null; }
function sing() { quiet(); if (!sound || film) return; ac ??= new AudioContext(); ac.resume(); music = score(ac, tour, timeOf, TOTAL); }
function start(t) { tour = t; playing = true; free = false; fly = null; show(null); $('intro').style.display = 'none'; body.classList.add('playing', 'touring'); sing(); }
function stop() { playing = false; body.classList.remove('playing', 'touring'); quiet(); }
$('watch').onclick = () => start(0);
$('play').onclick = () => { if (playing) { playing = false; body.classList.remove('playing'); controls.target.copy(ct); free = true; quiet(); } else start(body.classList.contains('touring') && tour < TOTAL ? tour : day >= LAST - 1 ? 0 : timeOf(day)); };
$('scrub').oninput = e => { const was = playing; day = +e.target.value; tour = timeOf(day); $('intro').style.display = 'none'; if (!was) { body.classList.add('touring'); free = true; controls.autoRotate = false; } else sing(); };
$('find').onchange = e => { const p = by(e.target.value); if (p) visit(p); else show(null); };
$('close').onclick = () => show(null);
$('follow').onclick = () => { free = false; };
$('night').onclick = e => { night = !night; e.currentTarget.setAttribute('aria-pressed', night); };
$('sound').onclick = e => { sound = !sound; e.currentTarget.setAttribute('aria-pressed', sound); if (!sound) quiet(); else if (playing) sing(); };
addEventListener('keydown', e => { if (e.key === 'Escape') show(null); if (e.key === ' ' && (e.target === body || e.target === $('c'))) { e.preventDefault(); $('play').click(); } });
controls.addEventListener('start', () => { if (playing && !free) controls.target.copy(ct); free = true; fly = null; controls.autoRotate = false; });

const ray = new THREE.Raycaster(), m2 = new THREE.Vector2(); let down = null;
const hit = e => { m2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m2, cam); world.walls.computeBoundingSphere(); const h = ray.intersectObject(world.walls)[0]; return h ? world.pick(h) : null; };
let hx = null; $('c').onpointermove = e => { hx = e.buttons ? null : e; }; $('c').onpointerleave = () => { hx = null; hover = null; };
$('c').onpointerdown = e => { down = [e.clientX, e.clientY]; }; $('c').onpointerup = e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const p = hit(e); if (p) visit(p); } };

let shKey = '';
function render() { const k = (night ? 'n' : '') + Math.round(day * 3); if (k !== shKey) { renderer.shadowMap.needsUpdate = true; shKey = k; } const n = world.U.uNight.value; bloom.strength = .06 + .17 * n; comp.render(); }
function frame(t) { tour = t; day = dayOf(t); shot(t); cam.position.copy(cp); cam.lookAt(ct); world.draw(day, t, false, dpr); ui(); cam.updateMatrixWorld(); labels(); render(); }
size(); addEventListener('resize', size);

let prev = 0, slow = 0, seen = 0;
function loop(now) {
  const dt = Math.min(.1, (now - prev) / 1000 || 0); prev = now; clock += dt;
  if (++seen > 40) { slow = slow * .95 + dt * .05; if (slow > .03 && dpr > .8 && document.hasFocus()) { dpr = Math.max(.8, dpr - .25); slow = .016; seen = 0; size(); } }
  if (playing) { tour += dt; if (tour >= TOTAL) { tour = TOTAL; playing = false; body.classList.remove('playing'); controls.target.copy(ct); free = true; setTimeout(() => { if (!playing) body.classList.remove('touring'); }, 7000); } day = dayOf(tour); shot(tour); }
  if (playing && !free) { cam.position.copy(cp); cam.lookAt(ct); }
  else { if (fly) { fly.t = Math.min(1, fly.t + dt / 1.8); const u = smooth(0, 1, fly.t); cam.position.lerpVectors(fly.p0, fly.p1, u); cam.position.y += Math.sin(u * Math.PI) * 14; controls.target.lerpVectors(fly.t0, fly.t1, u); if (fly.t >= 1) fly = null; } controls.update(dt); if (cam.position.y < 1.5) cam.position.y = 1.5; }
  world.draw(day, clock, night, dpr); if (hx) { hover = hit(hx); $('c').style.cursor = hover ? 'pointer' : ''; hx = null; }
  ui(); cam.updateMatrixWorld(); labels(); render(); requestAnimationFrame(loop);
}
window.yearCity = {frame, TOTAL, visit: id => visit(by(id)), async wav() { const c = new OfflineAudioContext(2, 44100 * (TOTAL + 2), 44100); score(c, 0, timeOf, TOTAL); const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[2 * i] = clamp(L[i], -1, 1) * 32767; o[2 * i + 1] = clamp(R[i], -1, 1) * 32767; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }};
if (film) { body.classList.add('playing', 'touring'); $('intro').style.display = 'none'; frame(0); } else requestAnimationFrame(loop);
