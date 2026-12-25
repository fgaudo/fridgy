# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Every step ends with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with
the documents that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The six steps below fix what the hunt of 25 December 2026 found ([the report](docs/reports/2026-12-25-hunt.md), its
tests in [the patch](docs/reports/2026-12-25-hunt.patch)). **They wait for the owner's yes.** The order is what a user
meets first. No step needs another, but most of them edit the same files: one at a time, never in parallel. Each moves
the report's tests of its bugs beside the tests of their modules, under names of their own, or drops them where it says
so, and takes its bugs out of the report. The step that leaves the report with no bug deletes it, with its patch.

### Let a write that the storage refuses fail, and never crash

It fixes data-1.

**Model and effort.** Opus 5.6, `high`: the transaction's invariant.

**Depends on** no other step.

**Why.** On a full storage SQLite may end the transaction by itself. Effect then sends a `ROLLBACK` that finds none,
and makes its failure a defect. SQLite's documentation says that this `ROLLBACK` fails and does no harm ("Transaction",
3).

**How.**

- Effect goes to 4.2.2 (`effect`, `@effect/sql-sqlite-wasm`, `@effect/platform-bun`), where `SqlClient.make` takes
  `rollback` as a function. `sqlite.op-sqlite.ts` gives it the `onCommitFailure` that `makeSqliteAcquirers` returns: a
  `ROLLBACK` that finds no transaction is done, and any other failure still stops the connection. Tried in a copy, on
  the report's stand-in for op-sqlite: a typed failure with it, a defect without; the 534 tests pass on 4.2.2. Should
  4.2.2 not be taken, `executeUnprepared` does the same for the text `ROLLBACK`, seen to work on op-sqlite.
- `@effect/sql-sqlite-react-native` goes: of it the app uses the migrator alone, one line on `effect/sql/Migrator`.
  The client's header comment names it, and `bun run update-licenses` writes the list that CI compares.
- The check is a step of `check.ts`, which `bun test` runs on wa-sqlite and `bun run storage-check` on op-sqlite. With
  `PRAGMA max_page_count` at the pages there are, 400 products are given a date one by one until one is refused: after
  206 on wa-sqlite, and none refused fails the check. The refusal is a `ProductsWriteError`, the list still reads, and
  with the limit lifted a write goes through. Only such an edit shows the bug: a refused insert undoes its statement
  alone. Both runners hide the `SqlClient` that the pragma needs (`Layer.provide`), and give it with `provideMerge`.
  The report's test on the stand-in is dropped.
- Beside it, `scripts/cli.ts` copies and removes `fridgy.sqlite-journal`, not the files of a WAL, which the app does
  not use, and its comments say so. The comment of `ProductsReadError` says what Home does, and a test asks for: the
  list gives way to "Could not load the products".

**Done when** `bun run storage-check` passes on the emulator, and fails with the `rollback` taken out; with `/data`
full (a file of the free space in `/data/local/tmp`, removed after), a deletion on Home says "Couldn't delete the
products", and the app, closed, opens again.

### Keep a page clear of the keyboard in a widget, from the window's own inset

It fixes platform-1 and platform-2.

**Model and effort.** Opus 5.6, `high`: a native view, and a state taken out of two programs.

**Depends on** no other step.

**Why.** Each page keeps a copy of how far the keyboard covers it, made of the events of
`react-native-keyboard-controller`, and nothing corrects a copy that missed one. With the theme changed while the
keyboard is up, in front or away, the library sends no event at all (emulator, API 37, 25 December 2026): Android makes
the activity again, and the library's new view tells only what changes after it. Its latest release, 1.25.1, reads the
same there. So hearing its "Did" events too cures nothing. `docs/search-products.md` plans a third copy.

**How.**

- A native view of the app, `KeyboardInsets`, its spec in `src/material/`, reads the window's inset of the keyboard
  before each draw (`OnPreDrawListener`, `getRootWindowInsets`), as the safe area's provider reads the bars, and tells
  it when it is not the one it told last. A view made anew tells the one it finds. Android gives the insets of the end
  of the keyboard's motion before it starts (`WindowInsetsAnimation.Callback`): it is where the keyboard is going, as
  now.
