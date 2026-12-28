/* Models from Blender, and the builder that turns a TRACKS entry into a road with scenery. */
const Models = {}; let modelData = null;
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
function geo(part) {
  const p = new Int16Array(bytes(part.p).buffer), c = bytes(part.c), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, v => v / 400), 3)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(c, v => LIN[v]), 3));
  g.computeVertexNormals(); return g;
}
function model(n) { if (!Models[n]) { const d = modelData[n], m = Models[n] = { d }; for (const k of ['rest', 'paint', 'wheel']) if (d[k]?.n) m[k] = geo(d[k]); } return Models[n]; }
const VMAT = new THREE.MeshLambertMaterial({ vertexColors:true });
const mat = (c, o) => new THREE.MeshLambertMaterial({ color:c, ...o });
function mesh(g, m, x = 0, y = 0, z = 0, p, sh = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p?.add(o); return o; }
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
function whole(n, paint) { const m = model(n), g = new THREE.Group(); if (m.rest) mesh(m.rest, VMAT, 0, 0, 0, g); if (m.paint) mesh(m.paint, mat(paint, { vertexColors:true }), 0, 0, 0, g); return g; }

function buildCar(kind, paint) {
  const m = model(kind), g = new THREE.Group(), tilt = new THREE.Group(), wheels = []; g.add(tilt);
  mesh(m.rest, VMAT, 0, 0, 0, tilt); const body = mesh(m.paint, mat(paint, { vertexColors:true }), 0, 0, 0, tilt);
  for (const [x, y, z, s] of m.d.wheels) { const w = mesh(m.wheel, VMAT, x, y, z, tilt); w.scale.setScalar(s); w.rotation.order = 'YXZ'; w.userData.front = z > .9; wheels.push(w); }
  const flame = mesh(new THREE.ConeGeometry(.5, 2.6, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color:'#fff3a0' }), 0, .95, -3.4, tilt, false); flame.visible = false;
  return { g, tilt, wheels, flame, body, guns:m.d.guns, hover:!!m.d.hover };
}

const HALF = 7.6, SCALE = 1.55;
function makePath(id, rev) { // evenly spaced samples; the start goes on the straightest stretch, ramps on the next straightest
  let pts = TRACKS[id].pts.map(([x, z, y]) => new THREE.Vector3(x * SCALE, y, z * SCALE)); if (rev) pts.reverse();
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal'); curve.arcLengthDivisions = 3000;
  const len = curve.getLength(), N = Math.round(len), mod = i => ((i % N) + N) % N; let P = curve.getSpacedPoints(N).slice(0, N);
  const ang = i => Math.atan2(P[mod(i + 1)].x - P[mod(i - 1)].x, P[mod(i + 1)].z - P[mod(i - 1)].z);
  const bend = P.map((_, i) => { let b = 0; for (let k = -22; k < 26; k += 4) b += Math.abs(wrapPi(ang(i + k + 4) - ang(i + k))); return b; });
  const flat = P.map((_, i) => Math.abs(P[mod(i + 14)].y - P[mod(i - 6)].y) + Math.abs(P[i].y - .5) * .12);
  let s0 = 0; for (let i = 0; i < N; i++) if (bend[i] + flat[i] * .3 < bend[s0] + flat[s0] * .3) s0 = i;
  s0 = mod(s0 + 14); const roll = a => a.map((_, i) => a[mod(i + s0)]); P = roll(P); const bd = roll(bend), fl = roll(flat);
  for (const p of P) p.y = Math.max(.5, p.y);
  const deck = P.map(p => p.y); // height before ramps
  const free = Array(N).fill(true), block = (i, a, b) => { for (let k = a; k <= b; k++) free[mod(i + k)] = false; }; block(0, -45, 48);
  const place = (n, w, sort) => { const out = []; for (let k = 0; k < n; k++) { let best = -1; for (let i = 0; i < N; i++) if (free[i] && (best < 0 || sort(i) < sort(best))) best = i; if (best < 0) break; out.push(best); block(best, -w, w); } return out; };
  const ramps = place(2, 60, i => bd[i] + fl[i] * .35); for (const r of ramps) for (let k = 0; k < 14; k++) P[mod(r + k)].y += 2.7 * (k / 13) ** 1.6;
  const jets = place(2, 20, i => bd[i] + fl[i] * .5), hazards = place(3, 14, i => Math.abs(bd[i] - .55) + fl[i] * .8 + ((i * 7919) % 97) / 400);
  const T = [], R = [], LEN = len / N;
  for (let i = 0; i < N; i++) { const a = P[mod(i - 1)], b = P[mod(i + 1)], t = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize(); T.push(t); R.push(new THREE.Vector3(-t.z, 0, t.x)); }
  return { id, rev, P, T, R, N, LEN, mod, deck, ramps, jets, hazards, bend:bd, free };
}

