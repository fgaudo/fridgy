// From Open Food Facts' tags to the app's category: the only place that knows the tags. The tables and why they are
// so are `docs/product-category.md`, "From Open Food Facts' tags to a category".
import * as Arr from 'effect/Array'
import * as Opt from 'effect/Option'
import type { Category } from '#domain/category.ts'

// A food group not here is passed over: `foodGroupsLeftOut` on purpose, with `en:potatoes` and what is under
// `en:fats-and-sauces`.
const byFoodGroup: ReadonlyMap<string, Category> = new Map([
  ['en:milk-and-dairy-products', 'dairy'],
  // Cheeses, though the taxonomy gives them no parent.
  ['en:fresh-cheese', 'dairy'],
  ['en:processed-cheese', 'dairy'],
  ['en:eggs', 'eggs'],
  ['en:ice-cream', 'snacks'],
  ['en:sugary-snacks', 'snacks'],
  ['en:salty-snacks', 'snacks'],
  ['en:soups', 'meals'],
  ['en:fresh-soups', 'meals'],
  ['en:dehydrated-soups', 'meals'],
  ['en:composite-foods', 'meals'],
  ['en:fruits-and-vegetables', 'produce'],
  ['en:legumes', 'produce'],
  ['en:meat', 'meat'],
  ['en:processed-meat', 'meat'],
  ['en:offals', 'meat'],
  ['en:fish-and-seafood', 'fish'],
  ['en:bread', 'grains'],
  ['en:cereals', 'grains'],
  ['en:breakfast-cereals', 'grains'],
  ['en:beverages', 'drinks'],
  ['en:alcoholic-beverages', 'drinks'],
])

/** The food groups the table knows. */
export const foodGroupsKnown: ReadonlyArray<string> = [...byFoodGroup.keys()]

/** The broad food groups the table leaves out on purpose: alone, each says too little, or the wrong thing. */
export const foodGroupsLeftOut: ReadonlyArray<string> = [
  'en:fish-meat-eggs',
  'en:cereals-and-potatoes',
  'en:fats-and-sauces',
  'en:baby-foods-and-milks',
]

/** `en:unknown-food-group-1` and the like, left out on purpose too. */
export const isUnknownFoodGroup = (tag: string) => tag.startsWith('en:unknown-food-group-')

// In order: the first one the product holds decides.
const byCategoryTag: ReadonlyArray<readonly [string, Category]> = [
  ['en:dairies', 'dairy'],
  ['en:eggs', 'eggs'],
  ['en:meats-and-their-products', 'meat'],
  ['en:seafood', 'fish'],
  ['en:meals', 'meals'],
  ['en:beverages', 'drinks'],
  ['en:frozen-desserts', 'snacks'],
  ['en:snacks', 'snacks'],
  ['en:breads', 'grains'],
  ['en:pastas', 'grains'],
]

/**
 * The category of a product whose `food_groups_tags` and `categories_tags` are `foodGroups` and `categories`, as
 * the server gave them. The food groups go from the broad to the specific: the most specific one known decides.
 * `None` when no tag is known.
 */
export const categoryOf = (
  foodGroups: ReadonlyArray<string>,
  categories: ReadonlyArray<string>,
): Opt.Option<Category> =>
  Opt.orElse(
    Arr.findFirst(Arr.reverse(foodGroups), (tag) => Opt.fromNullishOr(byFoodGroup.get(tag))),
    () => {
      const held = new Set(categories)
      return Opt.map(Arr.findFirst(byCategoryTag, ([tag]) => held.has(tag)), ([, category]) => category)
    },
  )
