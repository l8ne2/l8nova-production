# Installation rapide — L8NOVA v4.1 (100 % gratuit)

Décompresse ce zip directement dans :
`C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE\`

Contenu déjà placé aux bons emplacements :
- `scripts/review-sheet.py` -> Planche contact 1 fps + QA mesurée (HSV, plans figés, LUFS-I, True Peak)
- `L8NOVA_V4_GUIDE_ASSISTANT.md` -> Guide complet moteur + API + inventaire `.glb`
- `L8NOVA_V4_PROMPT_8BEATS.md` -> Méthode 8 beats + camera brief + prompt 100 % gratuit

## Commande PowerShell 5.1 (1 seule ligne)
```powershell
Expand-Archive -Path "$HOME\Downloads\l8nova-v4.1-upgrade.zip" -DestinationPath "C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE" -Force
```

## Vérification
```powershell
cd C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE
python scripts/review-sheet.py "..\..\05_OUTPUT\<projet>_final.mp4"
```
