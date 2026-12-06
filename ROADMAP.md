# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Home's add button follows the scroll's direction

**Model and effort.** Opus 5.5, `medium`: a change of Home's state, with a rule to try on the phone.

**Depends on** no other step.

**Why.** The add button is an icon from a drag's start to the end of its momentum (`docs/motion.md`, "Home's top
app bar and its FAB", decision 7). Android's `ScrollView` tells no end of a fling, so React Native guesses it: after
the release it looks every 20 ms, and sends `onMomentumScrollEnd` after three looks with no scroll
(`handlePostTouchScrolling`, `ReactScrollView.kt`, React Native 0.88.1). That is 75 to 130 ms after the last
scroll, by the screen's rate. The label then waits `short2` before it fades in. So the button stays an icon for
about 200 ms after the list has stopped: the owner's report of 6 December 2026. The times are read in the source,
not measured. That scroll view has no sooner word of the end.

Material does not ask for one. Its guidelines (m3.material.io, "Extended FAB", "Behavior", read on 6 December 2026)
say that the extended FAB can become a FAB when scrolling down, and an extended FAB again when scrolling up. They
say nothing of a list at rest. Every scroll event tells the direction, with no wait, and an event lost is mended by
the next.

**How.**

- The state holds the way the list last moved, up at first. The button is extended at the list's top (a `collapse`
  of 0) or after a move up, and an icon after a move down. So a list drawn anew at its top, or pulled back to it
  with no scroll event, shows it extended.
- `Scrolled` carries the way with the offset. The view fills it from the event's `velocity.y`. React Native makes
  it at each change of the scroll, the change of the offset over the time since the last one, positive down the
  list (`OnScrollDispatchHelper.kt`, `ScrollEvent.kt`, 0.88.1), and FlashList hands the event on as it is
  (`RecyclerView.js`, 2.3.3). To check on the phone. A scroll view's first event has the wrong sign: its last offset
  is `Int.MIN_VALUE` then, and the difference overflows. The next event is right. A velocity of 0 changes nothing.
- The state changes only when the way does, or the collapse. Any other scroll event keeps the very same state and
  draws no frame, as today. The offset is not kept in the state to tell the way: every event would be a new state,
  and a draw of Home, 2 to 8 ms (`docs/motion.md`, "The rows in a list").
- The button no longer reads the scroll's three states. They stay, with their messages, for the rows: the next
  step removes them.
- No least distance at first. Try a finger held still on the list, a slow drag, and the snap back to the top after
  a release short of half the headline. If the button flickers, a least speed comes before a least distance: it
  needs no state.
- The label's and the width's choreography stay as they are.

**Done when**, on the phone: the button is an icon on a list scrolled down and at rest; a scroll up extends it
while the list still moves; it is extended at the list's top; a fling down and one back up draw Home only where the
bar or the button changes, counted as "A draw of Home" counted them. The program's tests say the rule, and decision
7 says it with the facts above, checked.

### Home's rows take no press only while a finger holds the list

**Model and effort.** Opus 5.5, `high`: the rows' presses rest on facts of Gesture Handler not yet seen alone.

**Depends on** the step above: until it is done the add button reads the scroll's three states.

**Why.** A row takes no press from a drag's start to the end of its momentum (`docs/motion.md`, "Home's rows",
decision 5), so that a second finger's tap opens no row while another drags the list. The end is React Native's
guess, 75 to 130 ms after the last scroll (the step above tells how), and Home then draws its rows again to offer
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
- `docs/motion.md`, decisions 5 and 7, and the `views` and `android-release` skills where they speak of the
  momentum.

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
