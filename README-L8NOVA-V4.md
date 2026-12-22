# L8NOVA-PRODUCTION

Moteur **100 % gratuit et local** de production de YouTube Shorts en **2D cartoon dans un monde 3D** (personnages 2D à contour épais `#1a1426` + décors 3D texturés + modèles `.glb` + shaders GLSL animés + sous-titres synchronisés).

---

## Règles impératives (pour tout agent reprenant le projet)

* **Stack 100 % gratuite et locale** : `pocket-tts` (voix) + Whisper / `audio-align.py` (alignement) + Three.js + Chrome Headless GPU + FFmpeg. **Aucune API payante** (pas d'ElevenLabs, etc.).
* **Livraison de mises à jour** : regrouper les fichiers dans **une seule archive `.zip`** calquée sur l'arborescence de `04_WORKSPACE/L8NOVA_ENGINE/`. Si `subtitles.ass` est corrigé, l'inclure aussi dans l'archive.
* **Validation visuelle obligatoire** : toujours générer et vérifier **5 stills de contrôle** avant le rendu complet.
* **Drapeaux CLI obligatoires** :
  * Toujours passer `--scene <path>` à `scripts/build-bundle.mjs` (sinon il compile `demo-scene.ts` par défaut).
  * Toujours passer `--out "..\..\06_TEMP\<projet>_raw.mp4"` à `scripts/render-video.mjs` (sinon il écrit dans `05_OUTPUT/previews/demo_test_5s.mp4`).
* **Normalisation audio YouTube Shorts** : toujours utiliser `TP=-1.5` (`loudnorm=I=-14:TP=-1.5:LRA=7`) pour valider à la fois LUFS-I et True Peak (≤ -1.0 dBTP).
* **Shaders & VFX** : préférer `THREE.Sprite` (`transparent: true`, `depthWrite: false`) pour flammes, vapeur et gouttes d'eau — le post-process de contours trace des rectangles noirs autour des `PlaneGeometry` et cercle les sphères.
* **Éviter les blocs `cliff_block*.glb`** : ce sont des cubes géométriques à arêtes vives cerclées de noir. Préférer des formes sculptées (`CylinderGeometry`, `DodecahedronGeometry`, cônes).

---

## Architecture du dépôt

```text
L8NOVA-PRODUCTION/
├── 03_INPUT/
│   └── voiceovers/                 # Fichiers audio .wav (pocket-tts)
├── 04_WORKSPACE/
│   └── L8NOVA_ENGINE/
│       ├── public/
│       │   ├── assets/sky_pano.jpg
│       │   └── kits/               # Modèles .glb (city, nature, cars, pirates, food...)
│       ├── reference/
│       │   ├── STYLE_NUMBERS.md    # Métriques couleur / acting / caméra
│       │   └── GATE.md
│       ├── scripts/
│       │   ├── audio-align.py      # Génère words.json + subtitles.ass
│       │   ├── build-bundle.mjs    # Compile la scène (--scene requis)
│       │   ├── render-video.mjs    # Rendu stills ou vidéo (--out requis, timeout 3600s)
│       │   ├── mix-and-mux.ps1     # Mixage audio + burn sous-titres
│       │   ├── review-sheet.py     # Planche-contact + QA couleur / figés / audio
│       │   ├── still_frame.py      # Contrôle de dynamisme par fenêtres 1s / 0.5s
│       │   └── smooth_camera.py    # Contrôle fluidité caméra / shakes / zooms
│       └── src/
│           ├── core/
│           │   ├── smooth-camera.ts # SmoothSplineCameraRig v2 (bell + micro-push)
│           │   ├── engine.ts
│           │   ├── toon.ts
│           │   ├── acting.ts
│           │   └── glb-loader.ts
│           └── scenes/             # Scènes TypeScript des vidéos
├── 05_OUTPUT/                      # Vidéos finales (.mp4), sheets (.jpg), rapports (.json)
└── 06_TEMP/                        # Vidéos brutes, stills, <projet>_audio/
```

---

## Pipeline complet (PowerShell)

Toutes les commandes s'exécutent depuis :

```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
```

### 1) Alignement audio + sous-titres

Placer la voix-off dans `..\..\03_INPUT\voiceovers\<nom>.wav`, puis :

```powershell
python scripts/audio-align.py "..\..\03_INPUT\voiceovers\<nom>.wav" "..\..\06_TEMP\<nom>_audio"
```

> **À faire systématiquement** : relire et corriger les fautes Whisper dans `subtitles.ass` (dates, noms propres, apostrophes coupées, accords).

### 2) Build + 5 stills de contrôle

```powershell
node scripts/build-bundle.mjs --scene src/scenes/<scene>.ts
node scripts/render-video.mjs --stills 0,210,360,690,1080 --out "..\..\06_TEMP\<nom>_stills"
```

### 3) Rendu complet + mix + normalisation audio

```powershell
node scripts/render-video.mjs --out "..\..\06_TEMP\<nom>_raw.mp4"
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "<nom>"
ffmpeg -y -i "..\..\05_OUTPUT\<nom>_final.mp4" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7" -c:a aac -b:a 192k "..\..\05_OUTPUT\<nom>_final_loud.mp4"
```

### 4) Les 3 checks QA

```powershell
python scripts/review-sheet.py "..\..\05_OUTPUT\<nom>_final_loud.mp4"
python scripts/still_frame.py "..\..\05_OUTPUT\<nom>_final_loud.mp4"
python scripts/smooth_camera.py "..\..\05_OUTPUT\<nom>_final_loud.mp4"
```

---

## Pièges connus (déjà résolus)

* **`mix-and-mux.ps1` et chemins relatifs** : le script fait un `Push-Location "$root\06_TEMP"`. Laisser la vidéo brute au chemin par défaut `06_TEMP\<nom>_raw.mp4` ou passer un chemin **absolu**.
* **Erreur `qa-check.py` en fin de `mix-and-mux.ps1`** : non bloquante (argument `out_dir` manquant). Utiliser `review-sheet.py` à la place.
* **Timeout Chrome sur longs rendus** : `scripts/render-video.mjs` a été relevé à `3600000` ms (60 min) au lieu de `1200000` ms.
* **`smooth_camera.py` sur scènes VFX** : le flux optique peut confondre vapeur, vagues et gouttes d'eau avec des mouvements caméra. Vérifier surtout `longest dead rest <= 13 f` et `sudden zooms: 0`.
* **Contrat d'une `L8novaScene`** :

  ```ts
  update(frame: number, t: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene): FrameState
  ```

  avec `applyLighting(scene, this.sun, this.hemi, light, this.tmpPos, this.tmpLook, this.sunDisc)` et `setSkyLight(this.sky, light)`.

---

## `SmoothSplineCameraRig` v2 (`src/core/smooth-camera.ts`)

Améliorations rétrocompatibles avec v1 :

* **`easeMode: "bell"`** : courbe quintique pure entre le premier et le dernier keyframe (1 seul pic de vitesse par plan, élimine le *stop-go*).
* **`microPushPerFrame`** (ex. `0.0010` à `0.0012`) : zoom-in continu subtil empêchant tout plan mort (`longest dead rest = 0 f`).
* **`driftPerSec`** : légère translation continue `[dx, dy, dz]` pendant le plan.

---

## Vidéos terminées

| \# | Sujet | Fichier scène | Statut QA |
| --- | --- | --- | --- |
| 1 | Toilettes spatiales | `toilettes_espace_final.mp4` | Validé & publié |
| 2 | Ouverture de secours du coffre | `coffre_final.mp4` | Validé & publié |
| 3 | Invention du chariot (1937) | `chariot_final.mp4` | Validé & publié |
| 4 | Contrefeu des pompiers | `src/scenes/contrefeu-v5.ts` | Validé (`-14 LUFS`, 0 s sombre/figé) |
| 5 | Coque rouge des navires | `src/scenes/coque-rouge-v1.ts` | Validé (66,33 s · `-14,89 LUFS-I` / `-1,37 dBTP` · 0 s sombre/figé) |
| 6 | **Volcan en Islande (1973) — lave refroidie à l'eau de mer** | `src/scenes/volcan-islande-1973.ts` | Validé (41,70 s · `-14,79 LUFS-I` / `-1,38 dBTP` · 0 s sombre/figé · `dead rest: 0 f` · `still: 33 %` · `still_frame FAILS: 42`) |

---

## Prochaines pistes d'amélioration

* Patcher `src/core/toon.ts` / `characters.ts` pour varier les silhouettes (homme/femme, coupes de cheveux, accessoires).
* Porter `collisions.ts` depuis la référence pour détecter automatiquement les chevauchements d'objets avant rendu.
* Ajuster légèrement la saturation (`S` cible 95–130) et rapprocher `still %` de 9–17 % via des mouvements caméra un peu plus amples dans les plans d'ouverture et de fin.