# FormFit development guide

FormFit is an Android-focused Expo and React Native app for adult fitness, nutrition and progress tracking. Profiles, workout sessions and logs live on the device. The main tracking flows work offline. Barcode lookup and over-the-air (OTA) updates require internet access.

## Architecture

| Area | Current implementation |
| --- | --- |
| App shell | Expo enters through `expo/AppEntry.js`. [App.js](App.js) holds the React Native screens, shared components, styles and integrations. `Main` owns profile, tab, selected date and modal state. Five tabs and full-screen modals are driven by React state. |
| Domain logic | [src/engine.js](src/engine.js) is a CommonJS module shared by the app and Node tests. It handles profile validation, nutrition estimates, workout prescriptions, meal and grocery calculations, session statistics, progression suggestions, routine transfer and plate calculation. |
| Catalogs | [src/exercises/catalog.js](src/exercises/catalog.js) combines 36 legacy exercises and 134 new guides. Stable IDs connect routines, session history, variations and alternatives. [src/data.js](src/data.js) continues to expose the exercise catalog, 23 food entries and 11 meal templates to existing callers. |
| Persistence | AsyncStorage stores one JSON snapshot under `formfit.v1`. Its root fields are `version`, `users` and `activeId`. Each user owns their profile, routines, date-keyed logs, active session, history, measurements, photo metadata, skills, grocery checklist and notes. |
| Native integrations | Expo Camera scans barcodes, Image Picker selects progress photos, and FileSystem copies them into the app document directory under `formfit-photos/`. The app uses system sharing for text exports, haptics for taps, and SVG for progress charts and rings. |
| Build and branding | [app.json](app.json) declares Android package `com.formfit.fitness`, portrait orientation, dark appearance, permissions, icons, splash and updates. [eas.json](eas.json) configures EAS builds. [assets](assets/) holds the runtime brand mark, launcher and splash PNGs, and SVG artwork. Native Android and iOS projects are ignored by Git. |

On startup, `Main` reads the snapshot, checks the version and user array, and selects the active profile. A read error blocks onboarding and preserves the stored data. Changes flow through React state and [src/storage.js](src/storage.js), which queues committed snapshots and provides the flush used by the manual update restart. The active workout and its rest deadline are persisted. The timer displays the remaining time against the timestamp, including after the app returns to the foreground.

Photo files and their metadata are stored separately. The Profile screen can share a profile and its logs as JSON text with photos excluded. Workout routine JSON has its own `formfit-routine-v1` format and can be imported through Train. Profiles share the device and have no app-level authentication or encryption. Android backup is disabled in app configuration.

## Implemented features

| Screen | Features |
| --- | --- |
| Today | Daily calorie and macro totals, hydration controls, manually logged steps and sleep, energy and soreness check-ins, a seven-day training summary and rule-based coaching prompts. |
| Train | Generated full-body routines for gym and home equipment, custom routines, text export and JSON import, the exercise education system described below, and a plate calculator. Live sessions support weight, reps or duration, set type, optional reps in reserve (RIR), exercise swaps, set edits, rest timing and previous performance references. |
| Fuel | Interactive diary and calorie ring, food and recipe libraries, weekly meal plans, groceries, pantry inventory and recorded nutrition trends. Barcode lookup and explicitly submitted product searches use Open Food Facts. |
| Progress | Workout history, measurement check-ins, trends for body measurements and training performance, push-up skill tracking and optional local progress photos. |
| Profile | Adult onboarding and editable preferences, calorie and macro estimates, routine regeneration, local profile switching and deletion, personal notes, data export and manual update checks. |

The engine uses equipment, experience, weekly availability and time to select and size workouts. Training and nutrition guidance is rule-based. Weekly meal planning ranks choices against energy, protein, cost, equipment, available ingredients and dietary filters. The app reports nutrient gaps, unpriced items and known estimates above budget. Cloud accounts and sync, online groups, live AI coaching, Health Connect and wearable support, a licensed video catalog, camera form analysis and push notifications are outside the current implementation.

## Exercise education

Train opens the library from **Explore 170 exercises**, a saved routine or a live workout. Previous exercise guide links in Progress still work. The library combines instant text search with equipment, difficulty and primary or secondary muscle filters. The Explore tab includes Start here, Gym machines, At home, Cardio and Mobility collections. Favourites and the 20 most recently viewed exercises are scoped to each local profile.

