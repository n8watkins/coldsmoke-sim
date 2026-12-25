// Coldsmoke's mountain on our own page: loads it, and draws a day on it. Everything you see is Coldsmoke's; the chairs are only
// told where to be by our own lift.
import { gl, initGL, caps } from '../coldsmoke/js/gl.js';
import { planCourse, sculpt } from '../coldsmoke/js/course.js';
import { makeRegionProgram, generateRegion } from '../coldsmoke/js/region.js';
import { buildWorld } from '../coldsmoke/js/world.js';
import { View, compileAll } from '../coldsmoke/js/view.js';
import { CONDITIONS } from '../coldsmoke/js/atmosphere.js';
import { Forest } from '../coldsmoke/js/forest.js';
import { Props } from '../coldsmoke/js/props.js';
import { Particles } from '../coldsmoke/js/particles.js';
import { Trails } from '../coldsmoke/js/trails.js';
import { Rider } from '../coldsmoke/js/rider.js';
import { Governor, guessTier } from '../coldsmoke/js/game.js';
import { clamp, damp, dot, smooth } from '../coldsmoke/js/math.js';
import { Body } from './body.js';

const TIERS = { high: { region: 2048, pixels: 3.7e6 }, medium: { region: 1536, pixels: 2.1e6 }, low: { region: 1024, pixels: 0.95e6 } };
const bell = new MessageChannel(), breathe = () => new Promise((r) => { bell.port1.onmessage = r; bell.port2.postMessage(0); }); // let the page draw

// Coldsmoke's lift, with the chairs where our day says they are.
class Lifted extends Props {
  ride(time) { if (this.day) this.day.lift.fill(this, this.day.time); else super.ride(time); }
  serve(day) {
    this.day = day; const n = day.lift.count, men = this.men.slice(0, this.nCrowd * 8); this.chairs = new Float32Array(n * 8); this.men = new Float32Array((this.nCrowd + n * 4) * 8); this.men.set(men); this.nChairs = n;
    // Coldsmoke's queue stands in both lanes. Move it over into one, so there is a way through to the chairs.
    const base = day.lift.stations.find((s) => s.o < 0), { side } = day.place;
    for (let i = 0; i < this.nCrowd; i++) { const o = i * 8, dx = this.men[o] - base.x, dz = this.men[o + 2] - base.z, b = dx * side[0] + dz * side[2], out = Math.hypot(dx, dz); if (out > 14.5 || b < 0 || b > 3.3) continue; const k = -0.25 + (b - 1.5) * 0.6 - b; this.men[o] += side[0] * k; this.men[o + 2] += side[2] * k; }
    day.place.people = this.men.subarray(0, this.nCrowd * 8);
  }
}

export class Scene {
  constructor(canvas, { quality, res, seed = 7, light = 'bluebird' }) { Object.assign(this, { canvas, seed, light, want: quality, res }); addEventListener('resize', () => { this.sized = false; }); }

