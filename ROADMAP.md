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

**Depends on** no other step. It is made for the list as it is: no header, and the empty state a layer under it.
The medium bar's design, parked below, would put the headline and the empty state in the list's header
(`docs/motion.md`, "Home's medium top app bar", decision 8): whichever of the two is drawn second takes the
other's list as it finds it.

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

### Home's medium top app bar

Set aside on 8 December 2026. The owner asked on 6 December 2026 for Home's medium top app bar to come back, with
what the scroll tells kept beside the scroll view, never in a program. Its design was written on 8 December 2026:
`docs/motion.md`, "Home's medium top app bar", with what was seen of it that day in a scratch build ("Verified,
and not"). The owner, on hearing why the bar does not snap, chose to think the whole design over later: none of
its decisions is settled, the lack of a snap least of all. Taken up again, it is a design first (Fable 5.2,
`high`), from that one and its facts; the two steps below are what draws that design as it stands, and follow what
the owner then decides.

A snap not yet tried: the widget has the offset on the UI thread, and could tell by itself that the list has
stopped, within a frame or two, and scroll it to its top or to the headline's end. It is still a guess of a
fling's end, it needs the finger's lift, which React Native 0.88 does not tell of a drag that Android cancels, and
it moves the scroll by a command, against "Home's rows", decision 4.

### Draw Home's medium top app bar

**Model and effort.** Opus 5.5, `medium`: a widget, a view and their documents, by a design already decided.

**Depends on** the design taken up again, and settled with the owner (above).

**Why.** The design is decided and nothing draws it: Home's bar is still the small one.

**How.** As the design's decisions say. What the scratch build of 8 December 2026 found, and no code shows:

- the widget is a component of `src/material/top-app-bar.tsx`, beside `scrolledUnder`, which About, AddProducts and
  EditProduct keep. It gives the bar a wrapper for the small title and the container's layer, and the content the
  list's ref and a function that draws the headline's row, the layer in it. It makes the ref with
  `useAnimatedRef`, given as the FlashList's own `ref`, and reads `useScrollOffset` of it. The row's `onLayout`
  writes its height into a shared value: the whole row's, its padding included, not its text's. The curves in a
  worklet are `Easing.bezierFn` of the tokens' control points;
- the small title's opacity is 0 below a quarter of the collapse and at least 0.01 from there, so that no offset
  leaves both titles at 0 (decision 10);
- a selection's container is a layer of its own in each row, drawn in the scroll's layer's place, at once;
- Home's view gives the list's header the headline and, under it, `Products.emptyState`, whose top padding goes
  from 128dp to what keeps its disc 128dp under the small bar (decision 8). The empty layer under the list goes.
  The header is an element made anew at each draw of Home, which FlashList draws again: it holds no row;
- `type.headlineMediumEmphasized` comes back to `src/styles.ts`; the curves are tokens already there;
- `bun test` cannot load Reanimated: the preload (`src/libs/testing/preload.test_support.ts`) gets the hooks the
  widget calls, each giving what a first draw holds, and its FlashList draws `ListHeaderComponent` already. Home's
  tests then see the headline's and the empty state's elements through the header;
- the medium bar that Home's program drew until 6 December 2026 is in the parent of `1ad1123e`: the headline of
  its `view.tsx` is a start. Its program's part, the collapse in the state, the three measures and the snap, does
  not come back.

The documents that tell of Home's small bar are rewritten, never headed by a note: in `docs/motion.md`, "Home's
top app bar and its FAB" and "Home's medium top app bar" become one section that tells what is drawn, "Home's
rows" loses its decisions 5 and 7, and "A top app bar over what scrolls" no longer names Home; the `views` skill
("Material 3": "Every top app bar is the small one"); the `android-release` skill's table ("An activity
recreated"); `docs/search-products.md`, which says that Home's bar is the small one.

**Done when** Home draws the medium bar as the design tells, and it is seen on the emulator, in a release signed
with the debug key, on the reference at a font of 100% and of 200%, in both themes: the bar at the top, at rest
through the headline and collapsed, with a selection, with no product, with a list a row longer than the screen;
after a change of the theme with the bar collapsed; with TalkBack, one title heard at the top and collapsed; on
the tablet's AVD, turned with the bar collapsed. `docs/motion.md` tells what is drawn, and "Known gaps" in
`AGENTS.md` names the next step for what a phone alone tells.

### See Home's medium top app bar on a phone

**Model and effort.** Opus 5.5, `medium`: measures read and a few constants moved.

**Depends on** "Draw Home's medium top app bar", and on the Galaxy S21 reached by `adb`, with the owner at hand.

**Why.** The design was seen on the emulator alone. Whether a fade trails the scroll, what the frames cost, and
where the two titles hand over, are a phone's to tell (`docs/motion.md`, "Verified, and not", "Not yet seen").
The values of decision 6 are a scratch build's: the owner's eye settles them.

**How.** A release signed with the debug key, with 200 products (`bun run fill-storage 200`):

- the frames, by `dumpsys gfxinfo` reset before each gesture, three runs each: a slow drag across the headline, up
  and down, and a fling from the top and back. With the fades in the program, on 4 December 2026, such a drag lost
  0.7 to 1.9% of its frames, with a 99th percentile of 10 to 20 ms: the widget draws nothing in React, and is to do
  no worse;
- a recording of a slow drag across the headline (`screenrecord`, every frame read back): the fades in step with
  the headline's place, frame by frame;
- the fast flings of "A fast fling, recycled", which the header must not change: no band of the list empty;
- the owner, by hand: the bar at rest through the headline, a fling from the top, a selection started with the bar
  expanded and collapsed. What the owner changes of the handover goes into the widget's constants and into
  decision 6.

**Done when** `docs/motion.md` holds the measures and what the owner saw, its "Not yet seen" loses the bar, and the
gap is gone from `AGENTS.md`.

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
