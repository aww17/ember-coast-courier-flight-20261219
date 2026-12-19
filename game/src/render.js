// Rendering: a small software-3D projector on canvas 2D. Chase camera behind
// the plane, heightfield terrain as shaded quads, projected scenery, a big
// hand-drawn courier plane in frame, lit instrument panel and a bold HUD.

import { W, H, RUNWAY, LIGHTHOUSE, WINDMILL, PLANE } from './config.js';
import { terrainHeight } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Camera basis from heading/pitch. Heading 0 = north (+z), clockwise.
export function makeCamera(plane, mode, t) {
  const dist = mode === 1 ? 34 : 58;
  const lift = mode === 1 ? 11 : 17;
  const hd = plane.heading, pt = plane.pitch * 0.55;
  const fwd = [Math.sin(hd) * Math.cos(pt), Math.sin(pt), Math.cos(hd) * Math.cos(pt)];
  const right = [Math.cos(hd), 0, -Math.sin(hd)];
  const up = [ // fwd x right = world up when level
    fwd[1] * right[2] - fwd[2] * right[1],
    fwd[2] * right[0] - fwd[0] * right[2],
    fwd[0] * right[1] - fwd[1] * right[0],
  ];
  const bob = Math.sin(t * 1.7) * 0.7;
  const pos = mode === 2
    ? [plane.x + fwd[0] * 6, plane.y + 3.2, plane.z + fwd[2] * 6]
    : [plane.x - fwd[0] * dist, plane.y + lift + bob - fwd[1] * dist, plane.z - fwd[2] * dist];
  return { pos, fwd, right, up, f: 920, cx: W / 2, cy: H * 0.46 };
}

// Project a world point; returns {x, y, z(depth), s(scale)} or null behind.
export function project(cam, x, y, z) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
  const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
  if (cz < 4) return null;
  const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  return { x: cam.cx + (cx / cz) * cam.f, y: cam.cy - (cy / cz) * cam.f, z: cz, s: cam.f / cz };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---- sky, sun, distant mountains, clouds -----------------------------------
function drawSky(ctx, cam, plane, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, '#27407c'); g.addColorStop(0.42, '#5d7fb8');
  g.addColorStop(0.72, '#e8a56b'); g.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low in the west-northwest so golden light rakes the island.
  const sunDir = [-0.62, 0.16, 0.55];
  const sp = project(cam, cam.pos[0] + sunDir[0] * 6000, cam.pos[1] + sunDir[1] * 6000, cam.pos[2] + sunDir[2] * 6000);
  if (sp) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 8, sp.x, sp.y, 340);
    glow.addColorStop(0, 'rgba(255,236,190,0.95)'); glow.addColorStop(0.25, 'rgba(255,190,110,0.45)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sp.x - 340, sp.y - 340, 680, 680);
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 34, 0, 6.29); ctx.fillStyle = '#fff3d0'; ctx.fill();
  }
  // Far mountain silhouettes on the horizon, parallaxed by heading.
  ctx.beginPath();
  const baseY = H * 0.545 - plane.pitch * 300;
  ctx.moveTo(0, baseY + 90);
  for (let x = 0; x <= W; x += 32) {
    const a = plane.heading + (x / W - 0.5) * 1.5;
    const hgt = 46 + Math.max(0, Math.sin(a * 3.1 + 1.2)) * 74 + Math.max(0, Math.sin(a * 7.3)) * 30;
    ctx.lineTo(x, baseY + 66 - hgt);
  }
  ctx.lineTo(W, baseY + 90); ctx.closePath();
  ctx.fillStyle = 'rgba(70,84,130,0.55)'; ctx.fill();
}

// ---- terrain + sea ----------------------------------------------------------
function quadColor(h, slope, x, z, t) {
  if (h < 0.5) { // sea: deep blue to turquoise shallows, sun glitter bands
    const shallow = clamp(1 + h / 24, 0, 1);
    const glit = Math.sin(x * 0.05 + z * 0.11 + t * 1.6) > 0.86 ? 26 : 0;
    const r = Math.round(lerp(16, 44, shallow) + glit);
    const g = Math.round(lerp(62, 158, shallow) + glit);
    const b = Math.round(lerp(118, 178, shallow) + glit);
    return `rgb(${r},${g},${b})`;
  }
  if (h < 4.5) return '#e8cf9a';                       // sand
  if (h < 9) return '#b9c47e';                         // shore grass
  // Patchwork fields near town, meadow, pine-dark hills, warm rock tops.
  const field = Math.abs(x - 120) < 520 && Math.abs(z + 1080) < 460;
  if (field && h < 40) {
    const c = (Math.floor(x / 150) + Math.floor(z / 150)) % 3;
    return ['#8fbf5f', '#c9b45e', '#6fae4e'][Math.abs(c)];
  }
  const shade = clamp(1 - slope * 0.012, 0.55, 1);
  let base = h > 185 ? [150, 128, 104] : h > 110 ? [74, 116, 66] : h > 45 ? [92, 148, 72] : [116, 172, 84];
  if (slope > 68) base = [138, 116, 92];
  const warm = 14; // golden-hour tint
  return `rgb(${Math.round(base[0] * shade + warm)},${Math.round(base[1] * shade + warm * 0.55)},${Math.round(base[2] * shade)})`;
}

