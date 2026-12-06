// Tastes add-on: film, song, book and one word, shared across wall, panel and pools.
// One file. Each page loads it with <script type="module" src="./js/tastes.js"></script>.
// Needs the small 'taste' case in js/state.js (see INTEGRATION.md).
import { option, prompts } from './prompts.js';
import { dispatch, subscribe } from './sync.js';
import { interpretTranscript } from './voice.js';
import { sanitizePreference } from './custom.js';
import { dreamRoomCity } from './dreamspace.js';
import { cameraYaw } from './state.js';
import { auraLines } from './narration.js';
import { canSkipStoryQuestion } from './story.js';
import { createTurntablePlayer, turntableControlLabel, turntablePreview } from './turntable.js';

const page = document.body.classList.contains('wall-page') ? 'wall'
  : document.body.classList.contains('panel-page') ? 'panel'
  : document.querySelector('.pool.taste') ? 'history' : null;
const previewFrame = window.frameElement;

// Preview tool: wall.html?demo=ny|paris|tokyo|amalfi[&view=left|right][&phase=attract] shows that interior with sample tastes,
// locally only (nothing is sent to the shared state).
const demoParams = new URLSearchParams(location.search);
const demoCity = page === 'wall' ? demoParams.get('demo') : null;
const DEMO = demoCity && {
  phase: ['attract', 'choose', 'reveal'].includes(demoParams.get('phase')) ? demoParams.get('phase') : 'reveal', step: 2, room: { left: 'bedroom', right: 'kitchen' }[demoParams.get('view')] || 'living', position: null, yaw: 0, pitch: 0,
  selections: { city: { ny: 'new_york', tokyo: 'tokyo' }[demoCity] || 'san_francisco', house: 'condo', tone: 'warm_oak' },
  custom: { city: { paris: 'Paris', amalfi: 'Amalfi', ny: 'New York', tokyo: 'Tokyo' }[demoCity] || demoCity },
  tastes: {},
  timeOfDay: 'day', routine: null, aura: '',
};
// demo: the sample tastes are looked up for real (posters, covers, painting), then every listener hears the filled state
const demoFns = []; let demoFilling = false;
const demoFill = async () => {
  if (demoFilling) return; demoFilling = true;
  const want = { film: 'Before Sunrise', song: 'Clair de Lune', book: 'Demian', art: demoParams.get('art') || 'Hokusai' };
  const order = (demoParams.get('order') || 'film,song,book,art').split(',');
  for (const kind of order) {
    if (!want[kind]) continue;
    let found = {}; try { found = await lookup[kind](want[kind]); } catch {}
    DEMO.tastes = { ...DEMO.tastes, [kind]: { q: want[kind], ...found } };
    demoFns.forEach(fn => fn({ ...DEMO }));
    await new Promise(r => setTimeout(r, Number(demoParams.get('gap') || 400)));
  }
};
const sub = DEMO ? (fn => { demoFns.push(fn); fn(DEMO); setTimeout(demoFill, Number(demoParams.get('wait') || 600)); return () => {}; }) : subscribe;

const KINDS = [
  { kind: 'film', label: 'A film you love', place: 'On your wall' },
  { kind: 'song', label: 'A song for tonight', place: 'Now playing' },
  { kind: 'book', label: 'A book you keep close', place: 'On your shelf' },
  { kind: 'art', label: 'An artist you love', place: 'On your canvas' },
  { kind: 'word', label: 'One word for this life', place: 'This life is' },
];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

