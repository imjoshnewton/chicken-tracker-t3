/* FlockNerd models: an open molded-pulp carton and a woven basket, with eggs that drop into place. */
import {THREE, makeRenderer, studioEnv, keyLight, tex, loadModel, contactShadow, shadowCatcher, patch, fill, still} from './studio.js';

const DEG = Math.PI / 180, OPEN = 108 * DEG, MAX = 48, G = 620;
/* Shell colours with how speckled each hen's eggs are. */
const SHELLS = [[0xe6d0b4, .12], [0xad7450, .75], [0xefe6d9, .0], [0xc19470, .35], [0xb9cbc1, .05], [0x966044, .95], [0xd6b793, .3], [0xe6dccf, .02], [0xc49c7a, .55], [0xb7bda3, .15]];
const pick = i => SHELLS[(i * 7 + (i >> 3) * 3) % SHELLS.length];
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

let assets;
/* Unpacks the bundled model and textures once per page. */
export const loadFlock = data => assets ??= Promise.all([loadModel(data.model), tex(data.pulp), tex(data.shell), tex(data.groundCarton, false), tex(data.groundBasket, false)])
  .then(([geo, pulp, shell, gc, gb]) => { Object.values(geo).forEach(fill); return {geo, layout: data.layout, pulp, shell, gc, gb}; });

function materials(a) {
  const pulpU = {pulp: {value: a.pulp}}, S = THREE.DoubleSide;
  const pulpMat = () => patch(new THREE.MeshStandardMaterial({color: 0xb7a88f, roughness: .96, side: S}), {uniforms: pulpU, head: 'uniform sampler2D pulp;',
    color: 'vec4 pf = tri(pulp, vObj * .155, vObjN), pc = tri(pulp, vObj * .043 + .37, vObjN); diffuseColor.rgb *= 1. + (pf.g - .5) * .5 + (pc.g - .5) * .45; diffuseColor.rgb *= 1. + (pf.b - .5) * 1.1; diffuseColor.rgb *= mix(vec3(.72, .62, .5), vec3(1.), smoothstep(.0, .75, vBake.r));',
    bump: 'normal = bumpN(normal, pf.r * .075 + pc.r * .06, 1.);', ao: .9});
  const cane = patch(new THREE.MeshStandardMaterial({color: 0xb08a58, roughness: .66}), {uniforms: pulpU, head: 'uniform sampler2D pulp;',
    color: `vec4 gs = texture2D(pulp, vec2(vST.x * .16, vST.y * 1.0 + floor(vBake.g * 40.) * .13)), gl = texture2D(pulp, vec2(vST.x * .05, vBake.g * 3.));
      diffuseColor.rgb *= vBake.g * (1. + (gs.r - .5) * .9 + (gl.g - .5) * .9); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .45, .30), smoothstep(.62, .75, gl.g) * .5);
      diffuseColor.rgb *= mix(vec3(.42, .28, .17), vec3(1.), smoothstep(.02, .55, vBake.r));`,
    bump: 'normal = bumpN(normal, gs.r * .05, 1.);', rough: 'roughnessFactor += (gs.r - .5) * .3;', ao: .95});
  const straw = patch(new THREE.MeshStandardMaterial({color: 0xd9b566, roughness: .7, side: S}), {color: 'diffuseColor.rgb *= vBake.g * mix(vec3(.45,.33,.2), vec3(1.), smoothstep(0., .6, vBake.r));', ao: .9});
  return {pulpMat, cane, straw};
}
function eggMaterial(a, i, dark) {
  const [c, s] = pick(i);
  const u = {shell: {value: a.shell}, spk: {value: s}, off: {value: new THREE.Vector2(rnd(i), 0)}, sinkY: dark.y, sinkH: dark.h};
  return patch(new THREE.MeshPhysicalMaterial({color: new THREE.Color(c).multiplyScalar(.94 + .12 * rnd(i + 90)), roughness: .5, clearcoat: .12, clearcoatRoughness: .45, sheen: .25, sheenRoughness: .8, sheenColor: 0xffe9d2}), {uniforms: u,
    head: 'uniform sampler2D shell; uniform float spk, sinkY, sinkH; uniform vec2 off;',
    color: `vec4 sh = texture2D(shell, vST + off); diffuseColor.rgb *= 1. + (sh.g - .5) * .22; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.40, .25, .17), sh.r * spk * .85);
      float sunk = smoothstep(sinkY, sinkY + sinkH, vWorld.y); diffuseColor.rgb *= mix(vec3(.38, .31, .26), vec3(1.), sunk);`,
    bump: 'normal = bumpN(normal, sh.b * .035, 1.);', rough: 'roughnessFactor += (sh.g - .5) * .2;', ao: 0});
}

