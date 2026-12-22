# The single gate (fill it for every shot before anyone sees it)

One row without evidence, or one failed row, means the shot is not shown. Evidence = a number, a crop or a strip,
never "looks fine". Copy this table into the shot's folder and fill the last column.

| # | What | How it is proven | Evidence |
|---|---|---|---|
| **Characters** | | | |
| 1 | Fixed shine on every character (head, hair/hat, clothes) in every frame | 1:1 head crop next to a reference head | |
| 2 | Scene light and shadow affect the character and change as it moves or turns; warm tint near lamps | two frames of the same character in two places; shadow side = away from the light | |
| 3 | Volume without 3D: clothes turn with the body (cylinder) | strip of a turn | |
| 4 | Irregular ink outline; varied faces, two neighbours never identical | 1:1 outline crop next to the reference; a row of faces | |
| 5 | Cast shadow with the card's shape + contact shadow; feet planted; nothing floats or goes through; hands that hold things hold them | collisions.ts + crops of feet and hands | |
| 6 | Faces to camera, nobody cut or covered, caption zone free, figure size per shot type (STYLE_NUMBERS) | measured on the frame | |
| **Animation** | | | |
| 7 | Skeleton sane: no crossed arms by mistake, no inverted elbow, no hand inside the body, no sliding foot | strip + collisions.ts | |
| 8 | Every main gesture has anticipation / action / settle, matched to a reference gesture | our strip over the reference strip | |
| 9 | Gestures AT THE SAME TIME: >= 2 characters change pose each second; secondary action on whoever acts; no gap > 12 f without an intentional gesture | count per second | |
| 10 | Soft idle, different per character; no trembling; no statues | head curve of 3 characters | |
| 11 | Laughs and life like the reference (pose + bounce) | strip | |
| 12 | Gags and exaggerations read; the world reacts to the effect | frame of the gag | |
| **Camera** | | | |
| 13 | Smooth, wide to close, one trajectory per stretch, never fixed, no shakes or zoom hits (max one 1-frame accent on a real impact) | smooth_camera.py PASS | |
| 13a | Angle with intention (low if someone threatens, over the shoulder if one looks at another); characters move through the set with a reason | one line of reason per move | |
| 13b | Objects and bodies have weight: anticipation, arc, overshoot, settle; nothing jumps pose; held things don't cover the face | strip | |
| 14 | Motion per window >= reference p10; first 3 s of the hook >= the median; frame 0 already moving and works as a thumbnail | still_frame.py FAILS 0 | |
| 15 | Something new to look at every 1-1.5 s | second-by-second table | |
| **Set, colour and light** | | | |
| 16 | Colour like theirs material by material (stone, lacquer, gold, wood, skin in light and in shadow): ±5 L, ±6 a/b; no purple or dirty pink | Lab of 3 samples per material | |
| 17 | Depth: dark foreground that frames (only if real), lit figure, lighter cooler background; haze only by distance | L50 of the three planes vs reference | |
| 18 | Shadows: cast with edges, contact, occlusion in corners, eaves, beams, skirting; reference shadow colour | 1:1 crops | |
| 19 | Warm lamps that pop (core L >= 85, halo, warm pool); light changes per shot | measure + crop next to the reference | |
| 20 | Construction and painted texture: joints, planks, mouldings, edges; nothing smooth or plastic | crop of a wall next to the reference | |
| 21 | 6-10 small details per shot; nothing empty; beams, motes, smoke where the reference has them | list per shot | |
| 22 | Exteriors: real-looking sky, grass, trees, facades, haze, sun rays at the reference level | side by side | |
| 23 | The story object is authentic and recognisable even small | next to its real photo | |
| **Voice and story** | | | |
| 24 | Every beat on its word (±2 f); what you see is what you hear; the clue is seen before it is explained | beat offsets | |
| 24a | Staging makes sense without sound: in 1 s you know what happens and what is at stake; one thing to look at per stretch; the gag comes from the situation | 1-second mute test | |
| 24b | Every turn, gesture, zoom and effect has a reason in the scene; nothing added to fill a row | one line of reason per beat | |
| 25 | Loop: the last frame matches frame 0 | pair of frames | |
| **Judgement** | | | |
| 26 | Whole frame next to its reference frame at the same size: "could pass for theirs"; failures named by whoever made it | sheet | |
| 27 | The motion was LOOKED AT (strip every 0.5 s) next to the reference before showing anything | note in the progress log | |
