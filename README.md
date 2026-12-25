# Coldsmoke Sim

A day on the mountain, in the world of [Coldsmoke](https://github.com/n8watkins/coldsmoke): walk around the base, ride the chairlift up, strap in, ride down, walk on.

Raw WebGL2 and WebAudio. No engine, no libraries, no downloaded assets.

## Run it

```bash
git clone --recurse-submodules https://github.com/n8watkins/coldsmoke-sim
```

```bash
cd coldsmoke-sim && node tools/serve.mjs
```

Then open http://localhost:8080. Any static file server does the same job. There is no build step.

| | |
|---|---|
| Walk, hurry | W A S D or arrows, Shift |
| Look around | click, then move the mouse |
| Board on, board off | E |
| Push off | W |
| Ride | Coldsmoke's own keys: A D steer, W tuck, S brake, Space jump, J K L I grab, Shift boost |
| Closer or further, sound, all keys | Q, M, H |

## Where things are

[ARCHITECTURE.md](ARCHITECTURE.md) explains every file. [WISHES.md](WISHES.md) lists what we would like Coldsmoke to change. Coldsmoke itself sits in `coldsmoke/`, fixed to one commit, and is never changed from here.

```bash
node --test tests/*.test.mjs
```
