// Places worth knowing by name, worked out from the mountain so they hold for any of them.

// Where the day starts: in from the village road, the finish and the whole hill ahead, the lodge on one side, the lift on the other.
export const START = ({ plan }) => { const d = plan.marks.finish + 118; return { x: plan.at(plan.cx, d) + 6, z: -d, heading: Math.PI + 0.12 }; };

// Errands for computers. [metres away from the lift, metres to the right looking down] is how a station is laid out.
export function ways(world, { lift }) {
  const base = lift.stations.find((s) => s.o < 0), top = lift.stations.find((s) => s.o > 0);
  return { loop: [{ to: base.at(15, 4.4) }, { to: base.at(4, 4.6) }, { to: base.at(-1.2, 2.6), near: 0.3 }, { lift: true }, { to: top.at(6, 2.8) }, { to: top.at(6, -5.5) }, { to: top.at(-8, -17) }, { strap: true }, { ride: true }] };
}