const css = el('style');
css.textContent = `
@import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap');
.tz { --serif: "Instrument Serif", serif; }
/* ---------- wall ---------- */
.tz-wall { position: fixed; inset: 0; pointer-events: none; z-index: 6; font-size: 1vh; }
.tz-item { position: absolute; bottom: 12em; opacity: 0; }
.tz-item.on { opacity: 1; animation: tzIn 2.6s cubic-bezier(.2,.6,.2,1) both; }
.tz-item::after { content: ""; position: absolute; inset: -8%; border-radius: 1em; opacity: 0; pointer-events: none; mix-blend-mode: screen; filter: blur(.6em);
  background: linear-gradient(115deg, transparent 20%, rgba(160,220,255,.9), rgba(255,180,230,.9), rgba(255,240,180,.9), transparent 80%); background-size: 300% 100%; }
.tz-item.on::after { animation: tzShim 3s ease-out both; }
@keyframes tzIn { 0% { opacity: 0; filter: blur(1.4em) brightness(2); transform: translateY(3em) scale(.94); } 45% { opacity: .6; filter: blur(.7em) brightness(1.5); } 100% { opacity: 1; filter: none; transform: none; } }
@keyframes tzShim { 0% { opacity: 0; background-position: 120% 0; } 15% { opacity: 1; } 70% { opacity: .9; } 100% { opacity: 0; background-position: -60% 0; } }
.tz-film { left: 21%; width: 30em; height: 45em; }
.tz-song { left: 50%; margin-left: -19em; width: 38em; bottom: 9em; }
.tz-book { right: 21%; width: 24em; height: 36em; }
.tz-frame { position: absolute; inset: 0; background: #14110e center/cover no-repeat; box-shadow: inset 0 0 0 .5em #17130f, inset 0 0 0 .7em rgba(255,255,255,.14), 0 2em 5em rgba(0,0,0,.5); display: flex; flex-direction: column; justify-content: flex-end; padding: 2.4em; color: #f4ead8; overflow: hidden; }
.tz-frame.art > * { display: none; }
.tz-frame h3 { margin: 0; font: 400 5em/.95 var(--serif); overflow-wrap: anywhere; }
.tz-frame small, .tz-tag small { font: 600 1.25em/1 var(--sans); letter-spacing: .24em; text-transform: uppercase; opacity: .8; }
.tz-tag { position: absolute; left: 50%; top: -6.4em; transform: translateX(-50%); white-space: nowrap; max-width: 60em; overflow: hidden; text-overflow: ellipsis; padding: 1.1em 2.6em; border-radius: 99em; background: rgba(30,30,36,.5); backdrop-filter: blur(20px) saturate(170%); -webkit-backdrop-filter: blur(20px) saturate(170%); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 1em 3em rgba(0,0,0,.3); color: #fff; text-align: center; }
.tz-tag b { display: block; font: italic 400 3em/1.15 var(--serif); }
.tz-disc { width: 22em; height: 22em; margin: 0 auto; border-radius: 50%; position: relative; box-shadow: 0 1.4em 3em rgba(0,0,0,.5);
  background: repeating-radial-gradient(circle, #0c0c0e 0 2px, #1c1c20 3px 4px); animation: tzSpin 3.2s linear infinite; }
.tz-disc i { position: absolute; inset: 31%; border-radius: 50%; background: #e8c1c5 center/cover no-repeat; box-shadow: 0 0 0 .3em #111; }
@keyframes tzSpin { to { transform: rotate(360deg); } }
.tz-song .tz-tag { position: static; transform: none; margin: 0 auto 1.6em; display: table; }
.tz-word { position: absolute; left: 0; right: 0; top: 16em; text-align: center; color: #fff; font: italic 400 15em/1 var(--serif); text-shadow: 0 .04em .5em rgba(0,0,0,.5); opacity: 0; transition: opacity 2s; }
.tz-word.on { opacity: 1; }
.tz-word small { display: block; margin-top: 1.4em; font: 600 .2em/1 var(--sans); letter-spacing: .3em; text-transform: uppercase; font-style: normal; }
/* ---------- wall: time of day + morning routine ---------- */
.tz-time { position: fixed; inset: 0; pointer-events: none; z-index: 3; opacity: 0; transition: opacity 2.5s, background 2.5s; }
/* Time of day: a colour grade on the scene photos, the street photos and the 3D room (no class = the neutral default) */
.tz-push, .tz-scene, canvas#wall { transition: filter 2.5s ease; }
body.tz-t-morning .tz-push, body.tz-t-morning .tz-scene, body.tz-t-morning canvas#wall { filter: brightness(1.08) contrast(.86) saturate(.78); }
.tz-time.morning { opacity: 1; background: linear-gradient(180deg, rgba(214,228,255,.55), rgba(236,242,255,.35) 60%, rgba(220,232,250,.4)); mix-blend-mode: screen; }
body.tz-t-day .tz-push, body.tz-t-day .tz-scene, body.tz-t-day canvas#wall { filter: brightness(1.1) contrast(1.02) saturate(.92); }
.tz-time.day { opacity: 1; background: rgba(150,190,255,.32); mix-blend-mode: soft-light; }
body.tz-t-afternoon .tz-push, body.tz-t-afternoon .tz-scene, body.tz-t-afternoon canvas#wall { filter: brightness(1.02) saturate(1.12) sepia(.12); }
.tz-time.afternoon { opacity: 1; background: linear-gradient(180deg, #ffbf86, #ffe0b8 60%, #f8cfa9); mix-blend-mode: multiply; }
body.tz-t-night .tz-push, body.tz-t-night .tz-scene, body.tz-t-night canvas#wall { filter: brightness(.86) saturate(.85) contrast(1.04); }
.tz-time.night { opacity: 1; background: linear-gradient(180deg, #5468b0, #6574b4 55%, #77709e); mix-blend-mode: multiply; }
/* New York's photos are already night scenes: night is their own look, the day grades stay light */
body.tz-c-ny.tz-t-night .tz-push, body.tz-c-ny.tz-t-night .tz-scene { filter: none; }
body.tz-c-ny .tz-time.night { opacity: .25; }
body.tz-c-ny.tz-t-morning .tz-push, body.tz-c-ny.tz-t-morning .tz-scene { filter: brightness(1.12) contrast(.84) saturate(.8); }
body.tz-c-ny.tz-t-day .tz-push, body.tz-c-ny.tz-t-day .tz-scene { filter: brightness(1.16) saturate(.95); }
.tz-glow { position: fixed; inset: 0; pointer-events: none; z-index: 4; opacity: 0; transition: opacity 2.5s; background: var(--lamps, radial-gradient(22vh 26vh at 30% 62%, rgba(255,190,110,.55), transparent 70%), radial-gradient(26vh 30vh at 68% 58%, rgba(255,170,90,.5), transparent 70%)); mix-blend-mode: screen; }
.tz-glow.night { opacity: 1; }
.tz-curtain { position: fixed; top: 0; bottom: 0; width: 50.5%; z-index: 8; pointer-events: none; transition: transform 5s cubic-bezier(.5,0,.2,1), opacity 2s;
  background: repeating-linear-gradient(90deg, #e9dfd0 0 3vh, #d6c8b4 5vh, #f3ebdf 8vh, #cfc0aa 10vh); box-shadow: 0 0 8vh rgba(0,0,0,.35); opacity: 0; }
.tz-curtain.l { left: 0; transform: translateX(-102%); } .tz-curtain.r { right: 0; transform: translateX(102%); }
.tz-routine.closed .tz-curtain { opacity: 1; transform: none; transition: opacity 1s; }
.tz-routine.open .tz-curtain { opacity: 1; }
.tz-sleep { position: fixed; inset: 0; z-index: 9; background: #05060c; opacity: 0; pointer-events: none; transition: opacity 3.5s; }
.tz-routine.asleep .tz-sleep { opacity: 1; transition: opacity 1s; }
.tz-rcap { position: fixed; left: 0; right: 0; top: 30vh; z-index: 10; text-align: center; color: #fff; font: italic 400 13vh/1.05 var(--serif); text-shadow: 0 .4vh 5vh rgba(0,0,0,.6); opacity: 0; transition: opacity 1.6s; pointer-events: none; }
.tz-rcap.on { opacity: 1; }
.tz-rcap small { display: block; margin-top: 3vh; font: 600 2.4vh/1 var(--sans); letter-spacing: .3em; text-transform: uppercase; font-style: normal; }
.tz-cup { position: fixed; left: 50%; bottom: 14vh; width: 14vh; height: 11vh; margin-left: -7vh; z-index: 10; border-radius: 1vh 1vh 5vh 5vh; background: linear-gradient(180deg, var(--drink, #5a3a26) 0 22%, #f7f3ec 23%); box-shadow: 0 2vh 4vh rgba(0,0,0,.4), inset 0 0 0 .6vh #f7f3ec; opacity: 0; transition: opacity 2s; pointer-events: none; }
.tz-cup::before { content: ""; position: absolute; right: -4.4vh; top: 2vh; width: 5vh; height: 5vh; border: 1vh solid #f7f3ec; border-left: 0; border-radius: 0 3vh 3vh 0; }
.tz-cup::after { content: ""; position: absolute; left: 30%; top: -9vh; width: 40%; height: 8vh; background: radial-gradient(closest-side, rgba(255,255,255,.7), transparent); filter: blur(1vh); animation: tzSteam 3s ease-in-out infinite; }
.tz-cup.on { opacity: 1; }
@keyframes tzSteam { 0% { transform: translateY(2vh) scaleX(.6); opacity: 0; } 40% { opacity: .9; } 100% { transform: translateY(-5vh) scaleX(1.3); opacity: 0; } }
.tz-pills { display: flex; gap: .5em; flex-wrap: wrap; margin: .5em 0 1em; }
.tz-pills button { padding: .8em 1.3em; border: 0; border-radius: 99em; background: rgba(0,0,0,.07); color: #1d1b18; font: 600 1em/1 inherit; cursor: pointer; }
.tz-pills button.on { background: #1d1b18; color: #fff; }
.tz-card h3 { margin: 1.2em 0 .2em; font: 600 .8em/1 inherit; letter-spacing: .18em; text-transform: uppercase; opacity: .6; }
.tz-go { width: 100%; padding: 1.1em; border: 0; border-radius: 99em; background: linear-gradient(120deg, #f2b27c, #e98f9e); color: #1d1b18; font: 600 1.1em/1 inherit; cursor: pointer; }
/* ---------- panel ---------- */
.tz-sheet { position: fixed; inset: 0; z-index: 30; display: none; place-items: center; background: rgba(20,18,16,.45); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.tz-sheet.on { display: grid; }
.tz-card { width: min(46em, 92vw); padding: 2em 2.2em; border-radius: 1.6em; background: rgba(255,255,255,.92); box-shadow: 0 2em 6em rgba(0,0,0,.3); color: #1d1b18; }
.tz-card h2 { margin: 0 0 .2em; font: 400 2.6em/1 var(--serif); }
.tz-card p { margin: 0 0 1.2em; opacity: .7; }
.tz-row { display: flex; gap: .6em; margin: .6em 0; align-items: center; }
.tz-row input { flex: 1; min-width: 0; padding: .9em 1.2em; border-radius: 99em; border: 1px solid rgba(0,0,0,.14); font: inherit; background: #fff; }
.tz-row button, .tz-done { padding: .9em 1.4em; border: 0; border-radius: 99em; background: #1d1b18; color: #fff; font: 600 1em/1 inherit; cursor: pointer; }
.tz-row output { width: 9em; font-size: .8em; opacity: .7; }
.tz-done { margin-top: 1em; background: transparent; color: #1d1b18; box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); }
/* ---------- left pool: choice history ---------- */
.tz-history { position: fixed; inset: 0; z-index: 5; box-sizing: border-box; padding: 6vmin; background: #f6f1ea; color: #1d1b18; display: flex; flex-direction: column; gap: 2vmin; font-size: 2vmin; }
.tz-history h1 { margin: 0 0 1vmin; font: 400 4.6em/1 var(--serif); }
.tz-h { display: flex; align-items: center; gap: 1.2em; padding: .8em 1em; border-radius: 1em; background: rgba(255,255,255,.75); box-shadow: 0 .3em 1em rgba(0,0,0,.06); animation: tzIn 1.6s both; }
.tz-h i { flex: none; width: 3.4em; height: 3.4em; border-radius: .5em; background: #ddd2c3 center/cover no-repeat; }
.tz-h small { display: block; font-size: .7em; letter-spacing: .2em; text-transform: uppercase; opacity: .6; }
.tz-h b { font: 400 1.9em/1.1 var(--serif); }
.tz-h.empty { opacity: .35; animation: none; }
/* ---------- Aura: voice conversation (panel) ---------- */
.tz-sheet.tz-aura { background: radial-gradient(120% 90% at 50% 40%, rgba(40,32,48,.55), rgba(10,9,14,.78)); backdrop-filter: blur(26px) saturate(140%); -webkit-backdrop-filter: blur(26px) saturate(140%); }
.tz-stage { width: min(60em, 92vw); text-align: center; color: #fff; }
.tz-orb { position: relative; width: 11em; height: 11em; margin: 0 auto 2.6em; border-radius: 50%; cursor: pointer;
  background: radial-gradient(circle at 34% 28%, #fffaf1 0, #f6c79a 26%, #ec9aa6 58%, #8a7cf2 100%);
  box-shadow: 0 0 5em rgba(242,178,124,.45), 0 0 12em rgba(138,124,242,.25); animation: tzBreathe 5.5s ease-in-out infinite; }
.tz-orb.speaking { animation: tzSpeak 1.15s ease-in-out infinite; }
.tz-orb.listening { animation: tzBreathe 2.6s ease-in-out infinite; }
.tz-orb i { position: absolute; inset: -1.3em; border-radius: 50%; border: 2px solid rgba(255,255,255,.6); opacity: 0;
  transform: scale(calc(1 + var(--lvl, 0) * .4)); transition: opacity .5s, transform .09s linear; }
.tz-orb.listening i { opacity: 1; }
@keyframes tzBreathe { 0%,100% { transform: scale(1); filter: brightness(1); } 50% { transform: scale(1.05); filter: brightness(1.08); } }
@keyframes tzSpeak { 0%,100% { transform: scale(1); box-shadow: 0 0 5em rgba(242,178,124,.45), 0 0 12em rgba(138,124,242,.25); } 50% { transform: scale(1.1); box-shadow: 0 0 8em rgba(242,178,124,.7), 0 0 16em rgba(138,124,242,.4); } }
.tz-ask { margin: 0 0 .45em; font: 400 4.4em/1.05 var(--serif); text-wrap: balance; }
.tz-heard { margin: 0 0 .9em; min-height: 1.3em; font: italic 400 1.9em/1.3 var(--serif); opacity: .85; overflow-wrap: anywhere; }
.tz-status { margin: 0; min-height: 1em; font: 600 .85em/1 var(--sans); letter-spacing: .24em; text-transform: uppercase; opacity: .7; }
.tz-links { display: flex; justify-content: center; gap: .4em; margin-top: 1.2em; }
.tz-links button { padding: .9em 1.1em; border: 0; background: none; color: rgba(255,255,255,.72); font: 500 .95em/1 inherit; text-decoration: underline; text-underline-offset: .3em; cursor: pointer; }
.tz-links button[hidden] { display: none; }
.tz-aura .tz-row { max-width: 30em; margin: 1.2em auto 0; }
.tz-aura .tz-row input { background: rgba(255,255,255,.95); }
.tz-aura .tz-row button { background: #fff; color: #1d1b18; }
.tz-bottom { position: absolute; left: 0; right: 0; bottom: 2.4em; display: flex; justify-content: center; align-items: center; gap: .5em; flex-wrap: wrap; }
.tz-aura .tz-pills { margin: 0; }
.tz-aura .tz-pills button { background: rgba(255,255,255,.12); color: #fff; }
.tz-aura .tz-pills button.on { background: #fff; color: #1d1b18; }
.tz-aura .tz-pills[hidden] { display: none; }
/* ---------- Aura: question on the wall ---------- */
.tz-aura-cap { position: fixed; left: 50%; top: 8vh; z-index: 11; max-width: 80vw; padding: 2.2vh 5.5vh; border-radius: 99em; box-sizing: border-box;
  background: rgba(30,30,36,.45); backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.32), 0 2vh 5vh rgba(0,0,0,.3); color: #fff; font: italic 400 6vh/1.15 var(--serif); text-align: center;
  opacity: 0; transform: translate(-50%, -1.5vh); transition: opacity 1.1s ease, transform 1.1s ease; pointer-events: none; }
.tz-aura-cap.on { opacity: 1; transform: translate(-50%, 0); }
/* ---------- wall: white void + Aura presence ---------- */
.tz-void { position: fixed; inset: 0; z-index: 6; overflow: hidden; pointer-events: none; opacity: 1; transition: opacity 2.6s ease;
  background: radial-gradient(120% 95% at 50% 42%, #ffffff 0, #f7f8fb 45%, #eef0f6 100%); }
.tz-void.gone { opacity: 0; }
.tz-void .horizon { position: absolute; left: 0; right: 0; top: 62%; height: 1px; background: linear-gradient(90deg, transparent, rgba(150,156,180,.35) 20%, rgba(150,156,180,.35) 80%, transparent); }
.tz-void .floor { position: absolute; left: 0; right: 0; top: 62%; bottom: 0; background: linear-gradient(180deg, rgba(226,230,240,.75), rgba(246,247,251,.35) 40%, rgba(255,255,255,0)); }
.tz-void .mirror { position: absolute; left: 50%; top: 66%; width: 30vh; height: 7vh; margin-left: -15vh; border-radius: 50%;
  background: radial-gradient(closest-side, rgba(160,168,200,.32), rgba(230,210,240,.18) 60%, transparent); filter: blur(1.2vh); animation: tzMirror 6s ease-in-out infinite; }
@keyframes tzMirror { 0%,100% { transform: scaleX(1); opacity: .9; } 50% { transform: scaleX(1.06); opacity: 1; } }
.tz-void .blob { position: absolute; width: 60vh; height: 60vh; border-radius: 50%; filter: blur(12vh); opacity: .28; animation: tzDrift 28s ease-in-out infinite alternate; }
.tz-void .b1 { background: #ffd2b8; left: 6%; top: 8%; }
.tz-void .b2 { background: #bfdcff; right: 4%; top: 2%; animation-duration: 34s; animation-delay: -8s; }
.tz-void .b3 { background: #ffc8de; left: 30%; top: 46%; animation-duration: 31s; animation-delay: -15s; }
.tz-void .b4 { background: #c6f0dc; right: 18%; top: 50%; animation-duration: 37s; animation-delay: -4s; }
@keyframes tzDrift { 0% { transform: translate(0,0) scale(1); } 50% { transform: translate(6vh,-4vh) scale(1.12); } 100% { transform: translate(-5vh,5vh) scale(.94); } }
.tz-presence { position: fixed; z-index: 12; left: 50%; top: 42%; width: 34vh; height: 34vh; transform: translate(-50%, -50%); pointer-events: none;
  transition: left 2.8s cubic-bezier(.6,0,.2,1), top 2.8s cubic-bezier(.6,0,.2,1), width 2.8s cubic-bezier(.6,0,.2,1), height 2.8s cubic-bezier(.6,0,.2,1); }
.tz-presence.corner { left: calc(100% - 10vh); top: 10vh; width: 9vh; height: 9vh; }
.tz-presence canvas { position: absolute; left: -40%; top: -40%; width: 180%; height: 180%; }
.tz-core { position: absolute; inset: 0; border-radius: 50%; animation: tzBreathe 6s ease-in-out infinite;
  background: radial-gradient(circle at 36% 30%, #ffffff 0, #fbfbfe 22%, rgba(240,242,250,.95) 48%, rgba(222,228,246,.9) 70%, rgba(200,212,240,.85) 100%);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.9), inset -2vh -3vh 6vh rgba(186,170,232,.35), inset 2vh 2vh 5vh rgba(255,214,196,.35), 0 3vh 8vh rgba(120,130,170,.22), 0 0 10vh rgba(190,210,255,.35); }
.tz-core::after { content: ""; position: absolute; inset: -3%; border-radius: 50%; opacity: .55; mix-blend-mode: screen;
  background: conic-gradient(from 0deg, rgba(160,220,255,.6), rgba(255,180,230,.55), rgba(255,240,180,.55), rgba(170,255,220,.5), rgba(160,220,255,.6));
  -webkit-mask: radial-gradient(closest-side, transparent 86%, #000 94%, transparent 100%); mask: radial-gradient(closest-side, transparent 86%, #000 94%, transparent 100%);
  animation: tzSpin 14s linear infinite; }
.tz-presence.speaking .tz-core { animation: tzSpeak 1.2s ease-in-out infinite; }
.tz-shimmer { position: fixed; inset: 0; z-index: 13; pointer-events: none; opacity: 0; mix-blend-mode: screen;
  background: linear-gradient(110deg, transparent 25%, rgba(170,215,255,.85) 40%, rgba(255,185,225,.85) 50%, rgba(255,236,170,.85) 60%, transparent 75%); background-size: 320% 100%; }
.tz-shimmer.go { animation: tzSweep 2.8s cubic-bezier(.4,0,.2,1) both; }
@keyframes tzSweep { 0% { opacity: 0; background-position: 130% 0; } 18% { opacity: 1; } 75% { opacity: .85; } 100% { opacity: 0; background-position: -40% 0; } }
.tz-aura-cap.ink { top: 71vh; font-size: 5vh; color: #15161b; background: rgba(255,255,255,.35); box-shadow: inset 0 0 0 1px rgba(255,255,255,.85), 0 2vh 5vh rgba(60,66,100,.12); }
/* ---------- wall: the 3D void frame (void.html) ---------- */
.tz-vframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 5; pointer-events: none; background: transparent; color-scheme: normal; }
.tz-frame-on .tz-void, .tz-frame-on .tz-presence, .tz-frame-on .tz-aura-cap { display: none; }
.tz-frame-on.tz-in-void .tz-wall { visibility: hidden; } /* the CSS void used to cover these; the frame sits below them */
/* ---------- panel: big Talk to Aura button ---------- */
.tz-open { position: fixed; right: 1.6em; bottom: 1.6em; z-index: 20; display: flex; align-items: center; gap: .8em; padding: 1.1em 2em 1.1em 1.2em; border: 0; border-radius: 99em;
  background: #15161b; color: #fff; font: 600 1.35em/1 inherit; letter-spacing: .01em; box-shadow: 0 .8em 2.4em rgba(20,20,30,.3), inset 0 1px 0 rgba(255,255,255,.18); cursor: pointer; }
.tz-open::before { content: ""; width: 1.7em; height: 1.7em; border-radius: 50%; background: radial-gradient(circle at 34% 28%, #fffaf1 0, #f6c79a 30%, #ec9aa6 62%, #8a7cf2 100%); box-shadow: 0 0 1.2em rgba(242,178,124,.6); animation: tzBreathe 3s ease-in-out infinite; }
/* ---------- wall: city street and dream home images ---------- */
.tz-scene { position: fixed; inset: 0; z-index: 2; width: 100%; height: 100%; object-fit: cover; object-position: center; pointer-events: none;
  opacity: 0; transition: opacity 2.6s ease; transform-origin: 0% 45%; transform: scale(1.06); } /* left-anchored zoom keeps the generator mark (bottom right) off the wall */
.tz-scene.on { opacity: 1; }
.tz-scene.out { transition-duration: 2s; }
.tz-scene.street { animation: tzPushStreet 25s ease-in-out infinite alternate; }
.tz-scene.home { animation: tzPushHome 25s ease-in-out infinite alternate; }
@keyframes tzPushStreet { from { transform: scale(1.06); } to { transform: scale(1.13); } }
@keyframes tzPushHome { from { transform: scale(1.06); } to { transform: scale(1.1); } }
.tz-city { position: fixed; left: 0; right: 0; top: 36vh; z-index: 7; text-align: center; color: #fff; pointer-events: none;
  font: italic 400 20vh/1 var(--serif); text-shadow: 0 .6vh 6vh rgba(0,0,0,.45); opacity: 0; transform: translateY(2vh); transition: opacity 1.6s ease, transform 1.6s ease; }
.tz-city.on { opacity: 1; transform: none; }
/* ---------- wall: interior strip (bedroom | living | kitchen) and taste slots on the furniture ---------- */
.tz-push { position: fixed; inset: 0; z-index: 2; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 2.6s ease;
  transform-origin: 0% 45%; transform: scale(1.06); animation: tzPushHome 25s ease-in-out infinite alternate; } /* left-anchored zoom keeps the generator mark (bottom right of each panel) off the wall */
.tz-push.on { opacity: 1; }
.tz-push.out { transition-duration: 2s; }
.tz-strip { position: absolute; inset: 0; }
.tz-panels { position: absolute; inset: 0; visibility: hidden; }
.tz-panels.on { visibility: visible; }
.tz-panels img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0;
  transition: opacity 1.4s ease, transform 1.4s cubic-bezier(.4,0,.2,1); }
.tz-panels img.cur { opacity: 1; }
.tz-wall.placed { transition: opacity .7s ease; }
.tz-wall.placed .tz-item.on { animation: tzFade 2.6s ease both; }
@keyframes tzFade { 0% { opacity: 0; filter: blur(1.2em) brightness(1.8); } 100% { opacity: 1; filter: none; } }
.tz-wall.placed .tz-film .tz-frame { padding: 1.6em; box-shadow: inset 0 0 1.4em rgba(0,0,0,.5), inset 0 0 .2em rgba(0,0,0,.6); }
.tz-wall.placed .tz-book { display: none; }
.tz-wall.placed .tz-song .tz-tag { position: absolute; left: 50%; bottom: 100%; top: auto; display: block; margin: 0 0 1.2em; transform: translateX(-50%); font-size: var(--tagpx, 1vh); }
.tz-wall.placed .tz-disc { animation: tzSpinFlat 3.2s linear infinite; box-shadow: 0 0 .6em rgba(0,0,0,.6); }
@keyframes tzSpinFlat { from { transform: rotateX(74deg) rotate(0deg); } to { transform: rotateX(74deg) rotate(360deg); } }
.tz-spines { position: absolute; left: 0; top: 0; display: none; align-items: flex-end; gap: 1.5%; padding-left: 0; box-sizing: border-box; transform-origin: 0 0; }
.tz-wall.placed .tz-spines.on { display: flex; animation: tzFade 2.6s ease both; }
.tz-spines i:first-child { margin-left: 4%; }
.tz-spines i { display: block; flex: none; width: 8%; border-radius: 1px; box-shadow: inset -.15em 0 .3em rgba(0,0,0,.35), inset .1em 0 0 rgba(255,255,255,.12), 0 0 .4em rgba(0,0,0,.35); }
.tz-spines i.title { width: 14%; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.tz-spines i.title span { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-height: 88%; color: #f4ead8; font: 400 1em/1 var(--serif); letter-spacing: .04em; }

/* in the 3D home, time of day is real (the window view and the room's light), never an overlay */
body.tz-room .tz-time, body.tz-room .tz-glow { display: none !important; }
/* ---------- wall: tastes inside the photo (no floating cards) ---------- */
.tz-wall .tz-item, .tz-spines { display: none !important; }
.tz-fxl { position: absolute; inset: 0; }
.tz-wall:not(.placed) .tz-fxl, .tz-wall:not(.placed) .tz-np { display: none; }
.tz-fx { position: absolute; left: 0; top: 0; transform-origin: 0 0; visibility: hidden; opacity: 0; }
.tz-fx.has.in, .tz-fx.has.done { visibility: visible; opacity: 1; }
.tz-fx > .tone { position: absolute; inset: 0; filter: blur(.3px) saturate(.9) contrast(.96); }
.tz-fx .warp { position: absolute; inset: 0; }
.tz-fx .pic { position: absolute; inset: 0; background: #2a2420 center/cover no-repeat; }
.tz-fx .holo, .tz-fx .light, .tz-fx .grain { position: absolute; inset: 0; pointer-events: none; }
/* lit like the room: darker away from the windows and towards the floor, a thin inner shadow, film grain */
.tz-fx .light { mix-blend-mode: multiply; background: linear-gradient(var(--ldir, to left), rgba(255,250,240,0) 35%, rgba(60,42,30,.32)), linear-gradient(180deg, rgba(255,250,240,0) 55%, rgba(40,30,25,.22));
  box-shadow: inset 0 0 .5em rgba(0,0,0,.45), inset 0 0 .08em rgba(0,0,0,.6); }
.tz-fx .grain { opacity: .16; mix-blend-mode: overlay; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23g)'/%3E%3C/svg%3E"); background-size: 60px 60px; }
.tz-fx::after { content: ""; position: absolute; left: -8%; right: -8%; bottom: -5%; height: 9%; border-radius: 50%; background: radial-gradient(closest-side, rgba(0,0,0,.55), rgba(0,0,0,0)); filter: blur(2px); } /* contact shadow */
.tz-fx-art::after { display: none; }
.tz-fx-film, .tz-fx-sleeve, .tz-fx-cover { box-shadow: .25em .5em 1em rgba(0,0,0,.4); }
.tz-fx-art { box-shadow: inset 0 0 0 0 transparent; }
.tz-fx-film .warp { background: #17120e; padding: 7%; box-sizing: border-box; box-shadow: inset 0 0 0 .08em rgba(255,255,255,.18); }
.tz-fx-film .warp > .pic { inset: 7%; }
.tz-fx-cover .pic { box-shadow: inset .35em 0 .3em -.2em rgba(0,0,0,.45), inset .1em 0 0 rgba(255,255,255,.2); } /* the spine edge */
.tz-fx-sleeve .light { background: linear-gradient(var(--ldir, to left), rgba(255,250,240,0) 35%, rgba(60,42,30,.32)), linear-gradient(125deg, rgba(255,255,255,0) 40%, rgba(255,255,255,.12) 50%, rgba(255,255,255,0) 60%); }
.tz-fx-spines .pic { background: none; display: flex; align-items: flex-end; gap: 6%; }
.tz-fx-spines .pic i { flex: 1; border-radius: 1px; box-shadow: inset -.25em 0 .3em rgba(0,0,0,.4), inset .12em 0 0 rgba(255,255,255,.15); }
.tz-fx-spines .light { box-shadow: none; }
.tz-fx-label::after, .tz-fx-label .light, .tz-fx-label .grain { display: none; }
.tz-fx-label .pic { background: none; }
.tz-fx-label .disc { position: absolute; inset: 0; border-radius: 50%; background: repeating-radial-gradient(circle, #0c0c0e 0 1px, #1d1d22 1.5px 2px); box-shadow: 0 0 .6em rgba(0,0,0,.6); animation: tzSpinFlat 3.2s linear infinite; }
.tz-fx-label .disc i { position: absolute; inset: 30%; border-radius: 50%; background: #c9a383 center/cover no-repeat; box-shadow: 0 0 0 .25em #111; }
.tz-fx-label .disc i::after { content: ""; position: absolute; left: 50%; top: 50%; width: 8%; height: 8%; margin: -4%; border-radius: 50%; background: #0c0c0e; }
.tz-fx .pic.typo { display: flex; flex-direction: column; justify-content: flex-end; padding: 8%; box-sizing: border-box; background: linear-gradient(160deg, #3a3029, #1d1916); color: #f4ead8; }
.tz-fx .pic.typo b { font: 400 2.2em/.95 var(--serif); overflow-wrap: anywhere; }
.tz-fx .pic.typo small { margin-top: .5em; font: 600 .7em/1 var(--sans); letter-spacing: .15em; text-transform: uppercase; opacity: .75; }
/* a colour field in Rothko's manner (his canvases are not free to show) */
.tz-fx .pic.rothko { background: #7c1d1e; overflow: hidden; }
.tz-fx .pic.rothko::before, .tz-fx .pic.rothko::after { content: ""; position: absolute; left: 9%; right: 9%; border-radius: .3em; filter: blur(.35em); }
.tz-fx .pic.rothko::before { top: 7%; height: 50%; background: linear-gradient(180deg, #e8812f, #d9662a); }
.tz-fx .pic.rothko::after { top: 62%; bottom: 7%; background: linear-gradient(180deg, #b02a22, #9a2320); }
/* hologram arrival: the image wavers in through turbulence, an iridescent sweep and a glow, then settles */
.tz-fx .holo { opacity: 0; mix-blend-mode: screen;
  background: linear-gradient(115deg, rgba(120,220,255,0) 10%, rgba(120,220,255,.85) 32%, rgba(255,150,230,.85) 50%, rgba(255,240,160,.8) 68%, rgba(255,240,160,0) 90%),
    repeating-linear-gradient(0deg, rgba(255,255,255,.22) 0 1px, rgba(255,255,255,0) 1px 3px);
  background-size: 260% 100%, 100% 100%; }
.tz-fx.in .holo { animation: tzHolo 1.8s ease-out both; }
.tz-fx.in .pic { animation: tzMaterial 1.8s ease-out both; }
.tz-fx.in { animation: tzGlow 2.2s ease-out both; }
@keyframes tzHolo { 0% { opacity: .9; background-position: 120% 0, 0 0; } 60% { opacity: .75; } 100% { opacity: 0; background-position: -40% 0, 0 -2em; } }
@keyframes tzMaterial { 0% { opacity: 0; filter: brightness(2.4) saturate(0) hue-rotate(160deg); } 25% { opacity: .55; filter: brightness(1.9) saturate(.4) hue-rotate(90deg); } 70% { opacity: .95; filter: brightness(1.15) saturate(.9) hue-rotate(0deg); } 100% { opacity: 1; filter: none; } }
@keyframes tzGlow { 0% { opacity: 0; filter: drop-shadow(0 0 .8em rgba(150,220,255,.95)) drop-shadow(0 0 1.6em rgba(255,160,230,.7)); } 15% { opacity: 1; } 70% { filter: drop-shadow(0 0 .5em rgba(150,220,255,.6)) drop-shadow(0 0 1em rgba(255,160,230,.4)); } 100% { opacity: 1; filter: drop-shadow(0 0 0 rgba(150,220,255,0)) drop-shadow(0 0 0 rgba(255,160,230,0)); } }
/* New York is a night photo: everything placed in it sits in that light */
body.tz-c-ny .tz-fx > .tone { filter: blur(.3px) brightness(.72) saturate(.85); }
.tz-np { position: absolute; transform: translate(-50%, -100%); white-space: nowrap; padding: .5em 1.2em; border-radius: 99em; background: rgba(20,20,26,.42); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  color: #fff; font: italic 400 1.5em/1.2 var(--serif); opacity: 0; transition: opacity 1.6s ease 1.2s; }
.tz-np small { display: block; font: 600 .5em/1.4 var(--sans); letter-spacing: .24em; text-transform: uppercase; font-style: normal; opacity: .75; }
.tz-np.on { opacity: .9; }
`;
document.head.append(css);

