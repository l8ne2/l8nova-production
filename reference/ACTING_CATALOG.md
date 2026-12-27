# Catalogue d'acting L8NOVA Studio v9

## 22 Gestes (`front.gesture` + `front.gestureT` dans `src/core/toon.ts`)

| Catégorie | Gestes | Idéal pour |
| --- | --- | --- |
| **Attitudes** | `hips`, `cross`, `shrug`, `think`, `facepalm`, `leanBack` | Hook sceptique, *deadpan*, doute, embarras |
| **Explication** | `point`, `pointLeft`, `pointDown`, `pointUp`, `present`, `talk`, `count`, `whisper` | Montrer un objet, un graphique, un secret ou énumérer |
| **Réaction forte** | `panic`, `headHold`, `stop`, `push` | Danger, flambement, catastrophe, effort physique |
| **Victoire / Histoire** | `thumbsUp`, `clap`, `cheer`, `salute` | Payoff final, armée/histoire (Guerre des Émeus 1932) |

## 14 Helpers de mouvement (`src/core/acting.ts`)
- **Déplacement :** `walkPath`, `runPath`, `zeroGFloat`
- **Action & comédie :** `jumpArc`, `recoilBack`, `shiver`, `popReact`, `bounceReact`
- **Micro-vie continue :** `idleBreath`, `autoBlink`, `headNod`, `headShake`
- **Utilitaires :** `clamp01`, `smootherstep`

## Exemple rapide
```ts
const j = jumpArc(t, 22.1, 0.7, 0.55);
const blink = autoBlink(t, 1);
const br = idleBreath(t, 1);
front: {
  mode: "stand",
  gesture: "salute",
  gestureT: t,
  tilt: br.tilt,
  headTilt: br.headTilt + headNod(t, 2.0, 3.2),
  blink,
}
```
