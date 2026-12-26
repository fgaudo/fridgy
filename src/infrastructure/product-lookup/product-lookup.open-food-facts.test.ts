import { describe, test } from 'bun:test'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Exit from 'effect/Exit'
import * as Layer from 'effect/Layer'
import * as Opt from 'effect/Option'
import * as Ref from 'effect/Ref'
import * as References from 'effect/References'
import type * as Sql from 'effect/sql'
import * as TestClock from 'effect/testing/TestClock'
import * as fc from 'fast-check'
import { readRow, refuseWrites, writeRow, writeUnreadableRow } from '#infrastructure/storage/barcodes.test_support.ts'
import { BarcodeCache } from '#infrastructure/storage/barcodes.ts'
import * as SqliteMemory from '#infrastructure/storage/sqlite.memory.test_support.ts'
import * as NormalizedString from '#libs/strings/normalized-string.ts'
import { categoryOf } from './open-food-facts/category.ts'
import { normalizeCode, OpenFoodFacts, OpenFoodFactsError, type Product } from './open-food-facts/open-food-facts.ts'
import * as ProductLookupOpenFoodFacts from './product-lookup.open-food-facts.ts'
import { ProductLookup } from './product-lookup.ts'

/** What the server answers for a code. */
type Answer =
  | Readonly<{
    _tag: 'Known'
    name: string
    brands: ReadonlyArray<string>
    maybeQuantity: Opt.Option<string>
    foodGroups: ReadonlyArray<string>
    categories: ReadonlyArray<string>
  }>
  | Readonly<{ _tag: 'Unknown' }>
  | Readonly<{ _tag: 'Unreachable' }>

/** A server answering a test's script: the adapter reaches Open Food Facts through it. */
type Server = Readonly<{
  /** The answer for `code`; counted as a request. */
  answer: (code: string) => Effect.Effect<Answer>
  /** The product's page. */
  productUrl: (code: string) => string
}>

const digits = (length: number) =>
  fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: length, maxLength: length })

/** The codes a scanner reads: EAN-8, UPC-A and EAN-13. */
const barcode = fc.oneof(digits(8), digits(12), digits(13))

/** A text as Open Food Facts' client gives it: never blank, single-spaced, trimmed. */
const text = fc.array(fc.stringMatching(/^[A-Za-z0-9]{1,6}$/), { minLength: 1, maxLength: 3 }).map((words) =>
  words.join(' ')
)

/** Tags as the server gives them: some that give a category, some that do not. */
const tags = fc.array(
  fc.oneof(
    fc.constantFrom('en:milk-and-dairy-products', 'en:meat', 'en:beverages', 'en:dairies', 'en:snacks'),
    fc.constantFrom('en:fish-meat-eggs', 'en:fats-and-sauces', 'en:fats', 'fr:pates-a-tartiner'),
  ),
  { maxLength: 4 },
)

const known = fc.record({
  _tag: fc.constant('Known' as const),
  name: text,
  brands: fc.array(text, { maxLength: 3 }),
  maybeQuantity: fc.option(text).map(Opt.fromNullishOr),
  foodGroups: tags,
  categories: tags,
})

const productUrl = (code: string) => `https://example.org/product/${code}`

/** A server answering `script`'s answer, which the property may change, and the number of requests it heard. */
const scripted = Effect.fnUntraced(function*(first: Answer) {
  const script = yield* Ref.make(first)
  const requests = yield* Ref.make(0)
  const server: Server = {
    answer: () => Effect.andThen(Ref.update(requests, (n) => n + 1), Ref.get(script)),
    productUrl,
  }
  return { server, script, requests: Ref.get(requests) }
})

// The texts the fake server answers are normalized already.
const normalized = (text: string) => Opt.getOrThrow(NormalizedString.fromString(text))

/** The client of Open Food Facts, answering as `server` does. */
const client = (server: Server) =>
  Layer.succeed(OpenFoodFacts, {
    fetchProduct: (code) =>
      Effect.flatMap(server.answer(code), (answer) =>
        answer._tag === 'Unreachable'
          ? Effect.fail(new OpenFoodFactsError({ cause: new Error('Unreachable') }))
          : Effect.succeed(
            answer._tag === 'Unknown'
              ? Opt.none()
              : Opt.some<Product>({
                name: normalized(answer.name),
                brands: answer.brands.map(normalized),
                maybeQuantity: Opt.map(answer.maybeQuantity, normalized),
                foodGroups: answer.foodGroups,
                categories: answer.categories,
              }),
          )),
    productUrl: server.productUrl,
  })

/** The row of `barcode`'s code; none for a barcode that is not one. */
const rowOf = (barcode: string) =>
  Opt.match(normalizeCode(barcode), {
    onNone: () => Effect.succeedNone,
    onSome: readRow,
  })

