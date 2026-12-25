// The hand-over to Coldsmoke's riding, both ways. This is the only file that touches Coldsmoke's physics: when the two games
// are folded together, this is the seam.
//
//   const ride = new Ride(world, bus)
//   ride.strapIn({ x, z, heading, board })   stand strapped in, across the hill. Nothing is counted yet
//   ride.go()                                push off. From here Coldsmoke counts the seconds and the points
//   ride.step(keys, dt)                      keys as Coldsmoke's own input gives them
//   ride.stepOut()                           -> { x, y, z, heading, vel, time, points, finished, from, to, top, best, hits }
//
//   ride.R           Coldsmoke's rider state, for drawing, sound, snow and camera
//   ride.stage       'set' (strapped in, not moving yet) or 'riding'
//   ride.still       true once the run is over and the board has stopped
//
// A board is { name, outfit, ride }: `outfit` picks the drawing on it, `ride` holds the numbers of RIDE that this board changes.
// All riders share RIDE, so each one's numbers go in just before their step and come out right after.
import { Physics, RIDE } from '../coldsmoke/js/physics.js';
import { trunkRadius, TREE } from '../coldsmoke/js/world.js';
import { clamp, qrot, wrapPi } from '../coldsmoke/js/math.js';

const FACING = 1.15;                    // as far off straight down the hill as anybody can set off, radians

// Coldsmoke's rider, except that here you get up where you fell, and may stand about for as long as you like.
class Boarder extends Physics {
  respawn(d) {
    const fell = this.state.mode === 'crash' && this.clear(this.c[0], this.c[2]) ? [this.c[0], this.c[2]] : null;
    this.stayed = !!fell;
    super.respawn(d);
    if (fell) this.settle(fell[0], fell[1], this.yaw, RIDE.respawnSpeed * 0.5);
  }
  stranded(h) { const p = this.state.mode === 'air' ? this.c : this.p; return Math.abs(p[0]) > 232 || -p[2] > 3930 ? super.stranded(h) : false; }

  // On the snow at x, z, pointing along yaw.
  settle(x, z, yaw, speed) {
    const { p, v, up, N } = this;
    p[0] = x; p[1] = this.world.heightAt(x, z); p[2] = z; this.yaw = yaw; this.stuckD = -z; this.stuckT = 0;
    this.snowNormal(x, z, yaw, 0.85, up); for (let i = 0; i < 3; i++) N[i] = up[i];
    this.planeAxes(yaw, N); for (let i = 0; i < 3; i++) v[i] = this.F[i] * speed;
  }
  // Room to get up in.
  clear(x, z) {
    const { world: w } = this; let ok = Math.abs(x) < 225 && !this.overGap([x, 0, z]) && w.deckAt(x, z) < 0;
    w.treesNear(x, z, 1.6, (i, q) => { const o = i * 8, D = w.trees.data; if (D[o + 5] !== TREE.SAPLING && Math.sqrt(q) < trunkRadius(D[o + 3]) + 0.7) ok = false; });
    w.rocksNear(x, z, 5.5, (i, q) => { if (Math.sqrt(q) < w.rocks.data[i * 8 + 3] + 0.8) ok = false; });
    for (let i = 0; i < w.posts.length; i += 4) if (Math.hypot(x - w.posts[i], z - w.posts[i + 2]) < w.posts[i + 3] + 0.8) ok = false;
    return ok;
  }
}

export class Ride {
  constructor(world, bus) {
    this.world = world; this.bus = bus; this.me = new Boarder(world, bus); this.R = this.me.state;
    this.stage = 'off'; this.hits = []; this.board = null; this.result = null;
    bus.on('crash', (e) => { if (this.stage === 'riding') this.hits.push({ what: e.what, impact: e.impact, x: this.R.pos[0], z: this.R.pos[2] }); });
    bus.on('finish', (r) => { this.result = r; });
  }

  // The nearest way down to the way you are facing.
  static heading(h) { return clamp(wrapPi(h), -FACING, FACING); }

  strapIn({ x, z, heading, board }) {
    const { me } = this;
    this.board = board; this.hits.length = 0; this.result = null; this.stage = 'set'; this.from = -z;
    me.reset(); me.settle(x, z, Ride.heading(heading), 0); me.publish(0);
    return this.R;
  }

  go() {
    if (this.stage !== 'set') return;
    const { me } = this, { yaw } = me, [x, , z] = me.p;
    me.start(); me.settle(x, z, yaw, RIDE.startRoll);
    this.stage = 'riding';
  }

  step(keys, dt) {
    const mine = this.board?.ride || {}, was = {};
    for (const k in mine) { was[k] = RIDE[k]; RIDE[k] = mine[k]; }
    try { this.me.step(keys, dt); } finally { Object.assign(RIDE, was); }
  }

  get still() { return this.stage === 'riding' && this.R.mode === 'finish' && this.R.speed < 0.6 && this.R.t > 1; }
  get slow() { return this.stage === 'riding' && (this.R.mode === 'ground' || this.R.mode === 'finish') && this.R.speed < 8; }

  stepOut() {
    const { R, me, stage } = this, toes = qrot(R.q, [0, 0, 1]), rode = stage === 'riding', r = this.result || (rode ? me.tricks.results() : null);
    this.stage = 'off';
    return {
      x: R.pos[0], y: R.pos[1], z: R.pos[2], heading: Math.atan2(toes[0], -toes[2]), vel: R.vel.slice(), rode,
      time: r ? r.time : 0, points: r ? r.score : 0, top: r ? r.topSpeed : 0, best: r ? r.bestTrick : null,
      finished: !!this.result, from: this.from, to: R.d, hits: this.hits.slice(),
    };
  }
}