A guide covers equipment setup, execution, breathing, common mistakes and safety. Front and back diagrams mark primary muscles in volt and secondary muscles in aqua, with text equivalents. Easier and harder variations appear when a progression is available. Alternatives open another guide and the back action returns to the previous guide or filtered list. Each guide shows the most recent completed sets for the selected exercise and supports personal notes.

In a live workout, **Add to active workout** appends an exercise and **Swap** replaces one. Saved routines can also add or replace exercises. A replacement uses a new exercise's defaults when its logging unit changes. When the unit matches, it retains the configured set count and rest, and clears exercise-specific set values. Live swaps preserve completed sets under the original exercise ID and replace the remaining work. A guide opened without a live workout can start a session or add the exercise to a saved routine.

| Module | Responsibility |
| --- | --- |
| [legacy.js](src/exercises/legacy.js) and [expanded.js](src/exercises/expanded.js) | Original coaching copy, existing ID and field definitions, and new catalog entries. |
| [catalog.js](src/exercises/catalog.js) | Normalised metadata, ID lookup, safety cues and progression links. |
| [library.js](src/exercises/library.js) | Search, filters, collections, navigation and profile-scoped favourites, recents and notes. |
| [Screens.js](src/exercises/Screens.js) and [Visuals.js](src/exercises/Visuals.js) | Virtualised library, guide, animated movement illustrations, muscle diagrams and media controls. |
| [media.js](src/exercises/media.js) | Source registry for licensed HTTPS videos and MP4s already provisioned under the app document directory's `demonstrations/` folder. Entries require credit and licence metadata. |
| [engine.js](src/engine.js) | Prescriptions, workout add and substitution, routine edits and previous performance lookup. |

Legacy bookmarks remain in `saved`. The library writes optional `exerciseRecent` and `exerciseNotes` properties in the existing `formfit.v1` records. No migration is needed. Older app versions retain existing workouts with legacy IDs. New exercise IDs used in routines require a version that includes the expanded catalog.

Eight beginner guides include original animated setup and movement illustrations. The other guides identify missing demonstrations and still show written instructions and muscle diagrams. Approved video URLs open outside FormFit. App-local MP4s use Expo FileSystem's native preview handoff to an installed viewer. Failed handoffs show an inline message. The video registry ships empty because approved footage was unavailable. Provisioning local clips and adding in-app video playback remain future work.

## V2.2 guided workouts

Train now has a dedicated dashboard and live logger. The dashboard starts generated or custom routines, duplicates and imports saved templates, and schedules or reschedules one upcoming routine. The routine builder edits set counts, rep or time targets, rest, tempo, superset groups and exercise order. Templates can also be saved from completed workouts.

The live logger supports load, reps, duration, optional distance for cardio and carries, set classification, RPE and RIR, and previous sets alongside current inputs. Exercises and sets can be added, edited, moved and removed. A completed set can be reopened or deleted with explicit confirmation. Exercise cards link to the existing guide, personal notes, performance charts and ranked replacements. The guide's muscle diagrams now respond to taps on muscles and to labelled controls. The beginner logging preference hides advanced set fields and routine controls by default. Newly generated plans for zero-rep beginners begin with wall-based progressions.

Rest starts after a working set or after the last pending working set of a linked superset round. A timestamp-based dock stays visible across tabs, guides and workout sheets. It supports ±15 seconds, pause, resume and skip. Pausing a workout freezes its running rest timer and excludes paused time from session duration. Preferences control vibration and accessibility speech. Timer values restore after relaunch from the same active session snapshot.

Progression uses completed and missed sets, the target rep range, previous weights, RPE or RIR, experience, reported difficulty and logged recovery. Suggested increases require a configured equipment increment, sufficient reserve, and an explicit confirmation. Reporting pain stops further set completion in that exercise and retains previous sets.

Busy Gym and Home modes rank substitutions by movement pattern and overlap in primary muscles, then filter by available equipment. Short mode budgets an estimate of the remaining time and keeps completed sets. Recovery reduces the remaining set count and target, leaving load entry to the user. Unmatched substitutions are reported for manual review.

Finishing records a session once and opens a summary with elapsed time, completed exercises and sets, applicable repetition volume, primary muscles trained, comparisons to the most recent matching routine and any records supported by previous logs. The optional reflection captures session difficulty, energy and notes. The summary recommends the next routine and can save the finished session as a template.

