# Habitable 3D | Can you walk from the door to the window?

[中文介绍](intro.zh-CN.md) · [Project home](../README.md)

Suppose you're building a bedroom for a game. You have a floor plan, two photos and a line from the storyboard.

> She pushes the door open, picks up a book from the desk and sits down by the window.

That one sentence gives you a way to test the room. Will the door hit the chest as it opens? Is there space to stand behind the chair? What will she have to walk around on her way to the window?

**Habitable 3D is a Codex skill you can use across projects.** It guides Codex as it works with your project's 3D tools to build editable interiors from text, one or more photos, floor plans or an existing scene. You can use it to check a game level, block out an animation set or try a new furniture layout.

![The Window Seat, with an inward-opening green door, a bench under the west window, a desk against the far wall and a chest at the foot of the bed.](studio.png)

## What should a new photo change?

You've approved the floor plan. Then you find a photo of a desk with just the wood tone you want. The window in that photo is on the wrong wall.

Give each reference a job. Use the plan for the openings, the photo for the wood finish and the storyboard for the route to test. Record guesses about hidden corners and missing dimensions separately, so you can replace them with measurements later.

You can also start with a written brief. If Codex has access to an existing project, name the room, version and changes you want to make.

## One chest, three routes

*The Window Seat* measures 5.8 × 4.4 m. The green door swings inward. For this experiment, it has to open a full 90° before the checker looks for routes for a 60 cm wide character.

| Position of the chest | Door swing | Destinations reachable from the entrance |
| --- | --- | --- |
| Behind the door | A corner of the chest blocks the door | The entry check fails, so all three destinations are marked unreachable |
| At the foot of the bed | The door opens fully | Bedside, desk and window seat |

![The chest blocks the door on the left. On the right, three green paths reach the bed, desk and window seat.](entry.svg)

Now close the clear west window. In this model, sunlight still passes through the glass, while the airflow path between the north and west windows closes. Open the west window again and draw the shade. The direct rays from that window disappear. For this experiment, the shade blocks sunlight but has no effect on airflow.

## Try it in your project

After [installing the skill](../README.md#install-once-for-codex), open your project in Codex and start with a read-only request.

> $habitable-3d Leave the files unchanged. Keep the doors and windows from the approved plan. Use the photo only for the wood finish. Check whether the front door can open fully. Find separate routes from the entrance to the desk and the window seat. Identify any obstacles and list missing measurements.

To explore the model, open the [sample GLB](../examples/studio.glb) in a glTF editor. Select the chest and move it back behind the door. To reproduce the route checks, [run the two example layouts](../README.md#try-a-failure-first). The checker reads JSON, so edits to the GLB also need to be reflected in the layout data.

**What can the example verify?** The offline checker uses simplified geometry for one rectangular room, a specified sun direction and an assumed pressure difference between windows. The GLB is static. Pulling out a chair, sitting down, reacting to collisions and restoring a saved scene still need testing in the target engine. A single photo cannot establish the dimensions of hidden geometry.

[Installation](../README.md#install-once-for-codex) · [How the checks work](methods.md) · [Related projects](related-work.md)
