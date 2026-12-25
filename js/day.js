// One day on the mountain, without a picture: the ground, the lift, everybody on it, and the time. The page draws it, a test can
// play it through in a second, and one day a server can keep it.
//
//   const day = new Day(world, loop)         loop: Coldsmoke's lift line, props.loop
//   day.add(person); day.step(dt)
import { Place } from './place.js';
import { Lift } from './lift.js';

export class Day {
  constructor(world, loop) {
    this.world = world; this.place = new Place(world, loop); this.lift = new Lift(loop); this.lift.stations = this.place.stations;
    this.people = []; this.time = 0; this.runs = [];
  }
  add(person) { this.people.push(person); person.bus.on('run', (r) => this.runs.push(r)); return person; }
  step(dt) {
    this.time += dt;
    for (const p of this.people) p.step(dt, this);
  }
}
