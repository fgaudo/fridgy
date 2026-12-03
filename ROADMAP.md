# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

These come from a review of the whole app. Each names the fact it rests on, as the code had it on 4 December 2026:
check it again before working, and where a step says "to check", the review did not.

### 1. The owner reads the seven rules

**Model and effort.** None: it is the owner's.

**Depends on** no other step, and holds none up: the steps below take the rules as decided.

**Why.** Seven rules changed on 4 December 2026, as the owner decided, in documents only: the part for what is
drawn once (`src/material/`), what "never a component, never a hook" forbids, who drives a motion, the dimensions
the app is checked on, when a tool is said to enforce a rule, what a document of `docs/` tells, and when a model
holds a boolean. They are in `AGENTS.md`, `README.md`, `src/README.md`, the `views`, `add-program` and
`android-release` skills, and two decisions of `docs/motion.md`. "Known gaps" in `AGENTS.md` lists what the code
does not keep of them yet.

**Done when** the owner has read them. The step is then removed, and the steps below are numbered again.

### 2. The tools enforce what the documents say they do

**Model and effort.** Opus 5.5, `medium`.

**Depends on** no other step. It comes before the steps that write code: they move code across the boundaries it
guards. Decided: a rule is said to be enforced only once its tool was seen to fail on a breach of it (`AGENTS.md`,
"Tooling enforces a lot"), and `src/material/` has its boundary in "Visibility" (`src/README.md`): it imports only
`libs/` and `styles.ts`, and only a `view.tsx` and the entrypoints import it, as `#material/…`. The part is made by
step 4, so its boundary is tried on scratch files, as the others are.

**Why.**

- `.oxlintrc.json` sets `typescript/no-deprecated` to `warn`, and `lint` runs oxlint without `--deny-warnings`: it
  exits 0 on a deprecated API, against "Nothing deprecated" in `AGENTS.md`.
