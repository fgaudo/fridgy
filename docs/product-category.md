# Design: a product's category, and Home's row with it

Decided with the owner on 5 December 2026, from mockups of Home's row at 320dp. Read [`AGENTS.md`](../AGENTS.md), the `add-service`, `add-program` and `views` skills, and
[`open-food-facts-lookup.md`](open-food-facts-lookup.md) before building it. Every fact about Open Food Facts below
was checked against the live server on 2026-12-05 with `curl`, and every fact about Tabler's package against its
version 3.55.0 on the same day. Re-check what the code relies on before trusting it.

## What it does

A product scanned and found on Open Food Facts takes one of nine broad categories, kept with the product. Home's
row shows it as an icon in the product's disc. A product typed by hand, or one Open Food Facts says nothing general
of, has no category, and its disc shows a generic icon. The row is drawn again around the icon: the icon in the
disc, the expiration date under the name, the time left at the row's end.

Out of scope: choosing or correcting a category by hand, on any page; filtering, sorting or searching by category; a
category for what is not food; the categories' names and the time's signs in the user's language (see "Later").

## Decisions

1. **Nine categories, and none.** The owner asked for few, each told at a glance by its icon. A kind of product
   with no pictogram that reads at once has no category: sauces, oils and spreads show the generic icon. Eggs are a
   category of their own: the owner found them out of place with dairy. Alcohol is with the drinks, salty snacks
   with the sweet ones, ice cream with both.
2. **The category is the app's own**, a field of the product, written when the product is added. Open Food Facts is
   asked once, at the scan. Whatever its API becomes, a stored product keeps its icon.
3. **Only a scan gives a category.** The owner left a choice by hand out, to keep adding a product simple. So a
   wrong category cannot be corrected on a stored product. On the page that adds products, emptying the name drops
   it.
4. **A category outlives an edit of the name.** Open Food Facts' names are often edited (`Coca cola can cokes LG`),
   and an icon lost at the first key would make the feature look broken. It lasts until the name is emptied, another
   barcode is scanned, or the product is added. The name field shows it meanwhile, so that nothing is attached
   unseen.
5. **Two fields of Open Food Facts, the food groups first.** `food_groups_tags` is a small taxonomy the server
   computes, of broad groups. `categories_tags` is what contributors type: long, mixed, and wrong more often. It
   answers only where the food groups say nothing the app can use: butter is a fat there, with oil and ketchup. Two
   fields also mean that the loss of one leaves most categories.
6. **A tag the app does not know is no category, never a failure.** The name comes whatever the tags are: a key
   missing, or one that is not a list of texts, is an empty list.
7. **The icons are Tabler's**, the outline ones. Material Symbols, the app's icon font, has no cheese, milk, carrot
   or meat. Tabler's are drawn on the same 24dp grid with a round 2dp stroke, as Material Symbols Rounded is, so
   the two sit together.
8. **The icon is in the disc.** The owner chose it over an icon at the row's end. Nothing is lost: the disc's color
   and its ring still tell the urgency, the date moves under the name, and the time left becomes a column of its
   own, Material's trailing supporting text, centered on the row (the owner, 5 December 2026). The name gives it
   the sign's width.
9. **A product that never expires has neither date nor sign**: its row is its name alone, its disc on the plain
   surface. `No expiration` told nothing more, and the owner found a `∞` in its place noise (5 December 2026). A
   screen reader still hears "no expiration".
10. **The live server is checked every day**, outside the tests. The app cannot tell that the API changed: it
    sends nothing. A check that fails on GitHub tells the owner (see "The daily check").

## The categories

| Category  | Read by a screen reader as | Holds                                                          | Icon              |
| --------- | -------------------------- | -------------------------------------------------------------- | ----------------- |
| `dairy`   | Dairy                      | milk, yogurt, cheese, cream, butter, dairy desserts            | `cheese`          |
| `eggs`    | Eggs                       | eggs                                                           | `eggs`            |
| `produce` | Fruit and vegetables       | fruit, vegetables, legumes, dried fruit                        | `carrot`          |
| `meat`    | Meat                       | meat, poultry, cured and cooked meats                          | `meat`            |
| `fish`    | Fish                       | fish and seafood, fresh, smoked or canned                      | `fish`            |
| `grains`  | Bread, pasta and cereals   | bread, pasta, rice, breakfast cereals                          | `bread`           |
| `meals`   | Ready meals                | pizzas, sandwiches, one-dish meals, soups                      | `soup`            |
| `snacks`  | Sweets and snacks          | biscuits, chocolate, sweets, pastries, ice cream, crisps, nuts | `cookie`          |
| `drinks`  | Drinks                     | water, soft drinks, juices, plant milks, beer, wine            | `bottle`          |
| none      | nothing                    | a product typed by hand, or one with no tag below              | `tools-kitchen-2` |

