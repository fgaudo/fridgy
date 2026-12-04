# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

These come from what Home costs by the row (`docs/motion.md`, "Home under the page over it"), and from the design
of its list ("Home's rows in a list", 4 December 2026), tried on a phone in scratch builds that were not kept.
Where a step says "to check", nothing did.

- **Home's rows in a FlashList.** Opus 5.5, `high`: code that keeps invariants, the rows' motion and the bar's
  scroll. Depends on no other step. What is built is `docs/motion.md`, "Home's rows in a list", its nine decisions;
  "The rows in a list" and the facts after it tell what a scratch build of them did, and how it was measured. In
  the code:
  - Home's view draws a `FlashList` in its `ScrollView`'s place, as About's view draws its own: the scroll's props
    as they are, `maintainVisibleContentPosition={{ disabled: true }}`, the headline as its `ListHeaderComponent`,
    and the rows' 96dp of bottom padding as its content's.
  - Products gives its rows in place of its memoized `list`: the products as the list's data, the key of one, and
    the function that draws one, in an object that is the same while Products' model is the same one. A `WeakMap`
    by the model did in the scratch build. `#libs/tea-react/tea-react.ts` has `memoized` for a view and nothing
    for a value: what keeps the object is written there, with its test. The empty state is a memoized view of its
    own, drawn by Home in a layer under the list, hidden with the list under the open menu.
  - A row keeps its `key`, and takes the list's fade as its `exiting` unless it is leaving. The rows' 480dp and
    their centering move to the row: the list is as wide as the screen, for the headline's color.
  - Home's check that a step draws Products' views again only when it changes Products' state (`viewsDrawnAgain`,
    in its `program.test.ts`) holds for the rows' object too.

  To check, which the design did not ("Not yet seen" in `docs/motion.md`): TalkBack over the rows, past those
  mounted, and over the empty state under an empty list; a list emptied while it is scrolled; the rows 480dp wide
  under a headline that reaches both edges, on the emulator 640dp wide; the list on `minSdkVersion`'s image.
  Done when the rows are the list, and each motion of "Home's rows" is seen on the emulator in a build that slows
  it, the rows under a closing row rising in step; with 200 products on a phone the opening, a tick of the clock
  and a fast fling are measured as the design's were, and are no worse (130 to 150 ms and no frame over 34 ms; 15
  to 17 ms; 0.4 to 1.7% of the frames late); the owner has felt the list's scroll on a phone; `docs/motion.md`
  tells the list as what is drawn, "Home's rows" and the design made one; `AGENTS.md`'s known gap on what Home
  costs, and the `android-release` skill's row on how many products, say what holds then.

- **The product's disc costs most of a row.** Opus 5.5, `high`: what in it costs is not known. Depends on the
  list above: with it the disc is paid as a row nears the screen, and what it costs is seen in the scroll. A fast
  fling of the list with 200 products lost 0.4 to 1.7% of its frames, and 0.3% with the rows drawn without their
  disc (`docs/motion.md`, "A fling", 4 December 2026). With every row mounted at once, as before the list, the
  JavaScript and the frame of the opening together took about 900 ms, and 440 to 480 ms without the disc: of the
  frame alone, 345 to 415 ms against 90 ("What a row costs"). To check first, by scratch builds: the ring, which
  is an SVG (`Svg` and two `Circle`s on each disc with a ring, `#material/product-disc.tsx`), and the month's name,
  which `Day.format` asks of `Intl` at every draw. Mounting every row at once tells the parts apart better than a
  fling's late frames do: git has Home's `ScrollView`. Done when a fast fling of Home with 200 products loses no
  more than 0.5% of its frames in each of three runs, or `docs/motion.md` says what keeps it from that; the disc
  looks as `docs/freshness.md` tells it, on the reference and at 200%; `docs/motion.md` has the new figures.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

- **The FAB stays extended during a swipe.** Opus 5.5, `high`: the cause is not known. Depends on no other step.
  The owner saw it on a phone on 4 December 2026: at times the FAB keeps its label while the list is swiped, he
  thinks when the swipe starts just before the FAB has grown back. `adb`'s gestures did not show it, the same day,
  at the real speed and with every token ×10: a drag after a fling, a drag as the FAB began to grow back and as it
  ended, a finger that caught a fling and moved by jumps. Each time the FAB lost its label. To check first, with
  the owner's finger and the three events logged: whether `onMomentumScrollEnd` of one touch comes during the drag
  of the next, whose `onScrollBeginDrag` sends nothing while the state says the list scrolls (`maybeStartScroll`
  in Home's model); and whether the model says `Icon` while the FAB is drawn extended, its label's entering
  animation cut by its exiting one. Done when the FAB is the icon alone for the whole of every drag, by a test of
  Home's program if the events' order is the cause, and seen on a phone; `docs/motion.md` ("Home's top app bar and
  its FAB", decision 7) tells what holds; "Known gaps" no longer lists it.

- **Design: Android's predictive back.** Fable 5.2, `high`: a design, whose steps are then written here. Depends on
  no other step: the gesture shows the page under, and Home is there under every page, which the root's model draws
  with it. `docs/motion.md` has predictive back under "Later", and the app targets API 37.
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
