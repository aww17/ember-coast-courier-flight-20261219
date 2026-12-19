// Deterministic screenshot staging (?shot=1..4). Each scene places the plane,
// rings, HUD values and effects at a fixed, flattering pose and freezes the
// clock, so screenshots are real renders of the game's own code.

import { COURSES } from './config.js';

export function stageShot(state, shot) {
  state.shotMode = true;
  state.frozenTime = 7.35;
  const p = state.plane;
  if (shot === 1) {
    // Cover: chase view over the harbour, gold ring ahead, runway beyond-left,
    // lighthouse + town + hills in frame, full HUD.
    state.mode = 'flying';
    state.course = COURSES[1]; state.courseIndex = 1;
    state.ringIndex = 3; state.score = 1450; state.timeLeft = 96; state.boost = 0.72;
    Object.assign(p, { x: -406, y: 378, z: -1480, heading: 0.58, pitch: 0.05, bank: -0.30, speed: 118, throttle: 0.78 });
    state.course.rings[3] = [-170, 402, -1120];
    state.floaters = [];
  } else if (shot === 2) {
    // Low through the river valley, rings in a line, ring-burst + floater.
    state.mode = 'flying';
    state.course = COURSES[0]; state.courseIndex = 0;
    state.ringIndex = 2; state.score = 780; state.timeLeft = 112; state.boost = 0.45;
    Object.assign(p, { x: 330, y: 238, z: -620, heading: 0.16, pitch: 0.02, bank: 0.18, speed: 104, throttle: 0.66 });
    state.course.rings[2] = [430, 262, -40];
    state.course.rings[3] = [500, 300, 420];
    state.floaters = [{ text: '+250  RING!', x: 700, y: 300, life: 1 }];
    state.particles = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      state.particles.push({
        x: 640 + Math.cos(a) * (60 + (i % 5) * 17), y: 352 + Math.sin(a) * (44 + (i % 4) * 13),
        r: 3 + (i % 4), life: 0.95, color: i % 3 ? '#ffd76a' : '#7be495',
      });
    }
  } else if (shot === 3) {
    // Final approach: runway huge ahead, gear down, low + slow on the HUD.
    state.mode = 'flying';
    state.course = COURSES[0]; state.courseIndex = 0;
    state.ringIndex = COURSES[0].rings.length; state.score = 2310; state.timeLeft = 41; state.boost = 0.3;
    Object.assign(p, { x: -258, y: 50, z: -1790, heading: 0.01, pitch: -0.12, bank: 0.03, speed: 72, throttle: 0.34 });
    state.gearDown = true;
    state.message = 'FINAL APPROACH — LAND GENTLY';
    state.messageUntil = 99;
    state.floaters = [];
  } else {
    // Title hero shot over the island at golden hour.
    state.mode = 'title';
    state.course = COURSES[0]; state.courseIndex = 0;
    state.ringIndex = 0; state.score = 0; state.timeLeft = COURSES[0].time; state.boost = 1;
    Object.assign(p, { x: -520, y: 430, z: -1560, heading: 0.62, pitch: 0.03, bank: -0.22, speed: 112, throttle: 0.7 });
    state.floaters = [];
  }
}
