# Design: a product's category

Decided with the owner on 5 December 2026. Read [`AGENTS.md`](../AGENTS.md), the `add-service`, `add-program` and
`views` skills and [`open-food-facts-lookup.md`](open-food-facts-lookup.md) before changing it. The facts about Open
Food Facts were checked against the live server on 5 December 2026 with `curl`, on 52 products; those about Tabler's
package against its version 3.55.0 on the same day.

A product scanned and found on Open Food Facts takes one of nine broad categories, kept with the product and shown as an
icon. A product typed by hand, or one Open Food Facts says nothing general of, has none, and shows a generic icon.

## Decisions

1. **Nine categories, and none**, each told at a glance by its icon. A kind of product with no pictogram that reads at
   once has no category: sauces, oils and spreads. Eggs are their own: the owner found them out of place with dairy.
   Alcohol is with the drinks, salty snacks with the sweet ones, ice cream with both. What is not food has none.
2. **The category is the app's own**, a field of the product, written when it is added. Open Food Facts is asked once,
   at the scan: whatever its API becomes, a stored product keeps its icon.
3. **Only a scan gives a category.** The owner left a choice by hand out, to keep adding a product simple. So a wrong
   category cannot be corrected on a stored product.
4. **A category outlives an edit of the name.** Open Food Facts' names are often edited (`Coca cola can cokes LG`), and
   an icon lost at the first key would make the feature look broken. The name field shows it meanwhile, so that nothing
   is attached unseen.
5. **Two fields of Open Food Facts, the food groups first.** `food_groups_tags` is a small taxonomy the server computes.
   `categories_tags` is what contributors type: long, mixed, and wrong more often. It answers only where the food groups
   say nothing the app can use: butter is a fat there, with oil and ketchup.
6. **A tag the app does not know is no category, never a failure.** The name comes whatever the tags are.
7. **The icons are Tabler's**, the outline ones: Material Symbols has no cheese, milk, carrot or meat. They are drawn on
   the same 24dp grid with a round 2dp stroke, so the two sit together.
8. **The live server is checked every day**, outside the tests: the app cannot tell that the API changed, since it sends
   nothing.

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

## From Open Food Facts' tags to a category

One pure function, `categoryOf`, of the two lists as the server gave them: the only place that knows the tags.

**First, the food groups.** The list goes from the broad group to the specific one (`en:fish-meat-eggs`, `en:meat`,
`en:poultry`). It is read from its last tag to its first, and the first tag in this table decides:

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

A tag that is not in the table is passed over: `en:poultry` leaves the choice to `en:meat`. Some are left out on
purpose:

- `en:fish-meat-eggs`: alone, it does not say which of the three;
- `en:cereals-and-potatoes` and `en:potatoes`: crisps are `en:potatoes` to the server, and would be drawn as bread or as
  a vegetable;
- `en:fats-and-sauces` and what is under it: butter is there, with oil and ketchup;
- `en:baby-foods-and-milks`, and the groups named `en:unknown-food-group-…`.

**Then, when no food group decided, the categories.** The first entry of this list that the product's `categories_tags`
holds decides:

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

It has nothing for `produce`: the categories that name plants (`en:plant-based-foods-and-beverages`,
`en:fruits-and-vegetables-based-foods`) are on ketchup, oil, crisps, pasta and juice alike. What the server says is
sometimes wrong, and the app takes it: a lentil salad came as `en:salty-snacks`.

## Home's row

[`freshness.md`](freshness.md) tells the row. The icon is in the disc, which the owner chose over an icon at the row's
end. A product that never expires has neither date nor sign, only its name: `No expiration` told nothing more, and the
owner found a `∞` in its place noise. The disc that leads the row also enters the fridge of the page that adds products
([`product-flight.md`](product-flight.md)).

## The pages that add and edit a product

On the page that adds products the category is the name's concern (`name.ts`), as the lookup gives both. A product found
gives its category, or none. These drop it: a scan, a key that leaves the name empty, the field's clear button, and a
product added. A category is held only with a name (`Named`), and so only while the name has not been empty since the
lookup that gave it. So a name retyped whole, without emptying the field, keeps the scanned category: the icon says so.

The name field shows it as its leading icon (`add-products.md`, "The name"). The page that edits a product shows the
stored one in the same place, and `Product.edit` keeps it.

## The data

- **The domain**: a product has `maybeCategory`, one of the nine texts. `fromSnapshot` reads a stored text that is no
  category as no category: one a later version wrote, or a damaged one, must not hide the product.
