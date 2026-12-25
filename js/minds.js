// What steers a person: hands on a keyboard, or a computer. (A friend on another computer will be the third.) See person.js.
import { Autopilot } from '../coldsmoke/js/autopilot.js';
import { clamp } from '../coldsmoke/js/math.js';

// The player. `keys` is Coldsmoke's Input, `use` a function that says whether the hands key was pressed, `eyes` where the camera looks.
export class Hands {
  constructor({ use, eyes }) { this.use = use; this.eyes = eyes; this.keys = null; this.out = { go: [0, 0], run: false, use: false, steer: 0, pitch: 0, jump: false, grab: null, boost: false, look: null }; }
  think(me) {
    const { out, keys, eyes } = this; if (!keys) return out;
    const s = Math.sin(eyes.yaw), c = Math.cos(eyes.yaw); // on foot, forward is where you are looking
    out.go[0] = s * keys.pitch + c * keys.steer; out.go[1] = -c * keys.pitch + s * keys.steer;
    out.run = keys.boost; out.use = this.use(); out.steer = keys.steer; out.pitch = keys.pitch; out.jump = keys.jump; out.grab = keys.grab; out.boost = keys.boost;
    out.look = me.doing === 'ride' ? null : eyes.dir;
    return out;
  }
}

// A computer with a list of things to do: { to: [x, z], run }, { lift: true } (wait to be picked up, and ride to the top),
// { strap: true }, { ride: true } (all the way to the bottom), { wait: seconds }.
export class Errand {
  constructor(world, list, { seed = 1, tricks = true, skill = 1 } = {}) { this.list = list; this.pilot = new Autopilot(world, { seed, tricks, skill }); this.t = 0; this.stuck = 0; this.side = 1; }
  get done() { return !this.list.length; }
  next() { this.list.shift(); this.t = this.stuck = 0; }
  think(me, dt) {
    const want = { go: [0, 0], run: false, use: false, steer: 0, pitch: 0, jump: false, grab: null, boost: false, look: null }, job = this.list[0]; this.t += dt;
    if (!job) return want;
    if (job.wait !== undefined) { if (this.t > job.wait) this.next(); return want; }
    if (job.to) {
      if (me.doing !== 'walk') return want;
      const dx = job.to[0] - me.pos[0], dz = job.to[1] - me.pos[2], l = Math.hypot(dx, dz);
      if (l < (job.near ?? 0.6)) { this.next(); return want; }
      // Something in the way? Try going round it, one side and then the other.
      this.stuck = me.walkR.foot.pace < 0.6 && this.t > 0.6 ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.5);
      if (this.stuck > 2.5) { this.side = -this.side; this.stuck = 0.01; }
      const a = Math.atan2(dx, -dz) + (this.stuck > 0.3 ? this.side * 1.2 : 0), k = clamp(l, 0.4, 1);
      want.go = [Math.sin(a) * k, -Math.cos(a) * k]; want.run = !!job.run; return want;
    }
    if (job.lift) { if (me.doing === 'walk' && this.sat) { this.sat = false; this.next(); } else if (me.doing === 'sit') this.sat = true; return want; }
    if (job.strap) { if (me.doing === 'set') this.next(); else want.use = me.doing === 'walk' && this.t > 0.5; return want; }
    if (job.ride) {
      if (me.doing === 'set') { want.pitch = 1; return want; }
      if (me.doing === 'ride') { Object.assign(want, this.pilot.control(me.R, dt), { go: [0, 0], use: me.ride.still && me.R.t > 2 }); return want; }
      if (me.doing === 'walk') this.next();
    }
    return want;
  }
}
