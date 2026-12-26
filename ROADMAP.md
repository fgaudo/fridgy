# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Every step ends with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with
the documents that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

Asked for by the owner on 26 December 2026, after a reading of the whole app; the choices in steps 2 to 5 were left to
the agent. Step 1 comes before the first release. The others hold no release up.

### 1. A product's expiration in its own row

**Model and effort.** Opus 5.6, `high`: what is stored, and hard to undo once released.

**Depends on** no other step, and on no release: while no `v<version>` tag is there, the first migration changes in
place (the `add-service` skill, "Migrations"). With one, stop and ask the owner.

**Why.** A product expires on one day at most, and that day has a table of its own: a trigger, a join, an upsert and a
delete stand for a column. The lookup's cache keeps a quantity and a language that nothing reads.

**How.**

- `product` gains `expiration_date TEXT`, `NULL` for a product that never expires. `product_expiration` and its trigger
  go. The list reads one table, in the same order. A date that is there and cannot be read is still a row that is no
  product.
- `update` is one `UPDATE … RETURNING` of the whole row, with no transaction of its own. No row answered is still
  `ProductNotStored`. `insertAll` and `deleteAll` stay in a transaction each.
- `barcode_lookup` loses `quantity` and `language`, and the client's `Product` its quantity, which it no longer asks
  for; `BarcodeCache` loses `tables`, which nothing uses. `PRIVACY.md` and `docs/open-food-facts-lookup.md` name the
  quantity.
- The storage's check (`check.ts`) loses the write it relied on, the only one of a store that ends the whole transaction
  by itself. Out of room, SQLite undoes a statement alone when it keeps a journal for it: the statement writes several
  rows or has a `RETURNING`, and may break a constraint (it writes a `NOT NULL` column). Otherwise it ends the
  transaction. Tried on 26 December 2026 on SQLite 3.53.4, op-sqlite's version, and on 3.54.1, but not through
  op-sqlite. The client must still take that end as an error. So the check runs, in `sql.withTransaction`, a statement
  of its own: an `UPDATE` of one row by its id, with no `RETURNING`, repeated until it is refused. One `UPDATE` of every
  row would prove nothing. `insertAll`, refused, stays the case of a transaction left open.
- `refuseWritesOf` (`products.test_support.ts`), `failing-storage` and `fill-storage` (`scripts/cli.ts`) name the table
  that goes.
- A build that ran the old migration fails at its first query, and its data is cleared (`adb shell pm clear`), which
  deletes the products on it. Ask the owner before clearing a phone.

**Done when** no file names `product_expiration`, nor the cache's quantity and language; the store's tests pass with
their promises unchanged; `bun run storage-check` passes on the emulator, and fails with the client's `rollback` taken
out; a product is added, edited to never expire and deleted on the emulator.

### 2. The delay of a long press, kept by a widget

**Model and effort.** Opus 5.6, `medium`: a change across modules, on a pattern the code has.

**Depends on** no other step.

**Why.** Android's "Touch & hold delay" goes through a service, a subscription, a message, a state and a model in two
programs, to reach one prop of a button. No program decides by it. `1ffcb3e1` took the keyboard's inset out of the
programs for the same reason.

**How.** As `KeyboardInsetProvider` (`src/material/keyboard-frame.tsx`): a provider that the entrypoint mounts once
reads the delay as it mounts and hears its changes; a touchable of `src/material/` reads it and gives it to Gesture
Handler as `delayLongPress`. Home's rows and the keypad's backspace are drawn with it. The native module stays as it is,
but for the comment of `LongPressPackage.kt` that names the service's folder. Its spec, `NativeLongPress.ts`, moves to
`src/material/`, so `.github/workflows/android.yml` watches `src/**/Native*.ts`. The service, its adapter and its
arbitrary go, and with them `maybeLongPressDelay`, `maybeHoldDelay` and `LongPressDelayChanged`.

**Done when** no `program.ts` names the delay; on the emulator, a row and the backspace wait the delay set in Android's
settings, and a new one after it is changed with the app open.

### 3. One type for a control

**Model and effort.** Opus 5.6, `high`: the shape of three models.

**Depends on** step 2, which takes the delay out of the keypad's keys.

**Why.** "Takes a press, is held for a moment, or is off" is written four times: `Control` in `expiration/program.ts`,
`Held` with an `Option` in `add-products/program.ts`, `Control` again in that page's view, and `Press` in
`src/material/press.ts`. The page that adds products has a case of its model for each phase, which its view turns back
into one set of controls.

