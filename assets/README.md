# Kuvitus (vaihe 4.2)

Tyyli ja hahmot: `docs/characters.md`.

- `avatars/<id>.svg` – 13 hahmoa (viewBox 0 0 128 128, pyöreä tausta). Lähde: `node assets/avatars/generate.mjs`.
- `cards/<variantti>/<RANK><SUIT>.svg` + `back.svg` – 52 korttia, 2 jokeria + selkä (viewBox 0 0 250 350, id kuten engine: `AS`, `TD` = 10, `KH`, `XR` = punainen jokeri, `XB` = musta jokeri).
  Variantit: `standard` (A/K/Q/J), `finnish` (1/13/12/11), `standard-4color`, `finnish-4color`
  (♠ musta, ♥ punainen, ♦ sininen, ♣ vihreä). Jokereita käyttää vain Tractor. Generointi: `node assets/cards/generate.mjs`.
- `export-ios.sh` – kopioi avatarit `ios/.../KorttipeliUI/Resources/Avatars.xcassets`-katalogiin (Preserves Vector Data).
  Aja avatarien muutosten jälkeen generaattorin perään.

Generoidut tiedostot ovat versionhallinnassa; ei ulkoisia fontteja tai kuvia (kortti-indeksit käyttävät yleistä sans-serif-fonttia).
Esikatselu macOS:llä: `qlmanage -t -s 256 -o /tmp/x assets/avatars/*.svg`.
