import type * as Tea from '@fgaudo/effect-tea'
import { stateOf } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import * as fc from 'fast-check'
import * as SnackbarArbitrary from '#app/programs/snackbar/program.test_arbitrary.ts'
import type * as Snackbar from '#app/programs/snackbar/program.ts'
import * as ProductArbitrary from '#domain/product.test_arbitrary.ts'
import * as Domain from '#domain/product.ts'
import { delay } from '#infrastructure/long-press/long-press.test_arbitrary.ts'
import { ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as NonEmptyHashSet from '#libs/collections/non-empty-hash-set.test_arbitrary.ts'
import * as Day from '#libs/dates/day.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.test_arbitrary.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import type { Item } from './list.ts'
import { type Message, program, type State } from './program.ts'
import type { Gesture, Notice, Selection } from './selection.ts'

const Msg = Data.taggedEnum<Message>()

// A small id space, so that selections and product lists overlap often.
const IDS = [1, 2, 3, 4, 5, 6].map(ProductArbitrary.nthId)

export const id: fc.Arbitrary<Domain.ProductId> = fc.constantFrom(...IDS)

export const gesture: fc.Arbitrary<Gesture> = fc.constantFrom('Tap', 'LongPress')

export const product: fc.Arbitrary<Item> = fc.oneof(
  fc.record({ id, product: ProductArbitrary.arbitrary }).map((fields) => ({ _tag: 'Valid', ...fields } as const)),
  fc.record({ id, maybeName: maybe(fc.string()) }).map((fields) => ({ _tag: 'Invalid', ...fields } as const)),
)

/** The products of a list, as the storage lists them: each id once. */
export const products = (constraints: { minLength?: number } = {}): fc.Arbitrary<ReadonlyArray<Item>> =>
  fc.uniqueArray(product, { ...constraints, maxLength: 8, selector: (item) => item.id })

/** A loaded list of those products. */
export const loadedOf = (items: ReadonlyArray<Item>): fc.Arbitrary<State['list']> =>
  fc.constant({ _tag: 'Loaded', items } as const)

export const list: fc.Arbitrary<State['list']> = fc.oneof(
  fc.constant({ _tag: 'Loading' } as const),
  fc.constant({ _tag: 'Failed' } as const),
  products().chain(loadedOf),
)

export const idle: fc.Arbitrary<Selection> = fc.constant({ _tag: 'Idle' } as const)

export const selecting: fc.Arbitrary<Selection> = NonEmptyHashSet.arbitrary(id).map((ids) => (
  { _tag: 'Selecting', ids } as const
))

/** The products of a deletion, when every one of the deleted was one. */
const restorable = maybe(
  fc.tuple(ProductArbitrary.arbitrary, fc.array(ProductArbitrary.arbitrary, { maxLength: 3 })).map((
    [first, rest],
  ) => [first, ...rest] as const),
)

export const deleting: fc.Arbitrary<Selection> = fc.record({
  ids: NonEmptyHashSet.arbitrary(id),
  maybeProducts: restorable,
}).map((fields) => ({ _tag: 'Deleting', ...fields } as const))

export const selection: fc.Arbitrary<Selection> = fc.oneof(idle, selecting, deleting)

export const notice: fc.Arbitrary<Notice> = fc.oneof(
  fc.record({ count: PositiveInteger.arbitrary({ max: 6 }), maybeProducts: restorable }).map((fields) => (
    { _tag: 'Deleted', ...fields } as const
  )),
  fc.constant({ _tag: 'DeleteFailed' } as const),
  fc.constant({ _tag: 'RestoreFailed' } as const),
)

/** The snackbar, standing or not, of the notices Products tells. */
export const snackbar: fc.Arbitrary<Snackbar.State<Notice>> = SnackbarArbitrary.state(notice)

/** Whether a product listed expires: the list is shown only at a known time then. */
export const hasExpiringProduct = (state: Pick<State, 'list'>) =>
  state.list._tag === 'Loaded'
  && state.list.items.some((item) => item._tag === 'Valid' && Opt.isSome(item.product.maybeExpirationDate))

/** Whether the clock runs, and the time is known: while a product listed expires. */
export const clockRuns = hasExpiringProduct

/** Any state of Products' own, with a time exactly while a product listed expires. */
export const own: fc.Arbitrary<State> = fc.tuple(
  fc.record({ list, selection, maybeLongPressDelay: maybe(delay) }),
  zoned,
).map(([state, now]) => ({ ...state, maybeNow: clockRuns(state) ? Opt.some(now) : Opt.none() }))

/** Products' whole state: its own, and its snackbar's. */
export type Whole = Tea.StateOf<typeof program>

/** The whole states of those own states, with those of the snackbar. */
export const wholeOf = (
  owns: fc.Arbitrary<State>,
  snackbars: fc.Arbitrary<Snackbar.State<Notice>> = snackbar,
): fc.Arbitrary<Whole> => fc.tuple(owns, snackbars).map(([own, Snackbar]) => stateOf(program, own, { Snackbar }))

/** Any state. */
export const state: fc.Arbitrary<Whole> = wholeOf(own)

/**
 * A valid product at `now`, due, getting old or later: its day from three days ago to six weeks ahead, or none, and
 * entered up to a year before.
 */
const productAround = (now: DateTime.Zoned): fc.Arbitrary<Domain.Product> =>
  fc.record({ daysLeft: maybe(fc.integer({ min: -3, max: 42 })), daysKept: fc.nat({ max: 365 }) }).map((
    { daysLeft, daysKept },
  ) =>
    Opt.getOrThrow(Domain.fromSnapshot({
      maybeName: Opt.some('Milk'),
      maybeCreationDate: Opt.some(DateTime.toUtc(DateTime.subtract(now, { days: daysKept }))),
      maybeExpirationDate: Opt.some(Opt.map(daysLeft, (days) => Day.addDays(Day.fromDateTime(now), days))),
      maybeCategory: Opt.none(),
    }))
  )

/** The states of a loaded list at a known time, whose products are due, getting old or later at it. */
export const grouped: fc.Arbitrary<Whole> = wholeOf(
  fc.tuple(own, zoned).chain(([base, now]) =>
    fc.uniqueArray(
      fc.oneof(
        {
          weight: 4,
          arbitrary: fc.record({ id, product: productAround(now) }).map((fields): Item => ({
            _tag: 'Valid',
            ...fields,
          })),
        },
        { weight: 1, arbitrary: product },
      ),
      { minLength: 1, maxLength: 8, selector: (item) => item.id },
    ).chain(loadedOf).map((list): State => {
      const state: State = { ...base, list, maybeNow: Opt.some(now) }
      return clockRuns(state) ? state : { ...state, maybeNow: Opt.none() }
    })
  ),
)

/** The states in which the clock runs. */
export const ticking: fc.Arbitrary<Whole> = wholeOf(own.filter(clockRuns))

/** The states in which it does not. */
export const still: fc.Arbitrary<Whole> = wholeOf(own.filter((state) => !clockRuns(state)))

export const stateWith = <K extends keyof State>(key: K, arbitrary: fc.Arbitrary<State[K]>) =>
  wholeOf(fc.tuple(own, arbitrary).map(([base, value]): State => ({ ...base, [key]: value })))

/** What the product storage may send: products valid or not, each id once. */
export const storedProducts: fc.Arbitrary<ReadonlyArray<StoredProduct>> = fc.uniqueArray(
  fc.tuple(id, ProductArbitrary.unvalidatedSnapshot).map(([id, snapshot]) => ({ ...snapshot, id })),
  { maxLength: 8, selector: (stored) => stored.id },
)

/** Any message of Products' own: the snackbar's are tested in its own folder. */
export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.record({ id, by: gesture }).map(Msg.ItemSelected),
  id.map((id) => Msg.EditRequested({ id })),
  fc.record({ id, by: gesture }).map(Msg.ItemDeselected),
  fc.constant(Msg.SelectionCleared()),
  fc.constant(Msg.DeleteStarted()),
  fc.nat({ max: 20 }).map((id) => Msg.UndoRequested({ id })),
  fc.constant(Msg.DeleteFailed()),
  fc.constant(Msg.RestoreFailed()),
  fc.constant(Msg.Deleted()),
  zoned.map((now) => Msg.TimeChanged({ now })),
  delay.map((delay) => Msg.LongPressDelayChanged({ delay })),
  fc.oneof(
    fc.string().map((cause) => Result.fail(new ProductsReadError({ cause }))),
    storedProducts.map((products) => Result.succeed(products)),
  ).chain((result) => zoned.map((now) => Msg.ListChanged({ result, now }))),
)
