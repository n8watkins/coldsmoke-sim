// Someone on the mountain. You, a stranger and a friend on another computer are all this same thing; the only difference is
// the mind that steers them. A mind has one method:
//
//   think(person, dt, day) -> want
//     want.go      [x, z] which way to walk, length 0 to 1        want.run   hurry
//     want.use     pressed just now: strap in, step out, hop off
//     want.steer pitch jump grab boost                            what the rider does, exactly as in Coldsmoke
//     want.look    [x, y, z] what they are looking at, or null
//
// What they are doing (person.doing):
//   walk   on foot            sit    on the chairlift (person.sat = { chair, seat })       hop    over a net
//   strap  putting the board on      set    strapped in, waiting        ride   riding      unstrap  taking it off
//
// person.R has the shape of Coldsmoke's rider state whatever they are doing, so its body, snow, sound and camera work on foot
// as well. On foot R.foot says how: see body.js. A person needs no graphics.
import { Ride } from './ride.js';
import { clamp, damp, lerp, norm, qbasis, qslerp, sat, smooth, wrapPi } from '../coldsmoke/js/math.js';

export const WALK = 2.2, RUN = 5.2;     // m/s
const STRAP = 1.9, UNSTRAP = 1.3;       // seconds
const STEEP = 1.5;                      // metres up or down per metre along that nobody walks
const NOTHING = { go: [0, 0], run: false, use: false, steer: 0, pitch: 0, jump: false, grab: null, boost: false, look: null };

// Facing h (0 straight down the hill, + right), standing up straight: left side on +x, face on +z.
export const facing = (h) => qbasis([-Math.cos(h), 0, -Math.sin(h)], [0, 1, 0], [Math.sin(h), 0, -Math.cos(h)]);

const onFoot = () => ({
  mode: 'ready', t: 0, time: 0, pos: [0, 0, 0], vel: [0, 0, 0], speed: 0, q: [0, 0, 0, 1], n: [0, 1, 0],
  d: 0, u: 0, altitude: 0, groundY: 0, height: 0, edge: 0, toe: 0, carve: 0, slip: 0, crouch: 0, absorb: 0, tuck: 0, brake: 0,
  isSwitch: false, surface: 'powder', powder: 0.3, wobble: 0, immune: 0, heading: 0, zone: '', boost: 0, boosting: false, score: 0,
  air: { t: 0, eta: 0, apex: 0, spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: null, big: false, free: false, landing: [0, 0, 0] },
  grind: { kind: null, t: 0, style: '50-50', balance: 0, left: 0 }, crash: { t: 0, what: null, impact: 0, spin: 0 },
  combo: { points: 0, mult: 1, timer: 0, names: [] },
  // step: 0..1, one full stride. pace: m/s over the ground. strap: 0 board under the arm, 1 on the feet. sit: 0 standing, 1 on a chair.
  foot: { step: 0, pace: 0, strap: 0, sit: 0, hop: 0, look: null },
});

export class Person {
  constructor({ name = '', mind, day, board, x = 0, z = 0, heading = 0, bus }) {
    Object.assign(this, { name, mind, board, bus, heading });
    this.ride = new Ride(day.world, bus); this.walkR = this.R = onFoot(); this.doing = 'walk'; this.t = 0;
    this.pos = [x, day.place.groundAt(x, z), z]; this.vel = [0, 0]; this.sat = null; this.shoved = 0; this.runs = [];
    this.walkR.q = facing(heading); this.publish(day, 0);
  }

  is(doing) { this.doing = doing; this.t = 0; this.bus.emit('doing', { who: this, doing }); }

  step(dt, day) {
    const want = this.mind?.think(this, dt, day) || NOTHING; this.t += dt; this.walkR.foot.look = want.look;
    this['_' + this.doing](want, dt, day);
    if (this.R === this.walkR) this.publish(day, dt); else for (let i = 0; i < 3; i++) this.pos[i] = this.R.pos[i];
  }

  // ---- on foot --------------------------------------------------------------------------------------
  _walk(want, dt, day) {
    const { place, lift } = day, { pos, vel, walkR: { foot } } = this;
    let [gx, gz] = want.go; const l = Math.hypot(gx, gz); if (l > 1) { gx /= l; gz /= l; }
    if (this.shoved > 0) { this.shoved = l < 0.2 ? this.shoved - dt : 0; if (l < 0.2) { gx = Math.sin(this.heading) * 0.8; gz = -Math.cos(this.heading) * 0.8; } } // off the chair and out of the way of the next one
    const top = want.run ? RUN : WALK, k = 1 - Math.exp(-(l > 0.05 ? 7 : 11) * dt);
    vel[0] += (gx * top - vel[0]) * k; vel[1] += (gz * top - vel[1]) * k;
    this.move(dt, place);
    foot.strap = 0; foot.sit = damp(foot.sit, 0, 9, dt);
    const near = lift.stations.find((s) => Math.abs(pos[0] - s.x) < 16 && Math.abs(pos[2] - s.z) < 16);
    if (near) {
      const got = near.o < 0 && !this.shoved && lift.scoop(pos, day.time);
      if (got) { this.sat = got; lift.take(this, got.chair, got.seat); this.is('sit'); return; }
      lift.shove(pos, day.time, 2.5 * dt);
    }
    if (want.use) { if (this.canStrap(day)) this.strapIn(day); else this.bus.emit('nope', { who: this, why: this.pos[2] < -(day.world.plan.marks.finish - 25) ? 'flat' : 'floor' }); }
  }

