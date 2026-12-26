// What every store relies on from a database engine: a write reads back, each open list hears of it, and a write
// that finds no room left fails as an error. On op-sqlite the last two are up to the client written here, which no
// test reaches: `bun run storage-check` runs this on the emulator (`docs/testing.md`). The stores' own tests say the
// rest, on the tests' engine.
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as Queue from 'effect/Queue'
import * as Result from 'effect/Result'
import * as SqlClient from 'effect/sql/SqlClient'
import * as Product from '#domain/product.ts'
import * as DateOrder from '#libs/dates/date-order.ts'
import * as Day from '#libs/dates/day.ts'
import { DateOrderStore } from './date-order.ts'
import { ProductStore, type StoredProducts } from './products.ts'
import { ProductSchema } from './schema.ts'

/** What the check's build logs when every step happened, for the command that reads the log. */
export const PASSED = 'Storage check passed'

/** What the check's build logs when a step did not happen, with the cause. */
export const FAILED = 'Storage check failed'

/** A step that did not happen: the engine stayed silent, answered an error, or read back something else. */
export class StorageCheckFailed extends Data.TaggedError('StorageCheckFailed')<{
  readonly step: string
  readonly cause?: unknown
}> {
  override get message() {
    return `Did not happen: ${this.step}`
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

/** More products than have room for a date in the pages they fill: on wa-sqlite the 7th is refused. */
const CROWD = 400

/** Pages enough for all the check writes, for `PRAGMA max_page_count`. */
const ROOM = 1_000_000

/** Whether a write failed for want of room (`SQLITE_FULL`), in SQLite's words, and not for any other reason. */
const isFull = (error: unknown): boolean =>
  error instanceof Error && (error.message.includes('database or disk is full') || isFull(error.cause))

/**
 * A product added, edited and deleted, and a setting changed, each read back by the list open since the start.
 * The products' table is written by an insert, an update and a delete.
 *
 * Then the storage is left with no room, and refuses two writes that leave the transaction in the two ways there are.
 * A statement that writes one row, and has no `RETURNING`, ends the whole transaction by itself. The stores' only one
 * in a transaction is a delete: a full disk refuses it, but it takes no new page, and new pages are all that is
 * refused here. So the check has its own, a date given to a product. Products added undo their statement alone, since
 * it has a `RETURNING` and writes columns that are `NOT NULL`: the transaction is still open, and nothing of it must
 * stay.
 *
 * Each write, and each list waited for, takes at most `within`. A statement that never answers holds the check for
 * good: its transaction cannot be rolled back.
 */
export const check = Effect.fn('StorageCheck')(function*(within: Duration.Input) {
  const sql = yield* SqlClient.SqlClient
  const products = yield* ProductStore
  const dateOrder = yield* DateOrderStore
  const lists = yield* Queue.unbounded<StoredProducts>()
  const orders = yield* Queue.unbounded<DateOrder.DateOrder>()
  yield* Effect.forkScoped(Channel.runForEach(products.changes, (list) => Queue.offer(lists, list)))
  yield* Effect.forkScoped(Channel.runForEach(dateOrder.changes, (order) => Queue.offer(orders, order)))
  const listed = (
    step: string,
    isReached: (list: ReadonlyArray<Product.Product>) => boolean,
    from: Queue.Dequeue<StoredProducts> = lists,
  ) =>
    waitFor(from, step, within, (list) =>
      Result.match(list, {
        onFailure: (cause) => Effect.fail(new StorageCheckFailed({ step, cause })),
        onSuccess: (stored) =>
          Effect.succeed(isReached(stored.flatMap((row) => Opt.toArray(Product.fromSnapshot(row))))),
      }))
  const holds = (product: Product.Product) => (list: ReadonlyArray<Product.Product>) =>
    list.some((listed) => Equal.equals(listed, product))
  const inTime = <A, E>(step: string, effect: Effect.Effect<A, E>) =>
    Effect.timeoutOrElse(effect, {
      duration: within,
      orElse: () => Effect.fail(new StorageCheckFailed({ step })),
    })
  const written = <A, E>(step: string, write: Effect.Effect<A, E>) =>
    inTime(step, Effect.mapError(write, (cause) => new StorageCheckFailed({ step, cause })))
  const refused = <A, E>(step: string, write: Effect.Effect<A, E>) =>
    Effect.flip(inTime(step, write)).pipe(
      Effect.mapError((cause) => new StorageCheckFailed({ step, cause })),
      Effect.filterOrFail(isFull, (cause) => new StorageCheckFailed({ step, cause })),
    )
  yield* listed('the first list', () => true)
  const zone = DateTime.zoneMakeNamedUnsafe('UTC')
  const creationDate = DateTime.setZone(yield* DateTime.now, zone)
  const expirationDate = Day.addDays(Day.fromDateTime(creationDate), 3)
  const made = Product.make({
    name: 'Storage check',
    creationDate,
    maybeExpirationDate: Opt.some(expirationDate),
    maybeCategory: Opt.some('dairy'),
  })
  if (Opt.isNone(made)) return yield* Effect.die('The check makes a product that breaks a rule of a product')
  const product = made.value
  const [id] = yield* written('the product added', products.insertAll([Product.toSnapshot(product)]))
  if (id === undefined) return yield* Effect.die('insertAll answered no id for the product it stored')
  yield* listed('the product added', holds(product))
  const edited = Product.edit(product, { name: 'Storage check, edited', maybeExpirationDate: Opt.none() }, zone)
  if (Opt.isNone(edited)) return yield* Effect.die('The check edits a product into one that breaks a rule')
  const undated = Product.toSnapshot(edited.value)
  yield* written('the product edited', products.update(id, undated))
  yield* listed('the product edited', holds(edited.value))
  yield* written('the product deleted', products.deleteAll([id]))
  yield* listed('the product deleted', (list) => !holds(edited.value)(list))
  const first = yield* written('the first date order', Queue.take(orders))
  const other = DateOrder.next(first)
  yield* written('the date order set', dateOrder.set(other))
  yield* waitFor(orders, 'the date order set', within, (order) => Effect.succeed(order === other))
  const crowd = Array.from({ length: CROWD }, () => undated)
  const ids = yield* written('many products added', products.insertAll(crowd))
  // Never less than the pages there are: 1 leaves the database no page more.
  const setRoom = (pages: number) => Effect.orDie(sql.unsafe(`PRAGMA max_page_count = ${pages}`))
  yield* setRoom(1)
  const { table, columns } = ProductSchema
  const giveDate = (id: Product.ProductId) =>
    sql`UPDATE ${sql(table)} SET ${sql(columns.expirationDate)} = ${expirationDate} WHERE ${sql(columns.id)} = ${id}`
  // One row at a time, and no `RETURNING`: SQLite may undo any other statement alone, and leave the transaction open.
  // A `ROLLBACK` then tells the two apart: it must fail, with no transaction to end.
  const ended = Effect.flip(sql.unsafe('ROLLBACK')).pipe(
    Effect.mapError((cause) => new StorageCheckFailed({ step: 'the transaction ended by the date refused', cause })),
  )
  yield* refused(
    'dates refused with no room left',
    sql.withTransaction(
      Effect.tapError(Effect.forEach(ids, giveDate, { discard: true }), (error) => isFull(error) ? ended : Effect.void),
    ),
  )
  yield* refused('products refused with no room left', products.insertAll(crowd))
  const lateLists = yield* Queue.unbounded<StoredProducts>()
  yield* Effect.forkScoped(Channel.runForEach(products.changes, (list) => Queue.offer(lateLists, list)))
  yield* listed(
    'the list read with no room left',
    (list) => list.length === CROWD && list.every((listed) => Equal.equals(listed, edited.value)),
    lateLists,
  )
  yield* setRoom(ROOM)
  yield* written('products added with room again', products.insertAll(crowd))
  yield* listed('products added with room again', (list) => list.length === 2 * CROWD, lateLists)
}, Effect.scoped)
