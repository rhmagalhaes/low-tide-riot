/* Sound effects, the synthesised backup music, the announcer and the YouTube player. */
const Sound = (() => {
  let ac, master, fx, tune, engines = [], noise, on = store.get('ltr2-sound') ?? true, nextNote = 0, step = 0, playing = false, zone = 0;
  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = on ? .7 : 0; master.connect(ac.destination);
      fx = ac.createGain(); fx.gain.value = .6; fx.connect(master); tune = ac.createGain(); tune.gain.value = .55; tune.connect(master);
      noise = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      for (let i = 0; i < 2; i++) { const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; f.frequency.value = 420; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(fx); o.start(); engines.push({ o, g }); }
      nextNote = ac.currentTime + .1;
    } catch { ac = null; }
  }
  function tone(f, t, len, type, vol, to, out = fx) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len); }
  function hiss(t, len, vol, freq, out = fx) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + len); }
  const FX = {
    fire:t => tone(700, t, .16, 'square', .16, 160), trap:t => tone(180, t, .3, 'sine', .4, 60), boost:t => { hiss(t, .5, .5, 1400); tone(120, t, .5, 'sawtooth', .16, 520); },
    hit:t => hiss(t, .2, .6, 500), boom:t => { hiss(t, .5, 1, 220); tone(130, t, .5, 'triangle', .5, 30); }, get:t => { tone(620, t, .09, 'triangle', .3); tone(930, t + .08, .14, 'triangle', .3); },
    beep:t => tone(440, t, .15, 'square', .15), go:t => tone(880, t, .4, 'square', .15), tick:t => tone(520, t, .05, 'triangle', .18), buy:t => [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * .07, .16, 'triangle', .25)), no:t => tone(150, t, .2, 'square', .15, 90),
    fanfare:t => [262, 330, 392, 523, 392, 523, 659].forEach((f, i) => { tone(f, t + i * .13, .3, 'sawtooth', .13); tone(f / 2, t + i * .13, .3, 'triangle', .2); }) };
  /* Three short original loops, one per zone. */
  const SONG = [
    { bpm:148, roots:[38,38,41,36,38,43,34,36], riff:[0,-1,12,0,-1,7,-1,10,0,-1,12,-1,3,5,-1,7], lead:[24,-1,-1,22,-1,19,-1,-1,17,-1,19,-1,-1,-1,15,-1,24,-1,27,-1,-1,26,-1,22,-1,-1,19,-1,17,-1,-1,-1], wave:'sawtooth' },
    { bpm:132, roots:[33,33,36,31,33,33,40,39], riff:[0,-1,0,7,-1,0,-1,3,0,-1,0,10,-1,7,3,-1], lead:[24,-1,-1,-1,27,-1,31,-1,-1,-1,29,-1,27,-1,-1,-1,22,-1,-1,24,-1,-1,19,-1,-1,-1,-1,-1,15,-1,17,-1], wave:'square' },
    { bpm:164, roots:[35,35,35,36,35,35,41,40], riff:[0,0,-1,0,1,-1,0,-1,0,0,-1,0,7,-1,6,-1], lead:[24,-1,25,-1,24,-1,-1,31,-1,-1,30,-1,-1,28,-1,-1,24,-1,25,-1,28,-1,-1,30,-1,31,-1,-1,36,-1,-1,-1], wave:'sawtooth' }];
  function music() {
    if (!ac || !playing || ac.state !== 'running') { if (ac) nextNote = ac.currentTime + .05; return; }
    if (nextNote < ac.currentTime - .5) nextNote = ac.currentTime + .05; const S = SONG[zone % 3];
    while (nextNote < ac.currentTime + .15) {
      const s = step % 16, bar = step >> 4, hz = n => 440 * 2 ** ((n - 69) / 12), root = S.roots[bar % 8], t = nextNote;
      if (S.riff[s] >= 0) { tone(hz(root + S.riff[s]), t, .14, S.wave, S.wave === 'square' ? .08 : .13, 0, tune); tone(hz(root + S.riff[s] - 12), t, .12, 'triangle', .22, 0, tune); }
      if (s % 8 === 0 || s === 10) tone(140, t, .14, 'sine', .55, 40, tune); if (s % 8 === 4) hiss(t, .13, .3, 1800, tune); if (s % 2 === 0) hiss(t, .03, .1, 7000, tune);
      const l = S.lead[step % 32]; if (bar % 8 > 3 && l >= 0) { tone(hz(root + l), t, .2, 'square', .05, 0, tune); tone(hz(root + l) * 1.006, t, .2, 'sawtooth', .03, 0, tune); }
      nextNote += 60 / S.bpm / 4; step++;
    }
  }
  return {
    init, music, get ac() { return ac; }, get master() { return master; }, get on() { return on; },
    play(n) { if (ac && ac.state === 'running') FX[n](ac.currentTime); },
    tune(p, z = zone) { if (p && (!playing || z !== zone)) step = 0; playing = p; zone = z; }, get tuneOn() { return playing; },
    duck(v) { if (tune) tune.gain.setTargetAtTime(v ? .2 : .55, ac.currentTime, .08); },
    engine(i, speed, live) { const e = engines[i]; if (!e) return; e.o.frequency.setTargetAtTime(48 + i * 9 + Math.abs(speed) * 3.6, ac.currentTime, .05); e.g.gain.setTargetAtTime(live ? .1 : 0, ac.currentTime, .1); },
    toggle() { on = !on; store.set('ltr2-sound', on); if (master) master.gain.value = on ? .7 : 0; Tube.mute(!on); UI.soundLabel(); },
  };
})();