function drawTerrain(ctx, cam, plane, t) {
  // Grid in camera space: rows recede with growing step, columns fan out.
  const rows = [];
  let d = 30;
  for (let i = 0; i < 42; i++) { rows.push(d); d *= 1.14; }
  const cols = 44, half = 1.05; // lateral factor of depth
  const grid = [];
  for (const depth of rows) {
    const row = [];
    for (let j = 0; j <= cols; j++) {
      const lat = (j / cols - 0.5) * 2 * half * depth;
      const x = cam.pos[0] + cam.fwd[0] * depth + cam.right[0] * lat;
      const z = cam.pos[2] + cam.fwd[2] * depth + cam.right[2] * lat;
      const h = Math.max(terrainHeight(x, z), 0);
      row.push({ x, z, h, p: project(cam, x, h, z) });
    }
    grid.push(row);
  }
  // Painter: far rows first.
  for (let i = grid.length - 2; i >= 0; i--) {
    for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], e = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !e.p) continue;
      const h = (a.h + b.h + c.h + e.h) / 4;
      const slope = Math.max(Math.abs(a.h - c.h), Math.abs(b.h - e.h));
      const rawH = terrainHeight((a.x + c.x) / 2, (a.z + c.z) / 2);
      const col = quadColor(rawH, slope, (a.x + c.x) / 2, (a.z + c.z) / 2, t);
      poly(ctx, [a.p, b.p, c.p, e.p], col);
      ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(e.p.x, e.p.y); ctx.closePath(); ctx.stroke();
      void h;
    }
  }
}

// ---- runway -----------------------------------------------------------------
function drawRunway(ctx, cam, t) {
  const y = terrainHeight(RUNWAY.x, (RUNWAY.z0 + RUNWAY.z1) / 2) + 0.6;
  const seg = 14;
  for (let i = seg - 1; i >= 0; i--) {
    const zA = lerp(RUNWAY.z0, RUNWAY.z1, i / seg), zB = lerp(RUNWAY.z0, RUNWAY.z1, (i + 1) / seg);
    const pts = [
      project(cam, RUNWAY.x - RUNWAY.halfWidth, y, zA), project(cam, RUNWAY.x + RUNWAY.halfWidth, y, zA),
      project(cam, RUNWAY.x + RUNWAY.halfWidth, y, zB), project(cam, RUNWAY.x - RUNWAY.halfWidth, y, zB),
    ];
    if (pts.some((p) => !p)) continue;
    poly(ctx, pts, i % 2 ? '#3c4149' : '#434954');
  }
  const line = (x0, z0, x1, z1, wdt, color) => {
    const a = project(cam, x0, y + 0.4, z0), b = project(cam, x1, y + 0.4, z1);
    if (!a || !b) return;
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, wdt * a.s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  // Edge lines, threshold piano keys, centreline dashes.
  line(RUNWAY.x - RUNWAY.halfWidth + 2, RUNWAY.z0, RUNWAY.x - RUNWAY.halfWidth + 2, RUNWAY.z1, 1.1, '#e8e4d8');
  line(RUNWAY.x + RUNWAY.halfWidth - 2, RUNWAY.z0, RUNWAY.x + RUNWAY.halfWidth - 2, RUNWAY.z1, 1.1, '#e8e4d8');
  for (let k = -3; k <= 3; k++) if (k !== 0)
    line(RUNWAY.x + k * 6.4, RUNWAY.z0 + 14, RUNWAY.x + k * 6.4, RUNWAY.z0 + 58, 2.6, '#f4f1e6');
  for (let z = RUNWAY.z0 + 90; z < RUNWAY.z1 - 40; z += 74)
    line(RUNWAY.x, z, RUNWAY.x, z + 38, 1.7, '#f4f1e6');
  // Amber edge lights.
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 62) {
    for (const sx of [-1, 1]) {
      const p = project(cam, RUNWAY.x + sx * (RUNWAY.halfWidth + 4), y + 1.6, z);
      if (!p) continue;
      const r = clamp(2.6 * p.s, 1.2, 7);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
      g.addColorStop(0, 'rgba(255,196,92,0.95)'); g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, 6.29); ctx.fill();
    }
  }
  void t;
}