/* ---------- finding the real things: covers, posters, paintings ---------- */
const getJSON = async (url) => { const c = new AbortController(); const timer = setTimeout(() => c.abort(), 4500); try { return await (await fetch(url, { signal: c.signal })).json(); } finally { clearTimeout(timer); } };
const big = u => (u || '').replace(/\/\d+x\d+bb\./, '/600x600bb.');
// quick picks go straight to one famous painting; if its image cannot be fetched, Rothko falls back to a colour field painted in CSS
const ART_PAGES = {
  'mark rothko': { page: 'No. 61 (Rust and Blue)', title: 'No. 61 (Rust and Blue)', by: 'Mark Rothko', gen: 'rothko' },
  'claude monet': { page: 'Woman with a Parasol – Madame Monet and Her Son', title: 'Woman with a Parasol', by: 'Claude Monet' },
  'hokusai': { page: 'The Great Wave off Kanagawa', title: 'The Great Wave off Kanagawa', by: 'Hokusai' },
  "georgia o'keeffe": { page: 'Black Iris (painting)', title: 'Black Iris', by: "Georgia O'Keeffe" },
};
const WIKI = 'https://en.wikipedia.org/w/api.php?format=json&origin=*&action=query&prop=pageimages&piprop=thumbnail&pithumbsize=1200&pilicense=any&redirects=1&';
const lookup = {
  async film(q) { // the poster from the film's Wikipedia page (iTunes film search returns nothing here), iTunes as a second try
    const pages = Object.values((await getJSON(WIKI + 'titles=' + encodeURIComponent(q + ' (film)|' + q))).query?.pages ?? {}).filter(p => p.thumbnail?.source);
    const p = pages.find(p => /\(film\)/.test(p.title)) || pages[0];
    if (p) return { title: p.title.replace(/\s*\(film\)$/, ''), art: p.thumbnail.source };
    const r = (await getJSON('https://itunes.apple.com/search?media=movie&limit=1&term=' + encodeURIComponent(q))).results?.[0]; return r ? { title: r.trackName, art: big(r.artworkUrl100) } : {};
  },
  async song(q) { const r = (await getJSON('https://itunes.apple.com/search?media=music&entity=song&limit=1&term=' + encodeURIComponent(q))).results?.[0]; return r ? { title: r.trackName, by: r.artistName, art: big(r.artworkUrl100), preview: r.previewUrl } : {}; },
  async book(q) { const r = (await getJSON('https://openlibrary.org/search.json?limit=1&fields=title,author_name,cover_i&q=' + encodeURIComponent(q))).docs?.[0]; return r ? { title: r.title, by: r.author_name?.[0], art: r.cover_i ? `https://covers.openlibrary.org/b/id/${r.cover_i}-L.jpg` : '' } : {}; },
  async art(q) {
    const key = q.toLowerCase().replace(/[’‘]/g, "'").trim(), cur = ART_PAGES[key] || Object.entries(ART_PAGES).find(([k]) => key.includes(k.split(' ').pop()))?.[1];
    if (cur) {
      let p; try { p = Object.values((await getJSON(WIKI + 'titles=' + encodeURIComponent(cur.page))).query?.pages ?? {})[0]; } catch {}
      if (p?.thumbnail?.source) return { title: cur.title, by: cur.by, art: p.thumbnail.source };
      if (cur.gen) return { title: 'Colour field', by: 'after ' + cur.by, art: 'gen:' + cur.gen };
    }
    // anything else: the first painting page with a free image, else the artist's own page
    const pages = Object.values((await getJSON(WIKI + 'generator=search&gsrlimit=6&gsrsearch=' + encodeURIComponent(q + ' painting'))).query?.pages ?? {}).sort((a, b) => a.index - b.index).filter(p => p.thumbnail?.source);
    const best = pages.find(p => p.title.toLowerCase() !== key && !/^list of|museum/i.test(p.title)) || pages[0];
    return best ? { title: best.title.replace(/\s*\(.*\)$/, ''), by: q, art: best.thumbnail.source } : {};
  },
  async word() { return {}; },
};

