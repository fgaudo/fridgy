# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The two steps left of Android's predictive back, designed in `docs/motion.md` ("Android's predictive back"): its
decisions and facts are there, and are not repeated here. The way out of the app is drawn.

### 1. A page says whether a press leaves it

**Model and effort.** Opus 5.5, `medium`.

**Depends on** no other step.

**How.** Decision 6. AddProducts, EditProduct and About declare `backLeaves` in their `output`, by the predicate
their `external` answers the press by (`leaves` in AddProducts, the form not `Saving` in EditProduct, always in
About). The root's model gives it with the page's case. Nothing draws by it until step 2, which is why it comes
right before it.

**Done when** each page's `program.test.ts` has the property that a press asks to leave exactly while the output
says so, and the root's tests read the page's `backLeaves` in its model.

### 2. The page follows the gesture

**Model and effort.** Opus 5.5, `high`: native views, and a motion checked frame by frame.

**Depends on** step 1.

**How.** Decisions 5 and 7 to 12, "The choreography", with the `views` skill. A widget of `src/material/`, of two
native views: the surface, around the page and inside the element that carries its entering and exiting
animations, and the scrim, the layer of the pages over Home. Each takes `previews`, the page's `backLeaves`.
The callback that `BackButtonModule` registers while the button is held (`android/.../backbutton/`, on API 36 and
later) gives its `onBackStarted`, `onBackProgressed` and `onBackCancelled` to the views attached with `previews`
true: today it overrides `onBackInvoked` alone. A surface draws its preview without setting what React Native or
Reanimated set on a view: by its own drawing, or by properties that a draw of React is seen to leave alone. The tests' preload replaces the new
native components as it does the others.

**Done when** everything under "To check as it is drawn" was seen, in a build that slows the motion and at the real
speed, in both themes, on the reference screen and with three buttons; with "Remove animations" on, the preview
follows the finger and the rest is instant; `docs/motion.md` says it drawn, with what was seen, and "Known gaps"
no longer lists it.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

- **What nothing uses.** Opus 5.5, `medium`. Each is checked by a search again before it goes.
  - Exports no other file names: `BackButtonError`, `NOT_FOUND_DAYS` (the lookup's test writes "a week" itself),
    `HeldShown`, `isScanning`, `Form` in `edit-product`, `Settle`, `SelectionBar`, `MotionScheme`, `SpringCurve`.
  - `maybeQuantity` in `FoundProduct`, which no program reads.
  - The cache's `maybeLanguage`: the adapter writes the device's language as it is, the client asks in
    `languageOf` of it, and nothing reads the column. Write the language asked, or stop writing it; the column
    stays, migrations being append-only.
  - The Android template's launcher resources, which nothing references: `res/drawable/ic_launcher_background.xml`,
    `res/drawable-v24/ic_launcher_foreground.xml`, `res/values/ic_launcher_background.xml`.
  - `@effect/sql-sqlite-react-native` stays, though only its migrator is used and that is `Migrator.make({})` of
    `effect` today: it may come to differ (the owner, 4 December 2026).

- **Tests the storage's rules lack.** Opus 5.5, `medium`. To check first. The lookup's adapter takes a cache that
  cannot be read as a miss, and still answers when the cache cannot be written
  (`product-lookup.open-food-facts.ts`): no test fails either. `DateOrderStore` falls back on the locale's order for
  a stored text that is no order, and on a read that fails: its test checks only that some order comes. Done when
  each has a test in the store's or the adapter's own file.

- **The launcher's themed icon.** Opus 5.5, `medium`. `mipmap-anydpi-v26/ic_launcher.xml` has no `<monochrome>`
  layer, so Android 13's themed icons leave Fridgy's as it is. To check first: whether the generator of
  `bun run update-assets` writes one. Done when the icon follows the theme on the emulator, and the
  `android-release` skill says how it is made.

- **"Undo" lasts as long as the user needs.** Opus 5.5, `medium`. A snackbar's time is fixed
  (`snackbarDuration` in `src/libs/material/durations.ts`), whatever Android's "Time to take action" asks
  (`AccessibilityManager.getRecommendedTimeoutMillis`). It is a fact of the platform, with an adapter, as the
  `add-service` skill says. With TalkBack, on 4 December 2026, "Product deleted. Undo. Button" was heard, and the
  snackbar left before a finger exploring the screen reached "Undo". Done when a snackbar with an action stands for
  the longer of the two, tried with the setting on, and "Known gaps" no longer lists it.

- **TalkBack hears "Butter replaced Butter".** Opus 5.5, `high`: the cause is not known. After a name is typed in
  a field, TalkBack says each letter, then the whole text "replaced" by itself (seen on 4 December 2026, the
  `views` skill, "Screen readers"). To check first: whether the field's `value`, given back by the model, is written
  over what was typed, and whether a field the model does not hold says it too. Done when typing is heard once, or
  the `views` skill says why it cannot be.

- **Dates among English texts.** Sonnet 5.5, `medium`. The owner is asked first. `Day.format` writes in the
  runtime's language, so an Italian phone reads "Expires on 12 dic". Until the parked design below decides, either
  the dates are English as the texts are, or they stay the device's, and the parked step says it was chosen.
  `Day.format` makes an `Intl.DateTimeFormat` at each call, 0.3 ms of JavaScript on the phone, for the month of
  every disc drawn (`docs/motion.md`, "The disc on the phone"). A formatter made once costs nothing, and keeps the
  language it was made in until the process ends: dates in English can take one, dates in the device's language
  cannot.

## Parked

Set aside by the owner on 2 December 2026, for now. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

### Design: the app in the user's language

**Model and effort.** Fable 5.2, `high`: a design, whose steps are then written here, each with its own model.

**Depends on** no other step. The owner is asked first: which languages.

**Why.** The texts are English, literals in the views (about 65), in the crash screen, and one in the domain
(`'Undefined name'`, `fromSnapshot`). The dates, the order of a date's digits and the language Open Food Facts is
asked in follow the device. The models hold tags and values, never text, so the views are the only place the texts
are. The crash screen's detail is the cause's text, and is not translated.

**How.** The design decides:

- where the language comes from. A view is pure and cannot read it: it is a fact of the platform, read by a
  service and kept in the state. Android recreates the activity when the language changes, and the JavaScript keeps
  running;
- where the texts live, and how a view gets them;
- counts and plurals;
- `Day.format`, which reads the runtime's locale inside a view today;
- the domain's `'Undefined name'`;
- how a test tells that a language lacks a text.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.
