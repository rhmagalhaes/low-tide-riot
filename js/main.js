/* Renderer, garage scene, attract-mode race and the main loop. */
const renderer = new THREE.WebGLRenderer({ canvas:$('c'), antialias:true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true;
const cams = [0, 1].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 500)), CAM = new THREE.Vector3(-70, 84, 70);

const Garage = (() => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 200), turn = new THREE.Group(); s.background = new THREE.Color('#ee7f68'); s.add(turn);
  s.add(new THREE.HemisphereLight('#fff1dc', '#7a3a78', 2.2)); const k = new THREE.DirectionalLight('#fff0c8', 3); k.position.set(5, 11, 7); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left:-9, right:9, top:9, bottom:-9 }); s.add(k);
  let car = null, ready = false, now = '';
  function dress() { ready = true; const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), mat('#d8604f')); floor.position.y = -.7; floor.receiveShadow = true; s.add(floor); turn.add(whole('dock')); for (const [n, x, z, r, c, q] of [['coral', -10, -6, .4, '#ffd23f', 1.3], ['anchor', 9.5, -5, -.5, '#fff', 1], ['sponge', 12, 1, 0, '#d8437a', 1], ['fan', -7, -11, .2, '#fff0d6', 1.5], ['buoy', -11.5, 1.5, 0, '#fff', 1], ['wreck', 6, -24, 1.35, '#fff', 1], ['rock', 3, -10, 1, '#b9506f', 1.1]]) { const o = whole(n, c); o.position.set(x, -.7, z); o.rotation.y = r; o.scale.setScalar(q); s.add(o); } }
  return { on:false, scene:s, show(kind, paint) { if (!ready) dress(); if (now === kind + paint) return; now = kind + paint; if (car) dispose(car.g); car = buildCar(kind, paint); car.g.position.y = .12; car.g.scale.setScalar(1.25); turn.add(car.g); },
    draw(dt, w, h) { turn.rotation.y += dt * .45; const st = $('stage')?.getBoundingClientRect() || { x:w * .1, y:0, width:w * .8, height:h * .62 }; cam.aspect = w / h; const fit = Math.max(1, 1.45 / (st.width / Math.max(1, st.height))), full = h / Math.max(120, st.height); cam.position.set(0, 7.2, 15).multiplyScalar(1.0 * fit * Math.min(3.2, full)).add(new THREE.Vector3(0, .8, 0)); cam.lookAt(0, .9, 0); cam.setViewOffset(w, h, w / 2 - (st.x + st.width / 2), h / 2 - (st.y + st.height / 2), w, h); cam.updateProjectionMatrix(); renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.render(s, cam); } };
})();

const Game = (() => {
  let acc = 0, last = 0, W = 0, H = 0, dpr = 0, slow = 0;
  function demo() { const ids = Object.keys(TRACKS), n = Math.floor(Math.random() * ids.length), z = Math.floor(n / 2), who = Object.keys(PILOTS).sort(() => Math.random() - .5), cs = Object.keys(CARS).sort(() => Math.random() - .5); Race.start({ demo:true, world:buildWorld(ids[n], 0, z), entries:who.slice(0, 4).map((id, i) => ({ id, car:cs[i], up:{}, paint:PILOTS[id].paint, pace:1 })) }); snapNext = true; }
  let snapNext = true;
  function draw(dt) {
    const w = innerWidth, h = innerHeight; if (w !== W || h !== H || dpr !== renderer.getPixelRatio()) { W = w; H = h; dpr = renderer.getPixelRatio(); renderer.setSize(w, h, false); }
    if (Garage.on) return Garage.draw(dt, w, h); if (Race.state === 'idle' || !Race.world) return; Race.pose(dt);
    const n = Math.max(1, Race.humans.length); renderer.setScissorTest(n > 1);
    for (let i = 0; i < n; i++) { const vw = w / n, asp = vw / h, size = Math.max(21, 17 / asp), cam = cams[i], at = Race.focus(i, dt, snapNext); cam.left = -size * asp; cam.right = size * asp; cam.top = size; cam.bottom = -size; cam.updateProjectionMatrix(); cam.position.copy(at).add(CAM); cam.lookAt(at);
      sun.position.copy(at).add(new THREE.Vector3(30, 70, 25)); sun.target.position.copy(at); sun.target.updateMatrixWorld(); renderer.setViewport(i * vw, 0, vw, h); renderer.setScissor(i * vw, 0, vw - (n > 1 ? 2 : 0), h); renderer.render(scene, cam); }
    snapNext = false;
  }
  function frame(dt, paint = true) {
    readInput(); const run = !Garage.on && UI.screen !== 'pause' && !(UI.screen === 'settings' && !Race.demo) && !document.hidden;
    if (run) { acc += dt; while (acc >= 1 / 120) { Race.step(1 / 120); acc -= 1 / 120; } } Sound.music();
    for (let i = 0; i < 2; i++) { const c = Race.humans[i]; Sound.engine(i, c?.f || 0, !!c && UI.screen === 'race' && Race.state === 'race'); }
    UI.hud(dt); if (paint) draw(dt);
  }
  function loop(ts) { if (!window.LTR_HOLD) { const real = (ts - last) / 1000 || .016, dt = Math.min(.05, real); last = ts; frame(dt);
      // Slow device: lower the resolution once rather than dropping frames all race
      if (UI.screen === 'race') { slow = real > .03 && real < .2 ? slow + 1 : Math.max(0, slow - .25); if (slow > 90 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * .75)); slow = 0; } } } requestAnimationFrame(loop); }
  return { demo, frame, async boot() { try { [modelData] = await Promise.all([asset('models.json'), Voice.load()]); } catch (e) { $('loading').textContent = 'The game files did not load. Reload the page to try again.'; throw e; } if (matchMedia('(pointer:coarse)').matches) showTouch(); UI.go('title'); requestAnimationFrame(loop); } };
})();
window.LTR = { Race, UI, Game, Career, Garage, Tube, Voice, inputs, get wizard() { return wizard; } };
Game.boot();
