# Measured targets for the Ricks Clips style

Measured frame by frame on reference shorts at 30 fps. Use them as the targets; re-measure on your own
reference folder when you can (step 1). Colour values are CIELAB (L 0-100), measured on a 320x180 copy.

## Colour and light
| What | Target |
|---|---|
| Overall brightness | L50 (median) >= 52; L5 (darkest 5 %) 3-18; L95 >= 88 |
| Colourfulness | chroma p90 >= 52 (our best grade: 68) |
| Highlights | 2-5 % of pixels with L > 90 (glossy shine on metal, glass, lacquer, the characters' fixed shine) |
| Warmth | mean b* around +16 in warm interiors; skin b* around +22 |
| Shadows | violet-indigo, saturated, never grey or blue-black (b* of shadows around -2, never < -10) |
| Lamps | core L >= 85, a halo, a warm pool on the floor (b* +15 to +25 above its surroundings) |
| Depth | dark framing foreground (only if something is really there), lit figure, lighter and cooler background; haze ONLY by distance |
| Saturation | about 0.65 outdoors, 0.38 indoors (HSV mean of saturated areas) |
| Detail | 6-10 small details per shot; painted textures of 3-5 tones; joints, mouldings, bevelled edges |
| Faces | white and luminous; at most 3 skin tones on a face; cheeks; a fixed glossy shine |
Grade that the audience liked best: contrast up (L p5 10 -> 3, p95 83 -> 88), chroma p90 38 -> 68, warm (b +3.5 -> +16), shadows without blue. Never fit a LUT to a single frame (it breaks greens); use a global grade: black point, warm gain, gamma, saturation, shadows without blue.

Quick measure (Python): convert to Lab with OpenCV (`cv2.cvtColor(img, cv2.COLOR_BGR2LAB)`, then L*100/255, a-128, b-128) and take percentiles.

## Framing
| What | Target |
|---|---|
| Story shots | full figure 25-50 % of frame height, floor and surroundings visible, camera near eye height |
| Dialogue | figure 34-44 % of the height; head 15-28 % of the width |
| Hook | protagonist at a readable size in frame 0 (25-60 % of the height); one thing to look at |
| Captions | keep the caption band clear of faces |

## Acting (30 fps)
| What | Measured |
|---|---|
| Fast action (axe swing) | anticipation 4-6 f -> top 1 f -> arc with smear 1 f -> impact -> hold 4-7 f; debris for ~10 f |
| Cyclic work in a hook | one swing every ~17 f (axe), one shovel every 8-10 f |
| Gesture | eyes open 1 f before; action ~6 f with ease-out; overshoot and settle in 8-10 f; expression change under a blink |
| Reactions | others react 0.2-0.3 s (6-9 f) later; chain reactions at +3, +5-7 and +26 f in the background |
| Faces | swap in 1 frame and hold; the protagonist changes face every 6-10 f in a hook and looks at the lens |
| Props in an arc | U-arc with 25-30 % overshoot; a flying hat lasts 3-4x its fall |
| Rhythm | something new every ~17 f (0.5-0.6 s); every key action within ±1-2 f of its stressed word |
| Mouths | move only on character dialogue, 1 f ahead of the audio; under the narrator they hold the expression |
| Impacts | 3 tiers: puff + strokes; 1-frame starburst + 5-frame shake of the OBJECT; one white frame per video at the climax |
| Walk | cycle 0.53 s; phase = distance / 0.6 m; bent knee and bounce |
| Life | no breathing loops, no trembling; pop-then-settle poses (1 f snap, 6-8 f spring) |

## Camera (measured with optical flow on the background, px at 1080 width)
| What | Measured |
|---|---|
| Hard cuts in the first 8 s | 0-1; transitions go THROUGH the world (a window, under the floor) or 3-4 f dissolves |
| Moves | "bells" of 22-74 f: ease in, ONE speed peak, ease out (1 peak in 13 of 15 moves) |
| Still frames (< 1.5 px/f) | 9-17 % |
| Rest | never dead: while the action is the show, a slow push of +0.07 to +0.13 % zoom per frame; longest dead rest 13 f |
| Accent | at most 1 frame of +1.7 to +2.7 % zoom on a real impact |
| Direction | far -> close (figure 15 % -> 45 % of height in 22 f, or 25 % -> 60 % in 48 f), then pull back to reveal the consequence |
| The big move | IS the reveal and lands on the key noun of the line |
| Angle | high angle to show a situation in a place; low angle for a physical feat; eye height for reactions |
| Shake p90 | 0.3-2.5 px/f^2 inside slow moves (i.e. none you can see) |

## Motion amount (checks/still_frame.py, 29 reference hooks)
| Window | p10 | median |
|---|---|---|
| 1 s | 5.27 | 12.23 |
| 0.5 s | 4.17 | 12.04 |
Rule: every window >= p10; in the first 3 s every window >= the median. Smooth, low-detail worlds score lower for the same motion: add texture and acting, never shakes.