- `biome.json` lets through what "Visibility" in `src/README.md` forbids:
  - the override of `src/libs` restricts the aliases only: `'../../domain/product.ts'` and
    `'../../infrastructure/storage/products.ts'` pass from a file of `libs/`;
  - `#styles` is restricted nowhere, and passes from `libs/`, `domain/` and `infrastructure/`;
  - the last override (`**/*.test.ts`, `**/*.test_*.ts`) replaces the options of `noRestrictedImports`: a test keeps
    `../../../**` and loses every boundary of its part (a sibling's private module, `#app/…` from the infrastructure);
  - the adapters' pattern, `**/*.*.ts`, misses a `.tsx`.
- Biome reports one info, `useLiteralKeys` in `src/libs/tea-react/view.test_support.ts`, against the typecheck's
  `noPropertyAccessFromIndexSignature`.

**Done when** `bun run lint` fails on a deprecated use and on each import above, each tried in a scratch file that is
not committed; a test file keeps the boundaries of its part, with what only tests may import; `bun run lint` reports
nothing; "Tooling enforces a lot" and "Visibility" claim what was tried, and no more, and the tools' item is gone
from "Known gaps".

### 3. The freshness of a product is decided in the domain

**Model and effort.** Opus 5.5, `high`.

**Depends on** no other step.

**Why.** The days left, as they color a disc, are told apart twice: by `expirationStatusAt` in
`src/app/children/home/children/products/clock.ts` (expired; 0 or 1 day; up to `SOON_DAYS`; more) and by `dueOf` in
`src/app/children/add-products/children/fridge/program.ts` (`days <= 1`, `days <= Product.SOON_DAYS`).
`docs/freshness.md` says the second follows the first: a copy changed on its own would be a bug, which `AGENTS.md`
moves up to the domain. `Product.expirationStatus` answers with an object told apart by a boolean (`hasExpired`),
against "Unions with `Data.TaggedEnum`".

**How.** `src/domain/product.ts` gives the status as a `Data.TaggedEnum`, with the cases of the table of
`docs/freshness.md` that both programs read. Each program keeps what only its screen tells apart (yesterday, today
and tomorrow, which Home words).

**Done when** the two thresholds (one day, `SOON_DAYS`) are read in one place; the domain's tests hold the properties
of the classification; `docs/freshness.md` names where it is decided.

### 4. Material's components are drawn in one place

**Model and effort.** Opus 5.5, `high`: no page may look different after it.

**Depends on** step 3, for the cases of the product's disc, and on step 2, which guards the part's boundary. The
part is decided (`AGENTS.md`, "Shared things move up"; the `views` skill, "What is drawn once"): `src/material/`,
functions that take what they draw and its handlers, and know no model. `src/styles.ts` keeps the tokens. This step
makes the part, and its alias, `#material/*`, in the `imports` of `package.json`.

**To decide here.** The part imports `libs/` and `styles.ts` only. The product's disc is colored by the domain's
status: either the view gives the disc the colors of its case, which `src/styles.ts` names once for both views, or
the disc takes the status, and then `src/material/` imports the domain, which "Visibility" and `biome.json` are to
say.

**Why.** The `views` skill writes a look that Material or the app fixes once. These are written in each view, and
some have drifted:

- the icon button's style, five times (the views of `home`, `products`, `add-products`, `edit-product`, `about`);
- the small top app bar, four times, its title 64dp from the edge in Home's selection bar, 60dp in `add-products`
  and `edit-product`, 56dp in `about`;
- the snackbar's container, text and motion, three times (`products`, `add-products`, `edit-product`): only where it
  stands is each page's own;
- the outlined text field, and the dock with its 56dp buttons, twice (`add-products`, `edit-product`); the crash
  screen draws the button a third time, and the empty state's disc a second (`products`);
- `bottomEdge` and `otherEdges`, twice;
- the product's disc, its size, its type and its colors by status, twice (`products`, `fridge`, whose comments call
  it Home's).

**Done when** each is written once, and every view draws it from there; the bar's title has one inset, checked against
Compose's `TopAppBar`; every program's tests pass unchanged; on the emulator's reference screen, in both themes, no
page looks different but for that title; the item on `src/material/` is gone from "Known gaps", and the map of
`src/README.md` no longer says "Not there yet".

### 5. The colors of the days left

**Model and effort.** Opus 5.5, `medium`.

**Depends on** step 4: the disc's colors are then named in one place. The owner is asked first: the hue of "expiring
soon", and what the app does about Android's dynamic color, which no document mentions.

**Why.**

- `scripts/palette.ts` gives `expiring_soon` the source's own hex: in the light scheme `md_expiring_soon` and
  `md_primary` are both `#894c00`, and their containers both orange (`#ffa854`, `#fc9000`). Home's FAB and "Add"
  still have the hue of a product expiring soon, which `docs/freshness.md` says the custom colors ended.
- In the dark scheme the most urgent disc is the dimmest: `errorContainer` (`#9d1c07`) is 2.40:1 on the surface
  (`#180b00`), while the containers of `fresh` and `expiringSoon` stay light. Its ring's arc, `error` on the track's
  `secondaryContainer`, is 2.39:1, under the 3:1 of a graphic.

**Done when** the palette is generated anew (`bun run update-palette`); in both schemes the disc due now is no dimmer
than the others, and each arc is 3:1 at least on its track, computed from the generated resources; the table of
`docs/freshness.md` and the `views` skill say the colors, and the skill what the app does about dynamic color; seen on
the emulator in both themes.

### 6. The views keep the rules of their own skill

**Model and effort.** Opus 5.5, `medium`.

**Depends on** step 4.

**Why.**

- Home's bar has `height: 64` and holds a title and a subtitle that grow with the font: 88dp of text at 200%. A box
  that holds text has a minimum height.
- `src/app/children/home/view.tsx` writes three curves as numbers. Two are tokens of `src/libs/material/easing.ts`
  (`legacyAccelerate`, `standardDecelerate`); the third is the title's of Compose's top app bar, to be named there
  with its source.
- "At most 480dp wide, centered" holds for the name, the dock and the keypad only: not for Home's list, About's
  content, the date's cluster (`room` in `add-products` and `edit-product`) and the snackbars.
- `overScrollMode='never'` on Home's and About's lists, with no reason written: removed, or its reason goes to
  `docs/motion.md`.
- `HeldShown` in `add-products` gives three booleans (`hasName`, `canScan`, `canAdd`) that the view turns back into
  `Held | Off`: `makeModel` gives the control, as the date's model does. Decided: a boolean the view turns back
  into cases is a tag (the `views` skill, "The model decides, the view draws"); `isSelected` and `isAtTop` stand.
- The bars of `add-products` and `edit-product` never take `surfaceContainer` when their column scrolls under them,
  as the skill asks of every top app bar.

**Done when** each holds, or the skill says why it does not; seen on the reference screen at 200%, and on a screen
wider than a phone; the views' item is gone from "Known gaps".

### 7. The text field's focus, and the colors of a selection

**Model and effort.** Opus 5.5, `medium`.

**Depends on** step 4. The owner is asked first: how the field shows its focus. Material's outlined field has a 2dp
outline and a label in `primary` when focused, and the platform keeps the focus without drawing it. Either the page
holds it (the field's focus and blur fill messages of the model), or a widget of `src/material/` keeps it as React
Native's own widgets keep theirs, which the `views` skill allows ("What is drawn once") and the review recommends,
or it is a deviation the `views` skill states.

**Why.** The field looks the same with and without the keyboard's focus. `AppTheme` sets no `colorAccent` nor
`colorControlActivated`, so the handles and the highlight of a selection are AppCompat's default, not the theme's (to
check on a phone). To check too: the field's text runs up to its trailing icon (`paddingRight: 40`).

**Done when** the owner's choice is drawn and written in the `views` skill; the selection's colors are the theme's, in
both schemes, on a phone.

### 8. What TalkBack can reach

**Model and effort.** Opus 5.5, `medium`.

**Depends on** step 4. Every item is tried with TalkBack, on the emulator or a phone.

**Why.**

- The backspace says "Hold to clear" and declares the action `activate` alone
  (`src/app/programs/expiration/view.tsx`): the clearing cannot be asked for.
- A product's row has no role, and declares no action for the long press that selects it (`item` in Products'
  view).
- With Home's menu open, the bar, the list and the FAB stay in the accessibility tree. `add-products` hides its page
  under the scanner (`no-hide-descendants`).
- The links in a line of text are under 48dp: the attribution in `add-products`, the rows of About that hold two
  links, a card's repository.
- To check: whether a snackbar is announced (each is a new view that carries its own live region); whether a page
  that opens is; whether "Name" is read twice, as the label and as the field's `accessibilityLabel`.

**Done when** each is reached and heard with TalkBack, and the `views` skill says how a view declares them; the
`android-release` skill names TalkBack in "What the app is checked on", with its pass, and "Known gaps" no longer
lists a screen reader.

## Any time

None of these holds the steps above up. One that waits for a step says so.

- **The Android project built on every push.** Opus 5.5, `medium`. CI makes Metro's bundle and Hermes' bytecode,
  and never runs Gradle: the Kotlin of the app's native modules
  (`android/app/src/main/java/net/gaudo/fridgy/barcodecamera/` and `longpress/`), the codegen, the autolinking and `build.gradle`
  are compiled for the first time by hand, before a release. A job of its own in `.github/workflows/checks.yml`,
  beside the checks, which stay fast: `./gradlew assembleDebug -PreactNativeArchitectures=x86_64`, with Gradle's
  cache and its own timeout. Done when the job is green on a push, which is the owner's to make or to allow, and
  the layers of `docs/testing.md` and the `android-release` skill say what CI builds.

- **CI checks what is generated, and both bundles.** Opus 5.5, `medium`. Nothing checks that the palette's files are
  the ones `scripts/palette.ts` makes (`bun run update-palette`, then `git diff --exit-code` on
  `src/palette.generated.ts` and the two `palette.generated.xml`), and only `native.tsx` is bundled:
  `src/entrypoints/storage-check.tsx` is not. Done when both are steps of `.github/workflows/checks.yml`, green on a
  push, which is the owner's to make or to allow.

- **The privacy policy says everything that leaves the phone.** Opus 5.5, `medium`. A lookup asks for
  `product_name_<language>` (`src/infrastructure/open-food-facts/open-food-facts.ts`), which tells Open Food Facts
  the device's language: `PRIVACY.md` and the README's "Privacy" name the barcode and the IP address only. The
  manifest declares `VIBRATE`, which the policy's "Permissions" leaves out. Done when the owner has read the new
  text, which the store listing links to.

- **The documents say what the code does.** Opus 5.5, `medium`. Each claim is checked against the code again, then
  corrected or removed:
  - `README.md`: the status ("in the middle of its move"); "How the code is organized", which gives each program a
    layer and services of its own and says that two programs each own theirs, against `AGENTS.md` and the code; what
    the entrypoint picks (it names four, and `native.tsx` picks more); Node 22.11, where React Native asks for
    22.13; the commands' table, without `bundle` and `failing-storage`.
  - "Known gaps": the section now says what it is for (what the documents say that is not so yet, or that nothing
    has checked), and `README.md` points to it so. `docs/motion.md` and `docs/testing.md` still send to it for what
    is missing: fix them. Its two oldest items are to be read against it: one says the release ran on the emulator
    only, where the `views` skill and `docs/motion.md` record a Galaxy S21. A doubt that belongs there: the restore
    of a backup with op-sqlite's database, which the `android-release` skill has as not verified and
    `data_extraction_rules.xml` as a fact.
  - Decided: a document of `docs/` says what is, and git what was (`AGENTS.md`, "Conventions"). So the sections
    of `docs/motion.md` on what the web build did go, with every other tale of an earlier build, and a fact
    without the day it was checked gets one, or is checked.
  - `docs/motion.md` has "Remove animations" both verified and not yet seen. `docs/date-entry.md` has the date's
    result both seen and not seen on the owner's phone, and a section ("Rules that change") of changes already made.
  - `docs/edit-product.md`, `docs/open-food-facts-lookup.md` and `docs/search-products.md` open with "Written for
    the web build", and keep its snabbdom, `styles.css`, Capacitor and browser: rewritten for what is drawn now, or
    removed. `edit-product.md` has the date's child both always there and started after the first tick; the lookup's
    doc says "no headers", and the client sets `User-Agent`.
  - `AGENTS.md`: "Each implementation of a service has its own test", where the platform's adapters have none (the
    `add-service` skill has them seen on the emulator).
  - Comments: `src/app/layer.ts` lists the platform's services without `LongPress`; `babel.config.cjs` says "the
    React Native prototype"; `storage/settings.ts` and `storage/barcodes.ts` say "every adapter of the storage";
    `domain/product.ts` says only `make` and `fromSnapshot` make a product, and `edit` does.

