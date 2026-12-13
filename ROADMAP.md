# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Move the Open Food Facts client under the lookup it backs

**Model and effort.** Sonnet 5.5, `medium`: four files moved and the imports that name them, as this step lists
them.

**Depends on** no other step.

**Why.** Every folder of `src/infrastructure/` but `open-food-facts/` is the storage, or something a program asks
for. The client is what one adapter, `product-lookup.open-food-facts.ts`, is backed by, and no program imports it:
beside `product-lookup/` it reads as a service of its own. Its other users are three scripts.

**How.** `git mv src/infrastructure/open-food-facts src/infrastructure/product-lookup/open-food-facts`. The four
files keep their names, and nothing inside them changes: they reach each other by `./`. Then, and nothing else:

- the adapter and its test (`product-lookup.open-food-facts.ts`, `product-lookup.open-food-facts.test.ts`) import
  the client downwards, by `./open-food-facts/category.ts` and `./open-food-facts/open-food-facts.ts`;
- `scripts/cli.ts`, `scripts/open-food-facts-check.ts` and `scripts/open-food-facts-check.test.ts` import it by
  `#infrastructure/product-lookup/open-food-facts/…`;
- the documents that name the folder name the new one: `src/README.md` (the tree's paragraph on
  `infrastructure/`), `docs/open-food-facts-lookup.md` (its first paragraph), `docs/product-category.md` ("The
  client"), and the `add-service` skill ("An external API's client is a module of its own"), which also says
  where such a client lives: in the folder of the service whose adapter it backs.

No rule of `biome.json` names the folder, and none changes. Nothing kept a program from importing the client
before the move, and nothing does after it: that stays a review's.

**Done when** `git grep -n "infrastructure/open-food-facts"` finds nothing.

### Drop the relative way to the root's `programs/`, which no file uses

**Model and effort.** Sonnet 5.5, `medium`: a glob taken out of three rules, and the sentences that tell it, as this
step lists them.

**Depends on** no other step.

**Why.** `biome.json` lets a page import a program of the root's `programs/` by `../../programs/<program>/`, and
three documents say a page does. None does: every program, a page as a deeper one, imports it by
`#app/programs/<program>/`, and the root's tests by `./programs/<program>/`. The exception is the only climbing
import the rules allow inside `src/app`. Without it one rule holds everywhere but in the entrypoints and the scripts: a
relative import never goes up.

**How.** No import changes. In `biome.json`, in the three overrides of `src/app` (`src/app/**`, its `view.tsx`, its
tests), the group `"../**", "!../../programs/*/*"` loses its second glob, and the two messages beside it say what
is so: an import never goes up, and a program of the root's `programs/` is reached by its alias. Then the
documents, where each names both ways: `AGENTS.md` (the end of "Shared things move up", and "Imports" in
"Conventions"), `src/README.md` ("Visibility"), and the `add-program` skill (the paragraph that ends "its
arbitraries from tests included").

The rule is seen to fail before the documents say it is enforced (`AGENTS.md`, "Tooling enforces a lot"): a scratch
file beside `src/app/children/about/program.ts`, never committed, that imports
`../../programs/snackbar/program.ts`, on which `bun run lint` fails.

**Done when** `git grep -nF "../../programs"` finds nothing, and the scratch file was seen to fail.

### Draw `infrastructure/` as a tree in the source map

**Model and effort.** Sonnet 5.5, `medium`: a paragraph told again as a list, with nothing added.

**Depends on** "Move the Open Food Facts client under the lookup it backs", which changes the same paragraph.

**Why.** `src/README.md` is where an agent is sent to find a module. Its tree draws `app/` as entries, each with
its line, and tells `infrastructure/` as one sentence of eighteen lines, which every new service is threaded
into. A folder is found there by reading the whole of it.

**How.** In the tree of `src/README.md`, `infrastructure/` keeps one line that says what it is and how an adapter
is named, and gets an entry for each of its folders, as `app/` has for its modules: the folder, and what it is in a
line or two. `storage/` keeps its stores, each named with its module. A folder under a service's (the client of
Open Food Facts) is drawn under it. Every fact the paragraph tells is still told, and none is added. The other
parts of the tree stay as they are.

**Done when** the entries under `infrastructure/` and `ls src/infrastructure` name the same folders.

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
