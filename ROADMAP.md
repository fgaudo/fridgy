# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

These come from the design of Home under the page over it (`docs/motion.md`, 4 December 2026), which measured
what they rest on. Where a step says "to check", nothing did.

- **A view is drawn again only when its model is a new one.** Opus 5.5, `high`. Depends on no other step, and the
  next one waits for it. Allowed: the rule of a `view.tsx` does not forbid it, and the memoizing is written outside
  the views (the `views` skill, "Views"). The bridge calls the root's view at every state, and each view calls its
  children's: a key typed in AddProducts computes the whole tree. A parent's `children.Home()` is the same object
  while the child keeps its state (the guide, "A child's model is kept"), so a child's view can be skipped. To
  decide first: whether this belongs to the bridge, `@fgaudo/effect-tea/react` (made in the library, released and
  upgraded to, never patched from here), or to `src/libs/tea-react`. In Home the rows are Products' piece
  (`Products.list`): skipped while Products' model is the same, a state of Home's own (a step of the bar, the
  menu, the FAB) draws no row. A draw of Home takes 130 to 190 ms of JavaScript with 200 products, and a drag
  across the headline draws 4 of the fade's twenty steps, 16 with 26 products (`docs/motion.md`, "A draw of Home",
  measured on 4 December 2026; how the JavaScript is timed is in `docs/testing.md`, "Many products"). Done when a
  state that changes one child draws that child alone, which a test holds, `messagesSentBy` still sees every view,
  and on a phone with 200 products that drag draws the steps it draws with 26.

