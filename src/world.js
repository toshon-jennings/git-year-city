// The city itself. draw(day, t) is a pure function of its inputs, so the film renders frame by frame.
import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import city from './city.json';

export const LAST = city.days.length - 1, FLOOR = 0.45, PITCH = 34, BASE = 1.15;
const HALF = PITCH * 2.5 + 7;
const rnd = s => { const x = Math.sin(s * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const projects = city.projects, districts = city.districts;

// Lots: tallest buildings take the lots nearest the square.
for (const [key, d] of Object.entries(districts)) {
  const own = projects.filter(p => p.d === key).sort((a, b) => b.floors.length - a.floors.length);
  const lots = d.blocks.flatMap(([c, r]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [c * PITCH + i * 6.4, r * PITCH + j * 6.4]));
  lots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  own.forEach((p, i) => {
    [p.x, p.z] = lots[i];
    p.n = p.floors.length;
    p.w = 6 + 1.45 * Math.log10(p.commits);
    p.depth = p.w * (0.86 + 0.14 * rnd(p.n + p.x));
    p.wall = new THREE.Color(d.walls[i % d.walls.length]).offsetHSL(0, 0, (rnd(i + p.x) - .5) * .05);
  });
  d.empty = lots.slice(own.length);
}
const setback = (p, i) => {
  const f = i / p.n;
  return p.n < 16 ? 1 : f < .36 ? 1 : f < .72 ? .84 : .68;
};
export const floorsAt = (p, day) => { let n = 0; while (n < p.n && p.floors[n][0] <= day) n++; return n; };
export const topAt = (p, day) => { const n = floorsAt(p, day); return n ? BASE + n * FLOOR : 0; };

// Year as one day. p, sky top, horizon, light colour, light strength, ambient, night
const SKY = [
  [0, '#2a3b66', '#eba58a', '#ffb58c', 1.7, .75, .7], [.09, '#5a88bd', '#f2d3bd', '#ffdcbc', 2.7, 1.1, .1],
  [.3, '#4b90cd', '#d2e6ec', '#fff1dc', 3.3, 1.35, 0], [.55, '#2f7dcb', '#cbe3ec', '#fff6e6', 3.6, 1.4, 0],
  [.76, '#5680b2', '#f3cd9a', '#ffcb84', 3.2, 1.15, .02], [.87, '#3a4078', '#f1845c', '#ff8d52', 2.3, .85, .5],
  [.93, '#1a234b', '#76587c', '#8d83bd', .9, .65, .92], [1, '#060b1e', '#1c2b50', '#9fb6ea', 1.0, .5, 1],
].map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), k[4], k[5], k[6]]);
const GRASS = [[0, '#87907a'], [.2, '#7d8f60'], [.35, '#66814a'], [.6, '#5b7442'], [.78, '#8c7f4b'], [.9, '#776f52'], [1, '#79806c']].map(([a, c]) => [a, new THREE.Color(c)]);
const LEAF = [[0, '#dfe6ea'], [.17, '#cfd8c4'], [.26, '#eebfcb'], [.34, '#86a55c'], [.6, '#47703a'], [.74, '#d59a3a'], [.83, '#c0562b'], [.92, '#9a8a78'], [1, '#dfe6ea']].map(([a, c]) => [a, new THREE.Color(c)]);
const ramp = (keys, p, out) => { let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++; return out.lerpColors(keys[i][1], keys[i + 1][1], clamp((p - keys[i][0]) / (keys[i + 1][0] - keys[i][0]))); };

const U = {uNight: {value: 0}, uSnow: {value: 0}, uTime: {value: 0}, uTop: {value: new THREE.Color()}, uHor: {value: new THREE.Color()}, uSun: {value: new THREE.Vector3()}, uSunC: {value: new THREE.Color()}};

