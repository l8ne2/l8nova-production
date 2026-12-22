# L8NOVA v4.1 — Méthode 8 Beats + QA Mesurée (100 % Gratuit)

Version améliorée du workflow L8NOVA v4 intégrant les meilleures idées de `nocodehack/animation-engine` **sans aucun outil payant** (`pocket-tts` + Whisper + Three.js + tes 1 358 `.glb` locaux + `review-sheet.py`).

---

## 1. Structure de script en 8 beats (style YouTube Short, TTS-safe)

Toujours partir d'un **fait réel vérifié**, **200 – 225 mots** (~60 – 64 s), **zéro chiffre brut** (nombres en toutes lettres pour `pocket-tts`) :

1. **Action folle mais maline** *(0 – 3 s)* : image immédiate qui intrigue.
2. **« Tu vois… » + l'enjeu** : pourquoi c'est important.
3. **Le sceptique** : réplique courte/ironique.
4. **Le rival « plus intelligent »** *(ou la fausse bonne idée)* : tout le monde pense qu'il a raison.
5. **Escalade** *(2 à 3 plans rapides)*.
6. **La catastrophe / le bide** à l'écran.
7. **« Attends, quoi ? » + la vraie explication** illustrée par un objet du quotidien.
8. **Chute finale (callback)** qui répond à la première phrase.

---

## 2. Pipeline local 100 % gratuit

1. **Voix off** : `pocket-tts` local -> `03_INPUT\voiceovers\<projet>.wav`
2. **Alignement** : `python scripts/audio-align.py "..\..\03_INPUT\voiceovers\<projet>.wav" "..\..\06_TEMP\<projet>_audio" --lang fr --max-words 1`
3. **Nettoyage Whisper** : corriger les homophones et fusionner les apostrophes/traits d'union dans `subtitles.ass` (1 mot/événement).
4. **Camera brief + test d'un seul plan dur d'abord** : avant d'écrire toute la scène, vérifier le plan le plus complexe (cadrage 9:16, `.glb` bornés avec `maxDim`, zéro clipping, **hommes/femmes visuellement distincts**).
5. **Aperçu rapide (5 stills clés)** :
   ```powershell
   npm run build -- --scene src/scenes/<projet>-v4.ts
   node scripts/render-video.mjs --stills 0,400,850,1300,1700 --out ../../06_TEMP/<projet>_stills
   ```
6. **Rendu complet + mux** :
   ```powershell
   node scripts/render-video.mjs --out ../../06_TEMP/<projet>_raw.mp4
   powershell -ExecutionPolicy Bypass -File .\scripts\mix-and-mux.ps1 -ProjectName "<projet>"
   ```
7. **Planche contact 1 frame/seconde + QA mesurée (nouveau, gratuit)** :
   ```powershell
   python scripts/review-sheet.py "..\..\05_OUTPUT\<projet>_final.mp4"
   ```
   Vérifie automatiquement :
   - **`<projet>_final_sheet.jpg`** : 1 image/seconde avec repère `0s`, `1s`, `2s`… (les secondes marquées `!` sont trop sombres ou figées).
   - **Luminosité / saturation HSV** moyennes (cible lumineuse `V: 130–170`, `S: 95–130`).
   - **Audio** : `LUFS-I` (cible `-14.0`) et `True Peak` (`<= -1.0 dBTP`).

---

## 3. Prompt prêt à copier-coller (L8NOVA v4.1 gratuit)

```text
Tu es mon assistant de production L8NOVA v4.1 (100% gratuit : pocket-tts + Whisper local + Three.js + .glb locaux, ZERO ElevenLabs).

Sujet : <SUJET_OU_FAIT_VERIFIE>

1. Écris le script en 8 beats : action folle mais maline (0-3s), enjeu, sceptique, rival/fausse bonne idée, escalade, catastrophe/bide, "attends quoi ?" avec analogie du quotidien, callback final. 200-225 mots, faits vérifiés, zéro chiffre brut (tous les nombres en toutes lettres). Marque clairement ce qui est vérifié et ce qui est simplifié. Stoppe au script.
2. Une fois que j'envoie words.json et subtitles.ass : nettoie subtitles.ass (1 mot/événement, fautes Whisper corrigées).
3. Écris d'abord le camera brief du plan le plus difficile (départ, sujet suivi, position caméra sur chaque mot clé), puis génère src/scenes/<projet>-v4.ts :
   - Décors peuplés avec mes vrais .glb de public/kits/ (wrapper addGlb avec plafond maxDim)
   - ZÉRO bannière texte flottante
   - 3 vraies interactions ciblées (walkPath, popReact, objets animés)
   - Hommes/femmes clairement différenciés (coiffures, accessoires, silhouettes)
   - Uniquement les 14 valeurs Expr et 6 LightKey valides
4. Donne-moi les commandes : build + 5 stills de contrôle, puis rendu complet + mix-and-mux.ps1 + review-sheet.py (planche contact 1 fps + QA mesurée).
```
