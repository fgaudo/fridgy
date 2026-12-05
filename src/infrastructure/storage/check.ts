// What every store relies on from a database engine: a write reads back, and each open list hears of it. On
// op-sqlite the second is the update hook's, which no test reaches: `bun run storage-check` runs this on the
// emulator (`docs/testing.md`). The stores' own tests say the rest, on the tests' engine.
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as Queue from 'effect/Queue'
import * as Result from 'effect/Result'
import * as Product from '#domain/product.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { DateOrderStore } from './date-order.ts'
import { ProductStore, type StoredProducts } from './products.ts'

/** What the check's build logs when every step happened, for the command that reads the log. */
export const PASSED = 'Storage check passed'

/** What the check's build logs when a step did not happen, with the cause. */
export const FAILED = 'Storage check failed'

/** A step that did not happen in time: the engine stayed silent, or read back something else. */
export class StorageCheckFailed extends Data.TaggedError('StorageCheckFailed')<{
  readonly step: string
  readonly cause?: unknown
}> {
  override get message() {
    return `Not in time: ${this.step}`
  }
}

/** The first value of `queue` that `isReached` accepts, or `StorageCheckFailed` for `step` once `within` has passed. */
const waitFor = <A>(
  queue: Queue.Dequeue<A>,
  step: string,
  within: Duration.Input,
  isReached: (value: A) => Effect.Effect<boolean, StorageCheckFailed>,
) => {
  const next: Effect.Effect<void, StorageCheckFailed> = Queue.take(queue).pipe(
    Effect.flatMap(isReached),
    Effect.flatMap((reached) => reached ? Effect.void : next),
  )
  return Effect.timeoutOrElse(next, {
    duration: within,
    orElse: () => Effect.fail(new StorageCheckFailed({ step })),
  })
}

/**
 * A product added, edited and deleted, and a setting changed, each read back by the list open since the start.
 * The product's expiration is removed by the edit and its row deleted with the product, by the schema's trigger:
 * each table the lists watch is written by an insert, an update and a delete. Each step waits at most `within`.
 */
export const check = Effect.fn('StorageCheck')(function*(within: Duration.Input) {
  const products = yield* ProductStore
  const dateOrder = yield* DateOrderStore
  const lists = yield* Queue.unbounded<StoredProducts>()
  const orders = yield* Queue.unbounded<DateOrder.DateOrder>()
  yield* Effect.forkScoped(Channel.runForEach(products.changes, (list) => Queue.offer(lists, list)))
  yield* Effect.forkScoped(Channel.runForEach(dateOrder.changes, (order) => Queue.offer(orders, order)))
  const listed = (step: string, isReached: (list: ReadonlyArray<Product.Product>) => boolean) =>
    waitFor(lists, step, within, (list) =>
      Result.match(list, {
        onFailure: (cause) => Effect.fail(new StorageCheckFailed({ step, cause })),
        onSuccess: (stored) =>
          Effect.succeed(isReached(stored.flatMap((row) => Opt.toArray(Product.fromSnapshot(row))))),
      }))
  const holds = (product: Product.Product) => (list: ReadonlyArray<Product.Product>) =>
    list.some((listed) => Equal.equals(listed, product))
  yield* listed('the first list', () => true)
  const zone = DateTime.zoneMakeNamedUnsafe('UTC')
  const creationDate = DateTime.setZone(yield* DateTime.now, zone)
  const made = Product.make({
    name: 'Storage check',
    creationDate,
    maybeExpirationDate: Opt.some(Day.addDays(Day.fromDateTime(creationDate), 3)),
    maybeCategory: Opt.some('dairy'),
  })
  if (Opt.isNone(made)) return yield* Effect.die('The check makes a product that breaks a rule of a product')
  const product = made.value
  const [id] = yield* products.insertAll([Product.toSnapshot(product)]).pipe(
    Effect.mapError((cause) => new StorageCheckFailed({ step: 'the product added', cause })),
  )
  if (id === undefined) return yield* Effect.die('insertAll answered no id for the product it stored')
  yield* listed('the product added', holds(product))
  const edited = Product.edit(product, { name: 'Storage check, edited', maybeExpirationDate: Opt.none() }, zone)
  if (Opt.isNone(edited)) return yield* Effect.die('The check edits a product into one that breaks a rule')
  yield* products.update(id, Product.toSnapshot(edited.value)).pipe(
    Effect.mapError((cause) => new StorageCheckFailed({ step: 'the product edited', cause })),
  )
  yield* listed('the product edited', holds(edited.value))
  yield* products.deleteAll([id]).pipe(
    Effect.mapError((cause) => new StorageCheckFailed({ step: 'the product deleted', cause })),
  )
  yield* listed('the product deleted', (list) => !holds(edited.value)(list))
  const first = yield* Queue.take(orders).pipe(
    Effect.timeoutOrElse({
      duration: within,
      orElse: () => Effect.fail(new StorageCheckFailed({ step: 'the first date order' })),
    }),
  )
  const other = DateOrder.next(first)
  yield* dateOrder.set(other).pipe(
    Effect.mapError((cause) => new StorageCheckFailed({ step: 'the date order set', cause })),
  )
  yield* waitFor(orders, 'the date order set', within, (order) => Effect.succeed(order === other))
}, Effect.scoped)
