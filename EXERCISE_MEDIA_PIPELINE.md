# Exercise media pipeline

The running pipeline uses Node for asset generation and the existing React Native SVG runtime for projection. Studio mounts one canvas on demand. Library rows use static PNG thumbnails. Closing Studio frees its component state and playback timer. Playback also pauses when the app backgrounds or the stage scrolls off screen.

```sh
node scripts/exercise-media.cjs generate
npm run media:check
npm test
```

1. Match the stable ID, setup, equipment and movement in the catalog. Define one authored motion per exercise, including contacts and a comfortable range.
2. Add a distinct rig and equipment definition. [Machines](src/exercises/studio/machines.js) uses a shared seated rig, modular seats, towers and pivots and a two-bone solve for handle targets. The cable exercises draw the live cable segments, and machine pads and handles move with the corresponding joint or grip. [Geometry](src/exercises/studio/geometry.js) builds and projects the meshes, with an approximate optional muscle overlay. This is a rigid-segment mannequin with no skinned deformation or collision solver.
3. For a simpler visual, author two distinct source keys with explicit equipment support and paired paths in [machine illustrations](src/exercises/studio/machine-illustrations.js). The illustration is labelled as such and the written instructions remain available. Add videos only with source, rights holder, licence and verified playback.
4. Generate the manifest, PNGs and Metro index with the Node command above. The checker fails for missing, stale or orphan-referenced files, unknown IDs, non-finite mesh output, malformed pose pairs or invalid video registration. Registered but untested video entries would be reported separately from verified playback. Current registry is empty.
5. Validate equipment contact and return to setup. Check the front, side and rear camera views for framing and collisions. Verify scrubbing, loop, zoom, backgrounding and reduced motion on device. Obtain separate technique approval.

## Blender and GLB evaluation

Blender was unavailable on this host. The executed generator produced real PNG thumbnails and the per-ID manifest. The app renders original 3D geometry directly from exercise definitions. No GLB, animation export or video was generated.

If introducing a skinned pipeline, keep a shared metric-scale armature with IK targets for hands and feet and separate equipment pivots. Use Blender Python to validate armature, targets and clip names before export. Bake motion to pose-bone and equipment transforms, inspect the exported clip in a standalone glTF viewer and compare contact markers at setup, mid-rep, end range and restart. Export compact GLB and an independently reviewed, captioned MP4 for devices that cannot render interactive models. Re-check joint lengths, retargeting, frame pacing and memory before choosing an in-app GL renderer. [Blender glTF exporter](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html) · [Khronos glTF](https://registry.khronos.org/glTF/)

The current batch keeps the existing native dependencies and EAS runtime policy. A future native GL or video player needs its own compatibility assessment.
