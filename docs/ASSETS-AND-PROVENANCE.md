# Assets and provenance

| Asset | Source | How it is used |
|---|---|---|
| `public/JetDeauView.jpeg` | Supplied by the project owner as a visual reference (AI-generated image of the Jet d'Eau and the Christmas waterfront). | Source material only. |
| `public/images/jet-deau-plate.jpg` | Derived from `JetDeauView.jpeg` by `scripts/make-jet-plate.py`: the baked-in fountain and its reflection streak are removed (row-wise interpolation plus borrowed sky/water texture), then upscaled 2x (Lanczos) with light sharpening. | Background plate of the dedicated Jet d'Eau scene. The water, spray, mist, base light, lake reflection and colour wash are rendered live on top of it. |
| `public/images/geneva-christmas-panorama.png` | Supplied by the project owner (AI-generated). | Phase 1 fallback only. |
| Map data | OpenFreeMap / OpenMapTiles, data from OpenStreetMap (ODbL), attribution shown on the map. | City map. |

The plate is a 1024x683 source upscaled to 2048x1366, so it is soft at full-screen sizes. Replace it with a
higher-resolution fountain-free photograph (same framing) for a crisper result; the fountain base and height are
configured by `BASE` and `HEIGHT` at the top of `geneva-jet-scene.js`.
