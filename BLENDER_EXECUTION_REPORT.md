# Blender execution and Android validation

The five pilots share the MakeHuman/MPFB hm08 body, Game Engine skeleton and normalized skin weights. Original assets retain their authors, versioned download URLs, rights and checksums in [ASSET_PROVENANCE.json](ASSET_PROVENANCE.json). All integrated input assets carry individual CC0 evidence. FormFit authors the equipment-specific motions and the adaptations.

| Exercise and stable ID | Animation | Equipment | Changes |
| --- | --- | --- | --- |
| `pushup` | Kimorel `rep` | Floor | Raised top plank, retargeted and corrected flat palms, kept toes planted and closed the loop. |
| `curl` | Kimorel `rep` plus two hand-grip nodes | Kimorel dumbbell | Reused source curl timing and hand-grip transforms. Fitted dumbbells and added finger flexion. |
| `chestpress` | FormFit motion driven by machine pivot | Innerscene seated selectorized chest press | Separated grips, converging arms, cam, selected plates, and cable segments. Fit seated shoulder and grip landmarks. |
| `pulldown` | FormFit motion driven by cable and bar | 3DAssets.dev lat pulldown station | Separated bar and selected plates. Replaced fixed cable with tensioned segments and fit the bar’s reach and chest approach. |
| `legpress` | FormFit motion driven by sled travel | 3DAssets.dev 45° leg press | Separated the sled, plates, platform and backrest. Repositioned the backrest away from the sled and drove foot targets along the rail travel. |

## Generated files

| ID | Duration | GLB bytes | Runtime bytes | Geometry | Review files |
| --- | ---: | ---: | ---: | --- | --- |
| `pushup` | 4.0 s | 124,560 | 87,801 | 856 body + 0 prop triangles | [BLEND](tools/exercise-blender/checkpoint-scenes/pushup.blend) · [GLB](src/exercises/studio/blender/authoring/pushup.glb) · [Contact sheet](tools/exercise-blender/checkpoint-reports/previews/pushup.png) · [Blender setup](tools/exercise-blender/checkpoint-reports/blender-previews/pushup-setup.png) · [Blender peak](tools/exercise-blender/checkpoint-reports/blender-previews/pushup-peak.png) |
| `curl` | 4.0 s | 104,448 | 98,364 | 856 body + 264 prop triangles | [BLEND](tools/exercise-blender/checkpoint-scenes/curl.blend) · [GLB](src/exercises/studio/blender/authoring/curl.glb) · [Contact sheet](tools/exercise-blender/checkpoint-reports/previews/curl.png) · [Blender setup](tools/exercise-blender/checkpoint-reports/blender-previews/curl-setup.png) · [Blender peak](tools/exercise-blender/checkpoint-reports/blender-previews/curl-peak.png) |
| `chestpress` | 4.0 s | 161,712 | 147,375 | 856 body + 2078 prop triangles | [BLEND](tools/exercise-blender/checkpoint-scenes/chestpress.blend) · [GLB](src/exercises/studio/blender/authoring/chestpress.glb) · [Contact sheet](tools/exercise-blender/checkpoint-reports/previews/chestpress.png) · [Blender setup](tools/exercise-blender/checkpoint-reports/blender-previews/chestpress-setup.png) · [Blender peak](tools/exercise-blender/checkpoint-reports/blender-previews/chestpress-peak.png) |
| `pulldown` | 4.0 s | 152,372 | 140,757 | 856 body + 2052 prop triangles | [BLEND](tools/exercise-blender/checkpoint-scenes/pulldown.blend) · [GLB](src/exercises/studio/blender/authoring/pulldown.glb) · [Contact sheet](tools/exercise-blender/checkpoint-reports/previews/pulldown.png) · [Blender setup](tools/exercise-blender/checkpoint-reports/blender-previews/pulldown-setup.png) · [Blender peak](tools/exercise-blender/checkpoint-reports/blender-previews/pulldown-peak.png) |
| `legpress` | 4.5 s | 143,840 | 135,459 | 856 body + 1997 prop triangles | [BLEND](tools/exercise-blender/checkpoint-scenes/legpress.blend) · [GLB](src/exercises/studio/blender/authoring/legpress.glb) · [Contact sheet](tools/exercise-blender/checkpoint-reports/previews/legpress.png) · [Blender setup](tools/exercise-blender/checkpoint-reports/blender-previews/legpress-setup.png) · [Blender peak](tools/exercise-blender/checkpoint-reports/blender-previews/legpress-peak.png) |

