import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import { applyAll, dispatchViolations } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import type { ProductId } from '#domain/product.ts'
import { messagesSentBy, viewsDrawnAgain } from '#libs/tea-react/view.test_support.ts'
import { tagPath } from '#libs/testing/tag-path.test_support.ts'
import { assertProperty, onlyChanged, outcomesOf } from '#libs/testing/update.test_support.ts'
import { clockRuns } from './children/products/program.test_arbitrary.ts'
import * as Products from './children/products/program.ts'
import * as ProductsView from './children/products/view.tsx'
import { message, own, state, type Whole, wholeOf } from './program.test_arbitrary.ts'
import { type Event, type Message, type Model, program, type State } from './program.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const Ev = Data.taggedEnum<Event>()
const ProductsMsg = Data.taggedEnum<Products.Message>()

const { outcome, rejects, step } = outcomesOf(program.update)

const { makeModel } = program

type ProductsMessage = Products.Message

// A child's message as the page receives it: the library makes it, the test builds it.
const fromProducts = (message: ProductsMessage): Message => ({ _tag: 'Products', message })

/** The whole states of the page, with its own state changed as `change` says. */
const changed = (change: (own: State) => State) => wholeOf(own.map(change))

/** The state of the products, as the library keeps it: what a precondition of a test reads. */
const productsOf = (state: Whole) => Opt.getOrThrow(state.children.Products).state.own

/** The id of the products' snackbar standing, if any. */
const standingId = (state: Whole) =>
  Opt.flatMap(
    Opt.getOrThrow(state.children.Products).state.children.Snackbar,
    ({ state }) => Opt.map(state.maybeStanding, ({ id }) => id),
  )

/**
 * A message that cannot arrive in that state: a completion outside its deletion, a tick while the list is not loaded.
 */
const cannotArrive = (msg: Message, before: Whole) => {
  if (msg._tag !== 'Products') {
    return false
  }
  const products = productsOf(before)
  const inner = msg.message
  return ((inner._tag === 'Deleted' || inner._tag === 'DeleteFailed') && products.selection._tag !== 'Deleting')
    || (inner._tag === 'TimeChanged' && !clockRuns(products))
}

/** Whether the list shows a selection: while it lists products, and some are selected or being deleted. */
const showsSelection = (state: Whole) => {
  const products = productsOf(state)
  return products.list._tag === 'Loaded' && products.list.items.length > 0 && products.selection._tag !== 'Idle'
}

