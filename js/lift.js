// The chairlift as a place to sit. Coldsmoke knows where the rope runs (props.loop); this knows when each chair is where.
//
// The chairs let go of the rope at both ends, as on a real fast lift: they creep through the stations so people can sit down
// and get up, and fly in between. Where a chair is depends on nothing but the time, so every computer sees the same lift.
//
//   chair(i, t)     { s, x, y, z, yaw, high, swing, lap }     high: metres from the rope to the snow
//   seat(i, k, t)   { x, y, z, heading, high }     where the feet of someone standing there would be, 0.76 m under the seat
//   scoop(p, t)     the chair and seat that would pick up someone standing at p now, or null
import { TAU, clamp, lerp, wrapPi } from '../coldsmoke/js/math.js';

const GAUGE = 2.6;                      // rope to the middle of the lift, as in Coldsmoke's props.js
const FAST = 12, SLOW = 1.15, GATHER = 2.6; // m/s on the rope, m/s in a station, m/s2 between the two
const CREEP = 9;                        // metres before and after the big wheel that count as the station
const FEET = 3.64;                      // from the rope down to the feet, had they been standing
export const SEATS = 4;

export class Lift {
  constructor(loop, chairs = 90) {
    this.T = loop.T; this.n = loop.n; this.len = loop.len; this.count = chairs;
    this.turn = Math.PI * GAUGE; this.run = loop.len / 2 - this.turn;
    this.taken = new Map();             // 'chair:seat' -> whoever sits there
    // How long a chair needs to get to each point of the loop, and the other way round.
    const m = 8192, h = this.len / m, tau = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) tau[i + 1] = tau[i] + h / this.speedAt((i + 0.5) * h);
    this.lap = tau[m]; this.where = new Float32Array(m + 1);
    for (let i = 0, j = 0; i <= m; i++) { const t = (i / m) * this.lap; while (j < m - 1 && tau[j + 1] < t) j++; this.where[i] = (j + clamp((t - tau[j]) / (tau[j + 1] - tau[j]), 0, 1)) * h; }
    this.c = {}; this.at = {};
    // Along the loop: down one side, round the wheel at the base, up the other side, round the wheel at the top.
    this.base = this.run + this.turn; this.top = this.base + this.run;
    this.off = this.top - 5.5;          // where you are put down again
  }

  // Metres per second at s metres along the loop.
  speedAt(s) {
    const { run, len } = this, half = len / 2, q = s % half; // both sides are alike
    const d = Math.min(q - CREEP, run - CREEP - q);                 // metres out of the nearest station, negative inside
    return d <= 0 ? SLOW : Math.min(FAST, Math.sqrt(SLOW * SLOW + 2 * GATHER * d));
  }

  chair(i, t, o = this.c) {
    const { T, n, len, where, count } = this, m = where.length - 1, turns = i / count + t / this.lap, lap = Math.floor(turns);
    const k = (turns - lap) * m, j = Math.min(k | 0, m - 1), s = lerp(where[j], where[j + 1], k - j);
    const q = clamp(s / len, 0, 0.999999) * n, a = q | 0, f = q - a, A = a * 5, dy = wrapPi(T[A + 8] - T[A + 3]);
    o.s = s; o.lap = lap; o.yaw = T[A + 3] + dy * f;
    o.x = lerp(T[A], T[A + 5], f); o.y = lerp(T[A + 1], T[A + 6], f); o.z = lerp(T[A + 2], T[A + 7], f); o.high = lerp(T[A + 4], T[A + 9], f);
    o.swing = (0.035 * Math.sin(t * 1.1 + i * 2.4) + 0.02 * Math.sin(t * 0.63 + i)) * clamp((this.speedAt(s) - SLOW) / 6, 0.15, 1);
    return o;
  }

  seat(i, k, t, o = this.at) {
    const c = this.chair(i, t), off = -0.78 + k * 0.52, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), back = -2.8 * Math.sin(c.swing); // the chair swings from the rope
    o.x = c.x + cs * off + sn * back; o.y = c.y - FEET; o.z = c.z - sn * off + cs * back; o.heading = -c.yaw; o.high = c.high - FEET; o.s = c.s;
    return o;
  }

  // Strangers fill about a third of the seats. Who sits where follows from the numbers alone.
  stranger(i, k, lap) { let r = Math.sin((i * 7.13 + lap * 3.71 + k * 12.9) * 43.7) * 4375.85; r -= Math.floor(r); return r > 0.36 ? -1 : r; }
  up(s) { return s > this.base + 0.5 && s < this.top - 3; }

  // Someone standing in front of a chair that has just come round the wheel gets it in the back of the knees, and sits.
  scoop(p, t) {
    for (let i = 0; i < this.count; i++) {
      const c = this.chair(i, t);
      if (c.s < this.base - this.turn * 0.2 || c.s > this.base + 7) continue;
      const dx = p[0] - c.x, dz = p[2] - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), side = dx * cs - dz * sn, ahead = -(dx * sn + dz * cs);
      if (Math.abs(side) > 1.25 || ahead < -0.3 || ahead > 0.95) continue; // shove() keeps people 0.75 ahead
      let best = -1, near = 99;
      for (let k = 0; k < SEATS; k++) { const d = Math.abs(side - (-0.78 + k * 0.52)) + (this.stranger(i, k, c.lap) < 0 ? 0 : 9); if (d < near && !this.taken.has(i + ':' + k)) { near = d; best = k; } } // a free seat, if there is one
      if (best >= 0) return { chair: i, seat: best };
    }
    return null;
  }
  // Chairs coming through a station push whoever is in the way out of it, by `most` metres at a time. Changes p.
  shove(p, t, most, r = 0.3) {
    for (let i = 0; i < this.count; i++) {
      const c = this.chair(i, t);
      if (Math.abs(c.y - p[1] - 4) > 2.5 || Math.abs(p[0] - c.x) > 2 || Math.abs(p[2] - c.z) > 2) continue;
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), dx = p[0] - c.x, dz = p[2] - c.z, side = dx * cs - dz * sn, ahead = -(dx * sn + dz * cs), w = 1.1 + r, l = 0.45 + r;
      if (Math.abs(side) >= w || Math.abs(ahead) >= l) continue;
      const a = l - Math.abs(ahead), b = w - Math.abs(side), m = Math.min(a, b, most);
      if (a < b) { const k = m * Math.sign(ahead || 1); p[0] -= sn * k; p[2] -= cs * k; } else { const k = m * Math.sign(side || 1); p[0] += cs * k; p[2] -= sn * k; }
    }
  }
  take(who, chair, seat) { this.taken.set(chair + ':' + seat, who); }
  leave(chair, seat) { this.taken.delete(chair + ':' + seat); }

  // Set Coldsmoke's chairs down where they are now, and the strangers on them. `men` holds the people standing about first.
  fill(props, t) {
    const { chairs, men } = props; let m = props.nCrowd;
    for (let i = 0; i < this.count; i++) {
      const c = this.chair(i, t), o = i * 8, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
      chairs[o] = c.x; chairs[o + 1] = c.y; chairs[o + 2] = c.z; chairs[o + 3] = c.yaw; chairs[o + 4] = c.swing; chairs[o + 5] = c.high; chairs[o + 6] = i * 0.37;
      if (!this.up(c.s)) continue;
      for (let k = 0; k < SEATS; k++) {
        const r = this.stranger(i, k, c.lap); if (r < 0 || this.taken.has(i + ':' + k)) continue;
        const off = -0.78 + k * 0.52, p = m++ * 8;
        men[p] = c.x + cs * off; men[p + 1] = c.y - FEET; men[p + 2] = c.z - sn * off; men[p + 3] = c.yaw + TAU / 2; men[p + 4] = r * 2.7; men[p + 5] = 0.97; men[p + 6] = -1 - c.swing; men[p + 7] = c.high - FEET;
      }
    }
    props.nMen = m;
  }
}