// ---- scenery: trees, houses, lighthouse, windmill, boats, clouds -----------
function drawScenery(ctx, cam, scenery, t) {
  const items = [];
  const add = (x, y, z, fn) => {
    const p = project(cam, x, y, z);
    if (p && p.z < 3400 && p.x > -260 && p.x < W + 260 && p.y > -320 && p.y < H + 200)
      items.push({ z: p.z, p, fn });
  };
  for (const tr of scenery.trees) add(tr.x, tr.h, tr.z, (p) => {
    const s = tr.s * p.s;
    if (s < 0.55) return;
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(p.x - 0.7 * s, p.y - 7 * s, 1.4 * s, 7 * s);
    const greens = ['#2e6b3e', '#37794a', '#2a5f46'];
    ctx.fillStyle = greens[Math.floor(tr.tone * 3)];
    for (let k = 0; k < 3; k++) {
      const wdt = (15 - k * 3.6) * s, y0 = p.y - (6 + k * 8.5) * s;
      ctx.beginPath();
      ctx.moveTo(p.x - wdt / 2, y0); ctx.lineTo(p.x + wdt / 2, y0); ctx.lineTo(p.x, y0 - 13 * s);
      ctx.closePath(); ctx.fill();
    }
  });
  for (const hs of scenery.houses) add(hs.x, hs.h, hs.z, (p) => {
    const s = p.s, wdt = hs.w * s, ht = hs.ht * s;
    if (wdt < 2.2) return;
    ctx.fillStyle = hs.church ? '#e6ddc8' : ['#e8dcc4', '#dfc9a8', '#e3d3b8', '#d9bfa0'][Math.floor(hs.roof * 4)];
    ctx.fillRect(p.x - wdt / 2, p.y - ht, wdt, ht);
    ctx.fillStyle = hs.church ? '#5d6b8a' : ['#a24a38', '#8f4436', '#b05a3c'][Math.floor(hs.roof * 3)];
    ctx.beginPath();
    ctx.moveTo(p.x - wdt * 0.62, p.y - ht); ctx.lineTo(p.x + wdt * 0.62, p.y - ht);
    ctx.lineTo(p.x, p.y - ht - wdt * (hs.church ? 0.95 : 0.42)); ctx.closePath(); ctx.fill();
    if (hs.church) { // lit clock + cross
      ctx.beginPath(); ctx.arc(p.x, p.y - ht * 0.78, Math.max(1.6, wdt * 0.17), 0, 6.29);
      ctx.fillStyle = '#ffe9b0'; ctx.fill();
    } else if (wdt > 7) { // warm lit windows
      ctx.fillStyle = `rgba(255,205,110,${0.55 + hs.lit * 0.45})`;
      const cols = Math.max(1, Math.floor(wdt / 9)), rowsN = Math.max(1, Math.floor(ht / 13));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rowsN; j++)
        if ((i * 7 + j * 13 + Math.floor(hs.roof * 40)) % 3 !== 0)
          ctx.fillRect(p.x - wdt / 2 + 3 + i * 9, p.y - ht + 5 + j * 13, 4.4, 6);
    }
  });
  for (const b of scenery.boats) add(b.x, 0, b.z, (p) => {
    const s = b.s * p.s; if (s < 0.5) return;
    const bob = Math.sin(t * 1.3 + b.phase) * 1.2 * s;
    ctx.fillStyle = '#6b4a34';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * s, p.y + bob); ctx.lineTo(p.x + 13 * s, p.y + bob);
    ctx.lineTo(p.x + 8 * s, p.y + 5 * s + bob); ctx.lineTo(p.x - 8 * s, p.y + 5 * s + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a3828'; ctx.lineWidth = Math.max(1, 1.1 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y + bob); ctx.lineTo(p.x, p.y - 30 * s + bob); ctx.stroke();
    ctx.fillStyle = b.hue > 0.5 ? '#f6efdd' : '#e8b4a0';
    ctx.beginPath();
    ctx.moveTo(p.x + 1.5 * s, p.y - 29 * s + bob); ctx.lineTo(p.x + 1.5 * s, p.y - 3 * s + bob);
    ctx.lineTo(p.x + 15 * s, p.y - 3 * s + bob); ctx.closePath(); ctx.fill();
  });
  for (const r of scenery.rocks) add(r.x, r.h, r.z, (p) => {
    const s = r.s * p.s; if (s < 1) return;
    ctx.fillStyle = '#7d7468';
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x - s * 0.3, p.y - s * 0.8);
    ctx.lineTo(p.x + s * 0.6, p.y - s * 0.55); ctx.lineTo(p.x + s, p.y);
    ctx.closePath(); ctx.fill();
  });
  // Lighthouse with rotating beam.
  add(LIGHTHOUSE.x, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z), LIGHTHOUSE.z, (p) => {
    const s = p.s, ht = 92 * s, wdt = 17 * s;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f2ead8' : '#c2402f';
      const y0 = p.y - (ht / 5) * i, w0 = wdt * (1 - i * 0.09);
      ctx.fillRect(p.x - w0 / 2, y0 - ht / 5, w0, ht / 5 + 1);
    }
    ctx.fillStyle = '#2c3444'; ctx.fillRect(p.x - wdt * 0.42, p.y - ht - 9 * s, wdt * 0.84, 10 * s);
    const lampY = p.y - ht - 4 * s;
    const beam = Math.sin(t * 0.55) * 0.9;
    const bg = ctx.createLinearGradient(p.x, lampY, p.x + Math.sin(beam) * 330 * s, lampY - 26 * s);
    bg.addColorStop(0, 'rgba(255,240,190,0.55)'); bg.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(p.x, lampY);
    ctx.lineTo(p.x + Math.sin(beam) * 330 * s, lampY - 44 * s);
    ctx.lineTo(p.x + Math.sin(beam) * 330 * s, lampY + 8 * s);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, 4.6 * s), 0, 6.29);
    ctx.fillStyle = '#fff0bc'; ctx.fill();
  });
  // Windmill with turning blades.
  add(WINDMILL.x, terrainHeight(WINDMILL.x, WINDMILL.z), WINDMILL.z, (p) => {
    const s = p.s, ht = 66 * s;
    ctx.fillStyle = '#e9dfc9';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * s, p.y); ctx.lineTo(p.x - 8 * s, p.y - ht);
    ctx.lineTo(p.x + 8 * s, p.y - ht); ctx.lineTo(p.x + 13 * s, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f4436';
    ctx.beginPath(); ctx.moveTo(p.x - 10 * s, p.y - ht); ctx.lineTo(p.x + 10 * s, p.y - ht);
    ctx.lineTo(p.x, p.y - ht - 13 * s); ctx.closePath(); ctx.fill();
    const hubY = p.y - ht + 4 * s;
    ctx.strokeStyle = '#f4ecd8'; ctx.lineWidth = Math.max(1.2, 3.4 * s); ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a = t * 0.9 + k * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(p.x, hubY);
      ctx.lineTo(p.x + Math.cos(a) * 34 * s, hubY + Math.sin(a) * 34 * s); ctx.stroke();
    }
  });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.fn(it.p);
  // Clouds last (they are overhead), soft clustered ellipses.
  for (const c of scenery.clouds) {
    const p = project(cam, c.x, c.y, c.z);
    if (!p || p.z > 5200) continue;
    const s = c.s * p.s;
    ctx.fillStyle = c.tone > 0.5 ? 'rgba(255,238,222,0.88)' : 'rgba(244,232,238,0.82)';
    for (const [ox, oy, r] of [[0, 0, 0.52], [-0.5, 0.1, 0.36], [0.52, 0.12, 0.4], [0.1, -0.22, 0.38]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.5, r * s, r * s * 0.42, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

// ---- checkpoint rings --------------------------------------------------------
function drawRings(ctx, cam, state, t) {
  const rings = state.course.rings;
  // Far to near so the gold target draws over upcoming teal rings.
  const order = rings.map((r, i) => ({ r, i })).filter(({ r, i }) => {
      if (i < state.ringIndex) return false;
      const want = Math.atan2(r[0] - state.plane.x, r[2] - state.plane.z);
      let rel = want - state.plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return Math.abs(rel) < 1.12;
    })
    .map((o) => ({ ...o, p: project(cam, o.r[0], o.r[1], o.r[2]) }))
    .filter((o) => o.p).sort((a, b) => b.p.z - a.p.z);
  for (const { r, i, p } of order) {
    const isNext = i === state.ringIndex;
    const pulse = isNext ? 1 + Math.sin(t * 4) * 0.035 : 1;
    const R = PLANE.ringRadius * pulse;
    // Light pillar to the ground so the ring reads as a placed target.
    const ground = project(cam, r[0], Math.max(terrainHeight(r[0], r[2]), 0), r[2]);
    if (ground && isNext) {
      const g = ctx.createLinearGradient(p.x, p.y, ground.x, ground.y);
      g.addColorStop(0, 'rgba(255,205,92,0.30)'); g.addColorStop(1, 'rgba(255,205,92,0.02)');
      ctx.strokeStyle = g; ctx.lineWidth = clamp(9 * p.s, 2, 26);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ground.x, ground.y); ctx.stroke();
    }
    // Ring as a projected circle facing the course direction (billboarded
    // toward the camera for readability), double-stroked with a glow.
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const off = [
        cam.right[0] * Math.cos(a) * R + cam.up[0] * Math.sin(a) * R,
        cam.right[1] * Math.cos(a) * R + cam.up[1] * Math.sin(a) * R,
        cam.right[2] * Math.cos(a) * R + cam.up[2] * Math.sin(a) * R,
      ];
      pts.push(project(cam, r[0] + off[0], r[1] + off[1], r[2] + off[2]));
    }
    if (pts.some((q) => !q)) continue;
    const trace = () => {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (const q of pts) ctx.lineTo(q.x, q.y);
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    trace();
    ctx.strokeStyle = isNext ? 'rgba(255,190,64,0.35)' : 'rgba(64,200,196,0.22)';
    ctx.lineWidth = clamp((isNext ? 17 : 11) * p.s, 3, 44); ctx.stroke();
    trace();
    ctx.strokeStyle = isNext ? '#ffc23e' : 'rgba(84,216,208,0.85)';
    ctx.lineWidth = clamp((isNext ? 8.5 : 5.5) * p.s, 2, 24); ctx.stroke();
    trace();
    ctx.strokeStyle = isNext ? '#fff3cf' : 'rgba(220,255,250,0.8)';
    ctx.lineWidth = clamp(2.6 * p.s, 1, 8); ctx.stroke();
    if (isNext) {
      // Chevrons + distance label.
      const dist = Math.round(Math.hypot(r[0] - state.plane.x, r[1] - state.plane.y, r[2] - state.plane.z));
      ctx.fillStyle = '#ffd76a';
      const cy = p.y - R * p.s - 16;
      for (let k = 0; k < 3; k++) {
        const yy = cy - k * 13 + Math.sin(t * 5 - k) * 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x - 13, yy); ctx.lineTo(p.x + 13, yy); ctx.lineTo(p.x, yy + 10);
        ctx.closePath(); ctx.globalAlpha = 0.95 - k * 0.28; ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.font = '700 21px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,44,0.72)';
      const label = `RING ${i + 1} · ${dist} m`;
      const wdt = ctx.measureText(label).width + 22;
      roundRect(ctx, p.x - wdt / 2, p.y - R * p.s - 92, wdt, 30, 9); ctx.fill();
      ctx.fillStyle = '#ffe9ae'; ctx.fillText(label, p.x, p.y - R * p.s - 71);
    }
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- the courier plane (screen-space hero, rear three-quarter view) --------
function drawPlane(ctx, state, t) {
  const plane = state.plane;
  if (state.cameraMode === 2) { drawCockpitFrame(ctx, state, t); return; }
  const scale = state.cameraMode === 1 ? 1.28 : 1;
  const cx = W / 2 + plane.bank * -26;
  const cy = (state.mode === 'title' ? H * 0.50 : H * 0.665) + plane.pitch * 130 + Math.sin(t * 1.7) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.82);
  ctx.scale(scale, scale);
  const RED = '#c23a2e', RED_D = '#96291f', CREAM = '#f6ead2', CREAM_D = '#e0cda6';

  // Exhaust puffs trailing from the cowling.
  for (let i = 0; i < 5; i++) {
    const ph = (t * 2.2 + i * 0.2) % 1;
    ctx.beginPath();
    ctx.arc(26 + ph * 16, 66 + ph * 74, 5 + ph * 13, 0, 6.29);
    ctx.fillStyle = `rgba(240,238,240,${0.20 * (1 - ph)})`; ctx.fill();
  }
  // Wings with dihedral, cream tips, aileron lines.
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(0, 0, side * 268, 0);
    wg.addColorStop(0, RED); wg.addColorStop(0.78, RED); wg.addColorStop(0.8, CREAM); wg.addColorStop(1, CREAM_D);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 18, 6);
    ctx.lineTo(side * 262, -34);
    ctx.quadraticCurveTo(side * 276, -36, side * 272, -22);
    ctx.lineTo(side * 250, 6);
    ctx.lineTo(side * 30, 40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,20,14,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(90,20,14,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(side * 150, -12); ctx.lineTo(side * 148, 22); ctx.stroke();
    // Roundel on each wing.
    ctx.beginPath(); ctx.ellipse(side * 196, -8, 25, 10.5, side * -0.13, 0, 6.29);
    ctx.fillStyle = CREAM; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 196, -8, 15, 6.2, side * -0.13, 0, 6.29);
    ctx.fillStyle = '#2e5f8a'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 196, -8, 6.5, 2.7, side * -0.13, 0, 6.29);
    ctx.fillStyle = '#ffc23e'; ctx.fill();
    // Wingtip navigation light: red left, green right, strobing.
    const lx = side * 268, ly = -29;
    const col = side < 0 ? '255,70,60' : '70,255,140';
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 26);
    glow.addColorStop(0, `rgba(${col},0.95)`); glow.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 26, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(lx, ly, 4.6, 0, 6.29); ctx.fillStyle = `rgb(${col})`; ctx.fill();
  }
  // Tailplane.
  for (const side of [-1, 1]) {
    ctx.fillStyle = RED_D;
    ctx.beginPath();
    ctx.moveTo(side * 10, 108); ctx.lineTo(side * 104, 88);
    ctx.lineTo(side * 108, 100); ctx.lineTo(side * 16, 128);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(side * 88, 92); ctx.lineTo(side * 104, 88);
    ctx.lineTo(side * 108, 100); ctx.lineTo(side * 90, 104);
    ctx.closePath(); ctx.fill();
  }
  // Fuselage: tapered body from tail (near) to nose (far), cream cheatline.
  const fg = ctx.createLinearGradient(-46, 0, 46, 0);
  fg.addColorStop(0, RED_D); fg.addColorStop(0.42, RED); fg.addColorStop(0.58, '#d84c3a'); fg.addColorStop(1, RED_D);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -108, 44, -58, 45, -6);
  ctx.bezierCurveTo(45, 52, 34, 104, 15, 138);
  ctx.quadraticCurveTo(0, 148, -15, 138);
  ctx.bezierCurveTo(-34, 104, -45, 52, -45, -6);
  ctx.bezierCurveTo(-44, -58, -30, -108, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,20,14,0.6)'; ctx.lineWidth = 2.2; ctx.stroke();
  // Cream cheatline stripes along the flanks.
  ctx.strokeStyle = CREAM; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 27, -78);
    ctx.bezierCurveTo(side * 41, -30, side * 40, 40, side * 24, 108);
    ctx.stroke();
  }
  // Mail-bag emblem + registration on the rear fuselage.
  ctx.fillStyle = '#8a5a34';
  roundRect(ctx, -17, 38, 34, 27, 6); ctx.fill();
  ctx.strokeStyle = '#5f3c20'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-17, 46); ctx.lineTo(0, 58); ctx.lineTo(17, 46);
  ctx.strokeStyle = '#f6ead2'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#96291f'; ctx.font = '800 12px system-ui, sans-serif'; ctx.fillText('09', 5, 90);
  // Canopy glass with sky reflection and a pilot silhouette.
  const cg = ctx.createLinearGradient(0, -104, 0, -28);
  cg.addColorStop(0, '#bfe0f2'); cg.addColorStop(0.55, '#5d8fb8'); cg.addColorStop(1, '#33587e');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.bezierCurveTo(24, -100, 31, -70, 29, -40);
  ctx.quadraticCurveTo(28, -24, 0, -22);
  ctx.quadraticCurveTo(-28, -24, -29, -40);
  ctx.bezierCurveTo(-31, -70, -24, -100, 0, -106);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,44,66,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -52, 11, 0, 6.29); ctx.fillStyle = 'rgba(38,34,40,0.85)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -34, 15, 9, 0, 0, 6.29); ctx.fillStyle = 'rgba(70,52,38,0.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-17, -92); ctx.quadraticCurveTo(-22, -64, -18, -42); ctx.stroke();
  // Vertical fin above the tail with cream flash.
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(-4, 128); ctx.lineTo(-5, 58);
  ctx.quadraticCurveTo(-4, 44, 8, 46);
  ctx.lineTo(17, 66); ctx.lineTo(13, 128);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath(); ctx.moveTo(-5, 74); ctx.lineTo(15, 80); ctx.lineTo(14, 94); ctx.lineTo(-5, 88);
  ctx.closePath(); ctx.fill();
  // Propeller blur disc at the nose.
  ctx.save(); ctx.translate(0, -122);
  ctx.beginPath(); ctx.ellipse(0, 0, 86, 15, 0, 0, 6.29);
  ctx.fillStyle = 'rgba(52,48,52,0.30)'; ctx.fill();
  ctx.strokeStyle = 'rgba(52,48,52,0.45)'; ctx.lineWidth = 3; ctx.stroke();
  const pa = t * 46;
  ctx.strokeStyle = 'rgba(40,36,40,0.75)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(pa + off) * 82, Math.sin(pa + off) * 14); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, 6.29); ctx.fillStyle = '#f6ead2'; ctx.fill();
  ctx.restore();
  // Landing gear when low / on approach.
  if (state.gearDown) {
    ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 46, 84); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(side * 48, 94, 11, 15, 0, 0, 6.29);
      ctx.fillStyle = '#22252b'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(side * 48, 94, 4.6, 6.4, 0, 0, 6.29);
      ctx.fillStyle = '#c9ccd2'; ctx.fill();
    }
  }
  ctx.restore();
}