| Changed file | Responsibility |
| --- | --- |
| [App.js](App.js) | Hosts Train, links guides and global rest to the selected profile, and restores active workouts during load. |
| [src/workouts/Train.js](src/workouts/Train.js) | Trains, reviews and saves sessions, and presents summaries and template creation. |
| [src/workouts/Dashboard.js](src/workouts/Dashboard.js) | Routine dashboard, builder, schedule, preferences and calculators. |
| [src/workouts/Live.js](src/workouts/Live.js) | Live set entry, linked guides, trends, substitutions and adjustment controls. |
| [src/workouts/ui.js](src/workouts/ui.js) | Shared controls, motion, accessibility, clocks and rest dock. |
| [src/workouts/model.js](src/workouts/model.js) and [timing.js](src/workouts/timing.js) | Validation, progression, metrics, adjustments, restoration and timestamp calculations. |
| [src/engine.js](src/engine.js) | Shared session and routine primitives, additive routine fields and legacy-compatible exercise substitution and completion. |
| [src/exercises/Screens.js](src/exercises/Screens.js) and [Visuals.js](src/exercises/Visuals.js) | Consistent progression advice, the guide rest dock and interactive diagrams. |
| [tests/workouts.test.cjs](tests/workouts.test.cjs) | Regression coverage for restoration, timers, validation, progression, substitutions and metrics. |

The storage key and version remain `formfit.v1` and `1`. On load, legacy active entries receive deterministic IDs if missing. Historic records and exercise IDs are retained. Optional session data, workout preferences, and the next scheduled routine are written by the existing serial snapshot writer. Older builds can still read core set fields, but may ignore newer metadata and timer pause fields. The Android package, dependencies, version and EAS configuration are unchanged.

### Known limitations

- Rest vibration and accessibility speech depend on the foreground process and device settings. A killed process restores elapsed time after relaunch. Native background alarms and a standalone audible chime are future work.
- Schedules track one upcoming routine and can be manually rescheduled within the next seven displayed days. Short-mode duration is an estimate, and equipment-based substitutions are suggestions that still require the user to verify available setup.
- Original guide animations and diagrams remain available. Licensed video handoff depends on the registered media and device capabilities. The project ships without approved video footage.
- Session distance is entered manually. Volume is the sum of completed load × reps for applicable sets and excludes assisted pull-ups, bodyweight, bands, and timed or distance-only work.
- Routine sharing retains `formfit-routine-v1`. Older builds ignore optional settings such as tempo and supersets. Reverting to an older bundle mid-workout may lose newer pause and logging behaviour.

### V2.2 validation and Android checklist

- All 31 tests passed on Node 26.14.0. Static JSX host-text checks passed for all changed screens. Metro exported the Android JavaScript bundle.
- `npm run doctor` could not fetch Expo Doctor because `registry.npmjs.org` failed DNS resolution. ADB could not start its local listener inside the sandbox, so Android interactions still require hands-on verification.
- Android fingerprints matched before and after the feature. A linked APK on the matching runtime can receive an OTA update. An unlinked or incompatible APK needs a compatible build. No EAS update or production build was run.
- On Android, verify one-handed input and finish controls on small and large screens with the keyboard open. Check font scaling, TalkBack, reduced motion and hardware Back on guides and sheets.
- Log a strength set and a cardio set, switch tabs and open an exercise guide during rest. Confirm ±15 seconds, pause, resume, skip and alerts. Background, force-stop and reopen with both running and paused timers.
- Start a routine, finish some work, and apply Busy Gym, Home, Short and Recovery in separate tests. Confirm completed sets remain intact, logging stops for a flagged exercise, and no workout is duplicated after repeated save actions.
- Check historical comparisons using real old and new records, custom routine round-trip, template save, missed-session rescheduling and existing data across a staging OTA.

## V2.3 Smart Nutrition Laboratory