  async load(say) {
    const step = async (p, label) => { if (this.lost) throw new Error('The graphics driver stopped responding. Reload to try again.'); say(p, label); await breathe(); };
    await step(0.02, 'Waking the mountain');
    if (!initGL(this.canvas)) throw Object.assign(new Error('This needs WebGL 2, and this browser did not offer it. A current Chrome, Edge, Firefox or Safari will do, with hardware acceleration on.'), { plain: true });
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.onLost?.(); });
    const quality = this.tier = this.want || guessTier(); this.gov = new Governor(quality === 'low' ? 0.4 : 0.5); caps.aniso = Math.min(caps.aniso, { low: 2, medium: 4 }[quality] || 8);
    const view = this.view = new View({ quality }), forest = this.forest = new Forest({ quality }), props = this.props = new Lifted({ quality }), rider = this.rider = new Rider({ quality });
    rider.pose = new Body(); rider.points = rider.pose.points;
    const trails = this.trails = new Trails({ quality }), particles = this.particles = new Particles({ quality }), regionP = makeRegionProgram(this.res || TIERS[quality].region);
    await compileAll((p) => step(0.03 + 0.30 * p, 'Lighting the lifts'));
    await step(0.34, 'Packing the snow'); view.init(); view.setCondition(CONDITIONS.find((c) => c.id === this.light) || CONDITIONS[0]);
    await step(0.38, 'Growing trees'); await forest.bake(view.tex);
    await step(0.43, 'Opening the lodge'); await props.bake(view.tex);
    await step(0.46, 'Waxing the board'); trails.bake(view.tex); particles.bake(view.tex); await rider.build((p) => step(0.46 + 0.1 * p, 'Waxing the board'));
    view.casters.push(rider, forest, props); view.solids.push(rider, props, forest); view.clouds.push(particles);
    await step(0.57, 'Raising the mountains');
    const at = (a, b, label) => (p) => step(a + (b - a) * (p || 0), label), plan = planCourse(this.seed), region = generateRegion(plan, regionP.res, regionP);
    const field = await sculpt(plan, region, at(0.60, 0.80, 'Shaping the run')), world = this.world = await buildWorld(plan, field, region, at(0.80, 0.90, 'Planting the forest'));
    await step(0.92, 'Parking the groomer'); view.setWorld(plan, field, region, world.trees); forest.setWorld(world); props.setWorld(world); trails.reset();
    await step(0.99, 'Opening the lift');
    return { world, loop: props.loop };
  }
  // The day to draw, and whose eyes it is seen through.
  serve(day, me) {
    this.day = day; this.me = me; this.props.serve(day); this.rider.setOutfit(me.board.outfit); this.env = { heightAt: day.place.groundAt };
    this.particles.connect(me.bus); me.bus.on('brush', (e) => this.forest.shake(e.x, e.y, e.z, e.strength));
  }

  fit() {
    const { canvas } = this, w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, k = Math.min(devicePixelRatio || 1, this.tier === 'low' ? 2 : 3, Math.sqrt(8.3e6 / (w * h)));
    const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    this.view.resize(W, H, Math.min(1, Math.sqrt(TIERS[this.tier].pixels / (W * H))) * (this.fixed || this.gov.scale)); this.sized = true;
  }

  // Bodies, snow and light, moved on by dt. Draws nothing.
  update(dt, first) {
    const { me, world, view } = this, { R } = me, riding = me.doing === 'ride';
    this.rider.update(R, dt, riding ? world : this.env); this.trails.update(R, dt, world); this.particles.update(R, dt, world, view);
    const { light } = view, lum = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, lit = Math.max(dot(R.n, light.sun), 0) * lum(light.sunCol) * view.terrain.sunAt(R.pos[0], R.pos[2]) + lum(light.skyE), ref = 0.46 * lum(light.sunCol) + lum(light.skyE);
    const want = clamp(Math.pow(ref / Math.max(lit, 1e-4), 0.42), 0.88, 1.5); view.adapt = first ? want : damp(view.adapt, want, 1.1, dt); // the eye adjusts
    view.motionBlur = riding ? Math.min(1, 1 / 120 / Math.max(dt, 1e-3)) : 0; view.focus = 0; view.blur = 0.5; view.fade = smooth(0, 1, this.dark || 0);
  }
  draw(cam, dt, real = dt) {
    const { view, me } = this; if (!this.sized || this.gov.update(real)) this.fit();
    this.gov.begin(); view.rider = me.R.pos; view.riderSpeed = me.R.speed; view.trail = this.trails.trail; view.frame(cam, dt); this.gov.end();
  }
  // A boot in the snow.
  print(x, z, heading, side) { const c = Math.sin(heading), s = -Math.cos(heading); this.trails.splat(x + s * -side * 0.1, z + c * side * 0.1, 0.15, 0.065, c, s, 0.42, 0.22, 0.1); }
  get slow() { return this.gov.stuck > 3; }
  get gl() { return gl; }
}
