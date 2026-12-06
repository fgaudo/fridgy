# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Home's rows take no press only while a finger holds the list

**Model and effort.** Opus 5.5, `high`: the rows' presses rest on facts of Gesture Handler not yet seen alone.

**Depends on** no other step. The add button no longer reads the scroll's three states: only the rows do.

**Why.** A row takes no press from a drag's start to the end of its momentum (`docs/motion.md`, "Home's rows",
decision 5), so that a second finger's tap opens no row while another drags the list. The end is React Native's
guess, 75 to 130 ms after the last scroll (decision 7 of "Home's top app bar and its FAB" tells how), and Home then draws its rows again to offer
their taps. A tap on a row in that time is lost: the owner's report of 6 December 2026. The same guess gave two
bugs before: an end that came after the next drag's start, and a cancelled drag with no end (decision 7).

A second finger can tap only while the first is on the screen. After the release, a finger on a coasting list is
the scroll view's at once: Android's `ScrollView` takes a touch while its scroller runs, Gesture Handler's scroll
gesture activates, and cancels the row's press under that finger (decision 5; `tryIntercept` in
`NativeViewGestureHandler.kt`, 3.5.1). So the momentum needs no word to the program.

The rule this leaves, for whoever adds to Home's scroll: the state follows what each event tells whole, as the
offset and the way. A phase rebuilt from the events of a start and an end is wrong after one event lost, late or
out of order. One phase is left, the hold, and both its ends are one gesture's.

**How.** First see three facts, in a scratch build whose rows take presses while the list coasts, with gestures
injected through `uinput` (the `android-release` skill):

1. A tap on a coasting list stops it and opens no row.
2. A tap on a list that has just stopped opens the row. Measure the time from a fling's last scroll event to the
   earliest tap that opens a row, on Home and on About's list, which has no snap. Android's scroll view takes a
   touch until its scroller has finished, which is later than the last pixel moved. The difference between the two
   lists is what the snap costs: with `snapToOffsets` a dp apart, every fling of Home is React Native's
   `flingAndSnap` (`ReactScrollView.kt`). Write both times in `docs/motion.md`: the decision under "Any time" needs
   them.
3. The scroll gesture's `onActivate`, handed through `overrideProps` as `onFinalize` is, comes at a drag's start and
   at a touch on a coasting list. `onFinalize` follows each, lifted or cancelled (Home pressed during a drag). A tap
   on a row finalizes with no activation.

If 1 or 3 does not hold, stop, and write what was seen on this step. Then:

- Home's state holds whether the list holds a touch, free or held, where it held the scroll's three states.
  The activation sends that the list took a touch, and the finalization that it let go, whatever its `canceled`.
  The model holds both in every state. A release while free, a tap's, keeps the very same state. A list drawn anew
  is free.
- `ScrollStarted`, `ScrollReleased`, `ScrollEnded` and `TouchEnded` go, with the view's `onScrollBeginDrag`,
  `onScrollEndDrag` and `onMomentumScrollEnd`.
- Home tells Products whether the list is held, where it told whether it scrolled. The rows offer neither their tap
  nor their long press while it is held, and `update` rejects one sent just before, as now.
- The preload and the view's test support know `onFinalize` (`libs/testing/preload.test_support.ts`,
  `libs/tea-react/view.test_support.ts`): they learn `onActivate`.
- `docs/motion.md`, decisions 5 and 7, and the `views`, `add-program` and `android-release` skills where they
  speak of the momentum. Decision 7 keeps the FAB's rule, which reads only the way and the collapse.

**Done when**, on the emulator and on the S21, with injected gestures: a tap on a list that has just stopped opens
the row, with the measured times written; a tap on a coasting list opens none; a second finger's tap during a drag
opens none, six times in six; the first tap after a drag cancelled by Home opens a row. Nothing in `src/` hears
`onMomentumScrollEnd`. The tests of both programs say the hold.

## Any time

None of these holds the steps above up. One that waits for a step says so.

### Decide: Home's top app bar, medium with its snap or small and pinned

**Model and effort.** Fable 5.2, `high`: a design, weighed with the owner.

**Depends on** the step "Home's rows take no press only while a finger holds the list", for its measure of a tap
after a fling. The owner is asked first: the small bar gives up the headline.

**Why.** Home's bar is Material's medium one: its headline is the top of the list, and the list snaps
(`docs/motion.md`, "Home's top app bar and its FAB"). What it costs:

- React Native's snap stops a fling at the last offset, so the offsets go on a dp apart to the list's end
  (decision 4): about 14 000 numbers for 200 products, at 72dp a row, made with each model.
- Every fling of Home is then React Native's `flingAndSnap`, not Android's fling.
- The bar needs three measures of the layout, and a list drawn anew under a new key when a size changes
  (decision 3).

Material's small bar, pinned, which takes its color once the list has scrolled under it, needs none of the three.
Home's scroll would be one fact: whether the list is at its top.

**How.** The design weighs the look (the headline and its subtitle) against what the measure says the snap costs a
tap. If a fault of the scroll is left that React Native's scroll view cannot express, it also weighs Home's list as
a native view. The owner asked about it on 6 December 2026, and the answer then was no: the rows would be written
again in Kotlin, or React Native's scroll view forked, and `bun test` sees neither.

**Done when** the owner has chosen, and `docs/motion.md` says the choice, or the steps of the small bar are
written here.

## Parked

Set aside by the owner on 2 December 2026, for now. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

### Design: the app in the user's language

**Model and effort.** Fable 5.2, `high`: a design, whose steps are then written here, each with its own model.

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
- how a test tells that a language lacks a text.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.