/** The adapter on a fake client of Open Food Facts, which answers as `server` does, over a database in memory. */
const layer = (server: Server) =>
  ProductLookupOpenFoodFacts.layerOnClient.pipe(
    Layer.provide(client(server)),
    Layer.provideMerge(BarcodeCache.layer),
    Layer.provideMerge(SqliteMemory.layer),
  )

/** Whether an answer is cached for `barcode`. */
const isCached = (barcode: string) => Effect.map(rowOf(barcode), Opt.isSome)

/** Caches, as an earlier version might have, a found product with a blank name. */
const cacheBlankName = Effect.fnUntraced(function*(barcode: string) {
  yield* writeRow({
    barcode: Opt.getOrThrow(normalizeCode(barcode)),
    status: 'found',
    maybeName: Opt.some(' '),
    maybeBrands: Opt.none(),
    maybeQuantity: Opt.none(),
    maybeLanguage: Opt.some('en'),
    maybeFoodGroups: Opt.none(),
    maybeCategories: Opt.none(),
    lookedUpAt: yield* DateTime.now,
  })
})

describe('ProductLookup on Open Food Facts', () => {
  /**
   * Runs `property` on a fresh layer over a fresh server, which answers `first` until the property changes it,
   * under a test clock.
   */
  const check = <A>(
    arbitrary: fc.Arbitrary<readonly [A, Answer]>,
    property: (
      a: A,
      server: Readonly<{ script: Ref.Ref<Answer>; requests: Effect.Effect<number> }>,
    ) => Effect.Effect<boolean, never, ProductLookup | BarcodeCache | Sql.SqlClient.SqlClient>,
  ) =>
    fc.assert(
      fc.asyncProperty(arbitrary, ([a, first]) =>
        Effect.runPromise(
          Effect.gen(function*() {
            const { server, script, requests } = yield* scripted(first)
            return yield* property(a, { script, requests }).pipe(
              Effect.provide(TestClock.layer()),
              Effect.provide(layer(server)),
            )
          }).pipe(
            Effect.timeout('5 seconds'),
            Effect.orDie,
            // Every run builds its storage, which logs that it is ready: only warnings are worth showing.
            Effect.provideService(References.MinimumLogLevel, 'Error'),
          ),
        )),
      { numRuns: 25 },
    )

  const lookup = (barcode: string) => ProductLookup.use(({ lookup }) => lookup(barcode))

  test('a found product answers its name, its first brand, the category of its tags and its page', () =>
    check(fc.tuple(barcode, known), (code, server) =>
      Effect.gen(function*() {
        const answer = yield* Ref.get(server.script)
        if (answer._tag !== 'Known') return false
        const found = yield* Effect.orDie(lookup(code))
        return Opt.isSome(found)
          && found.value.name === answer.name
          && Equal.equals(found.value.maybeBrand, Opt.fromNullishOr(answer.brands[0]))
          && Equal.equals(found.value.maybeCategory, categoryOf(answer.foodGroups, answer.categories))
          && found.value.url.startsWith(productUrl(''))
      })))

  test('a found product is asked for once, under its code and under any code that is the same to the server, at any time', () =>
    check(
      fc.tuple(fc.tuple(barcode, fc.integer({ min: 0, max: 3650 })), known),
      ([code, days], server) =>
        Effect.gen(function*() {
          const first = yield* Effect.orDie(lookup(code))
          yield* TestClock.adjust({ days })
          const again = yield* Effect.orDie(lookup(code))
          const padded = yield* Effect.orDie(lookup(`0${code}`))
          return Opt.isSome(first)
            && Equal.equals(again, first)
            && Equal.equals(padded, first)
            && (yield* server.requests) === 1
        }),
    ))

  test('a product unknown to Open Food Facts is not asked for again for a week, and is then', () =>
    check(fc.tuple(barcode, fc.constant<Answer>({ _tag: 'Unknown' })), (code, server) =>
      Effect.gen(function*() {
        const first = yield* Effect.orDie(lookup(code))
        yield* TestClock.adjust({ days: 6 })
        const again = yield* Effect.orDie(lookup(code))
        const beforeAWeek = yield* server.requests
        yield* TestClock.adjust({ days: 2 })
        yield* Effect.orDie(lookup(code))
        return Opt.isNone(first) && Opt.isNone(again) && beforeAWeek === 1 && (yield* server.requests) === 2
      })))

  test('a product unknown, then added to Open Food Facts, is found once a week has passed', () =>
    check(
      fc.tuple(fc.tuple(barcode, known), fc.constant<Answer>({ _tag: 'Unknown' })),
      ([code, later], server) =>
        Effect.gen(function*() {
          yield* Effect.orDie(lookup(code))
          yield* Ref.set(server.script, later)
          yield* TestClock.adjust({ days: 8 })
          const found = yield* Effect.orDie(lookup(code))
          return Opt.isSome(found) && found.value.name === later.name
        }),
    ))

  test('a product unknown while the clock was ahead is asked for again as soon as the clock is put right', () =>
    check(
      fc.tuple(
        fc.tuple(barcode, fc.integer({ min: 1, max: 3650 * 86_400_000 }), known),
        fc.constant<Answer>({ _tag: 'Unknown' }),
      ),
      ([code, ahead, later], server) =>
        Effect.gen(function*() {
          const now = Date.UTC(2026, 11, 25)
          yield* TestClock.setTime(now + ahead)
          yield* Effect.orDie(lookup(code))
          yield* Ref.set(server.script, later)
          yield* TestClock.setTime(now)
          const found = yield* Effect.orDie(lookup(code))
          return Opt.isSome(found) && found.value.name === later.name
        }),
    ))

  test('a failed request fails, caches nothing, and the next lookup asks again', () =>
    check(
      fc.tuple(fc.tuple(barcode, known), fc.constant<Answer>({ _tag: 'Unreachable' })),
      ([code, later], server) =>
        Effect.gen(function*() {
          const failed = yield* Effect.exit(lookup(code))
          const cached = yield* isCached(code)
          yield* Ref.set(server.script, later)
          const found = yield* Effect.orDie(lookup(code))
          return Exit.isFailure(failed)
            && Opt.contains(
              Exit.findErrorOption(failed).pipe(Opt.map(({ _tag }) => _tag)),
              'ProductLookupError',
            )
            && !cached && Opt.isSome(found) && (yield* server.requests) === 2
        }),
    ))

  test('a barcode that is not digits only answers None, asking nothing and caching nothing', () =>
    check(
      fc.tuple(
        fc.string().filter((code) => !/^\d+$/.test(code)),
        known,
      ),
      (code, server) =>
        Effect.gen(function*() {
          const answer = yield* Effect.orDie(lookup(code))
          return Opt.isNone(answer) && (yield* server.requests) === 0 && !(yield* isCached(code))
        }),
    ))

  test('a cached product answers the category of its cached tags, without a request', () =>
    check(fc.tuple(barcode, known), (code, server) =>
      Effect.gen(function*() {
        yield* writeRow({
          barcode: Opt.getOrThrow(normalizeCode(code)),
          status: 'found',
          maybeName: Opt.some('Le Beurre Tendre'),
          maybeBrands: Opt.some('Elle & Vire'),
          maybeQuantity: Opt.some('250 g'),
          maybeLanguage: Opt.some('it'),
          // Butter's tags: a fat to the food groups, a dairy to the categories.
          maybeFoodGroups: Opt.some(['en:fats-and-sauces', 'en:fats']),
          maybeCategories: Opt.some(['en:dairies', 'en:spreads', 'en:fats']),
          lookedUpAt: yield* DateTime.now,
        })
        const found = yield* Effect.orDie(lookup(code))
        return Opt.isSome(found) && Opt.contains(found.value.maybeCategory, 'dairy')
          && (yield* server.requests) === 0
      })))

  test('a cached product with a blank name is asked for again', () =>
    check(fc.tuple(barcode, known), (code, server) =>
      Effect.gen(function*() {
        yield* cacheBlankName(code)
        const found = yield* Effect.orDie(lookup(code))
        return Opt.isSome(found) && (yield* server.requests) === 1
      })))

  test('a cached row that cannot be read is a miss: the product is asked for, and cached in its place', () =>
    check(fc.tuple(barcode, known), (code, server) =>
      Effect.gen(function*() {
        yield* writeUnreadableRow(Opt.getOrThrow(normalizeCode(code)))
        const found = yield* Effect.orDie(lookup(code))
        const again = yield* Effect.orDie(lookup(code))
        return Opt.isSome(found) && Opt.isSome(again) && (yield* server.requests) === 1
      })))

  test('a product found when the cache cannot be written is answered, and asked for again at the next lookup', () =>
    check(fc.tuple(barcode, known), (code, server) =>
      Effect.gen(function*() {
        yield* refuseWrites
        const found = yield* Effect.orDie(lookup(code))
        const again = yield* Effect.orDie(lookup(code))
        const answer = yield* Ref.get(server.script)
        return answer._tag === 'Known'
          && Opt.isSome(found) && found.value.name === answer.name
          && Opt.isSome(again) && !(yield* isCached(code)) && (yield* server.requests) === 2
      })))
})
