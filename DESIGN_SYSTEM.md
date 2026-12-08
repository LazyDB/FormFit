# FormFit Carbon

Carbon is FormFit’s athletic editorial design system. Condensed headlines and tabular metrics carry the hierarchy. Warm neutrals, divider-led lists and generous section spacing leave room for the data. Reserve the strongest contrast for the primary action and use semantic accents to communicate meaning.

The V2.8.2 foundation is opt-in. Existing screens continue using Obsidian from [the existing theme](src/design/theme.js). Carbon has its own provider, and the development showcase uses preview state only.

## Colour

| Token | Dark | Warm light | Use |
| --- | --- | --- | --- |
| Background | `#111311` | `#F5F0E7` | Screen canvas |
| Surface | `#1D211F` | `#FFF9F1` | Inputs, navigation, overlays |
| Raised | `#282D29` | `#EBE3D7` | Secondary controls and subdued states |
| Text | `#F5F5EF` | `#23231D` | Main copy |
| Muted | `#A4AAA4` | `#55584E` | Supporting text |
| Action / on action | `#E0FF58` / `#171D08` | `#33451D` / `#F5FFC9` | Primary button |
| Selected / on selected | `#E0FF58` / `#171D08` | `#DFE9C6` / `#273916` | Selected tab, segment or filter |
| Activity | `#91C8F6` | `#205A82` | Movement and progress |
| Training | `#FF9865` | `#8D3E22` | Training effort and volume |
| Recovery | `#BAADE9` | `#604D85` | Recovery |
| Positive | `#91B59B` | `#335D45` | Successful outcome |
| Error | `#FFAAA4` | `#9B332C` | Validation and failures |
| Focus / outline | `#91C8F6` / `#77817A` | `#205A82` / `#777769` | Focus and control boundaries |
| Divider | `#363E38` | `#D8CDBC` | Decorative separation |
| Scrim | `#080A09B8` | `#201D18A6` | Modal dimming |

Disabled controls use raised and muted colours with native disabled state. [Contrast tests](tests/carbon.test.cjs) check text, accent, focus, outline, action, selected and disabled pairs. Across the three neutral surfaces, dark and light text ratios are at least 5.92:1 and 5.71:1 respectively. Accent and error text ratios are at least 6.20:1 and 5.68:1. Focus and outline reach 3.48:1 and 3.57:1. Primary labels reach 15.31:1 and 9.97:1.

## Typography and spacing

| Role | Size | Typeface |
| --- | --- | --- |
| Display | 44 | Barlow Condensed Bold |
| Screen title | 32 | Barlow Condensed Bold |
| Section | 24 | Barlow Condensed Bold |
| Body | 17 | Barlow Regular |
| Metric | 36 | Barlow Condensed Bold with tabular numerals requested |
| Caption | 14 | Barlow Regular |
| Button | 16 | Barlow SemiBold |
| Form label | 15 | Barlow SemiBold |

Sizes use React Native text units with system font scaling enabled. Use normal case and allow labels to wrap. Font assets are bundled locally via the existing Expo Font dependency, with system fallback during loading or on failure. The [bundled SIL Open Font License](assets/carbon/OFL.txt) covers [Barlow](https://github.com/google/fonts/tree/main/ofl/barlow) and [Barlow Condensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed).

Use the 4, 8, 12, 16, 20, 24, 32 and 40 dp spacing scale. Screens use 16 dp gutters below 350 dp, 20 dp from 350 dp, and 24 dp from 400 dp. The scrolling content width caps at 760 dp. Major sections use 32 dp spacing, with 24 and 40 dp available. Controls have at least 48 dp touch targets and can grow for wrapping text. Grid columns use measured container width and system font scale.

## Components

| Module | Components and use |
| --- | --- |
| [Theme](src/design/carbon/theme.js) | Wrap Carbon content in `CarbonProvider`. Pass `mode="light"` or `mode="dark"` for an explicit preview. Without an override it follows system appearance. Render copy with `CarbonText`. |
| [Layout](src/design/carbon/layout.js) | `CarbonScreen` supplies safe areas, fixed header and action slots, keyboard-aware content and a navigation slot. Use `Stack`, `Inline` and `Grid` for measured reflow and consistent alignment. |
| [Controls](src/design/carbon/controls.js) | `PrimaryButton`, `SecondaryButton`, `IconButton`, `FilterChip`, `FormInput`, `NumericInput`, `SearchField`, `Progress`, `Tabs`, `SegmentedControl` and `BottomNavigation`. Pass descriptive labels for icon-only controls. Navigation and selection components receive `items`, `value` and `onChange`. |
| [Presentation](src/design/carbon/presentation.js) | `ScreenHeader`, `SectionHeader`, `Metric`, `ListRow`, `BottomSheet`, `Dialog` and `Status`. Set `Status.kind` to `loading`, `empty` or `error`, with a recovery action where applicable. |

Ionicons outline is the default icon family, with filled icons for intentional active states. Controls expose selected, disabled and busy states where relevant. Inputs have explicit labels and error text. Sheets and dialogs support Android Back, a visible dismissal action, and move accessibility focus to the title when opened.

## Motion and showcase

Pressed feedback changes opacity immediately. `Enter` uses a 160 ms native-driver opacity transition, and modal overlays use the platform fade. The provider observes system reduced motion and skips entrance fades, modal animation and Carbon keyboard scroll animation when enabled.

In a development client, open **Profile → Carbon design showcase**. The same live components can be switched between Dark and Light. Preview filters, navigation, input controls, dialog and sheet have local state. The showcase includes disabled, loading and error states and a 240 dp example with enlarged text. Use actual Android font scale for full-screen accessibility testing. Profile’s entry, the modal route and the module import are all guarded by `__DEV__`.

## V2.8.2 validation

- The Android emulator ran the showcase in the existing development APK. Dark and light switching, the dialog, and typing in the sheet were exercised. At 320 dp with 150% Android font scale, metrics reflowed to a single column and the compact navigation caption kept the full Profile accessibility label. On Android, a sheet with a focused Carbon input moves into the upper viewport so the transparent dialog window can keep the field above the keyboard.
- All 118 Node tests and 20 Expo Doctor checks passed. The Android production export completed, and its bundle excluded the showcase and Carbon font references. A JSX audit checked for unwrapped text in the touched native layout components.
- Physical-device TalkBack, iOS VoiceOver and iOS keyboard behaviour were outside the emulator pass.
