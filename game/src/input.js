// Keyboard + mouse input. Keys are tracked as a set; mouse position is kept
// in canvas coordinates (1280x800 logical) for steering and button clicks.

import { W, H } from './config.js';

export const keys = new Set();
export const mouse = { x: W / 2, y: H / 2, down: false, right: false, clicked: null, wheel: 0 };

export function initInput(canvas) {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  };
  canvas.addEventListener('mousemove', (e) => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; });
  canvas.addEventListener('mousedown', (e) => {
    const p = toLogical(e); mouse.x = p.x; mouse.y = p.y;
    if (e.button === 2) mouse.right = true; else { mouse.down = true; mouse.clicked = p; }
  });
  addEventListener('mouseup', (e) => { if (e.button === 2) mouse.right = false; else mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); mouse.wheel += Math.sign(e.deltaY); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0]; if (!t) return;
    const p = toLogical(t); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  }, { passive: true });
  canvas.addEventListener('touchend', () => { mouse.down = false; });
}

export const key = (...codes) => codes.some((c) => keys.has(c));
