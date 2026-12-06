import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Equal from 'effect/Equal'
import * as HashSet from 'effect/HashSet'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import * as fc from 'fast-check'
import * as SnackbarArbitrary from '#app/programs/snackbar/program.test_arbitrary.ts'
import type * as Snackbar from '#app/programs/snackbar/program.ts'
import * as ProductArbitrary from '#domain/product.test_arbitrary.ts'
import * as Domain from '#domain/product.ts'
import { delay } from '#infrastructure/long-press/long-press.test_arbitrary.ts'
import { ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as Day from '#libs/dates/day.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { zone, zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { assertProperty, onlyChanged, outcomesOf } from '#libs/testing/update.test_support.ts'
import type { Group, Item, ProductModel, RowModel } from './list.ts'
import {
  deleting,
  gesture,
  grouped,
  hasExpiringProduct,
  id,
  idle,
  loadedOf,
  message,
  notice,
  own,
  products,
  selecting,
  state,
  stateWith,
  still,
  storedProducts,
  ticking,
  type Whole,
  wholeOf,
} from './program.test_arbitrary.ts'
import { type Command, type Event, type Message, program, type State } from './program.ts'
import { type Notice, productsOf, type Selection } from './selection.ts'
import * as Status from './status.ts'

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event>()

const { outcome, rejects, step } = outcomesOf(program.update)

const selectedIds = (selection: Selection) =>
  selection._tag === 'Idle' ? HashSet.empty<Domain.ProductId>() : selection.ids

/** The ids of the loaded products: what can be selected. */
const listedIds = (state: State) =>
  HashSet.fromIterable(
    state.list._tag === 'Loaded' ? state.list.items.map((item) => item.id) : [],
  )

/** The ids of the rows arriving: none unless the list is loaded. */
const arrivalsOf = (state: State) =>
  state.list._tag === 'Loaded' ? state.list.arrivals : HashSet.empty<Domain.ProductId>()

/** The ids of the rows leaving: none unless the list is loaded. */
const departuresOf = (state: State) =>
  HashSet.fromIterable(state.list._tag === 'Loaded' ? state.list.departures.map(({ item }) => item.id) : [])

/** Whether the list shows a selection: what the back button closes. */
const showsSelection = (state: State) => state.list._tag === 'Loaded' && state.selection._tag !== 'Idle'

/** Whether a row arrives or leaves. */
const isSettling = (state: State) => HashSet.size(arrivalsOf(state)) > 0 || HashSet.size(departuresOf(state)) > 0

/** What the storage sends for products with those ids: not valid ones, which need no time to be shown. */
const storedWith = (ids: ReadonlyArray<Domain.ProductId>): ReadonlyArray<StoredProduct> =>
  ids.map((id) => ({
    id,
    maybeName: Opt.some(`Product ${id}`),
    maybeCreationDate: Opt.none(),
    maybeExpirationDate: Opt.some(Opt.none()),
    maybeCategory: Opt.none(),
  }))

/** The snackbar standing in a state, as the library keeps it. */
const standingOf = (state: Whole): Opt.Option<Snackbar.Standing<Notice>> =>
  Opt.flatMap(state.children.Snackbar, ({ state }) => state.maybeStanding)

/** The states with a snackbar standing, and those with none. */
const withStanding = wholeOf(own, SnackbarArbitrary.standing(notice))

const withNone = wholeOf(own, SnackbarArbitrary.none())

type Commands = ReadonlyArray<Tea.CommandOf<typeof program>>

/** Products' own commands among a step's: the snackbar's are its own. */
const ownCommands = (commands: Commands) => commands.filter((command) => command._tag !== 'Snackbar')

/**
 * What a step told the snackbar: the notice standing after it, and how long it stands, as the snackbar was told it.
 * `None` when it was told nothing.
 */
const toldIn = (after: Whole, commands: Commands) => {
  const lastings = commands.flatMap((command) => command._tag === 'Snackbar' ? [command.command.lasting] : [])
  const [lasting] = lastings
  return lastings.length === 1 && lasting !== undefined
    ? Opt.map(standingOf(after), ({ notice }) => ({ notice, lasting }))
    : Opt.none()
}

/**
 * A message that cannot arrive in that state: a completion while no deletion is in progress, the end of the rows'
 * motion while none moves, a tick while no product expires.
 */
const cannotArrive = (msg: Message, { own }: Whole) =>
  ((msg._tag === 'Deleted' || msg._tag === 'DeleteFailed') && own.selection._tag !== 'Deleting')
  || (msg._tag === 'RowsSettled' && !isSettling(own))
  || (msg._tag === 'TimeChanged' && !hasExpiringProduct(own))

describe('Products update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcome(msg, before), outcome(msg, before))
    })
  })

  describe('TimeChanged', () => {
    test('stores the time and touches nothing else, while a product expires', () => {
      assertProperty([ticking, zoned], (before, now) => {
        const { after, commands } = step(Msg.TimeChanged({ now }), before)
        return Equal.equals(after.own.maybeNow, Opt.some(now)) && onlyChanged(before.own, after.own, 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // The clock runs only while a product expires, so a tick heard otherwise is a bug.
    test('is a defect while no product expires', () => {
      assertProperty([still, zoned], (before, now) => {
        expect(() => program.update(Msg.TimeChanged({ now }))(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  test('LongPressDelayChanged stores the delay and touches nothing else', () => {
    assertProperty([state, delay], (before, delay) => {
      const { after, commands } = step(Msg.LongPressDelayChanged({ delay }), before)
      return Equal.equals(after.own.maybeLongPressDelay, Opt.some(delay))
        && onlyChanged(before.own, after.own, 'maybeLongPressDelay')
        && Equal.equals(after.children, before.children)
        && commands.length === 0
    })
  })

  // Told again as Home is shown again: a new state would draw every row anew.
  test('LongPressDelayChanged with the delay already stored keeps the very same state', () => {
    assertProperty([state, delay], (before, delay) => {
      const { after: told } = step(Msg.LongPressDelayChanged({ delay }), before)
      const { after, commands } = step(Msg.LongPressDelayChanged({ delay }), told)
      return after.own === told.own && commands.length === 0
    })
  })

  describe('ListChanged', () => {
    const changed = (products: ReadonlyArray<StoredProduct>) => Msg.ListChanged({ result: Result.succeed(products) })

    test('a failure marks the list as failed, forgets the time and touches nothing else', () => {
      assertProperty([state, fc.string()], (before, cause) => {
        const failed = Msg.ListChanged({ result: Result.fail(new ProductsReadError({ cause })) })
        const { after, commands } = step(failed, before)
        return after.own.list._tag === 'Failed' && Opt.isNone(after.own.maybeNow)
          && onlyChanged(before.own, after.own, 'list', 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // The clock stops with the last product that expires, and starts anew with the next one.
    test('the time is kept while a product still expires, and forgotten otherwise', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after } = step(changed(stored), before)
        return Equal.equals(after.own.maybeNow, hasExpiringProduct(after.own) ? before.own.maybeNow : Opt.none())
      })
    })

    test('products are validated in order, without commands', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after, commands } = step(changed(stored), before)
        const { list } = after.own
        return list._tag === 'Loaded'
          && list.items.length === stored.length
          && stored.every((input, index) => {
            const item = list.items[index]
            return Opt.match(Domain.fromSnapshot(input), {
              onNone: () => item?._tag === 'Invalid' && item.id === input.id,
              onSome: (validated) =>
                item?._tag === 'Valid' && item.id === input.id && Equal.equals(item.product, validated),
            })
          })
          && onlyChanged(before.own, after.own, 'list', 'selection', 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // A list shown for the first time appears whole, rather than opening every row.
    test('the rows arriving are those new to a loaded list and those still arriving that are kept, and none in a list loaded anew', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after } = step(changed(stored), before)
        const expected = before.own.list._tag === 'Loaded'
          ? HashSet.union(
            HashSet.difference(listedIds(after.own), listedIds(before.own)),
            HashSet.intersection(arrivalsOf(before.own), listedIds(after.own)),
          )
          : HashSet.empty<Domain.ProductId>()
        return Equal.equals(arrivalsOf(after.own), expected)
      })
    })

    // A list waits for the clock's first tick to be shown: until then, no row is seen leaving.
    test('the rows leaving are the rows shown that the change took out, and none from a list not shown or loaded anew', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after } = step(changed(stored), before)
        const wasShown = !hasExpiringProduct(before.own) || Opt.isSome(before.own.maybeNow)
        const expected = before.own.list._tag === 'Loaded' && wasShown
          ? HashSet.difference(HashSet.union(listedIds(before.own), departuresOf(before.own)), listedIds(after.own))
          : HashSet.empty<Domain.ProductId>()
        return Equal.equals(departuresOf(after.own), expected)
      })
    })

    // Sent again as Home is shown again: a new state would draw every row anew. A row leaving is placed again by each
    // change, after the row now before it.
    test('a change that lists what is already listed, while no row leaves, or fails again, keeps the very same state', () => {
      assertProperty([state, storedProducts, fc.boolean()], (before, stored, fails) => {
        const message = fails
          ? Msg.ListChanged({ result: Result.fail(new ProductsReadError({ cause: 'again' })) })
          : changed(stored)
        const { after: told } = step(message, before)
        fc.pre(HashSet.size(departuresOf(told.own)) === 0)
        const { after, commands } = step(message, told)
        return after.own === told.own && commands.length === 0
      })
    })

    test('the selection keeps exactly the selected products that still exist; a deletion is left alone', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after } = step(changed(stored), before)
        if (before.own.selection._tag === 'Deleting') {
          return Equal.equals(after.own.selection, before.own.selection)
        }
        const existingIds = HashSet.fromIterable(stored.map((input) => input.id))
        const kept = HashSet.intersection(selectedIds(before.own.selection), existingIds)
        return after.own.selection._tag === (HashSet.size(kept) === 0 ? 'Idle' : 'Selecting')
          && Equal.equals(selectedIds(after.own.selection), kept)
      })
    })
  })

  describe('ItemSelected and ItemDeselected', () => {
    // A loaded list at rest and no deletion in progress, with a selection that may or may not be among its products.
    const changeable = wholeOf(
      fc.tuple(own, products(), fc.oneof(idle, selecting)).map(([base, items, selection]): State => ({
        ...base,
        list: { _tag: 'Loaded', items, arrivals: HashSet.empty(), departures: [] },
        selection,
        isScrolling: false,
      })),
    )

    test('select an unselected listed id, deselect a selected one, touch nothing else, and vibrate on a long press only', () => {
      assertProperty([changeable, id, gesture], (before, itemId, by) => {
        const wasSelected = HashSet.has(selectedIds(before.own.selection), itemId)
        fc.pre(wasSelected || HashSet.has(listedIds(before.own), itemId))
        const msg = wasSelected ? Msg.ItemDeselected({ id: itemId, by }) : Msg.ItemSelected({ id: itemId, by })
        const { after, commands } = step(msg, before)
        return HashSet.has(selectedIds(after.own.selection), itemId) === !wasSelected
          && onlyChanged(before.own, after.own, 'selection')
          && Equal.equals(after.children, before.children)
          && Equal.equals(commands, by === 'LongPress' ? [Cmd.Vibrate({ feedback: 'LongPress' })] : [])
      })
    })

    test('selecting then deselecting restores the state', () => {
      assertProperty([changeable, id, gesture, gesture], (before, itemId, selectedBy, deselectedBy) => {
        fc.pre(!HashSet.has(selectedIds(before.own.selection), itemId) && HashSet.has(listedIds(before.own), itemId))
        const selected = step(Msg.ItemSelected({ id: itemId, by: selectedBy }), before).after
        return Equal.equals(step(Msg.ItemDeselected({ id: itemId, by: deselectedBy }), selected).after, before)
      })
    })

    test('deselecting the last selected id leaves no selection', () => {
      assertProperty([changeable, id, gesture], (before, itemId, by) => {
        fc.pre(Equal.equals(selectedIds(before.own.selection), HashSet.make(itemId)))
        return step(Msg.ItemDeselected({ id: itemId, by }), before).after.own.selection._tag === 'Idle'
      })
    })

    test('are rejected when the id is already in the state they ask for', () => {
      assertProperty(
        [changeable, id, gesture],
        (before, itemId, by) =>
          HashSet.has(selectedIds(before.own.selection), itemId)
            ? rejects(Msg.ItemSelected({ id: itemId, by }), before)
            : rejects(Msg.ItemDeselected({ id: itemId, by }), before),
      )
    })

    // A tap on a row that the storage has meanwhile removed: the selection would otherwise hold a product that
    // is not in the list.
    test('selecting an id that is not in the list is rejected', () => {
      assertProperty([state, id, gesture], (before, itemId, by) => {
        fc.pre(!HashSet.has(listedIds(before.own), itemId))
        return rejects(Msg.ItemSelected({ id: itemId, by }), before)
      })
    })

    test('are rejected unless the list is loaded, at rest, and nothing is being deleted', () => {
      assertProperty([state, id, gesture], (before, itemId, by) => {
        fc.pre(
          before.own.list._tag !== 'Loaded' || before.own.selection._tag === 'Deleting' || before.own.isScrolling,
        )
        return rejects(Msg.ItemSelected({ id: itemId, by }), before)
          && rejects(Msg.ItemDeselected({ id: itemId, by }), before)
      })
    })
  })

  describe('EditRequested', () => {
    /** The product listed under `id`, when it is a valid one. */
    const productUnder = (state: State, id: Domain.ProductId) =>
      state.list._tag === 'Loaded'
        ? Opt.fromNullishOr(state.list.items.find((item) => item._tag === 'Valid' && item.id === id))
        : Opt.none()

    test('asks to edit the listed product, as the row shows it, while nothing is selected and the list rests, and changes nothing', () => {
      assertProperty([state, id], (before, itemId) => {
        const maybeItem = productUnder(before.own, itemId)
        fc.pre(before.own.selection._tag === 'Idle' && Opt.isSome(maybeItem) && !before.own.isScrolling)
        const item = Opt.getOrThrow(maybeItem)
        return item._tag === 'Valid'
          && Equal.equals(step(Msg.EditRequested({ id: itemId }), before), {
            rejected: false,
            after: before,
            commands: [],
            events: [Ev.EditRequested({ id: itemId, product: item.product })],
          })
      })
    })

    test('is rejected while products are selected or deleted, while the list moves, and on an id that names no valid product', () => {
      assertProperty([state, id], (before, itemId) => {
        fc.pre(
          before.own.selection._tag !== 'Idle' || before.own.isScrolling
            || Opt.isNone(productUnder(before.own, itemId)),
        )
        return rejects(Msg.EditRequested({ id: itemId }), before)
      })
    })
  })

  test('SelectionCleared empties the selection, or is rejected when there is none or the list is not loaded', () => {
    assertProperty([state], (before) => {
      if (before.own.list._tag !== 'Loaded' || before.own.selection._tag !== 'Selecting') {
        return rejects(Msg.SelectionCleared(), before)
      }
      const { after, commands } = step(Msg.SelectionCleared(), before)
      return after.own.selection._tag === 'Idle' && onlyChanged(before.own, after.own, 'selection')
        && Equal.equals(after.children, before.children)
        && commands.length === 0
    })
  })

  // As Material's contextual action bar; a deletion in progress holds the press, so that the app stays.
  test('the back button, which Home tells, empties the selection, and changes nothing while it is being deleted', () => {
    assertProperty([state], (before) => {
      fc.pre(showsSelection(before.own))
      const { state: after, commands, events } = applyAll(program.external, [{ _tag: 'BackPressed' }], before)
      return (before.own.selection._tag === 'Deleting'
        ? Equal.equals(after, before)
        : after.own.selection._tag === 'Idle' && onlyChanged(before.own, after.own, 'selection')
          && Equal.equals(after.children, before.children))
        && commands.length === 0 && events.length === 0
    })
  })

  // Home tells it at each start and end of a move of its list: a row takes no press meanwhile.
  test('keeps whether the list moves, as Home tells it, changing nothing else, in any state', () => {
    assertProperty([state, fc.boolean()], (before, isScrolling) => {
      const { state: after, commands, events } = applyAll(
        program.external,
        [{ _tag: 'ScrollChanged', isScrolling }],
        before,
      )
      return Equal.equals(after, { ...before, own: { ...before.own, isScrolling } })
        && commands.length === 0 && events.length === 0
    })
  })

  // Home tells the press only while the output says that it is the list's.
  test('the back button while no selection is shown is a defect', () => {
    fc.assert(fc.property(state, (before) => {
      fc.pre(!showsSelection(before.own))
      expect(() => program.external({ _tag: 'BackPressed' })(before)).toThrow(Tea.InvariantDefect)
    }))
  })

  describe('DeleteStarted', () => {
    test('deletes the selection, keeping its products, or is rejected when there is none or the list is not loaded', () => {
      assertProperty([state], (before) => {
        const { list, selection } = before.own
        if (list._tag !== 'Loaded' || selection._tag !== 'Selecting') {
          return rejects(Msg.DeleteStarted(), before)
        }
        const { after, commands } = step(Msg.DeleteStarted(), before)
        return Equal.equals(after.own.selection, {
          _tag: 'Deleting',
          ids: selection.ids,
          maybeProducts: productsOf(list.items, selection.ids),
        })
          && onlyChanged(before.own, after.own, 'selection')
          && Equal.equals(after.children, before.children)
          && Equal.equals(commands, [Cmd.Delete({ ids: selection.ids })])
      })
    })

    // Only products can be stored again: a deletion that takes stored data that is not one along cannot be undone.
    test('the products of the deletion are those the ids name, in order, when every id names one', () => {
      assertProperty(
        [products(), fc.array(id, { minLength: 1, maxLength: 6 })],
        (items, ids) => {
          const set = HashSet.fromIterable(ids)
          const named = items.flatMap((item) =>
            item._tag === 'Valid' && HashSet.has(set, item.id) ? [item.product] : []
          )
          const everyIdNamesOne = ids.every((id) => items.some((item) => item._tag === 'Valid' && item.id === id))
          return Equal.equals(productsOf(items, set), everyIdNamesOne ? Opt.some(named) : Opt.none())
        },
      )
    })
  })

  describe('Deleted', () => {
    // The snackbar with "Undo" stands for Material's long duration, to reach for it; one without, the short one.
    test('clears the selection, tells the snackbar of the deletion and its products, for long while they can come back, and vibrates', () => {
      assertProperty([stateWith('selection', deleting)], (before) => {
        const { after, commands } = step(Msg.Deleted(), before)
        const { selection } = before.own
        return selection._tag === 'Deleting'
          && after.own.selection._tag === 'Idle'
          && onlyChanged(before.own, after.own, 'selection')
          && Equal.equals(
            toldIn(after, commands),
            Opt.some({
              notice: {
                _tag: 'Deleted',
                count: PositiveInteger.makeUnsafe(HashSet.size(selection.ids)),
                maybeProducts: selection.maybeProducts,
              },
              lasting: Opt.isSome(selection.maybeProducts) ? 'Long' : 'Short',
            }),
          )
          && Equal.equals(ownCommands(commands), [Cmd.Vibrate({ feedback: 'Confirm' })])
      })
    })

    // Only a completion leaves Deleting, so one that arrives elsewhere is a bug.
    test('is a defect when no deletion is in progress', () => {
      assertProperty([state], (before) => {
        fc.pre(before.own.selection._tag !== 'Deleting')
        expect(() => program.update(Msg.Deleted())(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  describe('DeleteFailed', () => {
    // Its snackbar replaces the one standing, an offer to undo included.
    test('gives the selection back, tells the snackbar of the failure, for a short while, and vibrates', () => {
      assertProperty([stateWith('selection', deleting)], (before) => {
        const { after, commands } = step(Msg.DeleteFailed(), before)
        return after.own.selection._tag === 'Selecting'
          && Equal.equals(selectedIds(after.own.selection), selectedIds(before.own.selection))
          && onlyChanged(before.own, after.own, 'selection')
          && Equal.equals(toldIn(after, commands), Opt.some({ notice: { _tag: 'DeleteFailed' }, lasting: 'Short' }))
          && Equal.equals(ownCommands(commands), [Cmd.Vibrate({ feedback: 'Reject' })])
      })
    })

    test('is a defect when no deletion is in progress', () => {
      assertProperty([state], (before) => {
        fc.pre(before.own.selection._tag !== 'Deleting')
        expect(() => program.update(Msg.DeleteFailed())(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  describe('UndoRequested', () => {
    test('stores the deleted products again and dismisses the snackbar, while it offers to', () => {
      assertProperty([withStanding], (before) => {
        const { notice } = Opt.getOrThrow(standingOf(before))
        if (notice._tag !== 'Deleted' || Opt.isNone(notice.maybeProducts)) {
          return rejects(Msg.UndoRequested(), before)
        }
        const { after, commands, events } = step(Msg.UndoRequested(), before)
        return Opt.isNone(standingOf(after))
          && Equal.equals(after.own, before.own)
          && Equal.equals(commands, [Cmd.Restore({ products: notice.maybeProducts.value })])
          && events.length === 0
      })
    })

    test('is rejected when no snackbar stands', () => {
      assertProperty([withNone], (before) => rejects(Msg.UndoRequested(), before))
    })
  })

  // The snackbar leaves by itself: Products has nothing to do then.
  test('a snackbar that has stood its time leaves, and Products\' own state is the very same', () => {
    assertProperty([withStanding], (before) => {
      const { id } = Opt.getOrThrow(standingOf(before))
      const { after, commands, events } = step({ _tag: 'Snackbar', message: { _tag: 'Expired', id } }, before)
      return Opt.isNone(standingOf(after)) && after.own === before.own && commands.length === 0
        && events.length === 0
    })
  })

  describe('RowsSettled', () => {
    test('makes the arriving rows rows like the others, drops the leaving ones, forgets the time unless a product still expires, and touches nothing else', () => {
      assertProperty([state.filter((s) => isSettling(s.own))], (before) => {
        const { after, commands } = step(Msg.RowsSettled(), before)
        return before.own.list._tag === 'Loaded'
          && Equal.equals(after.own.list, { ...before.own.list, arrivals: HashSet.empty(), departures: [] })
          && Equal.equals(after.own.maybeNow, hasExpiringProduct(after.own) ? before.own.maybeNow : Opt.none())
          && onlyChanged(before.own, after.own, 'list', 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // The timer runs only while a row arrives or leaves, so its end heard otherwise is a bug.
    test('is a defect while no row arrives or leaves', () => {
      assertProperty([state.filter((s) => !isSettling(s.own))], (before) => {
        expect(() => program.update(Msg.RowsSettled())(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  // The storage is as it was: there is nothing to give back but the news.
  test('RestoreFailed tells the snackbar of the failure, for a short while, vibrates, and changes nothing else', () => {
    assertProperty([state], (before) => {
      const { after, commands } = step(Msg.RestoreFailed(), before)
      return Equal.equals(toldIn(after, commands), Opt.some({ notice: { _tag: 'RestoreFailed' }, lasting: 'Short' }))
        && Equal.equals(after.own, before.own)
        && Equal.equals(ownCommands(commands), [Cmd.Vibrate({ feedback: 'Reject' })])
    })
  })
})

/** Whether the state lists that key among its own, by value. */
const listens = (state: Whole, key: unknown) => program.subscriptions(state).some((other) => Equal.equals(other, key))

// The storage and the delay of a long press are observed in every state; the clock ticks only for a product that
// expires; the rows' motion is timed by the rows arriving and leaving.
test('listens to the storage and the delay of a long press always, to the clock while a product shown expires, and times the rows moving', () => {
  assertProperty(
    [state],
    (s) =>
      listens(s, 'changes') && listens(s, 'long-press') && listens(s, 'clock') === hasExpiringProduct(s.own)
      && isSettling(s.own)
        === listens(s, { _tag: 'Settling', arrivals: arrivalsOf(s.own), departures: departuresOf(s.own) }),
  )
})

// Otherwise the press is Home's, or the platform's, which leaves the app.
test('the output gives the back button to the list only while it shows a selection', () => {
  assertProperty([state], (s) => program.output(s).takesBack === showsSelection(s.own))
})

// A row's look and action, a product's status and the snackbar are decided here, not in the view.
describe('Products model', () => {
  /** The rows of a loaded list at a known time, the headers with the products. */
  const allRows = (state: Whole): ReadonlyArray<RowModel> => {
    const { list } = program.makeModel(state)
    return list._tag === 'Available' ? list.rows : []
  }

  /** The rows of the products of a loaded list at a known time. */
  const rows = (state: Whole) => allRows(state).filter((row): row is ProductModel => row._tag !== 'Header')

  const isLeaving = (row: ProductModel) => row.presence === 'Leaving'

  /** The rows of the products listed, without the ones leaving. */
  const listedRows = (state: Whole) => rows(state).filter((row) => !isLeaving(row))

  /** A loaded list of products, with a time when one of them expires. */
  const loaded = wholeOf(
    fc.tuple(own, products({ minLength: 1 }).chain(loadedOf), maybe(zoned)).map(([base, list, maybeNow]): State => {
      const loaded: State = { ...base, list, maybeNow }
      return hasExpiringProduct(loaded) ? loaded : { ...loaded, maybeNow: Opt.none() }
    }),
  )

  const shown = fc.oneof(loaded.filter((s) => !hasExpiringProduct(s.own) || Opt.isSome(s.own.maybeNow)), grouped)

  const RANKS: Readonly<Record<Group, number>> = { Expired: 0, Due: 1, GettingOld: 2, Fresh: 3 }

  /** The group of an item, by the domain's status at the state's time: an item that is not a product is `Fresh`. */
  const groupOf = (s: Whole) => (item: Item): Group => {
    if (item._tag === 'Invalid') return 'Fresh'
    return Opt.match(Domain.maybeExpiration(item.product), {
      onNone: () => 'Fresh',
      onSome: (expiration) => {
        // A product that expires is shown only at a known time.
        switch (Domain.expirationStatus(Opt.getOrThrow(s.own.maybeNow))(expiration)._tag) {
          case 'Expired':
            return 'Expired'
          case 'ExpiringNow':
          case 'ExpiringSoon':
            return 'Due'
          case 'GettingOld':
            return 'GettingOld'
          case 'Fresh':
            return 'Fresh'
        }
      },
    })
  }

  /** The items of a loaded list, listed and leaving. */
  const itemsOf = (s: Whole): ReadonlyArray<Item> =>
    s.own.list._tag === 'Loaded' ? [...s.own.list.items, ...s.own.list.departures.map(({ item }) => item)] : []

  /** The group of a product's row. */
  const groupOfRow = (s: Whole) => (row: ProductModel): Group => {
    const item = itemsOf(s).find((item) => item.id === row.id)
    return item === undefined ? 'Due' : groupOf(s)(item)
  }

  // Nothing is drawn, rather than products without their status, or with one from a time that is not known.
  test('a loaded list is shown at once when no product expires, and once the clock has ticked otherwise', () => {
    assertProperty(
      [loaded],
      (s) =>
        (program.makeModel(s).list._tag === 'Available')
          === (!hasExpiringProduct(s.own) || Opt.isSome(s.own.maybeNow)),
    )
  })

  test('every stored product is a row, with its kind, in its group, each group in the storage\'s order, and every row leaving is one taken out', () => {
    assertProperty([shown], (s) => {
      const items = s.own.list._tag === 'Loaded' ? s.own.list.items : []
      const departures = s.own.list._tag === 'Loaded' ? s.own.list.departures : []
      // Sorting is stable: within a group, the storage's order stays.
      const expected = [...items].sort((one, other) => RANKS[groupOf(s)(one)] - RANKS[groupOf(s)(other)])
      const listed = listedRows(s)
      const leaving = rows(s).filter(isLeaving)
      return listed.length === expected.length
        && listed.every((row, index) => row._tag === expected[index]?._tag && row.id === expected[index]?.id)
        && Equal.equals(
          HashSet.fromIterable(leaving.map((row) => row.id)),
          HashSet.fromIterable(departures.map(({ item }) => item.id)),
        )
    })
  })

  test('the groups follow each other, what has expired first, then what is due, then what is getting old, the fresh last; a header is over each group, and only over a group with rows', () => {
    assertProperty([shown], (s) => {
      const all = allRows(s)
      const ranks = rows(s).map((row) => RANKS[groupOfRow(s)(row)])
      const headed = all.flatMap((row, index) => {
        if (row._tag === 'Header') return []
        const group = groupOfRow(s)(row)
        const previous = all[index - 1]
        const isFirst = previous === undefined || previous._tag === 'Header'
          || groupOfRow(s)(previous) !== group
        return isFirst ? [{ group, previous }] : []
      })
      return ranks.every((rank, index) => index === 0 || (ranks[index - 1] ?? rank) <= rank)
        && headed.every(({ previous, group }) => previous?._tag === 'Header' && previous.group === group)
        && all.filter((row) => row._tag === 'Header').length === headed.length
    })
  })

  test('a header arrives while every row of its group arrives, leaves while every one leaves, and is listed otherwise', () => {
    assertProperty([shown], (s) =>
      allRows(s).every((row) => {
        if (row._tag !== 'Header') return true
        const presences = rows(s).filter((product) => groupOfRow(s)(product) === row.group).map(({ presence }) =>
          presence
        )
        const expected = presences.every((presence) => presence === 'Arriving')
          ? 'Arriving'
          : presences.every((presence) => presence === 'Leaving')
          ? 'Leaving'
          : 'Listed'
        return row.presence === expected
      }))
  })

  // A header that leaves with its group's last rows still says how many it had.
  test('a header counts the products its group lists, or those leaving with it', () => {
    assertProperty([shown], (s) =>
      allRows(s).every((row) => {
        if (row._tag !== 'Header') return true
        const products = rows(s).filter((product) => groupOfRow(s)(product) === row.group)
        const listed = products.filter((product) => !isLeaving(product)).length
        return row.count === (listed > 0 ? listed : products.length)
      }))
  })

  test('the top app bar counts the products listed', () => {
    assertProperty([shown], (s) => {
      const { list } = program.makeModel(s)
      return list._tag !== 'Available' || list.total === (s.own.list._tag === 'Loaded' ? s.own.list.items.length : 0)
    })
  })

  // Deleting rows apart: the rows between them stay where they are while the others close their place.
  test('rows taken out stay where they were while they leave, and rows put back arrive there', () => {
    const changed = (ns: ReadonlyArray<number>) =>
      Msg.ListChanged({ result: Result.succeed(storedWith(ns.map(ProductArbitrary.nthId))) })
    const presences = (s: Whole) => rows(s).map((row) => `${row.id}:${row.presence}`)
    const loaded = step(changed([1, 2, 3, 4, 5]), program.init.state).after
    const deleted = step(changed([1, 3, 5]), loaded).after
    const restored = step(changed([1, 2, 3, 5]), deleted).after
    expect(presences(loaded)).toEqual(['1:Listed', '2:Listed', '3:Listed', '4:Listed', '5:Listed'])
    expect(presences(deleted)).toEqual(['1:Listed', '2:Leaving', '3:Listed', '4:Leaving', '5:Listed'])
    expect(presences(restored)).toEqual(['1:Listed', '2:Arriving', '3:Listed', '4:Leaving', '5:Listed'])
    expect(presences(step(Msg.RowsSettled(), restored).after)).toEqual(['1:Listed', '2:Listed', '3:Listed', '5:Listed'])
  })

  // A yogurt due in two days, dried beans getting old, a fresh cheese and salt, at noon in Rome.
  test('a group\'s header arrives with its first row and leaves with its last, and a row leaving stays in its group', () => {
    const now = DateTime.makeZonedUnsafe({ year: 2026, month: 10, day: 30, hour: 12 }, {
      timeZone: 'Europe/Rome',
      adjustForTimeZone: true,
    })
    const stored = (n: number, daysKept: number, maybeDaysLeft: Opt.Option<number>): StoredProduct => ({
      id: ProductArbitrary.nthId(n),
      maybeName: Opt.some(`Product ${n}`),
      maybeCreationDate: Opt.some(DateTime.toUtc(DateTime.subtract(now, { days: daysKept }))),
      maybeExpirationDate: Opt.some(Opt.map(maybeDaysLeft, (days) => Day.addDays(Day.fromDateTime(now), days))),
      maybeCategory: Opt.none(),
    })
    const yogurt = stored(1, 5, Opt.some(2))
    const beans = stored(2, 300, Opt.some(20))
    const cheese = stored(3, 1, Opt.some(60))
    const salt = stored(4, 400, Opt.none())
    const changed = (products: ReadonlyArray<StoredProduct>) => Msg.ListChanged({ result: Result.succeed(products) })
    const presences = (s: Whole) =>
      allRows(s).map((row) => `${row._tag === 'Header' ? `${row.count} ${row.group}` : row.id}:${row.presence}`)
    const loaded =
      step(Msg.TimeChanged({ now }), step(changed([yogurt, beans, cheese, salt]), program.init.state).after)
        .after
    const deleted = step(changed([yogurt, cheese, salt]), loaded).after
    const restored = step(changed([yogurt, beans, cheese, salt]), deleted).after
    const freshDeleted = step(changed([yogurt, beans, salt]), loaded).after
    expect(presences(loaded)).toEqual([
      '1 Due:Listed',
      '1:Listed',
      '1 GettingOld:Listed',
      '2:Listed',
      '2 Fresh:Listed',
      '3:Listed',
      '4:Listed',
    ])
    expect(presences(deleted)).toEqual([
      '1 Due:Listed',
      '1:Listed',
      '1 GettingOld:Leaving',
      '2:Leaving',
      '2 Fresh:Listed',
      '3:Listed',
      '4:Listed',
    ])
    expect(presences(restored)).toEqual([
      '1 Due:Listed',
      '1:Listed',
      '1 GettingOld:Arriving',
      '2:Arriving',
      '2 Fresh:Listed',
      '3:Listed',
      '4:Listed',
    ])
    expect(presences(freshDeleted)).toEqual([
      '1 Due:Listed',
      '1:Listed',
      '1 GettingOld:Listed',
      '2:Listed',
      '1 Fresh:Listed',
      '3:Leaving',
      '4:Listed',
    ])
  })

  test('a row is selected exactly when its id is, and a long press toggles its selection unless a deletion is in progress, the list moves or it leaves', () => {
    assertProperty([shown], (s) => {
      const selected = selectedIds(s.own.selection)
      return rows(s).every((row) => {
        if (row.presence === 'Leaving') return !row.selection.isSelected && Opt.isNone(row.selection.maybeToggle)
        const isSelected = HashSet.has(selected, row.id)
        const expectedToggle = s.own.selection._tag === 'Deleting' || s.own.isScrolling
          ? Opt.none()
          : Opt.some(
            isSelected
              ? Msg.ItemDeselected({ id: row.id, by: 'LongPress' })
              : Msg.ItemSelected({ id: row.id, by: 'LongPress' }),
          )
        return row.selection.isSelected === isSelected && Equal.equals(row.selection.maybeToggle, expectedToggle)
      })
    })
  })

  // As Material's lists do: a tap opens an item, and selects once something is selected.
  test('a tap on a row opens its product while nothing is selected, toggles it while selecting, and does nothing otherwise or while the list moves', () => {
    assertProperty([shown], (s) =>
      rows(s).every((row) => {
        const expected = s.own.selection._tag === 'Selecting'
          ? Opt.map(
            row.selection.maybeToggle,
            () =>
              row.selection.isSelected
                ? Msg.ItemDeselected({ id: row.id, by: 'Tap' })
                : Msg.ItemSelected({ id: row.id, by: 'Tap' }),
          )
          : s.own.selection._tag === 'Idle' && row._tag === 'Valid' && row.presence !== 'Leaving' && !s.own.isScrolling
          ? Opt.some(Msg.EditRequested({ id: row.id }))
          : Opt.none()
        return Equal.equals(row.selection.maybeTap, expected)
      }))
  })

  test('a listed row arrives exactly when its id does', () => {
    assertProperty(
      [shown],
      (s) => listedRows(s).every((row) => (row.presence === 'Arriving') === HashSet.has(arrivalsOf(s.own), row.id)),
    )
  })

  test('the rows that stay close up while a row leaves, open while one arrives and none leaves, and are still otherwise', () => {
    assertProperty([shown], (s) => {
      const { list } = program.makeModel(s)
      const expected = HashSet.size(departuresOf(s.own)) > 0
        ? 'Closing'
        : HashSet.size(arrivalsOf(s.own)) > 0
        ? 'Opening'
        : 'Still'
      return list._tag !== 'Available' || list.settling === expected
    })
  })

  test('a row is held as long as the system says before it is selected, once it has said', () => {
    assertProperty([shown], (s) => {
      const { list } = program.makeModel(s)
      return list._tag !== 'Available' || Equal.equals(list.maybeLongPressDelay, s.own.maybeLongPressDelay)
    })
  })

  /** A loaded list of one product, at a time within a week before its expiration day, where the statuses differ. */
  const dueWithinAWeek = wholeOf(
    fc.tuple(
      own,
      ProductArbitrary.arbitrary.filter((product) => Opt.isSome(product.maybeExpirationDate)),
      zone,
      fc.integer({ min: 0, max: 6 }),
      // Less than the shortest day a clock change makes.
      fc.integer({ min: 0, max: 22 * 60 }),
    ).chain(([base, product, timeZone, daysBefore, minutes]) => {
      const expirationDate = Opt.getOrThrow(product.maybeExpirationDate)
      const now = Day.startIn(Day.addDays(expirationDate, -daysBefore), timeZone).pipe(DateTime.add({ minutes }))
      return loadedOf([{ _tag: 'Valid', id: ProductArbitrary.nthId(1), product }]).map((list): State => ({
        ...base,
        list,
        maybeNow: Opt.some(now),
      }))
    }),
  )

  /** Whether each listed row of a valid product has the status the domain gives it at the state's time. */
  const hasDomainStatus = (s: Whole) => {
    const items = s.own.list._tag === 'Loaded' ? s.own.list.items : []
    return listedRows(s).every((row) => {
      const item = items.find(({ id }) => id === row.id)
      if (row._tag !== 'Valid' || item?._tag !== 'Valid') return row._tag === item?._tag
      return Opt.match(Domain.maybeExpiration(item.product), {
        onNone: () => row.status._tag === 'Everlasting',
        onSome: (expiration) => {
          // A product that expires is shown only at a known time.
          const now = Opt.getOrThrow(s.own.maybeNow)
          const freshness = Domain.freshness(now)(expiration)
          const status = Domain.expirationStatus(now)(expiration)
          const expirationDate = {
            day: expiration.expirationDate,
            withYear: Day.toParts(expiration.expirationDate).year !== Day.toParts(Day.fromDateTime(now)).year,
          }
          const expected: Status.ProductStatus = Match.valueTags(status, {
            Expired: ({ daysAgo }): Status.ProductStatus =>
              daysAgo === 1
                ? { _tag: 'ExpiredYesterday', expirationDate }
                : { _tag: 'Stale', expirationDate, ago: Status.spanOf(daysAgo) },
            ExpiringNow: ({ daysLeft }): Status.ProductStatus => ({
              _tag: daysLeft === 0 ? 'ExpiringToday' : 'ExpiringTomorrow',
              expirationDate,
              freshness,
            }),
            ExpiringSoon: ({ daysLeft }): Status.ProductStatus => ({
              _tag: 'ExpiringSoon',
              expirationDate,
              left: Status.spanOf(daysLeft),
              freshness,
            }),
            GettingOld: ({ daysLeft }): Status.ProductStatus => ({
              _tag: 'GettingOld',
              expirationDate,
              left: Status.spanOf(daysLeft),
              freshness,
            }),
            Fresh: ({ daysLeft }): Status.ProductStatus => ({
              _tag: 'Fresh',
              expirationDate,
              left: Status.spanOf(daysLeft),
              freshness,
            }),
          })
          return Equal.equals(row.status, expected)
        },
      })
    })
  }

  test('a valid product has the domain\'s status, with yesterday, today and tomorrow told apart, the domain\'s freshness, its days as a span and its year when it is not today\'s', () => {
    assertProperty([shown], hasDomainStatus)
  })

  test('a valid product within a week of its expiration day has the domain\'s status', () => {
    assertProperty([dueWithinAWeek], hasDomainStatus)
  })

  test('a valid product\'s row has its category, or none', () => {
    assertProperty([shown], (s) => {
      const items = s.own.list._tag === 'Loaded' ? s.own.list.items : []
      return listedRows(s).every((row) => {
        const item = items.find(({ id }) => id === row.id)
        return row._tag !== 'Valid' || item?._tag !== 'Valid'
          || Equal.equals(row.maybeCategory, item.product.maybeCategory)
      })
    })
  })

  /** The status of a product created long ago that expires `days` days after 15 June 2026, at noon in UTC. */
  const statusIn = (days: Opt.Option<number>) => {
    const now = DateTime.makeZonedUnsafe('2026-06-15T12:00:00Z', { timeZone: 'UTC' })
    const product = Opt.getOrThrow(Domain.fromSnapshot({
      maybeName: Opt.some('Milk'),
      maybeCreationDate: Opt.some(DateTime.makeUnsafe('2000-01-01T00:00:00Z')),
      maybeExpirationDate: Opt.some(
        Opt.map(days, (n) => Day.addDays(Day.makeUnsafe({ year: 2026, month: 6, day: 15 }), n)),
      ),
      maybeCategory: Opt.none(),
    }))
    return Opt.getOrThrow(Status.maybeStatusAt(Opt.some(now), product))
  }

  /** The tag of a status, and its span when it has one: what the sign is written from. */
  const signOf = (status: Status.ProductStatus) =>
    status._tag === 'Stale'
      ? `${status.ago.count} ${status.ago._tag} ago`
      : status._tag === 'ExpiringSoon' || status._tag === 'GettingOld' || status._tag === 'Fresh'
      ? `${status.left.count} ${status.left._tag}`
      : status._tag

  // `docs/freshness.md`, "The time left": each row of its table, at its ends.
  test('the time left is today, then days to 13, whole weeks to 62, spans of 30 days to 729, of 365 days after', () => {
    const signs = [0, 1, 2, 13, 14, 20, 21, 62, 63, 89, 90, 729, 730, 1094, 1095, -1, -2, -13, -14, -730]
      .map((days) => [days, signOf(statusIn(Opt.some(days)))])
    expect(Object.fromEntries(signs)).toEqual({
      0: 'ExpiringToday',
      1: 'ExpiringTomorrow',
      2: '2 Days',
      13: '13 Days',
      14: '2 Weeks',
      20: '2 Weeks',
      21: '3 Weeks',
      62: '8 Weeks',
      63: '2 Months',
      89: '2 Months',
      90: '3 Months',
      729: '24 Months',
      730: '2 Years',
      1094: '2 Years',
      1095: '3 Years',
      [-1]: 'ExpiredYesterday',
      [-2]: '2 Days ago',
      [-13]: '13 Days ago',
      [-14]: '2 Weeks ago',
      [-730]: '2 Years ago',
    })
    expect(statusIn(Opt.none())._tag).toBe('Everlasting')
  })

  const daysIn: Readonly<Record<Status.Span['_tag'], number>> = { Days: 1, Weeks: 7, Months: 30, Years: 365 }

  test('a span never says more time than there is, and says all of it but less than one of its units', () => {
    assertProperty([fc.integer({ min: 1, max: 100_000 }).map(PositiveInteger.makeUnsafe)], (days) => {
      const span = Status.spanOf(days)
      const unit = daysIn[span._tag]
      return span.count * unit <= days && days < (span.count + 1) * unit
    })
  })

  test('a date is written with its year exactly when the year is not today\'s', () => {
    const withYear = (days: number) => {
      const status = statusIn(Opt.some(days))
      return status._tag === 'Everlasting' ? undefined : status.expirationDate.withYear
    }
    // 15 June 2026: the last day of 2026 is 199 days ahead, the first of 2025 is 530 days behind.
    expect([withYear(0), withYear(199), withYear(200), withYear(-165), withYear(-166)])
      .toEqual([false, false, true, false, true])
  })

  // Whatever the list shows: the last products may have just been deleted.
  test('the snackbar is the one standing, coming as it says, with the way to undo a deletion when its products can come back', () => {
    assertProperty([state], (s) =>
      Equal.equals(
        program.makeModel(s).snackbar,
        Opt.map(standingOf(s), ({ id, notice, entrance }) => ({
          id,
          entrance,
          notice: notice._tag === 'Deleted'
            ? {
              _tag: 'Deleted',
              count: notice.count,
              maybeUndo: Opt.map(notice.maybeProducts, () => Msg.UndoRequested()),
            }
            : notice,
        })),
      ))
  })

  // Two equal states built apart, by the same seed drawn twice: a function in a model would break it.
  test('is data: equal states, built apart, have equal models', () => {
    assertProperty([fc.integer()], (seed) => {
      const [one] = fc.sample(state, { seed, numRuns: 1 })
      const [other] = fc.sample(state, { seed, numRuns: 1 })
      return one !== undefined && other !== undefined && one !== other
        && Equal.equals(program.makeModel(one), program.makeModel(other))
    })
  })
})

// Guards against the arbitraries silently collapsing to trivial values.
test('arbitraries cover every variant of the state', () => {
  const tags = new Set(
    fc.sample(state, 500).flatMap((s) => {
      const maybeStanding = standingOf(s)
      return [
        `list:${s.own.list._tag}`,
        `selection:${s.own.selection._tag}`,
        `now:${s.own.maybeNow._tag}`,
        `snackbar:${Opt.match(maybeStanding, { onNone: () => 'None', onSome: ({ notice }) => notice._tag })}`,
        ...Opt.toArray(
          Opt.flatMap(
            maybeStanding,
            ({ notice }) =>
              notice._tag === 'Deleted' ? Opt.some(`restorable:${notice.maybeProducts._tag}`) : Opt.none(),
          ),
        ),
        ...(s.own.list._tag === 'Loaded'
          ? [
            `arrivals:${HashSet.size(s.own.list.arrivals) > 0 ? 'Some' : 'None'}`,
            `departures:${s.own.list.departures.length > 0 ? 'Some' : 'None'}`,
          ]
          : []),
      ]
    }),
  )
  expect([...tags].sort()).toEqual([
    'arrivals:None',
    'arrivals:Some',
    'departures:None',
    'departures:Some',
    'list:Failed',
    'list:Loaded',
    'list:Loading',
    'now:None',
    'now:Some',
    'restorable:None',
    'restorable:Some',
    'selection:Deleting',
    'selection:Idle',
    'selection:Selecting',
    'snackbar:DeleteFailed',
    'snackbar:Deleted',
    'snackbar:None',
    'snackbar:RestoreFailed',
  ])
})
