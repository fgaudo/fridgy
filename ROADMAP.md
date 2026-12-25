# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Every step ends with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with
the documents that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Fix what the hunt of 25 December 2026 found

Waits for the owner, who says which bugs to fix. The proposal is all of them but forms-3.

**Model and effort.** Opus 5.6, `high`: code that must keep invariants.

**Depends on** no other step.

**Why.** Eleven bugs, one High and two Medium, are in [the report](docs/reports/2026-12-25-hunt.md), each with its cause
and, save platform-3, its tests.

**How.** By cause, the ones a user meets first:

1. the storage full (data-1): a `ROLLBACK` that finds no transaction is done, a workaround of Effect that a comment
   tells;
2. the keyboard (platform-1 and platform-2): the adapter hears the "Did" events beside the "Will" ones;
3. the direction (platform-3): `supportsRtl="false"`, and the direction named in "What the app is checked on"
   (`android-release` skill);
4. a message that says what it was for: the deletion (home-2), the day shown and not the product (forms-1). Home told
   that a page covers it (home-1);
5. what comes from outside, checked as it comes in (data-2, data-3, data-4), and `scripts/cli.ts`, which handles the
   files of a WAL and not the rollback journal, with its comments.

forms-3 is left, unless the owner wants it: it takes two quick changes of the order and a write that fails.

**Done when** the report's tests of the bugs chosen pass, moved beside the tests of their modules under names of their
own. Those of data-1 and of the keyboard load an adapter of the platform, which the documents leave to the emulator
(`AGENTS.md`, "Tests"; `docs/testing.md`; the `add-service` skill): keep them and change the documents, or drop them;
data-1, platform-1 and platform-3 are seen right on the emulator; the bugs left and the suspicions still open are
under "Known gaps" (`AGENTS.md`); the report and its patch are deleted.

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