- **The scanner outlives a recreated activity.** Opus 5.5, `high`: the cause is not confirmed. To confirm first, on
  the emulator: with the scanner open, `adb shell cmd uimode night yes`, then a change of the font size. The
  manifest's `configChanges` has neither `uiMode` nor `fontScale`, so both recreate the activity, and
  `BarcodeCameraModule` binds CameraX to the activity of `start` (`bindToLifecycle(owner, …)`, kept in
  `Bound.owner`) and outlives it. Expected: a scanner that reads nothing and says nothing, or a preview bound to a
  destroyed lifecycle, which throws on the main thread, where the crash screen catches nothing. To check with it:
  `start()` runs inside `acquireRelease`'s acquire (`barcode-camera.react-native.ts`), which cannot be interrupted
  while the permission's dialog waits. Done when a recreated activity leaves the scanner reading, or telling
  `CameraFailed`, the emulator pass of the `android-release` skill tries it, and its "What the app is checked on"
  and "Known gaps" say so; or, when it cannot be reproduced, the step is removed, with what was tried in the commit.

- **AddProducts' name has one form, and one answer with EditProduct's.** Opus 5.5, `medium`.
  `maybeName: Option<string>` has two forms for no name, `None` and `Some('')`, which `hasName`, `nameOf` and
  `Product.make` read as one: a `name: string`, as EditProduct has. And a key typed during the write is taken by
  EditProduct in `Saving` and rejected by AddProducts in `Adding`, while `docs/edit-product.md` says "as
  `add-products` does". The review's recommendation: AddProducts takes it too, since the field shows the key either
  way and a failure gives the name back as the field shows it; a success still empties it. Done when both pages
  answer the same, their docs say it once, and each program's tests list what its model withholds.

