'use strict';
/* Low Tide Riot: all names, stats, tracks and rules live here. Change numbers freely. */
const PILOTS = {
  odile: { name:'Odile Brack', job:'Salvage diver', paint:'#ff4f3f', perks:{ acc:3, hull:.12 }, bio:'Has pulled eleven wrecks off the bottom and caused nine of them.' },
  juno:  { name:'Juno Tarn', job:'Tide-chart smuggler', paint:'#2fd0c8', perks:{ grip:.8, drops:1 }, bio:'Sells maps of roads that only exist for six hours.' },
  marl:  { name:'Marl Vance', job:'Lighthouse keeper', paint:'#f6f0ff', perks:{ top:1.3, surge:1 }, bio:'Forty years of telling boats to slow down. Now it is Marl\'s turn.' },
  pip:   { name:'Pip Sorrel', job:'Kelp farmer', paint:'#9ed63a', perks:{ acc:3, surge:1 }, bio:'Learned to drive on a harvester with no brakes and one gear.' },
  quill: { name:'Teodor Quill', job:'Disgraced ferry captain', paint:'#9b7bff', perks:{ hull:.15, top:1 }, bio:'The ferry was fine. The pier was not.' },
  roe:   { name:'Bexley Roe', job:'Eel wrangler', paint:'#ff5fa8', perks:{ shots:2, grip:.5 }, bio:'The eel is called Kevin and he navigates.' },
  skaw:     { name:'Commodore Skaw', job:'Ruler of the Coral Flats', paint:'#7a5cc4', boss:0, perks:{ hull:.15, acc:2 } },
  fathom:   { name:'Widow Fathom', job:'Lamp of the Kelp Hollows', paint:'#8fe8ff', boss:1, perks:{ grip:.8, shots:1 } },
  undertow: { name:'The Undertow', job:'Nobody has asked', paint:'#ff7a2a', boss:2, perks:{ top:1.5, hull:.15 } },
};
const PERK_TEXT = { acc:v => 'Quick off the line', hull:v => 'Tougher hull', grip:v => 'Holds the corners', drops:v => `+${v} trap`, top:v => 'Higher top speed', surge:v => `+${v} boost`, shots:v => `+${v} shots` };
const CARS = {
  scuttler: { name:'Scuttler', price:0,    top:34.0, acc:29, grip:5.4, turn:2.75, hull:100, weapon:'urchin', trap:'ink',  text:'Cheap, cheerful and mostly a crab.' },
  limpet:   { name:'Limpet',   price:1400, top:34.6, acc:32, grip:7.2, turn:2.7,  hull:145, weapon:'scatter', trap:'mine', text:'Six wheels under a shell. Sticks to the road and to its opinions.' },
  skimmer:  { name:'Skimmer',  price:2600, top:38.4, acc:30, grip:4.1, turn:3.0,  hull:105, weapon:'eel', trap:'ink', text:'Rides on air, so ink and kelp do nothing. Slides like soap.' },
  mantis:   { name:'Mantis',   price:4000, top:37.8, acc:34, grip:6.0, turn:2.75, hull:165, weapon:'twin', trap:'mine', text:'Twin barrels, six wheels and a very short temper.' },
  nautilus: { name:'Nautilus', price:6000, top:40.0, acc:37, grip:6.5, turn:2.9,  hull:150, weapon:'ringer', trap:'mine', text:'A hundred million years old and still the fastest thing down here.' },
};
const WEAPONS = {
  urchin:  { name:'Urchin', text:'Straight and spiky', dmg:24, v:85, life:1.1, col:'#d8437a' },
  scatter: { name:'Barnacles', text:'Three at once, short range', dmg:13, v:80, life:.55, col:'#fff0d6' },
  eel:     { name:'Eel', text:'Chases the car ahead', dmg:19, v:64, life:1.9, home:2.8, col:'#4ff0e6' },
  twin:    { name:'Twin bolts', text:'Two side by side', dmg:15, v:92, life:1.1, col:'#ffd23f' },
  ringer:  { name:'Ringer', text:'Heavy, bounces off walls', dmg:32, v:74, life:1.8, home:.8, bounce:1, col:'#ff9a4a' },
};
const TRAPS = { ink:'Ink', mine:'Mine' };
const UPGRADES = {
  motor:{ name:'Motor', text:'Speed and pull', cost:[350,650,1100] }, tyres:{ name:'Tyres', text:'Cornering', cost:[250,500,850] }, plate:{ name:'Plating', text:'Hull strength', cost:[250,500,850] },
  shots:{ name:'Shot rack', text:'+1 shot a lap', cost:[180,320,500] }, traps:{ name:'Trap rack', text:'+1 trap a lap', cost:[160,280,440] }, tanks:{ name:'Boost tank', text:'+1 boost a lap', cost:[220,380,600] },
};
const COST_MULT = { scuttler:1, limpet:1.15, skimmer:1.3, mantis:1.5, nautilus:1.7 };
const LAPS = 3, POINTS = [5,3,1,0], PRIZE = [900,600,350,150], PEARL = 60;
/* Control points are [x, z, height]. `reverse` runs the same road the other way. */
const TRACKS = {
  breakwater:{ name:'Breakwater Loop', pts:[[-60,-30,.5],[-20,-42,.5],[25,-40,.5],[62,-28,3],[66,4,5],[40,16,5],[14,2,2],[-8,-8,.5],[-22,8,.5],[2,28,.5],[8,46,3],[-12,58,4],[-40,54,1],[-64,38,.5],[-73,5,.5]] },
  shelf:{ name:'Shelf Dash', pts:[[-70,30,.5],[-52,-18,.5],[-20,-38,1],[20,-32,4],[36,-8,5],[60,-16,3],[78,14,.5],[58,42,.5],[22,36,2],[-4,14,3],[-30,20,1],[-44,48,.5]] },
  kelpline:{ name:'Kelpline', pts:[[-22,-22,.5],[0,0,.5],[22,22,.5],[50,34,.5],[76,12,2],[62,-24,5],[28,-28,8],[0,0,9],[-28,28,8],[-56,36,5],[-78,8,2],[-58,-30,.5]] },
  wreckers:{ name:"Wreckers' Bend", pts:[[-70,-40,.5],[-20,-46,.5],[30,-42,2],[72,-34,4],[78,-6,4],[44,0,2],[8,-14,.5],[-24,-6,.5],[-14,20,1],[30,22,4],[68,28,5],[62,56,2],[20,58,.5],[-30,52,.5],[-68,38,.5],[-82,0,.5]] },
  cinder:{ name:'Cinder Throat', pts:[[-38,16,5],[-34,42,2],[-60,52,.5],[-80,24,.5],[-74,-12,.5],[-54,-40,.5],[-16,-44,.5],[8,-20,.5],[10,22,.5],[30,50,.5],[66,46,1.5],[82,14,4],[62,-8,7],[36,0,9.5],[9,3,10],[-16,2,8.5]] },
  crown:{ name:'Trench Crown', pts:[[-82,10,.5],[-72,-36,.5],[-38,-50,2],[-22,-20,4],[4,-14,4],[18,-46,2],[52,-52,.5],[82,-28,.5],[64,2,3],[80,34,5],[46,54,3],[20,28,.5],[-10,24,.5],[-22,54,2],[-60,54,2]] },
};
const ZONES = [
  { name:'Coral Flats', need:8, mult:1, races:[['breakwater',0],['shelf',0],['breakwater',1],['shelf',1]], boss:'skaw', rivals:[['scuttler',0],['scuttler',1]], bossCar:['limpet',1], pace:.965,
    look:{ sky:'#ee7f68', ground:'#ee7f68', road:['#4a3263','#4e3568'], kerb:['#fff0d6','#19b5b0'], skirt:'#a9446a', pool:'#19b5b0', rim:'#ffb38a', hemi:['#fff1dc','#a04a78',2.1], sun:['#fff0c8',2.6], tint:['#ffd23f','#d8437a','#fff0d6','#ff5d4d'], rock:'#b9506f', props:{ coral:5, fan:5, sponge:4, rock:6, buoy:2, anchor:1, wreck:.5, lighthouse:.35 }, hazard:'pool' } },
  { name:'Kelp Hollows', need:9, mult:1.5, races:[['kelpline',0],['wreckers',0],['kelpline',1],['wreckers',1]], boss:'fathom', rivals:[['limpet',1],['skimmer',1]], bossCar:['mantis',1], pace:.978,
    look:{ sky:'#0d5560', ground:'#0f5f68', road:['#33284f','#3a2d58'], kerb:['#d9f26b','#f7f3d0'], skirt:'#0a3f4c', pool:'#0a3f52', rim:'#1b8a86', hemi:['#c8fff0','#0b3f66',1.8], sun:['#dfffd8',2.0], tint:['#ffe06a','#ff8fc4','#8ff5e0','#c9a3ff'], rock:'#1c7c7c', props:{ kelp:12, jelly:3, rock:3, coral:2, anchor:1, wreck:.7, sponge:2 }, kelp:'#58b83e', hazard:'kelp' } },
  { name:'Black Vents', need:10, mult:2.1, races:[['cinder',0],['crown',0],['cinder',1],['crown',1]], boss:'undertow', rivals:[['mantis',2],['skimmer',3]], bossCar:['nautilus',2], pace:.975,
    look:{ sky:'#3b1631', ground:'#451b38', road:['#6d5a78','#75617f'], kerb:['#ffb03f','#fff0d6'], skirt:'#25102a', pool:'#ff7a2a', rim:'#8a2b3a', hemi:['#ffd9c0','#6a1f4a',1.7], sun:['#ffc890',2.3], tint:['#ff5d4d','#ffb03f','#d8437a','#e8cfae'], rock:'#6b2f4c', props:{ vent:5, spire:8, ribs:1, rock:5, fan:2, anchor:1 }, hazard:'vent', glow:1 } },
];
const DIFF = { easy:{ name:'Paddle', pace:.93 }, normal:{ name:'Swim', pace:1 }, hard:{ name:'Drown', pace:1.05 } };
const SONGS = [['96RuUwjfjZM','Born to Be Wild, Steppenwolf'],['IyhJ69mD7xI','Bad to the Bone, George Thorogood'],['LBoHGatV5aQ','Highway Star, Deep Purple'],['BOTIIw76qiE','Paranoid, Black Sabbath'],['d-Q7mbIBayg','Peter Gunn Theme, Henry Mancini'],['aRlSHG5hRY4','Radar Love, Golden Earring']];

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const store = { get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k){ try { localStorage.removeItem(k); } catch {} } };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/* Files come from beside the page, or from window.INLINE in the single-file build. */
const asset = async n => window.INLINE?.[n] ?? (await fetch('assets/' + n)).json();
const portrait = id => window.INLINE?.['pilot-' + id] || `assets/pilot-${id}.jpg`;
/* Final numbers for one car: vehicle + upgrades + pilot. */
function statsOf(car, up, pilot) {
  const c = CARS[car], p = PILOTS[pilot].perks, u = k => up[k] || 0;
  return { top:c.top + u('motor') * 1.5 + (p.top || 0), acc:c.acc + u('motor') * 2.5 + (p.acc || 0), grip:c.grip + u('tyres') * .65 + (p.grip || 0), turn:c.turn + u('tyres') * .05, hull:Math.round(c.hull * (1 + u('plate') * .15 + (p.hull || 0))),
    shots:5 + u('shots') + (p.shots || 0), traps:2 + u('traps') + (p.drops || 0), tanks:2 + u('tanks') + (p.surge || 0) };
}
