import { describe, expect, test } from 'bun:test'
import * as Cause from 'effect/Cause'
import * as Effect from 'effect/Effect'
import * as HttpClientError from 'effect/http/HttpClientError'
import * as HttpClientRequest from 'effect/http/HttpClientRequest'
import * as HttpClientResponse from 'effect/http/HttpClientResponse'
import * as Opt from 'effect/Option'
import * as Schema from 'effect/Schema'
import { foodGroupsKnown, foodGroupsLeftOut } from '#infrastructure/product-lookup/open-food-facts/category.ts'
import { isUnanswered, productDifference, taxonomyDifferences } from './open-food-facts-check.ts'

const request = HttpClientRequest.get('https://world.openfoodfacts.org/api/v2/product/1')

const answered = (status: number) =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.StatusCodeError({
      request,
      response: HttpClientResponse.fromWeb(request, new Response(null, { status })),
    }),
  })

describe('isUnanswered', () => {
  test('is no answer in time, no connection, a 429 and a 5xx', () => {
    expect(isUnanswered(new Cause.TimeoutError())).toBe(true)
    expect(
      isUnanswered(new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request }) })),
    )
      .toBe(true)
    expect(isUnanswered(answered(429))).toBe(true)
    expect(isUnanswered(answered(503))).toBe(true)
  })

  test('is not another status, nor a body the client cannot read', () => {
    expect(isUnanswered(answered(400))).toBe(false)
    expect(isUnanswered(answered(403))).toBe(false)
    expect(isUnanswered(Effect.runSync(Effect.flip(Schema.decodeUnknownEffect(Schema.String)(1))))).toBe(false)
  })
})

/** A taxonomy whose broad groups are those of the table and those left out, with one group under them. */
const taxonomy = Object.fromEntries([
  ...foodGroupsKnown.map((tag) => [tag, {}] as const),
  ...foodGroupsLeftOut.map((tag) => [tag, {}] as const),
  ['en:unknown-food-group-1', {}],
  ['en:poultry', { parents: ['en:meat'] }],
])

describe('taxonomyDifferences', () => {
  test('finds none when the table and the groups left out hold every broad group', () => {
    expect(taxonomyDifferences(taxonomy)).toEqual([])
  })

  test('names a broad group that is neither in the table nor left out', () => {
    expect(taxonomyDifferences({ ...taxonomy, 'en:insects': {} })).toEqual([
      'en:insects, a broad food group, is neither in the table nor left out',
    ])
  })

  test('names a group of the table that the taxonomy lost', () => {
    const { 'en:eggs': _, ...lost } = taxonomy
    expect(taxonomyDifferences(lost)).toEqual(['en:eggs, in the table, is no food group'])
  })
})

describe('productDifference', () => {
  test('finds none when the product maps to the category expected', () => {
    expect(productDifference('dairy', Opt.some({ maybeCategory: Opt.some('dairy') }))).toEqual(Opt.none())
  })

  test('names a product not found, one mapped elsewhere and one with no category', () => {
    expect(Opt.isSome(productDifference('dairy', Opt.none()))).toBe(true)
    expect(productDifference('dairy', Opt.some({ maybeCategory: Opt.some('drinks') })))
      .toEqual(Opt.some('maps to drinks, where dairy is expected'))
    expect(productDifference('dairy', Opt.some({ maybeCategory: Opt.none() })))
      .toEqual(Opt.some('maps to no category, where dairy is expected'))
  })
})
