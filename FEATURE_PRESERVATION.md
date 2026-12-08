# Feature preservation matrix

| Area | Existing capability retained | Evidence in this pass |
| --- | --- | --- |
| Profile and local storage | Profiles, plans, height, weight, goals, profile switching and deletion, notes, original storage keys | Optional appearance field only. Existing serial snapshot writer, migration, wipe protections and test suite remain. |
| Exercise data | 171 records, exercise identity, filters, favourites, notes, variants, substitutions and prior performance | Generated manifest matches the catalog IDs in order. Existing guide and workout regression tests. |
| Training | Scheduling, routines, deep links, sessions, autosave, pause, rest, replacement, completion, history editing, calculators and PRs | Existing UI actions and engine entry points remain. Shared presentation changes and a Studio action are additive. Existing tests pass. |
| Fuel | Food/recipe IDs, barcode and food logging, meals, targets, analytics, weekly meal plans, cost, pantry and grocery lists | Existing routes and engines remain. Existing nutrition tests pass. |
| Progress | Measurements, progress photos, strength and muscle analytics, recovery and trends, reports and journal | Photo files and existing history and measurement logic remain. Existing progress tests pass. |
| Health and automation | Android provider, Samsung-source logic, separate permission state, diagnostics, reminders, rest alarms and deep links | Health UI styles changed. Provider, sync, notification and permission implementations match the checkpoint. Existing health and automation tests pass. |
| Coach | Offline answers, evidence, feedback, recommendations, review, confirmation and undo | Evidence is expandable. Rule and action engines match the checkpoint. Existing coach tests pass. |
| Adventure | Optional quests, XP, chapter progress, badges, skills, achievements and avatar | Applies shared theme. Evidence, rewards, skills and quest rules match the checkpoint. Existing tests pass. |
| Backup and updates | Portable restore, text export, EAS project, channels, runtime safety, signing and release scripts | Existing actions grouped in Profile. Native configuration and scripts match the checkpoint. |

Automated coverage and source comparison are recorded evidence. Physical Android interaction, accessibility and upgrade preservation checks remain in [ACCESSIBILITY_REPORT.md](ACCESSIBILITY_REPORT.md) and [DEVELOPMENT.md](DEVELOPMENT.md).