- **Diary and daily dashboard** include a selectable calorie and macro ring, estimates or confirmed manual targets, meal timeline, date navigation, historical calendar, hydration and notes. Users can add, edit, duplicate and remove entries, copy meals or days and save favourite combinations. A planned meal enters consumed totals only after logging. Food entries retain nutrient and serving snapshots when a catalog or custom food changes.
- **Food and recipe search** includes 23 legacy foods with stable IDs, four sourced USDA additions, and 41 original recipes across several cuisines. Foods support editable custom definitions, favourites, recent foods and gram, millilitre, verified label-serving or household conversions where applicable. The recipe builder supports custom ingredients, directions, serving scaling, favourites and duplication. Unknown micronutrients remain blank. The dairy, soy, grain and other allergen metadata is illustrative and product labels still need checking.
- **Weekly planning** supports omnivore, vegetarian, vegan and pescatarian settings, exclusions, known allergens, cuisine preferences, two to four meals, cooking time and equipment, skill preference, household size, batch preferences and pantry availability. It stores each dated week, preserves locks on regeneration, supports individual meal and ingredient swaps and compares known costs before replacing an existing week.
- **Budgeting and groceries** use AUD example prices and editable package or unit quantities with per-currency price presets. The grocery list consolidates compatible ingredients, deducts unexpired pantry stock, rounds package purchases, and distinguishes known purchase cost from consumption cost. Shopping progress, manual items, notes and sharing are stored per profile and week.
- **Trends and coaching** show one-, seven- and thirty-day charts, protein and macro averages, fibre and available micronutrients, hydration and training-day comparisons from logs. Missing values and partial sums are marked. Weekly coaching explains suggestions, uses multi-week trends for any intake review and applies no target changes automatically.
- **Online products** support barcode or manual-code lookup, submit-only keyword search, optional Australian product filtering, product images, declared label servings and a bounded local cache. Requests identify FormFit and contain only a product query or barcode. Timeout, rate limit and cache fallbacks keep manual logging available.

### Architecture and files

| File | Responsibility |
| --- | --- |
| [App.js](App.js) and [src/engine.js](src/engine.js) | Integrate Fuel, shared profile-based nutrition estimates and additive diary restoration. Existing workout flows use the same local store. |
| [Fuel.js](src/nutrition/Fuel.js) | Dashboard, daily timeline, target editing, calendar, copy tools and trend charts. |
| [FoodPicker.js](src/nutrition/FoodPicker.js) and [online.js](src/nutrition/online.js) | Virtualised food search, custom and diary forms, camera and product provider. |
| [foods.js](src/nutrition/foods.js), [targets.js](src/nutrition/targets.js), [diary.js](src/nutrition/diary.js) and [analytics.js](src/nutrition/analytics.js) | Catalog, units, estimates, snapshots, migration, trends and coaching. |
| [recipes.js](src/nutrition/recipes.js) and [RecipeLibrary.js](src/nutrition/RecipeLibrary.js) | Recipe definitions, scaling, virtualised library, builder and logging. |
| [planner.js](src/nutrition/planner.js) and [Planning.js](src/nutrition/Planning.js) | Weekly planning, substitutions, package costs, shopping and pantry. |
| [tests/nutrition.test.cjs](tests/nutrition.test.cjs) | Estimate guardrails, unit and recipe calculations, planner, grocery costs, storage, profile isolation, missing data and product failure tests. |

Storage stays at `formfit.v1` version 1. The repair adds stable diary entry IDs when legacy records are missing them or share one. It keeps the food ID, quantity, nutrition and original date. The existing day records still hold food and hydration. Optional planner settings, meal plans, custom foods and recipes, shopping data, pantry and cache live in each profile's `nutrition` object. Legacy grocery checkmarks are used as a fallback for matching ingredient IDs.

### Sources and remaining limitations

