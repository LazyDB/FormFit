# Interactive exercise performance

## Earlier viewport measurements

Exercise lists load static thumbnails. Each Studio opening mounts a single SVG projection surface. The renderer maintains a shared procedural body representation and recomputes frames only when playing or when the camera or overlay changes. Once a timed hold reaches its pose, its remaining timer does not rerender the mesh. Unmounting clears timers, app-state subscriptions and pending camera animation. Playback pauses in the background or when the stage scrolls outside the view.

Removing the four MP4s saves 679,658 bundled bytes before packaging. The 33 PNG thumbnails total 26,996 bytes. Source geometry and thumbnails replace large per-exercise media files. No new native module was added. Existing Expo Asset remains available transitively through Expo. Expo Video was removed. The APK used for testing predated Expo Video, so it did not require a rebuild to load Studio through Metro. A binary that already includes Expo Video requires a rebuild to remove that native code. Keep EAS fingerprint checks before OTA delivery.

Physical Samsung frame pacing, steady-state memory, battery and multitouch behaviour are unmeasured. The software renderer targets a 34 ms update interval, which is a scheduling setting and does not establish achieved FPS.

## Blender playback measurement

The 16 Blender pose streams occupy 1,376,448 bytes plus a shared triangle index of about 13 KiB. The Android Hermes bundle is about 4.7 MB, up from about 3.4 MB in the preceding export. The 1,834,168 bytes of authoring GLBs are not packaged as app assets.

I measured machine chest press on the existing Android emulator development APK while playing and orbiting. The initial window recorded 53 frames, 48 ms median and 69 ms p95. With depth-band SVG batching the repeat recorded 99 frames, 53 ms median and 105 ms p95. Both samples reported 100% janky frames. Process PSS was approximately 384 MiB and 365 MiB respectively. These short samples include Android window rendering and interaction overhead. They do not establish a sustained frame rate or an improvement in pacing. The current SVG path falls short of the intended performance target on this setup. A GPU skeletal renderer and a physical Samsung comparison remain open. [Initial trace](/private/tmp/formfit-blender-qa/gfxinfo.txt) · [Batched trace](/private/tmp/formfit-blender-qa/gfxinfo-batched.txt)

## Full-catalog production

| Asset or build output | Bytes |
| --- | ---: |
| 171 runtime clip modules | 10,990,820 |
| Smallest runtime clip | 46,055 |
| Median runtime clip | 56,201 |
| Largest runtime clip | 147,375 |
| Catalog thumbnails | 165,037 |
| 171 authoring GLBs | 21,739,480 |
| Android Hermes export | 14,530,032 |

All clips share one MPFB body topology. New clips store vertex differences as variable-length integers and decode them only when selected. The previous encoding remains readable for the five approved clips. Rigid equipment and floor projections are cached for a fixed camera and reused during playback. The lazy Metro Android startup response was 7,353,278 bytes of development JavaScript and omitted both the renderer and the vertex decoder. The Android Hermes export packages the libraries so normal use can load their modules locally. Source GLBs and editable Blender files are outside the app import graph.

Short Android `gfxinfo` samples used the existing development APK on the emulator, with normal-mode playback. The measurements include the whole Android window. The sample for dumbbell incline press preceded the final bench angle change.

| Exercise | Rendered frames | 95th-percentile frame time | Frames reported janky |
| --- | ---: | ---: | ---: |
| Leg extension | 23 | 93 ms | 100% |
| Cable face pull | 32 | 69 ms | 100% |
| Incline dumbbell press | 32 | 81 ms | 100% |
| Pec deck fly | 28 | 73 ms | 100% |
| Easy walk–jog intervals | 43 | 125 ms | 100% |
| Resistance band overhead press | 32 | 133 ms | 100% |
| Knee side plank | 24 | 69 ms | 100% |
| Dumbbell suitcase carry | 38 | 101 ms | 100% |

Playback functioned in these windows, with uneven pacing on the emulator. Physical Samsung frame timing, sustained rendering, memory and multitouch remain unmeasured for the expanded library. The owner's Samsung check covered visual appearance and basic playback for the five benchmarks. [Recorded Android traces](tools/exercise-blender/production-reports/android-performance)
