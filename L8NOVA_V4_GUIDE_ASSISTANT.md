# L8NOVA v4 — Guide Complet pour Assistant de Production (YouTube Shorts 2D-dans-3D)

Document de référence à placer à la racine du dépôt GitHub (`l8ne2/l8nova-production`) pour permettre à n'importe quel assistant de produire une **histoire complète + scène Three.js L8NOVA v4** prête à rendre sans erreur.

---

## 1. Identité visuelle & objectifs de rythme

**Mandat visuel non négociable** : **personnages cartoon 2D plats à contours noirs épais (`#1a1426`)** évoluant dans des **décors 3D lumineux, texturés et peuplés de vrais modèles `.glb`**.

| Paramètre | Cible validée |
|---|---|
| Format vidéo | Vertical **1080 × 1920** (9:16), **30 FPS** |
| Durée | **55 – 66 s** (ex. `coffre` = 61,96 s, `chariot` = 63,64 s) |
| Longueur script | **200 – 230 mots** (~**3,3 – 3,6 mots/s**) |
| Début / fin audio | Parole à **0,00 s**, marge de fin **0,50 – 0,75 s** |
| Caméra | **20 – 24 keyframes** (`SpringCameraRig`), rythme médian ~2,5 – 3 s |
| Décors | **3 – 5 lieux distincts** bien éclairés, **zéro bannière texte flottante** |
| Sous-titres | **1 mot par événement**, `Arial Black 84pt`, blanc + contour sombre, `MarginV=576` |
| Audio final | `-14.0 LUFS`, `LRA <= 3.0 LU`, `TP <= -1.0 dBTP` |

---

## 2. Arborescence du studio (`L8NOVA-PRODUCTION`)

```text
C:\Users\hp\Desktop\L8NOVA-PRODUCTION\
├── 03_INPUT\
│   └── voiceovers\                 # Fichiers audio bruts pocket-tts (.wav)
├── 04_WORKSPACE\
│   └── L8NOVA_ENGINE\              # Dépôt Git : https://github.com/l8ne2/l8nova-production.git
│       ├── .gitignore              # node_modules/, dist/, 06_TEMP/, 05_OUTPUT/, *.mp4, *.wav, *.mp3, *.m4a
│       ├── dist\bundle.js          # Généré par npm run build
│       ├── public\
│       │   └── kits\               # 1 358 modèles .glb/.gltf (voir section 4)
│       ├── scripts\
│       │   ├── build-bundle.mjs
│       │   ├── render-video.mjs    # Rendu Chrome Headless GPU -> MP4 MUET (_raw.mp4)
│       │   ├── audio-align.py      # Whisper -> words.json + subtitles.ass
│       │   └── mix-and-mux.ps1     # Mux vidéo + audio + sous-titres -> _final.mp4
│       └── src\
│           ├── core\
│           │   ├── engine.ts       # L8novaEngine, L8novaScene, attachBrowserBridge
│           │   ├── camera-rig.ts   # SpringCameraRig, CameraKeyframe, movingHold
│           │   ├── world-kit.ts    # createSkyDome, setSkyLight, createSunDisc, applyLighting
│           │   ├── cast-pool.ts    # CastRenderer, Stage, placeCharacter
│           │   ├── characters.ts   # createOutfit
│           │   ├── lights.ts       # LightKey
│           │   ├── toon.ts         # Outfit, Expr, fx*
│           │   ├── acting.ts       # walkPath, zeroGFloat, popReact
│           │   └── glb-loader.ts   # loadToonGlb (toon Lambert + contour #1a1426 + cache)
│           └── scenes\
│               ├── toilettes-espace-full.ts
│               ├── coffre-voiture-v3.ts
│               └── chariot-v4.ts   # Référence actuelle L8NOVA v4
├── 05_OUTPUT\                      # Vidéos finales (<projet>_final.mp4)
└── 06_TEMP\
    ├── <projet>_audio\             # words.json + subtitles.ass
    ├── <projet>_stills\            # Stills de contrôle JPG avant rendu complet
    └── <projet>_raw.mp4            # Sortie vidéo muette intermédiaire
```

---

## 3. API vérifiées (`src/core/`)

### Expressions valides (`Expr` dans `src/core/toon.ts`)
Utiliser **strictement** l'une de ces 14 valeurs (toute autre valeur comme `"smirk"`, `"serious"` ou `"worried"` provoque un crash `TypeError: Cannot read properties of undefined (reading 'eye') at faceFront`) :

```ts
type Expr =
  | "neutral" | "stern" | "grin" | "laugh" | "whistle"
  | "nervous" | "shock" | "relief" | "relief_open"
  | "dazed" | "pained" | "smile" | "smile_closed" | "lick";
```

### Éclairages valides (`LightKey` dans `src/core/lights.ts`)
```ts
type LightKey = "day" | "golden" | "sunset" | "storm" | "night" | "indoor";
```
> **Astuce intérieurs** : ne jamais utiliser `"night"` pour un intérieur (les murs deviennent noirs). Toujours utiliser `"indoor"` + un `PointLight` (`roomFill`) + murs clairs ou ardoise éclairée.