**How.**

- `Control<A>`, `Takes { action: A } | Held | Off`, in a module of its own beside `src/libs/tea-react/tea-react.ts`,
  with no React in it, since programs import it. A model holds a `Control<Message>`; a component of `src/material/`
  takes a `Control<() => void>`; `handlers(dispatch)` turns the first into the second. `Press` goes.
- `AddProducts`' model is one record: its buttons are controls in every phase, the name's field says what it takes, and
  the scanner is closed, or open with its camera. `HeldShown`, and the view's `controlsOf` and `heldControls`, go.
- `EditProduct`'s model is `Loading`, or the form with its controls, which still says that the product is being saved:
  the indicator in "Save" is drawn then, and not for any control held. The view's `Activity` goes.
- A button is a `Control`. An `Option` stays for what is not drawn at all ("Undo") and for a row's gestures, which draw
  nothing. The name's clear button is an `Option` of a `Control`: on the page that adds, it is drawn and held under the
  scanner and while the page waits. The `views` skill says so in "The model decides, the view draws", and names Home's
  buttons as the exception that step 5 takes away.
- `update` accepts and rejects what it did: only the models change, and with them what the root's tests and
  `user.test_support.ts` read of the two pages.

**Done when** the three states are declared once; the tests that the view sends what `update` accepts, all of it, pass
for the three programs; every phase of the two pages looks as before on the emulator.

### 4. The form of a product, drawn once

**Model and effort.** Opus 5.6, `medium`: one drawing in place of two.

**Depends on** step 3, which gives the two views the same controls.

**Why.** The pages that add and edit a product are one form: the name, the date centered under it, the keypad's panel
and the dock. Nine styles are the same in both views, and the column is nearly the same. A copy changed on its own would
be a bug, which is the rule for moving a thing up.

**How.**

- A function of `src/material/` draws the bar, the column that scrolls under it, the panel and the dock, from what each
  page puts in them, and another the snackbar's frame above the dock. They take what is drawn, never who asks: a flag
  that names a page is the sign that something is the page's.
- Each page keeps what differs: its name's field with its trailing button, its buttons, the scanner, the fridge, the
  frame the snackbar is measured from, and `Loading`.
- Only the drawing is shared. A program for the name was weighed and left out: on the page that adds, the name is the
  lookup's for a while, and the page that edits has none of it.
- `AGENTS.md` ("Shared things move up, never sideways"), the `add-program` skill ("A program two programs use") and the
  `views` skill ("What is drawn once") give "how it composes its column" as a thing written twice: they now say when it
  is not.

**Done when** the styles of the column are in one file; screenshots of both pages, before and after, are the same on the
reference screen and at a font of 200%, with the keyboard up and down.

### 5. Home and its list, one program

**Model and effort.** Opus 5.6, `high`: two state machines made one.

**Depends on** steps 2 and 3.

**Why.** Home's own state is whether its menu is open. Every control of its own reads whether the list shows a
selection, and its view draws the list in five pieces. Two machines allow a menu open over a selection, a case that the
model, the view and their tests carry. The search would add another piece to pass across.

**How.**

- The modules of `src/app/children/home/children/products/` move to `src/app/children/home/`. `program.ts` holds the
  page (the menu, the ways to the other pages, the back button) beside `list.ts`, `selection.ts`, `clock.ts` and
  `status.ts`. The snackbar is Home's child. To the root, Home's events and its `takesBack` stay as they are.
- `Idle` holds `isMenuOpen`, so no state has both. A selection that starts takes the menu away; a list that changes
  leaves it open.
- A selection stands only over a list that was read. One that fails drops it, and a deletion that fails under it gives
  none back. Today the selection is kept, hidden, the menu opens, and the selection comes back under it with the list.
- While products are deleted and the list shows none, emptied or failed, Home shows its own bar, as now. The menu cannot
  open then: its button is `Held` until the deletion ends.
- Home's buttons are controls (step 3): the menu's, its item, and the two of the selection's bar. The `views` skill
  loses its exception.
- The rows are drawn in `rows.tsx`, beside `view.tsx`, under the same rules. Biome's override for `view.tsx` takes every
  `.tsx` of `src/app/`: seen to fail on a breach before the documents say so.
