# Erreurs déjà résolues (`cartoon-shorts` C++20 / PowerShell)

1. **`rk::Lamp` attend `color`, pas `vec3`**
   - Erreur : `cannot convert initializer list argument to 'rk::Lamp'`
   - Fix : `blue ? color{0.18, 0.45, 1.0} : color{1.0, 0.18, 0.15}`

2. **PowerShell 5.1 ajoute un BOM UTF-8**
   - Erreur : `radar_piege_timing.txt: there is no shot called ""`
   - Fix : écrire les `*_timing.txt` sans BOM et en LF :
     `[System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))`

3. **Ordre strict des champs dans `->key({...})` (C++20 designated initializers)**
   - Ordre officiel (`kit/people.h`) :
     `t, dur, ease, settle, face, pose, eyes, eyeL, eyeR, brows, mouth, gaze, browL, browR, yaw, pitch, tilt, lean, sweat, shake, glasses, handL, handR, gripL, gripR, talk, at, walk, squeeze, wind, pop, dart, blink, shades, shadesInHand, glint, pressL, pressR, push, slam`
   - Exemple classique : `pose` **avant** `talk`, `browR` **avant** `yaw`/`tilt`, `talk` **avant** `pop`.

4. **Confusions `face` vs `pose`**
   - `"think"` est une **pose**, pas un visage (utiliser `.face = "suspicious"`).
   - `"cheerful"` est un **visage**, pas une pose (utiliser `.pose = "relaxed"` ou `"brace"`).

5. **Signatures réelles de `rk::scene`**
   - Matériau : `surf("#hex", {.pattern = Pat::Planks})` (pas `mat(...)`)
   - Boîte : `box({w, h, d}, {x, y, z}, mat)` (pas `box(w, h, d, mat, pos)`)
   - Cylindre : `mesh(cylinderGeo(rTop, rBot, h, seg), mat, {x, y, z})` (pas `cyl(...)`)

6. **Voix `pocket-tts` : header WAV placeholder + volume bas**
   - Symptôme : `wave.open()` lit `41666 s` et `RMS -28 dBFS`.
   - Fix systématique : `ffmpeg -y -i $rawVo -ar 48000 -ac 1 -af "loudnorm=I=-14:TP=-1.5:LRA=7" $vo`

7. **Échapper les chemins Windows dans le filtre FFmpeg `ass=`**
   - Copier le `.ass` dans `05_OUTPUT`, faire `Set-Location $outDir`, puis passer le nom relatif : `-vf "ass=mon_short.ass"`.

8. **Ne pas nommer la variable `--voice` par erreur (`$voWav` vs `$vo`)**
   - Toujours fournir des blocs PowerShell autonomes qui redéfinissent `$cs`, `$test`, `$rawVo`, `$vo`.
