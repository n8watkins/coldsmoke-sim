// Coldsmoke's mountain and the line of its lift, without graphics.
import fs from 'node:fs';
import { planCourse, sculpt } from '../coldsmoke/js/course.js';
import { smooth } from '../coldsmoke/js/math.js';
import { buildWorld } from '../coldsmoke/js/world.js';

// The lift line is private to Coldsmoke's props.js, so read that file and ask for it by name. (WISHES.md: export it.)
async function liftOf(world) {
  const dir = new URL('../coldsmoke/js/', import.meta.url), src = fs.readFileSync(new URL('props.js', dir), 'utf8');
  const code = src.replace(/from '\.\/([\w.]+)'/g, (_, f) => `from '${new URL(f, dir)}'`) + '\nexport { liftLine, liftLoop };';
  const { liftLine, liftLoop } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  return liftLoop(world, liftLine(world));
}

export async function mountain(seed = 7) {
  // The far mountains are made on the graphics card, so a plain valley stands in for them, as in Coldsmoke's own tests.
  const p = planCourse(seed), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  const world = await buildWorld(p, await sculpt(p, region, async () => {}), region);
  return { world, loop: await liftOf(world) };
}