  // One step over the ground: slower uphill, round what is in the way, over a net if there is one.
  move(dt, place) {
    const { pos, vel, walkR: { foot } } = this, v = Math.hypot(vel[0], vel[1]), y0 = pos[1];
    if (v < 0.02) { foot.pace = damp(foot.pace, 0, 12, dt); pos[1] = damp(pos[1], place.groundAt(pos[0], pos[2]), 14, dt); return; }
    const ux = vel[0] / v, uz = vel[1] / v, rise = (place.groundAt(pos[0] + ux * 0.6, pos[2] + uz * 0.6) - place.groundAt(pos[0], pos[2])) / 0.6;
    const len = v * dt / (1 + 1.6 * Math.max(rise, 0) + 0.5 * Math.max(-rise - 0.2, 0)), was = [pos[0], pos[2]];
    const ok = (dx, dz) => { const r = Math.hypot(dx, dz) || 1e-6, a = 0.5 / r, g = place.groundAt(was[0], was[1]); return Math.abs(place.groundAt(was[0] + dx * a, was[1] + dz * a) - g) < STEEP * 0.5; };
    let mx = ux * len, mz = uz * len;
    if (!ok(mx, mz)) { if (ok(mx, 0)) mz = 0; else if (ok(0, mz)) mx = 0; else mx = mz = 0; }
    if (place.net(was[0], was[1], was[0] + ux * 0.45, was[1] + uz * 0.45)) { this.over = { x: was[0], y: y0, z: was[1], to: [was[0] + ux * 1.5, was[1] + uz * 1.5] }; this.heading = Math.atan2(ux, -uz); this.is('hop'); return; }
    pos[0] += mx; pos[2] += mz; place.clear(pos);
    pos[0] = clamp(pos[0], -230, 230); pos[2] = clamp(pos[2], -3900, 40);
    pos[1] = damp(pos[1], place.groundAt(pos[0], pos[2]), 18, dt);
    const went = Math.hypot(pos[0] - was[0], pos[2] - was[1]) / Math.max(dt, 1e-4);
    foot.pace = damp(foot.pace, Math.min(went, v), 14, dt);
    foot.step = (foot.step + foot.pace * dt / stride(foot.pace)) % 1;
    if (v > 0.25) this.heading = wrapPi(this.heading + clamp(wrapPi(Math.atan2(ux, -uz) - this.heading), -9 * dt, 9 * dt));
  }

  // One leg and then the other over a net.
  _hop(want, dt, { place }) {
    const { over: o, pos, walkR: { foot } } = this, k = Math.min(this.t / 0.95, 1), e = smooth(0.1, 0.9, k);
    pos[0] = lerp(o.x, o.to[0], e); pos[2] = lerp(o.z, o.to[1], e);
    foot.hop = Math.sin(Math.PI * smooth(0.05, 0.95, k)); foot.pace = 0;
    pos[1] = lerp(o.y, place.groundAt(pos[0], pos[2]), e) + foot.hop * 1.12;
    if (k >= 1) { foot.hop = 0; this.vel[0] = this.vel[1] = 0; this.is('walk'); }
  }

  // ---- on the lift --------------------------------------------------------------------------------
  _sit(want, dt, day) {
    const { lift } = day, { foot } = this.walkR, a = lift.seat(this.sat.chair, this.sat.seat, day.time), k = 1 - Math.exp(-(4 + 40 * sat(this.t - 0.5)) * dt), { pos } = this;
    foot.sit = damp(foot.sit, 1, 6, dt); foot.pace = 0;
    pos[0] += (a.x - pos[0]) * k; pos[1] += (a.y - pos[1]) * k; pos[2] += (a.z - pos[2]) * k;
    this.heading += wrapPi(a.heading - this.heading) * (1 - Math.exp(-7 * dt));
    this.high = a.high;
    const up = a.s > lift.off && a.s < lift.top + 3;
    if (up || (want.use && a.high < 1.7)) { // up you get: on your feet, and on out of the way
      lift.leave(this.sat.chair, this.sat.seat); this.sat = null; this.shoved = up ? 4.6 : 1.2; this.vel = [Math.sin(this.heading) * 1.5, -Math.cos(this.heading) * 1.5];
      if (up) this.heading = wrapPi(this.heading - 0.12); this.is('walk'); this.bus.emit(up ? 'top' : 'off', { who: this });
    }
  }

