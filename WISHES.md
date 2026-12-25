# Wishes for Coldsmoke

What we would like changed in Coldsmoke itself, and what we do until then. Line numbers are for commit `28d028b`. None of these is urgent: everything has a workaround.

## 1. Share the lift's line

`js/props.js`, lines 1543 and 1562: put `export` in front of `function liftLine(world)` and `function liftLoop(world, line)`.

**Why:** the sim needs to know where the chairs run, also without graphics. **Until then:** the page reads `props.loop`; the tests load `props.js` as text and add the export themselves (`tests/mountain.mjs`).

## 2. Say what is solid

`js/props.js`: have `Props.setWorld()` fill `this.solid`, a list of `{ kind: 'box', x, z, w, d, yaw }` and `{ kind: 'round', x, z, r }` for what it builds: chalets, station legs and huts, queue rails, signs, the finish arch, tents and nets. And export the snow platform's height function, `ground(x, z)`, which is inside `station()` (line 1632).

**Why:** on foot you need walls, not one big circle per building, and the lift stations' platforms are drawn but unknown to `world.heightAt`. **Until then:** `js/place.js` repeats those measurements by hand, so it goes wrong if they change.

## 3. A way out of the finish

`js/props.js`, line 1725: leave a gap of about 4 m in the net on the lift's side, from `o = 40` to `o = 44`.

**Why:** the net closes the finish area completely, so nobody can walk out to the lift. **Until then:** people hop over it.

## 4. Share the numbers of a pose

`js/pose.js`, line 59: `export const CH = [`.

**Why:** the walking body sets the same numbers by name. **Until then:** `js/body.js` has a copy, and a test compares the two.

## 5. Say who you hit

`js/physics.js`: let an entry of `world.posts` carry an optional tag, and pass it along in the `crash` event, for example `{ what: 'person', tag, impact }`. Also let posts count above the top of the chairlift.

**Why:** people on the hill are coming next, and today the event calls them a "tree". **Until then:** we will compare the place of the crash with the people nearby.

## 6. Get up where you fell

`js/physics.js`: a setting, say `physics.stay = true`, that makes the respawn after a crash happen on the spot when there is room.

**Why:** in the sim it is odd to be moved to the middle of the run. **Until then:** `Boarder` in `js/ride.js` overrides `respawn()`.
