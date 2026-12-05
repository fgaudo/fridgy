import type * as Arr from 'effect/Array'
import * as _Schema from 'effect/Schema'

/**
 * A product's broad category, of nine, told at a glance by its icon (`docs/product-category.md`). The text is what
 * a storage keeps.
 */
export const Schema = _Schema.Literals([
  'dairy',
  'eggs',
  'produce',
  'meat',
  'fish',
  'grains',
  'meals',
  'snacks',
  'drinks',
])

export type Category = typeof Schema.Type

/** Every category. */
export const all: Arr.NonEmptyReadonlyArray<Category> = Schema.literals

/** The category `text` names; `None` for any other text. */
export const fromText = _Schema.decodeUnknownOption(Schema)