- **The date is told the day, not the instant.** Opus 5.5, `high`. AddProducts tells its `Expiration` the time of a
  clock that ticks every second (`PageChanged { maybeNow }`): the child's state, its model, with the days it offers,
  and the page are made anew every second. The child reads the day and the zone only (`Day.fromDateTime(now)`,
  `Product.canExpireOn(now)`, `canBeEditedToExpireOn(stored, now.zone)`). `PageChanged` carries those, and the
  domain's rule is asked by day. Then measure whether the page is still drawn every second, for its own `maybeNow`,
  and ask the owner whether a product's creation needs the second: EditProduct's clock ticks every 30. Done when a
  tick changes the child's state only as the day or the zone changes, which a property of its tests holds.

- **Names that say what they hold.** Sonnet 5.5, `medium`. Waits for step 3, which rewrites `clock.ts`. `Product` in
  `products/list.ts` is a stored item, valid or not, beside `Domain.Product`, and its fields already call it `item`:
  `Item`. `Fields` in `edit-product/program.ts` holds `now`, which is no field. `clock.ts` is named again for what
  step 3 leaves in it. Done when the names, the comments and the docs that cite them agree.

- **Where `digit-date-entry` belongs.** Opus 5.5, `medium`. To check first: the review did not read it.
  `src/libs/dates/digit-date-entry.ts` is said to hold the entry's state machine (`Entry`, `offered`, `choose`), and
  only `src/app/programs/expiration` uses it outside tests. `src/libs/` knows nothing of the app. Done when it is a
  module of that program, or `src/README.md` says in a line why it is generic.