- `src/material/keyboard-frame.tsx` holds the provider, which the entrypoint mounts in place of `KeyboardProvider`, and
  `keyboardFrame` reads it: a widget that keeps what a widget of the platform keeps. The provider starts at 0, and
  keeps nothing back until the first inset: Android closes the keyboard as it makes the activity again.
- `keyboardInset`, `KeyboardMoved` and the subscription `keyboard` leave both pages, and `insets` and `insetsAs` leave
  the `Keyboard` service, which keeps `dismiss`, on React Native's `Keyboard.dismiss`. The library goes.
- A press the date takes always puts the keyboard down, since no program knows any more whether it is up. So a digit
  also takes the focus from a name whose keyboard the back button had closed: today it stays. Every scenario of the
  root that types a digit then leaves a `DismissKeyboard` pending, which `user.test_support.ts` treats as a vibration.
- The report's tests of the adapter are dropped, with the adapter. `firstDraw` (`view.test_support.ts`) takes
  `useContext`. Nothing under the emulator checks any more that the dock follows the keyboard: the cases below go into
  the `android-release` skill ("An activity recreated", "The emulator") and `docs/testing.md`.
- The licenses, npm's and Android's, are generated again. `docs/search-products.md` ("The keyboard"),
  `docs/add-products.md`, `docs/edit-product.md`, the `views`, `add-program` and `add-service` skills, `README.md`,
  `src/README.md` and the comments of the entrypoint and of the manifest follow. The manifest's `adjustResize` stays:
  before API 30, the keyboard's inset is read only under it.

A scratch build without the library was tried on the emulator, API 37: the keyboard up, the theme changed away and in
front, a digit pressed with the keyboard up.

**Done when**, on API 37 and on API 29 (a native module changed), the dock follows the keyboard on both pages: up; down
by the back button, a digit and "Add"; resized by its emoji; after a change of the theme and of the font size, in front
and away; on a page opened as the keyboard leaves; and turned, on the tablet.

### Read from left to right in every language

It fixes platform-3.

**Model and effort.** Opus 5.6, `medium`: one attribute, and what the documents say of it.

**Depends on** no other step.

**Why.** `supportsRtl="true"` mirrors every row in a right-to-left language, while the texts are English.

**How.** `supportsRtl="false"` in the manifest: without it React Native mirrors nothing (`I18nUtil.kt`). Seen on Home
alone, in Arabic, in a scratch build. The direction gets its row in "What the app is checked on" (`android-release`
skill). The parked design of the languages already says that it takes it back.

**Done when**, with the app in Arabic (`adb shell cmd locale set-app-locales net.gaudo.fridgy --locales ar`), the
keypad reads 1 2 3, the help under the name reads in its order, and a product named in Arabic or Hebrew is drawn whole.

### Let "Add", "Save" and "Undo" do what their screen said, or nothing

It fixes forms-1, home-2, and home-1 in part.

**Model and effort.** Opus 5.6, `high`: messages that arrive late.

**Depends on** no other step.

**Why.** A tap may arrive after the state it was drawn for, and these three do not say what they were for.

**How.**

- "Add" and "Save" (`Started`, `SaveStarted`) carry the expiration shown, and are rejected when the page now concludes
  another: the expiration alone, never the product (the report, forms-1). How a conclusion reads as a product's
  expiration is written in `submission.ts` and again in `edit-product/program.ts`: it goes once into
  `programs/expiration`.
- The snackbar's `output` gives the notice with its `id`, which `UndoRequested` carries: rejected unless that snackbar
  stands.
- What opens a page closes Home's menu, by one function that `InfoRequested`, `AddRequested` and the list's
  `EditRequested` go through. With the menu closed already it keeps the very same state, or Home would be drawn again
  as every page opens.
- **Left as it is:** a long press, or a tap on the menu button, that ends under a page still selects, or opens the
  menu. It takes two fingers within a frame, was not seen on the emulator, and leaves a row selected on the way back.
  To rule it out, Home and its list would both be told that a page covers them, and be drawn again as every page opens
  and closes. It goes under "Known gaps", and its two tests are dropped.
