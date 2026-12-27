# L8NOVA — rails-v2.ts (Édition Canyon Ricks Clips)

Contenu du zip :
- `src/scenes/rails-v2.ts` (41,24 s / 1 237 frames @ 30 fps)
- `subtitles.ass` (135 événements nettoyés)

## Nouveautés vs v1
1. Cadrage 3/4 avec vraie ligne de fuite le long des rails.
2. Textures procédurales organiques en bruit fBM (zéro rectangle) + `bumpMap` sur le ballast et la roche du canyon.
3. Rails profilés en **I** (`ExtrudeGeometry`) avec reflet métallique + traverses bois veinées + selles d'acier.
4. Paroi de canyon terracotta sculptée, brume atmosphérique (`FogExp2`), cactus saguaro, poteaux télégraphiques avec câbles courbes et oiseaux en vol.
5. Flèches rouges placées au-dessus des rails (plus de chevauchement avec les torses) et caméra continue (`Trilha` à dérive active).

## Aperçu rapide (5 stills)
```powershell
node scripts/build-bundle.mjs --scene src/scenes/rails-v2.ts
node scripts/render-video.mjs --stills 0,150,460,670,960 --out "..\..\06_TEMP\rails_v2_stills"
```
