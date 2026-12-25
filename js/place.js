// Where you can stand, and what is in the way, for anyone on foot.
//
// Coldsmoke draws all of this but only tells the ride about it roughly (a building is one big circle there), so the walls,
// the packed snow of the lift stations and the nets are measured again here. The numbers are Coldsmoke's own: see WISHES.md.
//
//   groundAt(x, z)            height of the snow, the kickers and the lift stations
//   clear(p, r)               push a point out of everything solid; changes p, returns whether it touched anything
//   net(ax, az, bx, bz)       does this step cross a net?
//   indoors(x, y, z)          inside a building (for the camera)
//   flat(x, z)                standing on a lift station, where nobody straps in
import { Noise } from '../coldsmoke/js/noise.js';
import { trunkRadius, TREE } from '../coldsmoke/js/world.js';
import { lerp, sat, smooth } from '../coldsmoke/js/math.js';

const HUB = 4.1;                        // height of the rope over a station's floor
// Half the width of the pen beyond the finish, by metres past the line.
const PEN = [[-46, 21], [-30, 18.4], [-15, 16.4], [-2, 15.4], [12, 16.2], [28, 18.0], [44, 19.6], [60, 20.6], [76, 20.0], [88, 14.0], [93, 5]];

export class Place {
  constructor(world, loop) {
    this.world = world; const { plan } = world, L = plan.lift;
    this.people = null;                 // Coldsmoke's crowd: eight numbers each, x y z first
    const dx = L.at(L.d1) - L.at(L.d0), dz = -(L.d1 - L.d0), l = Math.hypot(dx, dz);
    this.dir = [dx / l, 0, dz / l]; this.side = [dz / l * -1, 0, dx / l]; // down the lift, and to the right of that
    const yaw = Math.atan2(-this.dir[0], -this.dir[2]), T = loop.T, half = loop.n / 2;
    // The rope's height where it meets each wheel, from the loop itself.
    this.stations = [station(world, this, L.d0 + 1.4, T[1], 1), station(world, this, L.d1 - 1.4, T[half * 5 + 1], -1)];
    this.boxes = []; this.rounds = []; this.rails = [];
    const box = (x, z, w, d, turn, top) => this.boxes.push({ x, z, w: w / 2, d: d / 2, c: Math.cos(turn), s: Math.sin(turn), r: Math.hypot(w, d) / 2, top });
    for (const v of plan.village) { const y = world.terrainAt(v.x, -v.d); box(v.x, -v.d, v.w + 0.3, v.l + 0.3, v.yaw, y + v.floors * 3 + 4); }
    for (const s of this.stations) {
      for (const k of [-2.2, 2.2]) { const p = [s.x - this.dir[0] * k, s.z - this.dir[2] * k]; box(p[0], p[1], 1.9, 1.7, yaw, s.y + 4); }
      const [hx, hz] = s.o > 0 ? s.at(10.6, 0) : s.at(-1.5, 6.4); box(hx, hz, 2.8, 3.2, yaw, s.y + 3);
      const [px, pz] = s.o > 0 ? s.at(8.6, 4.0) : s.at(6.5, 6.0); this.rounds.push([px, pz, 0.35]);
      if (s.o < 0) for (const b of [-1.4, 0.9, 3.4]) this.rails.push([...s.at(3, b), ...s.at(12.6, b)]);
    }
    for (const d of L.towers) this.rounds.push([L.at(d), -d, 0.62]);
    const f = this.finish = plan.marks.finish, cx = (d) => plan.at(plan.cx, d);
    for (const s of [-1, 1]) { this.rounds.push([cx(f) + s * 12.8, -f, 1.0]); for (const a of [-1.25, 1.25]) this.rounds.push([cx(f - 0.5) - 16.2 + a, -(f - 0.5), 0.2]); }
    for (const [u, o, turn] of [[25.5, 6, 0], [-26, 14, 1], [26.5, 24, 0], [-27, 32, 1]]) { // the counters in the tents
      const a = turn ? -Math.PI / 2 + 0.2 : Math.PI / 2 - 0.15, x = cx(f + o) + u + 1.05 * Math.sin(a), z = -(f + o) + 1.05 * Math.cos(a); box(x, z, 3.0, 0.8, a, world.terrainAt(x, z) + 1);
    }
    this.nets = [];
    for (const s of [-1, 1]) { let was = null; for (let o = -46; o <= 93; o += 3.475) { const p = [cx(f + o) + s * pen(o), -(f + o)]; if (was) this.nets.push([...was, ...p]); was = p; } this.nets.push([...was, cx(f + 94), -(f + 94)]); }
  }

  groundAt = (x, z) => { let y = this.world.heightAt(x, z); for (const s of this.stations) if (Math.abs(x - s.x) < 24 && Math.abs(z - s.z) < 24) y = Math.max(y, s.ground(x, z)); return y; };
  flat(x, z) { return this.stations.some((s) => Math.abs(x - s.x) < 24 && Math.abs(z - s.z) < 24 && s.ground(x, z) > this.world.heightAt(x, z) + 0.05); }

