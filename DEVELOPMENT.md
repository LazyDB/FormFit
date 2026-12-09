# FormFit development guide

FormFit is an Android-focused Expo and React Native app for adult fitness, nutrition and progress tracking. Profiles, workout sessions and logs live on the device. The main tracking flows work offline. Barcode lookup and over-the-air (OTA) updates require internet access.

## Architecture

| Area | Current implementation |
| --- | --- |
| App shell | Expo enters through `expo/AppEntry.js`. [App.js](App.js) holds the React Native screens, shared components, styles and integrations. `Main` owns profile, tab, selected date and modal state. Five tabs and full-screen modals are driven by React state. |
| Domain logic | [src/engine.js](src/engine.js) is a CommonJS module shared by the app and Node tests. It handles profile validation, nutrition estimates, workout prescriptions, meal and grocery calculations, session statistics, progression suggestions, routine transfer and plate calculation. |
| Catalogs | [src/exercises/catalog.js](src/exercises/catalog.js) combines 36 legacy exercises and 135 additional guides. Stable IDs connect routines, session history, variations and alternatives. [src/data.js](src/data.js) continues to expose the exercise catalog, 23 food entries and 11 meal templates to existing callers. |
| Persistence | AsyncStorage stores one JSON snapshot under `formfit.v1`. Its root fields are `version`, `users` and `activeId`. Each user owns their profile, routines, date-keyed logs, active session, history, measurements, photo metadata, skills, grocery checklist and notes. |
| Native integrations | Expo Camera scans barcodes, Image Picker selects progress photos, and FileSystem copies them into the app document directory under `formfit-photos/`. The app uses system sharing for text exports, haptics for taps, and SVG for progress charts and rings. |
| Build and branding | [app.json](app.json) declares Android package `com.formfit.fitness`, portrait orientation, dark appearance, permissions, icons, splash and updates. [eas.json](eas.json) configures EAS builds. [assets](assets/) holds the runtime brand mark, launcher and splash PNGs, and SVG artwork. Native Android and iOS projects are ignored by Git. |

On startup, `Main` reads the snapshot, checks the version and user array, and selects the active profile. A read error blocks onboarding and preserves the stored data. Changes flow through React state and [src/storage.js](src/storage.js), which queues committed snapshots and provides the flush used by the manual update restart. The active workout and its rest deadline are persisted. The timer displays the remaining time against the timestamp, including after the app returns to the foreground.

Photo files and their metadata are stored separately. The Profile screen can share a profile and its logs as JSON text with photos excluded. Workout routine JSON has its own `formfit-routine-v1` format and can be imported through Train. Profiles share the device and have no app-level authentication or encryption. Android backup is disabled in app configuration.

## Implemented features

| Screen | Features |
| --- | --- |
| Today | Daily calorie and macro totals, hydration controls, manual step and sleep logs, Connected Health, energy and soreness check-ins, a seven-day training summary rule-based coaching prompts and an optional Adventure Hub. |
| Train | Generated full-body routines for gym and home equipment, custom routines, text export and JSON import, the exercise education system described below, and a plate calculator. Live sessions support weight, reps or duration, set type, optional reps in reserve (RIR), exercise swaps, set edits, rest timing and previous performance references. |
| Fuel | Interactive diary and calorie ring, food and recipe libraries, weekly meal plans, groceries, pantry inventory and recorded nutrition trends. Barcode lookup and explicitly submitted product searches use Open Food Facts. |
| Progress | Transformation dashboard, body trends, strength analytics, muscle map, workout history editing, photo studio, activity calendar, recovery check-ins, reports and skills. |
| Profile | Adult onboarding and editable preferences, calorie and macro estimates, routine regeneration, local profile switching and deletion, personal notes, data export, portable backup restore, Connected Health, reminder controls and manual update checks. |

The engine uses equipment, experience, weekly availability and time to select and size workouts. Training and nutrition guidance is rule-based. Weekly meal planning ranks choices against energy, protein, cost, equipment, available ingredients and dietary filters. The app reports nutrient gaps, unpriced items and known estimates above budget. Cloud accounts and sync, online groups, live AI coaching, direct wearable integrations, a licensed video catalog, camera form analysis and remote push notifications are outside the current implementation.

## Exercise education

Train opens the library from **Explore 171 exercises**, a saved routine or a live workout. Previous exercise guide links in Progress still work. The library combines instant text search with equipment, difficulty and primary or secondary muscle filters. The Explore tab includes Start here, Gym machines, At home, Cardio and Mobility collections. Favourites and the 20 most recently viewed exercises are scoped to each local profile.

A guide covers equipment setup, execution, breathing, common mistakes and safety. Front and back diagrams mark primary muscles in volt and secondary muscles in aqua, with text equivalents. Easier and harder variations appear when a progression is available. Alternatives open another guide and the back action returns to the previous guide or filtered list. Each guide shows the most recent completed sets for the selected exercise and supports personal notes.

In a live workout, **Add to active workout** appends an exercise and **Swap** replaces one. Saved routines can also add or replace exercises. A replacement uses a new exercise's defaults when its logging unit changes. When the unit matches, it retains the configured set count and rest, and clears exercise-specific set values. Live swaps preserve completed sets under the original exercise ID and replace the remaining work. A guide opened without a live workout can start a session or add the exercise to a saved routine.

| Module | Responsibility |
| --- | --- |
| [legacy.js](src/exercises/legacy.js) and [expanded.js](src/exercises/expanded.js) | Original coaching copy, existing ID and field definitions, and new catalog entries. |
| [catalog.js](src/exercises/catalog.js) | Normalised metadata, ID lookup, safety cues and progression links. |
| [library.js](src/exercises/library.js) | Search, filters, collections, navigation and profile-scoped favourites, recents and notes. |
| [Screens.js](src/exercises/Screens.js) and [Visuals.js](src/exercises/Visuals.js) | Virtualised library, guide, animated movement illustrations, muscle diagrams and media controls. |
| [Exercise Studio](src/exercises/studio) | Gesture-controlled 3D tutorials, authored motions, equipment, static thumbnails and a development-only coverage audit. |
| [engine.js](src/engine.js) | Prescriptions, workout add and substitution, routine edits and previous performance lookup. |

Legacy bookmarks remain in `saved`. The library writes optional `exerciseRecent` and `exerciseNotes` properties in the existing `formfit.v1` records. No migration is needed. Older app versions retain existing workouts with legacy IDs. New exercise IDs used in routines require a version that includes the expanded catalog.

