# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Every step ends with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with
the documents that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

Asked for by the owner on 26 December 2026, after the app was read against the guide of effect-tea 0.14. Steps 1 and 2
right two rules of the guide that the app breaks; steps 3 and 4 follow advice of it. No user is known to have met a
fault, and none holds a release up.

### 1. A late press of the back button, ignored

**Model and effort.** Opus 5.6, `medium`: one line of the program, and a check the root lacks.

**Depends on** no other step.

**Why.** The root answers `BackPressed` with a defect when nothing takes it (`src/app/program.ts`), on the ground that
its view model gives the press only while something does. The guide says that the view model never makes that promise
("Rejections and defects", "What the view draws never rules a message out"), and so do `AGENTS.md` and the `add-program`
skill. Two presses sent from one view model end the run: the second finds the menu closed, or the page left. On the
phone the binding reads the current state at each press (`src/infrastructure/back-button`), so it is not known to
happen. The root is the only program whose view model no test holds against its `update`, which is how it went unseen.

**How.**

- The root rejects the press, as the library's own example does (`examples/react-native/notes.ts`). Home's `external`
  keeps its defect: the root reads Home's `output` and tells Home in the same step, which the guide allows ("What
  'cannot arrive' rests on").
- The root gets generators of its whole state, from those of its pages, and the two checks the pages have: that the view
  model is data (`fc.clone`), and `dispatchViolations`, whose `held` is `back` alone, since each page's test checks the
  page's messages, and whose candidate is `BackPressed`.
- Tried on 26 December 2026, with the rejection in place, the second check asks for two exemptions and no other. The
  press is `inert` where it is held: while a product is added, saved or deleted. It is `repeatable` under the scanner,
  which the first press closes, and whose page the second leaves.
- Home under a page is drawn as one that takes no press. One with a selection there is the known gap of `AGENTS.md`, and
  a second press would clear it.
- The root's test "a press while nothing takes it is a defect" becomes a rejection, asserted as `Tea.reject` itself. The
  program that `back-button.test.ts` binds rejects the press too, as the one to copy.

**Done when** the new check passes with those two exemptions alone, and fails with the defect put back, or with either
exemption taken out.

### 2. A name locked, whatever is typed

**Model and effort.** Opus 5.6, `medium`: one condition on two pages, and a look at the emulator.

**Depends on** no other step.

**Why.** While a product is saved or added, and under the scanner, the name's field is drawn locked and `update` still
takes what is typed. The guide has the lock reject it ("What an element gives", "A lock is a case of the state"), on
React Native too ("Bridges", "What both do"). The reason given, that the field holds its own text and shows the key, was
true of the uncontrolled field of November: since `604751c7` React Native writes the view model's text back. A key kept
so is shown during the write, and is not in what is written.

**How.**

- `NameTyped` is taken in `Editing` alone, on both pages. A write that fails gives back the name it was writing, and a
  scanner closed without a code the name it opened on.
- The tests lose their exemption for it (`withheld`), and the names and comments that tell of a key kept change with
  them.
- The guard "the traces hold a category found, past an edit of the name" (`add-products/program.test.ts`) counts on
  chance, and has been seen to fail. Fewer keys taken make its case rarer, about one failure in a hundred runs: it draws
  more traces, or starts them from a lookup.
- `docs/edit-product.md` ("A key typed in the frame before a write is kept") and `docs/add-products.md` ("The name", in
  "The program") say that the lock rejects it, and why. So do the comments of `edit-product/program.ts`, `name.ts` and
  `submission.ts`.
- That `update` rejects the key is the tests' to show. The emulator shows that React Native gives the field its text
  back, whether or not the key reaches `update`. A failing write alone ends too soon for it: in a scratch build, never
  committed, the write waits two seconds and then fails, the JavaScript is kept busy for a second right after the
  message that locks the page, and the field's own `onChange` is logged. A key sent by `adb` in that second lands on a
  field not yet drawn locked. Without its line in the log, it did not land, and the run proves nothing.

**Done when** no test withholds `NameTyped` for a lock; and on both pages, with the key's line in the log, the field
shows the name that the write carried, during the write and after its failure.

### 3. States that cannot be, impossible to write

**Model and effort.** Opus 5.6, `high`: the invariants of three states.

**Depends on** step 2, after which a name changes only in `Editing`. Its three parts stand each on its own: it may be
cut between them.

**Why.** The guide advises one union for each concern, each case holding only what exists in it ("Structuring a
program", "State and messages"), and the `add-program` skill asks for it. Three states hold fields whose combinations
are kept right by hand, by `update` and again by the generators of the tests. The search, parked, will add to Home's.

**How.** No type of a view model changes, nor what the user sees, but for a time of Home's that is at times fresher.

- **Home.** `maybeNow` stands beside the list, and is known exactly while a listed product expires: a list that expires
  with no time is a defect of `makeViewModel`. The time goes into `Loaded { items, now }`: when the list was read, then
  the clock's last tick. A list that changed takes the later of the time it was read at and the time kept: the time kept
  may be days old, since the clock still runs only while a listed product expires, and the clock may have ticked since
  the list was read. The test "the time is kept while a product expires, …" is rewritten to say so. The `Option`,
  `Clock.listChanged` and the defect go. A list sent again as it was keeps the very same state, its time included, so
  that Home is not drawn again as a page over it is left: the items are compared, not the time read with them.
- **AddProducts.** `name`, `lookup` and `maybeCategory` are three fields of every phase, emptied together in four places
  and in the generators. They become one union: no name, with the lookup's answer when it found none (`NotFound`,
  `Failed`); or a name, with the category the lookup gave and, until the name is changed, the product's page. Only
  `Editing`, `Scanning` and `Adding` hold it: `LookingUp` and `Acknowledging` have no name. What each message does to
  the three stays as it is: the same name typed again changes nothing, one changed loses the page and keeps the
  category, one emptied loses both.
