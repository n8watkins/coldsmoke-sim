// The body on foot. Coldsmoke's rider stands on a board and nowhere else; this is the same body, bones and clothes with the feet
// set free: walking, hurrying, climbing over a net, sitting on the lift, and carrying the board under the right arm.
//
// It builds on Coldsmoke's Pose (js/pose.js there): the way hips, chest, arms and head follow from a few numbers is all Coldsmoke's.
// While someone is riding it steps aside completely. On foot, R.foot (see person.js) says what to do.
import { Pose, JOINT } from '../coldsmoke/js/pose.js';
import { stride } from './person.js';
import { TAU, add, clamp, damp, lerp, mix3, norm, qaxis, qbasis, qmul, qrot, qslerp, sat, smooth } from '../coldsmoke/js/math.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], { sin, cos, max, PI } = Math;
// Where Coldsmoke's Pose keeps each number of a shape. The list is private there, so a test checks that it still matches.
export const CH = ['px', 'py', 'pz', 'yaw', 'pitch', 'roll', 'cyaw', 'cpitch', 'croll', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'le', 're', 'lc', 'rc', 'br', 'bw', 'bp', 'fn', 'ft', 'kn', 'kt', 'hy', 'hp'];
const C = Object.fromEntries(CH.map((n, i) => [n, i]));

// The board under the arm: nose ahead and a little up, base against the ribs, bindings out.
const CARRY = { q: (() => { const x = norm([0.05, 0.10, 1]), y = norm([-1, 0.12, 0.038]), z = norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]); return qbasis(x, [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z); })(), p: [-0.285, 1.10, 0.10] };
// And hanging from the feet on the chairlift, swung round so it clears the neighbours.
const HANG = { q: qmul(qaxis(Y, -0.62), qaxis(X, 0.16)), p: [0.0, 0.31, 0.53] };

export class Body extends Pose {
  solve(R, dt, env) {
    const f = this.foot = R.foot || null;
    if (f) {
      const go = sat(f.pace / 1.1); this.gait = damp(this.gait ?? 0, go, 9, dt); this.hurry = damp(this.hurry ?? 0, smooth(2.8, 4.8, f.pace), 6, dt);
      this.k = 1 - f.strap;                              // 1 on foot, 0 strapped in
    }
    super.solve(R, dt, env);
  }
  reset() { super.reset(); this.gait = this.hurry = 0; }

  live(R, dt, t) {
    super.live(R, dt, t);
    const { foot: f, out: o } = this; if (!f) return;
    this.hop = 0;                                        // no hopping on the spot with a board under your arm
    const { gait: g, hurry: h } = this, s = f.sit, stand = 1 - s, a = f.step * TAU, w = sat(this.k * 3), set = (k, v, by = w) => { o[C[k]] = lerp(o[C[k]], v, by); };
    const up = f.hop, breathe = sin(t * 1.7) * 0.004;
    // Weight goes over the standing leg, hips and shoulders turn against each other.
    set('px', 0.022 * g * cos(a) * stand + 0.02 * (1 - g) * sin(t * 0.35)); set('py', (0.915 - 0.012 * g - 0.03 * h - 0.022 * g * cos(2 * a + 0.5) * (1 + h) + breathe) * stand + 0.86 * s); set('pz', -0.015 * stand - 0.03 * s);
    set('yaw', 0.09 * g * sin(a) * stand); set('pitch', (0.05 + 0.03 * g + 0.10 * h + 0.3 * up) * stand - 0.10 * s); set('roll', 0.035 * g * cos(a) * stand);
    set('cyaw', -0.15 * g * sin(a) * stand + 0.05 * sin(t * 0.3) * (1 - g)); set('cpitch', 0.03 + 0.10 * h + 0.10 * s + breathe * 3); set('croll', -0.02 * g * cos(a));
    const swing = sin(a) * g * (0.17 + 0.12 * h);        // each arm goes with the other leg
    set('lx', lerp(0.13, 0.10, h) + 0.05 * s + 0.20 * up); set('ly', lerp(lerp(-0.50, -0.34, h), -0.40, s) + 0.3 * up); set('lz', lerp(0.06 - swing + 0.10 * h, 0.27, s)); set('le', 0.2 + 0.2 * h);
    set('rx', -0.14 - 0.05 * s); set('ry', lerp(-0.50, -0.40, s)); set('rz', lerp(0.06 + swing, 0.27, s)); set('re', 0.2);
    set('lc', 0.45); set('rc', 0.45); for (const k of ['br', 'bw', 'bp', 'fn', 'ft', 'kn', 'kt', 'hy', 'hp']) set(k, 0);
    // Down to the bindings: a knee bend with both hands at the feet.
    const u = f.strap, bend = smooth(0.42, 0.60, u) * (1 - smooth(0.86, 1, u));
    if (bend > 0) { const to = { py: 0.50, pz: -0.12, pitch: 0.95, cpitch: 0.42, cyaw: 0, yaw: 0, ly: -0.50, lz: 0.20, ry: -0.50, rz: 0.20, le: 0.3, re: 0.3, lx: lerp(0.10, -0.02, smooth(0.62, 0.8, u)) + 0.01 * sin(t * 19), rx: lerp(-0.10, 0.02, smooth(0.62, 0.8, u)) + 0.01 * cos(t * 17), hp: -0.1 }; for (const k in to) set(k, to[k], bend); }
  }