Exercise guides use interactive 3D where available and retain written instructions and muscle diagrams. Two illustrated fallbacks remain. See [coverage](EXERCISE_MEDIA_COVERAGE.md).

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
- Original guide diagrams remain available. Interactive tutorial coverage and fallback status are tracked in the [media report](EXERCISE_MEDIA_COVERAGE.md).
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

## V2.4 Transformation Laboratory

- **Overview** combines goal-specific body trends, training consistency, personal records, nutrition logging coverage, recovery suggestions, private photo previews and weekly or monthly insights. Widgets can be hidden per profile. Recomposition opens on waist trends and foregrounds strength and consistency.
- **Body measurements** support weight, neck, shoulders, chest, waist, abdomen, hips, both upper arms, both forearms, both thighs, both calves and optional manually entered body fat. Historical bilateral fields remain separate from older unsided records. The tracker provides original measurement illustrations, editable dates and times, notes, metric or imperial display, baseline and selected-date comparisons, optional weight goals, and in-app reminders.
- **Training and muscle analytics** include exercise search and favourites, recorded load, reps, compatible volume, cardio distance and duration, holds, equivalent-period comparisons, workout and set corrections, and primary or secondary muscle distribution. The interactive front and back muscle map shows weighted sets, frequency, recent sessions, applicable volume, self-reported soreness and time since training. Regional details link to logged performance and exercise guides.
- **Photo studio** uses the existing camera and image picker to copy files to app-private storage. It supports front, side, back and custom poses, editable dates and notes, side-by-side and draggable wipe comparisons, zoom controls, and explicit deletion confirmation. Existing file URIs remain unchanged.
- **Calendar and recovery** include day, month and year views, filters, a yearly heatmap, planned and completed workouts, diary and check-in activity, rest days and private notes. Manual recovery includes sleep, quality, energy, fatigue, stress, regional soreness, hydration, resting heart rate and pain reporting. Readiness explanations use recorded inputs. Workouts only change when the user chooses an adjustment.
- **Reports and milestones** include historical weekly and calendar-month periods, nutrition coverage, training summaries, muscle distribution and genuine record improvements. The share sheet supports text summaries and JSON workout records. Body measurements are opt-in for each share. Photos, private notes and pain flags are excluded. Milestones include recorded push-ups, unassisted pull-ups, plank duration, cumulative training days and user-defined goals.

### Architecture and changed files

| File | Responsibility |
| --- | --- |
| [App.js](App.js) | Routes Progress to the new module and applies additive storage restoration before rendering. |
| [Progress.js](src/progress/Progress.js) and [controls.js](src/progress/controls.js) | Dashboard, subviews, skill logging, date ranges and shared metric controls. |
| [Body.js](src/progress/Body.js), [measurements.js](src/progress/measurements.js) and [storage.js](src/progress/storage.js) | Field definitions, measurement editor, conversion, historical trends and stable IDs for old records. |
| [TrainingScreens.js](src/progress/TrainingScreens.js) and [training.js](src/progress/training.js) | Exercise history, records, volume, workout corrections and muscle distribution. |
| [Visuals.js](src/progress/Visuals.js) and [src/workouts/ui.js](src/workouts/ui.js) | SVG charts, accessible point selection, anatomy diagrams and the regional detail sheet. |
| [PhotoStudio.js](src/progress/PhotoStudio.js) and [photos.js](src/progress/photos.js) | Private photo storage, metadata, previews and comparison. |
| [Journal.js](src/progress/Journal.js), [recovery.js](src/progress/recovery.js) and [reports.js](src/progress/reports.js) | Activity calendar, recovery, privacy-aware reports and milestones. |
| [src/engine.js](src/engine.js) and [src/workouts/model.js](src/workouts/model.js) | Reuse pain flags in existing guidance and retain planned workout outcomes for new schedules. |
| [tests/progress.test.cjs](tests/progress.test.cjs) | Regression coverage for conversions, sparse data, chart sampling, training metrics, history editing, recovery, storage and export. |

The store still uses `formfit.v1` version 1. Progress repairs missing or duplicate record IDs, retaining existing measurements, timestamps and photo paths. Measurement values are stored in kg and cm, or percentage for manual body fat. Preferences and goals are scoped to `progressPrefs`. Recovery and calendar notes extend existing date records. Planned workout outcomes are archived as schedules are completed or moved after a missed date. Historical schedules already removed by earlier versions cannot be reconstructed.

### Calculation methods

