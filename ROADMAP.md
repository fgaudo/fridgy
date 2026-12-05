# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### The name a scan writes is shown in the field

**Model and effort.** Opus 5.5, `high`: a fix whose cause is not known yet.

**Depends on** no other step.

**Why.** After a scan of a product Open Food Facts knows, the name field stays empty. The page holds the name: "Clear
name" is offered, "From Open Food Facts" stands under the field, and "Add" adds it. The native field never shows it,
and TalkBack hears "Name. Edit box". Seen on the emulator, API 37, a debug build, on 5 December 2026, with the field's
leading icon and without it. The field is told a text other than the one typed by `setTextAndSelection`
(`src/material/text-field.tsx`, since commit e26fc0b6). A clearing and a product added were seen to empty it; a name
written was never seen (the `views` skill, "Screen readers"). A guess, not checked: the answer turns the field from
`Disabled` to `Editable` in the same commit that changes its text, and Fabric runs a view's commands before that
commit's mount items, whose state then sets the field's old text back.

**How.** The host has no webcam: a scratch `BarcodeCamera` in `src/entrypoints/native.tsx`, never committed, that
answers a barcode 1.5 s after the scanner opens, reproduces it (`Channel.concat` of a delayed `Channel.fromEffect`
and `Channel.never`; `8000430133035` is found, as a mozzarella). Find the cause before changing anything. The fix
keeps what the `views` skill says of the field: TalkBack hears each letter once, and the focus stays the field's.

**Done when** on the emulator a scan shows the product's name in the field, and TalkBack hears it; a name typed, a
clearing and a product added still behave as the `views` skill says; the skill's "Screen readers" and the item of
`AGENTS.md`'s "Known gaps" say so.

### Home's row: the category in the disc

The last step of [`docs/product-category.md`](docs/product-category.md), decided with the owner on 5 December 2026:
read it first. It holds the decisions, the tables and the facts checked. The step says here only what to build of
it and how to tell that it is done. Where it finds the design wrong, it corrects the document, and says so in its
commit.

**Model and effort.** Opus 5.5, `medium`.

**Depends on** no other step. The font and the icon's component are there: `categoryIcon` in
`src/material/category-icon.tsx`, its case `generic` for a product with none, and beside it the names a screen reader
hears (`categoryNames`, exported once the row's label reads them). `bun run fill-storage` already gives
each product the category of its food, every category and none among them.

**Why.** The design's decisions 8 and 9, and "Home's row".

**How.**

- The product's disc (`src/material/product-disc.tsx`) has the category's icon as its face, wherever it had the
  day and the month or `∞`. The fridge of the page that adds products draws it too.
- The row: the date under the name, the time left at the end of the date's line, by the design's table. The sign is
  a pure function of the days, tested. The row's label for a screen reader, in words.
- Home's model carries what the row now draws: the category, and whether the date needs its year.
- `docs/freshness.md` is rewritten as the row is now drawn, and `docs/product-flight.md` for the disc. The design's
  first paragraph loses its sentence on what is not built, and the item of `AGENTS.md`'s "Known gaps" that names
  these steps goes.

**Done when** a property holds that the sign never says more time than there is, and a test has each row of the
design's table of signs. On the emulator, with `bun run fill-storage 200`, on the reference screen: the rows at 100%
and at 200%, in the light and in the dark theme, each category's icon and the generic one, an expired product and
one that never expires; with TalkBack, a row heard with its category and its time in words. A fling of the 200
rows is measured again as `docs/testing.md`, "Many products", says, and its figure written there.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

None now.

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