- Energy estimates use the [Mifflin–St Jeor adult resting energy equation](https://pubmed.ncbi.nlm.nih.gov/2305711/), with FormFit activity and goal heuristics. Automatic targets and planning pause for profiles outside the supported range, underweight users, pregnancy or breastfeeding, and users who flag a need for individual guidance.
- Four catalog additions use [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/) records. The offline catalog is intentionally small. A larger Australian composition dataset and an independently verified offline supermarket catalog remain future work. Branded records are obtained online and may have incomplete or outdated product fields.
- Product search follows [Search-a-licious](https://openfoodfacts.github.io/search-a-licious/users/ref-openapi/). Barcode lookup uses the documented [Open Food Facts product endpoint](https://openfoodfacts.github.io/openfoodfacts-server/api/ref-cheatsheet/) with the legacy v2 nutrient payload. The UI credits the provider and product images. The [provider terms and usage limits](https://openfoodfacts.github.io/openfoodfacts-server/api/) apply to data and images. Register a project contact with the provider before broad distribution and verify production endpoint behaviour on-device.
- Plan ranking is heuristic. It does not guarantee nutrient, grocery or preparation targets. Batch preference prioritises compatible repeat meals and pantry ingredients. It does not track cooked leftovers, actual checkout costs or certification. Pantry estimates never determine whether food is safe to consume. Cooked, raw and dry ingredient quantities stay separate.
- The calculator uses entered or illustrative prices and does not query retailers or convert currencies. Analytics show estimates at review time rather than receipt history. Richer grocery substitutions, certified dietary catalogs and broader lab-sourced micronutrient coverage remain possible extensions.

### V2.3 verification and Android checklist

- `npm test` passed all 47 tests. Static JSX text checks and Metro Android bundle export passed. `npm run doctor` could not resolve the npm registry hostname, and the ADB daemon could not open its listener in the sandbox.
- Before distribution, test camera denial and later enablement, a real supported barcode, submitted Australian product search and image attribution, timeout and offline cache in Expo Go. Check labels and physical units on both milk and a weighed solid.
- Verify editing historical entries, copying meals and days, the two profile boundary, planner locks and changes, upcoming-week generation, grocery note and checklist persistence, pantry deductions, and share-sheet output across kill and relaunch.
- On small and large Android screens, test large fonts, TalkBack, chart touch targets, modal Back behaviour, camera and keyboard layout, and switching tabs during an active workout with a rest timer.
- Android fingerprints matched the native baseline. An existing linked APK on the matching runtime can receive the JavaScript change via OTA. An unlinked or mismatched APK needs a compatible build. No EAS update, distribution build or signing change was made.

## Development and release checks

The repository pins Node 26.14.0 in `.nvmrc`, `.node-version` and the EAS base profile. [package.json](package.json) declares Expo `~58.1.1`, React 19.3.0 and React Native 0.88.1. Use `npm ci` with the committed lockfile, `npm start` for Metro, and `npm run android` to launch on Android. Run `npm test` for the business-logic and release-configuration tests. [README.md](README.md) covers setup, EAS linking and the release workflow.

| Command | Purpose |
| --- | --- |
| `npm run build:staging` | Build an internal APK on the `staging` channel with the `preview` environment. |
| `npm run build:apk` | Build an internal APK on the `production` channel with the `production` environment. |
| `npm run build:store` | Build an Android App Bundle on the `production` channel. |
| `npm run update:staging` and `npm run update` | Publish an Android OTA update to staging or production, respectively, after release checks pass. |

The release check verifies Expo project linkage and channel configuration, runs the Node tests and checks Expo dependency compatibility. The fingerprint runtime policy limits OTA delivery to compatible builds. The app checks for updates on launch and provides a manual check in Profile. Manual apply waits for a storage write and is disabled while the selected profile has an active workout.


## Confirmed defects fixed in this review

| Defect | Change and regression coverage |
| --- | --- |
| Manual OTA restart could write the snapshot captured by the original button handler after newer writes completed, overwriting newer logs. | Manual restart uses the same writer as autosave. It waits for newer queued snapshots, retries the latest failed write once and propagates a persistent failure so the restart is stopped. Tests cover concurrent saves and write failure. |
| A repeated or stale workout save confirmation could append an end-time-only history entry, causing later history reads to fail, or finish a different session. | Completion checks the active session ID and completed sets against current state before appending history. Start handlers also preserve an already active session. Tests cover missing completed sets, duplicate confirmation and stale session IDs. |
| Valid JSON containing `null` at the root or in the exercise list triggered a property-access error during import. | The parser returns the intended validation error for both inputs. Tests cover both malformed shapes. |

The storage key and version, profile records and routine transfer format are preserved.

## Findings and prioritised roadmap

| Priority | Finding | Next step |
| --- | --- | --- |
| P1 | Startup validates the top-level version and user array only. A malformed nested profile, history entry or exercise reference can pass the load check and crash a screen. The load-error screen only offers restart. | Add versioned migrations and a repair or recovery path that preserves the original snapshot. Test earlier records, invalid nested records, catalog ID changes and interrupted upgrades. |
| P1 | Autosave rewrites one growing JSON value for all profiles. Each edit can queue a full snapshot, and process termination before the write completes can lose recent changes. Long histories also increase Android storage and read-size pressure. | Measure with representative long histories on Android. Introduce bounded writes and a transactional or segmented store if needed. Provide reliable save and recovery feedback. |
| P1 | Photo files and metadata are updated separately. Interrupted adds or deletes can leave orphaned files or broken thumbnails, and partial profile deletion can remove some photos before leaving the profile in place. Full-profile JSON export has no restore flow and excludes photos. | Make photo operations recoverable with retryable cleanup. Add validated backup and restore decisions for records and photos with an explicit user-controlled destination. |
| P1 | Local profiles are switchable by anyone with access to the unlocked app. AsyncStorage is unencrypted at the app layer, and exported logs may contain sensitive information. Barcode lookup sends the scanned code to a third party. | Review a local privacy model, including profile locking and protection for health records and photos. Keep export consent explicit and document barcode network behavior. |
| P1 | The APK and AAB production paths share an OTA channel. The current checkout cannot complete release preflight because the Expo project ID and update URL are missing. | Establish the linked release baseline, run staged update and rollback exercises, and verify data retention before distributing the production APK or AAB. |
| P2 | Choice chips convey selection mainly through styling. Some icon actions lack strong labels or clear touch target padding. Long forms, dense cards and charts have limited support for large text and screen readers. | Add selected accessibility states, descriptive actions, chart text summaries and larger touch targets. Check focus and hardware Back behavior in modals. |
| P2 | The selected date does not automatically follow midnight. Measurement drafts can carry across date changes. The V2.3 diary supports direct editing and a date-scoped note. | Keep browsing history intentional, advance the date when following today, and make draft dates explicit. Validate diary and scanned-food portion editing on Android. |
| P2 | The scanner now handles timeout, explicit retry, offline cache and permission denial. Product macro fields can be incomplete. Groceries now track the selected plan. | Validate live camera and product attribution, and expand the food catalog. |
| P2 | Short workouts can cut the walking block appended for the General fitness goal. V2.2 adds routine editing and matches the import size limits. Scheduling currently covers one upcoming routine. | Validate goal-specific short workouts on Android and assess demand for recurring schedules. |
| P2 | The app-wide one-second clock rerenders the active screen. Fuel computes daily and weekly suggestions even when only the diary is visible. Progress repeatedly scans history for each exercise, and long lists are rendered inside scroll views. | The library uses a virtualised list, and live workout and rest clocks update within their own components. Compute nutrition and progress summaries when their inputs change and group completed sets in one pass. |
| P3 | Screens, navigation, styles and native services share `App.js`. The current tests focus on pure logic and configuration. | Extract tabs and their native integrations incrementally, preserve the CommonJS engine boundary, and add targeted interaction tests for profile isolation, date changes, workout edits and storage failures. Add CI for tests, dependency validation and Android bundling. |

Cloud accounts and sync, online groups, live coaching, Health Connect, wearable integration and licensed movement media remain potential product work. The roadmap prioritises reliability and accessibility of existing flows.

## Exercise library verification

- `npm test` passed all 24 tests on Node 26.14.0. The library tests cover legacy IDs, catalog completeness, combined filters, profile compatibility, navigation, workout substitution and media source validation.
- JSX parsing and static host-text checks covered `App.js` and the new React Native screens and visuals. Metro exported the Android bundle successfully.
- `npm run doctor` could not fetch Expo Doctor because the npm registry hostname was unavailable. The full EAS release path remains behind the existing project-link requirement.
- Local Expo fingerprint comparison found matching Android fingerprints before and after the library changes. No native dependency, app configuration or build setting changed. An existing linked APK on the same Android runtime can receive the change via OTA. An unlinked or different-runtime installation needs a compatible build. No updates were published.
- No `AGENTS.md` was present in the project or its ancestor directories. Android device execution was blocked by the ADB daemon's sandbox restrictions.

## Physical Android verification

| Flow | Device acceptance check |
| --- | --- |
| Exercise library | Open Train and combine search and filters, then verify favourite, recent and note persistence after relaunch and profile switching. Follow a variation and return to the same filtered list. Confirm quick and guide-based add or swap, including cardio duration and completed-set confirmation. Check reduced motion, haptics, list scrolling, and missing or approved media handoffs with an installed video viewer. |
| Workouts and storage | Create two profiles and start a workout. Background and relaunch, force-stop after edits, then check which edits persist, whether the rest timer resumes, and whether completed sets stay with the correct profile. Repeat with a seeded large history. |
| Barcode and connectivity | Scan actual EAN/UPC labels in normal and low light. Verify permission denial and revocation, offline behavior, missing nutrients and manual fallback. |
| Progress photos and privacy | Select images from the system picker. Verify orientation, persistence after relaunch, removal of the app copy, and profile cleanup. Exercise permission changes and failure handling. |
| Layout and accessibility | Use TalkBack, large text and display scaling, different screen sizes, hardware Back and the on-screen keyboard. Check date controls, timer, charts and tab focus. |
| OTA and app upgrades | Install a linked staging APK. Verify channel, launch checks, manual apply, active-workout protection, storage after restart and runtime incompatibility handling. Also verify a signed APK upgrade preserves existing profiles. |
