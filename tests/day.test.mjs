// A whole day by a computer that uses the same body as the player: walk, lift, strap in, ride down, walk on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountain } from './mountain.mjs';
import { Day } from '../js/day.js';
import { Person } from '../js/person.js';
import { Errand } from '../js/minds.js';
import { START, ways } from '../js/spots.js';
import { BOARDS } from '../js/boards.js';
import { Bus } from '../coldsmoke/js/bus.js';
import { RIDE } from '../coldsmoke/js/physics.js';

const { world, loop } = await mountain(7), FPS = 60;
const f = world.plan.marks.finish;

function someone(day, mind, at = START(world)) { return day.add(new Person({ name: 'Test', day, mind, board: BOARDS[0], bus: new Bus(), ...at })); }
function until(day, done, limit, each) { let t = 0; for (; t < limit && !done(); t += 1 / FPS) { day.step(1 / FPS); each?.(); } return t; }

test('the lift: chairs creep through the stations, fly in between, and never touch', () => {
  const { lift } = new Day(world, loop), up = (lift.lap / 2);
  assert.ok(up > 110 && up < 190, `a ride up takes ${up.toFixed(0)} s`);
  for (const t of [0, 31.7, 512.3]) {
    const at = Array.from({ length: lift.count }, (_, i) => ({ ...lift.chair(i, t) }));
    for (let i = 0; i < at.length; i++) { const a = at[i], b = at[(i + 1) % at.length]; assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 2.6, `chairs ${i} and ${i + 1} are ${Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z).toFixed(2)} m apart`); }
  }
  let jump = 0; const was = { ...lift.chair(3, 0) }; for (let t = 1 / 60; t < lift.lap; t += 1 / 60) { const c = lift.chair(3, t); jump = Math.max(jump, Math.hypot(c.x - was.x, c.y - was.y, c.z - was.z)); Object.assign(was, c); }
  assert.ok(jump < 0.27, `a chair moved ${jump.toFixed(2)} m in one frame`);
});

test('the whole loop: walk to the lift, up, strap in, down, walk on', () => {
  const day = new Day(world, loop), log = [], me = someone(day, null), before = { ...RIDE }; me.mind = new Errand(world, ways(world, day).loop);
  let deep = 0, wild = 0, last = me.pos.slice(), seat = 0;
  me.bus.on('doing', ({ doing }) => log.push([doing, day.time]));
  const t = until(day, () => me.mind.done, 900, () => {
    if (me.doing === 'walk') { deep = Math.max(deep, day.place.groundAt(me.pos[0], me.pos[2]) - me.pos[1]); }
    if (me.doing !== 'ride') wild = Math.max(wild, Math.hypot(me.pos[0] - last[0], me.pos[1] - last[1], me.pos[2] - last[2]));
    if (me.doing === 'sit') seat = Math.max(seat, me.high || 0);
    assert.ok(me.pos.every(Number.isFinite)); last = me.pos.slice();
  });
  const story = log.map(([a, b]) => `${a} ${b.toFixed(0)}`).join(', ');
  assert.ok(me.mind.done, `still ${me.doing} at ${me.pos.map((x) => x.toFixed(0))} after ${t.toFixed(0)} s: ${story}`);
  const order = log.map(([a]) => a).filter((a) => a !== 'hop'); assert.deepEqual(order.slice(0, 7), ['sit', 'walk', 'strap', 'set', 'ride', 'unstrap', 'walk'], story);
  assert.ok(seat > 5, `the chair only got ${seat.toFixed(1)} m over the snow`);
  assert.ok(deep < 0.35, `sank ${deep.toFixed(2)} m into the snow`);
  assert.ok(wild < 0.3, `moved ${wild.toFixed(2)} m in one frame on foot or on the lift`);
  const [run] = day.runs; assert.equal(day.runs.length, 1); assert.ok(run.finished && run.time > 40 && run.time < 240 && run.points >= 0, JSON.stringify(run));
  assert.ok(Math.abs(run.from - world.plan.lift.d0) < 60 && run.to > f, `rode from ${run.from} to ${run.to}`);
  assert.deepEqual(RIDE, before, 'the ride numbers were put back');
  console.log(`  ${story}\n  run: ${run.time.toFixed(1)} s, ${run.points} points, ${run.hits.length} crashes`);
});