The contact sheets use the actual mobile projection. Rows show setup, transition and peak. Columns show two camera angles. The Blender stills use the editable scenes and a CPU Cycles render. The render inspection led to adjustments to high-plank height and hand orientation, athlete reach at the lat bar, press-arm travel, seated foot contact, and leg-press backrest and sled travel.

## Execution

Blender 5.3.0, build `02f0899d78e3`, was used in background mode. Only FormFit Python ran. The GLB importer read the pinned binaries directly.

```sh
FORMFIT_BLENDER=/Applications/Blender.app/Contents/MacOS/Blender \
  node tools/exercise-blender/produce.cjs --checkpoint
npm run media:generate
node tools/exercise-blender/validate.cjs /tmp/formfit-open-preview
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --threads 5 --python-exit-code 1 --python tools/exercise-blender/render-checkpoint.py -- \
  tools/exercise-blender/checkpoint-reports/viewpoints.json
```

The wrapper invoked Blender with `--background --factory-startup --python-exit-code 1 --python tools/exercise-blender/produce.py -- <poses.json> <output>`. It saved five editable scenes and five animated output GLBs, then wrote indexed equipment and 25 MPFB mesh frames per clip. The macOS sandbox blocked Blender’s optional user thumbnail-cache write. The Blender files and renders were saved in the workspace. [Bake log](tools/exercise-blender/checkpoint-reports/blender-run.txt) · [Render log](tools/exercise-blender/checkpoint-reports/blender-renders.txt)

### Retargeting details

| Source | Extracted actions and rig | FormFit treatment |
| --- | --- | --- |
| Kimorel push-up | `rep`, 4.0 s; 18 skin joints; 9 animated nodes | Maps pelvis, chest, neck and head plus bilateral upper arm, forearm, hand, thigh, shin and foot to corresponding MPFB limb segments. Adds fixed floor-contact targets, analytic elbow correction and palm-orientation correction. |
| Kimorel curl | `rep`, 4.0 s; 18 skin joints; 6 animated nodes | Same landmark mapping with two separately animated grip empties. Keeps the standing root, grounds the feet and bakes forearm, grip and finger changes. |
| Mesh2Motion comparison | `Pushup`, 1.542 s, 66 named joints including finger chains | Imported for inspection. No reference mesh, decoder or animation ships. |
| 3DAssets.dev lat station | `open` and `close`, 1.4 s each, one stack transform | Replaced the generic transforms with the FormFit repetition’s bar and selected plate tracks. |
| Other acquired props | Static meshes | Welds UV seam duplicates before separating connected components. Discards source materials and textures, applies FormFit palette and bakes only the moving groups. |

The pose solver aligns source landmark directions to the MPFB rest matrices, enforces limb reach on the two-bone targets and interpolates the baked sample frames. Source loop seams are normalized to the first frame. Machine pivots and the sled axis drive the targets before applying the same weighted armature. These checks cover kinematics and renderability. They do not establish clinical or coaching approval.

## Runtime validation

- The 18 Blender clips pass the structural GLB, weighted skeleton, live-motion, projection, equipment and loop checks. The five pilots reuse one runtime body topology with separate equipment meshes. Their authoring GLBs and Blender files are outside the Metro import graph.
- The existing React Native SVG renderer and gestures remain in use. Metro loads the player and mesh decoder on demand. There are no additional native modules or runtime decoders. Playback stops on screen exit, modal close or backgrounding, and paused clips render on interaction.
- The archived FormFit development APK cold-started with the saved emulator profile. All five demonstrations opened, animated, paused and closed through Train → Exercise library. A physical Samsung was absent from ADB. Gesture fidelity, performance and Samsung Health on the phone remain pending. No APK build or OTA was submitted.
- All 128 tests passed. Expo’s Android export succeeded. SDK compatibility was checked against the local Expo SDK 58 matrix.

