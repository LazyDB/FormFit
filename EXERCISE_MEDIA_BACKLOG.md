# Interactive 3D production backlog

The catalog has 0 missing interactive demonstrations. Every stable ID is tracked in the [production ledger](EXERCISE_3D_PRODUCTION.json). Confirmed Android checks and visual screening appear alongside the individual clips. All 171 still await qualified technique review.

| Production batch | Newly generated IDs | Earlier scenes upgraded | Viewer and review records |
| --- | ---: | ---: | --- |
| machines | 16 | 6 | [Blender log](tools/exercise-blender/production-reports/machines.txt) |
| cables | 18 | 1 | [Blender log](tools/exercise-blender/production-reports/cables.txt) |
| dumbbells | 26 | 2 | [Blender log](tools/exercise-blender/production-reports/dumbbells.txt) |
| barbells | 18 | 0 | [Blender log](tools/exercise-blender/production-reports/barbells.txt) |
| bodyweight | 13 | 10 | [Blender log](tools/exercise-blender/production-reports/bodyweight.txt) |
| core | 6 | 5 | [Blender log](tools/exercise-blender/production-reports/core.txt) |
| kettlebells | 0 | 0 | No queued production assets |
| bands | 17 | 0 | [Blender log](tools/exercise-blender/production-reports/bands.txt) |
| cardio | 9 | 3 | [Blender log](tools/exercise-blender/production-reports/cardio.txt) |
| mobility | 15 | 1 | [Blender log](tools/exercise-blender/production-reports/mobility.txt) |
| specialist | 0 | 0 | No queued production assets |

To rebuild one batch, run `node tools/exercise-blender/produce.cjs --batch machines` with any batch name from [the profile registry](tools/exercise-blender/production-profiles.json). Append an exercise ID to rebuild one scene. Run `npm run media:generate`, `npm run media:validate:3d` and `node tools/exercise-blender/track-production.cjs` to refresh the runtime registry and coverage ledger.
