# Animation and interaction validation

## Earlier viewport checks

The checker visits all 171 IDs and validates nine pose samples across five orbit angles for each integrated scene. Generated file integrity, camera framing, unique animation states and machine moving parts are checked. Regression tests cover push and pull targets, the row footrest, leg rollers, bike pedals, unchanged exercise IDs, orbit wrapping, elevation limits, pinch bounds, panning and reset. These tests do not certify biomechanics, professional character quality or real-device frame timing.

Earlier contact sheets captured runtime geometry for the lat pulldown, lying leg curl, stationary bike and full forearm plank. [Lat pulldown](/private/tmp/formfit-universal-3d/pulldown.png) · [Lying leg curl](/private/tmp/formfit-universal-3d/lying-leg-curl.png) · [Stationary bike](/private/tmp/formfit-universal-3d/bike.png) · [Full forearm plank](/private/tmp/formfit-universal-3d/fullplank.png)

On the existing Android development APK, I opened lat pulldown through Train → Exercise library, started playback, orbited while playback continued, paused, orbited the frozen pose, and double-tapped to restore the starting camera without resetting the pose. [Playing](/private/tmp/formfit-universal-3d/android-playing.png) · [Paused orbit](/private/tmp/formfit-universal-3d/android-paused-orbit.png) · [Reset](/private/tmp/formfit-universal-3d/android-paused-reset.png). Pinch and two-finger pan were validated in the camera state tests. Physical multitouch, TalkBack and Samsung Health sync were not tested.

126 Node tests and 20 Expo Doctor checks passed. The Android bundle exported, and `npm run media:validate:3d` passed. The release coverage check failed as designed because the library is incomplete.

## Blender batch

Blender 5.3.0 generated 16 animated GLBs and matching playback streams. Validation checked the GLB skin weights and joint references, sampled skeletal channels, animation duration, mesh indexing, changing geometry, loop seams, and finite projections. The Blender CLI resumed and reused all 16 after an unchanged second run. Leg and arm contacts use the earlier per-exercise analytical targets. Grip shape, equipment fit, range, character deformation and model-specific safety cues require qualified review.

The existing Android APK rendered, played, paused and orbited the Blender-skinned chest press. [Chest press on Android](/private/tmp/formfit-blender-qa/android-current.png) · [During playback](/private/tmp/formfit-blender-qa/android-moving.png) · [Chest press contact sheet](/private/tmp/formfit-blender-qa/chestpress.png) · [Stationary bike contact sheet](/private/tmp/formfit-blender-qa/bike.png). The supplied skinned projection has not been profiled on a physical Samsung device. The optional muscle overlay retains the existing approximate instructional mannequin.

128 tests and 20 Expo Doctor checks passed. Android export and 3D asset validation passed. The production gate still rejects incomplete and unreviewed coverage.

## Full-catalog production

The Blender checker validates 171 distinct decoded movements, mesh indices, skinning channels, loop seams, equipment paths, triangle budgets, duration and finite projections. Every catalog ID has a playable baked clip and a multi-angle contact sheet. Screening checked the setup, visible equipment and motion landmarks. Five owner-approved Samsung demonstrations and qualified technique approval have separate fields in the production ledger. The detailed visual comparison remains open for 166 exercises. [Production ledger](EXERCISE_3D_PRODUCTION.json) · [Blender execution](BLENDER_EXECUTION_REPORT.md)

The existing Android development APK opened normal mode and played the recorded representative exercises. Full-device gesture, TalkBack and sustained playback measurements remain pending. `npm test` passed all 128 tests. Both the 3D validation command and the Android export passed. Expo Doctor passed 19 of 20 checks and flagged four SDK package patch versions. The release coverage gate reports all 171 exercises as pending production validation. [Playback log](tools/exercise-blender/production-reports/android-movements.txt) · [Performance](MEDIA_PERFORMANCE_REPORT.md)