- Measurement charts use the latest reading per date. The trailing 7-day weight average uses only observed dates and needs two readings. No point is inserted for an unlogged day. Seven- and thirty-day changes compare recorded means across adjacent equal-length windows with at least two observations per window.
- Progress volume sums load × reps for completed non-warm-up external-load repetition sets. Bodyweight, bands, assisted pull-ups, timed and distance sets use their own relevant metrics. Assisted pull-up records use the lowest logged assistance. Workout and set IDs prevent double-counting, and identical rekeyed workouts from the same start time are counted once.
- Estimated 1RM uses Epley, `weight × (1 + reps / 30)`, for external-load resistance exercises with 2–10 logged reps and RIR 0–2 or RPE 8–10 when RIR is unavailable. Estimate quality varies across exercises and effort levels. This is a comparison tool and does not require max testing. [Epley equation and limitations](https://vbn.aau.dk/ws/portalfiles/portal/799845937/Open_Access_Article.pdf#page=5)
- Each completed non-warm-up strength set contributes a total of 1 credit across mapped primary regions and 0.5 across mapped secondary regions. Applicable load × reps follows the same weighting. Frequency counts distinct training dates and sessions. Shoulder and core subdivisions use the exercise movement pattern. This map classifies recorded movement and does not measure activation, recovery or injury risk.
- Nutrition comparisons average only days with complete values for that nutrient among logged entries. An unlogged meal remains unknown. Readiness is a qualitative rule set based on logged sleep, effort, symptoms, soreness and recent training frequency.
- Record improvements require a comparable earlier result. Editing or removing a recent workout changes derived records immediately. Rest days do not break a streak because milestones count cumulative logged training days.

### Limitations and Android testing

- Reminders appear inside Progress. Background notification scheduling is outside this change.
- The photo slider is an in-app overlay. Pose alignment is manual, and system photo export is not included. Files and metadata are written separately. A termination between deletion and snapshot save can leave an unavailable thumbnail, which can be removed by retrying deletion. No photos are included in report sharing.
- Reports use the system share sheet for summary text or JSON content. Dedicated CSV, PDF, file and image exports are outside this change.
- All 60 tests passed on Node 26.14.0. Static React Native text checks, whitespace checks and Metro Android bundle export passed. The project has no lint command. Expo Doctor could not resolve the npm registry. ADB could not start its listener in this sandbox, so device interaction remains unverified.
- Test measurement entry, dates, unit switching and legacy side fields. Test TalkBack, large fonts, chart scrubbing, single and sparse chart points, and tapping muscle regions or their accessible controls.
- Verify historical workout edits update records and that hidden measurement data and photo paths stay out of shared summaries and JSON. Review calendar and recovery flags across a date change, and test a reported pain flag with an active workout.
- On a physical Android device, verify camera permission, library import, legacy photo access after reload and OTA, matching-pose comparison, slider and zoom gestures, file deletion and profile isolation.
- Android fingerprints matched before and after. An existing EAS-linked APK on the compatible runtime can receive the JavaScript change via OTA. An unlinked or incompatible installation needs a compatible build. SDK, native dependencies, Android package and EAS configuration are unchanged. No update or production build was created.

## V2.5 Fitness RPG and Gamification

**Today → Adventure Hub** opens the opt-in fitness RPG. Its dashboard shows level, rank, lifetime XP, current chapter, quests, preferred skill trees, recent trophies, weekly consistency and optional game attributes. The existing Today, Train, Fuel, Progress and Profile tabs remain the entry points for fitness tasks.

- **Quests** include daily, weekly and monthly windows and optional personal challenges. A daily training quest uses an existing scheduled routine. Rest, pain and low-recovery check-ins favour recovery or education. The Hub links to the original fitness screens and never schedules extra workouts. Verified progress comes from recorded activity. Meal prep, untracked gentle recovery and reading a weekly report are explicitly self-reported.
- **Skill trees** contain 30 stages across push-ups, pull-ups, squats, core, planks, cardio, mobility and strength. A self-selected starting stage bypasses its prerequisites without awarding earlier stages. The beginner push-up path includes wall and high incline options and branches to a lower incline or knees. Guided practice opens an existing workout with one manageable set. Similar-looking setup variations must use their tagged practice session for automatic verification.
- **Journeys** contain seven multi-stage paths. Users can start, pause, switch, resume or leave them. Progress is based on dated evidence while participating. Choosing a journey makes no changes to a workout schedule.
- **Trophies and character** include 66 original data-driven achievements and bronze, silver, gold and special tiers. The cabinet shows qualifying counts and dates. Characters use geometric SVG avatars, borders, colour themes, rank emblems and titles. Cosmetic unlocks depend on verified levels or trophies.
- **Streaks and settings** are profile scoped. Settings control RPG participation, XP and quest visibility, streaks, individually visible attributes, celebrations, motion, haptics, optional accessibility speech, hydration preference and preferred skill trees. Level and trophy celebrations wait until there is no active workout. Standalone sound effects and native notifications are outside this release.

### XP and reconciliation

The source ledger uses stable activity keys and one transaction record per key. The engine re-evaluates activity on relevant fitness changes, when returning to the app and when opening Adventure on a new day. Removing a set or log can deactivate its source reward, dependent quests and trophies. If the same valid activity is restored, the existing transaction is reactivated. Level and rank history remains visible, and cosmetics whose conditions are no longer met fall back to available options.

| Reward | Default XP | Evidence |
| --- | --- | --- |
| Planned workout | 100 | A saved routine session with at least half of counted strength sets completed at an eligible effort. A scheduled quest also requires the matching routine and day. |
| Recovery session | 50 | Completed recovery or mobility activity, or a clearly labelled self-report of gentle recovery. |
| Comparable record | 75 | A qualifying strength improvement against earlier logged work. RPG load record rewards exclude jumps greater than 10%, and rep records are capped at 20 reps for eligibility. |
| Cardio | 60 | At least five logged minutes of completed cardio. Additional time gives no additional session reward. |
| Skill practice | 40 | A completed working set in a supported movement or a positive recorded skill check-in. |
| Recovery check-in | 30 | Two or more completed check-in fields. |
| Balanced meal log | 30 | Two distinct foods in one meal with complete calorie, protein, carbohydrate and fat values. This is a rule for logging coverage, not a dietary assessment. |
| Hydration | 25 | Reaching the user-selected target once per day. The goal for a day is fixed when that day is opened. |
| Weekly review | 40 | Self-confirmed review during a week with recorded habit evidence. |
| Fitness education / meal prep | 15 / 20 | Opening a guide or self-reporting meal preparation. |
| Existing fitness milestone | 60 | A newly reached qualifying V2.4 milestone. Weight goals do not award XP. |
| Daily / weekly / monthly / personal quest | 35 / 200 / 350 / 50 | Progress meets the archived requirement before expiry. Skill nodes and trophies have separate fixed rewards. |

Recurring categories cap their base award at one per calendar day. The ledger contains no weight-loss, calorie-deficit or dehydration rewards. Workouts flagged for pain, failure sets and sets logged with very high effort are excluded from RPG exercise credit. One recorded activity may legitimately satisfy a separate quest or achievement in addition to its base reward.

Level `n` starts at `100 × (n − 1) + 15 × (n − 1) × (n − 2) / 2` XP. Rookie, Initiate, Challenger, Athlete, Elite, Champion, Legend and Ascendant unlock at levels 1, 4, 9, 16, 25, 40, 65 and 100. There is no gameplay level cap. Attributes multiply a qualifying habit or skill count by a fixed displayed factor.

Periods use recorded local dates. Weeks begin Monday. Quests are generated when an active profile uses the app in a period. An expired quest cannot receive a new reward from a backdated entry. Changing time zone does not rebucket saved dates or immediately remove credit earned on a later local date. Training streaks require one completed scheduled day in a week with a due plan. Weeks without a due plan are neutral. Habit and nutrition streaks require two distinct days per week; skill and recovery streaks require one. Break weeks are skipped and an unfinished current week cannot break a streak.

### Storage and changed files

The storage key remains `formfit.v1` with version 1. Profiles without an Adventure object have no RPG data. Opting in creates an additive, versioned `adventure` object for that profile. Existing activities are captured as a baseline and receive no automatic backfill. Earlier performance can provide a reference for new records. Disabling preserves credited activity and stops earning on the disable date and during the inactive interval. New activity resumes earning on a later active date. Full-day Adventure breaks begin the next day so already-earned activity is retained. Derived charts and trophy progress are recalculated rather than stored as copies of fitness history.

| Changed file | Responsibility |
| --- | --- |
| [App.js](App.js) and [Progress.js](src/progress/Progress.js) | Today entry point, profile-scoped reward reconciliation, guide evidence, existing workout launch and recovery/report shortcuts. |
| [state.js](src/adventure/state.js), [evidence.js](src/adventure/evidence.js) and [levels.js](src/adventure/levels.js) | Opt-in baseline, ledger, reward limits, level curve, source reconciliation and cosmetics. |
| [quests.js](src/adventure/quests.js), [periods.js](src/adventure/periods.js), [skills.js](src/adventure/skills.js) and [definitions.js](src/adventure/definitions.js) | Quest lifecycle, local calendar and streaks, skill graph, rank-supporting achievement definitions and journeys. |
| [Hub.js](src/adventure/Hub.js), [Collections.js](src/adventure/Collections.js) and [Visuals.js](src/adventure/Visuals.js) | Dashboard, quest and trophy views, progression, geometric badges, and accessible skill nodes. |
| [expanded.js](src/exercises/expanded.js) | An original easy walk–jog guide with a new ID. Existing IDs are unchanged. |
| [adventure.test.cjs](tests/adventure.test.cjs) | Progression, reconciliation, caps, expiry, dates, graph validation, planned workouts, settings and isolation. |

### Verification and Android checklist

- All 78 tests passed on Node 26.14.0. Static JSX host-text checks, whitespace checks and the Android JavaScript bundle export passed. The project has no lint command. Expo Doctor could not resolve the npm registry hostname.
- Android fingerprints match the previous native baseline. The SDK, dependencies, Android package, EAS configuration and signing settings are unchanged. An existing EAS-linked APK on the matching runtime can receive an OTA update. No update or production build was created.
- ADB could not open a local listener in the sandbox. Verify on Android by joining with a populated profile, switching profiles, saving and editing a routine, reopening offline, and checking the ledger after midnight and a time-zone change.
- Verify that the Hub stays separate from live training. Complete a tagged skill, open the guide, return to Today, and check that a pending celebration waits until the workout ends.
- Test TalkBack, large text, graph panning and zoom, reduced motion, haptics and optional accessibility announcements on small and large devices.
- Quest evidence is based on the local app’s records, including user-entered reps and self-reports. No clinical scoring, hardware verification, cloud sync, online competition or paid mechanics are included.

## V2.6 Intelligent Personal Fitness Coach

**Today → Open coach** opens the local rule-based coach. The briefing shows the scheduled workout or rest status, informal readiness, goal focus and up to two priorities. Ask supports suggested questions and free-text intents for training, shorter or busy-gym sessions, missed workouts, push-up technique, protein, budget, recovery, records and progress. Unsupported questions receive a clear fallback. Weekly and rolling 30-day reviews can be browsed backwards.

Programme previews support weekly frequency, available time, home or gym equipment, goal and movement exclusions. Session previews use the existing shorter, recovery and equipment substitution rules. A preview shows the current and proposed routines, schedule, remaining sets and practical impact. Replacing a live exercise preserves the completed sets. Significant changes require confirmation. Stale previews are rejected, and the last adjustment can be undone while the affected data still matches. The preview discloses any calculated nutrition target changes caused by programme profile edits. The coach does not independently apply weight recommendations or change manual nutrition targets.

### Rules, sufficiency and boundaries

- Recommendations prioritise urgent symptom flags, pain and recorded rest before training. Existing recovery and effort rules inform low-intensity suggestions. Low effort or missing evidence cannot justify a numeric load increase. Recent training records use stable exercise IDs and comparable saved sets.
- A possible plateau requires four distinct comparable dates across at least 21 days within the last 56 days. The observations must have the same logged load and repetition count, with effort ratings within one point. The engine makes no causal inference.
- Protein comparisons require at least four logged days with complete protein values. Unlogged meals remain unknown. Recipe suggestions use existing diet, exclusion, allergen, equipment and preparation filters, inventory and known prices. Unpriced ingredients are disclosed. The coach offers diary, recipe and grocery shortcuts.
- Absolute beginners get technique and easier variations. Existing skill-tree evidence informs the next suggestion. Logged rest, pain or relevant break context takes precedence over extra practice. Gaps are described as gaps in recorded activity.
- Urgent phrases such as chest pain, fainting and severe difficulty breathing interrupt coaching with an emergency message. In Australia it directs the user to Triple Zero (000). Keyword checks cannot recognise every wording and do not diagnose or assess medical fitness. [Healthdirect emergency guidance](https://www.healthdirect.gov.au/healthcare-and-services/emergency-and-urgent-care/calling-triple-zero)
- Feedback uses stable rule and date IDs. Acceptance, rejection, completed and dismissed decisions are recorded. Snoozing hides the rule until the next local date. Helpful and not-helpful feedback is stored, with repeated not-helpful feedback lowering future ranking. Safety guidance is unaffected by preferences or feedback.

### Files and persistence

| File | Responsibility |
| --- | --- |
| [App.js](App.js) | Today entry point and validated navigation to Train, Fuel, Progress, Adventure and the exercise library. |
| [context.js](src/coach/context.js), [rules.js](src/coach/rules.js) | Profile-scoped aggregation, evidence thresholds, safety, readiness and prioritised recommendations. |
| [provider.js](src/coach/provider.js), [storage.js](src/coach/storage.js) | Offline intents, briefings, reviews, profile settings, bounded conversation history and recommendation feedback. |
| [actions.js](src/coach/actions.js), [Hub.js](src/coach/Hub.js) | Allowlisted programme, schedule and session changes, previews, confirmation, undo and coach screens. |
| [engine.js](src/engine.js), [targets.js](src/nutrition/targets.js) | Endurance programme option and Weight gain estimate strategy. |
| [Fuel.js](src/nutrition/Fuel.js), [RecipeLibrary.js](src/nutrition/RecipeLibrary.js), [Adventure Hub](src/adventure/Hub.js), [Collections.js](src/adventure/Collections.js) | Deep links to a recipe, grocery list or existing skill stage. |
| [coach.test.cjs](tests/coach.test.cjs) | Missing data, safety, comparison thresholds, intent routing, dietary eligibility, actions, undo and profile isolation. |

The local key and root version remain `formfit.v1` and 1. Older profiles work without a `coach` object. Coach writes are additive within the selected profile. Clearing conversations or resetting coach preferences preserves fitness logs. A current-day safety flag is retained through a general reset and can be corrected explicitly in Settings. No coaching data is sent to a remote provider.

### Future provider integration

The existing offline provider exposes `id`, `brief(user, context)`, `review(user, context)` and `respond(user, context, text, intent)`. Those functions are in-process and use local data. A future remote adapter needs explicit consent and a separate, intent-specific projection containing only the minimum summary fields. It must never transmit the full local `user` object, photo paths, raw logs or previous conversations by default. Keep safety screening local before a provider call and validate responses as data, then resolve allowed action IDs locally. Route all suggested modifications back through preview, confirmation and validation. Keep the offline provider available when connectivity or consent is absent. No external provider is configured.

### Verification and remaining work

- All 89 tests passed on Node 26.14.0. Static JSX host-text checks, whitespace checks and an Android JavaScript export passed. The project has no lint command. Expo Doctor could not resolve the npm registry, and local ADB could not start its listener in the sandbox.
- On Android, verify TalkBack, large text, the keyboard, proposal sheets, return from guides, Food and Adventure links, and offline reopening. Check both a stale live-session preview and a valid undo, switching profiles, and deletion of coach conversations. Verify the emergency dialer handoff without placing a call.
- The coach supplies on-demand recovery session previews rather than a scheduled multi-week recovery cycle. It does not write groceries directly from a recommendation, apply calorie changes from a trend, diagnose symptoms or send native notifications. Reminder preferences control in-app hints.
- The Android fingerprint matches the previous baseline. A linked APK on the same runtime can receive the JavaScript update. No native dependencies, SDK, package identifier, signing or EAS settings changed. No update or production build was created.

## V2.7 Connected Health and smart automation

### Architecture and shipped functionality

| Files | Responsibility |
| --- | --- |
| [src/health/model.js](src/health/model.js), [provider.js](src/health/provider.js), [native.js](src/health/native.js), [useHealth.js](src/health/useHealth.js) | Provider adapters, Expo Go fallback, consent, profile ownership, pagination, stable keys, local date buckets, reconciliation and foreground refresh. |
| [src/health/Dashboard.js](src/health/Dashboard.js), [App.js](App.js), [src/progress/Progress.js](src/progress/Progress.js), [Journal.js](src/progress/Journal.js) | Connected Health from Today and Profile. Step goal and source selection, daily/weekly/monthly step and distance charts, available hourly steps, metric history, manual steps and side-by-side sleep in Recovery. |
| [src/health/integrations.js](src/health/integrations.js), [src/coach/context.js](src/coach/context.js), [Hub.js](src/coach/Hub.js), [src/adventure](src/adventure/) | Authorised activity and sleep context in Coach briefing/reviews. Optional movement goal XP uses a single stable daily reward with a fixed goal for that day, respects planned rest and RPG pauses, and reconciles changes without duplicating rewards. Verified movement days can count toward existing consistency quests and achievements. Workout, nutrition and recovery changes still require the existing forms and confirmation. |
| [src/automation/rules.js](src/automation/rules.js), [native.js](src/automation/native.js), [useAutomation.js](src/automation/useAutomation.js), [Control.js](src/automation/Control.js), [src/nutrition/Fuel.js](src/nutrition/Fuel.js) | Local reminder control centre, notification reconciliation, payload routing, Hydration shortcut, snooze, optional rest alerts and privacy-safe previews. |
| [src/health/backup.js](src/health/backup.js) | Limited portable JSON transfer into a new profile with new IDs, validation and explicit confirmation. The previous full profile text export remains available. |
| [app.json](app.json), [app.config.js](app.config.js), [eas.json](eas.json), [package.json](package.json), [package-lock.json](package-lock.json), [plugins](plugins/), [fingerprint.config.js](fingerprint.config.js) | Android permissions, bundled Health Connect plugin, native disclosure activity, development package variant and SDK-compatible native dependencies. |
| [tests/health-automation.test.cjs](tests/health-automation.test.cjs) | Provider, sync, time-zone, permissions, profile isolation, XP, backup, notifications and config regression tests. |

### Native dependencies and Android requirements

- Expo 58.1.1, React Native 0.88.1, React 19.3.0 and Node 26.14.0 remained at the installed versions. SDK 58 recommends `expo-notifications ~58.1.11`, `expo-dev-client ~58.0.22` and `expo-constants ~58.0.16`. Health Connect uses the pinned `react-native-health-connect 4.1.0` and its bundled Expo plugin. The legacy `expo-health-connect` package is unnecessary. [Expo SDK reference](https://docs.expo.dev/versions/latest/), [Expo Notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/), [Expo development client](https://docs.expo.dev/versions/latest/sdk/dev-client/), [Health Connect library setup](https://github.com/matinzd/react-native-health-connect#readme)
- The APK minimum is Android 8 (API 26), raised from API 24 because the AndroidX Health Connect dependency requires API 26. Expo BuildProperties `~58.0.12` applies the minimum during prebuild. [Expo BuildProperties](https://docs.expo.dev/versions/v58.0.0/sdk/build-properties/)
- Health Connect needs Android 9 or newer with supported Google Play services. On Android 9–13 the provider may need to be installed or updated through Google Play. Android 14 and newer expose Health Connect in system settings. A compatible companion app or device must contribute records. Companion apps and supported devices share their records through Health Connect. [Health Connect availability](https://developer.android.com/health-and-fitness/health-connect/availability)
- Android declares read permissions for steps, distance, sleep, heart rate, resting heart rate, weight, exercise, active calories and hydration. FormFit asks for the measurements selected in the dashboard. It uses `POST_NOTIFICATIONS` for reminders. No health write, extended history, background-read or exact alarm permission is requested. Android's permission rationale links open a native in-app disclosure.
- SDK-compatible `expo-background-task ~58.0.14` and `expo-task-manager ~58.0.15` were evaluated. Background sync is deferred because it requires a separate Health Connect feature/permission check and testing of profile ownership and retries while the app is closed. Foreground and manual sync are available. [Expo BackgroundTask](https://docs.expo.dev/versions/v58.0.0/sdk/background-task/), [Health Connect architecture](https://developer.android.com/health-and-fitness/health-connect/architecture)

### Data and privacy

- Existing databases retain their `formfit.v1` key and version. On a legacy snapshot, an absent root `health` field means unlinked and absent user `healthPrefs` and `reminders` mean defaults. Imported cache and permission metadata belong to one explicit linked profile. Notification request IDs live in the OS scheduler and are reconciled against stored settings. An in-flight import checks the linked profile and connection generation before committing. Switching profiles pauses imports and drops old-profile notification requests and presented alerts. Deletion of the linked profile removes the Health Connect cache. Disconnect clears the local cache and stops imports. The device owner can manage original data and permissions in Android.
- Today's cache and yesterday's refresh on launch and foreground return, at most once every five minutes after a successful import. Initial sync and **Sync and refresh history** refresh 14 local days. Record history retains the latest entries within a per-metric/day cache budget to limit AsyncStorage growth. The app replaces each successfully read metric/day bucket, making repeat reads and deletion reconciliation idempotent within refreshed days. Failed buckets retain their last successful result and surface a retry state. Revoked metrics are removed on the next successful permission check. No Health Connect changes token or extended-history permission is used; older deletions may remain until a manual refresh within the cache window.
- Steps and distance use the platform aggregate and origin metadata. A user can prefer manual steps or one contributing app for imported step counts. Manual and imported counts are never added together. A missing record stays unavailable, including empty days on the monthly chart. Sleep entries are attributed to the local end date. Original instants, available source package/device metadata and reported sleep stages are retained. Heart rate shows historical samples per record, with min/max/mean for available samples. Energy is an estimate and never changes calorie targets. [Aggregate API and source priority](https://developer.android.com/health-and-fitness/health-connect/aggregate-data), [Raw reads and history limits](https://developer.android.com/health-and-fitness/health-connect/read-data)
- There is no cloud health storage, account, remote push service or external model processing. Local profiles are a UI boundary on an unlocked device. AsyncStorage resides in app-private storage without app-level encryption and Android app backup is disabled. Notification previews are generic by default. The optional category label contains no readings or coach text. The portable backup uses the OS share sheet and contains profile data, routine prescriptions, basic manual daily logs, common body measurements and notes. It excludes photo files and metadata, imported health, advanced nutrition/recovery settings, Adventure/Coach state and workout history. Expo Go, FormFit Dev and standalone FormFit use independent storage containers.
- Before a Play release, publish a privacy policy with the actual purposes, disclosures, retention, deletion and contact details. Complete the Health apps declaration and applicable Data safety disclosures. Verify that read permissions reflect the listed user-facing features. Review the opt-in movement reward with the health-permission use case before submission. [Google Play Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511), [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291)

### Reminder rules

The scheduler maintains a seven-day horizon of local one-shot reminders. It rebuilds on launch, foreground return and preference or plan changes, applying local wall-clock time, selected weekdays, offsets, quiet hours, the per-day cap, a timed pause and vacation mode. Workout reminders use saved plans, skip completed or active workouts and planned rest, and can optionally offer an overdue-plan reminder. Rest completion is separate from the habit cap and uses the existing persistent deadline and separate sound/vibration channels. Requests use stable IDs and matched signatures. Snooze offers one deferred slot within the quiet-hours and daily cap rules. Taps validate kind, route and active profile before navigating. Android battery restrictions and exact alarm policies can delay or prevent timely delivery. Reopen the app to refresh the horizon and apply time-zone changes. [Expo local notification scheduling](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/)

### Build and OTA

With Android Studio/SDK, Java, and a connected Android device or emulator, install and launch the separate local development package:

```sh
npm ci
FORMFIT_DEV_VARIANT=1 npx expo run:android
npm run dev
```

The run command builds, installs and normally starts Metro. Use `npm run dev` on subsequent Metro sessions or `npm run dev:android` to open the installed client. Use `npm start` for core features in Expo Go. Install a FormFit Android build to use Health Connect and local reminder scheduling. Once authorised to start a cloud build and the worktree is linked to the correct Expo project, run `npm run build:dev`, install its APK on the Android device, then connect it to `npm run dev`. The development package is `com.formfit.fitness.dev` and the production package remains `com.formfit.fitness`. Existing signing credentials are untouched.

**A new APK is required** to add Health Connect, Android notification settings and development-client support to an existing standalone install. Existing production/staging release channels and fingerprint-based runtime isolation are preserved. The Kotlin disclosure source is included in the fingerprint. Production, development and the pre-V2.7 baseline produced distinct Android hashes. Future JS-only changes can use the existing update command after confirming their fingerprint matches the installed linked APK. This checkout has no EAS project ID or update URL, so the existing `npm run release:check` linkage guard blocks the release commands. No EAS build or OTA publication was started. [EAS runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)

### Verification

- `npm test` passed all 103 tests, including existing workouts, nutrition, progress, Adventure and Coach coverage. `npm run doctor` passed 20/20 checks. Android Metro export, JSX text-node scan and `git diff --check` passed.
- Local Android prebuild and ARM64 debug compilation passed. The merged manifest confirmed Android API 26 minimum, target API 36, granular health permissions and Android notification permission. The app launched on an Android emulator. Today opened Connected Health. Saving 1,234 manual steps worked, and a Steps-only Health Connect permission request left Sleep permission denied. An empty foreground import recorded a successful sync and preserved the manual count. Android requested notification permission on demand. Enabling the meal reminder registered seven OS alarms. Disabling it cleared all seven. The native Android privacy disclosure opened successfully. A cold launch with the final bundle retained the test profile and registered both audible rest channels without runtime errors.
- No physical Android device was connected. The checks below remain necessary before release.

### Outstanding work and Android verification

1. Device-test Health Connect on Android 9–13 and 14+, including the provider update path, rationale activity, per-record consent, denied/revoked grants, no-data state, selected origin changes, watch/scale provenance and duplicate source totals against the system UI. Verify overnight sleep, supplied stages, daylight saving transitions and changes while another local profile is active.
2. Device-test notification permission denial and revocation, delivery on the lock screen, background/force-stop and cold-start behaviour, action buttons, cancellation after profile switches and workload changes, rest deadline adjustments, and real audio/vibration timing across battery profiles.
3. Test data transfer between Expo Go and both app packages with the portable backup, and verify existing standalone installations retain routines, photos, logs and unfinished workouts after an in-place APK upgrade using the original signing key.
4. Improve background handling only after the foreground path passes device QA. For widgets, use a native AppWidget or Glance provider, an explicit per-profile opt-in, a coarse privacy-safe snapshot updated by the main app and validated immutable PendingIntents. Clear widget snapshots when switching or deleting profiles. An Android widget needs a new build and widget-specific QA.
5. Current limits include a bounded 14-day import cache with up to 35 source stage intervals per sleep record, no full workout heart-rate curves, no direct device pairing, no app-level encryption, and no full portable backup restore for legacy logs. Generic meal, hydration, grocery, prep and skill reminders follow chosen times and weekdays. An explicitly logged RPG prep action or a recorded, already-met RPG hydration goal can suppress the corresponding reminder.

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
| Exercise library | Open Train and combine search and filters, then verify favourite, recent and note persistence after relaunch and profile switching. Follow a variation and return to the same filtered list. Confirm quick and guide-based add or swap, including cardio duration and completed-set confirmation. Check reduced motion, haptics, list scrolling, and missing media fallback, Studio gesture interaction and return to the same guide. |
| Workouts and storage | Create two profiles and start a workout. Background and relaunch, force-stop after edits, then check which edits persist, whether the rest timer resumes, and whether completed sets stay with the correct profile. Repeat with a seeded large history. |
| Barcode and connectivity | Scan actual EAN/UPC labels in normal and low light. Verify permission denial and revocation, offline behavior, missing nutrients and manual fallback. |
| Progress photos and privacy | Select images from the system picker. Verify orientation, persistence after relaunch, removal of the app copy, and profile cleanup. Exercise permission changes and failure handling. |
| Layout and accessibility | Use TalkBack, large text and display scaling, different screen sizes, hardware Back and the on-screen keyboard. Check date controls, timer, charts and tab focus. |
| OTA and app upgrades | Install a linked staging APK. Verify channel, launch checks, manual apply, active-workout protection, storage after restart and runtime incompatibility handling. Also verify a signed APK upgrade preserves existing profiles. |

## Samsung Health Connect investigation

The installed bridge is `react-native-health-connect@4.1.0` with AndroidX Health Connect Client 1.1.0. The resolved dependency tree has one bridge and no separate `expo-health-connect` package. The 4.1 package supplies both the config plugin and an Expo activity lifecycle listener that registers its permission delegate. The generated APK links the React Native package and the bundled Expo module. Its merged manifest declares nine read permissions, visibility for `com.google.android.apps.healthdata`, the Android 13-and-earlier rationale action and the Android 14+ permission-usage alias. Both rationale routes target FormFit’s disclosure activity. The APK minimum is API 26, its target is API 36, and Health Connect availability is checked from API 28. No native, dependency, signing, or EAS configuration edits were needed for this fix. [Installed-version release notes](https://github.com/matinzd/react-native-health-connect/releases/tag/v4.1.0), [Library setup](https://github.com/matinzd/react-native-health-connect), [Android Health Connect availability](https://developer.android.com/health-and-fitness/health-connect/availability)

- The bridge first calls `getSdkStatus()` and `initialize()`. It uses `requestPermission([{ accessType: 'read', recordType }])` and re-queries `getGrantedPermissions()` after Android’s consent screen. FormFit records the new selection and invalidates revoked data before starting the read. A foreground refresh interrupted by an in-flight request is queued. SDK readiness and successful reads with available data are reported separately.
- Steps runs first. The app reads daily totals from `aggregateRecord({ recordType: 'Steps', timeRangeFilter, dataOriginFilter })` using `COUNT_TOTAL` and `dataOrigins`. Android source priority is the default. When a saved preferred source returns no total, the app uses one unfiltered total if available and labels the fallback. It never sums per-app totals. A positive aggregate remains usable if Android returns an empty origin list. The daily range uses local midnight and clips today at the current instant. [Android aggregation and source priority](https://developer.android.com/health-and-fitness/health-connect/aggregate-data)
- **Connected Health → Health Connect Diagnostics** shows the native module, SDK status, client initialization, requested and granted types, request result, last data sync, source applications, and actionable sync errors. **Test Steps API** first reads unfiltered `readRecords('Steps', options)` with page tokens, then checks the Android-priority aggregate and any selected source. **Test Sleep API** independently checks permitted `SleepSession` records. Probes inspect the past seven local calendar days, cap diagnostic pagination at ten pages, and never import raw probe records. The report copies status, allowed metric names and record counts. It excludes measurement values, record IDs, source package lists, dates, profile fields and raw native exception messages.
- On the Galaxy, allow **Samsung Health → write Steps** and **FormFit Dev → read Steps** in Health Connect app permissions. Reopen Samsung Health after changing those permissions. Verify Samsung Health appears under **Health Connect → Data and access → Steps** for the period you are testing. In FormFit, run **Test Steps API** first, then **Sync and refresh history**. Allow and test Sleep separately once Steps works. The Steps probe shows whether it actually observed Samsung Health (`com.sec.android.app.shealth`). Available metrics and historical coverage depend on what Samsung Health writes. [Samsung Health Connect FAQ](https://developer.samsung.com/health/health-connect-faq.html)

### Validation and delivery

`npm test` passed 106 tests and `npm run doctor` passed all 20 checks. The Android Metro export and `git diff --check` passed. The existing emulator APK reported its native module and Steps read grant, completed the live Steps APIs with zero records, correctly blocked a Sleep probe without consent and copied the filtered report. The original development APK can load the JavaScript fix through `npm run dev`. A rebuild is required only if the installed APK lacks the verified Health Connect native module or permissions. No update was published and no cloud build was started. No Samsung phone was attached for verification with real Samsung Health records.

### Runtime identification

Health Connect Diagnostics shows the host even while the details are collapsed. It uses Expo’s native Expo Go check and the development launcher in debug builds. Expo’s `storeClient` execution environment alone can cover both hosts. Expo Go shows instructions to open a custom Android build and keeps manual tracking available. Diagnostics queries Android’s granted read types after native initialization, independently of whether a profile is linked. Linking and consent still govern record access. This change uses the existing native modules and needs only a Metro reload on a compatible development APK. [Expo execution environments](https://docs.expo.dev/versions/v58.0.0/sdk/constants/)

### Android grants and profile permission state

The permission UI previously treated the intersection of Android read grants and FormFit’s profile choices as Android’s actual permission state. A profile without Steps enabled could therefore see a permission prompt even when Android already granted `{ accessType: 'read', recordType: 'Steps' }`. The new **Use Android-granted Steps for this profile** action explicitly enables the local import and reads today's Steps. It retains the profile’s other metric choices. **Test Steps API** checks the actual permission object, asks only for Steps read access when missing, re-queries Android, and calls the unfiltered Steps aggregate for today. **Check Steps sources** keeps the seven-day source probe.

[permissions.js](src/health/permissions.js) separates profile consent from Android grants and coalesces foreground rechecks. [useHealth.js](src/health/useHealth.js), [provider.js](src/health/provider.js), and [Dashboard.js](src/health/Dashboard.js) use fresh native permissions on launch, foreground return (including from Settings), after consent and before sync. Selected missing permissions produce a partial connection when other selected metrics are allowed. Exact native error codes and messages are displayed locally. [diagnostics.js](src/health/diagnostics.js) formats the privacy-filtered report, and [native.js](src/health/native.js) supplies the native package identity and bridge version. The copied report excludes native exception text and measurement values.

No native configuration, storage key, or EAS change was required. The existing APK can load this JavaScript using `npm run dev`. On the existing emulator APK, disabling Steps for the disposable profile preserved Android’s Steps grant and exposed the enable action. That action completed today’s import with no records. Tests cover grant shape, partial access, stale dialog results and foreground rechecks. `npm test` passed 109 tests, Expo Doctor passed 20/20 checks, and the Android bundle export passed.

## V2.8 Obsidian and Exercise Studio

The V2.8 baseline includes all earlier uncommitted changes. It is recoverable from local Git checkpoint `63ee234b35491db6adcfd22ddb9c9e91f05a7904` in `/tmp/formfit-v28-checkpoint.RSnCG0`. A portable local Git bundle is at `/tmp/formfit-v28-baseline.bundle`. [Design audit](DESIGN_AUDIT.md), [Research](UX_RESEARCH.md), [Navigation](NAVIGATION_MAP.md), [Feature preservation](FEATURE_PRESERVATION.md)

- [App.js](App.js), [design primitives](src/design/), and [shared workout UI](src/workouts/ui.js) implement profile-scoped system/dark/light appearance, themed navigation and shared components, a three-step onboarding, a current-action Today briefing and grouped settings. Train adds a seven-day status and Skills access. Workout, Fuel, Progress, Health, Coach and Adventure screens consume the shared theme. Coach supporting evidence is expandable. [Design system](DESIGN_SYSTEM.md)
- [Exercise Studio](src/exercises/studio/) and [media build scripts](scripts/exercise-media.cjs) supply an offline articulated model pilot, rotation, zoom, camera and quality presets, phase controls, slow playback, rest between guided phases and optional approximate muscle highlighting. Both the guide and the current exercise open Studio. PNG previews come from the same models or the original illustrated fallback. Command `node scripts/exercise-media.cjs check` checks freshness and media coverage. [Coverage](EXERCISE_MEDIA_COVERAGE.md), [Pipeline](EXERCISE_MEDIA_PIPELINE.md), [Licences](MEDIA_LICENSES.md)
- Existing health, notification, workout, coach, adventure and nutrition business logic and data keys are preserved. Appearance is an optional field on each profile. No native dependencies, SDK changes, EAS settings, signing changes or release-script changes. Both development and production Android fingerprints matched the checkpoint. A Metro reload works with the existing custom development APK. For a correctly linked APK on the matching runtime, these JavaScript and bundled assets are eligible for a compatible OTA update. No update or cloud build was submitted.
- `npm test` passed 114 tests. Expo Doctor passed 20/20 checks. Android Metro export, deterministic asset validation, JSX parsing with native-layout text checks and `git diff --check` passed. Physical Android layouts, screens and frame rate remain unverified for this release. [Performance](PERFORMANCE_REPORT.md), [Accessibility and device checklist](ACCESSIBILITY_REPORT.md)
- The renderer remains provisional. Current coverage, missing exercise IDs and qualified review status are recorded in the [media report](EXERCISE_MEDIA_COVERAGE.md).

## V2.8.1 UX regression recovery

See [UX_REGRESSION_REPORT.md](UX_REGRESSION_REPORT.md) for the V2.7 source comparison, feature-preservation matrix, Android verification and remaining device checks.

## V2.8.3 Today dashboard

Today uses Carbon in [src/today](src/today). The presentation selects a primary action in this order: resume an active workout, review a past date, recover on a marked rest day or before an explicitly scheduled workout, start a planned routine, or open Train without a ready routine. The calendar pages through stable seven-day date ranges. At narrow widths and larger text sizes the hero precedes the calendar so the main action appears earlier. The root scroll view remains bounded by the existing header, rest dock, bottom navigation and safe areas.

Quick log reuses the food picker, barcode route, hydration controls and measurement editor. Day details retains nutrition totals, hydration adjustments, activity sources and seven-day history. Coach uses the existing filtered briefing; connected steps retain existing Health Connect and manual precedence. No fitness, nutrition or coaching algorithms, storage keys or native settings changed.

Android emulator review covered the top and scrolled dashboard, dark and warm light, 320/360/390/430 dp, 320 dp at 150% font scale, an empty new profile, an active session and a marked recovery day. Water, measurement and barcode entry opened their existing controls. `npm test` passed 121 tests, Expo Doctor passed 20/20, and the Android production bundle exported. Physical Samsung Health sync, camera scanning and screen-reader review remain device checks.

## Universal interactive 3D tutorial revision

The double-format requirement is superseded. Exercise guides and live workout guidance share the gesture-controlled Studio. Today and other unrelated screens remain on their existing code paths. The development media audit and strict release gate now use 3D only. See [coverage](EXERCISE_MEDIA_COVERAGE.md), [backlog](EXERCISE_MEDIA_BACKLOG.md) and [generation commands](EXERCISE_MEDIA_PIPELINE.md).


Blender 5.3.0 produces skinned GLB authoring files and sampled mesh clips for all 171 catalog IDs. The [production ledger](EXERCISE_3D_PRODUCTION.json) tracks technical validation, visual and Android checks, and qualified technique review.

### Android Studio recovery modes

`npm run dev` enables Studio in the usual exercise guide. The `off` override still allows startup diagnosis with written guides, and `pilot` exposes the dumbbell curl. The same `EXPO_PUBLIC_FORMFIT_STUDIO_MODE` options are available for local builds.

### Reuse-first exercise checkpoint

The FormFit owner visually and functionally approved `pushup`, `curl`, `chestpress`, `pulldown` and `legpress` on Samsung Android. Run `EXPO_PUBLIC_FORMFIT_STUDIO_MODE=checkpoint npm run dev` to compare only those five through the library on a matching development client.

`node tools/exercise-blender/produce.cjs --checkpoint` bakes just the five clips using the Mac Blender binary. Add a checkpoint ID as the next argument to rebuild one. Run `npm run media:generate` after a bake, followed by `npm run media:validate:3d`. The normal Blender batch skips checkpoint clips to preserve their licensed external inputs. Originals, editable scenes, outputs, checksums and preview paths are documented in [the execution report](BLENDER_EXECUTION_REPORT.md) and [asset provenance](ASSET_PROVENANCE.json).

Run `node tools/exercise-blender/produce.cjs --batch <batch> [ids...]` to resume any batch in the [production pipeline](EXERCISE_MEDIA_PIPELINE.md). Completed output is keyed by stable exercise ID, and Blender skips outputs with matching fingerprints and source files.

The Expo SDK 58 development client uses the existing React Native SVG player and PanResponder. Metro defers the renderer and decodes only the selected clip. Runtime assets share MPFB topology and the stage caches static projections for the current camera. Source assets, editable scenes and GLB authoring files stay outside the Metro dependency graph. A matching installed development APK can load these assets from Metro. [Android performance and remaining review](MEDIA_PERFORMANCE_REPORT.md)