  // ---- board on, board off --------------------------------------------------------------------------
  canStrap({ place, world }) { const [x, , z] = this.pos; return !place.flat(x, z) && -z < world.plan.marks.finish - 25 && !place.indoors(x, this.pos[1], z); }
  strapIn() {
    const { ride, pos } = this; this.vel[0] = this.vel[1] = 0;
    ride.strapIn({ x: pos[0], z: pos[2], heading: this.heading, board: this.board }); this.fromQ = this.walkR.q.slice(); this.is('strap');
  }
  _strap(want, dt) {
    const { walkR: R, ride } = this, k = Math.min(this.t / STRAP, 1);
    R.foot.strap = k; R.foot.pace = damp(R.foot.pace, 0, 10, dt); R.q = qslerp(this.fromQ, ride.R.q, smooth(0, 0.35, k)); this.tilt = ride.R.n;
    this.pos[1] = damp(this.pos[1], ride.R.pos[1], 12, dt); this.heading = ride.R.heading;
    if (k >= 1) { this.R = ride.R; this.is('set'); }
  }
  _set(want, dt, day) {
    this.ride.step(want, dt); // breathing and balance only: nothing moves until they push off
    if (want.use) return this.stepOut(day);
    if (want.pitch > 0.35 || want.jump) { this.ride.go(); this.is('ride'); this.ride.step(want, dt); this.stopping = false; }
  }
  // "Stop and step out" is one press: they brake first if they have to.
  braking(want) { return this.stopping ? { ...want, steer: 0, pitch: -1, jump: false, grab: null, boost: false } : want; }
  _ride(want, dt, day) {
    const { ride } = this, moving = Math.hypot(want.go[0], want.go[1]) > 0.3;
    if (want.use) this.stopping = !this.stopping;
    ride.step(this.braking(want), dt);
    if (ride.still ? want.use || moving : this.stopping && ride.slow) this.stepOut(day);
  }
  stepOut(day) {
    const out = this.ride.stepOut(), R = this.walkR, from = this.ride.R;
    this.pos = [out.x, out.y, out.z]; this.heading = out.heading; this.vel = [out.vel[0], out.vel[2]]; this.stopping = false;
    this.fromQ = from.q.slice(); R.q = from.q.slice(); this.tilt = from.n.slice(); R.foot.strap = 1; R.foot.sit = 0; R.foot.pace = 0; this.R = R; this.is('unstrap');
    if (out.rode) { const run = { ...out, who: this.name, at: day.time }; this.runs.push(run); this.bus.emit('run', run); }
  }
  _unstrap(want, dt, { place }) {
    const { pos, vel, walkR: R } = this, k = Math.min(this.t / UNSTRAP, 1), stop = Math.exp(-6 * dt);
    vel[0] *= stop; vel[1] *= stop; pos[0] += vel[0] * dt; pos[2] += vel[1] * dt; place.clear(pos); pos[1] = damp(pos[1], place.groundAt(pos[0], pos[2]), 18, dt);
    R.foot.strap = 1 - k; R.q = qslerp(this.fromQ, facing(this.heading), smooth(0.72, 1, k)); // upright once the board is off the snow
    if (k >= 1) this.is('walk');
  }

  // What everybody else sees of someone on foot.
  publish({ world, place }, dt) {
    const R = this.walkR, { pos } = this, { plan } = world, strapped = R.foot.strap > 0;
    if (!strapped) R.q = facing(this.heading);
    if (dt > 0) for (let i = 0; i < 3; i++) R.vel[i] = (pos[i] - R.pos[i]) / dt;
    if (Math.hypot(...R.vel) > 40) R.vel.fill(0);
    for (let i = 0; i < 3; i++) R.pos[i] = pos[i];
    R.speed = Math.hypot(...R.vel); R.d = -pos[2]; R.u = pos[0] - plan.at(plan.cx, R.d); R.altitude = pos[1] + 1480; R.heading = this.heading; R.t += dt;
    R.groundY = place.groundAt(pos[0], pos[2]); R.height = Math.max(0, pos[1] - R.groundY);
    const g = strapped ? this.tilt : [0, 1, 0], k = 1 - Math.exp(-8 * dt); R.n = norm([lerp(R.n[0], g[0], k), lerp(R.n[1], g[1], k), lerp(R.n[2], g[2], k)]);
  }
}
// Metres covered by a left and a right step together.
export const stride = (v) => 0.67 + 0.4 * Math.min(v, RUN);