function buildWorld(id, rev, zone) {
  const L = ZONES[zone].look, w = makePath(id, rev), { P, T, R, N, mod, deck } = w, root = new THREE.Group(), rnd = rng(id.length * 977 + zone * 31 + 7);
  Object.assign(w, { root, look:L, zone }); const inRamp = i => w.ramps.some(r => mod(i - r) < 14);
  { // road, kerbs and skirts in one mesh
    const pos = [], col = [], c = new THREE.Color(), quad = (a, b, d, e, hex) => { c.set(hex); for (const v of [a, b, d, b, e, d]) { pos.push(...v); col.push(c.r, c.g, c.b); } };
    const at = (i, off, dy) => { const p = P[mod(i)], r = R[mod(i)]; return [p.x + r.x * off, dy === null ? (deck[mod(i)] > 4.2 ? p.y - 1.7 : -.5) : p.y + dy, p.z + r.z * off]; };
    for (let i = 0; i < N; i++) {
      const j = i + 1, k = (i >> 3) % 2, W = HALF, line = i < 3, jet = w.jets.some(q => mod(i - q) < 9);
      if (line) for (let q = 0; q < 8; q++) { const u = -W + q * W / 4, v = u + W / 4; quad(at(i, u, 0), at(i, v, 0), at(j, u, 0), at(j, v, 0), (q + i) % 2 ? '#fff0d6' : '#2a1638'); }
      else quad(at(i, -W, 0), at(i, W, 0), at(j, -W, 0), at(j, W, 0), inRamp(i) ? (k ? '#ffd23f' : '#e2a51f') : (i >> 2) % 2 ? L.road[0] : L.road[1]);
      if (jet) { const q = w.jets.find(q => mod(i - q) < 9), n = mod(i - q); if (n % 3 < 2) for (const s of [-1, 1]) quad(at(i, s < 0 ? -3 : 0, .05), at(i, s < 0 ? 0 : 3, .05), at(j, s < 0 ? -3 : 0, .05), at(j, s < 0 ? 0 : 3, .05), n % 3 ? '#4ff0e6' : '#bffcf7'); }
      for (const s of [-1, 1]) { const f = s > 0 ? quad : (a, b, d, e, h) => quad(b, a, e, d, h), h = L.kerb[k];
        f(at(i, s * W, 0), at(i, s * W, .7), at(j, s * W, 0), at(j, s * W, .7), h); f(at(i, s * W, .7), at(i, s * (W + .9), .7), at(j, s * W, .7), at(j, s * (W + .9), .7), h);
        f(at(i, s * (W + .9), .7), at(i, s * (W + 1.5), null), at(j, s * (W + .9), .7), at(j, s * (W + 1.5), null), L.skirt); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    mesh(g, new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide }), 0, 0, 0, root);
  }
  const near = (x, z, r, skip = () => false) => P.some((p, i) => !skip(i) && (p.x - x) ** 2 + (p.z - z) ** 2 < (HALF + r) ** 2);
  const box = new THREE.Box3().setFromPoints(P), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); w.box = box;
  for (let i = 0; i < N; i += 13) if (deck[i] > 4.2) for (const s of [-1, 1]) { const x = P[i].x + R[i].x * s * 6, z = P[i].z + R[i].z * s * 6; if (!near(x, z, 1.5, k => Math.min(mod(k - i), mod(i - k)) < 40)) mesh(new THREE.CylinderGeometry(.8, 1.2, P[i].y, 7), mat(L.skirt), x, P[i].y / 2 - 1, z, root); }
  mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mat(L.ground), 0, 0, 0, root, false);
  // Scenery, instanced: each kind is one or two draw calls however many there are
  const pool = L.glow ? new THREE.MeshBasicMaterial({ color:L.pool }) : mat(L.pool), rim = mat(L.rim), kinds = Object.entries(L.props), tot = kinds.reduce((a, k) => a + k[1], 0), put = {}, taken = [], big = { wreck:19, ribs:11, lighthouse:6, vent:5 };
  for (let k = 0; k < 12; k++) { const x = mid.x + (rnd() - .5) * (size.x + 90), z = mid.z + (rnd() - .5) * (size.z + 90), r = 5 + rnd() * 8; if (near(x, z, r + 4)) continue; taken.push([x, z, r + 1]); mesh(new THREE.CircleGeometry(r + 1, 11).rotateX(-Math.PI / 2), rim, x, .04, z, root, false); mesh(new THREE.CircleGeometry(r, 11).rotateX(-Math.PI / 2), pool, x, .09, z, root, false); }
  for (let k = 0, n = 0; k < 1500 && n < 190; k++) {
    let q = rnd() * tot, kind = kinds[0][0]; for (const [a, b] of kinds) if ((q -= b) <= 0) { kind = a; break; }
    const x = mid.x + (rnd() - .5) * (size.x + 110), z = mid.z + (rnd() - .5) * (size.z + 110), s = big[kind] ? .9 + rnd() * .25 : .75 + rnd() * .65, r = (big[kind] || 2.4) * s;
    if (near(x, z, r + 2.6) || taken.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2)) continue;
    if (big[kind] && (put[kind]?.length || 0) >= (kind === 'vent' ? 14 : 3)) continue;
    // Tall things in front of the road (toward the camera) would hide cars, so keep them low there
    if (['lighthouse','jelly','kelp','wreck','ribs','spire'].includes(kind) && near(x + 7, z - 7, r + 3)) continue;
    taken.push([x, z, r]); (put[kind] ||= []).push([x, z, s, rnd() * 6.28, rnd()]); n++;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const [kind, list] of Object.entries(put)) for (const part of ['rest', 'paint']) { const g = model(kind)[part]; if (!g) continue;
    const im = new THREE.InstancedMesh(g, part === 'paint' ? new THREE.MeshLambertMaterial({ vertexColors:true }) : VMAT, list.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    list.forEach(([x, z, s, a, t], i) => { im.setMatrixAt(i, M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s, s))); if (part === 'paint') im.setColorAt(i, c.set(kind === 'rock' || kind === 'spire' ? L.rock : kind === 'kelp' ? L.kelp : L.tint[t * L.tint.length | 0])); }); root.add(im); }
  { // start gantry
    const g = new THREE.Group(), p = P[1]; g.position.copy(p); g.rotation.y = Math.atan2(T[1].x, T[1].z); root.add(g);
    for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(.5, .7, 9, 7), mat('#fff0d6'), s * (HALF + 1.6), 4.2, 0, g); const b = whole('buoy'); b.position.set(s * (HALF + 1.6), 8.6, 0); b.scale.setScalar(.8); g.add(b); }
    mesh(new THREE.BoxGeometry(HALF * 2 + 3, 1.8, .7), mat('#d8437a'), 0, 8.2, 0, g);
    for (let i = 0; i < 7; i++) mesh(new THREE.BoxGeometry(1.1, .9, .8), mat(i % 2 ? '#2a1638' : '#ffd23f'), (i - 3) * 1.5, 8.2, 0, g);
  }
  // Hazards on the road
  const HC = { pool:['#19b5b0','#7ff0ea'], kelp:['#2f7d2a','#8fe04a'], vent:['#ff5a1f','#ffc23f'] }[L.hazard];
  w.haz = w.hazards.map((i, k) => { const off = [-3.4, 3.2, 0][k % 3], x = P[i].x + R[i].x * off, z = P[i].z + R[i].z * off; const g = new THREE.Group(); g.position.set(x, P[i].y + .1, z); root.add(g);
    for (const [r, cc, y] of [[2.9, HC[0], 0], [1.9, HC[1], .05]]) mesh(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), L.hazard === 'vent' ? new THREE.MeshBasicMaterial({ color:cc }) : mat(cc), 0, y, 0, g, false); return { x, z, i, r:2.8, kind:L.hazard }; });
  // Pickups
  const COL = { pearl:'#fff6ea', hull:'#ff5f8f', shots:'#ffd23f', tanks:'#4ff0e6' }, plan = ['pearl','shots','pearl','hull','pearl','tanks','pearl','shots','pearl','hull'], jump = i => inRamp(i) || inRamp(i - 12);
  w.pickups = plan.map((kind, k) => { let i = Math.floor((k + .6) * N / plan.length); while (jump(i)) i++; i = mod(i); const off = (rnd() - .5) * 9, o = whole('pearl', COL[kind]); o.children[0].material.emissive.set(COL[kind]); o.children[0].material.emissiveIntensity = .3; if (kind !== 'pearl') o.scale.setScalar(1.25); o.position.set(P[i].x + R[i].x * off, P[i].y + 1.4, P[i].z + R[i].z * off); root.add(o); return { kind, t:0, m:o }; });
  return w;
}
function dispose(o) { o?.traverse(m => { if (m.isInstancedMesh) m.dispose(); const own = m.geometry && !Object.values(Models).some(k => k.rest === m.geometry || k.paint === m.geometry || k.wheel === m.geometry); if (own) m.geometry.dispose(); if (m.material && m.material !== VMAT) m.material.dispose(); }); o?.removeFromParent(); }
/* Small map drawing used by the HUD, the garage and the race card. */
function drawMap(cv, w, cars = []) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, b = w.box, k = Math.min((W - 34) / (b.max.x - b.min.x), (H - 34) / (b.max.z - b.min.z)), f = (px, pz) => [W / 2 + (px - (b.min.x + b.max.x) / 2) * k, H / 2 + (pz - (b.min.z + b.max.z) / 2) * k];
  x.clearRect(0, 0, W, H); x.lineJoin = 'round'; for (const [lw, st] of [[14, '#241531'], [8, '#b79ac9']]) { x.lineWidth = lw; x.strokeStyle = st; x.beginPath(); for (let i = 0; i < w.N; i += 5) x.lineTo(...f(w.P[i].x, w.P[i].z)); x.closePath(); x.stroke(); }
  x.fillStyle = '#ffd23f'; const s = f(w.P[0].x, w.P[0].z); x.fillRect(s[0] - 5, s[1] - 5, 10, 10);
  for (const c of [...cars].reverse()) { x.fillStyle = c.paint; x.strokeStyle = '#241531'; x.lineWidth = 3; x.beginPath(); x.arc(...f(c.x, c.z), c.human ? 10 : 7, 0, 7); x.fill(); x.stroke(); }
}