- **How many products Home holds.** Opus 5.5, `medium`, on the owner's phone. Home's list is a `ScrollView` with
  every row mounted, each step of the bar's collapse draws every row, and its frames were measured with 26 products
  (`docs/motion.md`). A way to fill the storage of a device is part of the step. Done when `docs/testing.md` and the
  `android-release` skill name the number of products the app is checked with, as they name the screen, with the
  frames measured at it, and "Known gaps" no longer lists it; if they are lost under a number a fridge may hold, a
  design step is written here. The bar's fades decide nothing, so they may be a widget's of `src/material/` (the
  `views` skill, "Who drives it"), where the program's draws are what loses them.

- **A view is drawn again only when its model is a new one.** Opus 5.5, `high`. Allowed: the rule of a `view.tsx`
  does not forbid it, and the memoizing is written outside the views (the `views` skill, "Views").
  The bridge calls the root's view at every state, and each view calls its children's: a key typed in AddProducts
  computes the whole tree. A parent's `children.Home()` is the same object while the child keeps its state (the
  guide, "A child's model is kept"), so a child's view can be skipped. To decide first: whether this belongs to the
  bridge, `@fgaudo/effect-tea/react` (made in the library, released and upgraded to, never patched from here), or to
  `src/libs/tea-react`. Done when a state that changes one child draws that child alone, which a test holds, and
  `messagesSentBy` still sees every view.

- **Design: Android's predictive back, and Home under the page over it.** Fable 5.2, `high`: a design, whose steps
  are then written here. `docs/motion.md` has predictive back under "Later", and the app targets API 37. The root's
  state keeps Home always there, and its model draws one page: Home is drawn anew as a page leaves, which is why
  Home's state holds where its list rests (`rest`, the offset of `ScrollEnded`), why Home leaves late, and why two
  `LayoutAnimationConfig`s say what plays as it enters. Predictive back shows the page under during the gesture. What
  pulls the other way: the bridge draws the whole tree at every state and memoizes nothing, so a Home drawn under a
  page is computed at every key typed over it, until "A view is drawn again only when its model is a new one",
  above. Done when `docs/motion.md` holds the decisions and the facts they rely on, checked (what Android does with
  React Native's back handler at this target), and the steps are here.

- **The app on a screen 600dp wide or more.** Opus 5.5, `medium`. Waits for step 6, which bounds the content's
  width. The owner is asked first: whether the app is to be checked there, or kept from there. At target 37 Android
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
  `add-service` skill says. Done when a snackbar with an action stands for the longer of the two, tried with the
  setting on.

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
