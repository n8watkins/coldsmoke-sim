// Hands: Coldsmoke's own keys, stick and pad, plus the mouse to look around and one more key, E, for "do it".
// On a phone: the left half of the screen is a stick, the right half looks around on foot and jumps on the board.
import { Input, stickPitch, stickSteer } from '../coldsmoke/js/input.js';

const TURN = 0.0023;                    // radians per pixel of mouse

export class Keys {
  constructor(canvas, root) {
    this.canvas = canvas; this.input = new Input(canvas); this.used = false; this.dx = this.dy = 0; this.riding = false;
    this.asked = new Set(); this.fingers = new Map(); this.pads = null;
    addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyE' || e.code === 'KeyF') this.used = true; if (e.code === 'KeyH') this.asked.add('help'); });
    canvas.addEventListener('pointerdown', (e) => { canvas.focus({ preventScroll: true }); if (e.pointerType === 'touch') return this.touch(e, 'down'); this.drag = true; if (!this.locked) this.lock(); });
    addEventListener('pointerup', (e) => { this.drag = false; if (e.pointerType === 'touch') this.touch(e, 'up'); }); addEventListener('pointercancel', (e) => { this.drag = false; this.touch(e, 'up'); });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return this.touch(e, 'move'); if (this.locked || this.drag) this.look(e.movementX, e.movementY); });
    canvas.addEventListener('click', () => { if (!this.locked && this.input.device !== 'touch') this.lock(); }); // some browsers only allow it here
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root = root; if (this.input.device === 'touch') this.buttons(); this.input.onDevice = (d) => { if (d === 'touch') this.buttons(); };
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  // Some pages are not allowed to hold the mouse; dragging looks around just as well there.
  lock() { try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* dragging it is */ } }
  look(x, y) { if (Math.abs(x) > 400 || Math.abs(y) > 400) return; this.dx += x * TURN; this.dy += y * TURN; } // a jump that size is the browser, not a hand
  turned() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }
  use = () => { const u = this.used; this.used = false; return u; };
  poll() { const k = this.input.poll(); if (k.pressed.has('confirm')) this.used = true; for (const a of this.asked) k.pressed.add(a); this.asked.clear(); return k; }

  touch(e, what) {
    const { fingers } = this, w = innerWidth;
    if (what === 'down') fingers.set(e.pointerId, { left: e.clientX < w * 0.42, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
    const f = fingers.get(e.pointerId); if (!f) return;
    if (what === 'move') { if (!f.left && !this.riding) this.look((e.clientX - f.x) * 2.4, (e.clientY - f.y) * 2.0); f.x = e.clientX; f.y = e.clientY; }
    if (what === 'up') fingers.delete(e.pointerId);
    this.thumbs();
  }
  thumbs() {
    const s = { steer: 0, pitch: 0, jump: false, grab: null, boost: !!this.hurry };
    for (const f of this.fingers.values()) {
      const x = f.x - f.x0, y = f.y0 - f.y;
      if (f.left) { s.steer = stickSteer(x / 56); s.pitch = stickPitch(x / 56, y / 56); }
      else if (this.riding) { s.jump = Math.hypot(x, y) < 40; if (!s.jump) s.grab = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'indy' : 'mute') : y > 0 ? 'tail' : 'melon'; }
    }
    this.input.setTouch(this.fingers.size || this.hurry ? s : null);
  }
  buttons() {
    if (this.pads) return; const p = this.pads = document.createElement('div'); p.id = 'pads'; document.body.append(p);
    const b = (text, style, down, up) => { const e = document.createElement('button'); e.textContent = text; e.style.cssText = style; e.addEventListener('pointerdown', (v) => { v.preventDefault(); down(); }); if (up) for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, up); p.append(e); };
    b('board', 'right:20px;bottom:110px', () => { this.used = true; }); b('hurry', 'right:20px;bottom:28px', () => { this.hurry = true; this.thumbs(); }, () => { this.hurry = false; this.thumbs(); });
  }
}
