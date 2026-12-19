// Ember Coast Courier — game state, arcade flight model, course logic
// (rings, timer, landing, crash), synthesized sound and screen flow.

import { W, H, COURSES, RUNWAY, PLANE } from './config.js';
import { buildScenery, terrainHeight } from './world.js';
import { drawScene, roundRect } from './render.js';
import { initInput, keys, key, mouse } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
initInput(canvas);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shot = Number(params.get('shot') || 0);

const state = {
  mode: 'title',            // title | flying | paused | help | crashed | complete
  prevMode: 'title',
  course: COURSES[0], courseIndex: 0,
  ringIndex: 0, score: 0, timeLeft: COURSES[0].time, elapsed: 0,
  boost: 1, cameraMode: 0, gearDown: false,
  message: '', messageUntil: 0,
  floaters: [], particles: [],
  scenery: buildScenery(seed),
  plane: { x: -520, y: 430, z: -1560, heading: 0.62, pitch: 0.03, bank: -0.2, speed: 112, throttle: 0.7, vy: 0 },
  result: null, shotMode: false, frozenTime: 0,
  best: JSON.parse(localStorage.getItem('ember-coast-best') || '{}'),
  muted: false,
};
if (shot >= 1 && shot <= 4) stageShot(state, shot);

function startCourse(index) {
  const course = COURSES[index];
  // Fresh copy of ring positions (shot staging may have moved them).
  state.course = { ...course, rings: course.rings.map((r) => [...r]) };
  state.courseIndex = index;
  state.ringIndex = 0; state.score = 0; state.elapsed = 0;
  state.timeLeft = course.time; state.boost = 1; state.result = null;
  state.floaters = []; state.particles = [];
  const s = course.start;
  Object.assign(state.plane, {
    x: s.x, y: s.y, z: s.z, heading: s.heading,
    pitch: 0, bank: 0, speed: PLANE.cruiseSpeed, throttle: 0.72, vy: 0,
  });
  state.mode = 'flying';
  say(`${course.name.toUpperCase()} — FLY THE GOLD RINGS!`, 3.2);
  setStatus(`${course.name} started. Fly through the gold rings, then land on the runway.`);
}
function say(text, secs) { state.message = text; state.messageUntil = now + secs; }
function setStatus(text) { document.getElementById('status').textContent = text; }

// ---- synthesized sound (no files) -------------------------------------------
let audio = null, engineOsc = null, engineGain = null;
function initAudio() {
  if (audio || state.shotMode) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audio.createOscillator(); engineOsc.type = 'sawtooth';
    const filter = audio.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = audio.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(audio.destination);
    engineOsc.start();
  } catch { audio = null; }
}
function beep(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!audio || state.muted) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
  g.gain.setValueAtTime(vol, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
}
const sfx = {
  ring: () => { beep(880, 0.22, 'sine', 0.2); setTimeout(() => beep(1318, 0.3, 'sine', 0.18), 90); },
  click: () => beep(620, 0.07, 'triangle', 0.12),
  crash: () => beep(120, 0.7, 'sawtooth', 0.3, -80),
  land: () => { beep(523, 0.25, 'triangle', 0.2); setTimeout(() => beep(784, 0.4, 'triangle', 0.2), 140); },
  warn: () => beep(440, 0.16, 'square', 0.07),
};

