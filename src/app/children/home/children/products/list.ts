// The list of `Products`: the stored products, as of the latest change of the storage, `Loading` until the first
// and `Failed` when it could not be read. A change brings rows in, which arrive, and takes rows out, which leave,
// until they have settled. The rows are shown in groups, by their status at the clock's time.
import * as Tea from '@fgaudo/effect-tea'
import * as Arr from 'effect/Array'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Equal from 'effect/Equal'
import { pipe } from 'effect/Function'
import * as HashSet from 'effect/HashSet'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import type * as Category from '#domain/category.ts'
import * as Domain from '#domain/product.ts'
import { ProductStore, type ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import { duration } from '#libs/material-motion/durations.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import { after } from '#libs/timers/timers.ts'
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

/**
 * A row the storage no longer lists, kept after the row it followed (or first) while it closes its place: the rows
 * under it rise, rather than jump to their new place.
 */
export type Departure = Readonly<{ item: Item; maybeAfter: Opt.Option<Domain.ProductId> }>

export type List = Data.TaggedEnum<{
  Loading: object
  Failed: object
  Loaded: Readonly<{
    items: ReadonlyArray<Item>
    /** The ids a change brought into a list already shown, until they have arrived. A first list appears whole. */
    arrivals: HashSet.HashSet<Domain.ProductId>
    /** The rows that changes took out of the list, in the order they were shown, until they have left. */
    departures: ReadonlyArray<Departure>
  }>
}>

type Loaded = Data.TaggedEnum.Value<List, 'Loaded'>

export type Message = Data.TaggedEnum<{
  ListChanged: { result: Result.Result<ReadonlyArray<StoredProduct>, ProductsReadError> }
  /** The arriving rows have opened their place, and the leaving ones closed theirs. */
  RowsSettled: object
}>

const Message = Data.taggedEnum<Message>()

/** The settling timer is keyed by the ids arriving and leaving: a new one starts it anew. */
type Settle = Data.TaggedEnum<{
  Settling: { arrivals: HashSet.HashSet<Domain.ProductId>; departures: HashSet.HashSet<Domain.ProductId> }
}>

const Settle = Data.taggedEnum<Settle>()

export type Key = 'changes' | Settle

/** Whether a row opens its place, has it, or closes it. */
export type Presence = 'Arriving' | 'Listed' | 'Leaving'

/** How the rows that stay move: after a row arriving, which opens its place, or one leaving, which closes it. */
export type Settling = 'Still' | 'Opening' | 'Closing'

/**
 * The groups of the list, in their order, each in the storage's order, by date: what is due, under no header, what is
 * getting old, and the rest, `Later` (`docs/freshness.md`, "The order").
 */
export type Group = 'Due' | 'GettingOld' | 'Later'

/** A group drawn under its header. */
export type Heading = Exclude<Group, 'Due'>

const GROUPS: ReadonlyArray<Group> = ['Due', 'GettingOld', 'Later']

export type ProductModel = Data.TaggedEnum<{
  Invalid: Readonly<
    { id: Domain.ProductId; selection: Selection.ItemSelection; presence: Presence; maybeName: Opt.Option<string> }
  >
  Valid: Readonly<
    {
      id: Domain.ProductId
      selection: Selection.ItemSelection
      presence: Presence
      name: string
      maybeCategory: Opt.Option<Category.Category>
      status: Status.ProductStatus
    }
  >
}>

/** A group's header: it arrives with the group's first row, and leaves with its last. */
export type HeaderModel = Readonly<{ _tag: 'Header'; heading: Heading; presence: Presence }>

export type RowModel = ProductModel | HeaderModel

/** What the top app bar says of the list. */
export type Summary = Data.TaggedEnum<{
  /** Nothing listed needs attention: how many products are listed. */
  Total: Readonly<{ total: PositiveInteger.PositiveInteger }>
  /** How many products listed are due, and how many are getting old: one of them at least. */
  Attention: Readonly<{
    maybeDue: Opt.Option<PositiveInteger.PositiveInteger>
    maybeGettingOld: Opt.Option<PositiveInteger.PositiveInteger>
  }>
}>

export type ListModel = Data.TaggedEnum<{
  /** Until the list is known, and the time with it when a product expires. */
  Initial: object
  Error: object
  Empty: object
  Available: Readonly<{
    deletion: Selection.Deletion
    summary: Summary
    /** The shorter motion, closing, wins when rows arrive and leave at once. */
    settling: Settling
    /** How long a row is held before it is selected: `None` until the system has told it, a moment after Home shows. */
    maybeLongPressDelay: Opt.Option<Duration.Duration>
    /** The products listed, in their groups, with the ones leaving where they were, and the groups' headers. */
    rows: Arr.NonEmptyReadonlyArray<RowModel>
  }>
}>

// Stored data that is not a product can still be selected and deleted, by its id.
const validate = (stored: StoredProduct): Item =>
  Opt.match(Domain.fromSnapshot(stored), {
    onNone: () => Item.Invalid({ id: stored.id, maybeName: stored.maybeName }),
    onSome: (product) => Item.Valid({ id: stored.id, product }),
  })

const idsOf = (items: ReadonlyArray<Item>) => HashSet.fromIterable(Arr.map(items, (product) => product.id))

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

const itemOf = (entry: Entry): Item =>
  Match.valueTags(entry, {
    Invalid: ({ id, maybeName }) => Item.Invalid({ id, maybeName }),
    Valid: ({ id, product }) => Item.Valid({ id, product }),
  })

// Stored data that is not a product needs no attention of its freshness.
const groupOf = (entry: Entry): Group => {
  if (entry._tag === 'Invalid') {
    return 'Later'
  }
  switch (entry.status._tag) {
    case 'Stale':
    case 'ExpiredYesterday':
    case 'ExpiringToday':
    case 'ExpiringTomorrow':
    case 'ExpiringSoon':
      return 'Due'
    case 'GettingOld':
      return 'GettingOld'
    case 'Fresh':
    case 'Everlasting':
      return 'Later'
  }
}

type Row = Readonly<{ entry: Entry; presence: Presence }>

/** A group of the list, and its rows. */
type Section = Readonly<{ group: Group; rows: Arr.NonEmptyReadonlyArray<Row> }>

/**
 * `rows` with `leaving` after the row it followed, and after the rows that left from there before it: first when that
 * row is not among them, as one that was in another group.
 */
const withLeaving = (rows: ReadonlyArray<Row>, leaving: Row, maybeAfter: Opt.Option<Domain.ProductId>) => {
  const anchor = Opt.match(maybeAfter, {
    onNone: () => 0,
    onSome: (id) =>
      pipe(
        Arr.findFirstIndex(rows, (row) => row.entry.id === id),
        Opt.match({ onNone: () => 0, onSome: (index) => index + 1 }),
      ),
  })
  const index = pipe(
    Arr.findFirstIndex(rows.slice(anchor), (row) => row.presence !== 'Leaving'),
    Opt.match({ onNone: () => rows.length, onSome: (offset) => anchor + offset }),
  )
  return [...rows.slice(0, index), leaving, ...rows.slice(index)]
}

/**
 * The groups that have rows, each with its rows listed and leaving, at the time the clock told: `None` until it has
 * ticked when a product expires, while the list is not shown. The groups depend on the time: a row changes group at
 * midnight only (`Domain.expirationStatus`).
 */
const sectionsOf = (
  { items, arrivals, departures }: Loaded,
  maybeNow: Opt.Option<DateTime.Zoned>,
): Opt.Option<ReadonlyArray<Section>> =>
  Opt.map(
    Opt.all([
      Opt.all(Arr.map(items, entryOf(maybeNow))),
      Opt.all(Arr.map(departures, ({ item }) => entryOf(maybeNow)(item))),
    ]),
    ([listed, leaving]) =>
      Arr.flatMap(GROUPS, (group) => {
        const rows = Arr.reduce(
          Arr.zip(departures, leaving),
          listed.filter((entry) => groupOf(entry) === group).map((entry): Row => ({
            entry,
            presence: HashSet.has(arrivals, entry.id) ? 'Arriving' : 'Listed',
          })),
          (rows, [{ maybeAfter }, entry]) =>
            groupOf(entry) === group ? withLeaving(rows, { entry, presence: 'Leaving' }, maybeAfter) : rows,
        )
        return Arr.isReadonlyArrayNonEmpty(rows) ? [{ group, rows }] : []
      }),
  )

/** The rows shown whose ids are no longer listed, each after the id it followed. */
const departuresFrom = (rows: ReadonlyArray<Row>, ids: HashSet.HashSet<Domain.ProductId>): ReadonlyArray<Departure> =>
  Arr.reduce(
    rows,
    { maybeAfter: Opt.none<Domain.ProductId>(), departures: Arr.empty<Departure>() },
    ({ maybeAfter, departures }, { entry }) => ({
      maybeAfter: Opt.some(entry.id),
      departures: HashSet.has(ids, entry.id) ? departures : [...departures, { item: itemOf(entry), maybeAfter }],
    }),
  ).departures

/** Whether a row opens or closes its place. */
const isSettling = (list: List) =>
  list._tag === 'Loaded' && (HashSet.size(list.arrivals) > 0 || Arr.isReadonlyArrayNonEmpty(list.departures))

export const changes: Tea.Subscription<Message, ProductStore> = Channel.unwrap(
  Effect.map(
    Effect.service(ProductStore),
    ({ changes }) => Channel.map(changes, (result) => Message.ListChanged({ result })),
  ),
)

// Longer than a row's entrance (medium-4, and the frame it waits for) and its exit (short-4): a row is drawn as any
// other, or gone, only once it has opened or closed its place. Hidden under another page, the timer waits for the
// page to be back.
const SETTLING_DURATION = Duration.millis(duration.long2)

/** Ends once the rows have been shown arriving and leaving. */
export const settlingTimer: Tea.Subscription<Message> = after(SETTLING_DURATION, Message.RowsSettled())

export const subscriptions = (state: State): ReadonlyArray<Key> => [
  'changes',
  ...(state.list._tag === 'Loaded' && isSettling(state.list)
    ? [
      Settle.Settling({
        arrivals: state.list.arrivals,
        departures: idsOf(Arr.map(state.list.departures, ({ item }) => item)),
      }),
    ]
    : []),
]

export const update = Match.typeTags<Message, (state: State) => Transition>()({
  // The selection and the clock follow the list.
  ListChanged: ({ result }) => (state) => {
    const list: List = Result.match(result, {
      onFailure: () => ({ _tag: 'Failed' }),
      onSuccess: (stored): Loaded => {
        const items = Arr.map(stored, validate)
        if (state.list._tag !== 'Loaded') {
          return { _tag: 'Loaded', items, arrivals: HashSet.empty(), departures: [] }
        }
        const ids = idsOf(items)
        // The storage may tell of one write in more changes than one, before the page draws a frame: the rows
        // still arriving keep arriving, and the ones leaving keep leaving, unless they are back.
        return {
          _tag: 'Loaded',
          items,
          arrivals: HashSet.union(
            HashSet.difference(ids, idsOf(state.list.items)),
            HashSet.intersection(state.list.arrivals, ids),
          ),
          // A list not shown yet, until the clock has ticked, has no row to leave.
          departures: Opt.match(sectionsOf(state.list, state.maybeNow), {
            onNone: () => [],
            onSome: (sections) => departuresFrom(Arr.flatMap(sections, ({ rows }) => rows), ids),
          }),
        }
      },
    })
    const next = pipe({ state: { ...state, list } }, Tea.andThen(Selection.listChanged), Tea.andThen(Clock.listChanged))
    // The storage sends the list again as Home is shown again. A change that changes nothing is the very same state.
    return Equal.equals(next.state, state) ? { ...next, state } : next
  },

  // The clock may have run only for a product leaving.
  RowsSettled: () => (state) => {
    if (state.list._tag !== 'Loaded' || !isSettling(state.list)) {
      return Tea.defect('RowsSettled while no row arrives or leaves: the timer runs only while one does')
    }
    return Clock.listChanged({ ...state, list: { ...state.list, arrivals: HashSet.empty(), departures: [] } })
  },
})

/** A header arrives while every row of its group arrives, and leaves while every one leaves. */
const headerPresence = (rows: Arr.NonEmptyReadonlyArray<Row>): Presence =>
  rows.every((row) => row.presence === 'Arriving')
    ? 'Arriving'
    : rows.every((row) => row.presence === 'Leaving')
    ? 'Leaving'
    : 'Listed'

export const model = (state: State): ListModel => {
  if (state.list._tag === 'Loading') {
    return { _tag: 'Initial' }
  }
  if (state.list._tag === 'Failed') {
    return { _tag: 'Error' }
  }
  const { items } = state.list
  // The last rows leave with the whole list, which fades over the empty state.
  if (!Arr.isReadonlyArrayNonEmpty(items)) {
    return { _tag: 'Empty' }
  }
  // Until the clock has ticked, the products that expire have no status: the list waits for it.
  const maybeSections = sectionsOf(state.list, state.maybeNow)
  if (Opt.isNone(maybeSections)) {
    return { _tag: 'Initial' }
  }
  const productOf = ({ entry, presence }: Row): ProductModel =>
    Match.valueTags(entry, {
      Invalid: ({ id, maybeName }): ProductModel => ({
        _tag: 'Invalid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, presence, false),
        presence,
        maybeName,
      }),
      Valid: ({ id, product, status }): ProductModel => ({
        _tag: 'Valid',
        id,
        selection: Selection.itemSelectionOf(state.selection, id, presence, true),
        presence,
        name: product.name,
        maybeCategory: product.maybeCategory,
        status,
      }),
    })
  const rows = Arr.flatMap(maybeSections.value, ({ group, rows }): ReadonlyArray<RowModel> => [
    ...(group === 'Due' ? [] : [{ _tag: 'Header', heading: group, presence: headerPresence(rows) } as const]),
    ...Arr.map(rows, productOf),
  ])
  if (!Arr.isReadonlyArrayNonEmpty(rows)) {
    return { _tag: 'Initial' }
  }
  const listedIn = (group: Group) =>
    PositiveInteger.make(pipe(
      Arr.findFirst(maybeSections.value, (section) => section.group === group),
      Opt.match({
        onNone: () => 0,
        onSome: (section) => section.rows.filter((row) => row.presence !== 'Leaving').length,
      }),
    ))
  const maybeDue = listedIn('Due')
  const maybeGettingOld = listedIn('GettingOld')
  return {
    _tag: 'Available',
    deletion: Selection.deletionOf(state.selection),
    summary: Opt.isNone(maybeDue) && Opt.isNone(maybeGettingOld)
      ? { _tag: 'Total', total: PositiveInteger.makeUnsafe(items.length) }
      : { _tag: 'Attention', maybeDue, maybeGettingOld },
    settling: Arr.isReadonlyArrayNonEmpty(state.list.departures)
      ? 'Closing'
      : HashSet.size(state.list.arrivals) > 0
      ? 'Opening'
      : 'Still',
    maybeLongPressDelay: state.maybeLongPressDelay,
    rows,
  }
}