- **AddProducts' close button** takes a press by a condition written once in `update` and once, as its opposite, in
  `makeViewModel`. One function answers both.
- **EditProduct.** `Saving` loses its `product`, which nothing reads: the command carries it.
- `docs/add-products.md` ("The program") and `docs/open-food-facts-lookup.md` ("The invariant") say what the state is.

**Done when** `maybeNow` and the defect of a list at no known time are gone from Home; no generator corrects a name, an
answer or a category to match another field; `update` and `makeViewModel` ask one function whether AddProducts' close
button takes; `EditProduct`'s `Saving` holds no product; the types of the three view models are unchanged; and the
root's tests pass as they are.

### 4. What the tests leave out

**Model and effort.** Opus 5.6, `medium`: tests alone, on patterns the code and the library have.

**Depends on** no other step, and comes last: steps 2 and 3 change the same tests.

**Why.** The camera's failure becomes `CameraFailed` in the scanner's subscription, and no test runs it: the tests of
the page send the message by hand. The candidates given to `dispatchViolations` are arrays, so a new message left out of
one is not missed by the compiler (the guide, "Testing", "Keep the candidates in a record that the compiler checks").

**How.**

- `program.listen('scanner')` runs over a `BarcodeCamera` whose `barcodes` send a code and then fail: it sends `Scanned`
  and ends with `CameraFailed`, as the tests beside it do for `camera-check` and the lookup.
- Home, AddProducts, EditProduct and the date list their candidates one tag of `Message` at a time, in a record checked
  with `satisfies`, as `examples/timer/timer.test.ts` does. A tag that no control sends has an empty list, which says
  so. AddProducts' `LinkPressed` is accepted in every state, whatever its link: its candidate is the link shown, if any,
  and a comment says why. About, of three messages, keeps its array.

**Done when** the scanner's new test fails with the failure's message changed in `scanner.ts`; and a message added to
one of the four programs, in a scratch edit, does not compile until its test lists it.

## Any time

None of these holds a step of the list above up. One that waits for something says so.

### Reanimated, once two of its faults are fixed

**Model and effort.** Opus 5.6, `medium`: an upgrade of a native module, checked on the emulator.

