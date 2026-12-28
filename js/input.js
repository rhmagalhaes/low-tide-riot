/* Keyboard, touch and controllers. Everything ends up in inputs[0] and, with two players, inputs[1]. */
const ACTIONS = ['left','right','gas','brake','fire','trap','boost'];
const KEYS = { ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', ArrowUp:'gas', KeyW:'gas', ArrowDown:'brake', KeyS:'brake', Space:'fire', KeyC:'trap', KeyX:'trap', ShiftLeft:'boost', ShiftRight:'boost' };
const blank = () => ({ steer:0, gas:0, brake:0, fire:false, trap:false, boost:false });
const inputs = [blank(), blank()];
const held = {}, touchHeld = {};
let touchSteer = 0, autoGas = false, lastSource = 'none yet', twoPlayers = false;

addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const racing = UI.screen === 'race';
  if (KEYS[e.code] && racing) { e.preventDefault(); held[e.code] = KEYS[e.code]; lastSource = 'keyboard'; }
  if (e.repeat && racing) return;
  if (!racing) { const d = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[e.code]; if (d) { e.preventDefault(); UI.move(...d); } }
  if (e.code === 'KeyP' && !e.repeat) UI.pauseKey();
  if (e.code === 'Escape') wizard ? endWizard(false) : UI.back();
  if (e.code === 'KeyR' && racing) Race.resetHuman(0);
  if (e.code === 'KeyM') Sound.toggle();
});
addEventListener('keyup', e => { delete held[e.code]; });
addEventListener('blur', () => { for (const k in held) delete held[k]; });
addEventListener('contextmenu', e => e.preventDefault());

let touchOn = false;
const showTouch = () => { if (!touchOn) { touchOn = true; document.body.classList.add('touch'); setAuto(store.get('ltr2-auto') ?? true); } };
const setAuto = v => { autoGas = v; store.set('ltr2-auto', v); document.querySelectorAll('.autogas').forEach(b => b.textContent = 'Auto gas: ' + (v ? 'on' : 'off')); };
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { showTouch(); lastSource = 'touch'; } }, true);
document.querySelectorAll('.pad[data-a]').forEach(el => {
  const ids = new Set(), set = () => { el.classList.toggle('on', ids.size > 0); touchHeld[el.dataset.a] = ids.size > 0; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch {} set(); });
  for (const t of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(t, e => { ids.delete(e.pointerId); set(); });
});
{
  const el = $('steer'), knob = el.firstElementChild; let id = null;
  const move = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(), m = r.width / 2 - 38; touchSteer = clamp((e.clientX - r.left - r.width / 2) / m, -1, 1); knob.style.transform = `translateX(${touchSteer * m}px)`; };
  const end = e => { if (e.pointerId === id) { id = null; touchSteer = 0; knob.style.transform = ''; } };
  el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch {} move(e); });
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

/* A binding is {b:index} for a button or {a:index, d:1 or -1, r:restValue} for an axis.
   Standard numbers go by position: 0 bottom, 1 right, 2 left, 3 top, 4 L, 5 R, 6 ZL, 7 ZR. On a Switch controller 2 is Y and 3 is X. */
