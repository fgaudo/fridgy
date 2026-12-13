import { describe, expect, test } from 'bun:test'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import type { Category } from '#domain/category.ts'
import { categoryOf } from './category.ts'

// The design's table of products (`docs/product-category.md`, "The Open Food Facts API, as verified"): the tags
// each one had, as read from the live server on 2026-12-05.
const products: ReadonlyArray<
  readonly [string, ReadonlyArray<string>, ReadonlyArray<string>, Opt.Option<Category>]
> = [
  ['butter', ['en:fats-and-sauces', 'en:fats'], ['en:dairies', 'en:fats', 'en:spreads'], Opt.some('dairy')],
  ['eggs', ['en:fish-meat-eggs', 'en:eggs'], ['en:eggs-and-their-products', 'en:eggs'], Opt.some('eggs')],
  ['ham', ['en:fish-meat-eggs', 'en:processed-meat'], ['en:meats-and-their-products'], Opt.some('meat')],
  ['canned tuna', ['en:fish-meat-eggs', 'en:fish-and-seafood'], ['en:seafood'], Opt.some('fish')],
  [
    'ketchup',
    ['en:fats-and-sauces', 'en:dressings-and-sauces'],
    ['en:fruits-and-vegetables-based-foods', 'en:condiments'],
    Opt.none(),
  ],
  ['olive oil', ['en:fats-and-sauces', 'en:fats'], ['en:plant-based-foods', 'en:fats'], Opt.none()],
  ['potato crisps', ['en:cereals-and-potatoes', 'en:potatoes'], ['en:snacks', 'en:salty-snacks'], Opt.some('snacks')],
  [
    'ice cream',
    ['en:milk-and-dairy-products', 'en:ice-cream'],
    ['en:desserts', 'en:frozen-desserts'],
    Opt.some('snacks'),
  ],
  [
    'canned beans',
    ['en:fruits-and-vegetables', 'en:vegetables'],
    ['en:legumes-and-their-products', 'en:canned-foods'],
    Opt.some('produce'),
  ],
  ['filled pasta', ['en:cereals-and-potatoes', 'en:cereals'], ['en:meals', 'en:pastas'], Opt.some('grains')],
  [
    'frozen pizza',
    ['en:composite-foods', 'en:pizza-pies-and-quiches'],
    ['en:meals', 'en:frozen-foods'],
    Opt.some('meals'),
  ],
  [
    'fruit juice',
    ['en:beverages', 'en:sweetened-beverages'],
    ['en:beverages', 'en:plant-based-foods-and-beverages'],
    Opt.some('drinks'),
  ],
  ['beer', ['en:alcoholic-beverages'], ['en:beverages', 'en:alcoholic-beverages'], Opt.some('drinks')],
  [
    'a jam, mistagged',
    ['en:sugary-snacks', 'en:sweets'],
    ['en:wines', 'en:alcoholic-beverages', 'en:jams'],
    Opt.some('snacks'),
  ],
]

// Every tag either table knows.
const known = [
  'en:milk-and-dairy-products',
  'en:fresh-cheese',
  'en:processed-cheese',
  'en:eggs',
  'en:ice-cream',
  'en:sugary-snacks',
  'en:salty-snacks',
  'en:soups',
  'en:fresh-soups',
  'en:dehydrated-soups',
  'en:composite-foods',
  'en:fruits-and-vegetables',
  'en:legumes',
  'en:meat',
  'en:processed-meat',
  'en:offals',
  'en:fish-and-seafood',
  'en:bread',
  'en:cereals',
  'en:breakfast-cereals',
  'en:beverages',
  'en:alcoholic-beverages',
  'en:dairies',
  'en:meats-and-their-products',
  'en:seafood',
  'en:meals',
  'en:frozen-desserts',
  'en:snacks',
  'en:breads',
  'en:pastas',
]

/** A tag neither table knows. */
const unknown = fc.oneof(
  fc.constantFrom('en:fish-meat-eggs', 'en:cereals-and-potatoes', 'en:potatoes', 'en:fats-and-sauces', 'EN:MEAT'),
  fc.string(),
).filter((tag) => !known.includes(tag))

const tags = fc.array(fc.oneof(fc.constantFrom(...known), unknown), { maxLength: 6 })

/** `list` with `extra` put in at the places `at` picks. */
const interleave = (list: ReadonlyArray<string>, extra: ReadonlyArray<string>, at: ReadonlyArray<number>) => {
  const out = [...list]
  extra.forEach((tag, i) => out.splice((at[i] ?? 0) % (out.length + 1), 0, tag))
  return out
}

describe('categoryOf', () => {
  for (const [product, foodGroups, categories, category] of products) {
    test(`maps ${product} to ${Opt.getOrElse(category, () => 'no category')}`, () => {
      expect(categoryOf(foodGroups, categories)).toEqual(category)
    })
  }

  test('a cheese the taxonomy gives no parent is dairy', () => {
    expect(categoryOf(['en:fresh-cheese'], [])).toEqual(Opt.some('dairy'))
    expect(categoryOf(['en:processed-cheese'], [])).toEqual(Opt.some('dairy'))
  })

  test('reads the food groups from the most specific: poultry under meat is meat', () => {
    expect(categoryOf(['en:fish-meat-eggs', 'en:meat', 'en:poultry'], [])).toEqual(Opt.some('meat'))
  })

  test('a food group known decides, whatever the categories', () => {
    fc.assert(fc.property(tags, tags, tags, (foodGroups, others, categories) => {
      const decided = categoryOf(foodGroups, [])
      fc.pre(Opt.isSome(decided))
      expect(categoryOf(foodGroups, categories)).toEqual(decided)
      expect(categoryOf(foodGroups, others)).toEqual(decided)
    }))
  })

  test('a tag neither table knows changes nothing, wherever it is', () => {
    const extra = fc.array(unknown, { maxLength: 4 })
    const places = fc.array(fc.nat(), { minLength: 4, maxLength: 4 })
    fc.assert(fc.property(tags, tags, extra, extra, places, (foodGroups, categories, moreGroups, more, at) => {
      expect(categoryOf(interleave(foodGroups, moreGroups, at), interleave(categories, more, at)))
        .toEqual(categoryOf(foodGroups, categories))
    }))
  })

  test('no tag known is no category', () => {
    fc.assert(fc.property(fc.array(unknown), fc.array(unknown), (foodGroups, categories) => {
      expect(categoryOf(foodGroups, categories)).toEqual(Opt.none())
    }))
  })
})