/** Whether a step only closed the menu: with none open, it kept the very same state. */
const menuClosed = (before: Whole, after: Whole) =>
  before.own.isMenuOpen
    ? !after.own.isMenuOpen && onlyChanged(before.own, after.own, 'isMenuOpen') && after.children === before.children
    : after === before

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
    // The add button is the exception: the parent ignores its second tap once the page that adds is shown.
    // What the user could ask for and `update` accepts is in the view, but for what the model hides on purpose:
    // a list that is not shown, or not yet; a tap that selects while nothing is, as it opens the product instead.
    test('the view sends what update accepts, all of it, and acts once when sent twice', () => {
      const listOf = (state: Whole) => makeModel(state).products.list
      const isListShown = (state: Whole) => listOf(state)._tag === 'Available'
      const isShown = (state: Whole, id: ProductId) => {
        const list = listOf(state)
        return list._tag === 'Available'
          && list.rows.some((row) => row._tag !== 'Header' && row.id === id)
      }
      const isSelecting = (state: Whole) => {
        const list = listOf(state)
        return list._tag === 'Available' && list.deletion._tag !== 'NothingSelected'
      }
      // Each tap asks: the parent opens the page once.
      const repeatable = (msg: Message) =>
        msg._tag === 'AddRequested' || (msg._tag === 'Products' && msg.message._tag === 'EditRequested')
      const withheld = (msg: Message, state: Whole) => {
        if (msg._tag === 'Products') {
          const inner = msg.message
          if (inner._tag === 'ItemSelected' && inner.by === 'Tap' && !isSelecting(state)) {
            return true
          }
          return inner._tag === 'ItemSelected' || inner._tag === 'ItemDeselected' || inner._tag === 'EditRequested'
            ? !isShown(state, inner.id)
            : !isListShown(state)
        }
        return false
      }
      fc.assert(fc.property(state, (before) => {
        const products = productsOf(before)
        const items = products.list._tag === 'Loaded' ? products.list.items : []
        const askable = [
          Msg.MenuOpened(),
          Msg.MenuClosed(),
          Msg.InfoRequested(),
          Msg.AddRequested(),
          ...[
            ProductsMsg.SelectionCleared(),
            ProductsMsg.DeleteStarted(),
            // The snackbar standing, if any, and another.
            ...[...Opt.toArray(standingId(before)), 21].map((id) => ProductsMsg.UndoRequested({ id })),
            ...items.flatMap((item) => [
              ...(['Tap', 'LongPress'] as const).flatMap((by) => [
                ProductsMsg.ItemSelected({ id: item.id, by }),
                ProductsMsg.ItemDeselected({ id: item.id, by }),
              ]),
              ProductsMsg.EditRequested({ id: item.id }),
            ]),
          ].map(fromProducts),
        ]
        expect(dispatchViolations(program.update, {
          state: before,
          held: messagesSentBy<Model, Message>(view, makeModel(before)),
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
        fc.sample(state, 1_000).flatMap((s) => messagesSentBy<Model, Message>(view, makeModel(s)).map(tagPath)),
      )
      for (
        const expected of [
          'MenuOpened',
          'MenuClosed',
          'InfoRequested',
          'AddRequested',
          'Products › ItemSelected',
          'Products › ItemDeselected',
          'Products › EditRequested',
          'Products › SelectionCleared',
          'Products › DeleteStarted',
          'Products › UndoRequested',
        ]
      ) {
        expect(sent.has(expected)).toBe(true)
      }
    })
  })

  describe('MenuOpened and MenuClosed', () => {
    const cases = [
      { msg: Msg.MenuOpened(), isOpenBefore: false },
      { msg: Msg.MenuClosed(), isOpenBefore: true },
    ] as const

    test('open a closed menu, close an open one, and touch nothing else', () => {
      cases.forEach(({ msg, isOpenBefore }) =>
        assertProperty([changed((own) => ({ ...own, isMenuOpen: isOpenBefore }))], (from) => {
          fc.pre(isOpenBefore || !showsSelection(from))
          const { after, commands } = step(msg, from)
          return after.own.isMenuOpen === !isOpenBefore && onlyChanged(from.own, after.own, 'isMenuOpen')
            && after.children === from.children
            && commands.length === 0
        })
      )
    })

    test('are rejected when the menu is already in the state they ask for', () => {
      cases.forEach(({ msg, isOpenBefore }) =>
        assertProperty([changed((own) => ({ ...own, isMenuOpen: !isOpenBefore }))], (from) => rejects(msg, from))
      )
    })
  })

  // A selection may start while the menu is open: About is not asked for over it.
  test('InfoRequested closes the menu and asks for the info page, or is rejected when the menu is closed or the list shows a selection', () => {
    assertProperty([state], (before) => {
      if (!before.own.isMenuOpen || showsSelection(before)) {
        return rejects(Msg.InfoRequested(), before)
      }
      const { after, commands, events } = step(Msg.InfoRequested(), before)
      return !after.own.isMenuOpen
        && onlyChanged(before.own, after.own, 'isMenuOpen')
        && commands.length === 0
        && Equal.equals(events, [Ev.InfoRequested()])
    })
  })

  // The selection's actions take the bar's place: the menu is not there to open.
  test('MenuOpened is rejected while the list shows a selection', () => {
    assertProperty([state], (before) => {
      fc.pre(showsSelection(before))
      return rejects(Msg.MenuOpened(), before)
    })
  })

  // Tapped as the menu opens. The very same state is not drawn again as the page opens.
  test('AddRequested asks for the page that adds products, and closes the menu, or keeps the very same state with none open', () => {
    assertProperty([state], (before) => {
      fc.pre(!showsSelection(before))
      const { after, commands, events } = step(Msg.AddRequested(), before)
      return menuClosed(before, after) && commands.length === 0 && Equal.equals(events, [Ev.AddRequested()])
    })
  })

  // The FAB gives way to the selection's actions: a tap from a frame drawn before is rejected.
  test('AddRequested is rejected while the list shows a selection', () => {
    assertProperty([state], (before) => {
      fc.pre(showsSelection(before))
      return rejects(Msg.AddRequested(), before)
    })
  })

  // Products' event goes up as Home's: the root opens the page that edits.
  test('a product to edit is asked for as the list asks, and the menu closes, or the state stays the very same with none open', () => {
    assertProperty([state], (before) => {
      const products = productsOf(before)
      fc.pre(products.list._tag === 'Loaded' && products.selection._tag === 'Idle')
      const items = products.list._tag === 'Loaded' ? products.list.items : []
      return items.every((item) => {
        if (item._tag !== 'Valid') return true
        const { after, events } = step(fromProducts(ProductsMsg.EditRequested({ id: item.id })), before)
        return menuClosed(before, after)
          && Equal.equals(events, [Ev.EditRequested({ id: item.id, product: item.product })])
      })
    })
  })

  // The root tells the press only while the output says that it is Home's. What is on top closes first.
  describe('the back button, which the root tells', () => {
    const pressed = (from: Whole) => applyAll(program.external, [{ _tag: 'BackPressed' }], from)

    test('closes the menu, and leaves the selection for the next press', () => {
      assertProperty([changed((own) => ({ ...own, isMenuOpen: true }))], (from) => {
        const { state: after, commands, events } = pressed(from)
        return !after.own.isMenuOpen && onlyChanged(from.own, after.own, 'isMenuOpen')
          && Equal.equals(after.children, from.children)
          && commands.length === 0 && events.length === 0
      })
    })

    test('with the menu closed, goes to the list while it shows a selection', () => {
      assertProperty([changed((own) => ({ ...own, isMenuOpen: false }))], (from) => {
        fc.pre(showsSelection(from))
        const { state: after } = pressed(from)
        const told = Products.program.external({ _tag: 'BackPressed' })(Opt.getOrThrow(from.children.Products).state)
        return after.own === from.own
          && Equal.equals(Opt.map(after.children.Products, ({ state }) => state), Opt.some(told.state))
      })
    })

    test('is a defect while the menu is closed and the list shows no selection', () => {
      fc.assert(fc.property(changed((own) => ({ ...own, isMenuOpen: false })), (from) => {
        fc.pre(!showsSelection(from))
        expect(() => pressed(from)).toThrow(Tea.InvariantDefect)
      }))
    })
  })
})

// The library keeps the child's model while the child keeps its very same state: a state of Home's own, as the menu,
// draws neither the empty state nor the snackbar, and gives the list the very same rows, which it then draws none of.
test('a step draws the empty state and the snackbar again, and gives the list new rows, only when it changes the state of the products', () => {
  const toProducts = Tea.forwardTo<Message, 'Products'>(() => {}, 'Products')
  assertProperty([state, message], (before, msg) => {
    fc.pre(!cannotArrive(msg, before))
    const result = outcome(msg, before)
    fc.pre(!result.rejected)
    if (result.rejected) return false
    const [was, is] = [makeModel(before), makeModel(result.after)]
    const isChanged = Opt.getOrThrow(result.after.children.Products) !== Opt.getOrThrow(before.children.Products)
    const drawn = viewsDrawnAgain(view, was, is, {
      emptyState: ProductsView.emptyState,
      snackbar: ProductsView.snackbar,
    })
    expect(drawn).toEqual(isChanged ? ['emptyState', 'snackbar'] : [])
    expect(ProductsView.rows(is.products, toProducts) === ProductsView.rows(was.products, toProducts)).toBe(!isChanged)
    return true
  })
})

// Two equal states built apart: a function in a model would break it.
test('the model is data: equal states, built apart, have equal models', () => {
  assertProperty(
    [fc.clone(state, 2)],
    ([one, other]) => one !== other && Equal.equals(makeModel(one), makeModel(other)),
  )
})

/** The keys of the child's subscriptions, as the page lists them. */
const productsKeys = (state: Whole) =>
  program.subscriptions(state).flatMap((key) => typeof key === 'object' && key._tag === 'Products' ? [key.key] : [])

// A child's subscriptions run only if the page passes them on.
test('its child listens to the storage, and to the clock while the list is loaded', () => {
  assertProperty([state], (s) => {
    const keys = productsKeys(s)
    return keys.includes('changes') && keys.includes('clock') === clockRuns(productsOf(s))
  })
})

// Otherwise the button is the platform's, which leaves the app.
test('the output gives the back button to the page while its menu is open, or its list shows a selection', () => {
  assertProperty([state], (s) => program.output(s).takesBack === (s.own.isMenuOpen || showsSelection(s)))
})

// The selection's actions take the bar, and the FAB fades away while they stand.
test('the FAB is hidden exactly while the list shows a selection, and the menu too unless it is open', () => {
  assertProperty([state], (s) => {
    const { menu, add } = makeModel(s)
    return (add._tag === 'Hidden') === showsSelection(s)
      && menu._tag === (s.own.isMenuOpen ? 'Open' : showsSelection(s) ? 'Hidden' : 'Closed')
  })
})

test('the open menu offers About exactly while the list shows no selection', () => {
  assertProperty([changed((own) => ({ ...own, isMenuOpen: true }))], (s) => {
    const { menu } = makeModel(s)
    return menu._tag === 'Open' && Opt.isSome(menu.maybeRequestInfo) === !showsSelection(s)
  })
})

test('the page has no subscription of its own', () => {
  assertProperty([state], (s) => program.subscriptions(s).every((key) => key._tag === 'Products'))
})

test('starts its child as the child starts, with its commands', () => {
  expect(program.init.state.own).toEqual({ isMenuOpen: false })
  expect(Opt.map(program.init.state.children.Products, ({ state }) => state)).toEqual(
    Opt.some(Products.program.init.state),
  )
  expect(program.init.commands ?? []).toEqual(
    (Products.program.init.commands ?? []).map((command) => ({ _tag: 'Products', instance: 1, command })),
  )
})
