/* The race itself: driving, rivals, weapons, traps, hazards, laps. Runs with or without drawing. */
const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; Object.assign(sun.shadow.camera, { left:-55, right:55, top:55, bottom:-55, near:1, far:200 }); scene.add(hemi, sun, sun.target);

const Race = (() => {
  let W = null, cars = [], order = [], shots = [], traps = [], parts = [], state = 'idle', count = 0, t = 0, beepAt = 4, leader = null, opts = null, humans = [], said = {}, pickupsFound = 0, tightT = 0;
  const partG = new THREE.TetrahedronGeometry(.5), partM = {}, inkG = new THREE.CircleGeometry(2.2, 9).rotateX(-Math.PI / 2), inkM = new THREE.MeshBasicMaterial({ color:'#150a20' }), shotM = {};
  const boltG = new THREE.CapsuleGeometry(.28, 1.5, 2, 6).rotateX(Math.PI / 2), ballG = new THREE.IcosahedronGeometry(.75, 1), eelG = new THREE.ConeGeometry(.45, 2.8, 6).rotateX(-Math.PI / 2), grainG = new THREE.IcosahedronGeometry(.4, 0);
  const near = c => humans.some(h => Math.hypot(h.x - c.x, h.z - c.z) < 60), sfx = (n, c) => { if (!opts.demo && (!c || c.human || near(c))) Sound.play(n); }, say = (k, p, g) => { if (!opts.demo) Voice.say(k, p, g); };

  function burst(x, y, z, n, c, v = 10, life = .6) { if (parts.length > 150 || Race.fast) return; for (let i = 0; i < n; i++) { const m = mesh(partG, partM[c] ||= new THREE.MeshBasicMaterial({ color:c }), x, y, z, scene, false); parts.push({ m, t:life * (.6 + Math.random() * .6), life, vx:(Math.random() - .5) * v, vy:Math.random() * v * .8, vz:(Math.random() - .5) * v }); } }
  function place(c, idx, off) { const i = W.mod(idx), p = W.P[i], r = W.R[i], q = W.T[i]; c.x = p.x + r.x * off; c.z = p.z + r.z * off; c.y = c.gy = p.y; c.h = Math.atan2(q.x, q.z); c.vx = c.vz = c.vy = 0; c.idx = c.s = i; }
  function resetCar(c) { place(c, c.idx, 0); c.dead = 0; c.spin = 0; c.safe = 2; c.stuck = 0; c.g.visible = true; }

  /* entries: [{id, car, up, human:0|1|undefined, paint, pace}] in grid order, back row last */
  function start(o) {
    clear(); opts = o; W = o.world; scene.add(W.root); const L = W.look; scene.background = new THREE.Color(L.sky); hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
    cars = o.entries.map((e, k) => { const c = { ...buildCar(e.car, e.paint), ...e, k, kind:CARS[e.car], st:statsOf(e.car, e.up, e.id), name:PILOTS[e.id].name }; scene.add(c.g); place(c, -6 - k * 5, k % 2 ? 3 : -3); Object.assign(c, { prog:c.s - W.N, lap:0, hp:c.st.hull, dead:0, spin:0, safe:0, boost:0, shots:c.st.shots, traps:c.st.traps, tanks:c.st.tanks, cool:1, stuck:0, done:0, lat:(k - 1.5) * 2.6, prev:{}, think:Math.random() * 2, pearls:0, wrecks:0, burn:0, air:0, wrong:0, f:0 }); return c; });
    humans = cars.filter(c => c.human !== undefined).sort((a, b) => a.human - b.human); order = [...cars]; for (const p of W.pickups) { p.t = 0; p.m.visible = true; }
    t = 0; count = o.demo ? .5 : 3.7; beepAt = 4; leader = cars[0]; said = {}; tightT = 0; state = 'count'; if (!o.demo) Voice.reset();
  }
  function clear() { for (const o of [...shots, ...traps, ...parts]) scene.remove(o.m); for (const c of cars) dispose(c.g); shots = []; traps = []; parts = []; cars = []; humans = []; order = []; dispose(W?.root); W = null; state = 'idle'; }

  function hurt(c, dmg, by) {
    if (c.safe > 0 || c.dead > 0 || c.done) return; c.hp -= dmg; if (dmg > 3) { sfx('hit', c); burst(c.x, c.y + 1.5, c.z, 7, '#ffd23f'); if (c.human !== undefined && c.hp > 0) c.hp < c.st.hull * .3 ? say('low', 2, 14) : Math.random() < .4 && say('hit', 1, 12); }
    if (c.hp <= 0) { c.dead = 1.8; c.g.visible = false; if (by && by !== c) by.wrecks++; burst(c.x, c.y + 1, c.z, 26, '#ff5d4d', 22, .9); burst(c.x, c.y + 1, c.z, 14, c.paint, 18, .9); sfx('boom', c); say('wreck.' + c.id, 3, 10); }
  }
  const ahead = c => cars.filter(o => o !== c && !(o.dead > 0) && !o.done && o.prog > c.prog && o.prog - c.prog < 75).sort((a, b) => a.prog - b.prog)[0];
  function fire(c) {
    if (c.shots < 1 || c.cool > 0) return; const w = WEAPONS[c.kind.weapon], k = c.kind.weapon; c.shots--; c.cool = k === 'ringer' ? .5 : .32; let a = c.h, best = 48;
    if (!w.home) for (const o of cars) if (o !== c && !(o.dead > 0) && Math.abs(o.y - c.y) < 4) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), q = wrapPi(Math.atan2(dx, dz) - c.h); if (d < best && Math.abs(q) < .3) { best = d; a = c.h + q; } }
    const g = { urchin:model('urchin').rest, scatter:grainG, eel:eelG, twin:boltG, ringer:ballG }[k], m = k === 'urchin' ? VMAT : shotM[k] ||= new THREE.MeshBasicMaterial({ color:w.col });
    for (const [da, side] of { scatter:[[-.13, -.5], [0, 0], [.13, .5]], twin:[[0, -1], [0, 1]] }[k] || [[0, 0]]) { const b = a + da, s = { c, w, k, t:w.life, idx:c.idx, a:b, target:w.home ? ahead(c) : null, m:mesh(g, m, c.x + Math.sin(a) * 3.2 + Math.cos(a) * side, c.y + 1.3, c.z + Math.cos(a) * 3.2 - Math.sin(a) * side, scene) }; if (k === 'urchin') s.m.scale.setScalar(1.35); shots.push(s); }
    sfx('fire', c);
  }
  function drop(c) { if (c.traps < 1) return; c.traps--; const mine = c.kind.trap === 'mine', x = c.x - Math.sin(c.h) * 4.2, z = c.z - Math.cos(c.h) * 4.2, y = W.P[c.idx].y; const m = mine ? mesh(model('urchin').rest, VMAT, x, y + .6, z, scene) : mesh(inkG, inkM, x, y + .12, z, scene, false); if (mine) m.scale.setScalar(1.7); traps.push({ c, mine, t:20, arm:.4, y, m }); sfx('trap', c); }
  function boost(c, free) { if (!free) { if (c.tanks < 1 || c.boost > 0) return; c.tanks--; if (c.human !== undefined) say('boost', 1, 25); } c.boost = Math.max(c.boost, free ? .7 : 1.15); sfx('boost', c); }

  function nearest(x, z, from) { let bi = from, bd = 1e9; for (let k = -16; k <= 16; k++) { const i = W.mod(from + k), d = (W.P[i].x - x) ** 2 + (W.P[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; }
  function groundAt(i, x, z) { const p = W.P[i], f = clamp(((x - p.x) * W.T[i].x + (z - p.z) * W.T[i].z) / W.LEN, -.5, .5), q = W.P[W.mod(i + (f < 0 ? -1 : 1))]; return Math.abs(q.y - p.y) > 1.5 ? p.y : p.y + (q.y - p.y) * Math.abs(f); }

  function think(c, dt) { // rival driving
    const { P, R, T, mod, LEN } = W, sp = Math.hypot(c.vx, c.vz), i = mod(c.idx + Math.round((9 + sp * .28) / LEN)), q = P[i], r = R[i];
    c.think -= dt; if (c.think < 0) { c.think = 1.5 + Math.random() * 2; c.lat = (Math.random() - .5) * 8; const p = W.pickups.find(p => p.t <= 0 && mod(nearestPick(p) - c.idx) < 45); if (p && Math.random() < .5) c.lat = p.off; }
    for (const o of [...traps.map(s => [s.m.position.x, s.m.position.z]), ...W.haz.map(z => [z.x, z.z])]) { const dx = o[0] - c.x, dz = o[1] - c.z, d = Math.hypot(dx, dz); if (d < 20 && Math.abs(wrapPi(Math.atan2(dx, dz) - c.h)) < .2 && Math.random() < dt * 5) { const off = (o[0] - P[c.idx].x) * R[c.idx].x + (o[1] - P[c.idx].z) * R[c.idx].z; c.lat = off > 0 ? -4 : 4; c.think = 1; } }
    const diff = wrapPi(Math.atan2(q.x + r.x * c.lat - c.x, q.z + r.z * c.lat - c.z) - c.h), o = mod(c.idx + Math.round((12 + sp * .3) / LEN)), bend = Math.abs(wrapPi(Math.atan2(T[o].x, T[o].z) - Math.atan2(T[c.idx].x, T[c.idx].z))), hold = 26 + (c.st.grip - 5) * 1.6;
    const out = { steer:clamp(-diff * 2.6, -1, 1), gas:bend > .95 && sp > hold ? 0 : 1, brake:bend > 1.25 && sp > hold + 2 ? 1 : 0, fire:false, trap:false, boost:false }; if (c.human !== undefined && c.done) return out;
    if (t > 4) {
      const w = WEAPONS[c.kind.weapon], keen = opts.demo ? 1 : .75 + W.zone * .2;
      for (const e of cars) if (e !== c && !(e.dead > 0)) { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz), a = Math.abs(wrapPi(Math.atan2(dx, dz) - c.h)); if (d < (w.home ? 45 : w.v * w.life * .45) && a < (w.home ? .5 : .16) && Math.random() < dt * .7 * keen) out.fire = true; if (d < 14 && a > 2.7 && Math.random() < dt * .4 * keen) out.trap = true; }
      if (bend < .25 && Math.random() < dt * .2 * keen) out.boost = true;
    }
    return out;
  }
  const nearestPick = p => { if (p.i === undefined) { let b = 1e9; W.P.forEach((q, i) => { const d = (q.x - p.m.position.x) ** 2 + (q.z - p.m.position.z) ** 2 + (q.y + 1.4 - p.m.position.y) ** 2; if (d < b) { b = d; p.i = i; } }); p.off = (p.m.position.x - W.P[p.i].x) * W.R[p.i].x + (p.m.position.z - W.P[p.i].z) * W.R[p.i].z; } return p.i; };

  function stepCar(c, dt) {
    const N = W.N, st = c.st, human = c.human !== undefined; c.cool -= dt; c.safe -= dt; c.boost -= dt;
    if (c.dead > 0) { c.dead -= dt; if (c.dead <= 0) { c.hp = st.hull; resetCar(c); } return; }
    const live = state === 'race' || state === 'over', u = !live ? blank() : !human || c.done || c.auto ? think(c, dt) : inputs[c.human];
    if (live && !c.done) for (const [k, f] of [['fire', fire], ['trap', drop], ['boost', boost]]) { if (u[k] && (!human || !c.prev[k] || k === 'fire')) f(c); c.prev[k] = u[k]; }
    const air = c.y > c.gy + .3, fx = Math.sin(c.h), fz = Math.cos(c.h); let f = c.vx * fx + c.vz * fz, sx = c.vx - fx * f, sz = c.vz - fz * f, top = st.top;
    // Rivals ease off when far ahead of the best human and push when behind
    if (!human) top = top * c.pace * (opts.demo ? 1 : clamp(1 + (Math.max(...humans.map(h => h.prog)) - c.prog) / N * .35, .92, 1.07));
    let slow = 1; for (const h of W.haz) if (!air && !c.hover && Math.abs(W.P[h.i].y - c.y) < 3 && Math.hypot(h.x - c.x, h.z - c.z) < h.r + .5) { if (h.kind === 'vent') { hurt(c, 26 * dt); if (Math.random() < dt * 25) burst(c.x, c.y + .4, c.z, 1, '#ff7a2a', 8, .5); } else { slow = h.kind === 'kelp' ? .55 : .75; if (Math.random() < dt * 25) burst(c.x, c.y + .3, c.z, 1, h.kind === 'kelp' ? '#8fe04a' : '#7ff0ea', 8, .4); } }
    if (!air && c.boost < .2 && W.jets.some(q => W.mod(c.idx - q) < 9) && Math.abs((c.x - W.P[c.idx].x) * W.R[c.idx].x + (c.z - W.P[c.idx].z) * W.R[c.idx].z) < 3.8) boost(c, true);
    if (c.boost > 0) top *= 1.42; if (slow < 1 && f > top * slow) f -= (f - top * slow) * 4 * dt;
    if (c.spin > 0) { c.spin -= dt; c.h += dt * 11 * Math.min(1, c.spin * 2); f *= Math.exp(-1.6 * dt); }
    else if (!air) {
      c.h -= u.steer * st.turn * dt * clamp(Math.abs(f) / 11, 0, 1) * (f < -1 ? -1 : 1);
      if (f < top) f = Math.min(top, f + (u.gas * st.acc + (c.boost > 0 ? 45 : 0)) * dt); else f -= (f - top) * 2.5 * dt;
      if (u.brake > .05) f = Math.max(-11, f - u.brake * (f > 0 ? 55 : 22) * dt); else if (u.gas < .05) f -= f * .9 * dt;
    }
    const grip = Math.exp(-(air ? .4 : c.spin > 0 ? 1.5 : st.grip) * dt); sx *= grip; sz *= grip; const slip = Math.hypot(sx, sz), hx = Math.sin(c.h), hz = Math.cos(c.h);
    c.vx = hx * f + sx; c.vz = hz * f + sz; c.x += c.vx * dt; c.z += c.vz * dt;
    const i = nearest(c.x, c.z, c.idx), r = W.R[i], off = (c.x - W.P[i].x) * r.x + (c.z - W.P[i].z) * r.z, lim = HALF - 1.3;
    if (Math.abs(off) > lim) { const s = Math.sign(off), over = Math.abs(off) - lim, vn = (c.vx * r.x + c.vz * r.z) * s; c.x -= r.x * s * over; c.z -= r.z * s * over; if (vn > 0) { c.vx -= r.x * s * vn * 1.35; c.vz -= r.z * s * vn * 1.35; if (vn > 9) { burst(c.x + r.x * s, c.y + .8, c.z + r.z * s, 3, '#fff0d6', 8, .3); if (human) { sfx('hit'); if (vn > 16) say('wall', 1, 40); } } } }
    c.idx = i; let ds = i - c.s; if (ds > N / 2) ds -= N; if (ds < -N / 2) ds += N; c.prog += ds; c.s = i;
    const gy = groundAt(i, c.x, c.z), rise = (gy - c.gy) / dt; c.vy -= 40 * dt; c.y += c.vy * dt;
    if (c.y <= gy || (c.y < gy + .3 && c.vy <= 0)) { if (c.vy < -9) burst(c.x, gy + .3, c.z, 6, '#ffb38a', 9, .4); c.y = gy; c.vy = clamp(rise, 0, 13); c.air = 0; } else c.air += dt; c.gy = gy;
    if (human && !c.done) { if (c.air > .5 && c.air < .5 + dt * 1.5) say('air', 1, 30); c.wrong = f > 6 && hx * W.T[i].x + hz * W.T[i].z < -.4 ? c.wrong + dt : 0; if (c.wrong > 1.2) say('wrong', 2, 10); }
    const lap = Math.floor(c.prog / N);
    if (lap > c.lap) { c.lap = lap; c.shots = Math.min(st.shots + 3, c.shots + Math.ceil(st.shots * .6)); c.traps = Math.min(st.traps + 1, c.traps + Math.ceil(st.traps * .5)); c.tanks = Math.min(st.tanks + 1, c.tanks + Math.ceil(st.tanks * .6));
      if (human && lap < LAPS) UI.flash(lap === LAPS - 1 ? 'Final lap' : 'Lap ' + (lap + 1), 1.3, c.human); if (lap === LAPS - 1 && order[0] === c) say('final', 3, 60); if (lap === 1 && order[3] === c) say('last.' + c.id, 1, 60); }
    if (c.lap >= LAPS && !c.done) { c.done = t; if (human) humanDone(c); }
    if (live && !human || c.done || c.auto) { c.stuck = Math.abs(f) < 4 ? c.stuck + dt : 0; if (c.stuck > 1.6) resetCar(c); }
    if (!air && (slip > 9 || c.boost > 0) && Math.random() < dt * 28) burst(c.x - hx * 2, c.y + .3, c.z - hz * 2, 1, c.boost > 0 ? '#4ff0e6' : W.look.rim, 5, .4);
    if (c.hp < st.hull * .3 && Math.random() < dt * 9) burst(c.x, c.y + 2, c.z, 1, '#5a4a62', 4, .8);
    c.f = f; c.steerV = u.steer; c.slope = air ? clamp(c.vy * .02, -.25, .25) : clamp((W.P[W.mod(i + 2)].y - W.P[W.mod(i - 2)].y) / (4 * W.LEN), -.4, .4);
  }
  function humanDone(c) { const p = rank().indexOf(c); if (!opts.demo) { sfx(p === 0 ? 'fanfare' : 'get'); say(['p1','p2','p3','p4'][p], 4, 0); UI.flash(['1st!','2nd','3rd','4th'][p], 2.4, c.human); } if (humans.every(h => h.done)) { state = 'over'; opts.finish?.(rank(), t); } }
  const rank = () => [...cars].sort((a, b) => (a.done && b.done) ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog);

  function step(dt) {
    if (state === 'idle') return;
    if (state === 'count') { count -= dt; const n = Math.ceil(count - .6); if (!opts.demo && n < beepAt && n > 0 && n < 4) { beepAt = n; sfx('beep'); say({ 3:'three', 2:'two', 1:'one' }[n], 5, 0); UI.flash(String(n), .8); } if (count <= .6 || opts.demo) { state = 'race'; if (!opts.demo) { UI.flash('Go!', .9); sfx('go'); say('go', 6, 0); } } }
    if (state === 'race' || state === 'over') t += dt; for (const c of cars) stepCar(c, dt);
    for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) { const p = cars[a], q = cars[b]; if (p.dead > 0 || q.dead > 0 || Math.abs(p.y - q.y) > 2) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || .01; if (d < 3.3) { const nx = dx / d, nz = dz / d, o = (3.3 - d) / 2, v = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; p.x -= nx * o; p.z -= nz * o; q.x += nx * o; q.z += nz * o; if (v > 0) { const A = p.st.hull / (p.st.hull + q.st.hull); p.vx -= nx * v * 1.6 * (1 - A); p.vz -= nz * v * 1.6 * (1 - A); q.vx += nx * v * 1.6 * A; q.vz += nz * v * 1.6 * A; } } }
    shots = shots.filter(s => {
      s.t -= dt; const m = s.m.position, w = s.w; if (s.target && !(s.target.dead > 0)) { const q = wrapPi(Math.atan2(s.target.x - m.x, s.target.z - m.z) - s.a), lead = wrapPi(Math.atan2(W.T[s.idx].x, W.T[s.idx].z) - s.a), far = Math.hypot(s.target.x - m.x, s.target.z - m.z) > 22; s.a += clamp(far ? lead * 4 : q * 6, -w.home, w.home) * dt; }
      m.x += Math.sin(s.a) * w.v * dt; m.z += Math.cos(s.a) * w.v * dt; s.idx = nearest(m.x, m.z, s.idx); m.y += (W.P[s.idx].y + 1.3 - m.y) * Math.min(1, dt * 14); s.m.rotation.set(0, s.a + (s.k === 'eel' ? Math.sin(s.t * 30) * .4 : 0), 0); if (s.k === 'urchin') s.m.rotation.x = s.t * 14;
      const r = W.R[s.idx], off = (m.x - W.P[s.idx].x) * r.x + (m.z - W.P[s.idx].z) * r.z; let gone = s.t < 0;
      if (Math.abs(off) > HALF) { if (w.bounce) { const vx = Math.sin(s.a), vz = Math.cos(s.a), vn = vx * r.x + vz * r.z; if (vn * off > 0) s.a = Math.atan2(vx - 2 * vn * r.x, vz - 2 * vn * r.z); } else if (Math.abs(off) > HALF + 1) gone = true; }
      for (const c of cars) if (!gone && c !== s.c && !(c.dead > 0) && Math.hypot(c.x - m.x, c.z - m.z) < 2.4 && Math.abs(c.y + 1 - m.y) < 3) { hurt(c, w.dmg, s.c); c.vx *= .76; c.vz *= .76; gone = true; }
      if (gone) { burst(m.x, m.y, m.z, 4, w.col, 8, .3); scene.remove(s.m); } return !gone; });
    traps = traps.filter(s => { s.t -= dt; s.arm -= dt; const q = s.m.position; let gone = s.t < 0; for (const c of cars) if (!gone && s.arm < (c === s.c ? -1.5 : 0) && !(c.dead > 0) && c.y < c.gy + .6 && Math.abs(c.gy - s.y) < 3 && Math.hypot(c.x - q.x, c.z - q.z) < 2.8) { if (s.mine) { hurt(c, 30, s.c); c.vx *= .5; c.vz *= .5; c.vy = 9; c.y += .4; burst(q.x, q.y, q.z, 14, '#ff9a4a', 16, .6); sfx('boom', c); gone = true; } else if (!c.hover) { if (c.safe <= 0) { c.spin = .85; hurt(c, 8, s.c); if (c.human !== undefined || Math.random() < .6) say('ink.' + c.id, 2, 15); } gone = true; } } if (gone) scene.remove(s.m); return !gone; });
    for (const p of W.pickups) { p.m.rotation.y += dt * 2; if (p.t > 0) { p.t -= dt; p.m.visible = p.t <= 0; continue; } for (const c of cars) if (!(c.dead > 0) && p.t <= 0 && Math.hypot(c.x - p.m.position.x, c.z - p.m.position.z) < 2.7 && Math.abs(c.y + 1.4 - p.m.position.y) < 2) { p.t = 7; p.m.visible = false; if (p.kind === 'hull') c.hp = Math.min(c.st.hull, c.hp + c.st.hull * .4); if (p.kind === 'shots') c.shots = Math.min(c.st.shots + 3, c.shots + 2); if (p.kind === 'tanks') c.tanks = Math.min(c.st.tanks + 1, c.tanks + 1); if (p.kind === 'pearl') c.pearls++; if (c.human !== undefined) { sfx('get'); UI.pickup(p.kind, c.human); } } }
    parts = parts.filter(p => { p.t -= dt; p.vy -= 22 * dt; const m = p.m.position; m.x += p.vx * dt; m.y = Math.max(.1, m.y + p.vy * dt); m.z += p.vz * dt; p.m.scale.setScalar(Math.max(.05, p.t / p.life)); if (p.t <= 0) scene.remove(p.m); return p.t > 0; });
    order = rank();
    if (state === 'race' && t > 6) { // race calls
      if (order[0] !== leader) { leader = order[0]; say('lead.' + leader.id, 2, 12); } const h = humans[0]; if (h) { const p = order.indexOf(h); if (p === 3) said.back = true; if (said.back && p === 1) { said.back = false; say('charge', 1, 40); } }
      if (order[0].prog - order[1].prog < 4 && order[0].prog > W.N * 1.4) { if ((tightT += dt) > 2.5) say('tight', 1, 45); } else tightT = 0; }
  }
  const look = [new THREE.Vector3(), new THREE.Vector3()], want = new THREE.Vector3(); let clock = 0;
  function pose(dt) { // move the models to match the simulation
    clock += dt; for (const c of cars) { const hov = c.hover ? .35 + Math.sin(clock * 5 + c.k) * .1 : 0; c.g.position.set(c.x, c.y + hov, c.z); c.g.rotation.y = c.h; c.tilt.rotation.x += (-(c.slope || 0) - c.tilt.rotation.x) * Math.min(1, dt * 12); c.tilt.rotation.z += ((c.steerV || 0) * (c.hover ? .3 : .13) * clamp((c.f || 0) / 30, 0, 1) - c.tilt.rotation.z) * Math.min(1, dt * 8);
      for (const q of c.wheels) { q.rotation.x += (c.f || 0) * dt * 1.4; if (q.userData.front) q.rotation.y = -(c.steerV || 0) * .45; } c.flame.visible = c.boost > 0; c.flame.scale.z = .7 + Math.random() * .6; if (!(c.dead > 0)) c.g.visible = !(c.safe > 0) || Math.floor(clock * 14) % 2 === 0; } }
  function focus(k, dt, snapNow) { const c = humans[k] || order[0] || cars[0]; if (!c) return look[k]; want.set(c.x + c.vx * .22, c.y, c.z + c.vz * .22); snapNow || look[k].distanceTo(want) > 60 ? look[k].copy(want) : look[k].lerp(want, 1 - Math.exp(-5 * dt)); return look[k]; }
  return { start, clear, step, pose, focus, rank, fast:false, resetHuman(k) { const c = humans[k]; if (c && state === 'race' && !(c.dead > 0)) resetCar(c); }, get cars() { return cars; }, get humans() { return humans; }, get order() { return order; }, get state() { return state; }, get world() { return W; }, get time() { return t; }, get demo() { return opts?.demo; } };
})();
