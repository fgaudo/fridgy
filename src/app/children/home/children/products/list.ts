// The list of `Products`: the stored products, as of the latest change of the storage, `Loading` until the first
// and `Failed` when it could not be read. The rows are shown in groups, by their status at the clock's time.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import { pipe } from 'effect/Function'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import type * as Category from '#domain/category.ts'
import * as Domain from '#domain/product.ts'
import { ProductStore, type ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import * as Clock from './clock.ts'
import type { State, Transition } from './program.ts'
import * as Selection from './selection.ts'
import * as Status from './status.ts'

export type Item = Data.TaggedEnum<{
  /** Stored, but not a valid product: it can still be selected and deleted. */
  Invalid: Readonly<{ id: Domain.ProductId; maybeName: Opt.Option<string> }>
  Valid: Readonly<{ id: Domain.ProductId; product: Domain.Product }>
}>

const Item = Data.taggedEnum<Item>()

export type List = Data.TaggedEnum<{
  Loading: object
  Failed: object
  Loaded: Readonly<{ items: ReadonlyArray<Item> }>
}>

export type Message = Data.TaggedEnum<{
  /** With the time it was read at, which a product that expires is shown at until the clock ticks. */
  ListChanged: { result: Result.Result<ReadonlyArray<StoredProduct>, ProductsReadError>; now: DateTime.Zoned }
}>

const Message = Data.taggedEnum<Message>()

export type Key = 'changes'

/**
 * The groups of the list, in their order, each in the storage's order, by date: what has expired, what is due, what is
 * getting old, and the rest (`docs/freshness.md`, "The order").
 */
export type Group = 'Expired' | 'Due' | 'GettingOld' | 'Fresh'

const GROUPS: ReadonlyArray<Group> = ['Expired', 'Due', 'GettingOld', 'Fresh']

export type ProductModel = Data.TaggedEnum<{
  Invalid: Readonly<{ id: Domain.ProductId; selection: Selection.ItemSelection; maybeName: Opt.Option<string> }>
  Valid: Readonly<
    {
      id: Domain.ProductId
      selection: Selection.ItemSelection
      name: string
      maybeCategory: Opt.Option<Category.Category>
      status: Status.ProductStatus
    }
  >
}>

/** A group's header, with how many products it lists. */
export type HeaderModel = Readonly<{ _tag: 'Header'; group: Group; count: PositiveInteger.PositiveInteger }>

export type RowModel = ProductModel | HeaderModel

export type ListModel = Data.TaggedEnum<{
  /** Until the list is known. */
  Initial: object
  Error: object
  Empty: object
  Available: Readonly<{
    deletion: Selection.Deletion
    total: PositiveInteger.PositiveInteger
    /** How long a row is held before it is selected: `None` until the system has told it, a moment after Home shows. */
    maybeLongPressDelay: Opt.Option<Duration.Duration>
    /** The products listed, in their groups, and the groups' headers. */
    rows: Arr.NonEmptyReadonlyArray<RowModel>
  }>
}>

// Stored data that is not a product can still be selected and deleted, by its id.
const validate = (stored: StoredProduct): Item =>
  Opt.match(Domain.fromSnapshot(stored), {
    onNone: () => Item.Invalid({ id: stored.id, maybeName: stored.maybeName }),
    onSome: (product) => Item.Valid({ id: stored.id, product }),
  })

/** An item as its row shows it: a valid product with its status at the time shown. */
type Entry = Data.TaggedEnum<{
  Invalid: Readonly<{ id: Domain.ProductId; maybeName: Opt.Option<string> }>
  Valid: Readonly<{ id: Domain.ProductId; product: Domain.Product; status: Status.ProductStatus }>
}>

/** The entry of an item at the time the clock told: `None` for a product that expires while it has not ticked. */
const entryOf = (maybeNow: Opt.Option<DateTime.Zoned>) => (item: Item): Opt.Option<Entry> =>
  Match.valueTags(item, {
    Invalid: ({ id, maybeName }): Opt.Option<Entry> => Opt.some({ _tag: 'Invalid', id, maybeName }),
    Valid: ({ id, product }): Opt.Option<Entry> =>
      Opt.map(Status.maybeStatusAt(maybeNow, product), (status) => ({ _tag: 'Valid', id, product, status })),
  })

// Stored data that is not a product needs no attention of its freshness.
const groupOf = (entry: Entry): Group => {
  if (entry._tag === 'Invalid') {
    return 'Fresh'
  }
  switch (entry.status._tag) {
    case 'Stale':
    case 'ExpiredYesterday':
      return 'Expired'
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
      return 'Due'
    case 'GettingOld':
      return 'GettingOld'
    case 'Fresh':
    case 'Everlasting':
      return 'Fresh'
  }
}

/** A group of the list, and its rows. */
type Section = Readonly<{ group: Group; entries: Arr.NonEmptyReadonlyArray<Entry> }>

/**
 * The groups that have rows, at the time the clock told: `None` when a product expires at no known time. The groups
 * depend on the time: a row changes group at midnight only (`Domain.expirationStatus`).
 */
const sectionsOf = (
  items: ReadonlyArray<Item>,
  maybeNow: Opt.Option<DateTime.Zoned>,
): Opt.Option<ReadonlyArray<Section>> =>
  Opt.map(Opt.all(Arr.map(items, entryOf(maybeNow))), (listed) =>
    Arr.flatMap(GROUPS, (group) => {
      const entries = listed.filter((entry) => groupOf(entry) === group)
      return Arr.isReadonlyArrayNonEmpty(entries) ? [{ group, entries }] : []
    }))

export const changes: Tea.Subscription<Message, ProductStore | DateTime.CurrentTimeZone> = Channel.unwrap(
  Effect.map(
    Effect.service(ProductStore),
    ({ changes }) =>
      Channel.mapEffect(
        changes,
        (result) => Effect.map(DateTime.nowInCurrentZone, (now) => Message.ListChanged({ result, now })),
      ),
  ),
)

export const subscriptions: ReadonlyArray<Key> = ['changes']

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  // The selection and the clock follow the list.
  ListChanged: ({ result, now }) => (state) => {
    const list: List = Result.match(result, {
      onFailure: () => ({ _tag: 'Failed' }),
      onSuccess: (stored) => ({ _tag: 'Loaded', items: Arr.map(stored, validate) }),
    })
    const next = pipe(
      { state: { ...state, list } },
      Tea.andThen(Selection.listChanged),
      Tea.andThen(Clock.listChanged(now)),
    )
    // The storage sends the list again as Home is shown again. A change that changes nothing is the very same state.
    return Equal.equals(next.state, state) ? { ...next, state } : next
  },
})