const sig = s => JSON.stringify([s.tastes ?? null, s.selections, s.custom, s.phase, s.dreamCity ?? null, s.story ?? null]);
const pick = (s, key) => s.custom?.[key] || option(key, s.selections?.[key])?.label || '';

if ((page === 'wall' && !previewFrame?.matches('.preview-wall'))
  || (page === 'panel' && previewFrame?.matches('.preview-panel'))) {
  const audio = new Audio(); audio.loop = true; window.tzAudio = audio;
  const playTurntable = createTurntablePlayer(audio, document);
  sub(s => {
    audio.volume = s.story?.movie ? .12 : .5;
    playTurntable(turntablePreview(s));
  });
}

/* ---------- wall: objects appear with a shimmer ---------- */
if (page === 'wall') {
  const root = el('div', 'tz tz-wall');
  const film = el('div', 'tz-item tz-film'), song = el('div', 'tz-item tz-song'), book = el('div', 'tz-item tz-book'), word = el('div', 'tz-word');
  root.append(film, song, book, word);
  document.body.append(root);
  const shown = {};
  const frame = (host, t, eyebrow) => {
    const f = el('div', 'tz-frame'); f.append(el('small', '', eyebrow), el('h3', '', t.title || t.q));
    if (t.art) { const img = new Image(); img.onload = () => { f.style.backgroundImage = `url("${t.art}")`; f.classList.add('art'); }; img.src = t.art; }
    host.replaceChildren(f);
  };
  const show = (host, key, t, build) => {
    const k = t ? JSON.stringify(t) : '';
    if (shown[key] === k) return; shown[key] = k;
    host.classList.remove('on'); if (!t) { host.replaceChildren(); return; }
    build(); void host.offsetWidth; host.classList.add('on');
  };
  sub(s => {
    const t = s.tastes ?? {};
    show(film, 'film', t.film, () => frame(film, t.film, 'A film I love'));
    show(book, 'book', t.book, () => frame(book, t.book, t.book.by || 'A book I keep close'));
    show(song, 'song', t.song, () => {
      const tag = el('div', 'tz-tag'); tag.append(el('small'), el('b', '', [t.song.title || t.song.q, t.song.by].filter(Boolean).join(' · ')));
      const disc = el('div', 'tz-disc'), lab = el('i'); if (t.song.art) lab.style.backgroundImage = `url("${t.song.art}")`; disc.append(lab);
      song.replaceChildren(tag, disc);
    });
    const songCaption = turntablePreview(s) ? 'Now playing' : 'Selected song';
    const tag = song.querySelector('small');
    if (tag && tag.textContent !== songCaption) tag.textContent = songCaption;
    const w = t.word?.q || '';
    if (shown.word !== w) { shown.word = w; word.classList.remove('on'); if (w) { word.replaceChildren(document.createTextNode(w.charAt(0).toUpperCase() + w.slice(1) + '.'), el('small', '', 'This life is yours')); void word.offsetWidth; word.classList.add('on'); } }
  });
}

/* ---------- wall: time of day and the morning routine ---------- */
if (page === 'wall') {
  const tint = el('div', 'tz-time'), glow = el('div', 'tz-glow'), rt = el('div', 'tz tz-routine');
  const cap = el('div', 'tz-rcap'), cup = el('div', 'tz-cup');
  rt.append(el('div', 'tz-curtain l'), el('div', 'tz-curtain r'), el('div', 'tz-sleep'), cap, cup);
  document.body.append(tint, glow, rt);
  const DRINK = { coffee: '#4a2c1a', matcha: '#8fae4b', tea: '#b5651d', water: '#cfe6f2' };
  const say = (text, sub) => { cap.classList.remove('on'); setTimeout(() => { cap.replaceChildren(document.createTextNode(text), ...(sub ? [el('small', '', sub)] : [])); cap.classList.add('on'); }, 500); };
  let lastTime, lastStep;
  // warm lamp glows at night, placed on the lamps of each living-room photo (% of the wall)
  const LAMPS = {
    paris: [[60, 55, 16], [48, 64, 12]], tokyo: [[64, 58, 16], [53, 6, 18]], amalfi: [[74, 50, 15], [27, 52, 12]], ny: [[50, 60, 18]],
  };
  const lampCss = c => (LAMPS[c] || [[30, 62, 22], [68, 58, 26]]).map(([x, y, r]) => `radial-gradient(${r}vh ${r * 1.15}vh at ${x}% ${y}%, rgba(255,190,110,.6), transparent 70%)`).join(', ');
  const wallCity = s => { const t = (s.custom?.city || option('city', s.selections?.city)?.label || '').toLowerCase();
    return /paris|france/.test(t) ? 'paris' : /new york|nyc|manhattan/.test(t) ? 'ny' : /tokyo|japan/.test(t) ? 'tokyo' : /amalfi|positano|italy/.test(t) ? 'amalfi' : ''; };
  let lastCity;
  sub(s => {
    const time = s.timeOfDay === 'sunset' ? 'afternoon' : (s.timeOfDay || ''), wc = wallCity(s);
    if (wc !== lastCity) {
      if (lastCity) document.body.classList.remove('tz-c-' + lastCity);
      if (wc) document.body.classList.add('tz-c-' + wc);
      lastCity = wc; glow.style.setProperty('--lamps', lampCss(wc));
    }
    if (time !== lastTime) {
      if (lastTime) document.body.classList.remove('tz-t-' + lastTime);
      if (time) document.body.classList.add('tz-t-' + time);
      lastTime = time; tint.className = 'tz-time ' + time; glow.className = 'tz-glow ' + time;
      const L = window.dreamLights; // optional hook from wall.js: real 3D light change
      const look = { morning: [1.3, 1.8, 2.3], day: [1.3, 2.7, 2.1], afternoon: [1.05, 2, 1.8], night: [.6, .4, .9] }[time] || [1.22, 2.5, 2];
      if (L) { [L.renderer.toneMappingExposure, L.sun.intensity, L.hemi.intensity] = look; }
    }
    const r = s.routine ?? {}; const key = JSON.stringify(r);
    if (key === lastStep) return; lastStep = key;
    const step = r.step || 0;
    rt.classList.toggle('asleep', step === 1);
    rt.classList.toggle('closed', step === 1 || step === 2);
    rt.classList.toggle('open', step >= 3);
    cup.classList.toggle('on', step === 5);
    const city = (s.custom?.city || option('city', s.selections?.city)?.label || 'your city');
    if (step === 1) say('Good morning.', 'You wake up in ' + city);
    else if (step === 2) say(s.tastes?.song ? 'Your song is playing.' : 'The room is quiet.', s.tastes?.song ? [s.tastes.song.title || s.tastes.song.q, s.tastes.song.by].filter(Boolean).join(' · ') : '');
    else if (step === 3) say('The curtains open.', city + ' is waiting');
    else if (step === 4) cap.classList.remove('on'); // Aura asks this one in her capsule, with the drinks as cards
    else if (step === 5) { cup.style.setProperty('--drink', DRINK[r.drink] || DRINK.coffee); say('Your ' + (r.drink || 'coffee') + ' is ready.', 'Take your time'); }
    else if (step === 6) say('The day is yours.', 'Look around your home');
    else cap.classList.remove('on');
  });
}

