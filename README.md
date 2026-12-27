# Habitable 3D

[中文说明](README.zh-CN.md) · [Agent skill](skills/habitable-3d/SKILL.md) · [Download the sample GLB](examples/studio.glb) · [Methods](docs/methods.md)

**Moving one chest cleared three walking routes. It also let a ray of sunlight reach the south wall, 11 cm above the floor.**

Habitable 3D is a Codex skill for building editable interiors from a brief, one or more photos, floor plans or an existing project. The included studio lets you test what changes when you move a piece of furniture, close a window or draw a shade.

[Read the story in Chinese](docs/story.zh-CN.md) · [Run the experiment](#try-a-failure-first)

![The Window Seat, a cutaway studio with a built-in bench, work desk, double bed and an inward-opening green door](docs/studio.png)

*The Window Seat* · 5.8 × 4.4 m · [Scene data](examples/studio.json) · [Procedural model](demo/render.py). The illustration and the checks read the same room dimensions, openings and furniture footprints.

## Try a failure first

Both plans below have the same furniture. Only the chest moves. In the first plan it intersects the door's opening arc. In the second, a 60 cm wide character can reach all three destinations.

![Floor plans comparing a chest blocking the entry with three reachable destinations after it moves](docs/entry.svg)

Run these from the repository root with Node.js 22.14+ (Node 24 recommended). No API key, GPU or package install is needed for the checks.

```sh
node skills/habitable-3d/scripts/check.mjs examples/blocked.json
```

Expect exit code **1**, a `DOOR_SWING` issue naming `chest`, and three `UNREACHABLE` issues. Now check the clear plan.

```sh
node skills/habitable-3d/scripts/check.mjs examples/studio.json --paths
```

Expect exit code **0**, three routes and the first hit of each sampled sun ray. Invalid input returns **2**. See [geometry and environment assumptions](docs/methods.md) before using a result.

## Install once for Codex

```sh
node tools/install.mjs
```

The installer copies the [skill directory](skills/habitable-3d) into `$CODEX_HOME/skills/habitable-3d`, defaulting to `~/.codex/skills/habitable-3d`. It leaves project files alone and refuses to replace a different installation. The skill has bilingual discovery metadata and Chinese workflow notes. Ask in your preferred language.

In a project with an agent that can read the sources, try one of these requests.

> $habitable-3d Review the approved floor plan and two interior views. List conflicts and missing dimensions. Do not change files.

> $habitable-3d Build the studio described in this project. Preserve the approved window positions, test the entry and seating, and report what you could verify.

> $habitable-3d Change only the west blind. Check glare, ventilation and save compatibility. Keep the wall openings and object IDs fixed.

## What runs here

| Component | Scope |
| --- | --- |
| Agent workflow | Resolve evidence, match views, build at human scale, test interactions and preserve earlier decisions. The agent and the project's 3D tools perform this work. |
| Offline checker | Check one rectangular room for collisions, door swing and walkability. Trace direct sun samples and estimate steady flow through two openings. |
| Example model | Generate a furnished cutaway and a grouped GLB. The model is static. Its furnishings are specific to this example. |

A photo alone cannot establish hidden geometry. This release provides no learned reconstruction weights, general-purpose physics engine, live human simulation, CFD solver or building safety certification.

## Rebuild the example

Python 3.10+ can export the model with the standard library. Rendering the PNG also requires a C++17 compiler available as `c++`.

```sh
python3 demo/render.py --model-only --glb studio.glb
python3 demo/render.py examples/studio.json studio.png
node tools/compare.mjs
```

The last command refreshes the two-plan comparison. The [model](examples/studio.glb) has 14 named nodes, 47 materials and 25,844 triangles. Import it into a glTF editor to inspect individual pieces.

## Verify a change

```sh
npm ci
npm run verify
```

This builds a standalone skill in `dist/habitable-3d`, runs the packaged checker, lints JavaScript, checks JSDoc types with strict TypeScript and runs the Node test suite. The [CI workflow](.github/workflows/verify.yml) also regenerates the model and smoke-tests the CPU renderer. For an actual interactive scene, run the [in-engine acceptance checks](skills/habitable-3d/references/verification.md) in its own project.

[Input examples and evaluation](docs/methods.md) · [Related work](docs/related-work.md)