test('the chair picks you up whenever you step in, and puts you down on your feet', () => {
  for (const wait of [0, 0.7, 1.4, 2.1, 2.8]) for (const b of [2.0, 2.6, 3.4]) {
    const day = new Day(world, loop), base = day.lift.stations.find((s) => s.o < 0); day.time = 100 + wait; const [x, z] = base.at(-1.2, b), me = someone(day, null, { x, z, heading: 0 });
    const t = until(day, () => me.doing === 'sit', 10); assert.ok(t < 5, `stood at ${b} for ${t.toFixed(1)} s after ${wait}`);
  }
});

test('nobody walks into a building, a tree or a tower', () => {
  const day = new Day(world, loop), { place } = day, lodge = world.plan.village[0];
  const me = someone(day, null, { x: lodge.x + 40, z: -lodge.d, heading: -Math.PI / 2 });
  me.mind = { think: () => ({ go: [-1, 0], run: true, use: false }) }; until(day, () => false, 14, () => assert.ok(!place.boxes.some((b) => { const dx = me.pos[0] - b.x, dz = me.pos[2] - b.z; return Math.abs(dx * b.c - dz * b.s) < b.w && Math.abs(dx * b.s + dz * b.c) < b.d; })));
  const T = world.trees.data; let near = 0; for (let i = 0; i < world.trees.n && near < 40; i += 97) { const o = i * 8, p = [T[o] + 0.05, 0, T[o + 2]]; if (T[o + 5] === 3) continue; place.clear(p); near++; }
  assert.ok(near > 10);
});

test('strapping in: not on the flat, not on the lift station, and you can change your mind', () => {
  const day = new Day(world, loop), said = [], me = someone(day, null); me.bus.on('nope', (e) => said.push(e.why));
  let want = { go: [0, 0], use: true, steer: 0, pitch: 0 }; me.mind = { think: () => want }; day.step(1 / 60); assert.deepEqual(said, ['flat']); assert.equal(me.doing, 'walk');
  const up = someone(day, null, { x: world.plan.cx ? world.lineX(2100) : 0, z: -2100, heading: 0.4 }); let use = true; up.mind = { think: () => ({ go: [0, 0], use, steer: 0, pitch: 0 }) };
  day.step(1 / 60); use = false; until(day, () => up.doing === 'set', 5); assert.equal(up.doing, 'set');
  const at = up.pos.slice(); until(day, () => false, 5); assert.ok(Math.hypot(up.pos[0] - at[0], up.pos[2] - at[2]) < 0.01, 'stands still until pushing off');
  use = true; day.step(1 / 60); use = false; until(day, () => up.doing === 'walk', 5); assert.equal(up.doing, 'walk'); assert.equal(day.runs.length, 0, 'no run was counted');
});

test('stopping half way down: brake, step out, walk', () => {
  const day = new Day(world, loop), me = someone(day, null, { x: world.lineX(2150), z: -2150, heading: 0 }); let want = { go: [0, 0], use: true, steer: 0, pitch: 0 }; me.mind = { think: () => want };
  day.step(1 / 60); want = { go: [0, 0], use: false, steer: 0, pitch: 1 }; until(day, () => me.doing === 'ride', 5); until(day, () => false, 4); assert.ok(me.R.speed > 10, `only ${me.R.speed}`);
  want = { ...want, use: true }; day.step(1 / 60); want = { ...want, use: false }; const t = until(day, () => me.doing === 'walk', 20); assert.equal(me.doing, 'walk'); assert.ok(t < 12, `took ${t} s to stop`);
  assert.equal(day.runs.length, 1); assert.equal(day.runs[0].finished, false);
});
