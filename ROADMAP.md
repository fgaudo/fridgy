# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The owner decided both on 6 December 2026, before a release: Home's list scrolls as Android scrolls it, and the
program knows nothing of the scroll. What was given up is said on each step, and is not to be brought back by it.

### Home's scroll out of its program: a small bar, a FAB that stays, rows never held

**Model and effort.** Opus 5.5, `high`: Home's state, its child's external and their tests change together.

**Depends on** no other step.

**Why.** Three things tie Home's program to the scroll: the medium bar (its collapse, its snap, three measures of
the layout, a list drawn anew under a new key), the FAB that follows the way the list moves, and the rows held
while a finger holds the list. Each asks the scroll view for a fact it does not tell, and each has had a fault of
its own.

**How.**

- **The bar** is Material's small one, pinned: `topAppBar` with `topAppBarTitles`, "Fridgy" and the count under
  it, always drawn, on `color.surface`. It takes no color as the list scrolls under it. About's bar does, from one
  fact of its scroll, and Home does not copy it: Home's list gets shorter, Android then pulls the scroll back with
  no scroll event, and the fact would stay wrong on a list that can no longer scroll. The selection's bar is the
  same bar on `secondaryContainer`, as now.
- **The headline leaves the list.** No header, no snap, no key, and none of `onScroll`, `onLayout` and
  `onContentSizeChange`. The bar's title is then the page's only one: it is the header a screen reader reads, where
  it is hidden from one today, and `topAppBarTitles` gives its title no header role yet.
- **The FAB is always extended**: its icon and its label, with no motion.
- **No row is held.** `ListHeld`, `ListLetGo` and `overrideProps` go from Home, `HoldChanged` and `isHeld` from
  Products. The scroll view stays Gesture Handler's: its drag cancels the press under its own finger, and a finger
  on a coasting list stops it and opens nothing. What is given up: a second finger's tap on a row, while another
  finger drags the list, opens the row.
- Home's own state is then whether its menu is open. The list still does not scroll under the open menu.
- What nothing uses any more goes with it (`AGENTS.md`: only what is used is exported): the curves of the fades,
  the headline's type, what the tests' `FlashList` took for the gesture. About's list has a header, and keeps it.
- The empty state is a layer at the top of the list's frame, which began with the headline: look at where it
  stands under the bar, on the reference screen and at a font of 200%.
- The documents: "Home's top app bar and its FAB" and what "Home's rows" says of the hold and of the header, in
  `docs/motion.md`, are written again as what is drawn, with the measures of what is no longer drawn removed; the
  `add-program` and `views` skills, which give Home's `Scrolled`, `ListHeld` and the hold as examples; the
  `android-release` skill's table ("What the app is checked on": the collapsed bar); `docs/search-products.md`,
  which leaves the bar's shape to decide.

**Done when** on the emulator, on the reference screen and at a font of 200%: Home shows the small bar with its
title and its count, and the FAB extended at the list's top and scrolled; one fling from the top reaches the end
of a list of 200 products; a selection shows its bar; `uiautomator dump` gives the title as a heading, and no row
under the open menu.

### Home's rows recycled, arriving and leaving at once

**Model and effort.** Opus 5.5, `high`: the list's state loses its arrivals and departures, which the selection
and the clock read.

**Depends on** the step above: the fling is then judged with nothing else drawn at a touch's end.

**Why.** On the phone, a fast fling of Home leaves the list without rows for about half a second, and they come
back: the owner's report of 6 December 2026. It was not reproduced, and its cause is inferred, not seen. A row
keeps its product's key, so a cell given to another row mounts it anew, eight native views, in the frames of the
fling; FlashList mounts 250dp ahead, 40 ms of a fling at 6 dp a millisecond; and the draw of every mounted row at
a touch's end, which the step above removes, came in the fling's first frames. Once behind, the list mounts rows
the scroll has already passed. Recycled rows are what FlashList is made for, and lost no more frames than a
`ScrollView` (`docs/motion.md`, "A fling").

**How.** The view first, seen on the phone, and only then the state: if the fling still loses its rows, the owner
is asked before anything else is removed.

- **The view.** A row's frame is a plain view with no key, so FlashList gives a cell's views to the row that
  enters it. No entering animation, no exiting one, no layout transition: Reanimated leaves the rows. The
  selection's color is drawn at once, on the row and on the bar together: a recycled row would fade its color as
  it scrolls in. `motion.selectedContainer` goes from `src/styles.ts`, which only these two use. The empty state
  stays a layer under the list, and no longer fades.
- **Seen on the phone**, in a release signed with the debug key, with 200 products (`bun run fill-storage`):
  flings faster than those of "A fling" (`adb shell input swipe` over 40 ms), recorded with
  `adb shell screenrecord`, and no frame without rows where the list has them; then the owner flings it by hand,
  since the fault was seen under a finger. `drawDistance` stays FlashList's own unless a recording shows rows
  missing: it is then raised once, and the measure written.
- **If rows are still missing**, stop and ask the owner. The other way is every row mounted in Gesture Handler's
  `ScrollView`, where nothing is mounted by a scroll: measured on 4 December 2026 with 200 products, the app's
  opening took 510 to 530 ms of JavaScript and a frame of 345 to 415 ms, and a change of the list drew every row
  in 150 to 195 ms. The rows' motions were designed for it, and could stay.
- **The state.** A product deleted leaves the list's data at once, and one added is in it at once. `Loaded` holds
  its items alone: `arrivals`, `departures`, `RowsSettled` and its timer, `Presence` and `Settling` go, from the
  list, from what the selection asks of a row, and from the clock where it runs for a row leaving. The snackbar
  and its "Undo" do not change.
- `maintainVisibleContentPosition` stays disabled: nothing but a finger moves the scroll.
- The documents: "Home's rows" and "The selection's color" in `docs/motion.md`, written again as what is drawn;
  `docs/freshness.md`, `docs/edit-product.md` and the plan of `docs/search-products.md`, which tell of rows
  arriving and leaving; the `android-release` skill's table and `docs/testing.md` ("Many products"), for what a
  fling is checked by; `README.md`, whose table gives FlashList to About's licenses alone.

**Done when** the recordings and the owner's hand show no fling without its rows, the rows are deleted, put back
by "Undo" and added with no motion and no jump of the rows on screen, and `uiautomator dump` after a fling lists
the rows from the top of the screen down, each with its name, its click and its long click.

## Any time

None of these holds the steps above up. One that waits for a step says so.

Nothing yet.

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
