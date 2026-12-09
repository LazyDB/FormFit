# Exercise and UI media provenance

The original procedural mannequin, equipment, motion definitions and static thumbnails are original FormFit geometry. Source is in [Exercise Studio](src/exercises/studio). The two legacy illustration fallbacks use original FormFit source paths. The newer Blender character source is credited below.

Existing UI assets and bundled Carbon type are separate from the 3D material. Barlow retains the [SIL Open Font License](assets/carbon/OFL.txt).

## Blender character source

The character, Game Engine rig specification and skin weights are pinned to official MPFB commit `3dd4b202ab5c2f1ac47e391d89302e0258ca3803` and vendored in [the Blender source directory](tools/exercise-blender/source). The mesh header and weight metadata identify CC0. The accompanying [CC0 licence](tools/exercise-blender/source/LICENSE.ASSETS.md) is included. FormFit supplies material regions, equipment, motion retargeting and export data. No third-party motion capture or videos were added. [Official MPFB asset licence](https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.ASSETS.md)

## Reuse-first checkpoint

The five pilots reuse three [MakeHuman/MPFB core assets](tools/exercise-blender/source/LICENSE.ASSETS.md), Kimorel’s original push-up and curl motions and its dumbbell, 3DAssets.dev’s lat station and leg press, and Innerscene Corp’s selectorized chest press. These specific assets are dedicated under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Commercial use, edits, redistribution, mobile embedding and raw-source redistribution are permitted under that dedication. Attribution is voluntary and retained here and in [the checksum manifest](ASSET_PROVENANCE.json). The GLB files carry no third-party textures, trademarked art, or add-on code. The FormFit adaptations are identified separately in the manifest.

The [Kimorel dedication](tools/exercise-blender/external/KIMOREL-LICENSE.md) and the [Mesh2Motion asset notice](tools/exercise-blender/external/MESH2MOTION-LICENSE.md) accompany the local sources. Mesh2Motion’s push-up and 3DAssets.dev’s light hex dumbbell were inspected for comparison. The runtime excludes both. Desk Break’s MIT license, OpenGym3D’s separately sourced inputs, and other candidate terms are recorded in [the research report](OPEN_SOURCE_ASSET_RESEARCH.md).

## Full-catalog production

The additional pinned Kimorel motions and retained props use the same CC0 art dedication. Innerscene Corp’s variant-specific equipment and 3DAssets.dev’s gym equipment use asset-specific CC0 dedications. Source URLs, the names of the original files, checksums and modifications are recorded for each imported file. FormFit authored fitted blocks, benches, rails, handles, machine links and joint targets where the licensed originals did not fit. [Asset inventory](ASSET_PROVENANCE.json)

Selected Desk Break animation actions by Shlomy Reshef were sampled and retargeted onto the MPFB athlete. Their MIT copyright and permission notice is vendored, embedded in each affected shipped runtime clip and also kept in the asset sources. The action names and affected exercise IDs appear in the mapping. [Desk Break MIT notice](tools/exercise-blender/production-sources/DESK-BREAK-LICENSE.txt) · [Exercise mapping](EXERCISE_ASSET_MAPPING.md)
