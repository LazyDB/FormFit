# Interactive 3D production

Stable IDs connect the [catalog](src/exercises/catalog.js), the Blender exports, the thumbnails and the exercise guide. The current viewport draws sampled MPFB skin deformation and the corresponding moving equipment. The production profiles choose external motions and equipment or exercise-specific FormFit authored targets. [Production profiles](tools/exercise-blender/production-profiles.json) · [Runtime projection](src/exercises/studio/geometry.js)

```sh
npm run media:audit
npm run media:generate:3d
npm run media:validate:3d
npm run media:sheets -- /tmp/formfit-universal-3d
npm run media:check
```

Resume a batch by authoring its equipment and motion, then running generation and validation. The generator only writes changed outputs and fails on unknown IDs, malformed paths, missing equipment or invalid projections. Contact sheets show three movement phases in two views. The strict release check exits nonzero until all exercises have production validation. Coverage and release review have separate counts. [Production backlog](EXERCISE_MEDIA_BACKLOG.md)

The app uses Expo 58, React 19, React Native 0.88 and the existing SVG renderer, with gestures through PanResponder. Expo GL, Fiber native and Three.js would enable GPU rendering and skinned glTF animation, but the current build has no Expo GL. A new backend has not been profiled on physical Android. React Native WebGPU was therefore not introduced. Keep the current renderer until a professional character and an isolated performance comparison justify a switch. [Fiber native](https://r3f.docs.pmnd.rs/getting-started/installation) · [Expo GL](https://docs.expo.dev/versions/latest/sdk/gl-view/) · [Khronos glTF](https://registry.khronos.org/glTF/)

## Blender production

Blender 5.3.0 ran from `/Applications/Blender.app/Contents/MacOS/Blender`. Background execution imports the pinned MakeHuman/MPFB assets, builds the provided Game Engine deform skeleton, trims the skin to four influences, and bakes each movement in Blender. Analytical two-bone targets from existing motion definitions drive the retarget. The Blender stage creates matching equipment parts and keys their positions, directions and scales. Rigify and the MPFB Blender extension were evaluated as authoring aids. This run uses the MPFB source data directly and requires no extension installation. [MPFB asset licence](https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.ASSETS.md) · [MPFB rig choices](https://static.makehumancommunity.org/mpfb/docs/characters/rig.html) · [Blender glTF exporter](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html)

```sh
node tools/exercise-blender/produce.cjs --batch machines
node tools/exercise-blender/produce.cjs --batch cables cable-face-pull
npm run media:generate:3d
npm run media:blender:validate -- /tmp/formfit-blender-qa
npm run media:validate:3d
node tools/exercise-blender/update-provenance.cjs
node tools/exercise-blender/track-production.cjs
```

Each asset has a source fingerprint. Blender resumes completed clips when their outputs and fingerprints match. A topology change requires rebuilding all clips to keep the shared vertex index consistent. Editable production scenes live in `tools/exercise-blender/production-scenes`, and authoring GLBs contain the skeleton, skin weights, animation and keyed props. The runtime loads the shared triangle index and the selected clip’s compact 25-sample deformation and equipment tracks. [Batch logs and visual sheets](tools/exercise-blender/production-reports)