- **Left as it is:** "Delete" takes the selection as it finds it, so a row toggled in the same frame is deleted, or
  spared, with the others. "Undo" gives them back.

**Done when** the report's tests of forms-1 and home-2 pass, with home-1's of the menu left open, and the gap is
written.

### Take the date's order from the setting alone

It fixes forms-3. **The owner says yes to it apart from the others**, since it drops something.

**Model and effort.** Opus 5.6, `high`: a state with one source in place of two.

**Depends on** no other step.

**Why.** The date holds the order the user picked and hears the one the setting reports, and a late report of an
earlier pick overwrites the last.

**How.** `OrderPicked` only asks to keep the order, and `OrderChanged`, the setting's report, alone changes it and
clears the digits. `KeepOrder` answers its failure alone. The key then changes once the write is done, and a second
press before that asks for the same order again, so two very quick presses move it once. **Dropped:** an order that
cannot be saved is no longer used for the date being typed. The key stays as it was, under "Couldn't save the date
order", as the comment of `DateOrderWriteError` already says. `docs/date-entry.md`, `docs/edit-product.md` and the
comments that say that the order picked "stays in use" follow. The report's test is replaced by one that says so.

**Done when** the date's tests pass; on a phone, whose disk is slower than the emulator's, the key answers with no
delay that is noticed; and with `bun run failing-storage writes` it stays as it was.

### Check what comes from outside as it comes in

It fixes data-2, data-3, data-4 and the clock that is late after the phone has slept (forms-2).

**Model and effort.** Opus 5.6, `high`: rules of the domain, and a clock that three programs share.

**Depends on** no other step.

**Why.** Four values are taken as good: the clock at a lookup, a stored instant, a text of invisible marks, and the
time after a sleep. The last was a suspicion, and Android's documentation settles its cause (`SystemClock`): the time of
`System.nanoTime()`, on which React Native's timers wait, stops in deep sleep. The tests missed the others because
their generators make only good values: instants from 1970 to 2100, and blanks from the marks the code removes.

**How.**

- **data-2.** A "not found" is trusted from its `lookedUpAt` to a week after it: one from the future is asked again.
- **data-3.** `Day` says whether an instant falls on a day of the calendar in every zone: a day away from each end of
  the years 0 to 9999 is enough in all 445 zones (tried). A creation date is one of those, a rule that `make` and
  `fromSnapshot` both ask. A row that breaks it is listed as data that is no product, and can be deleted.
  `unvalidatedSnapshot` makes any instant that the column decodes, and a property says that every function of the domain
  answers for what `fromSnapshot` accepts, in every zone.
- **data-4.** A `NormalizedString` holds at least one character that is no space, no control character and no
  `\p{Default_Ignorable_Code_Point}`, Unicode's own list of what is drawn as nothing (`hermesc` compiles it). The marks
  inside a name stay. U+2800, a Braille pattern with no dot, is a symbol to Unicode, and stays a name.
- **The clock.** `every` reads the time each second, and sends it once `interval` has passed on the clock since the
  last one sent, or once the clock has gone back. Nothing is sent or drawn more often than now, and a phone that wakes
  is right within a second, on Home and on both forms, with no service of the platform. The report's test of forms-2
  runs no subscription, so nothing can make it pass: it is dropped for one of `every`, on a clock that moves on while
  its sleeps stand still.

**Done when** the report's tests of data-2, data-3 and data-4 pass, with the one of `every`. The report's trial on a
phone off its charger is asked of the owner, and is under "Known gaps" until then.

## Any time

None of these holds the steps above up. One that waits for a step says so.

Nothing yet.

## Parked

Set aside by the owner, for now, each on the day it says. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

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
asked in follow the device. The models hold tags and values, never text, so the views are the only place the texts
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
- the direction of the layout, for a right-to-left language: the step that fixes the hunt of 25 December 2026 proposes
  to turn it off (`supportsRtl`), since it mirrored the date's keypad to 3 2 1.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.
