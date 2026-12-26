import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll, dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Equal from 'effect/Equal'
import * as HashSet from 'effect/HashSet'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Result from 'effect/Result'
import * as fc from 'fast-check'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import * as SnackbarArbitrary from '#app/programs/snackbar/program.test_arbitrary.ts'
import type * as Snackbar from '#app/programs/snackbar/program.ts'
import * as ProductArbitrary from '#domain/product.test_arbitrary.ts'
import * as Domain from '#domain/product.ts'
import { ProductsReadError, type StoredProduct } from '#infrastructure/storage/products.ts'
import * as Day from '#libs/dates/day.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import { held, off, takes } from '#libs/tea-react/control.ts'
import { callComponent, messagesSentBy } from '#libs/tea-react/view.test_support.ts'
import { zone, zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { tagPath } from '#libs/testing/tag-path.test_support.ts'
import { assertProperty, onlyChanged, outcomesOf } from '#libs/testing/update.test_support.ts'
import type { Group, Item, ProductViewModel, RowViewModel } from './list.ts'
import {
  clockRuns,
  gesture,
  grouped,
  hasExpiringProduct,
  id,
  loadedOf,
  message,
  notice,
  own,
  ownOver,
  products,
  state,
  still,
  storedProducts,
  ticking,
  type Whole,
  whileDeleting,
  whileSelecting,
  wholeOf,
  withMenu,
} from './program.test_arbitrary.ts'
import { type Command, type Event, type Message, program, type State, type ViewModel } from './program.ts'
import { type Notice, productsOf, type Selection } from './selection.ts'
import * as Status from './status.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Cmd = Data.taggedEnum<Command>()
const Ev = Data.taggedEnum<Event>()

const { outcome, rejects, step } = outcomesOf(program.update)

const { makeViewModel } = program

const selectedIds = (selection: Selection) =>
  selection._tag === 'Idle' ? HashSet.empty<Domain.ProductId>() : selection.ids

/** The products listed: none while the list is not loaded. */
const itemsOf = ({ list }: State): ReadonlyArray<Item> => list._tag === 'Loaded' ? list.items : []

/** The ids of the listed products: what can be selected. */
const listedIds = (state: State) => HashSet.fromIterable(itemsOf(state).map((item) => item.id))

/** Whether the list shows a selection, with its bar: while it lists products, and some are selected or being deleted. */
const showsSelection = (state: State) => itemsOf(state).length > 0 && state.selection._tag !== 'Idle'

const isMenuOpen = ({ selection }: State) => selection._tag === 'Idle' && selection.isMenuOpen

/** Nothing selected, and no menu: what a selection leaves as it ends. */
const nothingOpen: Selection = { _tag: 'Idle', isMenuOpen: false }

/** Whether a step only closed the menu: with none open, it kept the very same state. */
const onlyMenuClosed = (before: Whole, after: Whole) =>
  isMenuOpen(before.own)
    ? Equal.equals(after.own.selection, nothingOpen) && onlyChanged(before.own, after.own, 'selection')
      && Equal.equals(after.children, before.children)
    : after === before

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

/** Home's own commands among a step's: the snackbar's are its own. */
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

test('starts with the list loading, nothing selected and no menu, with no command', () => {
  expect(program.init.state.own).toEqual({ maybeNow: Opt.none(), list: { _tag: 'Loading' }, selection: nothingOpen })
  expect(program.init.commands ?? []).toEqual([])
})

describe('Home update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcome(msg, before), outcome(msg, before))
    })
  })

  describe('view and update agree', () => {
    // Each message the view sends is accepted in the state it was rendered from, or its control would do nothing.
    // Sent twice from the same frame (a double tap, or a tap on a view that has not caught up yet), it acts once.
    // The add button and a row's tap are the exception: the parent ignores the second once the page is shown.
    // What the user could ask for and `update` accepts is in the view, but for what the view model hides on purpose: a
    // tap that selects while nothing is, as it opens the product instead.
    test('the view sends what update accepts, all of it, and acts once when sent twice', () => {
      // Each tap asks: the parent opens the page once.
      const repeatable = (msg: Message) => msg._tag === 'AddRequested' || msg._tag === 'EditRequested'
      const withheld = (msg: Message, state: Whole) =>
        msg._tag === 'ItemSelected' && msg.by === 'Tap' && !showsSelection(state.own)
      fc.assert(fc.property(state, (before) => {
        const askable = [
          Msg.MenuOpened(),
          Msg.MenuClosed(),
          Msg.InfoRequested(),
          Msg.AddRequested(),
          Msg.SelectionCleared(),
          Msg.DeleteStarted(),
          // The snackbar standing, if any, and another.
          ...[...Opt.toArray(Opt.map(standingOf(before), ({ id }) => id)), 21].map((id) => Msg.UndoRequested({ id })),
          ...itemsOf(before.own).flatMap((item) => [
            ...(['Tap', 'LongPress'] as const).flatMap((by) => [
              Msg.ItemSelected({ id: item.id, by }),
              Msg.ItemDeselected({ id: item.id, by }),
            ]),
            Msg.EditRequested({ id: item.id }),
          ]),
        ]
        expect(dispatchViolations(program.update, {
          state: before,
          held: messagesSentBy<ViewModel, Message>(view, makeViewModel(before)),
          candidates: askable,
          repeatable,
          withheld,
        })).toEqual([])
      }))
    })

    // Guards against the property above passing only because the view sends
    // nothing interesting: the messages that `update` can reject must be
    // reachable from the view.
    test('the view reaches messages that update can reject', () => {
      const sent = new Set(
        fc.sample(state, 1_000).flatMap((s) => messagesSentBy<ViewModel, Message>(view, makeViewModel(s)).map(tagPath)),
      )
      for (
        const expected of [
          'MenuOpened',
          'MenuClosed',
          'InfoRequested',
          'AddRequested',
          'ItemSelected',
          'ItemDeselected',
          'EditRequested',
          'SelectionCleared',
          'DeleteStarted',
          'UndoRequested',
        ]
      ) {
        expect(sent.has(expected)).toBe(true)
      }
    })
  })

  // A selection of products gone would delete what the user no longer sees, and one hidden would come back by itself.
  test('no step leaves selected a product that is not listed', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      const result = outcome(msg, before)
      fc.pre(!result.rejected)
      if (result.rejected) return false
      const { own } = result.after
      return own.selection._tag !== 'Selecting' || HashSet.isSubset(own.selection.ids, listedIds(own))
    })
  })

  describe('MenuOpened and MenuClosed', () => {
    const cases = [
      { msg: Msg.MenuOpened(), isOpenBefore: false },
      { msg: Msg.MenuClosed(), isOpenBefore: true },
    ] as const

    test('open a closed menu, close an open one, and touch nothing else', () => {
      cases.forEach(({ msg, isOpenBefore }) =>
        assertProperty([withMenu({ isMenuOpen: isOpenBefore })], (before) => {
          const { after, commands, events } = step(msg, before)
          return Equal.equals(after.own.selection, { _tag: 'Idle', isMenuOpen: !isOpenBefore })
            && onlyChanged(before.own, after.own, 'selection')
            && Equal.equals(after.children, before.children)
            && commands.length === 0 && events.length === 0
        })
      )
    })

    test('are rejected when the menu is already in the state they ask for', () => {
      cases.forEach(({ msg, isOpenBefore }) =>
        assertProperty([withMenu({ isMenuOpen: !isOpenBefore })], (before) => rejects(msg, before))
      )
    })

    // The selection's actions take the bar's place: the menu is not there to open. Nor may it open while products of
    // a list that shows none are deleted: a deletion that fails gives their selection back.
    test('are rejected while products are selected or deleted', () => {
      assertProperty(
        [fc.oneof(whileSelecting, whileDeleting)],
        (before) => cases.every(({ msg }) => rejects(msg, before)),
      )
    })
  })

  test('InfoRequested closes the menu and asks for the info page, or is rejected when no menu is open', () => {
    assertProperty([state], (before) => {
      if (!isMenuOpen(before.own)) {
        return rejects(Msg.InfoRequested(), before)
      }
      const { after, commands, events } = step(Msg.InfoRequested(), before)
      return onlyMenuClosed(before, after) && commands.length === 0 && Equal.equals(events, [Ev.InfoRequested()])
    })
  })

  // Tapped as the menu opens. The very same state is not drawn again as the page opens. While a selection is shown,
  // the FAB gives way to its actions: a tap from a frame drawn before is rejected.
  test('AddRequested asks for the page that adds products, and closes the menu, or keeps the very same state with none open; it is rejected while the list shows a selection', () => {
    assertProperty([state], (before) => {
      if (showsSelection(before.own)) {
        return rejects(Msg.AddRequested(), before)
      }
      const { after, commands, events } = step(Msg.AddRequested(), before)
      return onlyMenuClosed(before, after) && commands.length === 0 && Equal.equals(events, [Ev.AddRequested()])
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

  describe('ListChanged', () => {
    const changed = (products: ReadonlyArray<StoredProduct>, now = noon) =>
      Msg.ListChanged({ result: Result.succeed(products), now })

    // A selection kept under a list that is not shown would come back with it.
    test('a failure marks the list as failed, forgets the time and drops the selection; a deletion and the menu are left alone', () => {
      assertProperty([state, fc.string(), zoned], (before, cause, now) => {
        const failed = Msg.ListChanged({ result: Result.fail(new ProductsReadError({ cause })), now })
        const { after, commands } = step(failed, before)
        const { selection } = before.own
        return after.own.list._tag === 'Failed' && Opt.isNone(after.own.maybeNow)
          && Equal.equals(after.own.selection, selection._tag === 'Selecting' ? nothingOpen : selection)
          && onlyChanged(before.own, after.own, 'list', 'selection', 'maybeNow')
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
          return makeViewModel(after).list._tag === (stored.length === 0 ? 'Empty' : 'Available')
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

    test('the selection keeps exactly the selected products that still exist; a deletion and the menu are left alone', () => {
      assertProperty([state, storedProducts], (before, stored) => {
        const { after } = step(changed(stored), before)
        if (before.own.selection._tag !== 'Selecting') {
          return Equal.equals(after.own.selection, before.own.selection)
        }
        const existingIds = HashSet.fromIterable(stored.map((input) => input.id))
        const kept = HashSet.intersection(selectedIds(before.own.selection), existingIds)
        return HashSet.size(kept) === 0
          ? Equal.equals(after.own.selection, nothingOpen)
          : after.own.selection._tag === 'Selecting' && Equal.equals(selectedIds(after.own.selection), kept)
      })
    })
  })

  describe('ItemSelected and ItemDeselected', () => {
    // A loaded list, and no deletion in progress.
    const changeable = wholeOf(
      ownOver(products().chain(loadedOf)).filter(({ selection }) => selection._tag !== 'Deleting'),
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

    test('selecting then deselecting restores the state, but for the menu, which is closed', () => {
      assertProperty([changeable, id, gesture, gesture], (before, itemId, selectedBy, deselectedBy) => {
        fc.pre(!HashSet.has(selectedIds(before.own.selection), itemId) && HashSet.has(listedIds(before.own), itemId))
        const selected = step(Msg.ItemSelected({ id: itemId, by: selectedBy }), before).after
        return Equal.equals(step(Msg.ItemDeselected({ id: itemId, by: deselectedBy }), selected).after, {
          ...before,
          own: { ...before.own, selection: isMenuOpen(before.own) ? nothingOpen : before.own.selection },
        })
      })
    })

    // Two fingers in the same frame: the press began on a row before the menu was drawn over it.
    test('a long press with the menu open starts a selection, whose bar takes the menu\'s place', () => {
      assertProperty([withMenu({ isMenuOpen: true }), id], (before, itemId) => {
        fc.pre(HashSet.has(listedIds(before.own), itemId))
        const { after } = step(Msg.ItemSelected({ id: itemId, by: 'LongPress' }), before)
        const { menu, add, list } = makeViewModel(after)
        return Equal.equals(after.own.selection, { _tag: 'Selecting', ids: HashSet.make(itemId) })
          && menu._tag === 'Hidden' && add._tag === 'Hidden'
          && list._tag === 'Available' && list.deletion._tag === 'Possible'
      })
    })

    test('deselecting the last selected id leaves no selection', () => {
      assertProperty([changeable, id, gesture], (before, itemId, by) => {
        fc.pre(Equal.equals(selectedIds(before.own.selection), HashSet.make(itemId)))
        return Equal.equals(step(Msg.ItemDeselected({ id: itemId, by }), before).after.own.selection, nothingOpen)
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
      Opt.fromNullishOr(itemsOf(state).find((item) => item._tag === 'Valid' && item.id === id))

    test('asks to edit the listed product, as the row shows it, while nothing is selected, and closes the menu, or keeps the very same state with none open', () => {
      assertProperty([state, id], (before, itemId) => {
        const maybeItem = productUnder(before.own, itemId)
        fc.pre(before.own.selection._tag === 'Idle' && Opt.isSome(maybeItem))
        const item = Opt.getOrThrow(maybeItem)
        const { after, commands, events } = step(Msg.EditRequested({ id: itemId }), before)
        return onlyMenuClosed(before, after)
          && commands.length === 0
          && item._tag === 'Valid'
          && Equal.equals(events, [Ev.EditRequested({ id: itemId, product: item.product })])
      })
    })

    test('is rejected while products are selected or deleted, and on an id that names no valid product', () => {
      assertProperty([state, id], (before, itemId) => {
        fc.pre(before.own.selection._tag !== 'Idle' || Opt.isNone(productUnder(before.own, itemId)))
        return rejects(Msg.EditRequested({ id: itemId }), before)
      })
    })
  })

  test('SelectionCleared empties the selection, or is rejected when there is none', () => {
    assertProperty([state], (before) => {
      if (before.own.selection._tag !== 'Selecting') {
        return rejects(Msg.SelectionCleared(), before)
      }
      const { after, commands } = step(Msg.SelectionCleared(), before)
      return Equal.equals(after.own.selection, nothingOpen) && onlyChanged(before.own, after.own, 'selection')
        && Equal.equals(after.children, before.children)
        && commands.length === 0
    })
  })

  // The root tells the press only while the output says that it is Home's.
  describe('the back button, which the root tells', () => {
    const pressed = (from: Whole) => applyAll(program.external, [{ _tag: 'BackPressed' }], from)

    test('closes the menu', () => {
      assertProperty([withMenu({ isMenuOpen: true })], (before) => {
        const { state: after, commands, events } = pressed(before)
        return onlyMenuClosed(before, after) && commands.length === 0 && events.length === 0
      })
    })

    // As Material's contextual action bar; a deletion in progress holds the press, so that the app stays.
    test('empties the selection, and changes nothing while it is being deleted', () => {
      assertProperty([state], (before) => {
        fc.pre(showsSelection(before.own))
        const { state: after, commands, events } = pressed(before)
        return (before.own.selection._tag === 'Deleting'
          ? Equal.equals(after, before)
          : Equal.equals(after.own.selection, nothingOpen) && onlyChanged(before.own, after.own, 'selection')
            && Equal.equals(after.children, before.children))
          && commands.length === 0 && events.length === 0
      })
    })

    test('is a defect while no menu is open and no selection is shown', () => {
      assertProperty([state], (before) => {
        fc.pre(!isMenuOpen(before.own) && !showsSelection(before.own))
        expect(() => pressed(before)).toThrow(Tea.InvariantDefect)
        return true
      })
    })
  })

  describe('DeleteStarted', () => {
    test('deletes the selection, keeping its products, or is rejected when there is none', () => {
      assertProperty([state], (before) => {
        const { selection } = before.own
        if (selection._tag !== 'Selecting') {
          return rejects(Msg.DeleteStarted(), before)
        }
        const { after, commands } = step(Msg.DeleteStarted(), before)
        return Equal.equals(after.own.selection, {
          _tag: 'Deleting',
          ids: selection.ids,
          maybeProducts: productsOf(itemsOf(before.own), selection.ids),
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
      assertProperty([whileDeleting], (before) => {
        const { after, commands } = step(Msg.Deleted(), before)
        const { selection } = before.own
        return selection._tag === 'Deleting'
          && Equal.equals(after.own.selection, nothingOpen)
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
    // Its snackbar replaces the one standing, an offer to undo included. The list may have changed meanwhile: one that
    // could not be read gives no selection back.
    test('gives back the selection still listed, tells the snackbar of the failure, for a short while, and vibrates', () => {
      assertProperty([whileDeleting], (before) => {
        const { after, commands } = step(Msg.DeleteFailed(), before)
        const kept = HashSet.intersection(selectedIds(before.own.selection), listedIds(before.own))
        return (HashSet.size(kept) === 0
          ? Equal.equals(after.own.selection, nothingOpen)
          : after.own.selection._tag === 'Selecting' && Equal.equals(selectedIds(after.own.selection), kept))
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

  // The snackbar leaves by itself: Home has nothing to do then.
  test('a snackbar that has stood its time leaves, and Home\'s own state is the very same', () => {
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

// The storage is observed in every state; the clock ticks only while the statuses depend on it.
test('listens to the storage always, and to the clock while a listed product expires', () => {
  assertProperty(
    [state],
    (s) => listens(s, 'changes') && listens(s, 'clock') === clockRuns(s.own),
  )
})

// Otherwise the button is the platform's, which leaves the app.
test('the output gives the back button to the page while its menu is open, or its list shows a selection', () => {
  assertProperty([state], (s) => program.output(s).takesBack === (isMenuOpen(s.own) || showsSelection(s.own)))
})

/** What the list of a drawn tree is given, its widgets drawn as they are at first. */
const listIn = (drawn: ReactNode): Readonly<Record<string, unknown>> => {
  const found: Array<Readonly<Record<string, unknown>>> = []
  const visit = (node: ReactNode): void => {
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    if (!isValidElement(node)) return
    const { type, props } = node as ReactElement<Record<string, unknown>>
    if ('renderItem' in props) {
      found.push(props)
      return
    }
    visit(
      typeof type === 'function'
        ? callComponent(type as (props: unknown) => ReactNode, props)
        : props['children'] as ReactNode,
    )
  }
  visit(drawn)
  const [list] = found
  if (list === undefined || found.length !== 1) throw new Error('Home draws one list')
  return list
}

/** What Home draws for `viewModel`: its view is memoized, and draws a component. */
const drawnFor = (viewModel: ViewModel): ReactNode => {
  const { type, props } = view(viewModel, () => {}) as unknown as Readonly<{
    type: Readonly<{ type: (props: unknown) => ReactNode }>
    props: unknown
  }>
  return callComponent(type.type, props)
}

// FlashList draws a cell again for a new item or a new function. What it costs is in `docs/motion.md`, "The menu
// over the rows".
test('opening the menu draws the rows again; a scroll that changes the bar or the FAB draws none', () => {
  assertProperty([withMenu({ isMenuOpen: false })], (before) => {
    fc.pre(itemsOf(before.own).length > 0)
    const home = drawnFor(makeViewModel(before))
    // A scroll draws again what the widgets hold, and not Home's view.
    const [first, scrolled] = [listIn(home), listIn(home)]
    const opened = listIn(drawnFor(makeViewModel(step(Msg.MenuOpened(), before).after)))
    return first['data'] === scrolled['data'] && first['renderItem'] === scrolled['renderItem']
      && opened['data'] !== first['data'] && opened['renderItem'] !== first['renderItem']
  })
})

// A row's look and action, a product's status and the snackbar are decided here, not in the view.
describe('Home view model', () => {
  // The selection's actions take the bar, and the FAB fades away while they stand.
  test('the menu and the FAB are hidden exactly while the list shows a selection, whose bar is drawn then', () => {
    assertProperty([state], (s) => {
      const { menu, add, list } = makeViewModel(s)
      const shows = showsSelection(s.own)
      return (menu._tag === 'Hidden') === shows && (add._tag === 'Hidden') === shows
        && (list._tag === 'Available' && list.deletion._tag !== 'NothingSelected') === shows
    })
  })

  test('the menu\'s button opens it, and is held while the menu is open, or while products of a list that shows none are deleted', () => {
    assertProperty([state], (s) => {
      const { menu } = makeViewModel(s)
      return menu._tag === 'Hidden'
        || Equal.equals(
          menu.open,
          Equal.equals(s.own.selection, nothingOpen) ? takes(Msg.MenuOpened()) : held,
        )
    })
  })

  test('the buttons of the selection\'s bar take a press, and are off while the products are deleted', () => {
    assertProperty([fc.oneof(whileSelecting, whileDeleting)], (s) => {
      const { list } = makeViewModel(s)
      if (list._tag !== 'Available') return true
      const { deletion } = list
      return s.own.selection._tag === 'Selecting'
        ? Equal.equals(deletion, {
          _tag: 'Possible',
          count: PositiveInteger.makeUnsafe(HashSet.size(s.own.selection.ids)),
          deleteSelected: takes(Msg.DeleteStarted()),
          clearSelection: takes(Msg.SelectionCleared()),
        })
        : Equal.equals(deletion, { _tag: 'InProgress', deleteSelected: off, clearSelection: off })
    })
  })

  /** The rows of a loaded list at a known time, the headers with the products. */
  const allRows = (state: Whole): ReadonlyArray<RowViewModel> => {
    const { list } = makeViewModel(state)
    return list._tag === 'Available' ? list.rows : []
  }

  /** The rows of the products of a loaded list at a known time. */
  const rows = (state: Whole) => allRows(state).filter((row): row is ProductViewModel => row._tag !== 'Header')

  /** A loaded list of products, with a time while one expires. */
  const loaded = wholeOf(ownOver(products({ minLength: 1 }).chain(loadedOf)))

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

  /** The group of a product's row. */
  const groupOfRow = (s: Whole) => (row: ProductViewModel): Group => {
    const item = itemsOf(s.own).find((item) => item.id === row.id)
    return item === undefined ? 'Due' : groupOf(s)(item)
  }

  test('a list of products is shown at once', () => {
    assertProperty([loaded], (s) => makeViewModel(s).list._tag === 'Available')
  })

  // The list brings the time with it: a product without its status would be a bug, drawn as none.
  test('a product that expires listed at no known time is a defect', () => {
    assertProperty([loaded.filter((s) => hasExpiringProduct(s.own))], (s) => {
      expect(() => makeViewModel({ ...s, own: { ...s.own, maybeNow: Opt.none() } })).toThrow(Tea.InvariantDefect)
      return true
    })
  })

  test('every stored product is a row, with its kind, in its group, each group in the storage\'s order', () => {
    assertProperty([shown], (s) => {
      // Sorting is stable: within a group, the storage's order stays.
      const expected = [...itemsOf(s.own)].sort((one, other) => RANKS[groupOf(s)(one)] - RANKS[groupOf(s)(other)])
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
      const { list } = makeViewModel(s)
      return list._tag !== 'Available' || list.total === itemsOf(s.own).length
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

  /** A loaded list of one product, at a time within a week before its expiration day, where the statuses differ. */
  const dueWithinAWeek = wholeOf(
    fc.tuple(
      ProductArbitrary.arbitrary.filter((product) => Opt.isSome(product.maybeExpirationDate)),
      zone,
      fc.integer({ min: 0, max: 6 }),
      // Less than the shortest day a clock change makes.
      fc.integer({ min: 0, max: 22 * 60 }),
    ).chain(([product, timeZone, daysBefore, minutes]) => {
      const expirationDate = Opt.getOrThrow(product.maybeExpirationDate)
      const now = Day.startIn(Day.addDays(expirationDate, -daysBefore), timeZone).pipe(DateTime.add({ minutes }))
      return ownOver(loadedOf([{ _tag: 'Valid', id: ProductArbitrary.nthId(1), product }])).map((state): State => ({
        ...state,
        maybeNow: Opt.some(now),
      }))
    }),
  )

  /** Whether each row of a valid product has the status the domain gives it at the state's time. */
  const hasDomainStatus = (s: Whole) => {
    const items = itemsOf(s.own)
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
      const items = itemsOf(s.own)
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
        makeViewModel(s).snackbar,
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

  // Two equal states built apart: a function in a view model would break it.
  test('is data: equal states, built apart, have equal view models', () => {
    assertProperty(
      [fc.clone(state, 2)],
      ([one, other]) => one !== other && Equal.equals(makeViewModel(one), makeViewModel(other)),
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
        ...(s.own.selection._tag === 'Idle' ? [`menu:${s.own.selection.isMenuOpen ? 'Open' : 'Closed'}`] : []),
        // A deletion whose list was emptied, or could not be read again.
        ...(s.own.selection._tag === 'Deleting' && !showsSelection(s.own) ? ['selection:Deleting, not shown'] : []),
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
    'menu:Closed',
    'menu:Open',
    'now:None',
    'now:Some',
    'restorable:None',
    'restorable:Some',
    'selection:Deleting',
    'selection:Deleting, not shown',
    'selection:Idle',
    'selection:Selecting',
    'snackbar:DeleteFailed',
    'snackbar:Deleted',
    'snackbar:None',
    'snackbar:RestoreFailed',
  ])
})
