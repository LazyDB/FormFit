# Exercise and UI media provenance

| Asset | Source | Distribution notes |
| --- | --- | --- |
| Mannequin, wall, raised bench, chair, floor and dumbbells | Original FormFit geometry authored in [geometry.js](src/exercises/studio/geometry.js) and [movements.js](src/exercises/studio/movements.js). | Generated for this project. No external meshes, textures or motion-capture material. |
| Machine rigs, seats, weight stacks, cable or pivot geometry and 2D machine keys | Original FormFit artwork in [machines.js](src/exercises/studio/machines.js) and [machine illustrations](src/exercises/studio/machine-illustrations.js). | No imported meshes, textures, footage or motion capture. |
| Exercise PNG previews | Regenerated from the original models and existing FormFit illustrations with [the media command](EXERCISE_MEDIA_PIPELINE.md). | Same provenance as the source artwork. |
| 2D technique illustrations | Existing original FormFit diagrams moved from the app view into [illustrations.js](src/exercises/studio/illustrations.js). | Original local diagrams. Exercise technique review remains separate. |
| Typography and navigation icons | Device system font and the existing Ionicons dependency. | No new font files. Dependency licence terms remain with the installed icon package. |
| Media reference links | Research and technology documentation. | Reference sites supplied no bundled artwork. No new third-party video or food images. |
