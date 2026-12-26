// Home's list: the stored products, as of the latest change of the storage, `Loading` until the first
// and `Failed` when it could not be read. The rows are shown in groups, by their status at the list's time.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import type * as Category from '#domain/category.ts'
import * as Domain from '#domain/product.ts'
import { ProductStore, type ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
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
  /**
   * `now` is the time the products are shown at, in the device's zone: when they were read, then the clock's last tick.
   * It is kept up to date only while one of them expires (`clock.ts`).
   */
  Loaded: Readonly<{ items: ReadonlyArray<Item>; now: DateTime.Zoned }>
}>

export type Message = Data.TaggedEnum<{
  /** With the time it was read at. */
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

export type ProductViewModel = Data.TaggedEnum<{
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
export type HeaderViewModel = Readonly<{ _tag: 'Header'; group: Group; count: PositiveInteger.PositiveInteger }>

export type RowViewModel = ProductViewModel | HeaderViewModel

export type ListViewModel = Data.TaggedEnum<{
  /** Until the list is known. */
  Initial: object
  Error: object
  Empty: object
  Available: Readonly<{
    deletion: Selection.Deletion
    total: PositiveInteger.PositiveInteger
    /** The products listed, in their groups, and the groups' headers. */
    rows: Arr.NonEmptyReadonlyArray<RowViewModel>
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

const entryAt = (now: DateTime.Zoned) => (item: Item): Entry =>
  Match.valueTags(item, {
    Invalid: ({ id, maybeName }): Entry => ({ _tag: 'Invalid', id, maybeName }),
    Valid: ({ id, product }): Entry => ({ _tag: 'Valid', id, product, status: Status.statusAt(now, product) }),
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

/** The groups that have rows, at `now`: a row changes group at midnight only (`Domain.expirationStatus`). */
const sectionsAt = (now: DateTime.Zoned, items: ReadonlyArray<Item>): ReadonlyArray<Section> => {
  const listed = Arr.map(items, entryAt(now))
  return Arr.flatMap(GROUPS, (group) => {
    const entries = listed.filter((entry) => groupOf(entry) === group)
    return Arr.isReadonlyArrayNonEmpty(entries) ? [{ group, entries }] : []
  })
}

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

/**
 * The list with those items, read at `now`. The same items leave the very same list, its time included. Others take
 * the later of the two times: the list's may be days old, if nothing in it expires, and the clock may have ticked since
 * the read.
 */
const loaded = (list: List, items: ReadonlyArray<Item>, now: DateTime.Zoned): List =>
  list._tag !== 'Loaded'
    ? { _tag: 'Loaded', items, now }
    : Equal.equals(items, list.items)
    ? list
    : { _tag: 'Loaded', items, now: DateTime.max(now, list.now) }

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  // The selection follows the list.
  ListChanged: ({ result, now }) => (state) => {
    const list: List = Result.match(result, {
      onFailure: () => ({ _tag: 'Failed' }),
      onSuccess: (stored) => loaded(state.list, Arr.map(stored, validate), now),
    })
    const next = Selection.listChanged({ ...state, list })
    // The storage sends the list again as Home is shown again. A change that changes nothing is the very same state.
    return Equal.equals(next.state, state) ? { ...next, state } : next
  },
})

export const viewModel = (state: State): ListViewModel => {
  if (state.list._tag === 'Loading') {
    return { _tag: 'Initial' }
  }
  if (state.list._tag === 'Failed') {
    return { _tag: 'Error' }
  }
  const { items, now } = state.list
  if (!Arr.isReadonlyArrayNonEmpty(items)) {
    return { _tag: 'Empty' }
  }
  const productOf = (entry: Entry): ProductViewModel =>
    Match.valueTags(entry, {
      Invalid: ({ id, maybeName }): ProductViewModel => ({
        _tag: 'Invalid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, false),
        maybeName,
      }),
      Valid: ({ id, product, status }): ProductViewModel => ({
        _tag: 'Valid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, true),
        name: product.name,
        maybeCategory: product.maybeCategory,
        status,
      }),
    })
  const rows = Arr.flatMap(sectionsAt(now, items), ({ group, entries }): ReadonlyArray<RowViewModel> => [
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
    rows,
  }
}
