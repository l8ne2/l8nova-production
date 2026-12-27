# L8NOVA v8 — Vrais gestes Ricks Clips (`toon.ts` + `rails-v2.ts`)

Contenu du zip :
- `src/core/toon.ts` (garde tout v7 : `headRatio`, `glasses`, `beard`, expressions deadpan/skeptical/smug/worried + ajoute **10 gestes complets**)
- `src/scenes/rails-v2.ts` (tous les gestes synchronisés aux beats + inclinaison du corps)
- `subtitles.ass` (135 événements nettoyés)

## Les 10 gestes ajoutés à `toon.ts` (`front.gesture` + `front.gestureT`)
`hips`, `cross`, `shrug`, `point`, `pointLeft`, `pointDown`, `present`, `panic`, `headHold`, `talk`.

## Tester les 5 aperçus
```powershell
node scripts/build-bundle.mjs --scene src/scenes/rails-v2.ts
node scripts/render-video.mjs --stills 0,150,460,670,960 --out "..\..\06_TEMP\rails_v2_stills"
```
