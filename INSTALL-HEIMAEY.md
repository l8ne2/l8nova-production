# Heimaey 1973 — Installation & Rendu (`L8NOVA_ENGINE`)

Ce zip contient :
- `src/core/smooth-camera.ts` (**v2** : `easeMode: "bell"` à 1 seul pic + `microPushPerFrame` anti-fixe, rétrocompatible v1)
- `src/scenes/heimaey-v1.ts` (41,72 s / **1 252 frames** @ 30 fps, calé sur `words.json`)
- `subtitles.ass` (**136 événements** nettoyés : `1973,`, `l'île`, `arroser`, `posés`, `l'avancée.`, `Résultat :`, `20 %.`)

## 1) Extraire dans `L8NOVA_ENGINE` puis placer les sous-titres nettoyés
```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
# (Après extraction du zip dans ce dossier)
Copy-Item -Force .\subtitles.ass "..\..\06_TEMP\heimaey_audio\subtitles.ass"
```

## 2) Build du bundle + 5 stills de contrôle
```powershell
node scripts/build-bundle.mjs --scene src/scenes/heimaey-v1.ts
node scripts/render-video.mjs --stills 0,210,360,690,1080 --out "..\..\06_TEMP\heimaey_stills"
```
Envoie-moi les 5 stills (`still_0000.jpg`, `still_0210.jpg`, `still_0360.jpg`, `still_0690.jpg`, `still_1080.jpg`) pour validation avant le rendu complet !

## 3) Rendu complet + mix + normalisation audio (-14 LUFS / -1.5 dBTP)
```powershell
node scripts/render-video.mjs --out "..\..\06_TEMP\heimaey_raw.mp4"
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "heimaey"
ffmpeg -y -i "..\..\05_OUTPUT\heimaey_final.mp4" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7" -c:a aac -b:a 192k "..\..\05_OUTPUT\heimaey_final_loud.mp4"
```

## 4) Les 3 checks QA
```powershell
python scripts/review-sheet.py "..\..\05_OUTPUT\heimaey_final_loud.mp4"
python scripts/still_frame.py "..\..\05_OUTPUT\heimaey_final_loud.mp4"
python scripts/smooth_camera.py "..\..\05_OUTPUT\heimaey_final_loud.mp4"
```