### Effets cartoon (`fx*` dans `src/core/toon.ts`)
- `fxNote(p, kind, col)`
- `fxBurst(p, t, col, rays, r0, r1)`
- `fxPuff(p, t)`
- `fxStars(p, t)`
- `fxRing(p, t)`
- `fxBulb(p, t)`

### Acting (`src/core/acting.ts`)
- `walkPath(t, t0, t1, x0, z0, x1, z1)` -> `{ x, z, dirX, dirZ, moving, phase }`
- `popReact(t, t0, duration, peakScale)` -> `{ sy, ... }`
- `zeroGFloat(...)` (pour scènes en apesanteur)

### Chargeur `.glb` sécurisé avec plafond `maxDim` (pattern V4 obligatoire)
`loadToonGlb()` met à l'échelle par la **hauteur** (`size.y`). Un objet plat (ex. `bag.glb`, `bread.glb`) peut donc devenir gigantesque horizontalement. Toujours utiliser ce wrapper :

```ts
import { loadToonGlb } from "../core/glb-loader";
import * as THREE from "three";

function addGlb(
  parent: THREE.Group,
  url: string,
  height: number,
  pos: [number, number, number],
  rotY = 0,
  maxDim?: number,
) {
  loadToonGlb(url, { height, pos, rot: [0, rotY, 0] })
    .then((m) => {
      if (maxDim) {
        const b = new THREE.Box3().setFromObject(m);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        const largest = Math.max(sz.x, sz.y, sz.z);
        if (largest > maxDim) {
          m.scale.multiplyScalar(maxDim / largest);
        }
      }
      parent.add(m);
    })
    .catch(() => { /* fallback silencieux */ });
}
```

---

## 4. Inventaire des kits `.glb` disponibles (`public/kits/`)

**1 358 modèles `.glb`/`.gltf` vérifiés** :

| Catégorie | Nb | Exemples vérifiés |
|---|---:|---|
| `nature` | 329 | `bridge_center_stone.glb`, `bridge_center_wood.glb`, `bed.glb` |
| `food` | 200 | `apple.glb`, `banana.glb`, `bottle-ketchup.glb`, `bottle-oil.glb`, `cabbage.glb`, `cake.glb`, `can.glb`, `can-small.glb`, `cheese-cut.glb` *(éviter `bag.glb`/`bread.glb` sans `maxDim`)* |
| `mediavil` | 176 | `Balcony_Simple_Straight.gltf`, `Corner_ExteriorWide_Brick.gltf` |
| `city` | 168 | `building-a.glb`, `building-b.glb`, `building-c.glb`, `light-curved.glb`, `tree_large.glb`, `tree_small.glb` |
| `furniture` | 140 | `bookcaseOpen.glb`, `bookcaseOpenLow.glb`, `desk.glb`, `chair.glb`, `bench.glb`, `toilet.glb`, `bathroomSink.glb` |
| `urban` | 124 | `detail-awning-wide.glb`, `detail-awning-small.glb`, `detail-bench.glb`, `detail-light-single.glb`, `tree-shrub.glb` |
| `pirates` | 72 | `barrel.glb`, `boat-row-large.glb`, `boat-row-small.glb`, `bottle.glb`, `cannon-ball.glb` |
| `cars` | 50 | `sedan.glb`, `police.glb`, `taxi.glb`, `ambulance.glb`, `van.glb`, `truck.glb` |
| `animal` | 12 | `Alpaca.gltf`, `Cow.gltf`, `Deer.gltf`, `Fox.gltf`, `Horse.gltf`, `Husky.gltf` |

---

## 5. Pipeline de production étape par étape

### Étape 1 — Rédaction du script (style YouTube Short, TTS-safe)
Règles obligatoires :
- **Hook percutant dès 0,00 s** : question intrigante ou constat contre-intuitif (jamais de début façon Wikipédia).
- **Ton oral, rythmé, direct** : phrases courtes, tutoiement, micro-rebondissement toutes les 5–8 s, chute finale mémorable.
- **Faits 100 % vérifiés** (dates, noms, chiffres réels).
- **Zéro chiffre brut** : tous les nombres écrits en **toutes lettres** pour `pocket-tts` (ex. `dix-neuf cent trente-sept`, `vingt-cinq millions`).
- **200 – 225 mots** (~60 – 64 s).

### Étape 2 — Voix off locale (`pocket-tts`)
```powershell
uvx --with "tokenizers==0.22.1" pocket-tts serve --language french
```
Enregistrer le `.wav` dans :
`C:\Users\hp\Desktop\L8NOVA-PRODUCTION\03_INPUT\voiceovers\<projet>.wav`

### Étape 3 — Alignement Whisper (`words.json` + `subtitles.ass`)
Attention : `audio-align.py` prend des arguments **positionnels** (`audio out_dir`).

```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
python scripts/audio-align.py "..\..\03_INPUT\voiceovers\<projet>.wav" "..\..\06_TEMP\<projet>_audio" --lang fr --max-words 1
```