export const model = (state: State): ListModel => {
  if (state.list._tag === 'Loading') {
    return { _tag: 'Initial' }
  }
  if (state.list._tag === 'Failed') {
    return { _tag: 'Error' }
  }
  const { items } = state.list
  if (!Arr.isReadonlyArrayNonEmpty(items)) {
    return { _tag: 'Empty' }
  }
  const maybeSections = sectionsOf(items, state.maybeNow)
  if (Opt.isNone(maybeSections)) {
    return Tea.defect('A product that expires is listed at no known time: the list brings the time with it')
  }
  const productOf = (entry: Entry): ProductModel =>
    Match.valueTags(entry, {
      Invalid: ({ id, maybeName }): ProductModel => ({
        _tag: 'Invalid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, false),
        maybeName,
      }),
      Valid: ({ id, product, status }): ProductModel => ({
        _tag: 'Valid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, true),
        name: product.name,
        maybeCategory: product.maybeCategory,
        status,
      }),
    })
  const rows = Arr.flatMap(maybeSections.value, ({ group, entries }): ReadonlyArray<RowModel> => [
    { _tag: 'Header', group, count: PositiveInteger.makeUnsafe(entries.length) },
    ...Arr.map(entries, productOf),
  ])
  if (!Arr.isReadonlyArrayNonEmpty(rows)) {
    return Tea.defect('A list with products has no rows: each product is a row of its group')
  }
  return {
    _tag: 'Available',
    deletion: Selection.deletionOf(state.selection),
    total: PositiveInteger.makeUnsafe(items.length),
    maybeLongPressDelay: state.maybeLongPressDelay,
    rows,
  }
}
