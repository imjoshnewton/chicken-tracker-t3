/* The Today hero's egg carton and basket, shared by the web app and the phone app's web view.
   Plain JavaScript with no React, because the two apps are on different React versions. */
import sceneAssets from './assets.json';
import {Basket, Carton, loadFlock} from './flock3d.js';

const KINDS = {carton: Carton, basket: Basket};

export function mountEggScene(host, {container, eggs, onReady, onFail}) {
  let kit = null, ready = false, dead = false, want = {container, eggs};
  const live = {};                                     /* container -> {canvas, scene}; built the first time it is shown */

  const drop = k => { const it = live[k]; if (!it) return; delete live[k]; it.scene.dispose(); it.canvas.remove(); };
  const fail = () => { if (!dead) { api.destroy(); onFail?.(); } };
  function draw() {
    if (!kit || dead) return;
    try {
      let it = live[want.container];
      if (!it) {
        const k = want.container, canvas = document.createElement('canvas');
        Object.assign(canvas.style, {display: 'block', width: '100%', height: '100%'});
        host.append(canvas);
        try { it = live[k] = {canvas, scene: new KINDS[k](canvas, kit)}; } catch (e) { canvas.remove(); throw e; }
        /* iOS takes graphics contexts away in the background: replace the dead canvas with a fresh one. */
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (live[k]?.canvas === canvas) { drop(k); setTimeout(draw, 0); } });
      }
      for (const k of Object.keys(live)) live[k].canvas.style.display = k === want.container ? 'block' : 'none';
      it.scene.set(want.eggs);
      if (!ready) { ready = true; onReady?.(); }
    } catch { fail(); }
  }
  const api = {
    show(c, n) { want = {container: c, eggs: n}; draw(); },
    hop() { live[want.container]?.scene.hop(); },
    destroy() { dead = true; Object.keys(live).forEach(drop); },
  };
  loadFlock(sceneAssets).then(k => { kit = k; draw(); }, fail);
  return api;
}
