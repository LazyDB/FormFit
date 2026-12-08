# FormFit V2.8 performance report

Seven source movements were sampled across 700 pose/camera combinations per quality setting on the development Mac in Node 26. This times mesh assembly, projection, sorting and coordinate-string creation together. Layout, SVG rendering, device frame rate, FPS during gestures, and memory are separate measurements.

| Quality | Max projected faces | Local median | Local p95 |
| --- | ---: | ---: | ---: |
| Lower detail, 4 sides | 138 | 0.293 ms | 0.414 ms |
| Standard, 6 sides | 180 | 0.396 ms | 0.506 ms |

The Android Hermes bundle is 3,352,782 bytes versus 3,310,482 bytes in the preceding Android export, an increase of 42,300 bytes. The 12 PNG previews total 7,883 bytes. APK size was not measured.

The existing virtualized exercise list loads small PNGs and constructs no 3D scene. PNGs are bundled locally. One studio renders at a time. Playback stops on dismissal, backgrounding and gesture interruption. The player starts paused and supports fewer polygons and a lower frame update cadence. Style sheets are cached by palette. The shared local storage writer and food search logic retain their prior behavior.

Remaining measurements include startup to the first actionable screen, memory and frame time while scrubbing, fast scroll in the library, repeated modal open/close, barcode camera startup, charts with large histories, and rest-timer interaction during Studio. Capture baseline and current traces on a mid-range Galaxy before asserting the 30 FPS target. No Android FPS or memory claim was made.