  feet(bq, bp) {
    const f = this.foot, on = super.feet(bq, bp); if (!f) return on;
    const { gait: g, hurry: h } = this, seat = f.sit > 0.01 ? super.feet(HANG.q, HANG.p) : null, u = f.strap;
    return [0, 1].map((i) => {
      const s = i ? -1 : 1, on1 = on[i], k = smooth(i ? 0.45 : 0.28, i ? 0.60 : 0.43, u);
      let F = this.tread(s, (f.step + (i ? 0.5 : 0)) % 1, f, g, h);
      if (seat) F = blend(F, seat[i], f.sit);
      if (k > 0) { F = blend(F, on1, k); F.p[1] += 0.11 * sin(PI * k) * (k < 1 ? 1 : 0); }
      F.toe = qrot(F.q, Z); return F;
    });
  }
  // One foot through one stride: 0 to `down` on the snow going back under the body, then lifted and swung ahead.
  tread(s, p, f, g, h) {
    const down = lerp(0.54, 0.28, h), len = 0.5 * down * stride(f.pace), a = JOINT.ankle; let z, lift = 0, tip;
    if (p < down) { const k = p / down; z = len * (1 - 2 * k); tip = -0.22 * (1 - smooth(0, 0.18, k)) + 0.55 * smooth(0.68, 1, k); }
    else { const k = (p - down) / (1 - down), e = smooth(0, 1, k); z = len * (2 * e - 1); lift = (0.085 + 0.13 * h) * sin(PI * Math.pow(k, 0.8)); tip = lerp(0.55 + 0.35 * h, -0.22, smooth(0.1, 0.9, k)); }
    z *= g; lift *= g; tip *= g;
    const x = s * lerp(0.115, 0.075, g), snow = this.snow ? this.snow(x, z) : 0; // the ground is not flat, and each foot finds its own height
    lift += f.hop * 0.42 * (s > 0 ? smooth(0, 0.5, f.hop) : f.hop);
    return { q: qmul(qaxis(Y, s * 0.13), qaxis(X, tip)), p: [x, a[1] - 0.02 + snow + lift + max(0, sin(tip)) * 0.13, z + a[2] + 0.02 + f.hop * 0.10 * s] };
  }

  body(R, dt, env) {
    if (this.foot) {
      const { pos } = R, near = env.heightAt ? (x, z) => { const w = add(pos, qrot(this.root, [x, 0, z])); return clamp(env.heightAt(w[0], w[2]) - pos[1], -0.35, 0.35); } : null;
      this.snow = near && this.foot.sit < 0.5 && !this.foot.hop && this.foot.strap < 0.3 ? near : null;
      if (this.snow) { const l = this.snow(0.1, 0), r = this.snow(-0.1, 0); this.sag = damp(this.sag ?? 0, Math.min(l, r, 0) * 0.8, 10, dt); } else this.sag = damp(this.sag ?? 0, 0, 10, dt);
      this.out[C.py] += this.sag;
    }
    super.body(R, dt, env);
  }
  // Standing up straight on a slope, not leaning with it.
  balance(R, dt) { const q = super.balance(R, dt); return this.foot && this.k > 0.02 ? qslerp(q, R.q, sat(this.k * 2)) : q; }

  // The right hand holds the board: under its lower edge, between the bindings.
  contacts(R, dt, env, bq, bp) {
    const f = this.foot; if (!f) return super.contacts(R, dt, env, bq, bp);
    const c = this.carry = { q: qmul(qaxis(Z, 0.03 * this.gait * cos(f.step * TAU)), CARRY.q), p: [CARRY.p[0], CARRY.p[1] + this.out[C.py] - 0.915 + 0.2 * f.hop, CARRY.p[2]] };
    const held = (1 - smooth(0.0, 0.18, f.strap)) * (1 - smooth(0.05, 0.5, f.sit)), G = this.grip[1];
    this.hold[0] = 0; this.hold[1] = held;
    if (held > 0) { G.at = [0.02, 0.004, 0.127]; G.p = add(c.p, qrot(c.q, G.at)); G.o = qrot(c.q, Z); G.n = qrot(c.q, Y); G.out = Z; }
  }
  onSnow(i, W, R, dt, env, lean) { if (!this.foot) return super.onSnow(i, W, R, dt, env, lean); this.skim[i] = 0; return W; }

  gaze(R, dt, env, inv) {
    const f = this.foot; if (!f || this.k < 0.02) return super.gaze(R, dt, env, inv);
    const t = this.clock, idle = 1 - this.gait, ahead = norm([0.45 * sin(t * 0.41) * sin(t * 0.17 + 1) * idle, -0.06 - 0.5 * smooth(0.3, 0.5, f.strap) * (1 - smooth(0.85, 1, f.strap)), 1]);
    if (!f.look || f.strap > 0) return ahead;
    const l = qrot(inv, f.look), front = smooth(-0.3, 0.5, l[2]); // you only look back so far over your shoulder
    return norm(mix3(ahead, [clamp(l[0], -0.95, 0.95), clamp(l[1], -0.6, 0.6), max(l[2], 0.3)], front * 0.8));
  }

  finish(R, dt, env) {
    const f = this.foot;
    if (f) { // where the board is: under the arm, on the chair, or on its way down to the snow
      const u = smooth(0.02, 0.30, f.strap), s = smooth(0.1, 0.9, f.sit); let b = this.carry;
      if (s > 0) b = blend(b, HANG, s);
      if (u > 0) { b = blend(b, { q: this.bq, p: this.bp }, u); b.p = add(b.p, [0, 0, 0.16 * sin(PI * u)]); }
      this.bq = b.q; this.bp = b.p;
    }
    super.finish(R, dt, env);
  }
}
const blend = (a, b, k) => ({ q: qslerp(a.q, b.q, k), p: mix3(a.p, b.p, k) });
