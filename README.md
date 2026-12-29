# L8NOVA Production — Branche `v1-cartoon`

Production **100 % gratuite et locale** de YouTube Shorts en français dans le style **Ricks Clips** (personnages 2D encrés dans un monde 3D ensoleillé), propulsée par le moteur natif **C++20 + OpenGL 4.1 (`cartoon-shorts`)** sur Windows.

> **Important (licence)** : le dossier du moteur d'origine (`CARTOON_ENGINE/cartoon-shorts/`) est volontairement exclu par `.gitignore` (sa licence interdit de redistribuer le skill lui-même). Ce dépôt contient uniquement **nos propres scènes, timings, voix/scripts, sous-titres, personnages ajoutés et documentation**.

## Branches du dépôt
- **`v1-cartoon`** (active) : pipeline natif **C++20 + OpenGL 4.1** (`1080×1920 @ 30 fps`, ~1 s/frame sur Intel UHD 620).
- **`v10-remotion`** : ancien pipeline Three.js + Remotion conservé en archive.

## Arborescence locale (`C:\Users\hp\Desktop\L8NOVA-PRODUCTION`)

```text
L8NOVA-PRODUCTION/
├── 03_INPUT/
│   └── voiceovers/             # Voix off .wav + versions normalisees *_loud.wav (-14 LUFS) + .ass
├── 04_WORKSPACE/
│   ├── CARTOON_ENGINE/         # [IGNORE PAR GIT] Moteur cartoon-shorts installe en local
│   ├── CARTOON_TEST/           # Scenes actives (.cpp, *_timing.txt, VOIX_OFF_*.txt, out/)
│   └── L8NOVA_ENGINE/          # [Archive v10-remotion] Remotion + Three.js + assets PBR CC0
├── 05_OUTPUT/                  # MP4 finaux prets a publier + sous-titres incrustes
├── 06_TEMP/                    # Fichiers temporaires (a vider regulierement)
└── docs/
    ├── ASSISTANT_BRIEF.md      # Briefing complet & contrat de livraison pour l'assistant IA
    ├── GOTCHAS_CPP.md          # Erreurs C++20 / OpenGL / PowerShell deja resolues
    ├── STORY_CHECKLIST.md      # Regles editoriales Ricks Clips
    └── NEW_STORY_TEMPLATE.md   # Template de demande pour lancer un nouveau Short
```

## Machine de rendu & stack (100 % gratuit & local)
- **PC** : HP ZBook 14u G6, Windows 11 Pro, Intel Core i5-8365U (4c/8t), 16 Go DDR4, Intel UHD Graphics 620 (OpenGL 4.1).
- **Outils** : Python `3.11.0`, LLVM-MinGW UCRT (`x86_64-w64-mingw32-clang++` via `winget install -e --id MartinStorsjo.LLVM-MinGW.UCRT`), FFmpeg `9.x`, Git.
- **Espace disque** : ~23 Go libres sur `C:` → nettoyer `CARTOON_TEST/out/` et `06_TEMP/` après chaque export final.
- **Voix off gratuites** : `edge-tts` (`fr-FR-RemyMultilingualNeural` ou `fr-FR-HenriNeural`) ou `pocket-tts` (local CPU).

## Personnages disponibles dans notre moteur local
- **Natifs** : `max`, `leo`, `ivy`, `gus`
- **Personnages historiques ajoutés (`people_cast.cpp`)** :
  - `voigt` : uniforme bleu prussien à double boutonnage, col rouge, épaulettes dorées, baudrier cuir, lunettes rondes, moustache grise + casquette à visière et cocarde.
  - `soldat` : tunique bleue prussienne, col rouge, pattes d'épaule rouges + casque à pointe (`Pickelhaube`).
  - `maire` : redingote bordeaux/anthracite, gilet, nœud papillon rouge, lunettes rondes + moustache foncée.

## Shorts réalisés (V1 Cartoon)
1. **`radar_piege`** — *Le radar qu'il a voulu piéger* (6 plans, `17,80 s`, `max` + `gus` + coupé jaune + double radar).
2. **`faux_capitaine_cs`** — *Le faux capitaine (Wilhelm Voigt, 1906)* (19 plans dynamiques, `53,80 s`, `voigt` + `soldat` + `maire` + façades `FRIPERIE` / `MAIRIE KÖPENICK` / `POSTE` + bureau aux piles d'or).

## Commandes de base (PowerShell)

```powershell
$cs   = "C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\CARTOON_ENGINE\cartoon-shorts"
$test = "C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\CARTOON_TEST"
Set-Location $test

# Verifier l'environnement
python "$cs\scripts\short.py" check

# Lister les plans (compile en ~4-14 s)
python "$cs\scripts\short.py" shots mon_short.cpp

# Planche-contact obligatoire AVANT le rendu long
python "$cs\scripts\short.py" sheet mon_short.cpp --every 1.5

# Preview demi-resolution + Rendu final 1080x1920 @ 30 fps
python "$cs\scripts\short.py" preview mon_short.cpp --voice "C:\Users\hp\Desktop\L8NOVA-PRODUCTION\03_INPUT\voiceovers\mon_short_loud.wav"
python "$cs\scripts\short.py" film mon_short.cpp --voice "C:\Users\hp\Desktop\L8NOVA-PRODUCTION\03_INPUT\voiceovers\mon_short_loud.wav"
```
