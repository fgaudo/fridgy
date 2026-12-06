# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The owner decided on 6 December 2026, before a release: Home's list scrolls as Android scrolls it, and the program
knows nothing of the scroll. What is given up is said on the step, and is not to be brought back by it.

### Home's rows recycled, arriving and leaving at once

**Model and effort.** Opus 5.5, `high`: the list's state loses its arrivals and departures, which the selection
and the clock read.

**Depends on** no other step. Home's program knows nothing of the scroll since 6 December 2026, so a fling is
judged with nothing of Home drawn at a touch's end.

**Why.** On the phone, a fast fling of Home leaves the list without rows for about half a second, and they come
back: the owner's report of 6 December 2026. It was not reproduced, and its cause is inferred, not seen. A row
keeps its product's key, so a cell given to another row mounts it anew, eight native views, in the frames of the
fling; FlashList mounts 250dp ahead, 40 ms of a fling at 6 dp a millisecond; and the draw of every mounted row at
a touch's end, which is no longer made, came in the fling's first frames. Once behind, the list mounts rows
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
- **The first fling stops short.** Seen on the emulator on 6 December 2026, with 200 products (`docs/motion.md`,
  "One fling from the top"): the first fling after the app opens stops about 50 rows down, every time, where a
  fling from the top of a list already scrolled through reaches its end. FlashList's estimate of the content
  counts every row, so the cause is not the content's height; it was not found. A fling of this step is judged
  both ways, and the recordings say whether rows mounted during the first fling stop it.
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
