// The camera. On foot and on the lift it is yours: it hangs behind the person and turns with the mouse. On the board it is
// Coldsmoke's own chase camera. Changing from one to the other is a glide, never a cut.
import { Chase } from '../coldsmoke/js/camera.js';
import { DEG, clamp, damp, lerp, smooth, wrapPi } from '../coldsmoke/js/math.js';

const HEAD = 1.5;

export class Look {
  constructor(day, me) {
    this.day = day; this.me = me; this.yaw = me.heading; this.pitch = -0.02; this.dir = [0, 0, -1]; this.quiet = 9; this.far = 1; this.t = 0;
    this.chase = new Chase(me.bus); this.chase.setWorld(day.world); this.cam = { pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], fov: 1, cut: true };
    this.back = 3.4; this.off = null; this.first = true; this.eye = [0, 0, 0]; this.at = me.pos.slice();
    me.bus.on('respawn', () => { if (me.ride.me.stayed) this.chase.fresh = false; }); // got up where they fell: no need to jump
    me.bus.on('doing', ({ doing }) => {
      if (doing === 'ride') { this.chase.reset(); this.chase.yaw = me.ride.R.heading; this.glide(); }
      if (doing === 'unstrap' && !this.first) { this.yaw = Math.atan2(this.cam.dir[0], -this.cam.dir[2]); this.pitch = clamp(Math.asin(this.cam.dir[1]), -0.5, 0.2); this.glide(); }
    });
    this.riding = false;
  }
  glide() { this.off = { pos: this.cam.pos.slice(), dir: this.cam.dir.slice(), fov: this.cam.fov, me: this.me.R.pos.slice(), t: 0 }; }

  // Mouse or thumb: how far it moved, in radians.
  turn(dx, dy) { this.yaw = wrapPi(this.yaw + dx); this.pitch = clamp(this.pitch - dy, -1.15, 0.85); this.quiet = 0; }
  nearer() { this.far = (this.far + 1) % 3; }

  update(dt) {
    const { me, cam } = this, c = me.doing === 'ride' ? this.chased(dt) : this.own(dt);
    this.t += dt; cam.fov = c.fov; cam.cut = this.first || (c.cut && !this.off);
    for (let i = 0; i < 3; i++) { cam.pos[i] = c.pos[i]; cam.dir[i] = c.dir[i]; cam.up[i] = c.up[i]; }
    if (this.off) {
      const o = this.off, k = smooth(0, 1, (o.t += dt) / 1.3); if (k >= 1) this.off = null;
      else { const P = me.R.pos; for (let i = 0; i < 3; i++) { cam.pos[i] = lerp(o.pos[i] + P[i] - o.me[i], c.pos[i], k); cam.dir[i] = lerp(o.dir[i], c.dir[i], k); } const l = Math.hypot(...cam.dir) || 1; for (let i = 0; i < 3; i++) cam.dir[i] /= l; cam.fov = lerp(o.fov, c.fov, k); cam.pos[1] = Math.max(cam.pos[1], this.day.place.groundAt(cam.pos[0], cam.pos[2]) + 0.5); }
    }
    this.first = false; for (let i = 0; i < 3; i++) this.dir[i] = cam.dir[i]; return cam;
  }
  chased(dt) { return this.chase.update(this.me.R, dt); }

  own(dt) {
    const { me, day: { place } } = this, sitting = me.doing === 'sit', P = me.R.pos, k = this.first ? 1 : 1 - Math.exp(-14 * dt), o = this.o ||= { pos: [0, 0, 0], dir: [0, 0, 0], up: [0, 1, 0], fov: 1, cut: false };
    this.quiet += dt;
    // Left alone, it comes round behind whoever is walking, but never when they walk towards it on purpose.
    const pace = me.walkR.foot.pace, turn = wrapPi(me.heading - this.yaw);
    if (this.quiet > 1.6 && (pace > 0.5 || (sitting && me.t < 4))) this.yaw = wrapPi(this.yaw + turn * (1 - Math.exp(-(sitting ? 1.6 : 1.3 * Math.max(0, Math.cos(turn * 0.5) - 0.2)) * dt)));
    if (sitting && !this.first) for (let i = 0; i < 3; i++) this.at[i] = P[i]; else for (let i = 0; i < 3; i++) this.at[i] += (P[i] - this.at[i]) * (i === 1 ? 1 - Math.exp(-8 * dt) : k);
    const want = sitting ? [3.4, 0.25, 6.5][this.far === 0 ? 1 : this.far === 1 ? 0 : 2] : [2.3, 3.5, 6.0][this.far], cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const own = sitting && this.far === 0, side = own ? 0 : 0.42, hx = this.at[0] + cy * side, hy = this.at[1] + (sitting ? 1.62 : HEAD) + 0.12, hz = this.at[2] + sy * side, dir = [sy * cp, sp, -cy * cp];
    // Pull in when a wall is in the way, and never go under the snow.
    let far = want; for (let i = 1; i <= 8; i++) { const d = (want + 0.3) * i / 8; if (place.indoors(hx - dir[0] * d, hy - dir[1] * d, hz - dir[2] * d)) { far = Math.max(0.6, (want + 0.3) * (i - 1) / 8); break; } }
    if (!sitting) { // a chair coming round behind you would fill the whole view
      const { lift } = this.day, t = this.day.time, s = lift.stations.find((q) => Math.abs(P[0] - q.x) < 14 && Math.abs(P[2] - q.z) < 14);
      if (s) for (let i = 0; i < lift.count; i++) { const c = lift.chair(i, t); if (Math.abs(c.y - P[1] - 4) < 2.5 && Math.abs(c.x - hx) < 5 && Math.abs(c.z - hz) < 5) { const dx = hx - c.x, dz = hz - c.z, a = dx * dir[0] + dz * dir[2]; if (a > 0 && a < want + 1.2 && Math.hypot(dx - dir[0] * a, dz - dir[2] * a) < 1.6) far = Math.min(far, Math.max(0.9, a - 0.9)); } }
    }
    this.back = this.first ? far : damp(this.back, far, far < this.back ? 12 : 3, dt);
    const x = hx - dir[0] * this.back, z = hz - dir[2] * this.back; let y = hy - dir[1] * this.back + (sitting && !own ? 0.6 : 0); const low = place.groundAt(x, z) + 0.45; this.lift = this.first ? Math.max(0, low - y) : damp(this.lift ?? 0, Math.max(0, low - y), 10, dt); y = Math.max(y + this.lift, low - 0.2);
    o.pos[0] = x; o.pos[1] = y; o.pos[2] = z; o.dir = dir; o.up[0] = -sy * sp; o.up[1] = cp; o.up[2] = cy * sp; o.fov = (sitting ? 62 : 58) * DEG;
    return o;
  }
}
