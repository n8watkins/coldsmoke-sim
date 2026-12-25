// The page: load the mountain, put you at the bottom of it, and keep the day going.
import { Scene } from './scene.js';
import { Day } from './day.js';
import { Person } from './person.js';
import { Hands, Errand } from './minds.js';
import { Look } from './look.js';
import { Keys } from './keys.js';
import { Words } from './words.js';
import { Steps } from './steps.js';
import { START, ways } from './spots.js';
import { BOARDS } from './boards.js';
import { Bus } from '../coldsmoke/js/bus.js';
import { GameAudio } from '../coldsmoke/js/audio.js';
import { damp } from '../coldsmoke/js/math.js';

const $ = (id) => document.getElementById(id), ask = new URLSearchParams(location.search), load = $('load');

class Sim {
  async start() {
    const scene = this.scene = new Scene($('view'), { quality: ask.get('quality') || undefined, res: +ask.get('region') || undefined, light: ask.get('light') || undefined });
    scene.onLost = () => this.stop(new Error('The graphics driver stopped responding. Reload to try again.'));
    const { world, loop } = await scene.load((p, label) => { load.querySelector('u').style.width = p * 100 + '%'; load.querySelector('p').textContent = label; });
    const day = this.day = new Day(world, loop), bus = this.bus = new Bus(), keys = this.keys = new Keys($('view'), document.body);
    scene.props.serve(day); day.place.people = scene.props.men.subarray(0, scene.props.nCrowd * 8);
    const hands = this.hands = new Hands({ use: keys.use, eyes: { yaw: 0, dir: null } });
    const me = this.me = day.add(new Person({ name: 'You', mind: hands, day, board: BOARDS[0], bus, ...START(world) }));
    if (ask.get('mind') === 'errand') me.mind = new Errand(world, ways(world, day).loop); // a computer plays you, to watch or to film
    const look = this.look = new Look(day, me); hands.eyes = look;
    this.words = new Words($('words')); this.audio = new GameAudio(bus); this.steps = new Steps(this.audio); this.pace = 1; this.half = false;
    scene.serve(day, me); this.talk(); this.tick(1 / 60, true); scene.fit(); this.draw(1 / 60);
    load.classList.add('gone'); setTimeout(() => load.remove(), 1400);
    this.words.tell('walk', keys.input.device === 'touch' ? 'Left thumb walks, right thumb looks around' : '<kbd>W A S D</kbd> to walk, <kbd>Shift</kbd> to hurry, click and move the mouse to look', 11);
    if (!ask.has('still')) { this.last = performance.now(); requestAnimationFrame(this.frame); }
  }

  frame = (now) => {
    if (this.stopped) return; requestAnimationFrame(this.frame);
    const real = Math.min((now - this.last) / 1000, 0.25); this.last = now;
    try { const dt = Math.min(real, 0.1); this.tick(dt); this.draw(dt, real); } catch (e) { this.stop(e); }
  };

  // The day moves on by dt, seen from where you are.
  tick(dt, first = false) {
    const { day, me, look, keys, scene, audio } = this, k = this.hands.keys = keys.poll(), riding = me.doing === 'ride';
    keys.riding = riding || me.doing === 'set';
    if (!riding) look.turn(...keys.turned()); else keys.turned();
    if (k.pressed.has('camera')) riding ? look.chase.cycle() : look.nearer();
    if (k.pressed.has('mute')) { audio.setMuted(!audio.muted); this.words.show(this.words.hint, audio.muted ? 'Sound off' : 'Sound on', 1.2); }
    if (k.pressed.has('help')) this.words.help();
    if (k.pressed.has('reset') && riding && me.R.mode !== 'finish') me.ride.me.respawn(me.R.d);
    const t = this.moved = dt * this.slowmo(dt), was = me.walkR.foot.step;
    for (let left = t, h; left > 1e-6; left -= h) { h = Math.min(left, 1 / 30); day.step(h); }
    if (me.doing === 'walk' && me.walkR.foot.pace > 0.4) this.footfall(was, me.walkR.foot.step);
    scene.update(t, first); this.cam = look.update(t);
    audio.setScene(me.doing === 'ride' ? (me.R.mode === 'finish' && me.R.t > 1 ? 'results' : 'run') : 'title'); audio.update(me.R, t); this.notice();
  }
  draw(dt, real) { this.scene.draw(this.cam, dt, real); }