The category's text is what the store keeps (`dairy`).

## From Open Food Facts' tags to a category

One pure function, of the two lists as the server gave them. It is the only place that knows the tags.

**First, the food groups.** The list goes from the broad group to the specific one
(`en:fish-meat-eggs`, `en:meat`, `en:poultry`). It is read from its last tag to its first, and the first tag in this
table decides:

| Tag                                                                       | Category  |
| ------------------------------------------------------------------------- | --------- |
| `en:milk-and-dairy-products`, `en:fresh-cheese`, `en:processed-cheese`    | `dairy`   |
| `en:eggs`                                                                 | `eggs`    |
| `en:ice-cream`, `en:sugary-snacks`, `en:salty-snacks`                     | `snacks`  |
| `en:soups`, `en:fresh-soups`, `en:dehydrated-soups`, `en:composite-foods` | `meals`   |
| `en:fruits-and-vegetables`, `en:legumes`                                  | `produce` |
| `en:meat`, `en:processed-meat`, `en:offals`                               | `meat`    |
| `en:fish-and-seafood`                                                     | `fish`    |
| `en:bread`, `en:cereals`, `en:breakfast-cereals`                          | `grains`  |
| `en:beverages`, `en:alcoholic-beverages`                                  | `drinks`  |

A tag that is not in the table is passed over: `en:poultry` leaves the choice to `en:meat`, `en:cheese` to
`en:milk-and-dairy-products`. Some are left out on purpose:

- `en:fish-meat-eggs`: alone, it does not say which of the three;
- `en:cereals-and-potatoes` and `en:potatoes`: crisps are `en:potatoes` to the server, and would be drawn as bread
  or as a vegetable;
- `en:fats-and-sauces` and what is under it: butter is there, with oil and ketchup;
- `en:baby-foods-and-milks`, and the groups named `en:unknown-food-group-…`.

**Then, when no food group decided, the categories.** The first entry of this list that the product's
`categories_tags` holds decides, in this order:

| Tag                               | Category |
| --------------------------------- | -------- |
| `en:dairies`                      | `dairy`  |
| `en:eggs`                         | `eggs`   |
| `en:meats-and-their-products`     | `meat`   |
| `en:seafood`                      | `fish`   |
| `en:meals`                        | `meals`  |
| `en:beverages`                    | `drinks` |
| `en:frozen-desserts`, `en:snacks` | `snacks` |
| `en:breads`, `en:pastas`          | `grains` |

So butter and cream are `dairy`, eggs `eggs` and crisps `snacks`. Ketchup and oil have no category. The list has
nothing for `produce`: the categories that name plants (`en:plant-based-foods-and-beverages`,
`en:fruits-and-vegetables-based-foods`) are on ketchup, oil, crisps, pasta and juice alike.

What the server says is sometimes wrong, and the app takes it: a lentil salad came as `en:salty-snacks`.

## Home's row

Material's two-line list item, 72dp at least, as today. Read from its start:

- **The disc**, 40dp, with its ring, its colors and its 50dp slot as [`freshness.md`](freshness.md) has them. Its
  face is the category's icon, 24dp, in the disc's `on` color, or the generic icon. A product that never expires has
  its icon on `surfaceContainerHighest`. A selected row's disc is the check, and stored data that is not a product
  has the error's icon, as today.
- **The name**, on one line, as wide as the time left leaves it.
- **Under it, the date**: `Expires Dec 8`, the day as `Day.format` writes it with the short month. The year is
  added when it is not today's (`Expires Dec 8, 2027`). Once past it is `Expired Dec 4`, in `error`. A product that
  never expires has no date.