// Snow settles on anything facing up.
function snowy(mat, more) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 upN = objectNormal;
      #ifdef USE_INSTANCING
        upN = mat3(instanceMatrix) * upN;
      #endif
      vUp = normalize(inverse(transpose(mat3(modelMatrix))) * upN).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float uSnow, uNight, uTime;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.95), uSnow * smoothstep(.45,.8,vUp) * SNOWK);'.replace('SNOWK', (mat.userData.snow ?? .9).toFixed(2)));
    more?.(s);
  };
  mat.customProgramCacheKey = () => (mat.userData.key || 'snow') + (mat.userData.snow ?? .9);
  return mat;
}
const std = (color, o = {}) => { const {snow, ...r} = o; const m = new THREE.MeshStandardMaterial({color, roughness: .85, ...r}); m.userData.snow = snow; return snowy(m); };
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export function buildWorld(scene) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
  const put = (mesh, i, x, y, z, sx, sy, sz, rot = 0) => mesh.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, rot), S.set(sx, sy, sz)));
  const inst = (geo, mat, n, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };

  // Sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 uTop,uHor,uSun,uSunC; uniform float uNight,uTime;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
      void main(){ vec3 v = normalize(d); float e = max(v.y,0.);
        vec3 c = mix(uHor,uTop,pow(smoothstep(0.,.5,e),.55));
        float s = max(dot(v,normalize(uSun)),0.);
        c += uSunC*(pow(s,mix(350.,2600.,uNight))*mix(1.1,.4,uNight) + pow(s,mix(9.,60.,uNight))*mix(.16,.07,uNight));
        c = mix(c, vec3(1.5,1.55,1.6), smoothstep(.99955,.9997,s)*uNight);
        vec3 g = floor(v*230.); float st = step(.9982,h(g)) * smoothstep(.04,.3,v.y) * smoothstep(.6,1.,uNight);
        vec3 q = fract(v*230.)-.5; c += st*smoothstep(.45,.0,length(q))*vec3(.9,.95,1.1)*(.4+h(g+3.));
        gl_FragColor = vec4(c,1.); }`}));
  sky.frustumCulled = false; scene.add(sky);
  scene.fog = new THREE.FogExp2(0xffffff, .00125);

  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, {left: -150, right: 150, top: 170, bottom: -110, near: 10, far: 700}); sun.shadow.bias = -.0004; sun.shadow.normalBias = .25;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x777766, 1); scene.add(sun, sun.target, hemi);

  // River
  const water = new Reflector(new THREE.PlaneGeometry(3000, 3000), {textureWidth: 1024, textureHeight: 640, multisample: 0, clipBias: .003, shader: {
    name: 'River', uniforms: {color: {value: null}, tDiffuse: {value: null}, textureMatrix: {value: null}, uTime: {value: 0}, uNight: {value: 0}, uTop: {value: new THREE.Color()}, uHor: {value: new THREE.Color()}},
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 w; void main(){ vUv = textureMatrix*vec4(position,1.); w = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uNight; uniform vec3 uTop,uHor; varying vec4 vUv; varying vec3 w;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float hgt(vec2 p){ return n(p*.22+uTime*.25)+.5*n(p*.55-uTime*.33)+.25*n(p*1.3+uTime*.5); }
      void main(){ vec3 V = cameraPosition-w; float dist = length(V); V/=dist; float e=.35; float a=hgt(w.xz);
        vec2 g = vec2(hgt(w.xz+vec2(e,0.))-a, hgt(w.xz+vec2(0.,e))-a)/e; float fade = 1./(1.+dist*.004);
        vec2 uv = vUv.xy/vUv.w + g*vec2(.03,.11)*fade;
        vec3 r = (texture2D(tDiffuse,uv).rgb*2.+texture2D(tDiffuse,uv+vec2(0.,.008)).rgb+texture2D(tDiffuse,uv-vec2(0.,.008)).rgb)/4.;
        vec3 N = normalize(vec3(-g.x*.35*fade,1.,-g.y*.35*fade)); float F = .1+.9*pow(1.-max(dot(N,V),0.),3.);
        vec3 deep = mix(uTop*.34+vec3(.0,.025,.03), uTop*.5, uNight);
        vec3 c = mix(deep,r,clamp(F+.3*uNight,0.,1.)); c = mix(uHor,c,exp(-dist*dist*.0000016)); gl_FragColor = vec4(c,1.); }`}});
  water.rotation.x = -Math.PI / 2; water.position.y = -2.2; scene.add(water);

  // Ground
  const rr = (s, r) => { const p = new THREE.Shape(); p.moveTo(-s + r, -s); p.lineTo(s - r, -s); p.quadraticCurveTo(s, -s, s, -s + r); p.lineTo(s, s - r); p.quadraticCurveTo(s, s, s - r, s); p.lineTo(-s + r, s); p.quadraticCurveTo(-s, s, -s, s - r); p.lineTo(-s, -s + r); p.quadraticCurveTo(-s, -s, -s + r, -s); return p; };
  const slab = (s, r, h, y, mat) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(rr(s, r), {depth: h, bevelEnabled: false, curveSegments: 10}).rotateX(-Math.PI / 2).translate(0, y, 0), mat); m.receiveShadow = true; scene.add(m); return m; };
  slab(HALF + 2, 16, 3, -3.4, std('#8d8678'));
  slab(HALF, 15, .4, -.4, std('#54575b', {snow: .42}));
  const blocks = [];
  for (let c = -2; c <= 2; c++) for (let r = -2; r <= 2; r++) blocks.push([c * PITCH, r * PITCH]);
  const walk = inst(box(26.5, .35, 26.5, 0, .17, 0), std('#a9a597', {snow: .7}), 25, false);
  const lawnMat = std('#ffffff'), lawn = inst(box(24, .12, 24, 0, .4, 0), lawnMat, 25, false);
  blocks.forEach(([x, z], i) => { put(walk, i, x, 0, z, 1, 1, 1); put(lawn, i, x, 0, z, x || z ? 1 : .001, 1, x || z ? 1 : .001); });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, .2, 48).translate(0, .42, 0), std('#c7bda8', {snow: .75})); plaza.receiveShadow = true; scene.add(plaza);

  // Lane marks
  const dashes = []; for (let l = -2.5; l <= 2.5; l++) for (let k = -82; k <= 82; k += 5) { if (Math.abs(l) === 2.5 && Math.abs(k) > 74) continue; dashes.push([l * PITCH, k, 0], [k, l * PITCH, 1]); }
  const dash = inst(box(.16, .02, 2, 0, .02, 0), std('#d6d2c2', {snow: .3}), dashes.length, false);
  dashes.forEach(([x, z, r], i) => put(dash, i, x, 0, z, 1, 1, 1, r * Math.PI / 2));

  // Buildings: one instance per floor, plus a street-level storey each.
  const cells = []; projects.forEach((p, pi) => { cells.push({p, pi, i: -1}); p.floors.forEach((f, i) => cells.push({p, pi, i, f})); });
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), N = cells.length;
  const aHours = new Float32Array(N), aGlow = new Float32Array(N), aSeed = new Float32Array(N);
  geo.setAttribute('aHours', new THREE.InstancedBufferAttribute(aHours, 1)); geo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(aGlow, 1).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  const wallMat = new THREE.MeshStandardMaterial({roughness: .8}); wallMat.userData = {key: 'wall', snow: .92};
  snowy(wallMat, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHours,aGlow,aSeed; varying float vH,vG,vS,vP; varying vec2 vF; varying vec3 vFn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=aHours; vG=aGlow; vS=aSeed; vF=uv; vFn=normal; vP=max(1.,floor((abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz))/5.2));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vH,vG,vS,vP; varying vec2 vF; varying vec3 vFn; vec3 winE;
      float hh(vec2 p){ return fract(sin(dot(p,vec2(12.7,311.7)))*43758.5); }`)
      .replace('#include <color_fragment>', `winE = vec3(0.);
      if (abs(vFn.y) < .5) {
        // north 0-5, east 6-11, south 12-17, west 18-23
        float face = vFn.z < -.5 ? 0. : vFn.x > .5 ? 1. : vFn.z > .5 ? 2. : 3.;
        float u = vF.x*6., col = floor(u), f = fract(u), wu = fwidth(u), wv = fwidth(vF.y);
        float hour = face*6. + clamp(col,0.,5.);
        float shop = step(vH,-.5);
        float lit = shop > .5 ? 0. : mod(floor(vH / exp2(hour) + .0001), 2.);
        float n = floor(vP+.5), wp = wu*n, fp = fract(f*n); float mx = smoothstep(.16-wp,.16+wp,fp)*(1.-smoothstep(.84-wp,.84+wp,fp)), my = smoothstep(.2-wv,.2+wv,vF.y)*(1.-smoothstep(.82-wv,.82+wv,vF.y));
        float m = mix(mx*my, .42, clamp(max(wp,wv)*1.1-.35,0.,1.));
        float r = hh(vec2(vS,hour));
        vec3 glass = mix(vec3(.10,.14,.18), vec3(.30,.38,.44), r*.5);
        diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.16*step(vF.y,.07)), glass, m*.86);
        vec3 amber = mix(vec3(1.,.44,.11), vec3(1.,.62,.27), r);
        float dim = step(1.-.72*vG, r) * (.12+.3*vG) + .018;
        float on = shop > .5 ? .2+.75*vG : lit > .5 ? mix(.6,1.55,vG) : dim;
        winE = amber*on*m*(.06*lit + uNight);
      }
      #include <color_fragment>`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += winE;');
  });
  const walls = inst(geo, wallMat, N);
  cells.forEach((c, k) => { aHours[k] = c.f ? c.f[1] : -1; aSeed[k] = c.pi * 7.3 + c.i; walls.setColorAt(k, C.copy(c.p.wall).multiplyScalar(c.i < 0 ? .72 : 1)); });

  // Roofs
  const roofMat = ['#6d4a3f', '#4d5a60', '#5b5f52', '#7c4336'].map(c => std(c)), metal = std('#5b5e60', {roughness: .5, metalness: .4}), beacon = new THREE.MeshBasicMaterial({color: 0xffffff});
  const gable = (() => { const g = new THREE.BufferGeometry(), a = [-.56, 0, -.56], b = [.56, 0, -.56], c = [.56, 0, .56], d = [-.56, 0, .56], e = [0, 1, -.56], f = [0, 1, .56]; g.setAttribute('position', new THREE.Float32BufferAttribute([a, d, f, a, f, e, b, e, f, b, f, c, d, c, f, b, a, e].flat(), 3)); g.computeVertexNormals(); return g; })();
  const tank = mergeGeometries([new THREE.CylinderGeometry(.5, .5, 1, 14).translate(0, 1.15, 0), new THREE.ConeGeometry(.6, .45, 14).translate(0, 1.87, 0), ...[-1, 1].flatMap(i => [-1, 1].map(j => new THREE.CylinderGeometry(.05, .05, .7, 5).translate(i * .3, .35, j * .3)))]);
  projects.forEach((p, i) => {
    const g = p.roof = new THREE.Group(), add = (ge, m, s, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(ge, m); o.scale.set(...s); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    if (p.n <= 5) add(gable, roofMat[i % 4], [p.w, 1.5 + rnd(i), p.depth]).rotation.y = 0;
    else if (p.n < 16) { const s = p.w; add(box(1, 1, 1, 0, .5, 0), metal, [s * 1.05, .28, p.depth * 1.05]); add(tank, roofMat[0], [1.5, 1.5, 1.5], s * .2, .28, -s * .15); add(box(1, 1, 1, 0, .5, 0), p.wallMat = std(p.wall), [s * .32, .9, s * .32], -s * .2, .28, s * .1); }
    else { const s = p.w * setback(p, p.n - 1), h = 5; add(box(1, 1, 1, 0, .5, 0), metal, [s * .8, .8, s * .8]); add(new THREE.CylinderGeometry(.06, .3, h, 8).translate(0, h / 2, 0), metal, [1, 1, 1], 0, .8, 0); g.tip = add(new THREE.SphereGeometry(.3, 12, 8), beacon, [1, 1, 1], 0, h + .8, 0); g.tip.castShadow = false; }
    scene.add(g);
  });

  // Cranes: work in the past seven days
  const crane = inst(mergeGeometries([box(.45, 11, .45, 0, 5.5, 0), box(10, .4, .4, 3, 10.6, 0), box(1.6, 1.1, .9, -2, 10.2, 0), box(.08, 4, .08, 6.6, 8.6, 0), box(.7, .5, .7, 6.6, 6.5, 0), box(.35, 1.8, .35, 0, 11.7, 0)]), std('#d99a2b'), projects.length);

  // Trees
  const spots = [];
  blocks.forEach(([x, z], b) => { for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { spots.push([x + (k - 2.5) * 4.6, z + s * 12.5, .62 + rnd(b * 9 + k) * .3]); if (k && k < 5) spots.push([x + s * 12.5, z + (k - 2.5) * 4.6, .62 + rnd(b * 7 + k) * .3]); } });
  const park = (x, z, n, r) => { for (let i = 0; i < n; i++) { const a = rnd(x + z * 3 + i) * 6.28, q = Math.sqrt(rnd(i * 3.1 + x + 5)) * r; spots.push([x + Math.cos(a) * q, z + Math.sin(a) * q, .9 + rnd(i + z) * .8]); } };
  Object.values(districts).forEach(d => d.empty.forEach(([x, z]) => park(x, z, 6, 4.6))); park(0, -2 * PITCH, 34, 11); park(2 * PITCH, 2 * PITCH, 34, 11);
  const trunk = inst(new THREE.CylinderGeometry(.1, .16, 1.6, 5).translate(0, 1.1, 0), std('#5d4a3b'), spots.length);
  const leafMat = std('#ffffff', {snow: .55, flatShading: true}), leaf = inst(new THREE.IcosahedronGeometry(1.15, 1), leafMat, spots.length);
  spots.forEach(([x, z, s], i) => { put(trunk, i, x, 0, z, s, s * 1.3, s); leaf.setColorAt(i, C.setScalar(.84 + rnd(i) * .32)); });

  // Street lamps and the light they drop
  const lamps = []; blocks.forEach(([x, z]) => { for (const i of [-1, 1]) for (const j of [-1, 0, 1]) lamps.push([x + i * 13.7, z + j * 9], [x + j * 9, z + i * 13.7]); });
  const pole = inst(box(.12, 3.2, .12, 0, 1.6, 0), std('#3a4142'), lamps.length), bulbMat = new THREE.MeshBasicMaterial({color: 0xffffff}), bulb = inst(new THREE.SphereGeometry(.21, 8, 6), bulbMat, lamps.length, false);
  const poolMat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uNight; void main(){ float r=length(v-.5)*2.; gl_FragColor=vec4(vec3(1.,.62,.28)*pow(max(1.-r,0.),2.)*.5*uNight,1.); }'});
  const pool = inst(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), poolMat, lamps.length, false);
  lamps.forEach(([x, z], i) => { put(pole, i, x, .3, z, 1, 1, 1); put(bulb, i, x, 3.6, z, 1, 1, 1); put(pool, i, x, .5 + i * .0002, z, 1, 1, 1); });

  // Cars: one per commit in the past seven days
  const MAXC = 320, carC = ['#b8bcc0', '#2e3a46', '#8c3b32', '#e6e2d6', '#3f5a66', '#c9a24a'], car = inst(mergeGeometries([box(.95, .5, 2.1, 0, .45, 0), box(.82, .42, 1.1, 0, .88, -.1)]), std('#ffffff', {roughness: .4, snow: .3}), MAXC);
  const headMat = new THREE.MeshBasicMaterial(), tailMat = new THREE.MeshBasicMaterial(), head = inst(mergeGeometries([box(.2, .16, .06, -.3, .5, 1.07), box(.2, .16, .06, .3, .5, 1.07)]), headMat, MAXC, false), tail = inst(mergeGeometries([box(.2, .14, .06, -.3, .5, -1.07), box(.2, .14, .06, .3, .5, -1.07)]), tailMat, MAXC, false);
  const cars = Array.from({length: MAXC}, (_, i) => { car.setColorAt(i, C.set(carC[i % 6])); return {l: Math.floor(rnd(i) * 6) - 2.5, ax: i % 2, dir: rnd(i + 50) > .5 ? 1 : -1, o: rnd(i + 99) * 176, v: 5 + rnd(i + 7) * 3}; });
  const week = city.days.map((_, i) => city.days.slice(Math.max(0, i - 6), i + 1).reduce((a, b) => a + b, 0));

  // December tree in the square, one bulb per project
  const xmas = new THREE.Group(), pine = std('#1f4a34', {snow: .5, flatShading: true});
  for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.ConeGeometry(5.2 - k * .82, 4.4, 14), pine); m.position.y = 3.6 + k * 2.15; m.rotation.y = k; m.castShadow = true; xmas.add(m); }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.24, 8, 6), new THREE.MeshBasicMaterial(), projects.length);
  projects.forEach((_, i) => { const f = i / projects.length, a = i * 2.4, r = 5.1 * (1 - f) + .35; put(bulbs, i, Math.cos(a) * r, 2 + f * 13.6, Math.sin(a) * r, 1, 1, 1); bulbs.setColorAt(i, C.set(['#ffb347', '#ff4d3d', '#6fd08c', '#6fb6ff', '#fff0cf'][i % 5]).multiplyScalar(2)); });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(.95), new THREE.MeshBasicMaterial({color: new THREE.Color(2.2, 1.6, .7)})); star.position.y = 17.3; xmas.add(bulbs, star); scene.add(xmas);

  // Falling snow
  const SN = 5000, sp = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i++) sp[i] = rnd(i * 1.37);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const fall = {value: 0}, snow = new THREE.Points(sg, new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {uTime: U.uTime, uFall: fall, uPx: {value: 1}},
    vertexShader: 'uniform float uTime,uPx; varying float a; void main(){ vec3 s=vec3(150.,90.,150.); vec3 p=position*s; p.y-=uTime*(4.+position.x*3.); p.x+=sin(uTime*.6+position.z*40.)*1.6; p=mod(p-cameraPosition,s)-s*.5+cameraPosition; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*clamp(130./-m.z,1.,5.); a=smoothstep(2.,14.,-m.z)*smoothstep(85.,40.,-m.z)*step(-1.,p.y); }',
    fragmentShader: 'uniform float uFall; varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.95,.97,1.),smoothstep(.5,.15,r)*a*uFall*.8); }'}));
  snow.frustumCulled = false; scene.add(snow);

  const pop = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2); // small overshoot
  const day0 = {v: null, n: null}, sunDir = new THREE.Vector3();

  function draw(day, t, forceNight, px = 1) {
    const p = day / LAST, sp_ = forceNight ? 1 : p; let i = 0; while (i < SKY.length - 2 && sp_ > SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], f = clamp((sp_ - a[0]) / (b[0] - a[0])), L = k => a[k] + (b[k] - a[k]) * f;
    U.uTop.value.lerpColors(a[1], b[1], f); U.uHor.value.lerpColors(a[2], b[2], f); U.uSunC.value.lerpColors(a[3], b[3], f); U.uNight.value = L(6); U.uTime.value = t;
    const snowAmt = Math.max(1 - smooth(42, 76, day), smooth(328, 347, day)); U.uSnow.value = snowAmt; fall.value = Math.max(1 - smooth(20, 48, day), smooth(326, 340, day)); snow.material.uniforms.uPx.value = px;
    // Sun east to west through the year; the moon takes over at the end.
    const ang = Math.PI * (.06 + .9 * Math.min(sp_ / .9, 1)), moon = smooth(.905, .945, sp_);
    sunDir.set(Math.cos(ang) * .95, Math.max(.13, Math.sin(ang) * .62), .12 + .2 * Math.cos(ang)).normalize().lerp(V.set(-.62, .42, -.66), moon).normalize();
    U.uSun.value.copy(sunDir); sun.color.copy(U.uSunC.value); sun.intensity = 1.35 * L(4) * (1 - .9 * Math.sin(Math.PI * moon)); sun.position.copy(sunDir).multiplyScalar(320); sun.target.position.set(0, 30, 0); sun.position.y += 30;
    hemi.intensity = L(5) * .8; hemi.color.copy(U.uTop.value).lerp(C.set('#ffffff'), .45); hemi.groundColor.copy(U.uHor.value).lerp(C.set('#8a8578'), .5); scene.fog.color.copy(U.uHor.value);
    const w = water.material.uniforms; w.uTime.value = t; w.uNight.value = U.uNight.value; w.uTop.value.copy(U.uTop.value); w.uHor.value.copy(U.uHor.value);
    bulbMat.color.setRGB(1, .72, .4).multiplyScalar(.5 + 1.5 * U.uNight.value); headMat.color.setRGB(1, .95, .8).multiplyScalar(.7 + 2.2 * U.uNight.value); tailMat.color.setRGB(1, .12, .07).multiplyScalar(.5 + 1.8 * U.uNight.value); beacon.color.setRGB(1, .3, .15).multiplyScalar(.6 + 2.6 * U.uNight.value);
    tail.visible = head.visible = pool.visible = true;

    const nCars = Math.min(MAXC, week[Math.floor(day)]);
    for (let k = 0; k < nCars; k++) { const c = cars[k], s = ((c.o + c.v * t) % 176) - 88, pos = c.dir * s, side = c.dir * (c.ax ? -1.7 : 1.7) * -1, x = c.ax ? pos : c.l * PITCH + side, z = c.ax ? c.l * PITCH + side : pos, k1 = smooth(88, 82, Math.abs(s)), rot = c.ax ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI); for (const m of [car, head, tail]) put(m, k, x, .02, z, k1, k1, k1, rot); }
    for (const m of [car, head, tail]) { m.count = nCars; m.instanceMatrix.needsUpdate = true; }

    if (day0.v !== day) {
      projects.forEach(q => { q.h = 0; q.lastDay = -999; });
      cells.forEach((c, k) => {
        const q = c.p, born = c.f ? c.f[0] : q.floors[0][0], g = day >= LAST ? (born <= day ? 1 : 0) : pop((day - born) / 2.2 + .02), s = c.i < 0 ? 1.07 : setback(q, c.i), h = c.i < 0 ? BASE : FLOOR;
        if (g > 0) { put(walls, k, q.x, .45 + q.h, q.z, q.w * s, h * g, q.depth * s); q.h += h * g; if (c.f) q.lastDay = born; } else put(walls, k, q.x, -20, q.z, .001, .001, .001);
      });
      cells.forEach((c, k) => { aGlow[k] = Math.exp(-Math.max(0, day - c.p.lastDay) / 38); });
      projects.forEach((q, k) => {
        q.roof.visible = q.h > .3; q.roof.position.set(q.x, .45 + q.h, q.z);
        const since = day - q.lastDay, cs = q.h > .3 ? Math.min(1, smooth(7.5, 6.5, since)) * (q.n > 15 ? 1 : .55) : 0, s = Math.max(cs, .0001); put(crane, k, q.x - q.w * .3, cs ? .45 + q.h : -30, q.z + q.w * .2, s, s, s, k * 2.1 + t * .12);
      });
      walls.instanceMatrix.needsUpdate = geo.attributes.aGlow.needsUpdate = true;
      const full = .5 + .5 * smooth(.2, .36, p) - .45 * smooth(.8, .93, p);
      spots.forEach(([x, z, s], k) => put(leaf, k, x, 2.75 * s, z, s * full, s * full * 1.12, s * full, k)); leaf.instanceMatrix.needsUpdate = true;
      ramp(LEAF, p, leafMat.color); ramp(GRASS, p, lawnMat.color);
      xmas.scale.setScalar(Math.max(.0001, pop((day - 333) / 9))); xmas.visible = day > 333; xmas.position.y = .5;
      sun.shadow.needsUpdate = true;
    }
    const cr = projects.some(q => day - q.lastDay < 7.5); if (cr) { projects.forEach((q, k) => { if (day - q.lastDay < 7.5 && q.h > .3) { const s = Math.min(1, smooth(7.5, 6.5, day - q.lastDay)) * (q.n > 15 ? 1 : .55) || .0001; put(crane, k, q.x - q.w * .3, .45 + q.h, q.z + q.w * .2, s, s, s, k * 2.1 + t * .12); } }); } crane.instanceMatrix.needsUpdate = true;
    day0.v = day;
  }
  const pick = hit => cells[hit.instanceId]?.p;
  return {draw, walls, pick, U};
}
export {city, clamp, smooth, rnd};