// ---- flight model -------------------------------------------------------------
let now = 0;
function update(dt) {
  const p = state.plane;
  if (state.mode === 'title') {
    // Slow scenic orbit behind the title.
    p.heading += dt * 0.045;
    p.x += Math.sin(p.heading) * 42 * dt;
    p.z += Math.cos(p.heading) * 42 * dt;
    p.y = 430 + Math.sin(now * 0.24) * 26;
    p.bank = -0.24 + Math.sin(now * 0.4) * 0.05;
    p.pitch = 0.03;
    if (Math.hypot(p.x, p.z + 300) > 2100) { p.x = -520; p.z = -1560; p.heading = 0.62; }
    return;
  }
  if (state.mode !== 'flying') return;

  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { state.timeLeft = 0; finish(false, 'Out of time — the mail is late!'); return; }

  // Controls: keys, plus mouse steering toward the cursor when it moves.
  let bankIn = (key('ArrowRight', 'KeyD') ? 1 : 0) - (key('ArrowLeft', 'KeyA') ? 1 : 0);
  let pitchIn = (key('ArrowUp') ? 1 : 0) - (key('ArrowDown') ? 1 : 0);
  if (mouse.down || Math.abs(mouse.x - W / 2) > 90 || Math.abs(mouse.y - H * 0.46) > 90) {
    if (mouse.down) {
      bankIn += clamp((mouse.x - W / 2) / 330, -1, 1);
      pitchIn += clamp((H * 0.46 - mouse.y) / 260, -1, 1);
    }
  }
  if (key('KeyW', 'ShiftLeft', 'ShiftRight')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (key('KeyS', 'ControlLeft', 'ControlRight')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (mouse.wheel) { p.throttle = clamp(p.throttle - mouse.wheel * 0.08, 0, 1); mouse.wheel = 0; }

  const boosting = key('Space') && state.boost > 0;
  if (boosting) state.boost = Math.max(0, state.boost - dt * 0.34);
  else state.boost = Math.min(1, state.boost + dt * 0.045);
  const braking = key('KeyB') || mouse.right;

  p.bank += (clamp(bankIn, -1, 1) * 0.92 - p.bank) * Math.min(1, dt * 3.4);
  p.pitch += (clamp(pitchIn, -1, 1) * 0.42 - p.pitch) * Math.min(1, dt * 2.6);
  p.heading += Math.sin(p.bank) * dt * 0.62 * clamp(p.speed / 95, 0.55, 1.25);
  // Crosswind gusts on the harder courses.
  p.heading += Math.sin(now * 0.7) * state.course.wind * dt * 0.035;

  const targetSpeed = 42 + p.throttle * 108 + (boosting ? 34 : 0) - (braking ? 34 : 0) - p.pitch * 46;
  p.speed += (clamp(targetSpeed, 24, PLANE.maxSpeed) - p.speed) * Math.min(1, dt * 0.55);
  const stall = p.speed < PLANE.minSpeed;
  const lift = stall ? -26 : Math.sin(p.pitch) * p.speed * 0.62;
  p.vy += (lift - p.vy) * Math.min(1, dt * 1.8);
  if (stall && Math.floor(now * 2) !== Math.floor((now - dt) * 2)) sfx.warn();

  const v = p.speed * 0.514; // knots -> m/s
  p.x += Math.sin(p.heading) * v * dt;
  p.z += Math.cos(p.heading) * v * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 980);
  state.gearDown = p.y < 130 || state.ringIndex >= state.course.rings.length;

  // Ring capture.
  if (state.ringIndex < state.course.rings.length) {
    const r = state.course.rings[state.ringIndex];
    const dist = Math.hypot(r[0] - p.x, r[1] - p.y, r[2] - p.z);
    if (dist < PLANE.ringRadius) {
      const centreBonus = Math.round(150 * (1 - dist / PLANE.ringRadius));
      const pts = 250 + centreBonus;
      state.score += pts;
      state.boost = Math.min(1, state.boost + 0.4);
      state.floaters.push({ text: `+${pts}  RING!`, x: W / 2 + 60, y: 320, life: 1.4 });
      burst(W / 2, 352, '#ffd76a');
      sfx.ring();
      state.ringIndex++;
      if (state.ringIndex >= state.course.rings.length)
        say('ALL RINGS! LAND ON THE RUNWAY — FLY NORTH', 4);
      else say(`RING ${state.ringIndex} OF ${state.course.rings.length} — NEXT RING AHEAD`, 2.2);
    }
  }

  // Ground contact: runway landing or crash.
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (p.y <= ground + 4) {
    const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.halfWidth + 6 && p.z > RUNWAY.z0 - 30 && p.z < RUNWAY.z1 + 30;
    let rel = Math.abs(((p.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    if (rel > Math.PI) rel = Math.PI * 2 - rel;
    const aligned = rel < 0.34;
    if (onRunway && aligned && state.ringIndex >= state.course.rings.length) {
      const gentle = p.vy > -9 && p.speed < 105;
      const landingBonus = gentle ? 600 : 250;
      const timeBonus = Math.round(state.timeLeft) * 8;
      state.score += landingBonus + timeBonus;
      sfx.land();
      finish(true, gentle ? 'Silk-smooth landing — mail delivered!' : 'Bumpy landing, but the mail made it!',
        { landingBonus, timeBonus });
    } else if (onRunway && state.ringIndex < state.course.rings.length) {
      finish(false, 'You landed before finishing the rings!');
    } else if (ground <= 0.5) {
      sfx.crash(); finish(false, 'Ditched in the sea — the mail is soggy.');
    } else {
      sfx.crash(); finish(false, 'Crashed into the island hills.');
    }
    return;
  }
  // Engine sound follows throttle.
  if (engineOsc && !state.muted) {
    engineOsc.frequency.value = 52 + p.throttle * 66 + (boosting ? 22 : 0);
    engineGain.gain.value = 0.028 + p.throttle * 0.03;
  } else if (engineGain) engineGain.gain.value = 0;

  for (const f of state.floaters) { f.y -= dt * 44; f.life -= dt * 0.75; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 130 * dt; pt.life -= dt * 0.9; }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function burst(x, y, color) {
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, sp = 90 + (i % 5) * 46;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      r: 2.6 + (i % 4), life: 1, color: i % 3 ? color : '#7be495' });
  }
}

function finish(won, headline, extra = {}) {
  const stars = !won ? 0 : state.score > 3400 ? 3 : state.score > 2400 ? 2 : 1;
  state.result = { won, headline, stars, ...extra,
    rings: state.ringIndex, total: state.course.rings.length,
    time: Math.round(state.elapsed), score: state.score };
  state.mode = won ? 'complete' : 'crashed';
  if (engineGain) engineGain.gain.value = 0;
  if (won) {
    const prev = state.best[state.courseIndex] || 0;
    if (state.score > prev) {
      state.best[state.courseIndex] = state.score;
      localStorage.setItem('ember-coast-best', JSON.stringify(state.best));
    }
    burst(W / 2 - 260, 240, '#ffd76a'); burst(W / 2 + 260, 240, '#57d8d0');
  }
  setStatus(headline);
}

// ---- screens ------------------------------------------------------------------
const buttons = [];
function button(x, y, w, h, label, action, primary = false) {
  buttons.push({ x, y, w, h, action });
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffd76a' : '#ffc23e') : (hover ? 'rgba(52,66,98,0.95)' : 'rgba(24,34,56,0.92)');
  roundRect(ctx, x, y, w, h, 13); ctx.fill();
  ctx.strokeStyle = primary ? '#a86f14' : 'rgba(255,210,120,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = `900 ${h > 54 ? 25 : 21}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = primary ? '#2a1c04' : '#fff3d0';
  ctx.fillText(label, x + w / 2, y + h / 2 + 8);
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(13,19,34,0.86)';
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,120,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawTitle() {
  ctx.fillStyle = 'rgba(14,20,40,0.20)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 86px system-ui, sans-serif';
  ctx.strokeStyle = 'rgba(40,22,4,0.85)'; ctx.lineWidth = 10;
  ctx.strokeText('EMBER COAST', W / 2, 118);
  ctx.fillStyle = '#fff3d0'; ctx.fillText('EMBER COAST', W / 2, 118);
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.strokeText('C O U R I E R', W / 2, 188);
  ctx.fillStyle = '#ffc23e'; ctx.fillText('C O U R I E R', W / 2, 188);
  ctx.font = '700 23px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c4';
  ctx.fillText('Fly the mail through the gold rings — then land on the island runway', W / 2, 228);
  // Course cards.
  COURSES.forEach((c, i) => {
    const x = W / 2 - 492 + i * 336, y = 486;
    panel(x, y, 312, 168);
    ctx.font = '900 29px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
    ctx.fillText(c.name, x + 156, y + 44);
    ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#c9d4ee';
    ctx.fillText(c.sub, x + 156, y + 74);
    ctx.fillStyle = '#ffd76a'; ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(state.best[i] ? `BEST ${state.best[i].toLocaleString('en-US')}` : 'NOT FLOWN YET', x + 156, y + 104);
    button(x + 56, y + 116, 200, 40, `FLY  ·  ${i + 1}`, () => startCourse(i), i === 0);
  });
  ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#e8eefc';
  ctx.fillText('Mouse (hold) or ← → steer · ↑ ↓ pitch · W/S throttle · SPACE boost · B brake · C camera · H help · M mute', W / 2, 716);
  ctx.fillText('Press 1, 2 or 3 to take off', W / 2, 748);
}

function drawEnd() {
  const r = state.result;
  ctx.fillStyle = 'rgba(14,20,40,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 330, 168, 660, 430);
  ctx.textAlign = 'center';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillStyle = r.won ? '#7be495' : '#ff8a72';
  ctx.fillText(r.won ? 'MAIL DELIVERED!' : 'FLIGHT OVER', W / 2, 248);
  if (r.won) {
    ctx.font = '52px system-ui, sans-serif';
    ctx.fillStyle = '#ffc23e';
    ctx.fillText('★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), W / 2, 312);
  }
  ctx.font = '700 24px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
  ctx.fillText(r.headline, W / 2, r.won ? 356 : 316);
  ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#c9d4ee';
  const lines = [
    `Rings  ${r.rings} / ${r.total}        Time  ${r.time}s`,
    r.won ? `Landing bonus  +${r.landingBonus}      Time bonus  +${r.timeBonus}` : '',
    `SCORE  ${r.score.toLocaleString('en-US')}` +
      (state.best[state.courseIndex] ? `      BEST  ${state.best[state.courseIndex].toLocaleString('en-US')}` : ''),
  ].filter(Boolean);
  lines.forEach((line, i) => ctx.fillText(line, W / 2, (r.won ? 402 : 372) + i * 38));
  const by = 506;
  if (r.won && state.courseIndex < COURSES.length - 1)
    button(W / 2 - 316, by, 296, 58, 'NEXT COURSE →', () => startCourse(state.courseIndex + 1), true);
  else
    button(W / 2 - 316, by, 296, 58, r.won ? 'FLY IT AGAIN' : 'TRY AGAIN', () => startCourse(state.courseIndex), true);
  button(W / 2 + 20, by, 296, 58, 'MENU', () => { state.mode = 'title'; });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(14,20,40,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 380, 120, 760, 540);
  ctx.textAlign = 'center';
  ctx.font = '900 42px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
  ctx.fillText('HOW TO FLY', W / 2, 184);
  ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#e8eefc';
  const lines = [
    'Fly through the GOLD ring, then the next — teal rings queue behind it.',
    'After the last ring, land on the runway flying NORTH, slow and gentle.',
    '',
    'Hold mouse / ← →  bank & turn        ↑ ↓  climb & dive',
    'W / S or wheel  throttle            SPACE  boost (rings refill it)',
    'B or right-mouse  brake             C  chase / close / cockpit camera',
    'P pause · R restart · M mute · H help',
    '',
    'Watch ALTITUDE, SPEED and HEADING on the HUD and lit gauges.',
    'Too slow and the wing stalls; too steep and the island wins.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 238 + i * 40));
  button(W / 2 - 130, 576, 260, 54, 'BACK TO FLYING', () => { state.mode = state.prevMode === 'help' ? 'title' : state.prevMode; }, true);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(14,20,40,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 240, 250, 480, 290);
  ctx.textAlign = 'center';
  ctx.font = '900 48px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
  ctx.fillText('PAUSED', W / 2, 330);
  button(W / 2 - 150, 366, 300, 56, 'RESUME', () => { state.mode = 'flying'; }, true);
  button(W / 2 - 150, 438, 300, 56, 'MENU', () => { state.mode = 'title'; });
}

// ---- input actions + main loop -------------------------------------------------
addEventListener('keydown', (e) => {
  initAudio();
  if (state.shotMode) return;
  if (e.code === 'KeyM') { state.muted = !state.muted; say(state.muted ? 'SOUND OFF' : 'SOUND ON', 1.4); }
  if (e.code === 'KeyC' && state.mode === 'flying') state.cameraMode = (state.cameraMode + 1) % 3;
  if ((e.code === 'KeyP' || e.code === 'Escape')) {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  }
  if (e.code === 'KeyH') {
    if (state.mode === 'help') state.mode = state.prevMode;
    else { state.prevMode = state.mode; state.mode = 'help'; }
  }
  if (e.code === 'KeyR' && ['flying', 'paused', 'crashed', 'complete'].includes(state.mode))
    startCourse(state.courseIndex);
  if (['Digit1', 'Digit2', 'Digit3'].includes(e.code) && state.mode === 'title')
    startCourse(Number(e.code.slice(-1)) - 1);
  if (e.code === 'Enter' && state.mode === 'title') startCourse(0);
  if (e.code === 'Enter' && (state.mode === 'crashed' || state.mode === 'complete'))
    startCourse(state.courseIndex);
});
canvas.addEventListener('mousedown', initAudio);

let last = performance.now();
function frame(tms) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (tms - last) / 1000);
  last = tms;
  if (state.shotMode) {
    now = state.frozenTime;
  } else {
    now += dt;
    update(dt);
  }
  buttons.length = 0;
  drawScene(ctx, state, now);
  if (state.mode === 'title') drawTitle();
  else if (state.mode === 'crashed' || state.mode === 'complete') drawEnd();
  else if (state.mode === 'help') drawHelp();
  else if (state.mode === 'paused') drawPaused();
  if (mouse.clicked) {
    const c = mouse.clicked; mouse.clicked = null;
    if (!state.shotMode) {
      for (const b of buttons) {
        if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
          sfx.click(); b.action(); break;
        }
      }
    }
  }
  void keys;
}
requestAnimationFrame(frame);
