# How it is put together

Coldsmoke is in `coldsmoke/`, a git submodule fixed to commit `28d028b`. We import from it and never change it. Units and directions are Coldsmoke's: metres, seconds, radians, x right, y up, downhill is −z, `d = -z`.

Two ideas carry everything:

**Everyone is a `Person`.** You, a stranger and a friend on another computer are the same thing, steered by a *mind*: keys, a computer, later a network. A mind only answers "what do you want to do now?" (`think()` in `js/minds.js`). Nothing else in the code asks who is who.

**A `Day` needs no graphics.** The ground, the lift, everyone on it and the time live in `js/day.js` and can run in node, which is how the tests play whole days. The page only draws what the day says.

| File | What it does |
|---|---|
| `js/ride.js` | **The hand-over to Coldsmoke's riding.** In: place, heading, board. Out: where you ended up, time, points, what you hit. The only file that touches Coldsmoke's physics, and the seam for folding the two games together. |
| `js/person.js` | Walking, sitting on the lift, hopping a net, strapping in, riding, stepping out |
| `js/minds.js` | What steers a person: `Hands` (you) and `Errand` (a computer with a list of things to do) |
| `js/day.js` | One day: place, lift, people, time, the runs so far |
| `js/place.js` | The ground to stand on, including the lift stations, and everything you cannot walk through |
| `js/lift.js` | Where every chair is at any moment, who sits where, picking people up |
| `js/spots.js` | Named places, worked out from the mountain |
| `js/boards.js` | The boards: a drawing and the riding numbers each one changes |
| `js/body.js` | The body on foot, built on Coldsmoke's `Pose` |
| `js/scene.js` | Loads Coldsmoke's mountain and draws the day |
| `js/look.js` | The camera: yours on foot, Coldsmoke's on the board |
| `js/keys.js` | Coldsmoke's input plus the mouse, E, and simple touch controls |
| `js/words.js`, `js/sim.css` | The few words on the screen |
| `js/steps.js` | Footsteps and buckles, played through Coldsmoke's mixer |
| `js/main.js` | Puts it all together and runs the loop |
| `tools/serve.mjs` | Serves the page |
| `tools/play.mjs` | Opens the page in a real browser for a script to play |
| `tests/` | Whole days without graphics: `node --test tests/*.test.mjs` |

## Worth knowing

- **The lift is a function of the time only.** Chairs creep through the stations and do 12 m/s in between, so a ride takes a bit over two minutes. Every computer with the same clock sees the same chairs.
- **`person.R` always has the shape of Coldsmoke's rider state**, also on foot, so its body, snow, sound and camera work unchanged. On foot it says `mode: 'ready'` and carries an extra `R.foot`.
- **Boards share one `RIDE`.** `Ride.step()` puts a board's numbers in just before that rider's step and takes them out right after.
- **You get up where you fell.** Coldsmoke puts you back on the ideal line after a crash; `Boarder` in `js/ride.js` only does that when there is no room where you are.
- In the address: `?quality=low|medium|high`, `?light=dawn|bluebird|aurora`, `?mind=errand` (a computer plays you), `?still` (nothing moves until a script calls `sim.tick(dt)` and `sim.draw(dt)`).
