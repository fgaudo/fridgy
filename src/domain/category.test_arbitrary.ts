import * as fc from 'fast-check'
import { all, type Category } from './category.ts'

export const arbitrary: fc.Arbitrary<Category> = fc.constantFrom(...all)

/** Texts that name no category: a later version's, a damaged one, or anything else. */
export const otherText: fc.Arbitrary<string> = fc.oneof(
  fc.string(),
  arbitrary.map((category) => category.toUpperCase()),
  arbitrary.map((category) => ` ${category}`),
).filter((text) => !(all as ReadonlyArray<string>).includes(text))
