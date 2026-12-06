# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The owner asked on 6 December 2026 for two of the scroll's features taken from Home that day to come back, with
what the scroll tells kept beside the scroll view, never in a program: Home's program still knows nothing of the
scroll. `scrolledUnder` (`src/material/top-app-bar.tsx`) is the pattern: a widget of `src/material/` that keeps a
fact of the scroll view, mounted and dropped with it, so that an activity recreated, which mounts the scroll view
anew at its top with no scroll event, starts both at the top (`docs/motion.md`, "A top app bar over what scrolls").
It rights a copy that outlives its scroll view, and nothing else: an event the scroll view sends late or never is
as wrong in a widget as in a program. Facts of the scroll view, seen on a Galaxy S21:

- a list that gets shorter than the screen sends a scroll event at offset 0 (6 December 2026);
- React Native guesses the end of a fling (`onMomentumScrollEnd`) 75 to 200 ms after the list has stopped;
- React Native 0.88 sends no end of a drag that Android cancels (`ACTION_CANCEL`, as when the app leaves under the
  finger); 0.89 fixes it (react/react-native#59286);
- React Native's `snapToOffsets` stopped a fling from Home's top at the last offset, the headline's end.

The code taken out is in the parent of `1ad1123e` ("Take Home's scroll out of its program"): the FAB in
`src/app/children/home/view.tsx` and `program.ts`, the medium bar there too, and their design in `docs/motion.md`.

### Home's FAB, shrunk while the list moves down

**Model and effort.** Opus 5.5, `high`: a widget that keeps a fact of the scroll, which must hold across a recreated
activity and a list that changes under it.

**Depends on** no other step.

**Why.** Material's extended FAB may shrink to its icon while the list scrolls down, and extend again when it
scrolls up ("Extended FAB", "Behavior", m3.material.io), to leave the rows the room it covers. Home drew it so
until 6 December 2026, from its program's state.

**How.**

- The FAB's shape is a fact of the scroll, kept by a widget beside the list, as `scrolledUnder` keeps the bar's
  color: one widget may keep both, if the bar and the FAB are drawn from one place. Home's program and its tests
  hear nothing of it.
- The rule is Material's, read from each scroll event alone: a move down shrinks it, a move up extends it, and it is
  extended at the list's top. It waits for no end of a fling and for no end of a drag. Until a move up, it stays as
  it is: a drag cancelled leaves it so, as Material's does. The way is the sign of each event's speed, past a
  least speed: 0.05 dp/ms was measured on the S21 on 6 December 2026 (a finger rolling back as it lifts moves
  at most 0.037). Whether the speed or the offset's change between events is read is the step's to decide, and
  why is written in `docs/motion.md`.
- The motion was a layout transition of the FAB's width, `medium4` decelerating as it grows and `short4`
  accelerating as it shrinks. The label leaves the accessibility tree with it: the FAB keeps its
  `accessibilityLabel`.

**Done when** on the S21, in a release signed with the debug key, with 200 products: the FAB shrinks as the list
moves down and extends as it moves up, in drags and in flings; it is extended at the top after a change of the
theme with the list scrolled, and after deletions that leave a list shorter than the screen; its label is heard by
TalkBack shrunk or not.

### Design: Home's medium top app bar, collapsing with no snap

**Model and effort.** Fable 5.2, `high`: a design whose constraints pull apart, whose steps are then written here,
each with its own model.

**Depends on** the step above: the FAB's widget is the one the bar may share.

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
- no snap: the bar stays where the list stops. A snap comes back only once something tells a fling's end on time;
- what a screen reader reads: one title, a heading;
- a font of 200% on the reference screen, where 112dp grows with the text.

**Done when** `docs/motion.md` holds the design and the facts it relies on, checked; the steps that draw it are
written here; the owner has read it.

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