function drawCockpitFrame(ctx, state, t) {
  // Windscreen pillars + glareshield for the cockpit camera.
  ctx.fillStyle = '#232733';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(330, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 150, 0); ctx.lineTo(W - 330, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 44);
  void state; void t;
}

// Plane shadow on the ground/water below.
function drawPlaneShadow(ctx, cam, plane) {
  const gy = Math.max(terrainHeight(plane.x, plane.z), 0) + 0.8;
  const p = project(cam, plane.x + 26, gy, plane.z - 18);
  if (!p) return;
  const alt = plane.y - gy;
  const s = clamp(3000 / (alt + 130), 0.35, 2.6) * p.s * 30;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 2.7 * s, 0.62 * s, -plane.bank * 0.5, 0, 6.29);
  ctx.fillStyle = `rgba(18,30,40,${clamp(0.34 - alt / 2600, 0.05, 0.32)})`;
  ctx.fill();
}

// ---- HUD + lit instrument panel ---------------------------------------------
function gauge(ctx, x, y, r, label, value, frac, unit) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
  ctx.fillStyle = '#141a26'; ctx.fill();
  ctx.strokeStyle = '#8a6f3c'; ctx.lineWidth = 3; ctx.stroke();
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  glow.addColorStop(0, 'rgba(255,196,110,0.20)'); glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#ffe9ae' : 'rgba(255,233,174,0.5)';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.74, y + Math.sin(na) * r * 0.74); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 6.29); ctx.fillStyle = '#e8e2d2'; ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '800 17px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
  ctx.fillText(value, x, y + r * 0.52);
  ctx.font = '700 10.5px system-ui, sans-serif'; ctx.fillStyle = '#c9b586';
  ctx.fillText(`${label} ${unit}`, x, y + r * 0.52 + 15);
}