class Scene3D {
  constructor(canvas, a, orbit) {
    this.canvas = canvas; this.a = a; this.r = makeRenderer(canvas); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(26, 1.6, 5, 600);
    this.scene.environment = studioEnv(this.r); this.scene.environmentIntensity = .62;
    this.sun = keyLight(this.scene, 34, this.light); this.r.shadowMap.autoUpdate = false; this.moved = true; this.mats = materials(a); this.scene.add(shadowCatcher(.26));
    this.yaw = 0; this.pitch = this.basePitch; this.zoom = 1; this.count = 0; this.eggs = []; this.raf = 0;
    this.ro = new ResizeObserver(() => this.kick()); this.ro.observe(canvas);
  }
  /* Browsers allow only a few graphics contexts, so give this one back. */
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.scene.environment?.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
  kick() { if (!this.raf && !this.gone) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); } }
  fit(halfW, tall, deep, cy, cz) {
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return false;
    if (this.w !== w || this.h !== h) { this.r.setSize(w, h, false); this.w = w; this.h = h; }
    const cam = this.cam, t = Math.tan(cam.fov * DEG / 2), p = this.pitch; cam.aspect = w / h;
    const cs = Math.abs(Math.cos(this.yaw)), sn = Math.abs(Math.sin(this.yaw)), hw = halfW * cs + deep / 2 * sn, dp = deep * cs + 2 * halfW * sn;
    const d = Math.max((hw + 1) / (t * cam.aspect) + dp * .35, ((tall * Math.cos(p) + dp * Math.sin(p)) / 2 + 1) / t + dp * .12) / this.zoom;
    cam.position.set(Math.sin(this.yaw) * Math.cos(p) * d, cy + Math.sin(p) * d, cz + Math.cos(this.yaw) * Math.cos(p) * d);
    cam.lookAt(0, cy, cz); cam.updateProjectionMatrix(); return true;
  }
  stepEggs(dt) {
    let mv = false;
    for (const e of this.eggs) {
      if (e.delay > 0) { e.delay -= dt; e.m.visible = false; mv = true; continue; }
      e.m.visible = true;
      if (e.y > 0 || e.v) { e.v -= G * dt; e.y += e.v * dt; if (e.y <= 0) { e.y = 0; e.v = Math.abs(e.v) > 34 ? -e.v * .24 : 0; e.wob = Math.min(.16, Math.abs(e.v) * .003 + e.wob * .5); } mv = true; }
      if (e.wob > .002) { e.t = (e.t || 0) + dt; e.wob *= Math.exp(-5 * dt); mv = true; } else e.wob = 0;
      e.place();
    }
    return mv;
  }
  hop() { if (still()) return; this.eggs.slice(-12).forEach((e, i) => { if (!e.y) { e.v = 62; e.y = .01; e.delay = i * .03; } }); this.kick(); }
}