- **At the row's end, the time left**, Material's trailing supporting text: `labelSmall` in `onSurfaceVariant`,
  centered on the row as the disc is:

  | Days to the expiration day | Sign                                             |
  | -------------------------- | ------------------------------------------------ |
  | 0                          | `today`                                          |
  | 1 to 13                    | `1d` to `13d`                                    |
  | 14 to 62                   | `2w` to `8w`, whole weeks                        |
  | 63 to 729                  | `2mo` to `24mo`, whole spans of 30 days          |
  | 730 or more                | `2y` and up, whole spans of 365 days             |
  | past                       | the same count, then `ago`, in `error`: `1d ago` |
  | no expiration              | none                                             |

  The count is rounded down: the sign never says more time than there is. It is a rough distance, and the date
  beside it is exact. The days are the calendar's, as [`dates.md`](dates.md) counts them.

With a large font the date wraps under itself, and the row grows. The disc and the sign stay centered on it.

A screen reader hears the words, never the sign: the name, the category's name, the date, the time left
(`today`, `tomorrow`, `in 3 days`, `in 3 weeks`, `2 days ago`, `no expiration`) and, with a ring, the share of its
time left. A product without a category has no category read.

The row has one text more than today's. Its cost on a fling is measured again at 200 products
([`testing.md`](testing.md), "Many products").

The fridge of the page that adds products draws the disc that leads the row
([`product-flight.md`](product-flight.md)): the category's icon flies in, in the colors of the days left.

## The pages that add and edit a product

The category is the name's concern on the page that adds products (`name.ts`): the lookup gives both.

- A product found gives its category, or none.
- A scan drops the category held, as it empties the name.
- A key typed keeps it, unless it leaves the name empty.
- The field's clear button drops it.
- A product added drops it, with the name.

The invariant `update` keeps: a category is held only while the name has not been empty since the lookup that gave
it. The product the page describes takes it (`Product.make`).

The name field shows the category held as a leading icon, Material's: 24dp, 12dp from the field's edge, the text
16dp after it. A screen reader reaches it as an image named by the category. A field with no category has no leading
icon, as today. A name retyped whole, without emptying the field, keeps the scanned category: the icon says so, and
the clear button drops it.

The page that edits a product shows the stored category in the same place. It cannot change it: `Product.edit`
keeps it.

## The data

- **The domain** (`src/domain/`). A category is one of the nine texts. A product has `maybeCategory`: `make` takes
  it, `edit` keeps it, and the snapshot carries it. `fromSnapshot` reads a stored text that is no category as no
  category: a category a later version wrote, or a damaged one, must not hide the product.
- **The products' store.** A column `category`, text, `NULL` for none, in the first migration, which no
  release holds yet. The list reads it, and the writes write it. The store does not know what the text means.
- **The client** (`src/infrastructure/open-food-facts/`). `fields` asks for `food_groups_tags` and
  `categories_tags` too. The product it answers carries both lists as they came. The function that maps them to a
  category lives beside it.
- **The cache** (`barcode_lookup`). Two columns hold the two lists as JSON arrays of the tags as they came, so
  that the mapping may change without asking the server again. They go into the first migration too: no release
  has cached a row without them.
- **The lookup.** `FoundProduct` gains `maybeCategory`, from the cache's row or from the answer.

The attribution on the About page says `Product names and categories from Open Food Facts`. What a scan sends is
what it sent: the barcode, the language, the IP address.

## The icons

Tabler's outline icons come as a font, `@tabler/icons-webfont`. `bun run update-icons` copies its TrueType file
into the Android project's assets, beside Material Symbols, and it is not committed either. A component of
`src/material/` draws a category's icon. It has cases of its own, as the product's disc has: `src/material/` does
not import the domain.

Tabler's font draws an icon by its codepoint, not by its name:

| Icon              | Codepoint |
| ----------------- | --------- |
| `cheese`          | `U+EF26`  |
| `eggs`            | `U+F500`  |
| `carrot`          | `U+F21C`  |
| `meat`            | `U+EF12`  |
| `fish`            | `U+EF2B`  |
| `bread`           | `U+EFA3`  |
| `soup`            | `U+EF2E`  |
| `cookie`          | `U+FDB1`  |
| `bottle`          | `U+EF0B`  |
| `tools-kitchen-2` | `U+EEFF`  |

Tabler promises nowhere that a codepoint stays. A test reads the installed package's CSS and compares the ten, so
that an upgrade that moves one fails.

