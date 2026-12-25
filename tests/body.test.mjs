// The body on foot leans on things that are private to Coldsmoke's js/pose.js. If a newer Coldsmoke moves them, say so here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mountain } from './mountain.mjs';
import { Body, CH } from '../js/body.js';
import { Day } from '../js/day.js';
import { Person } from '../js/person.js';
import { Errand } from '../js/minds.js';
import { START, ways } from '../js/spots.js';
import { BOARDS } from '../js/boards.js';
import { Bus } from '../coldsmoke/js/bus.js';
import { qrot, add } from '../coldsmoke/js/math.js';

test('the list of numbers in a pose is still the one we know', () => {
  const src = fs.readFileSync(new URL('../coldsmoke/js/pose.js', import.meta.url), 'utf8'), list = src.slice(src.indexOf('const CH = ['), src.indexOf('];', src.indexOf('const CH = [')));
  assert.deepEqual([...list.replace(/\/\/.*$/gm, '').matchAll(/'(\w+)'/g)].map((m) => m[1]), CH);
});

test('through a whole day nothing in the body breaks, and on foot the feet stay on the snow', async () => {
  const { world, loop } = await mountain(7), day = new Day(world, loop), body = new Body(), me = day.add(new Person({ name: 'Test', day, board: BOARDS[0], bus: new Bus(), ...START(world) }));
  me.mind = new Errand(world, ways(world, day).loop); const env = { heightAt: day.place.groundAt }; let deep = 0, high = 0, steps = 0, slide = 0, was = null;
  for (let t = 0; t < 600 && !me.mind.done; t += 1 / 60) {
    day.step(1 / 60); body.solve(me.R, 1 / 60, me.doing === 'ride' ? world : env);
    assert.ok(body.m.every(Number.isFinite), `a bone went missing while they ${me.doing}`);
    if (me.doing !== 'walk' || me.t < 1.5 || me.shoved > 0) { was = null; continue; }
    // The lower foot stands on the snow, and does not skate over it.
    const feet = body.legs.map((l) => add(me.R.pos, qrot(me.R.q, l.W))), gap = feet.map((p) => p[1] - 0.115 - day.place.groundAt(p[0], p[2])), i = gap[0] < gap[1] ? 0 : 1; steps++;
    if (gap[i] < -0.12) deep++; if (gap[i] > 0.12) high++;
    if (was && was.i === i) slide += Math.hypot(feet[i][0] - was.p[0], feet[i][2] - was.p[2]) * 60; was = { i, p: feet[i] };
  }
  assert.ok(me.mind.done && steps > 1000); assert.ok(deep / steps < 0.02 && high / steps < 0.02, `${deep} deep, ${high} floating of ${steps}`);
  assert.ok(slide / steps < 0.9, `the standing foot skates at ${(slide / steps).toFixed(2)} m/s`); console.log(`  the standing foot moves at ${(slide / steps).toFixed(2)} m/s; body at about 2.1`);
});
