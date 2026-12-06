# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

Nothing yet.

## Any time

None of these holds the steps above up. One that waits for a step says so.

### Decide: Home's top app bar, medium with its snap or small and pinned

**Model and effort.** Fable 5.2, `high`: a design, weighed with the owner.

**Depends on** no other step. The owner is asked first: the small bar gives up the headline. What the snap costs a
tap after a fling is measured in `docs/motion.md` ("Home's rows", decision 5): no more than about 15 ms.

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