### Étape 4 — Nettoyage des sous-titres (obligatoire)
Avant le mux, toujours corriger `subtitles.ass` :
- Fusionner les tokens coupés (`a` + `-t` + `-il` → `a-t-il`, `d` + `'acheter` → `d'acheter`, `Etats` + `-Unis,` → `États-Unis,`).
- Corriger les homophones Whisper (ex. `pattes ?` → `pâtes ?`, `Sylvain` → `Sylvan`, `paix` → `paie`, `Les faits boules` → `L'effet boule`).
- Conserver **1 mot par ligne** (`Style: L8nova,Arial Black,84,...`).

### Étape 5 — Écriture de la scène (`src/scenes/<projet>-v4.ts`)
- Synchroniser `TOTAL_FRAMES = Math.round(duration * 30)` et chaque `CameraKeyframe` directement sur les timestamps de `words.json`.
- Concevoir **3 vraies interactions ciblées** (pas seulement `stand` + `wave`) : ex. objet qui s'assemble, recul/refus d'un personnage, personnage qui pousse un objet chargé.
- Peupler les décors avec des `.glb` vérifiés + `maxDim`.
- **Zéro bannière texte flottante** (seulement des enseignes physiques crédibles sur les façades).

### Étape 6 — Aperçu rapide (5 stills OBLIGATOIRES avant tout rendu complet)
```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
npm run build -- --scene src/scenes/<projet>-v4.ts
node scripts/render-video.mjs --stills 0,400,850,1300,1700 --out ../../06_TEMP/<projet>_stills
```
Contrôler visuellement :
1. Aucun personnage coupé hors du cadre vertical 9:16.
2. Aucun clipping personnage ↔ objet/voiture/mur.
3. Aucun `.glb` surdimensionné (`maxDim`).
4. Aucun plafond noir vide dans les scènes intérieures.
5. Enseignes et visages jamais masqués par un auvent ou un accessoire.

### Étape 7 — Rendu complet + mux final
```powershell
node scripts/render-video.mjs --out ../../06_TEMP/<projet>_raw.mp4
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "<projet>"
```

### Étape 8 — Sauvegarde GitHub
```powershell
git add .
git commit -m "feat: L8NOVA v4 (<projet>-v4)"
git push
```

---

## 6. Pièges connus (PowerShell 5.1 & moteur)

| Problème | Cause | Solution |
|---|---|---|
| `PSSecurityException` sur `mix-and-mux.ps1` | Script `.ps1` non signé | Lancer avec `powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "<projet>"` |
| `Get-ChildItem -Include *.wav` vide | Quirk PowerShell 5.1 sans `\*` | Utiliser `-File \| Where-Object { $_.Extension -match '^\.(wav\|mp3\|m4a\|ogg)$' }` |
| Vidéo `_raw.mp4` muette | `render-video.mjs` n'encode pas l'audio | Toujours passer par `mix-and-mux.ps1` (ou FFmpeg `-map 0:v:0 -map 1:a:0`) |
| `Packet corrupt` EOF en FFmpeg | En-tête WAV streaming de `pocket-tts` | Avertissement bénin ; vérifier les flux `video` + `audio` via `ffprobe` |
| Crash `faceFront` | `Expr` non valide (`smirk`, `worried`, etc.) | Utiliser uniquement les 14 valeurs de la section 3 |
| Objet `.glb` géant | Mise à l'échelle sur `height` seul | Utiliser `addGlb(..., maxDim)` et éviter les objets plats non bornés |
| Personnage coupé à gauche/droite | Champ horizontal 9:16 étroit (`~25°` à `fov 42`) | Reculer la caméra (`z >= 4.5–5.5`) et centrer `cam.look[0]` sur le personnage |
| Bande noire en haut d'un intérieur | Plafond trop court ou trop haut | Prolonger `top` au-dessus de la caméra avec le même matériau/texture |

---

## 7. Prompt prêt à copier-coller pour ton assistant

```text
Tu es mon assistant de production L8NOVA v4 (YouTube Shorts cartoon 2D dans un monde 3D Three.js, format 1080x1920 @ 30 FPS).
Respecte strictement L8NOVA_V4_GUIDE_ASSISTANT.md :

1. Propose-moi une histoire vraie surprenante (ou utilise le sujet que je te donne).
2. Écris un script français style YouTube Short : hook percutant dès 0,00 s, ton oral nerveux, 200-225 mots, faits vérifiés, ZÉRO chiffre brut (tous les nombres en toutes lettres pour pocket-tts).
3. Attends que je te fournisse words.json et subtitles.ass.
4. Nettoie subtitles.ass (1 mot/événement, fautes Whisper corrigées, apostrophes/traits d'union fusionnés).
5. Génère src/scenes/<projet>-v4.ts synchronisé exactement sur words.json :
   - 3-5 décors lumineux peuplés avec mes vrais .glb (addGlb avec maxDim <= 0.28 m pour la nourriture/petits objets)
   - ZÉRO bannière texte flottante
   - 3 vraies interactions ciblées sur les moments clés (walkPath, popReact, objets animés)
   - Uniquement les 14 valeurs Expr valides et LightKey valides
6. Donne-moi d'abord la commande de build + 5 stills de contrôle. N'autorise le rendu complet qu'après validation visuelle des stills.
```