/* ---------- wall: white void, Aura in the centre, her question ---------- */
if (page === 'wall') {
  const voidEl = el('div', 'tz tz-void');
  voidEl.append(...['b1', 'b2', 'b3', 'b4'].map(b => el('div', 'blob ' + b)), el('div', 'floor'), el('div', 'horizon'), el('div', 'mirror'));
  const presence = el('div', 'tz tz-presence'), ring = el('canvas'), core = el('div', 'tz-core');
  presence.append(ring, core);
  const shimmer = el('div', 'tz tz-shimmer');
  const cap = el('div', 'tz tz-aura-cap');
  document.body.append(voidEl, presence, cap, shimmer);

  // The owner's 3D void (void.html: glass tile wall, Aura orb, frequency ring, glass capsule) as a transparent frame
  // above the scene images and below the taste objects, captions and tint. The CSS void above stays as the fallback
  // if the frame does not say "void-ready" within 4 seconds.
  const vframe = el('iframe', 'tz-vframe'); vframe.src = './void.html?v=final7'; vframe.title = ''; vframe.setAttribute('aria-hidden', 'true'); vframe.tabIndex = -1;
  document.body.append(vframe);
  let frameOn = false, frameSent = { text: null, open: null, ans: null, q: null };
  const toFrame = msg => { try { vframe.contentWindow?.postMessage(msg, '*'); } catch {} };
  const frameTimer = setTimeout(() => { if (!frameOn) vframe.remove(); }, 4000);
  addEventListener('message', e => {
    if (e.source !== vframe.contentWindow || e.data?.type !== 'void-ready' || frameOn || !vframe.isConnected) return;
    clearTimeout(frameTimer); frameOn = true; document.body.classList.add('tz-frame-on');
    frameSent = { text: null, open: null, ans: frameSent.ans, q: null };
    if (lastState) render(lastState);
  });

  // frequency ring: 96 radial bars, flat at rest, dancing while Aura speaks
  const BARS = 96, ctx = ring.getContext('2d');
  let speakUntil = 0, energy = 0;
  const draw = now => {
    const size = Math.round(ring.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (size && ring.width !== size) { ring.width = ring.height = size; }
    const W = ring.width; ctx.clearRect(0, 0, W, W);
    const target = now < speakUntil ? 1 : 0;
    energy += (target - energy) * (target ? .08 : .04);
    const cx = W / 2, r0 = W * .3, t = now / 1000;
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, W * .0055);
    ctx.strokeStyle = presence.classList.contains('corner') ? 'rgba(255,255,255,.85)' : '#9aa1b8';
    for (let i = 0; i < BARS; i++) {
      const a = (i / BARS) * Math.PI * 2;
      const wave = .5 + .5 * Math.sin(a * 3 + t * 5.1) * Math.sin(a * 5 - t * 3.3) + .25 * Math.sin(a * 11 + t * 8.7);
      const len = W * (.012 + .002 * Math.sin(a * 2 + t) + energy * .12 * Math.max(.08, Math.min(1, wave)));
      const c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(cx + c * r0, cx + s * r0); ctx.lineTo(cx + c * (r0 + len), cx + s * (r0 + len)); ctx.stroke();
    }
    presence.classList.toggle('speaking', energy > .3);
    syncRoot();
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);

  // ---------- city images ----------
  // Street (optional) while choosing; on reveal an interior strip: bedroom | living room | kitchen.
  // Files: assets/dream/<city>-street.jpg, <city>-left.jpg, <city>-home.jpg, <city>-right.jpg. Missing files are skipped.
  const CITIES = { paris: 'Paris.', ny: 'New York.', tokyo: 'Tokyo.', amalfi: 'Amalfi.' };
  // Where the taste objects sit on each living-room image, in % of that image (x of width, y of height).
  // film and book: corners [top-left, top-right, bottom-right, bottom-left]; song: turntable platter centre and width.
  // art: the big empty canvas; film: a framed poster leaning on a console or the floor; sleeve: the album leaning by the turntable;
  // song: the turntable platter (centre + width, the label spins there); cover: a book standing face-out; spines: books beside it.
  const SLOTS = {
    ny: {
      art: [[3.8, 23.3], [17.4, 33.0], [17.4, 68.8], [3.8, 74.0]],
      film: [[32.6, 59.2], [36.4, 59.2], [36.6, 83.2], [32.4, 83.2]],   // leaning on the floor against the pillar
      sleeve: [[51.8, 63.5], [53.8, 63.5], [53.8, 71.6], [51.8, 71.6]],
      song: { x: 47.5, y: 68.5, d: 2.0 },
      cover: [[81.0, 45.4], [82.6, 45.4], [82.6, 55.1], [81.0, 55.1]],
      spines: [[82.8, 46.3], [84.3, 46.3], [84.3, 55.1], [82.8, 55.1]],
    },
    paris: {
      art: [[9.6, 10.7], [17.2, 19.2], [17.2, 52.9], [9.6, 54.6]],
      film: [[43.0, 50.2], [45.6, 50.2], [45.8, 66.6], [42.8, 66.6]],   // left end of the console
      sleeve: [[52.0, 56.8], [54.3, 56.8], [54.3, 65.2], [52.0, 65.2]], // the dark sleeve leaning right of the turntable
      song: { x: 49.7, y: 64.3, d: 1.8 },
      cover: [[85.2, 38.2], [87.2, 38.0], [87.25, 50.0], [85.2, 50.1]], // face-out on the middle shelf
      spines: [[83.95, 40.5], [85.1, 40.5], [85.1, 50.0], [83.95, 50.0]],
    },
    tokyo: {
      art: [[6.1, 6.9], [20.0, 20.1], [20.0, 61.6], [6.1, 68.4]],
      film: [[36.1, 47.8], [39.1, 47.8], [39.3, 66.9], [35.9, 66.9]],   // leaning on the credenza against the window
      sleeve: [[48.0, 57.6], [50.3, 57.6], [50.3, 66.8], [48.0, 66.8]],
      song: { x: 44.9, y: 64.6, d: 2.4 },
      cover: [[82.4, 46.0], [84.7, 46.5], [84.7, 60.4], [82.4, 59.7]],  // empty shelf, left column
      spines: [[84.9, 47.4], [86.9, 47.9], [86.9, 61.1], [84.9, 60.5]],
    },
    amalfi: {
      art: [[13.2, 11.2], [20.1, 16.2], [20.1, 46.4], [13.2, 47.6]],   // inside the empty gold frame
      film: [[61.0, 20.0], [65.0, 20.3], [65.0, 44.0], [61.0, 44.0]],   // hung on the bare wall right of the doors
      sleeve: [[83.45, 48.4], [86.75, 48.8], [86.35, 66.6], [83.3, 65.9]], // the record already leaning on the console
      song: { x: 79.2, y: 60.6, d: 2.2 },
      cover: [[81.9, 55.9], [83.2, 56.0], [83.2, 63.9], [81.9, 63.8]],
      spines: [[81.1, 56.8], [81.8, 56.8], [81.8, 63.8], [81.1, 63.8]],
    },
  };
  const PANELS = ['left', 'home', 'right'];
  // Optional crop per image, in % of the image: [top, right, bottom, left]. Keeps baked-in marks off the wall.
  // (Every view is also zoomed from its left edge, which keeps the bottom-right sparkle out of frame.)
  const CROP = {
    'ny-home': [0, 4, 0, 0],       // second sparkle sits further in
    'paris-home': [0, 3, 0, 0],    // regenerated centres: sparkle at 93-95% x would peek past the 1.06 zoom
    'tokyo-home': [0, 3, 0, 0],
    'amalfi-home': [0, 3, 0, 0],
    'ny-right': [24, 0, 24, 50.8], // two shots side by side: island + Empire State half only
    'paris-right': [48.5, 0, 20.5, 69.2], // composite: coffee counter shot only
    'tokyo-left': [13, 0, 0, 6.5], // "LEFT" label, top left
    'tokyo-right': [13, 0, 0, 6.5],
  };
  const loaded = {};
  const push = el('div', 'tz tz-push'), strip = el('div', 'tz-strip'); push.append(strip);
  document.body.prepend(push);
  const groups = {}, streets = {};
  for (const c of Object.keys(CITIES)) {
    const g = el('div', 'tz-panels'); strip.append(g); groups[c] = g;
    for (const p of PANELS) {
      const img = el('img', 'p-' + p); img.alt = ''; img.decoding = 'async';
      img.onload = () => { loaded[c + '-' + p] = img; if (lastState) render(lastState); };
      img.onerror = () => img.remove();
      if (CROP[c + '-' + p]) img.style.objectViewBox = `inset(${CROP[c + '-' + p].map(v => v + '%').join(' ')})`;
      img.src = `./assets/dream/${c}-${p}.jpg`; g.append(img);
    }
    const st = el('img', 'tz-scene street'); st.alt = ''; st.decoding = 'async';
    st.onload = () => { loaded[c + '-street'] = st; if (lastState) render(lastState); };
    st.onerror = () => st.remove();
    st.src = `./assets/dream/${c}-street.jpg`; document.body.prepend(st); streets[c] = st;
  }
  const cityCap = el('div', 'tz tz-city'); document.body.append(cityCap);

  // ---------- tastes become the real things in the room ----------
  // Each slot is a 4-corner quad on the centre photo; the image is warped onto it (matrix3d), lit like the room, grained,
  // and arrives as a wavering hologram (SVG turbulence + displacement, iridescent sweep, glow) before it settles.
  const wallRoot = document.querySelector('.tz-wall');
  const fxLayer = el('div', 'tz-fxl'); wallRoot?.append(fxLayer);
  const np = el('div', 'tz-np'); wallRoot?.append(np); // a small "Now playing" tag over the turntable
  const svgNS = 'http://www.w3.org/2000/svg', mk = (tag, attrs) => { const n = document.createElementNS(svgNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const defs = mk('svg', { width: 0, height: 0, 'aria-hidden': 'true' }); defs.style.position = 'absolute'; document.body.append(defs);
  const SLOT_KIND = { art: 'art', film: 'film', sleeve: 'song', label: 'song', cover: 'book', spines: 'book' };
  const FX = {};
  Object.keys(SLOT_KIND).forEach((k, i) => {
    const f = mk('filter', { id: 'tzHolo-' + k, x: '-25%', y: '-25%', width: '150%', height: '150%', 'color-interpolation-filters': 'sRGB' });
    const turb = mk('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.015 0.1', numOctaves: 2, seed: 3 + i * 7, result: 'n' });
    const disp = mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 0, xChannelSelector: 'R', yChannelSelector: 'G' });
    f.append(turb, disp); defs.append(f);
    const node = el('div', 'tz-fx tz-fx-' + k), tone = el('div', 'tone'), warp = el('div', 'warp'), pic = el('div', 'pic');
    warp.style.filter = `url(#tzHolo-${k})`; warp.append(pic, el('i', 'holo')); tone.append(warp);
    node.append(tone, el('i', 'light'), el('i', 'grain'));
    fxLayer.append(node);
    FX[k] = { node, pic, turb, disp, key: '', ready: '', played: '', size: 60, raf: 0 };
  });
  const arrive = k => {
    const f = FX[k], n = f.node;
    n.classList.remove('in', 'done'); void n.offsetWidth; n.classList.add('in');
    const t0 = performance.now(), dur = 1800, amp = Math.max(10, f.size * .32);
    cancelAnimationFrame(f.raf);
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 2.4);
      f.disp.setAttribute('scale', (amp * (1 - e)).toFixed(2));
      f.turb.setAttribute('baseFrequency', `${(.012 + .006 * Math.sin(now / 160)).toFixed(4)} ${(.09 + .05 * Math.sin(now / 110)).toFixed(4)}`);
      if (p < 1) f.raf = requestAnimationFrame(tick);
      else { f.disp.setAttribute('scale', 0); n.classList.remove('in'); n.classList.add('done'); }
    };
    f.raf = requestAnimationFrame(tick);
  };
  window.tzArrive = arrive; // replay an arrival from the console: tzArrive('art')
  const SPINE_COLORS = ['#7d5a44', '#3f5664', '#a8875a', '#5a6b4b'];
  const sample = (url, then) => { // 4 spine colours from the cover (needs CORS; falls back to a warm palette)
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 4; c.height = 6; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 4, 6);
        const d = x.getImageData(0, 0, 4, 6).data, out = [];
        for (const [px, py] of [[0, 1], [3, 4], [1, 3], [2, 5]]) { const o = (py * 4 + px) * 4; out.push(`rgb(${d[o] * .8 | 0},${d[o + 1] * .8 | 0},${d[o + 2] * .8 | 0})`); }
        then(out);
      } catch { then(SPINE_COLORS); }
    };
    im.onerror = () => then(SPINE_COLORS); im.src = url;
  };
  const typo = (pic, t) => { pic.classList.add('typo'); pic.append(el('b', '', t.title || t.q || ''), ...(t.by ? [el('small', '', t.by)] : [])); };
  const build = (k, t, done) => { // fill the slot; done() once the real image (or the typographic fallback) is ready
    const f = FX[k], pic = f.pic; pic.className = 'pic'; pic.replaceChildren(); pic.style.backgroundImage = '';
    const url = t.art || '';
    if (k === 'spines') {
      const go = cols => { [88, 96, 82, 92].forEach((h, i) => { const sp = el('i'); sp.style.height = h + '%'; sp.style.background = cols[i % cols.length]; pic.append(sp); }); done(); };
      if (url && !url.startsWith('gen:')) sample(url, go); else go(SPINE_COLORS); return;
    }
    if (k === 'label') { const disc = el('div', 'disc'), lab = el('i'); disc.append(lab); pic.append(disc); if (url) lab.style.backgroundImage = `url("${url}")`; done(); return; }
    if (url.startsWith('gen:')) { pic.classList.add(url.slice(4)); done(); return; }
    if (!url) { typo(pic, t); done(); return; }
    const im = new Image();
    im.onload = () => { pic.style.backgroundImage = `url("${url}")`; done(); };
    im.onerror = () => { typo(pic, t); done(); };
    im.src = url;
  };
  let fxVisible = false;
  const fillAll = (s, visible) => {
    fxVisible = visible;
    const t = s.tastes ?? {};
    for (const k in FX) {
      const f = FX[k], taste = t[SLOT_KIND[k]], key = taste ? JSON.stringify(taste) : '';
      if (f.key !== key) {
        f.key = key; f.ready = ''; f.node.classList.remove('has', 'in', 'done'); cancelAnimationFrame(f.raf);
        if (taste) build(k, taste, () => { if (f.key !== key) return; f.ready = key; f.node.classList.add('has'); if (fxVisible && f.played !== key) { f.played = key; arrive(k); } });
      } else if (visible && f.ready && f.played !== f.ready) { f.played = f.ready; arrive(k); }
    }
    const song = t.song, nk = song ? [song.title || song.q, song.by].filter(Boolean).join(' · ') : '';
    const caption = turntablePreview(s) ? 'Now playing' : 'Selected song';
    const key = JSON.stringify([nk, caption]);
    if (np.dataset.k !== key) { np.dataset.k = key; np.replaceChildren(el('small', '', caption), document.createTextNode(nk)); }
    np.classList.toggle('on', Boolean(nk) && FX.label.ready !== '');
  };
  const homography = (w, h, q) => {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
    const a = (x1 - x0 + g * x1) / w, b = (x3 - x0 + k * x3) / h, d = (y1 - y0 + g * y1) / w, e = (y3 - y0 + k * y3) / h;
    return `matrix3d(${a},${d},0,${g / w},${b},${e},0,${k / h},0,0,1,0,${x0},${y0},0,1)`;
  };
  let placed = false;
  const unplace = () => {
    if (!placed || !wallRoot) return; placed = false;
    wallRoot.classList.remove('placed'); wallRoot.style.transform = ''; wallRoot.style.transformOrigin = '';
  };
  const place = city => {
    const img = loaded[city + '-home'], slot = SLOTS[city];
    if (!wallRoot || !img || !slot) { unplace(); return; }
    placed = true; wallRoot.classList.add('placed'); wallRoot.style.transformOrigin = '0% 45%';
    const W = innerWidth, H = innerHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    const [ct, cr, cb, cl] = (CROP[city + '-home'] || [0, 0, 0, 0]).map(v => v / 100);
    const cw = nw * (1 - cl - cr), ch = nh * (1 - ct - cb);
    const sc = Math.max(W / cw, H / ch), ox = (W - cw * sc) / 2 - nw * cl * sc, oy = (H - ch * sc) / 2 - nh * ct * sc;
    const pt = ([x, y]) => [ox + nw * sc * x / 100, oy + nh * sc * y / 100];
    for (const k of ['art', 'film', 'sleeve', 'cover', 'spines']) {
      const n = FX[k].node, q = slot[k]?.map(pt);
      if (!q) { n.style.display = 'none'; continue; }
      const w0 = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), h0 = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
      Object.assign(n.style, { display: '', width: w0 + 'px', height: h0 + 'px', fontSize: Math.min(w0, h0 * .7) / 9 + 'px', transform: homography(w0, h0, q) });
      n.style.setProperty('--ldir', (slot[k][0][0] + slot[k][1][0]) / 2 < 50 ? 'to left' : 'to right'); // darker away from the windows
      FX[k].size = Math.min(w0, h0);
    }
    const [cx, cy] = pt([slot.song.x, slot.song.y]), D = nw * sc * slot.song.d / 100;
    Object.assign(FX.label.node.style, { width: D + 'px', height: D + 'px', transform: `translate(${cx - D / 2}px, ${cy - D / 2}px)`, fontSize: D / 22 + 'px' });
    FX.label.size = D;
    Object.assign(np.style, { left: cx + 'px', top: cy - D * 1.0 + 'px', fontSize: Math.max(7, H / 100) + 'px' });
  };
  // keep the overlays moving exactly with the image (zoom drift + pan)
  function syncRoot() {
    if (!placed || !wallRoot) return;
    wallRoot.style.transform = getComputedStyle(push).transform;
  }
  addEventListener('resize', () => { if (lastState) render(lastState); });

  const SKIP_PHOTO = new URLSearchParams(location.search).get('photo') === '0';
  const USE_ROOM = new URLSearchParams(location.search).get('mode') !== 'photo'; // the shared 3D home (js/dreamroom.js); wall.html?mode=photo brings back the flat photos
  const ESTABLISH = new URLSearchParams(location.search).get('mode') === 'teamroom'; // test only: photo for 4.5 s, then the teammate's 3D room
  let establishTimer = null;
  let lastState = null, prevState = null, view = 'void', baseline = null, explored = false, bigText = '', bigTimer, offset = 0, placedCity = null;
  const showBig = text => {
    clearTimeout(bigTimer); bigText = text; cityCap.classList.remove('on');
    setTimeout(() => { cityCap.textContent = text; void cityCap.offsetWidth; cityCap.classList.add('on'); }, 300);
    bigTimer = setTimeout(() => { cityCap.classList.remove('on'); bigText = ''; if (lastState) render(lastState); }, 4300);
  };
  const sweep = () => { shimmer.classList.remove('go'); void shimmer.offsetWidth; shimmer.classList.add('go'); };
  const ROOM_PANEL = { bedroom: 'left', living: 'home', kitchen: 'right' };
  const turnStep = (prev, s) => {
    if (!prev || prev.room !== s.room || s.yaw === prev.yaw || s.panStart === prev.panStart) return 0;
    const d = s.yaw - cameraYaw(prev, s.panStart - 4000);
    if (Math.abs(d - Math.PI / 4) < .08) return -1; // look left
    if (Math.abs(d + Math.PI / 4) < .08) return 1;  // look right
    return 0;
  };
  const pickPanel = (key, s) => {
    const has = p => Boolean(loaded[key + '-' + p]);
    const base = ROOM_PANEL[s.room] || 'home';
    if (!has(base)) return null;
    let i = PANELS.indexOf(base) + offset;
    i = Math.max(0, Math.min(2, i));
    while (!has(PANELS[i])) i += i < PANELS.indexOf(base) ? 1 : -1;
    offset = i - PANELS.indexOf(base);
    return PANELS[i];
  };

  let stopKey = '';
  function showStop(city, p, instant) {
    const k = city + '-' + p; if (k === stopKey) return;
    const prevP = stopKey.split('-')[1]; stopKey = k;
    const dir = PANELS.indexOf(p) >= PANELS.indexOf(prevP ?? 'home') ? 1 : -1; // new view enters from the side you turn to
    for (const img of groups[city]?.querySelectorAll('img') ?? []) {
      const isNew = img.classList.contains('p-' + p), wasCur = img.classList.contains('cur');
      if (isNew) {
        img.style.transition = 'none'; img.style.transform = instant ? 'none' : `translateX(${dir * 7}%)`; void img.offsetWidth;
        img.style.transition = ''; img.classList.add('cur'); img.style.transform = 'none';
      } else if (wasCur) { img.classList.remove('cur'); img.style.transform = instant ? 'none' : `translateX(${-dir * 7}%)`; }
    }
  }
  let first = true, shownText = '', shownInk, swap, spokenAura = '';
  function render(s) {
    lastState = s;
    const key = dreamRoomCity(s);
    if (prevState && prevState.room !== s.room) offset = 0;
    offset += turnStep(prevState, s);
    if (s.phase !== 'reveal') { baseline = null; explored = false; offset = s.phase === 'reveal' ? offset : 0; clearTimeout(establishTimer); establishTimer = null; }
    else if (baseline === null) baseline = JSON.stringify([s.position?.x ?? null, s.position?.z ?? null]);
    const want = s.phase === 'reveal' && key ? pickPanel(key, s) : null;
    if (s.phase === 'reveal' && !explored) {
      const moved = JSON.stringify([s.position?.x ?? null, s.position?.z ?? null]) !== baseline && s.position;
      if (moved || (key && loaded[key + '-home'] && !want)) explored = true;
    }
    prevState = s;
    let next;
    if (s.phase === 'attract') next = 'void';
    else if (s.phase === 'choose') next = key && loaded[key + '-street'] ? 'street' : 'void';
    else if (USE_ROOM && key && window.dreamRoom?.has(key)) next = 'room'; // the shared 3D home, themed for this city
    else next = key && loaded[key + '-home'] && !explored && !SKIP_PHOTO ? 'home' : '3d';
    // the photo is the establishing shot only: about 4.5 s, then the shimmer hands over to the walkable 3D room
    if (next === 'home' && !establishTimer && !DEMO && ESTABLISH) establishTimer = setTimeout(() => { explored = true; sweep(); if (lastState) render(lastState); }, 4500);
    if (next !== view || first) {
      const prev = view; view = next;
      if (!first && ((prev === 'void' && next !== 'void') || (next === 'home' && prev !== 'home'))) sweep();
      if (!first && next === 'street') showBig(CITIES[key]);
      if (!first && next === 'home') showBig('Welcome home.');
      if (next === 'void') { clearTimeout(bigTimer); bigText = ''; cityCap.classList.remove('on'); }
    }
    for (const c in streets) streets[c].classList.toggle('on', view === 'street' && key === c);
    for (const c in groups) groups[c].classList.toggle('on', view === 'home' && key === c);
    push.classList.toggle('on', view === 'home'); push.classList.toggle('out', view === '3d' || view === 'room');
    if (view === 'room') window.dreamRoom.show(key); else window.dreamRoom?.hide();
    document.body.classList.toggle('tz-room', view === 'room');
    if (view === 'home') {
      const p = want || 'home';
      showStop(key, p, placedCity !== key || first);
      place(key); placedCity = key; fillAll(s, p === 'home');
      if (wallRoot) wallRoot.style.opacity = p === 'home' ? '' : '0'; // taste objects live on the centre view only
      syncRoot();
    } else { if (placed) unplace(); if (wallRoot) wallRoot.style.opacity = view === 'room' ? '0' : ''; placedCity = null; fxVisible = false; }
    first = false;
    const inVoid = view === 'void';
    voidEl.classList.toggle('gone', !inVoid); presence.classList.toggle('corner', !inVoid);
    { // drive the 3D void frame
      const auraLine = typeof s.aura === 'string' ? s.aura : '';
      const line = auraLine || (s.phase === 'attract' ? 'Enjoy Christmas in Your Dream City.' : '');
      const ans = JSON.stringify([s.selections ?? null, s.custom ?? null, s.tastes ?? null]);
      document.body.classList.toggle('tz-in-void', inVoid);
      if (frameOn) {
        if (frameSent.open !== !inVoid) { toFrame({ type: inVoid ? 'reset' : 'dissolve', instant: frameSent.open === null }); frameSent.open = !inVoid; }
        if (frameSent.text !== line) { toFrame({ type: 'aura', text: line }); frameSent.text = line; }
        const question = s.phase === 'attract' ? null : s.auraQ;
        const { options = [], chosen = null, kind } = question || {}, qk = JSON.stringify([options, chosen, kind]);
        if (frameSent.q !== qk) { toFrame({ type: 'opts', options, chosen, kind }); frameSent.q = qk; }
        if (frameSent.ans !== null && frameSent.ans !== ans && s.phase !== 'attract') toFrame({ type: 'pulse' });
      }
      frameSent.ans = ans;
    }
    const aura = typeof s.aura === 'string' ? s.aura : '';
    let text = aura || (s.phase === 'attract' ? 'Enjoy Christmas in Your Dream City.' : '');
    if (bigText && text === bigText) text = '';
    if (aura !== spokenAura) { spokenAura = aura; if (aura) speakUntil = performance.now() + aura.length * 65; }
    if (text === shownText && inVoid === shownInk) return;
    shownText = text; shownInk = inVoid; clearTimeout(swap);
    const wasOn = cap.classList.contains('on'); cap.classList.remove('on');
    if (!text) return;
    swap = setTimeout(() => { cap.textContent = text; cap.classList.toggle('ink', inVoid); void cap.offsetWidth; cap.classList.add('on'); }, wasOn ? 600 : 0);
  }
  sub(render);
}

