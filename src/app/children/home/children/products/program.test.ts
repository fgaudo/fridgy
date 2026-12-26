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
import { zone, zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { assertProperty, onlyChanged, outcomesOf } from '#libs/testing/update.test_support.ts'
import type { Group, Item, ProductModel, RowModel } from './list.ts'
import {
  clockRuns,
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

/** Whether the list shows a selection, with its bar: what the back button closes. */
const showsSelection = (state: State) =>
  state.list._tag === 'Loaded' && state.list.items.length > 0 && state.selection._tag !== 'Idle'

/** A time the storage may read a list at, where the time does not matter. */
const noon = DateTime.makeZonedUnsafe({ year: 2026, month: 12, day: 8, hour: 12 }, {
  timeZone: 'Europe/Rome',
  adjustForTimeZone: true,
})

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
 * A message that cannot arrive in that state: a completion while no deletion is in progress, a tick while no listed
 * product expires.
 */
const cannotArrive = (msg: Message, { own }: Whole) =>
  ((msg._tag === 'Deleted' || msg._tag === 'DeleteFailed') && own.selection._tag !== 'Deleting')
  || (msg._tag === 'TimeChanged' && !clockRuns(own))

describe('Products update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcome(msg, before), outcome(msg, before))
    })
  })

  describe('TimeChanged', () => {
    test('stores the time and touches nothing else, while a listed product expires', () => {
      assertProperty([ticking, zoned], (before, now) => {
        const { after, commands } = step(Msg.TimeChanged({ now }), before)
        return Equal.equals(after.own.maybeNow, Opt.some(now)) && onlyChanged(before.own, after.own, 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // The clock runs only while a listed product expires, so a tick heard otherwise is a bug.
    test('is a defect while no listed product expires', () => {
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
    const changed = (products: ReadonlyArray<StoredProduct>, now = noon) =>
      Msg.ListChanged({ result: Result.succeed(products), now })

    test('a failure marks the list as failed, forgets the time and touches nothing else', () => {
      assertProperty([state, fc.string(), zoned], (before, cause, now) => {
        const failed = Msg.ListChanged({ result: Result.fail(new ProductsReadError({ cause })), now })
        const { after, commands } = step(failed, before)
        return after.own.list._tag === 'Failed' && Opt.isNone(after.own.maybeNow)
          && onlyChanged(before.own, after.own, 'list', 'maybeNow')
          && Equal.equals(after.children, before.children)
          && commands.length === 0
      })
    })

    // The clock's time is kept: it may be later than the list's. The first product that expires is shown at once, at
    // the time the list was read, rather than after the clock's first tick.
    test('the time is kept while a product expires, taken from the list when the first comes, and gone with the last', () => {
      assertProperty([state, storedProducts, zoned], (before, stored, now) => {
        const { after } = step(changed(stored, now), before)
        const expected = !hasExpiringProduct(after.own)
          ? Opt.none()
          : Opt.isSome(before.own.maybeNow)
          ? before.own.maybeNow
          : Opt.some(now)
        return Equal.equals(after.own.maybeNow, expected)
      })
    })

    test('a list that loses its last product that expires, and then gains one, shows it at once', () => {
      assertProperty(
        [zoned, fc.uniqueArray(id, { maxLength: 8 }), storedProducts],
        (now, ids, stored) => {
          const milk: StoredProduct = {
            id: ProductArbitrary.nthId(1),
            maybeName: Opt.some('Milk'),
            maybeCreationDate: Opt.some(DateTime.toUtc(now)),
            maybeExpirationDate: Opt.some(Opt.some(Day.fromDateTime(now))),
            maybeCategory: Opt.none(),
          }
          const ticked = step(Msg.TimeChanged({ now }), step(changed([milk], now), program.init.state).after).after
          const withoutExpiring = step(changed(storedWith(ids), now), ticked).after
          const { after } = step(changed(stored, now), withoutExpiring)
          return program.makeModel(after).list._tag === (stored.length === 0 ? 'Empty' : 'Available')
        },
      )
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

    // Sent again as Home is shown again: a new state would draw every row anew.
    test('a change that lists what is already listed, or fails again, keeps the very same state', () => {
      assertProperty([state, storedProducts, fc.boolean()], (before, stored, fails) => {
        const message = fails
          ? Msg.ListChanged({ result: Result.fail(new ProductsReadError({ cause: 'again' })), now: noon })
          : changed(stored)
        const { after: told } = step(message, before)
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
    // A loaded list and no deletion in progress, with a selection that may or may not be among its products.
    const changeable = wholeOf(
      fc.tuple(own, products(), fc.oneof(idle, selecting)).map(([base, items, selection]): State => ({
        ...base,
        list: { _tag: 'Loaded', items },
        selection,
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

    test('are rejected unless the list is loaded and nothing is being deleted', () => {
      assertProperty([state, id, gesture], (before, itemId, by) => {
        fc.pre(before.own.list._tag !== 'Loaded' || before.own.selection._tag === 'Deleting')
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

    test('asks to edit the listed product, as the row shows it, while nothing is selected, and changes nothing', () => {
      assertProperty([state, id], (before, itemId) => {
        const maybeItem = productUnder(before.own, itemId)
        fc.pre(before.own.selection._tag === 'Idle' && Opt.isSome(maybeItem))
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

    test('is rejected while products are selected or deleted, and on an id that names no valid product', () => {
      assertProperty([state, id], (before, itemId) => {
        fc.pre(before.own.selection._tag !== 'Idle' || Opt.isNone(productUnder(before.own, itemId)))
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
    // Its snackbar replaces the one standing, an offer to undo included. The list may have changed meanwhile.
    test('gives back the selection still listed, tells the snackbar of the failure, for a short while, and vibrates', () => {
      assertProperty([stateWith('selection', deleting)], (before) => {
        const { after, commands } = step(Msg.DeleteFailed(), before)
        const listed = listedIds(before.own)
        const kept = before.own.list._tag === 'Loaded'
          ? HashSet.filter(selectedIds(before.own.selection), (id) => HashSet.has(listed, id))
          : selectedIds(before.own.selection)
        return Equal.equals(selectedIds(after.own.selection), kept)
          && after.own.selection._tag === (HashSet.size(kept) === 0 ? 'Idle' : 'Selecting')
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
        const { id, notice } = Opt.getOrThrow(standingOf(before))
        if (notice._tag !== 'Deleted' || Opt.isNone(notice.maybeProducts)) {
          return rejects(Msg.UndoRequested({ id }), before)
        }
        const { after, commands, events } = step(Msg.UndoRequested({ id }), before)
        return Opt.isNone(standingOf(after))
          && Equal.equals(after.own, before.own)
          && Equal.equals(commands, [Cmd.Restore({ products: notice.maybeProducts.value })])
          && events.length === 0
      })
    })

    // A tap on the snackbar of a deletion may arrive once a later one's stands.
    test('is rejected when no snackbar stands, or another one', () => {
      assertProperty([fc.oneof(withStanding, withNone), fc.nat({ max: 20 })], (before, id) => {
        fc.pre(!Opt.exists(standingOf(before), (standing) => standing.id === id))
        return rejects(Msg.UndoRequested({ id }), before)
      })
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

  /** Whether the snackbar standing offers to undo a deletion. */
  const offersUndo = (state: Whole) =>
    Opt.exists(standingOf(state), ({ notice }) => notice._tag === 'Deleted' && Opt.isSome(notice.maybeProducts))

  // The storage is as it was: there is nothing to give back but the news.
  test('RestoreFailed tells the snackbar of the failure, for a short while, vibrates, and changes nothing else', () => {
    assertProperty([state], (before) => {
      fc.pre(!offersUndo(before))
      const { after, commands } = step(Msg.RestoreFailed(), before)
      return Equal.equals(toldIn(after, commands), Opt.some({ notice: { _tag: 'RestoreFailed' }, lasting: 'Short' }))
        && Equal.equals(after.own, before.own)
        && Equal.equals(ownCommands(commands), [Cmd.Vibrate({ feedback: 'Reject' })])
    })
  })

  // A later deletion's products would be lost for good with its offer.
  test('RestoreFailed leaves standing a later deletion\'s offer to undo, and only vibrates', () => {
    assertProperty([withStanding], (before) => {
      fc.pre(offersUndo(before))
      const { after, commands } = step(Msg.RestoreFailed(), before)
      return Equal.equals(standingOf(after), standingOf(before))
        && after.own === before.own
        && Equal.equals(commands, [Cmd.Vibrate({ feedback: 'Reject' })])
    })
  })
})

/** Whether the state lists that key among its own, by value. */
const listens = (state: Whole, key: unknown) => program.subscriptions(state).some((other) => Equal.equals(other, key))

// The storage and the delay of a long press are observed in every state; the clock ticks while the list is loaded.
test('listens to the storage and the delay of a long press always, and to the clock while the list is loaded', () => {
  assertProperty(
    [state],
    (s) => listens(s, 'changes') && listens(s, 'long-press') && listens(s, 'clock') === clockRuns(s.own),
  )
})

// Otherwise the press is Home's, or the platform's, which leaves the app.
test('the output says whether the list shows a selection, which takes the back button', () => {
  assertProperty([state], (s) => program.output(s).showsSelection === showsSelection(s.own))
})

// Home hides its menu and its FAB by the output, and the view draws the selection's bar by the model.
test('the output shows a selection exactly when the model draws its bar', () => {
  assertProperty([state], (s) => {
    const { list } = program.makeModel(s)
    const drawsBar = list._tag === 'Available' && list.deletion._tag !== 'NothingSelected'
    return program.output(s).showsSelection === drawsBar
  })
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

  /** A loaded list of products, with a time while one expires. */
  const loaded = wholeOf(
    fc.tuple(own, products({ minLength: 1 }).chain(loadedOf), zoned).map(([base, list, now]): State => {
      const state: State = { ...base, list }
      return { ...state, maybeNow: hasExpiringProduct(state) ? Opt.some(now) : Opt.none() }
    }),
  )

  const shown = fc.oneof(loaded, grouped)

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

  /** The items of a loaded list. */
  const itemsOf = (s: Whole): ReadonlyArray<Item> => s.own.list._tag === 'Loaded' ? s.own.list.items : []

  /** The group of a product's row. */
  const groupOfRow = (s: Whole) => (row: ProductModel): Group => {
    const item = itemsOf(s).find((item) => item.id === row.id)
    return item === undefined ? 'Due' : groupOf(s)(item)
  }

  test('a list of products is shown at once', () => {
    assertProperty([loaded], (s) => program.makeModel(s).list._tag === 'Available')
  })

  // The list brings the time with it: a product without its status would be a bug, drawn as none.
  test('a product that expires listed at no known time is a defect', () => {
    assertProperty([loaded.filter((s) => hasExpiringProduct(s.own))], (s) => {
      expect(() => program.makeModel({ ...s, own: { ...s.own, maybeNow: Opt.none() } })).toThrow(Tea.InvariantDefect)
      return true
    })
  })

  test('every stored product is a row, with its kind, in its group, each group in the storage\'s order', () => {
    assertProperty([shown], (s) => {
      // Sorting is stable: within a group, the storage's order stays.
      const expected = [...itemsOf(s)].sort((one, other) => RANKS[groupOf(s)(one)] - RANKS[groupOf(s)(other)])
      const listed = rows(s)
      return listed.length === expected.length
        && listed.every((row, index) => row._tag === expected[index]?._tag && row.id === expected[index]?.id)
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

  test('a header counts the products its group lists', () => {
    assertProperty(
      [shown],
      (s) =>
        allRows(s).every((row) =>
          row._tag !== 'Header'
          || row.count === rows(s).filter((product) => groupOfRow(s)(product) === row.group).length
        ),
    )
  })

  test('the top app bar counts the products listed', () => {
    assertProperty([shown], (s) => {
      const { list } = program.makeModel(s)
      return list._tag !== 'Available' || list.total === (s.own.list._tag === 'Loaded' ? s.own.list.items.length : 0)
    })
  })

  test('rows taken out leave the list at once, and rows put back are in it at once', () => {
    const changed = (ns: ReadonlyArray<number>) =>
      Msg.ListChanged({ result: Result.succeed(storedWith(ns.map(ProductArbitrary.nthId))), now: noon })
    const ids = (s: Whole) => rows(s).map((row) => `${row.id}`)
    const loaded = step(changed([1, 2, 3, 4, 5]), program.init.state).after
    const deleted = step(changed([1, 3, 5]), loaded).after
    const restored = step(changed([1, 2, 3, 5]), deleted).after
    expect(ids(loaded)).toEqual(['1', '2', '3', '4', '5'])
    expect(ids(deleted)).toEqual(['1', '3', '5'])
    expect(ids(restored)).toEqual(['1', '2', '3', '5'])
  })

  // A yogurt due in two days, dried beans getting old, a fresh cheese and salt, at noon in Rome.
  test('a group\'s header comes with its first row and goes with its last', () => {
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
    const changed = (products: ReadonlyArray<StoredProduct>) =>
      Msg.ListChanged({ result: Result.succeed(products), now })
    const shownRows = (s: Whole) =>
      allRows(s).map((row) => row._tag === 'Header' ? `${row.count} ${row.group}` : `${row.id}`)
    const loaded =
      step(Msg.TimeChanged({ now }), step(changed([yogurt, beans, cheese, salt]), program.init.state).after)
        .after
    const deleted = step(changed([yogurt, cheese, salt]), loaded).after
    const restored = step(changed([yogurt, beans, cheese, salt]), deleted).after
    const freshDeleted = step(changed([yogurt, beans, salt]), loaded).after
    expect(shownRows(loaded)).toEqual(['1 Due', '1', '1 GettingOld', '2', '2 Fresh', '3', '4'])
    expect(shownRows(deleted)).toEqual(['1 Due', '1', '2 Fresh', '3', '4'])
    expect(shownRows(restored)).toEqual(shownRows(loaded))
    expect(shownRows(freshDeleted)).toEqual(['1 Due', '1', '1 GettingOld', '2', '1 Fresh', '4'])
  })

  test('a row is selected exactly when its id is, and a long press toggles its selection unless a deletion is in progress', () => {
    assertProperty([shown], (s) => {
      const selected = selectedIds(s.own.selection)
      return rows(s).every((row) => {
        const isSelected = HashSet.has(selected, row.id)
        const expectedToggle = s.own.selection._tag === 'Deleting'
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
  test('a tap on a row opens its product while nothing is selected, toggles it while selecting, and does nothing otherwise', () => {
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
          : s.own.selection._tag === 'Idle' && row._tag === 'Valid'
          ? Opt.some(Msg.EditRequested({ id: row.id }))
          : Opt.none()
        return Equal.equals(row.selection.maybeTap, expected)
      }))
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

  /** Whether each row of a valid product has the status the domain gives it at the state's time. */
  const hasDomainStatus = (s: Whole) => {
    const items = s.own.list._tag === 'Loaded' ? s.own.list.items : []
    return rows(s).every((row) => {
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
      return rows(s).every((row) => {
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
              maybeUndo: Opt.map(notice.maybeProducts, () => Msg.UndoRequested({ id })),
            }
            : notice,
        })),
      ))
  })

  // Two equal states built apart: a function in a model would break it.
  test('is data: equal states, built apart, have equal models', () => {
    assertProperty(
      [fc.clone(state, 2)],
      ([one, other]) => one !== other && Equal.equals(program.makeModel(one), program.makeModel(other)),
    )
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
        ...(s.own.list._tag === 'Loaded' ? [`items:${s.own.list.items.length > 0 ? 'Some' : 'None'}`] : []),
      ]
    }),
  )
  expect([...tags].sort()).toEqual([
    'items:None',
    'items:Some',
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
