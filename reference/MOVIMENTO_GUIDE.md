# L8NOVA v6 — Guide de mouvement continu (`MovimentoCameraRig`)

Basé sur la méthode `Trilha` (courbes `cubic-bezier` additives + `logZoom`).

## Règles clés
1. **Chevauchement obligatoire** : lance le mouvement suivant **0,3 à 1,3 s avant** la fin du précédent pour que la vitesse ne retombe jamais à zéro.
2. **Arrivée sur le mot clé** : utilise `addArrive(tempsMotCle, duree, delta, pico)` pour que le cadrage se pose pile sur le mot important de `words.json`.
3. **Zoom exponentiel** : anime toujours `logZoom` (`fov / exp(logZoom)`), jamais le FOV linéairement.
4. **Dérive permanente** : laisse une petite dérive (`driftPerSec` ~ `0.03–0.08`) sur `posZ` ou `logZoom` (`~0.015–0.025`).
5. **Rebonds (`bounce`)** :
   - Expressions / icônes : `overshoot = 0.08–0.14`, `2–3` oscillations
   - Texte / chiffres : `overshoot = 0.04–0.06`
   - Caméra : max `0.03`, `1` oscillation

## Exemple minimal dans une scène TypeScript
```ts
import { MovimentoCameraRig, Trilha, pico, picoSuave, freioLongo } from "../core/smooth-camera";

const camRig = new MovimentoCameraRig({
  baseFov: 46,
  posX: new Trilha(-1.8, 0.04).add(0.0, 2.4, 1.6, pico).add(1.8, 2.6, -0.9, picoSuave),
  posY: new Trilha(2.1, 0.01).addArrive(3.6, 1.6, -0.35, picoSuave),
  posZ: new Trilha(8.8, -0.08).add(2.0, 2.2, -1.6, picoSuave),
  lookX: new Trilha(0.2, 0.0).addArrive(3.6, 1.5, -0.4, freioLongo),
  lookY: new Trilha(1.3, 0.0),
  lookZ: new Trilha(-0.5, 0.0),
  logZoom: new Trilha(0.0, 0.022).addArrive(3.6, 1.4, 0.18, pico),
}, 30);
```
