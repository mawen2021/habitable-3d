# From evidence to a testable room

## An example brief

> Make a studio 5.8 m wide and 4.4 m deep. Enter from the south. Keep the writing desk under the north window, the bench along the west wall, and the bed in the northeast. The occupant should reach the chair area, bench and bedside. Put a chest along the south wall without blocking the door.

For this example, the room dimensions, relationships and destinations come from the brief. The precise sill heights, furniture sizes, coordinates, palette and person envelope are design assumptions. The numeric inputs are in [studio.json](../examples/studio.json). The illustration shows an already open door and a cutaway. The checker evaluates a separate opening operation. The light in the illustration is art-directed.

| Evidence | Keep | Check |
| --- | --- | --- |
| Approved floor plan | Wall lines and door position | Overlay at the same scale and compare junctions. |
| Two photos of the same room | Shared fixture identity, one camera per photo | Reproject openings into both views. Keep hidden geometry marked as inferred. |
| "Use only the wood tone from B" | Color only | No change to desk size, coordinates or IDs. |
| "I can see the river from bed" | A seated eye point and view target | Raycast from that point to the river in the actual engine. |
| A future renovation in a story | A separate state | The present-day room must keep its approved openings. |

## Coordinates and path finding

Metres, southwest inside corner at the origin, x east, y north, z up. The checker accepts a rectangular single room at most 30 m per side, one south door hinged on its west jamb and a window on each of the north and west walls. Furniture uses axis-aligned floor boxes. Targets are **standing positions**, not the centres of furniture. IDs must be unique.

The chest in [blocked.json](../examples/blocked.json) is at (1.02, 0.20). Its nearest corner lies about 0.262 m from the hinge at (0.85, 0). The door needs a 1.05 m radius quarter circle for a full 90° opening. An intersecting chest fails the full-open requirement. A partially opened door is outside this test.

[The checker](../skills/habitable-3d/scripts/layout.mjs) tests a 0.6 m square footprint along each edge of a 5 cm, four-connected grid. It attaches the exact entrance and targets to nearby grid points. This is deliberately conservative near corners. The open door is a zero-thickness segment. An unreachable result may need a finer grid or an actual capsule sweep. Verify stairs, inclines, body motion, headroom along a path, moving doors and seated poses in the target engine.

## Sunlight and air

The fixture uses a sun azimuth of 315° clockwise from north, elevation 40°, and a fixed 2 Pa north-minus-west pressure difference. The light calculation sends nine rays per sun-facing aperture to the first room boundary or solid furniture box. It ignores glazing losses, frames, exterior shadows and reflected light. Ray counts are not illuminance. Air uses a separate closed-door, constant-density, steady two-opening model. The pressure difference is an input.

- Effective area in square metres is the reciprocal of the hypotenuse of the two reciprocal free areas. Set it to zero when either opening is closed.
- Volumetric flow is effective area times a discharge coefficient of 0.6 times the square root of twice the absolute pressure difference divided by density (1.2 kg/m³). Its sign follows the pressure difference.
- This estimates a single cross-flow path. It omits single-sided exchange, leakage, buoyancy, temperature dynamics and local air velocity. Use it for reproducible behavior checks only.

Run this from the repository root to vary one input at a time.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs';
import { probeEnvironment } from './skills/habitable-3d/scripts/environment.mjs';
const room = JSON.parse(readFileSync('examples/studio.json', 'utf8'));
for (const open of [0.4, 0]) {
  room.windows.find(w => w.id === 'lane').open = open;
  const { sun, air } = probeEnvironment(room);
  console.log({ open, rays: sun.rays.length, flow: air.flowM3s.toFixed(4) });
}
JS
```

| State | Direct ray samples | North to west (m³/s) |
| --- | ---: | ---: |
| West window at 40% | 18 | 0.9754 |
| Clear west window closed | 18 | 0.0000 |
| West shade drawn, window at 40% | 9 | 0.9754 |

## Acceptance record

Keep separate records for (1) what the agent inferred, (2) what scripts measured and (3) what you personally observed in the running scene. Report the source revision, units, camera, test state and failed checks. For a live build, repeat a real action, save, reload and check that the object and room state survived. The included GLB is a static, editable demonstration. The renderer assumes this specific set of furniture IDs and is not a general room generator.