The About page lists the licenses of the JavaScript in the bundle and of the Android libraries. A font copied into
the assets is in neither list: Material Symbols (Apache-2.0) is not attributed today. Both fonts are listed with
this change.

## The daily check

A command, `bun run open-food-facts-check`, run every day by a workflow of its own on GitHub. It asks the live
server through the app's own client and maps the answer with the app's own function.

- **Six products**, one request each, a few seconds apart:

  | Barcode         | Product                | Expected | Decided by      |
  | --------------- | ---------------------- | -------- | --------------- |
  | `8000430133035` | Mozzarella             | `dairy`  | the food groups |
  | `5449000000996` | Coca-Cola Original     | `drinks` | the food groups |
  | `8076800195057` | Barilla Spaghetti n. 5 | `grains` | the food groups |
  | `3017620422003` | Nutella                | `snacks` | the food groups |
  | `3154230810131` | Le Bon Paris, a ham    | `meat`   | the food groups |
  | `3451790988677` | Le Beurre Tendre       | `dairy`  | the categories  |

  Each must be found, with a name that is not blank, and map to its category. The name's text is not compared:
  anyone may edit it.
- **The taxonomy of the food groups**
  (`https://static.openfoodfacts.org/data/taxonomies/food_groups.json`), after the products. Every tag of the first
  table must be in it. Every group without a parent must be in the table or in the list left out on purpose: a new
  broad group fails the check.

One product that maps elsewhere was edited by a contributor: its expectation is corrected. All of them failing is
the API. The check tells the two apart in what it prints.

A request that gets no answer, a `429` or a `5xx` is tried three times in all, a minute apart, and the first one
that never gets an answer ends the check. GitHub's runners
share their addresses, and Open Food Facts limits and bans by address. A check that never reached the server fails
too, and says that it is unreachable, not changed.

A failed run of a scheduled workflow is told by GitHub, by email, to whoever last changed its `cron`. GitHub turns
a scheduled workflow off after 60 days without activity in a public repository, and tells before it does. A
scheduled run starts from the default branch, and late when GitHub is busy.

The check finds a change; it repairs nothing. A phone keeps the mapping it shipped with until the next release.

## The Open Food Facts API, as verified

Beyond what [`open-food-facts-lookup.md`](open-food-facts-lookup.md) has. Verified on 2026-12-05, on 52 products.

- `fields=food_groups_tags,categories_tags` adds two arrays of texts to `product`.
- **`food_groups_tags`** has one to three tags, the broad group first:
  `["en:milk-and-dairy-products","en:cheese"]`, `["en:fish-meat-eggs","en:meat","en:poultry"]`,
  `["en:alcoholic-beverages"]`. Every product read had it.
- **Its taxonomy** has 91 groups, 16 of them without a parent: `en:alcoholic-beverages`, `en:baby-foods-and-milks`,
  `en:beverages`, `en:cereals-and-potatoes`, `en:composite-foods`, `en:fats-and-sauces`, `en:fish-meat-eggs`,
  `en:fresh-cheese`, `en:fruits-and-vegetables`, `en:milk-and-dairy-products`, `en:processed-cheese`,
  `en:salty-snacks`, `en:sugary-snacks`, and `en:unknown-food-group-1` to `-3`. Two of them are cheeses, though
  `en:cheese` is under `en:milk-and-dairy-products`: they are `dairy` in the first table. The soups (`en:soups`,
  `en:fresh-soups`, `en:dehydrated-soups`) are under `en:fruits-and-vegetables`.
- **`categories_tags`** has four to twenty tags or more, in several languages (`fr:pates-a-tartiner`,
  `pt:bebidas cafeína`), the broad ones first.