- **What it costs.** The library keeps a child's model while its state is the same, so today the menu draws no row. Then
  it draws the rows mounted, as a tick of the clock does: 15 to 17 ms of JavaScript, against 2 to 8 (`docs/motion.md`,
  "The rows in a list"). It is accepted, unless the menu or About is seen to open late on a release: then the list's
  model is kept by its list, as the guide's "Keep the model of a row while the row is the same". The test of what a step
  draws again says what is so.
- The tests of the two programs become one file. `docs/search-products.md` gives the query to `Products`: its decision 2
  follows, and the section of its program goes. The `add-program` skill takes its example of a child always there from
  another page.

**Done when** `src/app/children/home/children/` is gone; the root's tests check what they did, with only the paths of
messages, commands and keys changed, and what `user.test_support.ts` reads of Home's model; a long press with the menu
open, and a list that fails with a selection and with a deletion under way, are tested; on the emulator, on a release,
the menu, a selection, a deletion with its undo and the way to About are as before.

### 6. The documents of what is drawn, halved

**Model and effort.** Opus 5.6, `medium`: prose, checked against the code.

**Depends on** steps 2 to 5, which change what they say.

**Why.** The documents hold about 65,000 words, for 30,000 of code with its tests and comments left out. Each change
brings them along, and what matters is hard to find: `docs/motion.md` alone has 12,000.

**How.** `docs/motion.md`, `docs/freshness.md`, `docs/product-flight.md`, `docs/haptics.md`, `docs/search-products.md`
and the `views` skill: 24,400 words, to about 12,000.

- Kept: what is drawn; each decision, with its reason in a sentence; a fact of the platform that the code relies on,
  with its version and its day; the figures a later choice needs.
- Cut: what the code or a test says; how a check was made, unless another document, a skill or this roadmap asks for
  that check again, and then its commands stay, once; runs and figures a later one replaced; what another document
  tells, for a link; an alternative dropped, unless someone would try it again, and then in a line.
- `docs/search-products.md` is a plan: it keeps its decisions and what the user sees, and loses the code.
- No rule goes unseen: one that should go or change is listed for the owner, and stays until they answer.
- The code and the documents point at each other by name and section, those of step 7 too: each pointer is followed, or
  changed with what it points at.

**Done when** the count (`wc -w`) is near its mark; every section that `src/`, `scripts/`, `android/`, `.github/`, the
other documents and this file name is there; the reviewer, given the old and the new text, finds no rule, no fact of the
platform and no check that is asked for lost.

### 7. The other documents, halved

**Model and effort.** Opus 5.6, `medium`, as step 6.

**Depends on** step 6, whose way of cutting it follows, and comes after the move to effect-tea 0.14 ("Any time") if that
is published by then: both rewrite how the `add-program` skill declares a child.

**Why.** As step 6.

**How.** As step 6, for `AGENTS.md`, `README.md`, `src/README.md`, the other three skills and the rest of `docs/`:
38,800 words, to about 20,000. `AGENTS.md`, which every session reads, comes first: about 2,000, in sentences of one
fact each. A rule told both there and in a skill stays in one of them. `PRIVACY.md` is left as it is.

**Done when** as step 6.

## Any time

None of these holds the steps above up. One that waits for a step says so.

### effect-tea 0.14

**Model and effort.** Opus 5.6, `medium`: an upgrade that breaks three declarations.

**Depends on** its release: on 26 December 2026 it was being written. What its changelog says then is read first.

**Why.** Other flags no longer start a child again, and a child with flags says who it is with a `key`, which the
compiler asks for.

**How.** Three children have flags: the date of `AddProducts` and that of `EditProduct`, whose flags never change while
they are there, so that any constant will do, and the root's `EditProduct`, whose key is the page shown. Tried that day
on a copy of the app, against the library as it then was: three errors of types, gone with the three keys, and the tests
of `src/app/` passed. The `add-program` skill says that other flags start a child again ("Declaring a child").

**Done when** the version is the one published, and the skill says what is so.

## Parked

Set aside by the owner, for now, each on the day it says. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

### Design: a notice before a product expires

Set aside on 26 December 2026.

**Model and effort.** Opus 5.6, `xhigh`: a design, whose steps are then written here, each with its own model.

**Depends on** no other step. It is simpler after step 1 of "Next", which puts the expiration in the product's row.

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

**Depends on** step 5 of "Next", which makes Home and its list one program.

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
- the direction of the layout, for a right-to-left language: the manifest turns the mirroring off (`supportsRtl`),
  since the texts are English and it mirrored the date's keypad to 3 2 1. A language read from the right takes it back,
  with the keypad kept in its order.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.