/* ---------- panel: Aura's conversation is the main screen; the wall shows her question, the panel only the answers ---------- */
if (page === 'panel') {
  const opts = labels => labels.map(l => ({ id: l.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label: l }));
  const fromPrompt = key => prompts.find(p => p.key === key).options.map(o => ({ id: o.id, label: o.label }));
  // the one order of the journey, shared by wall and panel
  const CITY = [{ id: 'paris', label: 'Paris' }, { id: 'ny', label: 'New York' }, { id: 'tokyo', label: 'Tokyo' }, { id: 'amalfi', label: 'Amalfi' }];
  const STEPS = [
    { kind: 'city', ask: auraLines.city, options: CITY },
    { kind: 'reveal' },
    // time of day removed: the home is always at night
    { kind: 'film', ask: 'A film you love?', options: opts(['Amélie', 'Lost in Translation', 'Before Sunrise', 'La La Land']) },
    { kind: 'song', ask: auraLines.song, options: opts(['All I Want for Christmas Is You', 'Last Christmas', 'White Christmas', 'The Christmas Song']) },
    { kind: 'book', ask: 'A book you keep close?', options: opts(['The Little Prince', 'Norwegian Wood', 'Demian', 'The Great Gatsby']) },
    { kind: 'art', ask: auraLines.art, options: opts(['Mark Rothko', 'Claude Monet', 'Hokusai', "Georgia O'Keeffe"]) },
    { kind: 'word', ask: 'One word for this life?', options: opts(['Calm', 'Free', 'Radiant', 'Home']) },
  ];
  const DRINKS = [{ id: 'coffee', label: 'Coffee' }, { id: 'matcha', label: 'Matcha' }, { id: 'tea', label: 'Tea' }, { id: 'water', label: 'Water' }];
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };

  const pcss = el('style');
  pcss.textContent = `
/* The teammate's question UI stays in the page but is hidden while Aura leads (remove the body class to bring it back). */
body.tz-aura-panel .panel-content > :not(.tz-area) { display: none !important; }
body.tz-aura-panel .panel-content { display: grid; place-items: center; }
body.tz-aura-panel .masthead > div:first-child { visibility: hidden; } /* brand text: not part of the control panel */
.tz-area { width: min(100%, 70em); display: grid; justify-items: center; gap: 1.4vh; text-align: center; }
.tz-cap { margin: 0; min-height: 1.2em; color: var(--quiet, #8b8174); font: italic 400 1.15em/1.25 var(--serif); }
.tz-answers { width: 100%; display: grid; grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr)); gap: 1.2vw; }
.tz-answers button { min-height: 17vh; padding: .8em 1em; border: 1px solid var(--line, #d8cbb8); border-radius: .9em; background: var(--paper, #fffaf2); color: var(--ink, #292923);
  font-family: inherit; font-weight: 700; font-size: 1.5em; line-height: 1.15; cursor: pointer; box-shadow: 0 .3em .9em #4c30271a; transition: transform .25s, background .25s, opacity .4s, box-shadow .25s; animation: tzIn .9s both; }
.tz-answers button:nth-child(2) { animation-delay: .07s; } .tz-answers button:nth-child(3) { animation-delay: .14s; } .tz-answers button:nth-child(4) { animation-delay: .21s; }
.tz-answers button:active { transform: scale(.97); }
.tz-answers.picked button { opacity: .35; pointer-events: none; }
.tz-answers.picked button.chosen { opacity: 1; background: #262b27; color: #fff5e3; border-color: #262b27; transform: scale(1.04); }
.tz-answers .tz-begin { grid-column: 1 / -1; justify-self: center; min-width: 12em; min-height: 13vh; font-size: 2em; background: #262b27; color: #fff5e3; border-color: #262b27; }
.tz-area .tz-skip { min-height: 44px; min-width: 8em; padding: .5em 1.4em; border: 1px solid #262b27; border-radius: 99em; background: #262b27; color: #fff5e3; font: inherit; font-weight: 700; cursor: pointer; }
.tz-listen { display: flex; justify-content: center; align-items: center; gap: .6em; min-height: 1.6em; color: var(--ink, #292923); }
.tz-listen .dot { width: .7em; height: .7em; border-radius: 50%; background: #d6cbbb; flex: none; }
.tz-listen.on .dot { background: #e0483a; box-shadow: 0 0 0 .35em rgba(224,72,58,.18); animation: tzBreathe 1.2s ease-in-out infinite; }
.tz-area .tz-heard { margin: 0; font: italic 400 1.2em/1.3 var(--serif); opacity: .85; }
.tz-area .tz-status { margin: 0; min-height: 1em; font-size: .7em; letter-spacing: .2em; text-transform: uppercase; opacity: .6; }
.tz-area .tz-links { margin: 0; gap: .3em; }
.tz-area .tz-links button { color: var(--quiet, #8b8174); font-size: .8em; padding: .3em .7em; }
.tz-area .tz-row { width: min(100%, 30em); margin: 0; }
.tz-area .tz-row[hidden] { display: none; }
.tz-story-controls { display: flex; justify-content: center; align-items: center; gap: .6em; }
.tz-area .tz-back { min-height: 44px; padding: .5em 1.4em; border-radius: 99em; }
.tz-talk { font-size: .76em; }
.tz-talk.listening { background: #e0483a; border-color: #e0483a; color: #fff; }
.tz-area .tz-talk { font-size: 1.1em; padding: .8em 2.2em; border-radius: 99em; min-width: 9em; }
.tz-times .quiet.on { background: #262b27; border-color: #262b27; color: #fff5e3; }
.tz-open { display: none !important; }
`;
  document.head.append(pcss);

  /* ----- layout: inside the teammate's panel, between the header and the dock ----- */
  document.body.classList.add('tz-aura-panel');
  const area = el('section', 'tz-area'); area.setAttribute('aria-label', 'Answers');
  const orb = el('div'); // speaking/listening state holder (the Talk to Aura button shows it)
  const capLine = el('p', 'tz-cap'), answers = el('div', 'tz-answers');
  const listenRow = el('div', 'tz-listen'), heard = el('p', 'tz-heard'), status = el('p', 'tz-status');
  listenRow.append(el('i', 'dot'), heard);
  const links = el('div', 'tz-links');
  const typeLink = button('', 'Type instead'), skipLink = button('tz-skip', 'Skip');
  const songToggle = button('tz-song-toggle', '');
  links.append(typeLink, songToggle); typeLink.hidden = true; songToggle.hidden = true; skipLink.hidden = true;
  const fallback = el('form', 'tz-row'), input = el('input'), enter = el('button', '', 'Enter');
  input.autocomplete = 'off'; input.maxLength = 80; fallback.append(input, enter); fallback.hidden = true;
  area.append(capLine, answers, skipLink, listenRow, status, fallback, links);
  document.querySelector('.panel-content')?.prepend(area);
  const talk = button('quiet tz-talk', '● Record');
  const back = button('quiet tz-back', 'Back');
  back.setAttribute('aria-label', 'Back to previous selection');
  const storyControls = el('div', 'tz-story-controls');
  storyControls.append(back, talk); area.insertBefore(storyControls, listenRow);
  // time of day: one small row next to the room buttons in the dock
  const TIMES = [['morning', 'Morning'], ['day', 'Day'], ['afternoon', 'Afternoon'], ['night', 'Night']];
  const timeRow = el('div', 'dock-group tz-times'); const timeBtns = {};
  for (const [t, label] of TIMES) { const b = button('quiet', label); b.onclick = () => dispatch({ type: 'time', value: t }); timeBtns[t] = b; timeRow.append(b); }
  const roomGroup = document.getElementById('room-buttons')?.closest('.dock-center') || document.querySelector('.dock-center');
  // the time row is no longer shown: every city is at night

  /* ----- morning routine ----- */
  let timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const step = (n, extra) => dispatch({ type: 'routine', step: n, ...extra });
  let timeBefore = null, cur = null;
  const startRoutine = () => {
    stop(); timeBefore = cur?.timeOfDay ?? null;
    dispatch({ type: 'room', room: 'bedroom' }); dispatch({ type: 'time', value: 'night' }); step(1);
    later(5000, () => step(2));
    later(10000, () => { dispatch({ type: 'time', value: 'morning' }); step(3); });
    later(17000, () => step(4));
  };
  const chooseDrink = d => {
    stop(); dispatch({ type: 'room', room: 'kitchen' }); step(5, { drink: d });
    later(7000, () => { dispatch({ type: 'room', room: 'living' }); step(6); });
    later(13000, () => { step(0); dispatch({ type: 'time', value: timeBefore || 'default' }); finale(); });
  };

  /* ----- speech out ----- */
  let voice = null;
  const pickVoice = () => {
    const vs = synth?.getVoices?.() || [];
    voice = ['Samantha', 'Ava', 'Google US English'].map(n => vs.find(v => v.name.includes(n))).find(Boolean) || vs.find(v => v.lang === 'en-US') || null;
  };
  if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }
  let session = 0;
  const speak = (text, then) => {
    const id = session; let finished = false;
    const done = () => { if (finished) return; finished = true; orb.classList.remove('speaking'); if (id === session) then?.(); };
    if (!text || !synth || typeof SpeechSynthesisUtterance !== 'function') { done(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = .95; if (voice) u.voice = voice;
    u.onend = done; u.onerror = done;
    orb.classList.add('speaking'); synth.speak(u);
    setTimeout(done, Math.max(4000, text.length * 85)); // never wait forever on speech
  };

  /* ----- mic level ----- */
  let micStream = null, levelRaf = 0;
  const startLevel = async () => {
    if (micStream || !navigator.mediaDevices?.getUserMedia) return;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(micStream).connect(an); micStream.ctx = ctx;
      const buf = new Uint8Array(an.fftSize);
      const tick = () => { an.getByteTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128)); orb.style.setProperty('--lvl', Math.min(1, peak / 50).toFixed(2)); levelRaf = requestAnimationFrame(tick); };
      tick();
    } catch { micStream = null; }
  };
  const stopLevel = () => { cancelAnimationFrame(levelRaf); micStream?.getTracks().forEach(t => t.stop()); micStream?.ctx?.close?.(); micStream = null; orb.style.setProperty('--lvl', 0); };

  /* ----- speech in ----- */
  let rec = null, turn = null;
  const listening = on => { listenRow.classList.toggle('on', on); talk.classList.toggle('listening', on); talk.textContent = on ? '■ Stop' : '● Record'; };
  const stopRec = () => { const r = rec; rec = null; try { r?.abort(); } catch {} listening(false); };
  const showFallback = msg => { fallback.hidden = false; typeLink.hidden = true; if (msg) status.textContent = msg; input.value = ''; input.focus(); };
  const hideFallback = () => { fallback.hidden = true; };
  const listen = () => {
    const id = session, t = turn;
    if (!t) return;
    if (!Recognition) { status.textContent = 'Tap an answer'; return; }
    stopRec();
    const r = new Recognition(); r.lang = 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    let final = '', interim = '', blocked = false;
    r.onresult = e => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const txt = e.results[i][0].transcript; if (e.results[i].isFinal) final += txt; else interim += txt; }
      const shown = (final || interim).trim(); heard.textContent = shown ? `“${shown}”` : 'Listening…';
    };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') blocked = true; };
    r.onend = () => {
      if (rec !== r) return; rec = null; listening(false);
      if (id !== session || t !== turn) return;
      if (blocked) { heard.textContent = ''; status.textContent = 'Microphone is off. Tap an answer.'; typeLink.hidden = false; return; }
      const text = (final || interim).trim();
      if (text) { t.say(text); return; }
      heard.textContent = ''; status.textContent = 'Nothing heard. Tap an answer, or Record again';
    };
    rec = r; listening(true); status.textContent = ''; heard.textContent = 'Listening…';
    startLevel();
    try { r.start(); } catch { rec = null; listening(false); heard.textContent = ''; status.textContent = 'Tap an answer'; }
  };
  const endTurn = () => { turn = null; skipLink.hidden = true; stopRec(); hideFallback(); };

  // one question = one turn: the wall shows question + options, the panel shows the same options as big buttons
  const renderAnswers = list => {
    answers.classList.remove('picked'); answers.style.setProperty('--n', Math.min(4, Math.max(1, list.length)));
    answers.replaceChildren(...list.map(o => { const b = button('', o.label); b.dataset.id = o.id; b.onclick = () => turn?.tap(o); return b; }));
  };
  const markChosen = id => { answers.classList.add('picked'); for (const b of answers.children) b.classList.toggle('chosen', b.dataset.id === id); dispatch({ type: 'aura-pick', id }); };
  const askTurn = (s, i, { text = s.ask, share = true, onAccept, onAnswer }) => {
    endTurn(); const id = ++session;
    const options = s.options || [];
    const optional = canSkipStoryQuestion(s.kind);
    const finish = async (value, opt) => {
      if (!turn || id !== session) return;
      endTurn();
      if (value === null) { onAnswer(null); return; }
      if (opt) markChosen(opt.id);
      onAccept?.();
      heard.textContent = `“${opt ? opt.label : value}”`; status.textContent = '';
      await new Promise(r => setTimeout(r, 1100));
      if (id === session) onAnswer(value, opt);
    };
    turn = {
      misses: 0,
      tap: o => finish(o.label, o),
      skip: optional ? () => finish(null) : null,
      say: async txt => {
        const value = clean(txt), low = value.toLowerCase();
        let o = options.find(o => low.includes(o.label.toLowerCase()) || (o.id.length > 2 && low.includes(o.id.replace(/[_-]/g, ' '))));
        let said = value;
        // Aura's brain (Gemini via server.py, when the key is there): understand what they meant, and answer in one short line
        try {
          status.textContent = '…';
          const r = await fetch('./api/aura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: s.ask, options, said: value }), signal: AbortSignal.timeout(7000) });
          if (id !== session || !turn) return;
          if (r.ok) { const a = await r.json(); if (id !== session || !turn) return; if (!o && a.pick) o = options.find(x => x.id === a.pick); if (!o && a.value) said = a.value; if (a.line) { status.textContent = a.line; dispatch({ type: 'aura', text: a.line }); speak(a.line); await new Promise(res => setTimeout(res, 1600)); } else status.textContent = ''; }
          else status.textContent = '';
        } catch { if (id === session && turn) status.textContent = ''; }
        finish(o ? o.label : said, o);
      },
    };
    capLine.textContent = text; heard.textContent = ''; status.textContent = '';
    renderAnswers(options);
    if (share) dispatch({ type: 'aura', text, options, kind: s.kind, step: i + 1 });
    skipLink.hidden = !optional;
    speak(text); // listening starts only when the visitor presses Record
  };

  /* ----- the journey ----- */
  const clean = s => s.replace(/^[\s"'“]+|[\s"'.,!?”]+$/g, '');
  const YES = /\b(yes|yeah|yep|yup|sure|ok|okay|please|of course|let'?s|go ahead|absolutely|definitely)\b/i;
  const NO = /\b(no|nope|not now|later|maybe later|nah)\b/i;
  const applyCity = (value, opt) => {
    const id = opt?.id || (/paris|france/i.test(value) ? 'paris' : /new york|nyc|manhattan/i.test(value) ? 'ny' : /tokyo|japan/i.test(value) ? 'tokyo' : /amalfi|positano|italy/i.test(value) ? 'amalfi' : null);
    dispatch({ type: 'dreamCity', value: id }); // the one marker that a city was really chosen (pools read it)
    if (id === 'ny') dispatch({ type: 'select', selections: { city: 'new_york' } });
    else if (id === 'tokyo') dispatch({ type: 'select', selections: { city: 'tokyo' } });
    else if (id) dispatch({ type: 'custom', key: 'city', text: id === 'paris' ? 'Paris' : 'Amalfi' });
    else dispatch({ type: 'custom', key: 'city', text: sanitizePreference(value) });
  };
  const applyPref = (key, value, opt) => {
    if (opt) { dispatch({ type: 'select', selections: { [key]: opt.id } }); return; }
    const { selections, useCustom } = interpretTranscript(value);
    if (useCustom) dispatch({ type: 'custom', key: 'note', scope: key, text: sanitizePreference(value), selections });
    else dispatch({ type: 'select', selections });
  };
  /* ----- the Christmas story: "This Christmas, spend it in a room full of your taste." ----- */
  const story = patch => dispatch({ type: 'story', patch });
  const ARTQ = STEPS.find(x => x.kind === 'art'), SONGQ = STEPS.find(x => x.kind === 'song');
  const FILMQ = { ...STEPS.find(x => x.kind === 'film'), ask: auraLines.film }, BOOKQ = { ...STEPS.find(x => x.kind === 'book'), ask: auraLines.book };
  const one = (kind, ask, label) => ({ kind, ask, options: [{ id: kind, label }] });
  let jid = 0, answering = false;
  const questionHistory = [];
  const showQuestion = ({ question, next, onAccept }) => {
    const id = jid, alive = () => id === jid;
    answering = true;
    back.disabled = questionHistory.length === 1;
    askTurn(question, questionHistory.length - 1, {
      onAccept,
      onAnswer: (value, opt) => {
        answering = false;
        back.disabled = false;
        return next(value === null ? null : { value, opt }, alive);
      },
    });
  };
  const ask = (question, next, onAccept) => {
    const entry = { question, next, onAccept, checkpoint: cur };
    questionHistory.push(entry);
    showQuestion(entry);
  };
  const beat = (text, ms = 2400) => new Promise(res => {
    endTurn(); session += 1; const id = session;
    capLine.textContent = text; renderAnswers([]); heard.textContent = ''; status.textContent = '';
    dispatch({ type: 'aura', text });
    speak(text, () => setTimeout(() => res(id === session), ms));
  });
  const getTaste = async (kind, value) => {
    const id = session;
    status.textContent = 'Finding it…'; let found = {};
    try { found = await lookup[kind](value); } catch { /* offline: keep what was said */ }
    if (id === session) status.textContent = '';
    return { q: value, ...found };
  };
  const yes = r => r.opt ? r.opt.id === 'yes' : YES.test(r.value) && !NO.test(r.value);
  const FAREWELLS = { paris: auraLines.farewellParis, ny: auraLines.farewellNewYork, tokyo: auraLines.farewellTokyo, amalfi: auraLines.farewellAmalfi };
  const city = () => ask(STEPS[0], async (r, alive) => {
    applyCity(r.value, r.opt); dispatch({ type: 'select', selections: { house: 'condo', tone: 'warm_oak' } });
    story({ lights: false }); dispatch({ type: 'reveal' });
    if (await beat(auraLines.welcome, 1200) && alive()) lights();
  });
  const lights = () => ask(one('lights', auraLines.lights, 'Turn on the lights'), async (_, alive) => {
    story({ lights: true });
    if (await beat(auraLines.ready, 2600) && alive()) canvas();
  });
  const canvas = () => ask(ARTQ, async (r, alive) => {
    if (r) {
      const art = await getTaste('art', r.value); if (!alive()) return;
      dispatch({ type: 'taste', kind: 'art', value: art });
      if (!await beat(auraLines.canvas, 2200) || !alive()) return;
    }
    song();
  });
  const song = () => ask(SONGQ, async (r, alive) => {
    if (!r) return star();
    const record = await getTaste('song', r.value); if (!alive()) return;
    dispatch({ type: 'taste', kind: 'song', value: record });
    ask(one('play', auraLines.play, 'Play it'), async (_, alive) => {
      if (await beat(auraLines.playing, 2200) && alive()) star();
    }, () => story({ playing: true }));
  });
  const star = () => ask(one('star', auraLines.star, 'Place the star'), async (_, alive) => {
    story({ star: true });
    if (await beat(auraLines.christmas, 3000) && alive()) entertainment();
  });
  const movie = next => ask(FILMQ, async (r, alive) => {
    if (!r) return next();
    const film = await getTaste('film', r.value); if (!alive()) return;
    story({ movie: true, reading: false });
    ask({ kind: 'popcorn', ask: auraLines.popcorn, options: [{ id: 'yes', label: 'Yes, please' }, { id: 'no', label: 'No, thanks' }] }, async (p, alive) => {
      story({ popcorn: yes(p) });
      dispatch({ type: 'taste', kind: 'film', value: film });
      if (await beat(auraLines.movie, 6500) && alive()) next();
    });
  });
  const book = next => ask(BOOKQ, async (r, alive) => {
    if (!r) return next();
    const selected = await getTaste('book', r.value); if (!alive()) return;
    dispatch({ type: 'taste', kind: 'book', value: selected });
    story({ reading: true, movie: false });
    if (await beat(auraLines.chapter, 4000) && alive()) next();
  });
  const entertainment = () => ask({ kind: 'choice', ask: auraLines.choice, options: [{ id: 'movie', label: 'Watch a movie' }, { id: 'book', label: 'Read a book' }] }, r => {
    const first = r.opt?.id || (/book|read/i.test(r.value) ? 'book' : 'movie');
    const [playFirst, playSecond] = first === 'movie' ? [movie, book] : [book, movie];
    playFirst(() => ask({
      kind: 'more', ask: first === 'movie' ? auraLines.moreBook : auraLines.moreMovie,
      options: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No, thank you' }],
    }, r => yes(r) ? playSecond(finale) : finale()));
  });
  const morningScreen = () => {
    endTurn(); session += 1; synth?.cancel();
    dispatch({ type: 'aura', text: '' }); // the wall tells the morning in its own captions
    capLine.textContent = 'Good morning. Watch the wall.'; renderAnswers([]); heard.textContent = ''; status.textContent = '';
  };
  const askDrink = () => askTurn({ kind: 'drink', ask: auraLines.drink, options: DRINKS }, 9, {
    onAnswer: (value, opt) => {
      const d = opt?.id || DRINKS.find(x => new RegExp(`\\b${x.id}\\b`, 'i').test(value))?.id || (/\bcafe|latte|espresso\b/i.test(value) ? 'coffee' : 'water');
      dispatch({ type: 'aura', text: '' }); morningScreen(); chooseDrink(d);
    },
  });
  const ending = my => {
    endTurn(); session += 1; stop();
    story({ ending: true, movie: false, lights: true });
    const line = FAREWELLS[cur?.dreamCity] || auraLines.farewell;
    dispatch({ type: 'aura', text: line }); speak(line);
    capLine.textContent = line; heard.textContent = ''; status.textContent = '';
    renderAnswers([]); const b = button('tz-begin', 'Begin again'); b.onclick = startJourney; answers.append(b);
    later(45000, () => { if (my === jid) dispatch({ type: 'reset' }); }); // after a pause, back to the attract screen
  };
  const finale = () => ending(jid);
  const attract = () => {
    jid += 1; endTurn(); session += 1; synth?.cancel(); stop();
    questionHistory.length = 0;
    back.hidden = true;
    capLine.textContent = 'Enjoy Christmas in Your Dream City.'; heard.textContent = ''; status.textContent = ''; skipLink.hidden = true;
    renderAnswers([]); const b = button('tz-begin', 'Begin'); b.onclick = startJourney; answers.append(b);
  };
  const startJourney = () => {
    jid += 1; stop(); endTurn();
    questionHistory.length = 0;
    dispatch({ type: 'restart-story' });
    back.hidden = false;
    city();
  };

  /* ----- controls ----- */
  back.onclick = () => {
    if (back.disabled || !questionHistory.length) return;
    if (answering) questionHistory.pop();
    const previous = questionHistory.at(-1);
    jid += 1; stop(); endTurn();
    dispatch({ type: 'restore-story', checkpoint: previous.checkpoint });
    showQuestion(previous);
  };
  talk.onclick = () => { if (!turn) { if (!cur || cur.phase === 'attract') startJourney(); return; } if (rec) { try { rec.stop(); } catch {} return; } hideFallback(); listen(); }; // Record, then Stop submits what was heard
  typeLink.onclick = () => { stopRec(); showFallback(''); };
  skipLink.onclick = () => turn?.skip?.();
  songToggle.onclick = () => { if (turntableControlLabel(cur)) story({ playing: !cur.story.playing }); };
  fallback.onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (v && turn) { stopRec(); turn.say(v); } };

  /* ----- follow shared state ----- */
  let askedDrinkFor = null, lastPhase = null;
  sub(s => {
    cur = s;
    const songLabel = turntableControlLabel(s);
    songToggle.hidden = !songLabel;
    songToggle.textContent = songLabel;
    const time = s.timeOfDay === 'sunset' ? 'afternoon' : s.timeOfDay;
    for (const t in timeBtns) timeBtns[t].classList.toggle('on', time === t);
    const n = s.routine?.step || 0;
    // the morning routine is gone from the journey (owner's final spec)
    if (n !== 4) askedDrinkFor = null;
    // Reset / Attract (or a reset from anywhere) brings Aura back to Begin
    if (s.phase === 'attract' && lastPhase !== null && lastPhase !== 'attract') attract();
    lastPhase = s.phase;
  });
  attract();
}

/* ---------- left pool: the visitor's choices so far ---------- */
if (page === 'history') {
  const root = el('main', 'tz tz-history'); document.body.append(root);
  let last;
  sub(s => {
    const k = sig(s); if (k === last) return; last = k;
    const t = s.tastes ?? {};
    const rows = [
      { small: 'City', text: ({ paris: 'Paris', ny: 'New York', tokyo: 'Tokyo', amalfi: 'Amalfi' })[s.dreamCity] || '' }, // blank until the visitor picks one of the four
      ...KINDS.filter(({ kind }) => kind !== 'word' && (kind !== 'film' && kind !== 'book' || !s.story?.ending || t[kind])).map(({ kind, place }) => ({ small: place, text: t[kind] ? [t[kind].title || t[kind].q, t[kind].by].filter(Boolean).join(' · ') : '', art: t[kind]?.art })),
    ];
    root.classList.toggle('keepsake', Boolean(s.story?.ending));
    root.replaceChildren(el('h1', '', s.story?.ending ? 'Merry Christmas' : 'Your Christmas so far'), ...(s.story?.ending ? [el('p', 'tz-keep', `A room full of your taste${({ paris: ' in Paris', ny: ' in New York', tokyo: ' in Tokyo', amalfi: ' in Amalfi' })[s.dreamCity] || ''}.`)] : []), ...rows.map(r => {
      const row = el('div', 'tz-h' + (r.text ? '' : ' empty')), sw = el('i'), body = el('div');
      if (r.art) sw.style.backgroundImage = `url("${r.art}")`;
      body.append(el('small', '', r.small), el('b', '', r.text || '…')); row.append(sw, body); return row;
    }));
  });
}
