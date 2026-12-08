# FormFit V2.8 UX research

This release used a desk review and code-based walkthroughs. No participant sessions, survey scores or device-level task timing were recorded.

| Evidence and guidance | Decision in FormFit |
| --- | --- |
| Progressive disclosure and mobile usability guidance favour putting frequent actions within easy reach and providing clear routes to detailed controls. | Today leads with the current action. Recovery details, supporting coaching evidence and backup controls expand under named sections. [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Mobile usability](https://www.nngroup.com/reports/mobile-website-and-application-usability/) |
| Reviews of health-app engagement and user perceptions describe ease of use, personal relevance, burden, privacy and trust as adoption or continued-use considerations. Effects differ by population and context. | Keep manual logging and local profile choices. Explain missing measurements. Show an active workout or a recorded rest day before optional content. [Engagement review](https://www.jmir.org/2020/5/e17572/), [User perceptions review](https://humanfactors.jmir.org/2022/2/e34278), [Fitness app continued use](https://link.springer.com/article/10.1007/s11301-025-00537-1) |
| Behaviour-change research evaluates a range of interventions and outcomes. Self-monitoring is useful as a design mechanism to study. The review does not establish an effect for FormFit. | Existing log and history actions remain accessible. The training week uses completed sessions and the saved calendar slot. [Behaviour-change systematic review](https://pmc.ncbi.nlm.nih.gov/articles/PMC7113799/) |
| Observational learning research in physical education supports studying demonstrations and verbal cues. The setting limits direct conclusions about self-directed gym use. | Provide replay, phase controls and written cues. Keep technique review independent from geometry tests. [Observational learning review](https://pmc.ncbi.nlm.nih.gov/articles/PMC9407861/) |
| W3C and Android guidance specify measurable contrast and touch targets and recommend accessible control names. | Test semantic color pairs, use 48 dp shared controls, add expanded states and preserve system font scaling. [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps) |

The charcoal palette, restrained lime highlights and editorial headings are FormFit aesthetic choices. Public product references helped identify common patterns such as a clear next session, practice guidance, fast logging, and recovery detail. No screen or media asset was copied. [Nike Training Club listing](https://apps.apple.com/us/app/nike-training-club/id301521403), [Hevy](https://help.hevyapp.com/hc/en-us/articles/33106320824727-Everything-You-Need-to-Know-About-the-Hevy-App-2026-Features-Guide), [Fitbod](https://fitbod.me/), [Ladder](https://www.joinladder.com/), [Gentler Streak](https://gentlerstories.com/gentlerstreak), [WHOOP](https://www.whoop.com/us/en/), [Oura](https://ouraring.com/)

## Task walkthroughs for follow-up

| Scenario | Expected route to verify |
| --- | --- |
| New gym user | Complete the three onboarding steps, start the next workout, open an unfamiliar exercise and find equipment setup. |
| Cannot perform a full push-up | Search wall push-up, open Studio, pause at the lower phase and choose a supported variation in the existing library. |
| Experienced lifter | Start a routine, adjust advanced logging, complete and edit a set, then interrupt and resume the workout. |
| Nutrition-first | Open Fuel, log a meal, adjust a portion, then open Planner and Groceries. Check barcode lookup separately. |
| Body recomposition | Record a measurement, check the selected trend point, explore Strength and compare photos. |
| Limited time | Start or resume from Today, then return to the ongoing session from Train. On an explicit rest day open Recovery. |
| Narrow screen, large text, reduced motion | Check all primary actions and modal close buttons, exercise controls with TalkBack and manual phase navigation. |
| Gamification off or Health Connect unavailable | Start and log a workout, check the manual Steps/Sleep fallback, inspect Coach and change notifications. |
| Release checks | Find Profile → Application updates, inspect the existing check and restart flow without publishing an update. |

Code-path comparison found that start/resume still takes one action from Today, Studio opens from a guide or directly from the supported live exercise, and health keeps its direct Today action. Recovery editing, supporting Coach evidence and application updates each add one explicit disclosure action. These are navigation observations, not measured reductions in friction.
