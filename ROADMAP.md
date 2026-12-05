# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

The five steps build [`docs/product-category.md`](docs/product-category.md), decided with the owner on 5 December
2026: read it first. It holds the decisions, the tables and the facts checked. A step says here only what to build
of it and how to tell that it is done. Where a step finds the design wrong, it corrects the document, and says so in
its commit.

### A product's category, in the domain and the store

**Model and effort.** Opus 5.5, `high`: the domain's invariants, and a migration.

**Depends on** no other step.

**Why.** The design's decisions 2 and 6, and "The data". Nothing a user sees changes yet.

**How.**

- The domain: a category, one of the eight texts of the design's table, with its test arbitrary. `Product` gains
  `maybeCategory`. `make` takes it, `edit` keeps it, `toSnapshot` carries it. `UnvalidatedSnapshot` has the stored
  text, none when there is none or it is not text. `fromSnapshot` reads a text that is no category as no category:
  the product stays valid.
- The store: the column `category` on `product`, text, `NULL` for none, in `schema.ts` and in a new migration,
  `0000002_…`. The list reads it, `insertAll` and `update` write it.
- Every caller of `Product.make` passes no category for now.
- `bun run fill-storage` gives its products a category in turn, the eight and none, so that the last step has rows
  to look at.

**Done when** the domain's tests hold these as properties: a product's snapshot, read back, is the same product,
category included; a stored text that is no category gives the product without one; `edit` never changes the
category. The store's test writes and reads a category and its absence. `bun run storage-check` passes on the
emulator, as `docs/testing.md` asks after a change of the migrations.

### The category from Open Food Facts

**Model and effort.** Opus 5.5, `high`: a decoding that must never fail the name, and the cache's migration.

**Depends on** "A product's category, in the domain and the store".

**Why.** The design's decisions 5 and 6, "From Open Food Facts' tags to a category" and "The data".

**How.**

- Check the facts of the design's "The Open Food Facts API, as verified" again with `curl` before relying on them,
  and bring their date up.
- The client asks for `food_groups_tags` and `categories_tags`. Its product carries both lists. A key missing, or
  one that is not a list of texts, is an empty list: the name's decoding does not change.
- The function from the two lists to a category, with the design's two tables, beside the client.
- The cache: two columns for the lists, as JSON arrays, in a migration, `0000003_…`, that also empties the table.
- The lookup: `FoundProduct` gains `maybeCategory`, from a cached row as from an answer. The page that adds products
  ignores it until its own step.
- The About page's attribution says `Product names and categories from Open Food Facts`.
- `docs/open-food-facts-lookup.md` tells the request, the cache and the answer as they now are.

**Done when** the mapping's test has each row of the design's table of products: butter and eggs are `dairy`,
crisps and ice cream `snacks`, ketchup and olive oil nothing. A property holds that whatever the two keys contain,
the product's name comes as before. The client's test has an answer recorded from the live server with the two keys.
The lookup's test reads a category from the cache without a request. `bun run storage-check` passes on the emulator.

### The daily check of Open Food Facts

**Model and effort.** Opus 5.5, `medium`.

**Depends on** "The category from Open Food Facts": the check runs the app's client and its mapping.

**Why.** The design's decision 10 and "The daily check". The lookup of a name has run the same risk since it was
written.

**How.**

- A command of `scripts/cli.ts`, `open-food-facts-check`, and `bun run open-food-facts-check`. It reads the design's
  six products through the app's client, and the taxonomy of the food groups. It is no test: `bun run test` reaches
  no server.
- What it prints tells three outcomes apart: all as expected; unreachable (no answer, a `429` or a `5xx`, after
  three tries a minute apart); changed, with each product or tag that differs. The last two fail the command.
- A workflow of its own, `.github/workflows/open-food-facts.yml`: a `schedule`, once a day and off the hour, and
  `workflow_dispatch`. It reads the repository and writes nothing.
- `docs/testing.md` gains the layer: when it runs, what it covers and what it does not. `README.md` lists the
  command.

**Done when** the command passes against the live server. With one expectation made wrong in a scratch change, not
committed, it fails and names that product. With the base URL pointed at a host that does not answer, it fails as
unreachable. The owner has run the workflow once from GitHub's page after the push, and it passed: write here that
it is still to do if the step ends before.

### The category on the pages that add and edit a product

**Model and effort.** Opus 5.5, `high`: the page's state and its invariant, by the runtime's guide.

**Depends on** "The category from Open Food Facts".

**Why.** The design's decisions 3, 4 and 7, "The pages that add and edit a product" and "The icons".

**How.**

- The font: `@tabler/icons-webfont` as a dependency. `bun run update-icons` copies its
  `dist/fonts/tabler-icons.ttf` into the Android project's assets, not committed, as Material Symbols is. Android
  reads TrueType: nothing is decompressed.
- A component of `src/material/` that draws a category's icon by its codepoint, with cases of its own, the generic
  one included. A test compares the nine codepoints with `dist/tabler-icons.css` of the installed package.
- `outlinedTextField` gains Material's leading icon.
- The page that adds products holds the category in the name's concern, by the five rules of the design, and the
  product it makes takes it. Its model shows the category held, and its view draws it in the field.
- The page that edits a product shows the stored category in the field.
- The About page lists both fonts with their licenses. Its lists are generated from the bundle's packages and from
  Gradle's libraries, and a font copied into the assets is in neither: decide how a font enters, and say it in
  `scripts/licenses.ts`. Tabler's `package.json` has no `license` field, which the generation refuses for a package
  of the bundle; its `LICENSE` file is MIT's.
- The documents that say the app ships one icon font: `src/README.md`, `README.md`, the `views` and
  `android-release` skills. `docs/add-products.md`, `docs/edit-product.md` and `docs/open-food-facts-lookup.md` for
  the field and the invariant.

**Done when** the page's tests have one test for each of the five rules, and a property: after any messages, a
category is held only while the name has not been empty since the lookup that gave it. A test of the root, as a
user, scans a product, edits its name, adds it, and finds its category stored. On the emulator, on the reference
screen at 100% and at 200%, a barcode scanned shows its icon in the field, and TalkBack names it.

### Home's row: the category in the disc

**Model and effort.** Opus 5.5, `medium`.

**Depends on** "A product's category, in the domain and the store", for the rows of `fill-storage`, and on "The
category on the pages that add and edit a product", for the font and the icon's component.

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
