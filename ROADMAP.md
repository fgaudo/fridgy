# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Design: Home's rows opening and closing their place, recycled

**Model and effort.** Fable 5.2, `high`: a design whose constraints pull apart, whose steps are then written here,
each with its own model.

**Depends on** no other step.

**Why.** Until 6 December 2026 a deleted row closed its place and the rows under it moved up; a row put back by
"Undo", or added from AddProducts, opened its place; a group's header did as its rows; the last rows faded over the
empty state; and the selection's color faded in and out. The owner asked on 6 December 2026 to bring them back.
They were taken out by `dade32ee` ("Recycle Home's rows, arriving and leaving at once"): each row was keyed by its
product, so that its entering animation and its layout transition followed it, and FlashList's recycling then
mounted it anew in each cell given to it. A fast fling on the S21 left the list without rows for about half a
second (`docs/motion.md`, "Home's rows", decision 3). Their design, with its choreographies and what was seen of
it, is in `docs/motion.md` at the parent of that commit.

**How.** The rows stay recycled: no key by product, and no view mounted in a fling once the cells are made. The
design decides:

- what moves a row while it opens or closes its place, when its cell may be given to another row at any time: a
  motion kept by a cell must never be played by the row that enters it, and a row must never fly to another's
  place. What FlashList 2.3.3 offers for this (a cell's state reset when its item changes, a layout change it is
  told of) is read in its source and tried, not taken from its documentation;
- who drives it, by the `views` skill's "Who drives it": whether the program keeps a row that leaves as a phase
  (the old design held `settling` and a timer of 500 ms), or the platform alone plays it;
- the rows under a row that opens or closes, which FlashList lays out itself, and whether they move with it;
- a group's header, which comes with its group's first row and goes with its last;
- the empty state under the last rows that leave, and under rows put back;
- the selection's color, which a cell given to another row must not carry;
- what a screen reader hears of a row that leaves or comes back.

**Done when** `docs/motion.md` holds the design and the facts it relies on, checked on the S21 in a release signed
with the debug key, with 200 products: fast flings recorded as "A fast fling, recycled" says leave no band of the
list empty; the steps that draw it are written here; the owner has read it.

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

**Model and effort.** Fable 5.2, `high`: a design whose constraints pull apart, whose steps are then written here,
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