/* Announcer: recorded Kokoro lines. One at a time; bigger news may interrupt smaller news. */
const Voice = (() => {
  let lines = {}, now = null, until = 0, last = {}, on = store.get('ltr2-voice') ?? true, log = [];
  const pick = k => { if (lines[k]) return k; const v = Object.keys(lines).filter(n => n.startsWith(k + '~')); return v[Math.random() * v.length | 0]; };
  async function say(key, pri = 1, gap = 8) {
    const id = pick(key), ac = Sound.ac, t = performance.now() / 1000; if (!id || !on) return;
    if (t - (last[key] ?? -99) < gap || (t < until && pri <= (now?.pri ?? 0))) return;
    last[key] = t; log.push(id); const L = lines[id]; until = t + L.d + .35; const me = now = { pri }; UI.caption(L.t, L.d + .9);
    if (!ac || ac.state !== 'running') return;
    try {
      if (!L.buf) { const s = atob(L.a), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); L.buf = await ac.decodeAudioData(u.buffer); }
      if (now !== me) return; stopSrc(); const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 1.25; src.buffer = L.buf; src.connect(g); g.connect(Sound.master); src.start(); cur = src;
      Sound.duck(true); Tube.duck(true); src.onended = () => { if (cur === src) { cur = null; Sound.duck(false); Tube.duck(false); } };
    } catch {}
  }
  let cur = null; const stopSrc = () => { try { cur?.stop(); } catch {} cur = null; };
  return { say, async load() { lines = await asset('voice.json'); }, stop() { stopSrc(); now = null; until = 0; Sound.duck(false); Tube.duck(false); }, reset() { last = {}; }, log, get on() { return on; }, toggle() { on = !on; store.set('ltr2-voice', on); if (!on) this.stop(); } };
})();