  // Coldsmoke slows down at the top of a big jump and at the start of a crash. On our own on the mountain, so can the day.
  slowmo(dt) {
    const { me } = this, { R } = me, a = R.air; let want = 1;
    if (me.doing === 'ride') { if (R.mode === 'air' && a.big && a.t > 0.22 && a.eta > 0.42) want = a.grab ? 0.74 : 0.84; if (R.mode === 'crash' && R.crash.t < 0.55) want = 0.45; }
    return this.pace = damp(this.pace, want, want < this.pace ? 7 : 4.5, dt);
  }

  footfall(a, b) { // the left foot lands at 0, the right at a half
    const over = (at) => (a <= b ? a < at && b >= at : a < at || b >= at), { me } = this, side = over(1) || b < a ? 1 : over(0.5) ? -1 : 0; if (!side) return;
    this.steps.foot(me.walkR.foot.pace); if (!this.day.place.flat(me.pos[0], me.pos[2])) this.scene.print(me.pos[0], me.pos[2], me.heading, side);
  }

  // What people say, and what is worth telling you once.
  talk() {
    const { bus, words, steps, day, me } = this, key = (k) => `<kbd>${k}</kbd>`;
    bus.on('doing', ({ doing }) => {
      if (doing === 'sit') { steps.thud(); words.hush(words.hint); }
      if (doing === 'strap') { for (const t of [0.95, 1.5]) steps.buckle(t); }
      if (doing === 'unstrap') { steps.buckle(0.15); steps.buckle(0.45); words.hush(words.hint); }
      if (doing === 'set') words.tell('push', `${key('W')} to push off, ${key('E')} to step out again`);
      if (doing === 'ride') { words.hush(words.hint); setTimeout(() => { if (me.doing === 'ride') words.tell('ride', `${key('A D')} to steer, ${key('W')} to tuck, ${key('S')} to brake. Hold ${key('Space')} and let go to jump`, 9); }, 1500); }
      if (doing === 'hop') steps.foot(4);
    });
    bus.on('top', () => { this.sinceTop = day.time; words.say('Lift operator', 'Stand up, stand up! There you go. The run\'s round to your right.', 6); });
    bus.on('nope', ({ why }) => words.say('', why === 'flat' ? 'Too flat to ride here.' : 'Not on the platform. Get out on the snow first.', 2.6));
    bus.on('trick', (e) => { if (me.doing === 'ride') words.did(e.name, e.points); });
    bus.on('run', (r) => { if (!r.finished && r.time > 6) words.rode(r); });
    bus.on('finish', (r) => setTimeout(() => words.rode({ time: r.time, points: r.score, finished: true }), 1600));
  }
  notice() {
    const { me, day, words } = this;
    if (me.doing === 'walk') {
      const s = day.lift.stations.find((q) => q.o < 0), d = Math.hypot(me.pos[0] - s.x, me.pos[2] - s.z);
      if (d < 13 && !words.told.has('liftie')) { words.told.add('liftie'); words.say('Lift operator', 'Morning! Walk through on the left, stand on the line behind the wheel, and it\'ll scoop you right up.', 8); }
      if (this.sinceTop !== undefined && me.canStrap(day)) words.tell('strap', '<kbd>E</kbd> to strap in, facing the way you want to go');
    }
    if (me.doing === 'ride' && me.ride.still) words.tell('out', '<kbd>E</kbd> to unclip, or just walk off');
  }

  stop(e) { this.stopped = true; console.error(e); document.body.append(Object.assign(document.createElement('div'), { id: 'load' })); const l = $('load') || load; l.classList.remove('gone'); l.innerHTML = '<b>Coldsmoke</b><p></p>'; l.querySelector('p').textContent = e.message; document.exitPointerLock?.(); }
}

const sim = window.sim = new Sim();
sim.start().then(() => { sim.ready = true; }, (e) => sim.stop(e));
