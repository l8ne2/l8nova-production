# L8NOVA v5 — Pack Ricks Clips Upgrade (MIT)

Décompresse ce zip directement à la racine de :
`C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE\`

## Contenu installé
- `scripts/still_frame.py` — mesure le mouvement réel (fenêtres 0.5 s et 1 s) calibré sur 29 hooks Ricks Clips.
- `scripts/smooth_camera.py` — vérifie la fluidité caméra au flux optique (sans secousse ni coup de zoom).
- `public/assets/sky_pano.jpg` — ciel panoramique prêt à l'emploi.
- `public/kits/pirates/deck.glb` — pont de bateau 3D détaillé et éclairé (`/kits/pirates/deck.glb`).
- `reference/STYLE_NUMBERS.md` — cibles mesurées couleur (CIELAB), ombres violet-indigo, acting et caméra.
- `reference/GATE.md` — grille qualité 27 points.

## Tester tout de suite sur `coque_rouge_final_loud.mp4`
```powershell
python scripts/still_frame.py "..\..\05_OUTPUT\coque_rouge_final_loud.mp4"
python scripts/smooth_camera.py "..\..\05_OUTPUT\coque_rouge_final_loud.mp4"
```