  clear(p, r = 0.3) {
    let hit = false; const { world } = this, push = (x, z, R) => { const dx = p[0] - x, dz = p[2] - z, q = dx * dx + dz * dz; if (q >= R * R) return; const l = Math.sqrt(q) || 1e-3; p[0] = x + (dx / l) * R; p[2] = z + (dz / l) * R; hit = true; };
    for (const b of this.boxes) {
      const dx = p[0] - b.x, dz = p[2] - b.z; if (dx * dx + dz * dz > (b.r + r) ** 2) continue;
      const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, ex = Math.max(Math.abs(u) - b.w, 0), ez = Math.max(Math.abs(v) - b.d, 0); let U = u, V = v; // into the box's own frame
      if (ex || ez) { const l = Math.hypot(ex, ez); if (l >= r) continue; const k = r / l; U = Math.sign(u) * (Math.min(Math.abs(u), b.w) + ex * k); V = Math.sign(v) * (Math.min(Math.abs(v), b.d) + ez * k); }
      else if (b.w - Math.abs(u) < b.d - Math.abs(v)) U = Math.sign(u || 1) * (b.w + r); else V = Math.sign(v || 1) * (b.d + r);
      p[0] = b.x + U * b.c + V * b.s; p[2] = b.z + V * b.c - U * b.s; hit = true;
    }
    for (const [x, z, R] of this.rounds) push(x, z, R + r);
    for (const [ax, az, bx, bz] of this.rails) { const dx = bx - ax, dz = bz - az, t = sat(((p[0] - ax) * dx + (p[2] - az) * dz) / (dx * dx + dz * dz)); push(ax + dx * t, az + dz * t, 0.05 + r); }
    const { trees, rocks } = world;
    world.treesNear(p[0], p[2], 1.4, (i) => { const o = i * 8, D = trees.data; if (D[o + 5] !== TREE.SAPLING) push(D[o], D[o + 2], trunkRadius(D[o + 3]) + r); });
    world.rocksNear(p[0], p[2], 5, (i) => { const o = i * 8, D = rocks.data; push(D[o], D[o + 2], D[o + 3] * 0.94 + r); });
    if (this.people) for (let o = 0; o < this.people.length; o += 8) if (Math.abs(p[0] - this.people[o]) < 1 && Math.abs(p[2] - this.people[o + 2]) < 1) push(this.people[o], this.people[o + 2], 0.26 + r);
    return hit;
  }

  net(ax, az, bx, bz) {
    if (Math.abs(-az - this.finish) > 110) return false;
    return this.nets.some(([cx, cz, dx, dz]) => { const s = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0; });
  }

  indoors(x, y, z) { return this.boxes.some((b) => { const dx = x - b.x, dz = z - b.z; return dx * dx + dz * dz < (b.r + 1) ** 2 && y < b.top && Math.abs(dx * b.c - dz * b.s) < b.w + 0.3 && Math.abs(dx * b.s + dz * b.c) < b.d + 0.3; }); }
}

function pen(o) { let i = 0; while (i < PEN.length - 2 && o > PEN[i + 1][0]) i++; return lerp(PEN[i][1], PEN[i + 1][1], sat((o - PEN[i][0]) / (PEN[i + 1][0] - PEN[i][0]))); }

// Snow pushed up into a level platform, the way station() in Coldsmoke's props.js builds it. o: +1 the top station, -1 the base.
// at(out, right): metres away from the lift, metres to the right as you look down the hill.
function station(world, { dir, side }, d, rope, o) {
  const x = world.plan.lift.at(d), z = -d, y = rope - HUB, N = new Noise(Math.round(d)), [a0, a1, b0, b1] = o > 0 ? [-8.5, 13, -5, 5] : [-8.5, 9, -5, 8.6], { max, min, hypot, abs } = Math;
  return {
    x, y, z, o, at: (out, b) => [x - dir[0] * o * out + side[0] * b, z - dir[2] * o * out + side[2] * b],
    ground(px, pz) {
      const dx = px - x, dz = pz - z, a = -(dx * dir[0] + dz * dir[2]) * o, b = dx * side[0] + dz * side[2], q = 1.6, ex = max(a0 + q - a, a - a1 + q), ey = max(b0 + q - b, b - b1 + q), sd = hypot(max(ex, 0), max(ey, 0)) + min(max(ex, ey), 0) - q;
      const t = world.terrainAt(px, pz), f = max(sd + 0.5, 0), s = y - (f < 1 ? f * f * 0.7 : f * 1.4 - 0.7), k = max(0.5 - abs(s - t), 0) / 0.5, e = max(s, t) + k * k * 0.12;
      return e > t + 0.02 ? e + (N.n2(px * 0.7, pz * 0.7) * 0.10 + N.n2(px * 2.3, pz * 2.3) * 0.03) * smooth(0, 0.4, e - t) : e;
    },
  };
}
