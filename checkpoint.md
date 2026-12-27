# L8NOVA-PRODUCTION — Checkpoint & Handoff Assistant (27 décembre 2026)

> **À lire en premier** : ce document résume tout le projet **de zéro** pour qu'un nouvel assistant puisse reprendre immédiatement sans aucun contexte précédent.

---

## 1. Identité du projet & contraintes strictes

* **Dossier local (Windows)** : `C:\Users\hp\Desktop\L8NOVA-PRODUCTION\`
* **Moteur & dépôt Git** : `C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE\`
  * GitHub : `https://github.com/l8ne2/l8nova-production.git` (branche `main`).
  * **Important** : le dossier `.git` est à l'intérieur de `04_WORKSPACE\L8NOVA_ENGINE\`, **pas** à la racine de `L8NOVA-PRODUCTION`.
* **Contrainte absolue** : stack **100 % gratuite et locale** (`pocket-tts` + Whisper + Three.js + Chrome Headless GPU + FFmpeg). **Aucune API payante, aucun ElevenLabs.**
* **Matériel du créateur** : **Lenovo V15 G4 AMN (SKU 82YU)**
  * CPU : AMD Ryzen 3 7320U (4c/8t, \~2.4 GHz)
  * GPU : AMD Radeon intégrée (RDNA2 / 610M)
  * RAM : **8 Go DDR5** (partagée avec l'iGPU)
  * Stockage : 512 Go SSD | Écran : 15.6" HD (1366×768)
  * Temps de rendu réalistes (\~40 s / 1200 frames) :
    * `L8NOVA_ENGINE --jpeg` : **\~4m30–10 min** (recommandé)
    * `L8NOVA_ENGINE` PNG : \~9–18 min
    * Blender Cycles / Eevee : trop lourd pour la machine (à éviter pour les rendus complets)
* **Langue & style de publication** :
  * Shorts et échanges en **français**.
  * Titres & descriptions **minimalistes façon Ricks Clips** (pas de CAPS clickbait, pas de murs d'emojis ni de hashtags).
  * Penser à activer le **doublage automatique** dans YouTube Studio.

---

## 2. Direction artistique (Style Ricks Clips)

* **Personnages** : 2D plats en style cartoon dans un monde 3D propre.
  * Contours épais prune-brun (`#241726`).
  * Têtes ovales larges (`headRatio: 0.79` ≈ 1.27:1), lunettes/accessoires, deux bras très expressifs.
* **Monde 3D** : **`worldInk: false`** (zéro contour noir sur le décor 3D).
* **Montage / caméra** : découpage rapide multi-plans (**8–12+ plans pour \~40 s**), gros plans remplissant 60–80 % du cadre, profondeur étagée (premier plan / arrière-plan).
* **Cibles couleur / lumière mesurées (CIELAB, tirées de `STYLE_NUMBERS.md`)** :
  * Luminosité : médiane `L50 >= 52`, noirs `L5` entre `3` et `18`, blancs `L95 >= 88`.
  * Couleur : `chroma p90 >= 52` (meilleur étalonnage : `68`), saturation HSV `~0.65` extérieur / `~0.38` intérieur.
  * Ombres : **violet-indigo** (`b* ≈ -2`, jamais `< -10` — jamais gris ni bleu-noir).
  * Cadrage : personnage `25–50 %` de la hauteur (histoire), `34–44 %` (dialogue, `15–28 %` largeur pour la tête).
  * Détails : `6–10` petits détails par plan, textures peintes en `3–5` tons, visages lumineux avec reflet fixe.

---

## 3. Correctifs techniques majeurs déjà en place

* **`scripts/render-video.mjs` (bug Chrome corrigé définitivement)** :
  * Avant : crash déterministe après la **frame 154** (`TypeError: Failed to fetch`) à cause de la saturation du `BlobStorageContext` de Chromium (\~520 Mo de PNG via `canvas.toBlob`).
  * Maintenant : `canvas.toDataURL` → `Uint8Array` brut, **6 tentatives avec backoff exponentiel**, déduplication de frames (`f <= lastFrameWritten`), durcissement HTTP Node (`keepAliveTimeout = 60000`, `headersTimeout = 65000`, `requestTimeout = 0`), logs FFmpeg en direct, et flag **`--jpeg`** (qualité 0.95, \~480 Ko/frame au lieu de 3.38 Mo PNG).
  * Benchmark vérifié sur `rails` (1237 frames) :
    * PNG : `446.20s` (7m26s)
    * `--jpeg` : **`271.79s` (4m32s, -39 % de temps, 7× plus léger)**
* **Kit d'acting & gestes (`l8nova-v9-studio-acting.zip`)** :
  * `src/core/toon.ts` : **22 gestes**.
  * `src/core/acting.ts` : **14 helpers** de mouvement / comédie.
  * `reference/ACTING_CATALOG.md` : documentation du catalogue.

---

## 4. Commandes CLI exactes (depuis `04_WORKSPACE\L8NOVA_ENGINE`)

Toujours passer `--scene` et `--out` explicitement.

```powershell
# 1. Build du bundle
node scripts/build-bundle.mjs --scene src/scenes/<scene>.ts

# 2. Previews rapides (obligatoire AVANT le rendu complet)
node scripts/render-video.mjs --stills 20,140,250,360,670,910 --out "..\..\06_TEMP\<dir_stills>"

# 3. Rendu complet (toujours utiliser --jpeg pour les 8 Go de RAM)
node scripts/render-video.mjs --jpeg --out "..\..\06_TEMP\<name>_raw.mp4"

# 4. Mixage audio + sous-titres + mux
powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "<name>"

# 5. Normalisation loudness YouTube Shorts (-14 LUFS)
ffmpeg -y -i "..\..\05_OUTPUT\<name>_final.mp4" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=7" -c:a aac -b:a 192k "..\..\05_OUTPUT\<name>_final_loud.mp4"

# 6. Contrôles QA Python
python scripts/review-sheet.py "..\..\05_OUTPUT\<name>_final_loud.mp4"
python scripts/still_frame.py "..\..\05_OUTPUT\<name>_final_loud.mp4"
python scripts/smooth_camera.py "..\..\05_OUTPUT\<name>_final_loud.mp4"
```

---

## 5. État des vidéos

### Terminées (1 à 6)

1. **Toilettes spatiales** (`toilettes_espace_final.mp4`) — publiée.
2. **Ouverture de coffre de voiture** (`coffre_final.mp4`) — publiée.
3. **Chariot de supermarché — Sylvan Goldman 1937** (`chariot_final.mp4`) — publiée.
4. **Contre-feu des pompiers** (`contrefeu_final_loud.mp4`) — validée.
5. **Coques rouges des bateaux / antifouling** (`coque_rouge_final_loud.mp4`) — validée (`66.33 s / 1990f`, `Audio PASS -14.89 LUFS-I`).
6. **Volcan en Islande 1973** (`volcan-islande-1973.ts`) — validée (`41.70 s / 1251f`, `Audio PASS -14.79 LUFS-I`, `dead rest 0f`, `still 33%`, `sudden zooms: 0`).
   * *Règle de nommage* : toujours utiliser `volcan-islande-1973` dans GitHub et les docs.

### En cours (#7)

* **Pourquoi les rails de train parfaits se tordent (`rails-v1` → `rails-v2` → `rails-v3`)** — `41.24 s / 1237 frames @ 30 fps`.
  * `rails-v1` (PNG) et `rails-v2` (`--jpeg`, `55.5 Mo`, `Audio PASS -14.7 LUFS-I`, `dead rest 42f`, `still 85%`) ont déjà été rendus et muxés.
  * **`rails-v3.ts`** (packagé dans `l8nova-rails-v3.zip`, `36 778 octets`) : **11 plans hard-cut**, push-in fluide par plan, profondeur étagée (`engineer z=2.0`, `worker z=0.15`), particules de poussière, TGV unifié en `ExtrudeGeometry` biseauté (pour corriger l'ancien toit/nez sur `still_0910`), ouvrier reculé à `z=-1.65` pendant le passage.
  * **En attente** : re-vérification de `still_0910.jpg` puis rendu complet `--jpeg`.

---

## 6. Pivot stratégique sur les idées de vidéos (IMPORTANT)

Constat fait le 27/12/2026 : les sujets de « cours de physique / ingénierie » (*rails qui se tordent, coque rouge, contre-feu, amortisseur de Taipei 101*) manquent de conflit humain et d'enjeu émotionnel.

### Formule à appliquer dès la vidéo #8 (confirmée par `piratas` et `example_forge`)

**Action absurde dès la frame 0 (compréhensible en 1 s sans le son) → conflit entre 2–3 personnages → ruse / explication scientifique cachée en 2 phrases → punchline en callback.**

### Filtre avant de coder (au moins 3/4)

1. Un **humain précis** qui fait un truc fou, rusé ou stupide.
2. Un **twist / ironie** inattendu.
3. Un **objet concret en gros plan** dès la frame 0.
4. Une **vraie punchline** finale qui donne envie de commenter/partager.

### Pistes validées pour la suite

* **Les rats de Hanoï (effet cobra)** : prime par queue de rat → élevage de rats sans queue.
* **Victor Lustig** : l'homme qui a vendu la Tour Eiffel deux fois.
* **La Guerre des Émeus (1932)** : des soldats humiliés par des oiseaux (`salute`, `runPath`, `jumpArc`, `panic`).
* **Le faux pays de Poyais (Gregor MacGregor)**.

---

## 7. Audit du repo externe `ricksclips-style-shorts-main (2).zip` (v1.4.0)

* **Décision** : **NE PAS migrer** vers ses pipelines Blender Cycles ni Remotion (`L8NOVA_ENGINE --jpeg` est plus rapide et plus automatisé pour un Lenovo 8 Go).
* **À récupérer dans `L8NOVA_ENGINE` (prochain kit `l8nova-v10-ricks-kit.zip`)** :
  1. Checks Python gratuits (`checks/`) : `ground_colour.py`, `held_pose.py`, `pass_through.py`, `side_by_side.py`, `compare.py`.
  2. Références chiffrées : `reference/STYLE_NUMBERS.md` (cibles CIELAB ci-dessus).
  3. Assets gratuits : ciel HDR `kloppenheim_06_puresky_2k.hdr`, police `Montserrat[wght].ttf`, `deck.glb`, `assets/forge_models_v1.zip`.
  4. Deux exemples de scripts de référence à garder en tête : `piratas` et `example_forge`.

---

## 8. Prochaines étapes immédiates

1. **Option A (technique)** : Extraire et packager `l8nova-v10-ricks-kit.zip` (checks Python, `STYLE_NUMBERS.md`, ciel HDR `kloppenheim_06_puresky_2k.hdr`, `Montserrat[wght].ttf`).
2. **Option B (production)** : Finir `rails-v3.ts` (valider `still_0910.jpg`, lancer rendu `--jpeg`, mux, `loudnorm`, QA, titre/description minimalistes).
3. **Option C (stratégique)** : Écrire le **script #8** 100 % histoire/ironie (ex. *Les rats de Hanoï* ou *Victor Lustig*) en suivant la formule `piratas` / `example_forge`.