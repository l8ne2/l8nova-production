# Rails de train parfaits — Installation & Rendu (`L8NOVA_ENGINE`)

**Prérequis** : avoir déjà extrait `l8nova-v6-movimento.zip` et `l8nova-v7-ricks-look.zip` dans `L8NOVA_ENGINE`.

Ce zip contient :
- `src/scenes/rails-v1.ts` (41,24 s / **1 237 frames** @ 30 fps, `worldInk: false`, `MovimentoCameraRig` `Trilha` + `logZoom`, `headRatio: 0.79`, `glasses: true`, expressions `deadpan` / `skeptical` / `worried` / `smug`, `bounceReact`)
- `subtitles.ass` (**135 événements** nettoyés : `est-ce`, `qu'on`, `rails`, `collés ?`, `clic-clac`, `qu'aujourd'hui,`, `roulent`, `trou. Le secret ?`, `ballast`)

## 1) Extraire dans `L8NOVA_ENGINE` et placer les sous-titres
```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
Copy-Item -Force .\subtitles.ass "..\..\06_TEMP\rails_audio\subtitles.ass"
```

## 2) Build + 5 stills de contrôle
```powershell
node scripts/build-bundle.mjs --scene src/scenes/rails-v1.ts
node scripts/render-video.mjs --stills 0,150,460,670,960 --out "..\..\06_TEMP\rails_stills"
```

## 3) Rendu complet + mix + normalisation audio + 3 checks QA
```powershell
node scripts/render-video.mjs --out "..\..\06_TEMP\rails_raw.mp4"
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "rails"
ffmpeg -y -i "..\..\05_OUTPUT\rails_final.mp4" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7" -c:a aac -b:a 192k "..\..\05_OUTPUT\rails_final_loud.mp4"
python scripts/review-sheet.py "..\..\05_OUTPUT\rails_final_loud.mp4"
python scripts/still_frame.py "..\..\05_OUTPUT\rails_final_loud.mp4"
python scripts/smooth_camera.py "..\..\05_OUTPUT\rails_final_loud.mp4"
```
