# Installation L8NOVA v7 — Look Ricks Clips (`worldInk: false` + Expressions + Lunettes + `bounceReact`)

Extrais ce zip directement dans :
`C:\Users\hp\Desktop\L8NOVA-PRODUCTION\04_WORKSPACE\L8NOVA_ENGINE\`

**100 % rétrocompatible** avec toutes tes scènes existantes.

## Ce qui est ajouté
1. **`src/core/engine.ts`** : nouvelle option **`worldInk: false`** dans `new L8novaEngine(...)` → désactive le contour noir sur le décor 3D (les personnages 2D gardent leur contour marron-prune épais, exactement comme dans tes références Ricks Clips !).
2. **`src/core/toon.ts`** :
   - **5 nouvelles expressions *deadpan*** : `"deadpan"`, `"skeptical"`, `"smug"`, `"tired"`, `"worried"`.
   - **`glasses: true`** (ou couleur hex) → lunettes rondes cartoon.
   - **`beard: "#3c2a21"`** → barbe / collier de barbe.
   - **`headRatio: 0.79`** → tête ovale large **1,27 : 1** style Ricks Clips (défaut inchangé si omis).
3. **`src/core/characters.ts`** : expose `glasses`, `headRatio`, `beard` dans `createOutfit(...)`.
4. **`src/core/acting.ts`** : ajoute `bounceReact(t, hitT, duration, overshoot, oscillations)` (courbe rebond `docs/movimento.md`).

## Exemple rapide dans une nouvelle scène
```ts
const SCIENTIST = createOutfit({
  jacket: "#2c5a7a",
  pants: "#232533",
  boots: "#16161e",
  hair: "#5b483d",
  glasses: true,
  headRatio: 0.79, // ovale large 1,27:1 style Ricks Clips
});

const engine = new L8novaEngine(canvas, story, {
  multisampling: 4,
  grain: true,
  grainAmount: 0.008,
  worldInk: false, // décor 3D propre sans contours noirs !
});
```