/* Race music from YouTube, in YouTube's own visible player. The backup tune plays until YouTube really starts, or if it can't. */
const Tube = (() => {
  const ID = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/;
  let quiet = false, list = store.get('ltr2-songs') || SONGS, use = store.get('ltr2-yt') ?? true, n = store.get('ltr2-next') || 0, frame = null, state = 'off', timer = 0, why = '', fails = 0;
  const HOSTED = /^https?:$/.test(location.protocol);
  const send = (func, args = []) => frame?.contentWindow?.postMessage(JSON.stringify({ event:'command', func, args }), '*');
  addEventListener('securitypolicyviolation', e => { if (/youtube/.test(e.blockedURI) || (/frame|child/.test(e.violatedDirective) && frame)) fail('This page does not allow YouTube.', true); });
  addEventListener('message', e => {
    if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== frame?.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === 'onReady' || m.event === 'initialDelivery') { send('setVolume', [70]); if (!Sound.on) send('mute'); send('playVideo'); }
    if (m.event === 'onError') fail(`YouTube would not play this one here (code ${m.info}).`);
    const s = m.event === 'onStateChange' ? m.info : m.event === 'infoDelivery' ? m.info?.playerState : undefined;
    // Time moving before the song itself plays means YouTube is showing an advert: let it run, without our own music on top
    if (state === 'loading' && s === undefined && m.info?.currentTime > .1) { state = 'ad'; clearTimeout(timer); Sound.tune(false); $('ytName').textContent = 'Advert, then ' + list[n % list.length][1]; if (held) send('pauseVideo'); }
    if (s === 1) { state = 'playing'; $('ytName').textContent = list[n % list.length][1]; if (held) send('pauseVideo'); fails = 0; clearTimeout(timer); Sound.tune(false); }
    if (s === 0 && state === 'playing') { next(); load(); }
  });
  function fail(text, block) { why = text; state = 'failed'; clearTimeout(timer); if (block) blocked = true; remove(); if (wanted) { Sound.tune(true); UI.toast(text + ' Playing the game\'s own music.'); next(); } }
  let blocked = false, wanted = false, held = false; const live = () => state === 'playing' || state === 'ad' || state === 'loading';
  const next = () => { n = (n + 1) % Math.max(1, list.length); store.set('ltr2-next', n); };
  const remove = () => { frame?.remove(); frame = null; $('yt').hidden = true; };
  function load() {
    remove(); const s = list[n % list.length]; if (!s) return; state = 'loading'; $('yt').hidden = false; $('ytName').textContent = s[1];
    frame = document.createElement('iframe'); frame.allow = 'autoplay; encrypted-media; picture-in-picture'; frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.title = 'YouTube: ' + s[1];
    frame.src = `https://www.youtube.com/embed/${s[0]}?enablejsapi=1&autoplay=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
    frame.onload = () => { let k = 0; const f = frame, i = setInterval(() => { if (f !== frame || state !== 'loading' || k++ > 12) return clearInterval(i); f.contentWindow.postMessage(JSON.stringify({ event:'listening', id:1, channel:'widget' }), '*'); }, 250); };
    $('ytBox').append(frame);
    // Not started after a while: keep the player up (a tap may be needed on phones) but don't race in silence.
    timer = setTimeout(() => { if (state === 'loading' && wanted && !held) { Sound.tune(true); UI.toast('YouTube has not started. Tap its play button, or keep the game\'s own music.'); } }, 6000);
  }
  return {
    ID, HOSTED, get list() { return list; }, get use() { return use; }, get state() { return state; }, get why() { return !HOSTED ? 'YouTube only plays when the game runs from a web address. This copy was opened as a file, so it uses the game\'s own music.' : blocked ? 'This page does not allow YouTube, so the game\'s own music plays here.' : why; },
    setUse(v) { use = v; store.set('ltr2-yt', v); }, setList(l) { list = l; n = 0; store.set('ltr2-songs', l); store.set('ltr2-next', 0); },
    start(zone) { wanted = true; held = false; Sound.tune(false, zone); if (use && HOSTED && !blocked && list.length) load(); else Sound.tune(true, zone); },
    stop() { if (wanted && live()) next(); wanted = false; clearTimeout(timer); state = 'off'; remove(); Sound.tune(false); },
    pause(p) { if (!wanted) return; held = p; if (frame) send(p ? 'pauseVideo' : 'playVideo'); if (p) { quiet = Sound.tuneOn; Sound.tune(false); } else if (!frame || quiet) Sound.tune(true); },
    duck(v) { if (state === 'playing' || state === 'ad') send('setVolume', [v ? 25 : 70]); }, mute(m) { send(m ? 'mute' : 'unMute'); },
  };
})();