- **Home stays mounted under the page over it.** Opus 5.5, `high`: the root's model and view change, and so does
  what Home's view and state relied on, being drawn anew. Depends on the step above: without it a Home under a
  page is drawn at every key typed over it, 140 to 160 ms with 200 products. The design is `docs/motion.md`, "Home
  under the page over it", decisions 1 to 3, with what a scratch build measured ("Home kept mounted").
  - The root's model holds Home's always, and the page over it when there is one; its view draws Home's layer
    always (the `add-program` skill, for how the root declares its pages).
  - Under a page, Home's layer is `no-hide-descendants`. To check with TalkBack, under each page: nothing of Home
    is reached. To check: a tap on a page, where a row of Home lies under it, does nothing.
  - What goes, with a Home that neither enters nor leaves: its fade in the root's `motions`, and the reasons
    written for it. To check, each on a phone: Home's snackbar under a page that opens and leaves (the root's
    `LayoutAnimationConfig`), and a product added in AddProducts opening its place as AddProducts sinks (the rows'
    own `LayoutAnimationConfig`; "Not yet seen" in `docs/motion.md`).
  - `rest` and the list's `contentOffset` were for a Home drawn anew at every return. It is drawn anew only when
    the activity is recreated, as a change of the theme does. To check: whether the list then starts at its top
    under a bar still collapsed. They stay only if it does.
  - To check first: which messages draw Home twice as it is shown again (its subscriptions start over: the list's
    changes, the clock, the long press's delay), each 125 to 160 ms of JavaScript with 200 products, and what
    made the frame of 100 to 115 ms seen with one of them. A message that changes nothing keeps the very same
    state, as Home's layout messages do.
  - Done when, on a phone with 200 products, a page leaving takes under 5 ms of JavaScript and no frame over
    32 ms before it sinks, and a key typed over Home costs what it does today (13 to 15 ms); `docs/motion.md`
    tells the pages as they are drawn, with no section of a design to come; "Known gaps" no longer lists the
    standstill.

- **Design: Home's rows in a list that mounts what is near the screen.** Fable 5.2, `high`: a design, whose steps
  are then written here. Depends on the step above: the list then has to be drawn from where it rests only when
  the activity is recreated. `docs/motion.md`, "Home under the page over it", decision 4. What stays wrong after
  Home is kept mounted: the app's opening (0.9 s of JavaScript and frame with 200 products) and each draw of
  Home whose list changed (a row selected, the clock's tick, a product deleted) cost by the row. In a scratch
  build of 4 December 2026, with FlashList 2.3.3, which About uses, the rows as they are and no motion looked at,
  the opening took 91 to 95 ms of JavaScript and no frame over 31 ms, and a draw of Home 15 ms ("The rows in a
  FlashList"). To decide, each tried on a phone:
  - the rows' motion ("Home's rows"): a row arriving, a row leaving, the rows that stay. FlashList places its cells
    itself, at an absolute `top`, and gives a cell to another row as it scrolls. It asks to be told before a render
    that animates the layout (`prepareForLayoutAnimationRender()`, on its ref): a call no view can make, so a
    widget of `src/material/` (the `views` skill, "What is drawn once"). `CellRendererComponent` gives the cell's
    own view, which Reanimated's `layout` would need. What of the motion is kept, and with the owner what is not;
  - the list and the empty state as layers, the list fading over the empty state;
  - the headline as the list's header, the snap, and the bar's collapse under a content size that the list
    estimates until its rows are measured (`maintainVisibleContentPosition` is on by default);
  - the selection's color, a CSS transition, on a cell given to another row;
  - where the list rests, when the activity is recreated;
  - the frames of a fling, as About's list was measured, with a row as costly as Home's;
  - TalkBack on the rows, and what `messagesSentBy` sees of a list's rows.

  Done when `docs/motion.md` holds the decisions and the facts they rely on, checked, and the steps are here; or
  says why the rows stay as they are, and "Known gaps" then says up to how many products the app is checked.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

- **The product's disc costs half a row.** Opus 5.5, `high`: what in it costs is not known. Depends on no other
  step. With 200 products, the JavaScript and the frame of the opening together take about 900 ms, and 440 to
  480 ms with the rows drawn without their disc (`docs/motion.md`, "What a row costs", measured on 4 December
  2026): of the frame alone, 345 to 415 ms against 90. To check first, by the same scratch builds: the ring, which
  is an SVG (`Svg` and two `Circle`s on each disc with a ring, `#material/product-disc.tsx`), and the month's name,
  which `Day.format` asks of `Intl` at every draw; the views' own functions take 40 to 65 ms of a draw of 200
  rows, drawn with their disc or not. Done when the opening with 200 products takes under 650 ms, or
  `docs/motion.md` says what keeps it from that; the disc looks as `docs/freshness.md` tells it, on the reference
  and at 200%; `docs/motion.md` has the new figures.

- **Design: Android's predictive back.** Fable 5.2, `high`: a design, whose steps are then written here. Depends on
  "Home stays mounted under the page over it", above: the gesture shows the page under, which is then there, and
  the root's model then draws both. `docs/motion.md` has predictive back under "Later", and the app targets API 37.
  Done when `docs/motion.md` holds the decisions and the facts they rely on, checked (what Android does with
  React Native's back handler at this target), and the steps are here.

- **The app on a screen 600dp wide or more.** Opus 5.5, `medium`. Depends on no other step: every page's content is
  at most 480dp wide, centered, as seen on the emulator 640dp wide on 4 December 2026. The owner is asked first: whether the app is to be checked there, or kept from there. At target 37 Android
  ignores `screenOrientation="portrait"`, `resizeableActivity` and the aspect ratios on a screen whose smallest width
  is 600dp or more, with no opt-out (the `android-release` skill, "Supported screen sizes"; read in Android's
  documents on 4 December 2026, not tried): on a tablet or an unfolded phone the app fills the display, turns with
  it, and is resized in a window, and no page was ever seen so. The manifest's `configChanges` holds `orientation`
  and `screenSize`, so a turn recreates nothing and lays the pages out again. To try first, on the target's image
  of a tablet and of a foldable: each page upright and turned, a turn with the keyboard up, with the scanner open and
  with the fridge playing, and a window narrower than 320dp. To check: whether the Play Console can keep an app from
  tablets and foldables, and what Android does for a device older than 16. Done when the `android-release` skill
  names the screen the app is checked on beyond a phone, with its pass, or says how the app is kept from it, and
  "Known gaps" no longer lists it.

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
