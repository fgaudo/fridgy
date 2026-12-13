// The daily check of Open Food Facts (`docs/product-category.md`, "The daily check"): what it expects of the live
// server, and how it reads what the server answers.
import * as Cause from 'effect/Cause'
import * as HttpClientError from 'effect/http/HttpClientError'
import * as Opt from 'effect/Option'
import * as Schema from 'effect/Schema'
import type { Category } from '#domain/category.ts'
import {
  foodGroupsKnown,
  foodGroupsLeftOut,
  isUnknownFoodGroup,
} from '#infrastructure/product-lookup/open-food-facts/category.ts'

/** Six products, each with the category it maps to and the table that decides it. */
export const expectations: ReadonlyArray<
  Readonly<{ code: string; product: string; category: Category; decidedBy: 'food groups' | 'categories' }>
> = [
  { code: '8000430133035', product: 'Mozzarella', category: 'dairy', decidedBy: 'food groups' },
  { code: '5449000000996', product: 'Coca-Cola Original', category: 'drinks', decidedBy: 'food groups' },
  { code: '8076800195057', product: 'Barilla Spaghetti n. 5', category: 'grains', decidedBy: 'food groups' },
  { code: '3017620422003', product: 'Nutella', category: 'snacks', decidedBy: 'food groups' },
  { code: '3154230810131', product: 'Le Bon Paris, a ham', category: 'meat', decidedBy: 'food groups' },
  { code: '3451790988677', product: 'Le Beurre Tendre', category: 'dairy', decidedBy: 'categories' },
]

export const TAXONOMY_URL = 'https://static.openfoodfacts.org/data/taxonomies/food_groups.json'

/** The taxonomy of the food groups, as far as the check reads it: each tag, with its parents when it has any. */
export const Taxonomy = Schema.Record(
  Schema.String,
  Schema.Struct({ parents: Schema.optionalKey(Schema.Array(Schema.String)) }),
)

/**
 * Whether a request's failure is one the server may yet answer: no answer in time, no connection, a `429` or a
 * `5xx`. Any other failure is an answer the client cannot read.
 */
export const isUnanswered = (cause: unknown): boolean =>
  Cause.isTimeoutError(cause) || (HttpClientError.isHttpClientError(cause) && (
    cause.reason._tag === 'TransportError'
    || (cause.reason._tag === 'StatusCodeError'
      && (cause.reason.response.status === 429 || cause.reason.response.status >= 500))
  ))

/** What differs between the taxonomy and the table of food groups, one line each; empty when nothing does. */
export const taxonomyDifferences = (taxonomy: typeof Taxonomy.Type): ReadonlyArray<string> => [
  ...foodGroupsKnown.filter((tag) => !(tag in taxonomy)).map((tag) => `${tag}, in the table, is no food group`),
  ...Object.entries(taxonomy)
    .filter(([tag, { parents = [] }]) =>
      parents.length === 0 && !foodGroupsKnown.includes(tag) && !foodGroupsLeftOut.includes(tag)
      && !isUnknownFoodGroup(tag)
    )
    .map(([tag]) => `${tag}, a broad food group, is neither in the table nor left out`),
]

/**
 * What differs between what the server says of a product and what is expected of it; `None` when nothing does.
 * The name is not compared: anyone may edit it.
 */
export const productDifference = (
  expected: Category,
  found: Opt.Option<Readonly<{ maybeCategory: Opt.Option<Category> }>>,
): Opt.Option<string> =>
  Opt.match(found, {
    onNone: () => Opt.some('not found, or found without a name'),
    onSome: ({ maybeCategory }) =>
      Opt.contains(maybeCategory, expected) ? Opt.none() : Opt.some(
        `maps to ${Opt.getOrElse(maybeCategory, () => 'no category')}, where ${expected} is expected`,
      ),
  })