export class Carton extends Scene3D {
  get basePitch() { return 36 * DEG; }
  get light() { return [-17, 48, 28]; }
  constructor(canvas, a) {
    super(canvas, a); this.stack = a.layout.rim + a.layout.lidH + .25; this.lift = 0; this.units = [];
    this.scene.add(this.blob = contactShadow(a.gc, 56, .75)); this.dark = {y: {value: 0}, h: {value: 3.2}}; this.add(false); this.kick();
  }
  add(drop) {
    const {geo} = this.a, g = new THREE.Group(), mat = this.mats.pulpMat(), mk = (n, p) => { const m = new THREE.Mesh(geo[n], mat); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
    mk('tray', g); mk('flap', g); const lid = new THREE.Group(); mk('lid', lid); lid.position.set(0, this.a.layout.rim, -this.a.layout.W / 2 + .05); g.add(lid);
    const u = {g, lid, ang: OPEN, to: OPEN, off: drop ? 9 : 0, wait: drop ? .28 : 0, eggs: null}; this.units.push(u); this.scene.add(g); return u;
  }
  egg(u, i, drop, delay) {
    const L = this.a.layout, id = i + 12 * this.units.indexOf(u), m = new THREE.Mesh(this.a.geo.egg, eggMaterial(this.a, id, this.dark)); m.castShadow = m.receiveShadow = true;
    const x = (Math.floor(i / 2) - 2.5) * L.pitch, z = i % 2 ? L.rowZ : -L.rowZ, tx = (rnd(id + 5) - .5) * .26, tz = (rnd(id + 25) - .5) * .26;
    u.g.add(m);
    const e = {m, y: drop ? 14 : 0, v: 0, delay, wob: 0, place() { const w = Math.sin((e.t || 0) * 26) * e.wob; m.position.set(x + tz * 1.2, L.cartonSeat + .12 + e.y, z - tx * 1.2); m.rotation.set(tx + w, rnd(id) * 6.28, -tz + w * .6, 'XZY'); }};
    e.place(); return e;
  }
  set(n) {
    n = Math.max(0, Math.min(MAX, Math.round(n) || 0)); if (n === this.count) return; const q = still(), need = Math.max(1, Math.ceil(n / 12)), top = n - 12 * (need - 1), was = this.count;
    while (this.units.length < need) { const b = this.units.at(-1); b.eggs = this.eggs; for (let i = b.eggs.length; i < 12; i++) b.eggs.push(this.egg(b, i, false, 0)); b.eggs.forEach(e => { e.y = e.v = e.delay = 0; e.m.visible = true; e.place(); }); this.eggs = []; this.add(!q); }
    while (this.units.length > need) { const u = this.units.pop(); this.scene.remove(u.g); const t = this.units.at(-1); this.eggs = t.eggs || Array.from({length: 12}, (_, i) => this.egg(t, i, false, 0)); t.eggs = null; this.eggs.forEach(e => { e.m.visible = true; }); }
    this.units.forEach((u, i) => { u.to = i === need - 1 ? OPEN : 0; if (q) { u.ang = u.to; u.off = u.wait = 0; } });
    const u = this.units[need - 1];
    while (this.eggs.length > top) u.g.remove(this.eggs.pop().m);
    for (let s = this.eggs.length, i = s; i < top; i++) this.eggs.push(this.egg(u, i, !q, n - was > 1 && !q ? (i - s) * .045 : 0));
    this.moved = true; this.count = n; if (q) this.lift = (need - 1) * this.stack; this.kick();
  }
  tick(now) {
    this.raf = 0; const dt = Math.min(.04, (now - this.last) / 1000 || .016); this.last = now; let mv = false; const goal = (this.units.length - 1) * this.stack;
    if (Math.abs(goal - this.lift) > .03) { this.lift += (goal - this.lift) * Math.min(1, dt * 5); mv = true; } else this.lift = goal;
    this.units.forEach((u, i) => {
      if (u.wait > 0) { u.wait -= dt; u.g.visible = false; mv = true; return; } u.g.visible = true;
      if (Math.abs(u.to - u.ang) > .004) { u.ang += (u.to - u.ang) * Math.min(1, dt * 8); mv = true; } else u.ang = u.to;
      if (u.off > .03) { u.off -= u.off * Math.min(1, dt * 9); mv = true; } else u.off = 0;
      u.lid.rotation.x = -u.ang; u.g.position.y = i * this.stack + u.off; if (u.eggs && u.ang < .25) u.eggs.forEach(e => { e.m.visible = false; });
    });
    if (!(this.units.at(-1).wait > 0)) mv = this.stepEggs(dt) || mv; else this.eggs.forEach(e => { e.m.visible = false; });
    this.dark.y.value = this.lift + .6; const tall = this.lift + 14.4;
    if (mv || this.moved) this.r.shadowMap.needsUpdate = true; this.moved = mv;   /* turning the model reuses the shadows */
    if (this.fit(15.1, tall + 1.5, 17, tall * .5 - .6, -3.2)) this.r.render(this.scene, this.cam);
    if (mv) this.kick2();
  }
  kick2() { this.raf = requestAnimationFrame(t => this.tick(t)); }
}

export class Basket extends Scene3D {
  get basePitch() { return 34 * DEG; }
  get light() { return [-16, 40, 40]; }
  constructor(canvas, a) {
    super(canvas, a); const {geo} = a, add = (n, m) => { const o = new THREE.Mesh(geo[n], m); o.castShadow = o.receiveShadow = true; this.scene.add(o); };
    add('basket', this.mats.cane); add('straw', this.mats.straw); this.scene.add(contactShadow(a.gb, 50, .8)); this.dark = {y: {value: 1.2}, h: {value: 8}}; this.yaw = -.42; this.kick();
  }
  set(n) {
    n = Math.max(0, Math.min(MAX, Math.round(n) || 0)); if (n === this.count) return; const q = still(), s = this.eggs.length, was = this.count;
    while (this.eggs.length > n) this.scene.remove(this.eggs.pop().m);
    for (let i = s; i < n; i++) {
      const p = this.a.layout.basket[i], m = new THREE.Mesh(this.a.geo.egg, eggMaterial(this.a, i, this.dark)), base = new THREE.Quaternion(p[3], p[4], p[5], p[6]), w = new THREE.Quaternion(), ax = new THREE.Vector3(rnd(i) - .5, .3, rnd(i + 7) - .5).normalize();
      m.castShadow = m.receiveShadow = true; this.scene.add(m);
      const e = {m, y: q ? 0 : 16, v: 0, delay: !q && n - was > 1 ? (i - s) * .04 : 0, wob: 0, place() { m.position.set(p[0], p[1] + e.y, p[2]); m.quaternion.copy(base).premultiply(w.setFromAxisAngle(ax, Math.sin((e.t || 0) * 22) * e.wob + Math.min(.6, e.y * .05))); }};
      e.place(); this.eggs.push(e);
    }
    this.moved = true; this.count = n; this.kick();
  }
  tick(now) {
    this.raf = 0; const dt = Math.min(.04, (now - this.last) / 1000 || .016); this.last = now; const mv = this.stepEggs(dt);
    if (mv || this.moved) this.r.shadowMap.needsUpdate = true; this.moved = mv;   /* turning the model reuses the shadows */
    if (this.fit(14.6, 23.5, 21, 10.6, 0)) this.r.render(this.scene, this.cam);
    if (mv) this.raf = requestAnimationFrame(t => this.tick(t));
  }
}
