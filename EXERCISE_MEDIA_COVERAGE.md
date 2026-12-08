# Exercise media coverage

I audited every stable exercise ID against the procedural 3D definitions, illustration source, video registry and generated preview assets. The [per-ID manifest](src/exercises/studio/manifest.json) records delivery format, provenance, equipment coverage, fallback and review status. A preview does not count as a demonstration.

| Coverage | Exercises |
| --- | ---: |
| Total | 171 |
| Interactive 3D, including three with an illustrated fallback | 11 |
| Illustrated sequences | 12 |
| Illustrated only | 9 |
| Verified videos | 0 |
| No visual demonstration | 151 |
| Equipment-dependent exercises missing an interactive 3D equipment model | 108 |
| Broken controlled references detected | 0 |
| Professionally technique reviewed | 0 |

The 108 equipment gaps include 28 machines, 19 cable movements, 26 dumbbell movements, 17 band movements and 18 barbell movements. Shared equipment can fill multiple gaps. This count is per exercise and includes exercises with a recognisable 2D equipment illustration.

## Findings and corrections

- The seven existing 3D demonstrations are retained: wall push-up, incline push-up, chair squat, dumbbell biceps curl, dumbbell hammer curl, dumbbell lateral raise and standing bodyweight calf raise.
- Counter sit-to-stand reused chair squat artwork with no hand support. The new sequence shows the chair and a separate fixed counter. Wall push-up hold reused a full push-up animation; it now shows a short bend and a held position with phase controls.
- Exercises with 3D-only coverage previously displayed a “No demonstration media” message below the Studio entry. The card now identifies the available format.
- The new equipment is deliberately representative of one common layout per exercise. Machine variation, anatomical accuracy across body types, safety and exercise technique require qualified review. All existing and new assets retain pending status.

## Machine batches

| Exercise | Current format | Remaining production work |
| --- | --- | --- |
| Chest press | Interactive 3D | Verify arms, seat alignment and comfortable range on comparable equipment. |
| Leg press | Illustrated | Model sled/rack, seat and safeties. Constrain both soles to the moving plate. |
| Lat pulldown | Written | Model high pulley, thigh restraint, lat bar, cable and stack. |
| Seated cable row | Interactive 3D | Review bracing, grip, and full return from side and rear. |
| Shoulder press | Illustrated | Model press arms, adjustable seat and handle options. |
| Leg extension | Interactive 3D | Review pivot, roller position and working range. |
| Seated leg curl | Illustrated | Model thigh restraint, pivot and lower-leg roller. |
| Lying leg curl | Illustrated | Model bench, hip support and posterior ankle contact. |
| Pec deck | Written | Model the handle-based variant with its arc and chest-height setup. |
| Assisted pull-up | Written | Model counterweighted platform, grip and safe mounting. |
| Cable triceps pushdown | Interactive 3D | Review the high pulley and bar path on physical equipment. |
| Hip abduction and adduction | Written | Build separate starts and opposing arcs with matching pads. |
| Machine calf raises | Written | Separate standing shoulder-pad and seated thigh-pad rigs. Standing bodyweight calf raise already has 3D. |
| Smith machine | No catalog ID | Scope the specific exercise, e.g. Smith squat, before adding a stable ID and its rail, hooks, and stops. |

The [complete remaining ID backlog](EXERCISE_MEDIA_BACKLOG.md) groups all 151 uncovered exercises by equipment. Complete the beginner machine group first, then foundational patterns and accessible progressions, then the remaining equipment groups. Promote an asset from pending technique review only with named reviewer sign-off and recorded notes. Measure frame pacing, memory and temperature on a mid-range Android phone before expanding high-detail assets.

## Technical verification

- `npm run media:check` passed after generation. It checked all 171 IDs and generated files, nine movement samples across five camera angles for each 3D scene, and paired source paths for the illustrations.
- All 124 regression tests and 20 Expo Doctor checks passed. The Android bundle exported. Machine tests cover arm and leg lengths, hand-to-bar contact, footplate contact, roller-to-shin alignment, weight-stack travel, smooth return endpoints and single-repetition playback.
- The existing development APK rendered chest press and seated cable row on the Android emulator. I exercised chest-press playback, phases, overlay and expanded view, and visually compared the row at start and end. [Chest press playback](/private/tmp/formfit-media-qa/chest-playing.png) · [Row start](/private/tmp/formfit-media-qa/row.png) · [Row end](/private/tmp/formfit-media-qa/row-end.png)
- Host projection samples for the first batch were under 1 ms at the 95th percentile in Node before the final footplate geometry adjustment. Those samples exclude React reconciliation and Android drawing. Frame pacing, memory and battery on physical Android hardware remain unmeasured.