- **The products' store**: a column `category`, text, `NULL` for none. The store does not know what the text means.
- **The cache** (`barcode_lookup`) holds the two lists as JSON arrays of the tags as they came, so that the mapping may
  change without asking the server again.

## The icons

Tabler's outline icons come as a font, `@tabler/icons-webfont`, which `bun run update-icons` copies into the Android
project's assets. It draws an icon by its codepoint, not by its name:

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

The ten are the same from version 3.0.0 to 3.55.0, but Tabler promises nowhere that a codepoint stays: a test compares
them with the installed package's CSS, so that an upgrade that moves one fails. The package's `package.json` has no
`license` field; its `LICENSE` file is MIT's.

## The daily check

`bun run open-food-facts-check`, run every day by `.github/workflows/open-food-facts.yml`, asks the live server through
the app's own client and maps the answer with the app's own function.

- **Six products**, one request each, a few seconds apart, each to be found, with a name that is not blank, in its
  category. The name's text is not compared: anyone may edit it.

  | Barcode         | Product                | Expected | Decided by      |
  | --------------- | ---------------------- | -------- | --------------- |
  | `8000430133035` | Mozzarella             | `dairy`  | the food groups |
  | `5449000000996` | Coca-Cola Original     | `drinks` | the food groups |
  | `8076800195057` | Barilla Spaghetti n. 5 | `grains` | the food groups |
  | `3017620422003` | Nutella                | `snacks` | the food groups |
  | `3154230810131` | Le Bon Paris, a ham    | `meat`   | the food groups |
  | `3451790988677` | Le Beurre Tendre       | `dairy`  | the categories  |

- **The taxonomy of the food groups** (`https://static.openfoodfacts.org/data/taxonomies/food_groups.json`). Every tag
  of the first table must be in it, and every group without a parent must be in the table or in the list left out on
  purpose: a new broad group fails the check.

It fails in one of two ways, and says which. **Unreachable**: a request got no answer, a `429` or a `5xx` three times, a
minute apart, which ends the check. GitHub's runners share their addresses, and Open Food Facts limits and bans by
address. **Changed**: each difference has a line. One product that maps elsewhere was edited by a contributor, and its
expectation is corrected; all of them failing is the API.

A failed run of a scheduled workflow is told by GitHub, by email, to whoever last changed its `cron`. GitHub turns a
scheduled workflow off after 60 days without activity in a public repository, and tells before it does. The check
repairs nothing: a phone keeps the mapping it shipped with until the next release.

## The Open Food Facts API, as verified

Beyond what [`open-food-facts-lookup.md`](open-food-facts-lookup.md) has:

- **`food_groups_tags`** has one to three tags, the broad group first. Every product read had it.
- **Its taxonomy** has 91 groups, 16 of them without a parent: `en:alcoholic-beverages`, `en:baby-foods-and-milks`,
  `en:beverages`, `en:cereals-and-potatoes`, `en:composite-foods`, `en:fats-and-sauces`, `en:fish-meat-eggs`,
  `en:fresh-cheese`, `en:fruits-and-vegetables`, `en:milk-and-dairy-products`, `en:processed-cheese`, `en:salty-snacks`,
  `en:sugary-snacks`, and `en:unknown-food-group-1` to `-3`. The soups are under `en:fruits-and-vegetables`.
- **`categories_tags`** has four to twenty tags or more, in several languages (`fr:pates-a-tartiner`), the broad ones
  first.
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

Seen on the emulator on 5 December 2026 (API 37): Home's row at 100% and at 200%, in both themes, each category's icon
and the generic one; the name field's icon after a scan, its barcode from a scratch camera, which TalkBack reaches
before the field ("Dairy. Image"). TalkBack heard a row as [`freshness.md`](freshness.md), "A screen reader", says. Not
seen: a row in months or years, which `fill-storage` does not write.

Not known: how many products have `food_groups_tags`, since the 52 were found by their category; and whether a fresh
vegetable or fruit sold with a barcode comes as `en:fruits-and-vegetables`.

## Later

- Choosing or correcting a category by hand, on the pages that add and edit a product: nothing stored changes.
- A category for sauces, oils and spreads, once an icon tells it at a glance.
- Home's list filtered by category, and the search reading it ([`search-products.md`](search-products.md)).
- The categories' names in the user's language (`ROADMAP.md`, "Design: the app in the user's language").
