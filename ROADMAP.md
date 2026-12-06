# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

None now.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

### Home's rows after a drag that Android cancels

**Model and effort.** Opus 5.5, `high`: a fix whose cause is read in the code but not yet seen.

**Depends on** no other step.

**Why.** Home's rows take no press while its list moves (`docs/motion.md`, "Home's rows in a list", decision 5).
Home learns that a drag is over from `onScrollEndDrag`, which `ReactScrollView.kt` (React Native 0.88.1) sends on
`ACTION_UP` only. A drag that ends in `ACTION_CANCEL` sends nothing: Home stays `Dragging`, and the rows take
nothing until the next drag ends. Android cancels a touch when it takes the finger for itself, as the back gesture
does at the screen's edge. To check: whether that happens on the phone, with gesture navigation.

**How.** First see it: drag the list near an edge, then swipe sideways into the back gesture, and tap a row. Two
fingers and exact timings need injected events: the session of 6 December 2026 injected them from a small Java
program run by `app_process`, calling `InputManagerGlobal.injectInputEvent`, as scrcpy does, and did not commit it.
The first finger of a gesture must have the pointer id 0 and the touchscreen's device id, or the list does not
scroll. Then end the drag on the cancel. A timer during the drag cannot: a finger held still on the list is a drag.
React Native's JavaScript `touchcancel` comes at every drag's start too, when the scroll takes the touch.

**Done when** a cancelled drag leaves the rows taking presses, seen on the phone, with a test of the program, and
the known gap in `AGENTS.md` is removed.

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