**Depends on** a release of Reanimated that fixes both
[#12021](https://github.com/software-mansion/react-native-reanimated/issues/12021) and
[#12053](https://github.com/software-mansion/react-native-reanimated/issues/12053). On 26 December 2026 their fixes
were proposed and not merged (its pull requests 12051 and 12055), and 4.9.0, the latest release, had neither.

**Why.** A view that enters could stay unseen, or partly transparent (`AGENTS.md`, "Known gaps").

**How.**

- Its changelog is read first, and its peers: 4.8 asks for `react-native-worklets` 0.14, and 4.9 for 0.15.
- With "Remove animations" on, in the `dev` build, whose slower JavaScript shows such a fault best: ten products whose
  add fails, and the scanner opened ten times with the keyboard up. `bun run failing-storage` edits the debug build's
  database alone: the triggers it makes are copied into the `dev` build's, through `run-as net.gaudo.fridgy.dev`.
- With the animations on: every entrance, and a release started on both Android versions (the `android-release` skill,
  "The emulator").

**Done when** the version is one that holds both fixes, the checks above show every view whole, and the known gap in
`AGENTS.md` is gone.

## Parked

Set aside by the owner, for now, each on the day it says. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

### Design: a notice before a product expires

Set aside on 26 December 2026.

**Model and effort.** Opus 5.6, `xhigh`: a design, whose steps are then written here, each with its own model.

**Depends on** no other step.

**Why.** The app knows what expires, and says it only to who opens it.

**How.** The design decides:

- what is told and when: one notice a day for all that is due, or one for each product; at what hour; how many days
  before; whether the user can choose, and where;
- who plans it. The rules of the days are the domain's, in TypeScript, and a notice comes while the app is closed. The
  likely shape is a service that is given the next days' notices whenever the products change, and an adapter that hands
  them to Android. The list is heard only while Home is shown, so another listener is needed, the root's;
- what makes a plan old: a product added, edited or deleted, a day gone by, another zone, the phone restarted, the app
  updated;
- what Android asks and allows: the permission to notify, asked for at a moment that makes sense, and refused; alarms or
  scheduled work, and how late each may come. To be checked, on the lowest Android and on the target;
- what a tap on a notice opens, and that the texts are English until the app speaks the user's language.

**Done when** `docs/notices.md` holds the decisions and the facts they rely on, checked; the steps that build it are
written here; the owner has read it.

### Search in Home's list

**Model and effort.** Opus 5.6, `high`: a design to be turned into steps, each with its own model.

Designed in `docs/search-products.md`, and on no list until 26 December 2026. Nothing of it is built. It waits for the
owner to take it up; its steps are then written from the design, whose facts are checked again.

**Depends on** no other step.

### Design: Home's medium top app bar

Set aside on 8 December 2026. A design written that day, with no snap, was dropped by the owner, who will have it
made anew: it is in git, at `e3bc0019`, with what a scratch build showed on the emulator, and binds nothing.

The owner asked on 6 December 2026 for Home's medium top app bar, taken from Home that day, to come back, with what
the scroll tells kept beside the scroll view, never in a program: Home's program still knows nothing of the scroll.
`scrolledUnder` (`src/material/top-app-bar.tsx`) and `fabOverScroll` (`src/material/fab.tsx`) are the pattern: a
widget of `src/material/` that keeps a fact of the scroll view, mounted and dropped with it, so that an activity
recreated, which mounts the scroll view anew at its top with no scroll event, starts the fact at the top
(`docs/motion.md`, "A top app bar over what scrolls"). It rights a copy that outlives its scroll view, and nothing
else: an event the scroll view sends late or never is as wrong in a widget as in a program. Facts of the scroll
view, seen on a Galaxy S21:

- a list that gets shorter than the screen sends a scroll event at offset 0 (6 December 2026);
- React Native guesses the end of a fling (`onMomentumScrollEnd`) 75 to 200 ms after the list has stopped;
- React Native 0.88 sends no end of a drag that Android cancels (`ACTION_CANCEL`, as when the app leaves under the
  finger); 0.89 fixes it (react/react-native#59286);
- React Native's `snapToOffsets` stopped a fling from Home's top at the last offset, the headline's end.

The code taken out is in the parent of `1ad1123e` ("Take Home's scroll out of its program"): the medium bar in
`src/app/children/home/view.tsx` and `program.ts`, and its design in `docs/motion.md`.

**Model and effort.** Opus 5.6, `xhigh`: a design whose constraints pull apart, whose steps are then written here,
each with its own model.

**Depends on** no other step. The FAB's widget (`fabOverScroll`, `src/material/fab.tsx`) is apart from the bar's
(`scrolledUnder`): Home's list calls both handlers from its `onScroll`, and nests the FAB's widget in the bar's
content. A collapse kept by a widget joins them there, or takes `scrolledUnder`'s place on Home.

**Why.** Material's medium top app bar, 112dp, holds the title on a row of its own under the icons, and collapses
to the small bar as the list scrolls under it. Home drew it until 6 December 2026: the headline was the list's
header, and the program kept the collapse, three measures of the layout, and a snap that left the bar open or
closed at a fling's end. The snap waited for a fling's end, which React Native guesses late, and its
`snapToOffsets` stopped a fling at the headline.

**How.** The design decides:

- the collapse as a function of the offset alone, drawn where the scroll is (Reanimated on the UI thread, or a
  widget's state), with no program: the old one's curves (the headline fading by half the collapse, the small
  title late, the container's color early) were Compose's medium bar's;
- where the headline is, in the list's header (FlashList, recycled rows) or over the list, and what that does to
  the first fling from the top, to a list shorter than the screen and to the empty state;
- whether it snaps. Without one the bar stays where the list stops, its headline cut; a snap needs something that
  tells a fling's end on time;
- what a screen reader reads: one title, a heading;
- a font of 200% on the reference screen, where 112dp grows with the text.

**Done when** `docs/motion.md` holds the design and the facts it relies on, checked; the steps that draw it are
written here; the owner has read it.

### Design: the app in the user's language

Set aside on 2 December 2026.

**Model and effort.** Opus 5.6, `xhigh`: a design, whose steps are then written here, each with its own model.

**Depends on** no other step. The owner is asked first: which languages.

**Why.** The texts are English, literals in the views (about 65), in the crash screen, and one in the domain
(`'Undefined name'`, `fromSnapshot`). The order of a date's digits and the language Open Food Facts is
asked in follow the device. The view models hold tags and values, never text, so the views are the only place the texts
are. The crash screen's detail is the cause's text, and is not translated.

**How.** The design decides:

- where the language comes from. A view is pure and cannot read it: it is a fact of the platform, read by a
  service and kept in the state. Android recreates the activity when the language changes, and the JavaScript keeps
  running;
- where the texts live, and how a view gets them;
- counts and plurals;
- `Day.format`, which writes in English whatever the device's language (the owner chose it on 5 December 2026,
  and it keeps one formatter for each set of options, which a language read at run time could not);
- the domain's `'Undefined name'`;
- how a test tells that a language lacks a text;
- the direction of the layout, for a right-to-left language: the manifest turns the mirroring off (`supportsRtl`),
  since the texts are English and it mirrored the date's keypad to 3 2 1. A language read from the right takes it back,
  with the keypad kept in its order.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.