- **What the two say of a product**, as read:

  | Product          | `food_groups_tags`                                | In `categories_tags`                                    |
  | ---------------- | ------------------------------------------------- | ------------------------------------------------------- |
  | butter           | `en:fats-and-sauces`, `en:fats`                   | `en:dairies`, `en:fats`, `en:spreads`                   |
  | eggs             | `en:fish-meat-eggs`, `en:eggs`                    | `en:eggs-and-their-products`, `en:eggs`                 |
  | ham              | `en:fish-meat-eggs`, `en:processed-meat`          | `en:meats-and-their-products`                           |
  | canned tuna      | `en:fish-meat-eggs`, `en:fish-and-seafood`, …     | `en:seafood`                                            |
  | ketchup          | `en:fats-and-sauces`, `en:dressings-and-sauces`   | `en:fruits-and-vegetables-based-foods`, `en:condiments` |
  | olive oil        | `en:fats-and-sauces`, `en:fats`                   | `en:plant-based-foods`, `en:fats`                       |
  | potato crisps    | `en:cereals-and-potatoes`, `en:potatoes`          | `en:snacks`, `en:salty-snacks`                          |
  | ice cream        | `en:milk-and-dairy-products`, `en:ice-cream`      | `en:desserts`, `en:frozen-desserts`, not `en:dairies`   |
  | canned beans     | `en:fruits-and-vegetables`, `en:vegetables`       | `en:legumes-and-their-products`, `en:canned-foods`      |
  | filled pasta     | `en:cereals-and-potatoes`, `en:cereals`           | `en:meals`, `en:pastas`                                 |
  | frozen pizza     | `en:composite-foods`, `en:pizza-pies-and-quiches` | `en:meals`, `en:frozen-foods`                           |
  | fruit juice      | `en:beverages`, `en:sweetened-beverages`          | `en:beverages`, `en:plant-based-foods-and-beverages`    |
  | beer             | `en:alcoholic-beverages`                          | `en:beverages`, `en:alcoholic-beverages`                |
  | a jam, mistagged | `en:sugary-snacks`, `en:sweets`                   | `en:wines`, `en:alcoholic-beverages`, with `en:jams`    |

- **The search endpoint** (`/api/v2/search`) at times answers `503` with an HTML page. The check does not use it.

## Verified, and not

Home's row was seen on the emulator on 2026-12-05, API 37, a release signed with the debug key, on the reference,
with `bun run fill-storage 200`: at 100% and at 200%, in the light and the dark theme, a row selected, each
category's icon and the generic one, expired rows and rows that never expire. At 200% the date wraps under itself,
the disc and the time left stay centered, and a long name is cut sooner than at 100%. TalkBack 17 heard
"Milk, Dairy, Expired Nov 30, 5 days ago", "Pesto alla genovese 6, Expires Dec 7, in 2 days, 100% of its time
left" (no category) and "Carrots 9, Fruit and vegetables, no expiration". Its fling, on the emulator and on a
phone, is in
[`testing.md`](testing.md), "Many products". Not seen: a row in months or years, which `fill-storage` does not
write; the table of signs is tested.

The name field's icon was seen on the emulator on 2026-12-05, API 37, a debug build, on the reference at 100% and at
200%. The barcodes came from a scratch adapter of the camera, the host having no webcam, and were looked up on the
live server. After a scan of the mozzarella, the field showed the cheese, 12dp from its edge, and kept it as a name
was typed; the page that edits the product added showed it too. At 200% the icon stays 24dp, centered on the field
as the clear button is, which puts both a little above the text's line. TalkBack 17 heard "Dairy. Image" by touch,
and before the field when swiping. The name the scan wrote was shown beside the icon once the field took its
text from `value` again; a scan over a name typed replaced both, and a product added emptied the field.

Not measured: how many products have `food_groups_tags`. Every one of the 52 read had it, and they were found by
their category, so they say little of a product entered with a name alone.

Not known: whether a fresh vegetable or a fresh fruit sold with a barcode comes as `en:fruits-and-vegetables`. The
ones read were a compote and canned beans.

Tabler's font file itself was read with fontTools on 2026-12-05, version 3.55.0: `dist/fonts/tabler-icons.ttf` maps
the ten codepoints to the glyphs named as the icons, each 1000 units wide on an em of 1000, ascent 900, descent 100.
Its CSS and its README draw by codepoint, and the ten codepoints are the same from version 3.0.0 to 3.55.0. Its
`package.json` has no `license` field; its `LICENSE` file is MIT's.

## Later, not in this change

- Choosing or correcting a category by hand, on the pages that add and edit a product. The category is the app's
  own field, so nothing stored changes.
- A category for sauces, oils and spreads, once an icon tells it at a glance.
- Home's list filtered by category, and the search reading it ([`search-products.md`](search-products.md)).
- The categories' names and the time's signs in the user's language, with the rest of the app's texts
  (`ROADMAP.md`, "Design: the app in the user's language").
