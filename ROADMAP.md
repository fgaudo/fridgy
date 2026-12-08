# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The owner asked on 6 December 2026 for Home's rows to open and close their place again, recycled. The design is
`docs/motion.md`, "Home's rows opening and closing their place", of 8 December 2026, with what a scratch build
showed that day on the emulator ("Verified, and not"). **The owner has not read it yet, and nothing of it was seen
on a phone**: the first step is both, and nothing is drawn before it.

### Check the rows' motion on the phone, before it is drawn

**Model and effort.** Opus 5.5, `medium`: a scratch build by a recipe, measures read, and one question for the
owner.

**Depends on** the Galaxy S21 reached by `adb`, with the owner at hand.

**Why.** The motions were taken out because of what a fling showed on the S21, which the emulator had not shown.
The design was tried on the emulator alone. There, a fling begun 150 ms after a deletion still showed a band of the
list empty for 4 or 5 frames (`docs/motion.md`, "What a fling shows after a change"): whether a phone shows it, for
how long, and whether the owner's hand ever meets it, decides if the design is drawn.

**How.** A scratch build, never committed, as the one of 8 December 2026:

- the state and the views come back with
  `git diff dade32ee dade32ee^ -- src/app/children/home/children/products src/styles.ts | git apply --3way`, the
  tests left out. It conflicts in `clock.ts` and `list.ts` only: `ListChanged` keeps today's `now` and
  `Clock.listChanged(now)`, `needsClock` counts the departures, `model` calls `sectionsOf(state.list, …)`, and
  `RowsSettled` returns the state with no arrivals and no departures;
- the row's `frame` loses its key and becomes a component that keeps, in a ref written as it draws, what decision 4
  of the design says: the row's key, its presence, the list's settling, a count that is the `Animated.View`'s key,
  whether the views move (the same row, drawn here since a draw at `Still`) and whether they arrived. The row
  takes `layout` only while it moves or leaves, and `entering` only when it arrives as the settle starts. The
  selection's layer is a component of its own, with the transition left out when its row changes;
- a release for the phone, signed with the debug key, over a debug build filled by `bun run fill-storage 200`
  (the `android-release` skill, "The emulator"; `docs/testing.md`, "Many products").

The measures, each on today's code too, the same day:

- the flings of "A fast fling, recycled" (`docs/motion.md`), three runs, with `dumpsys gfxinfo` and the recording
  read back: no band of the list empty;
- a fling begun 0, 150 and 300 ms after the tap on the bar's delete, recorded, each frame read back for its longest
  run of lines with nothing drawn in the list's area, between the bar and the snackbar. One `adb shell` with a
  `sleep` between `input tap` and `input swipe` kept the pause within 15 ms on the emulator; on the phone `input`
  takes about 50 ms a call, and `uinput` keeps the time (the `android-release` skill, "The emulator");
- the owner, by hand: a row deleted and the list flung at once; "Undo" and a fling; a product added and a fling as
  AddProducts sinks; rows selected, flung away and back; then whatever the owner tries.

**Done when** `docs/motion.md` ("Verified, and not") holds the phone's figures beside the emulator's; the owner has
read the design, has seen it under a finger, and has said whether what a fling shows after a change is accepted.
If it is not, the next step is not started: what was seen is written on the design, and the owner says what comes
next.

### Draw Home's rows opening and closing their place

**Model and effort.** Opus 5.5, `high`: a state that gains phases and a timer, and a widget that must never play
a motion on the wrong row.

**Depends on** "Check the rows' motion on the phone, before it is drawn", and on the owner having accepted it.

**Why.** The design is decided and nothing draws it: Home's rows have no motion.

**How.** As the design's decisions say. What the scratch builds found, and no code shows:

- the state, its model and their tests are in the parent of `dade32ee` (`list.ts`, `clock.ts`, `selection.ts`,
  `program.test.ts`, `program.test_arbitrary.ts` of `src/app/children/home/children/products`), and are merged
  onto today's, which changed since: the list comes with the time it was read at, and a product that expires at no
  known time is a defect, no longer a list not shown. `RowsSettled` ends the clock when the last product that
  expires has left: `Clock.listChanged` takes a time it needs only for the first product that expires, so the
  settle needs none, or brings its own as the list does;
- the widget is a component of `src/material/`, with the row's frame and the selection's layer, given the row's
  key, its presence, the list's settling, whether it is selected, and its content. Home's bar and FAB already have such widgets (`scrolledUnder`, `fabOverScroll`). `messagesSentBy` draws such a component as at its first draw, with `useState` and `useRef` (`src/libs/tea-react/view.test_support.ts`), and the preload gives `bun test` what it takes of Reanimated;
- `motion.selectedContainer` and the bar's layer are in the parent of `dade32ee` (`src/styles.ts`,
  `src/app/children/home/view.tsx`, `src/material/top-app-bar.tsx`). Today's bar takes a container's color from
  the scroll: the selection's layer lies over it;
- the row's frame keeps its exiting fade, for the list's own, and FlashList's cell stays a plain view: a cell that
  is a native view shows the dropped views fading over the row that enters it (decision 5).

The documents that tell of rows with no motion are rewritten, never headed by a note: in `docs/motion.md`, "Home's
rows" and "Home's rows opening and closing their place" become one section that tells what is drawn, "The
selection's color" tells the fade, "Home's top app bar and its FAB" its third decision, and "What to check in the
emulator" gains the rows under a closing row, which jump if a release of FlashList or of React Native keeps the
cell as a view; `docs/edit-product.md` and `docs/search-products.md`, which say that Home's rows have no motion;
`docs/testing.md` ("Many products"), whose check gains the fling after a change; `README.md` and `src/README.md`
where they tell of the widget.

**Done when** Home's rows move as the design tells, and it is seen on the emulator, in a release signed with the
debug key, on the reference, in both themes, at a font of 100% and of 200%: a row deleted on screen and above it,
put back, added from AddProducts; a group's last row; the last rows of the list, and rows put back over the empty
state; rows selected, flung away and back; the flings of the step above, with its figures; "Remove animations";
with TalkBack, a row leaving never focused. The same flings are recorded on the S21, and `docs/motion.md` tells
what is drawn, with "Known gaps" in `AGENTS.md` naming what was not seen.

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