function drawHUD(ctx, state, t) {
  const plane = state.plane;
  const altFt = Math.max(0, Math.round(plane.y * 3.281));
  const speedKt = Math.round(plane.speed);
  const hdgDeg = ((Math.round(plane.heading * 180 / Math.PI) % 360) + 360) % 360;
  const panel = 'rgba(16,22,38,0.90)';

  // Compass tape, top centre, with HEADING readout.
  ctx.fillStyle = panel; roundRect(ctx, W / 2 - 262, 14, 524, 74, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.rect(W / 2 - 252, 18, 504, 46); ctx.clip();
  ctx.textAlign = 'center';
  for (let degAbs = Math.floor((hdgDeg - 70) / 5) * 5; degAbs <= hdgDeg + 70; degAbs += 5) {
    const deg = ((degAbs % 360) + 360) % 360;
    const x = W / 2 + (degAbs - hdgDeg) * 3.6;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffe9ae' : 'rgba(255,233,174,0.45)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, major ? 40 : 32); ctx.stroke();
    if (major) {
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg];
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillStyle = card ? '#ffd76a' : '#e8eefc';
      ctx.fillText(card || String(deg / 10).padStart(2, '0'), x, 60);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffc23e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 10, 16); ctx.lineTo(W / 2 + 10, 16); ctx.lineTo(W / 2, 30); ctx.closePath(); ctx.fill();
  ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff3d0';
  ctx.fillText(`HEADING ${String(hdgDeg).padStart(3, '0')}°`, W / 2, 82);

  // Altitude tape (left) and speed tape (right): big numbers + moving ticks.
  const tape = (x, label, value, unit, step, fmt) => {
    ctx.fillStyle = panel; roundRect(ctx, x, 196, 138, 330, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(x + 4, 232, 130, 236); ctx.clip();
    ctx.textAlign = 'center'; ctx.font = '700 17px system-ui, sans-serif';
    const base = Math.round(value / step) * step;
    for (let k = -6; k <= 6; k++) {
      const v = base + k * step;
      const y = 350 - (v - value) * (118 / (step * 3));
      ctx.strokeStyle = 'rgba(255,233,174,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + 34, y); ctx.stroke();
      ctx.fillStyle = 'rgba(232,238,252,0.85)';
      ctx.fillText(fmt(v), x + 82, y + 6);
    }
    ctx.restore();
    ctx.fillStyle = '#ffc23e';
    roundRect(ctx, x + 8, 322, 122, 56, 10); ctx.fill();
    ctx.fillStyle = '#241a08'; ctx.textAlign = 'center';
    ctx.font = '900 33px system-ui, sans-serif';
    ctx.fillText(fmt(value), x + 69, 362);
    ctx.font = '800 16px system-ui, sans-serif'; ctx.fillStyle = '#ffe9ae';
    ctx.fillText(label, x + 69, 222);
    ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = '#c9d4ee';
    ctx.fillText(unit, x + 69, 500);
  };
  tape(18, 'ALTITUDE', altFt, 'FEET', 200, (v) => Math.max(0, v).toLocaleString('en-US'));
  tape(W - 156, 'SPEED', speedKt, 'KNOTS', 20, (v) => String(Math.max(0, v)));

  // Course + rings (top-left), timer + score (top-right).
  ctx.fillStyle = panel; roundRect(ctx, 18, 14, 300, 96, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '900 25px system-ui, sans-serif'; ctx.fillStyle = '#fff3d0';
  ctx.fillText(state.course.name.toUpperCase(), 36, 50);
  ctx.font = '800 22px system-ui, sans-serif'; ctx.fillStyle = '#ffd76a';
  const ringLabel = state.ringIndex >= state.course.rings.length
    ? 'LAND ON THE RUNWAY' : `RING ${state.ringIndex + 1} / ${state.course.rings.length}`;
  ctx.fillText(ringLabel, 36, 82);
  for (let i = 0; i < state.course.rings.length; i++) {
    ctx.beginPath(); ctx.arc(44 + i * 24, 98, 7.5, 0, 6.29);
    ctx.strokeStyle = i < state.ringIndex ? '#7be495' : i === state.ringIndex ? '#ffc23e' : 'rgba(200,214,240,0.55)';
    ctx.lineWidth = 3; ctx.stroke();
    if (i < state.ringIndex) { ctx.fillStyle = '#7be495'; ctx.fill(); }
  }
  ctx.fillStyle = panel; roundRect(ctx, W - 318, 14, 300, 96, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,120,0.5)'; ctx.stroke();
  const timeLeft = Math.max(0, state.timeLeft);
  const mm = Math.floor(timeLeft / 60), ss = Math.floor(timeLeft % 60);
  ctx.textAlign = 'right';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillStyle = timeLeft < 20 && Math.sin(t * 6) > 0 ? '#ff7a66' : '#fff3d0';
  ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 36, 56);
  ctx.font = '800 22px system-ui, sans-serif'; ctx.fillStyle = '#ffd76a';
  ctx.fillText(`SCORE ${state.score.toLocaleString('en-US')}`, W - 36, 90);

  // Flight-path marker + artificial horizon (centre).
  ctx.strokeStyle = 'rgba(255,243,208,0.9)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 17, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 44, H * 0.46); ctx.lineTo(W / 2 - 22, H * 0.46);
  ctx.moveTo(W / 2 + 22, H * 0.46); ctx.lineTo(W / 2 + 44, H * 0.46);
  ctx.moveTo(W / 2, H * 0.46 - 30); ctx.lineTo(W / 2, H * 0.46 - 22);
  ctx.stroke();
  // Next-ring direction arrow around the marker.
  if (state.ringIndex < state.course.rings.length) {
    const r = state.course.rings[state.ringIndex];
    const want = Math.atan2(r[0] - plane.x, r[2] - plane.z);
    let rel = want - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = W / 2 + Math.sin(rel) * 66, ay = H * 0.46 - Math.cos(rel) * 66;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.fillStyle = '#ffc23e';
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 9); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (plane.speed < PLANE.minSpeed + 6 && state.mode === 'flying') {
    ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ff6a55' : '#ffd0c8';
    ctx.fillText('⚠ STALL — ADD THROTTLE', W / 2, H * 0.46 + 74);
  }
  if (state.message && t < state.messageUntil) {
    ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,22,38,0.72)';
    const wdt = ctx.measureText(state.message).width + 44;
    roundRect(ctx, W / 2 - wdt / 2, 108, wdt, 52, 13); ctx.fill();
    ctx.fillStyle = '#ffe9ae'; ctx.fillText(state.message, W / 2, 144);
  }

  // Lit instrument panel across the bottom centre.
  const pw = 640, px = W / 2 - pw / 2, py = H - 118;
  const pg = ctx.createLinearGradient(0, py, 0, H);
  pg.addColorStop(0, '#2a3040'); pg.addColorStop(1, '#161c28');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(px, H); ctx.lineTo(px + 26, py + 16);
  ctx.quadraticCurveTo(px + pw / 2, py - 14, px + pw - 26, py + 16);
  ctx.lineTo(px + pw, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,120,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  const gy = py + 58, gr = 42;
  gauge(ctx, px + 86, gy, gr, 'SPEED', String(speedKt), speedKt / 200, 'KT');
  gauge(ctx, px + 206, gy, gr, 'ALT', altFt.toLocaleString('en-US'), altFt / 4000, 'FT');
  // Artificial horizon gauge in the middle.
  ctx.save();
  ctx.beginPath(); ctx.arc(W / 2, gy, gr, 0, 6.29); ctx.clip();
  ctx.translate(W / 2, gy); ctx.rotate(-plane.bank);
  ctx.fillStyle = '#4d7fb0'; ctx.fillRect(-gr, -gr + plane.pitch * 90, gr * 2, gr * 2);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-gr, plane.pitch * 90, gr * 2, gr * 2);
  ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-gr, plane.pitch * 90); ctx.lineTo(gr, plane.pitch * 90); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(W / 2, gy, gr, 0, 6.29);
  ctx.strokeStyle = '#8a6f3c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffc23e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 24, gy); ctx.lineTo(W / 2 - 8, gy); ctx.lineTo(W / 2, gy + 7);
  ctx.lineTo(W / 2 + 8, gy); ctx.lineTo(W / 2 + 24, gy); ctx.stroke();
  ctx.font = '700 10.5px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#c9b586';
  ctx.fillText('HORIZON', W / 2, gy + gr - 6);
  gauge(ctx, px + pw - 206, gy, gr, 'HEADING', `${String(hdgDeg).padStart(3, '0')}°`, hdgDeg / 360, '');
  gauge(ctx, px + pw - 86, gy, gr, 'THROTTLE', `${Math.round(plane.throttle * 100)}%`, plane.throttle, '');
  // Boost meter under the panel lip.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, W / 2 - 110, H - 16, 220, 9, 4.5); ctx.fill();
  ctx.fillStyle = state.boost > 0.25 ? '#57d8d0' : '#ff9a55';
  if (state.boost > 0.01) { roundRect(ctx, W / 2 - 110, H - 16, 220 * state.boost, 9, 4.5); ctx.fill(); }
}

// Particles + floaters (ring bursts, score popups, speed lines).
function drawFx(ctx, state) {
  for (const f of state.floaters) {
    ctx.font = '900 36px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = 'rgba(60,36,4,0.8)'; ctx.lineWidth = 5;
    ctx.strokeText(f.text, f.x, f.y); ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// Full scene for flying/title states.
export function drawScene(ctx, state, t) {
  const cam = makeCamera(state.plane, state.cameraMode, state.mode === 'title' ? 0 : t);
  drawSky(ctx, cam, state.plane, t);
  drawTerrain(ctx, cam, state.plane, t);
  drawRunway(ctx, cam, t);
  drawScenery(ctx, cam, state.scenery, t);
  if (state.mode !== 'title') drawRings(ctx, cam, state, t);
  drawPlaneShadow(ctx, cam, state.plane);
  drawPlane(ctx, state, t);
  drawFx(ctx, state);
  if (state.mode !== 'title') drawHUD(ctx, state, t);
  // Soft vignette for a finished, photographic feel.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.86);
  v.addColorStop(0, 'rgba(20,16,40,0)'); v.addColorStop(1, 'rgba(20,16,40,0.30)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
