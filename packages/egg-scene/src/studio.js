/* Lighting, materials and model loading for the egg scene. Needs a browser: the web app, or the phone app's web view. Units are centimetres. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  return r;
}
/* A photo studio: a big window softbox on the left, a strip on the right, an overhead panel and a warm floor. */
export function studioEnv(renderer) {
  const s = new THREE.Scene(), box = (w, h, x, y, z, c, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide}));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 c = mix(vec3(.42,.37,.32), vec3(.66,.69,.74), smoothstep(-.35, .6, p.y)); c *= .82 + .3 * smoothstep(.2, .9, sin(atan(p.z, p.x) * 3. + .6)); gl_FragColor = vec4(c * .85, 1.); }'})));
  box(16, 20, -24, 13, 9, 0xfff4e6, 7); box(1.2, 20, -23.5, 13, 9, 0x554a40, 1); box(6, 22, 26, 9, 4, 0xeaf2ff, 4.5); box(22, 12, 0, 28, -4, 0xffffff, 3.2); box(26, 7, 0, 8, -30, 0xffffff, 2.2);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.012).texture; g.dispose();
  return t;
}
export function keyLight(scene, span, pos = [-22, 46, 30]) {
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.9);
  sun.position.set(...pos); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -span, right: span, top: span, bottom: -span, near: 5, far: 130});
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; sun.shadow.radius = 5;
  scene.add(sun); scene.add(sun.target);
  return sun;
}
const texLoader = new THREE.TextureLoader();
export function tex(url, repeat = true) {
  return texLoader.loadAsync(url).then(t => { if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
}
/* The model is a GLB in base64, bundled with the app because a web view can't fetch local files. It stores compact integers; unpack to floats in centimetres so the materials can use real positions. */
const unpack = base64 => { const s = atob(base64), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b.buffer; };
export const loadModel = base64 => new GLTFLoader().parseAsync(unpack(base64), '').then(g => {
  const o = {}; g.scene.updateMatrixWorld(true);
  g.scene.traverse(m => {
    if (!m.isMesh) return; const geo = m.geometry;
    for (const [k, a] of Object.entries(geo.attributes)) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
    geo.applyMatrix4(m.matrixWorld); o[m.name] = geo;
  });
  return o;
});

/* Baked contact shadow under a model. */
export function contactShadow(map, size, strength) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({color: 0x000000, alphaMap: map, transparent: true, opacity: strength, depthWrite: false, toneMapped: false}));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01; m.renderOrder = -2;
  return m;
}
export function shadowCatcher(opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShadowMaterial({opacity}));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = -1;
  return m;
}

const BUMP = `
vec3 bumpN(vec3 N, float h, float k){ vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p); vec3 r1 = cross(dy, N), r2 = cross(N, dx);
  float det = dot(dx, r1) * faceDirection; vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - k * g); }`;
/* Patch a standard material: opts.vary adds varyings, opts.color edits diffuseColor, opts.bump sets a height in cm, opts.rough edits roughness.
   Vertex colour R is baked ambient occlusion and G a per-piece tint; neither is multiplied in blindly. */
export function patch(mat, {uniforms = {}, head = '', color = '', bump = '', rough = '', ao = 1, post = '', late = ''}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color;\nvarying vec4 vBake; varying vec3 vObj; varying vec3 vObjN; varying vec2 vST; varying vec3 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = color; vObj = position; vObjN = normal; vST = uv; vWorld = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBake; varying vec3 vObj; varying vec3 vObjN; varying vec2 vST; varying vec3 vWorld;\n' + head
      + '\nvec4 tri(sampler2D t, vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(t, p.yz) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }')
      .replace('#include <bumpmap_pars_fragment>', '#include <bumpmap_pars_fragment>\n#define faceDirection (gl_FrontFacing ? 1. : -1.)' + BUMP + '\n#undef faceDirection')
      .replace('#include <color_fragment>', color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + bump)
      .replace('#include <aomap_fragment>', ao ? `float bao = mix(1., vBake.r, ${ao.toFixed(2)}); reflectedLight.indirectDiffuse *= bao; reflectedLight.directDiffuse *= mix(1., bao, .35); reflectedLight.indirectSpecular *= bao * bao;` : '')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + post)
      .replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\n' + late);
  };
  mat.customProgramCacheKey = () => head + color + bump + rough + ao + post + late;
  return mat;
}
/* Geometry without baked colours or uvs still needs the attributes the patch reads. */
export function fill(geo) {
  const n = geo.attributes.position.count;
  if (geo.attributes.color === undefined) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
  if (geo.attributes.uv === undefined) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geo;
}
export {THREE};