const B = (...n) => n.map(b => ({ b })), A = (a, d) => ({ a, d, r:0 });
const STANDARD = { left:[A(0,-1),...B(14)], right:[A(0,1),...B(15)], gas:B(7), brake:B(4,5), fire:B(6), trap:B(2), boost:B(3) };
const GENERIC = { left:[A(0,-1)], right:[A(0,1)], gas:B(7,0), brake:B(4,5), fire:B(6,1), trap:B(2), boost:B(3) };
const NINTENDO = /057e|pro controller|joy-con|nintendo/i;
let padError = '', activePad = -1, pads = [], wizard = null, bindCache = {}; const padPrev = {};
function readPads() {
  padError = '';
  if (!navigator.getGamepads) { padError = 'This browser has no controller support on this page.'; return []; }
  try { return [...navigator.getGamepads()].filter(p => p && p.connected !== false && p.buttons.length > 1); }
  catch (e) { padError = 'This page is not allowed to read controllers (' + e.name + '). Use the downloaded game instead.'; return []; }
}
const btn = b => b ? (typeof b === 'number' ? b : Math.max(b.value || 0, b.pressed ? 1 : 0)) : 0;
function bindVal(p, k) {
  if (k.b !== undefined) return btn(p.buttons[k.b]);
  const v = p.axes[k.a]; if (v === undefined) return 0;
  const x = (v - k.r) * k.d / Math.max(.2, k.d > 0 ? 1 - k.r : 1 + k.r);
  return x < .16 ? 0 : clamp((x - .16) / .8, 0, 1);
}
const getBind = p => bindCache[p.id] ||= store.get('ltr2-pad:' + p.id) || (p.mapping === 'standard' ? STANDARD : GENERIC);
function hat(p) { // joysticks often report the hat as one axis with eight positions
  if (p.mapping === 'standard' || p.axes.length < 10) return -1;
  const v = p.axes[9]; return v < -1.01 || v > 1.01 || v === 0 ? -1 : Math.round((v + 1) * 3.5);
}
addEventListener('gamepadconnected', e => { activePad = e.gamepad.index; UI.toast('Controller found: ' + e.gamepad.id.replace(/\(.*/, '').trim()); });

function readPad(p, a) {
  const bind = getBind(p), h = hat(p); let used = false;
  for (const k of ACTIONS) for (const q of bind[k] || []) { const v = bindVal(p, q); if (v > .05) used = true; a[k] = Math.max(a[k], v); }
  if (h >= 1 && h <= 3) a.right = 1; if (h >= 5 && h <= 7) a.left = 1;
  if (used || h >= 0) lastSource = 'controller';
}
function padMenus(p, a) { // edges only, so one press is one step
  const nin = NINTENDO.test(p.id), std = p.mapping === 'standard', b = i => btn(p.buttons[i]) > .5, h = hat(p), y = p.axes[1] || 0;
  const now = { ok:b(nin ? 1 : 0) || (!std && b(0)), back:b(nin ? 0 : 1), start:b(9), l:a.left > .6, r:a.right > .6, u:(std && b(12)) || y < -.6 || h === 0, d:(std && b(13)) || y > .6 || h === 4 };
  const was = padPrev[p.index]; padPrev[p.index] = now; if (!was) return;
  const hit = k => now[k] && !was[k];
  if (UI.screen === 'race') { if (hit('start')) UI.pauseKey(); return; }
  if (hit('l')) UI.move(-1, 0); if (hit('r')) UI.move(1, 0); if (hit('u')) UI.move(0, -1); if (hit('d')) UI.move(0, 1);
  if (hit('ok')) UI.press(); if (hit('back')) UI.back(); if (hit('start') && UI.screen === 'pause') UI.pauseKey();
}
const zero = () => Object.fromEntries(ACTIONS.map(k => [k, 0]));
function toInput(a, out, auto) {
  out.steer = clamp(a.right - a.left, -1, 1); out.brake = a.brake; out.gas = Math.max(a.gas, auto && a.brake < .3 ? 1 : 0);
  out.fire = a.fire > .5; out.trap = a.trap > .5; out.boost = a.boost > .5;
}
function readInput() {
  pads = readPads(); const a = [zero(), zero()];
  for (const k of Object.values(held)) a[0][k] = 1;
  for (const k in touchHeld) if (touchHeld[k]) a[0][k] = 1;
  if (touchSteer < 0) a[0].left = Math.max(a[0].left, -touchSteer); else a[0].right = Math.max(a[0].right, touchSteer);
  for (const p of pads) if (p.buttons.some(b => btn(b) > .5)) activePad = p.index; // the one last used wins in one-player
  const main = pads.find(q => q.index === activePad) || pads[0], seen = zero();
  if (!wizard) {
    if (twoPlayers) pads.slice(0, 2).forEach((p, i) => { const t = zero(); readPad(p, t); const who = pads.length > 1 ? i : 1; for (const k of ACTIONS) { a[who][k] = Math.max(a[who][k], t[k]); if (p === main) seen[k] = t[k]; } padMenus(p, t); });
    else if (main) { const t = zero(); readPad(main, t); for (const k of ACTIONS) { a[0][k] = Math.max(a[0][k], t[k]); } padMenus(main, t); }
  } else stepWizard(main);
  toInput(a[0], inputs[0], autoGas); toInput(a[1], inputs[1], false);
  if (!$('pad').hidden) drawPad(main, twoPlayers ? Object.fromEntries(ACTIONS.map(k => [k, Math.max(a[0][k], a[1][k])])) : a[0]);
}

/* Remap: ask for each action, record what moved, then wait for it to be let go. */
const ASK = { left:'steer LEFT', right:'steer RIGHT', gas:'GAS', brake:'BRAKE', fire:'FIRE', trap:'DROP TRAP', boost:'BOOST' };
const snap = p => ({ ax:[...p.axes], bt:p.buttons.map(btn) });
function startWizard() { const p = pads.find(q => q.index === activePad) || pads[0]; if (p) wizard = { pad:p.index, id:p.id, i:0, map:{}, base:null, got:null, prev:null, still:0 }; }
function endWizard(save) { if (save) { store.set('ltr2-pad:' + wizard.id, wizard.map); bindCache[wizard.id] = wizard.map; UI.toast('Controller saved'); } delete padPrev[wizard.pad]; wizard = null; }
function stepWizard(p) {
  const w = wizard; if (!p || p.index !== w.pad) return;
  const s = snap(p), same = w.prev && s.ax.every((v, i) => Math.abs(v - w.prev.ax[i]) < .04); w.still = same ? w.still + 1 : 0; w.prev = s;
  if (w.got) {
    const g = w.got, v = g.b !== undefined ? s.bt[g.b] : s.ax[g.a]; let free;
    if (g.b !== undefined) free = v < .3; else { if ((v - w.peak) * g.d > 0) w.peak = v; free = Math.abs(v - w.peak) > .5; }
    if (free && w.still > 12) { if (g.a !== undefined) g.r = v; w.map[ACTIONS[w.i++]] = [g]; w.got = w.base = null; if (w.i >= ACTIONS.length) endWizard(true); }
    return;
  }
  if (!w.base) { if (w.still > 12 && s.bt.every(v => v < .3)) w.base = s; return; }
  const b = s.bt.findIndex(v => v > .6); if (b >= 0) { w.got = { b }; return; }
  const a = s.ax.findIndex((v, i) => Math.abs(v - w.base.ax[i]) > .6);
  if (a >= 0) { w.got = { a, d:Math.sign(s.ax[a] - w.base.ax[a]), r:0 }; w.peak = s.ax[a]; }
}
function access() {
  const pol = document.permissionsPolicy || document.featurePolicy; let ok; try { ok = pol?.allowsFeature('gamepad'); } catch {}
  return ok === false ? 'BLOCKED: this page may not read controllers. Use the downloaded game.' : ok ? 'This page may read controllers.' : 'This browser does not say whether controllers are allowed.';
}
function drawPad(p, a) {
  $('gId').textContent = p ? p.id : padError || 'No controller seen yet.';
  $('gInfo').textContent = wizard ? (wizard.got ? 'Got it. Let go.' : `Step ${wizard.i + 1} of 7: ${ASK[ACTIONS[wizard.i]]}. Press or push it now. Esc cancels.`)
    : p ? `${p.mapping === 'standard' ? 'Standard layout' : 'Non-standard layout: use Remap if a button is wrong'}. ${NINTENDO.test(p.id) ? 'ZR gas, ZL fire, Y trap, X boost, L or R brake, + pause.' : 'RT gas, LT fire, X trap, Y boost, LB or RB brake, Start pause.'}`
    : padError ? '' : access() + (document.hasFocus() ? ' Press any button on the controller.' : ' Click inside the game, then press any button on the controller.');
  $('gAx').innerHTML = p ? p.axes.map((v, i) => `<div class="ax"><span>Axis ${i}</span><u><i style="left:${clamp(v * 50 + 50, 0, 100)}%"></i></u><span>${v.toFixed(2)}</span></div>`).join('') : '';
  $('gBt').innerHTML = p ? p.buttons.map((b, i) => `<span class="${btn(b) > .3 ? 'on' : ''}">${i}</span>`).join('') : '';
  $('gAct').innerHTML = ACTIONS.map(k => `<span class="${a[k] > .1 ? 'on' : ''}">${k}</span>`).join('') + `<span>last: ${lastSource}</span>`;
  $('bMap').hidden = $('bReset').hidden = !p || !!wizard;
}
