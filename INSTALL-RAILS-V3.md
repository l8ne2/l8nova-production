# L8NOVA — rails-v3.ts (11 plans style Ricks Clips)

Contenu tout-en-un :
- `src/core/toon.ts` (v9 — **22 gestes**)
- `src/core/acting.ts` (v9 — **14 helpers** : `autoBlink`, `idleBreath`, `jumpArc`, `shiver`, `recoilBack`, `headNod`, etc.)
- `src/scenes/rails-v3.ts` (**11 plans distincts** avec coupes franches toutes les 2,5–4,2 s, gros plans, macro rail, plongée *sun kink*, contre-plongée TGV, profondeur avant/arrière, particules de poussière)
- `subtitles.ass` (135 événements nettoyés)

## Tester 6 aperçus clés (1 par type de plan)
```powershell
node scripts/build-bundle.mjs --scene src/scenes/rails-v3.ts
node scripts/render-video.mjs --stills 20,140,250,360,670,910 --out "..\..\06_TEMP\rails_v3_stills"
```

## Rendu complet rapide (`--jpeg`)
```powershell
Remove-Item -Force "..\..\06_TEMP\rails_raw.mp4" -ErrorAction SilentlyContinue
node scripts/render-video.mjs --jpeg --out "..\..\06_TEMP\rails_raw.mp4"
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "rails"
ffmpeg -y -i "..\..\05_OUTPUT\rails_final.mp4" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7" -c:a aac -b:a 192k "..\..\05_OUTPUT\rails_final_loud.mp4"
```