Use `EXPO_PUBLIC_FORMFIT_STUDIO_MODE=checkpoint npm run dev` to review these five. The owner subsequently approved these five visually and functionally on Samsung. Qualified technique review remains pending.

## Full-catalog production

Blender 5.3 saved all 166 production scenes separately from the five owner-approved benchmark files. Every clip contains weighted animation on the shared MPFB topology and an exercise-specific viewport motion. Prop geometry is baked and checked against the mobile triangle budget. Some background Blender runs could not write an operating-system thumbnail outside the workspace. All editable scenes, GLBs and runtime contact sheets are present.

| Batch | New demonstrations | Upgraded demonstrations | Blender log |
| --- | ---: | ---: | --- |
| machines | 16 | 6 | [Execution](tools/exercise-blender/production-reports/machines.txt) |
| cables | 18 | 1 | [Execution](tools/exercise-blender/production-reports/cables.txt) |
| dumbbells | 26 | 2 | [Execution](tools/exercise-blender/production-reports/dumbbells.txt) |
| barbells | 18 | 0 | [Execution](tools/exercise-blender/production-reports/barbells.txt) |
| bodyweight | 13 | 10 | [Execution](tools/exercise-blender/production-reports/bodyweight.txt) |
| core | 6 | 5 | [Execution](tools/exercise-blender/production-reports/core.txt) |
| bands | 17 | 0 | [Execution](tools/exercise-blender/production-reports/bands.txt) |
| cardio | 9 | 3 | [Execution](tools/exercise-blender/production-reports/cardio.txt) |
| mobility | 15 | 1 | [Execution](tools/exercise-blender/production-reports/mobility.txt) |

- **Source reuse** — Selected named actions from the pinned Kimorel and Desk Break libraries, transferred joint landmarks onto the same MPFB rig, and reused the source equipment meshes where they fit. The Innerscene and 3DAssets models received separate moving components and were fitted to the athlete’s hand and foot targets. Fitted original equipment was authored for variants that needed different pivots, supports or travel. [Licences and provenance](MEDIA_LICENSES.md)
- **Files and renders** — 10,990,820 runtime bytes across 171 independently selected clip modules. The 21,739,480 bytes of authoring GLBs stay outside the mobile import graph. [All 171 multi-angle contact sheets](tools/exercise-blender/production-reports/sheets) · [Per-exercise files and checksums](ASSET_PROVENANCE.json)
- **Visual fixes** — Contact-sheet screening exposed a Blender importer display helper mistakenly copied as equipment. Removed it, added a validator that rejects exported rig helpers, and verified weighted exercises carry their intended props. Custom machine models such as the hip abductor, reverse pec deck and stairmill have simpler silhouettes. Grip and seat, pad or shoe contact still need per-clip visual acceptance. The 430-vertex mesh also limits hand shape and flexion detail.
- **Android** — The owner used a Samsung phone for the five benchmark scenes. The available emulator used the archived APK and normal mode, and playback was checked for 36 representative exercises across 36 catalog movement patterns. Gesture and performance findings are recorded separately. [Emulator playback log](tools/exercise-blender/production-reports/android-movements.txt) · [Performance](MEDIA_PERFORMANCE_REPORT.md)
- **Tests** — 128 tests, static whitespace checks, the full media validator and Android bundle export passed. Expo Doctor passed 19 of 20 and reported SDK 58 patch differences in Expo, Expo File System, Expo Status Bar and React Native. The strict release gate still reports pending qualified technique and production review. No EAS build or OTA update was submitted.

`node tools/exercise-blender/produce.cjs --batch <batch> [ids...]` executes the selected Blender production batch. Rebuild runtime metadata with `npm run media:generate` and run `npm run media:validate:3d` before review. [Resumable production ledger](EXERCISE_3D_PRODUCTION.json)
