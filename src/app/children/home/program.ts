// The page: its child (the products), and what is the page's own (the top app bar's menu, and the ways to the pages
// that add and edit products). A press of the back button is Home's while it has something to close, which its output
// says.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type * as Product from '#domain/product.ts'
import * as Products from './children/products/program.ts'

export type State = Readonly<{ isMenuOpen: boolean }>

/** The page's own messages: its child's are made by `withChildren`. */
type Own = Data.TaggedEnum<{
  // From the view.
  MenuOpened: object
  MenuClosed: object
  InfoRequested: object
  AddRequested: object
}>

const Own = Data.taggedEnum<Own>()

export type Event = Data.TaggedEnum<{
  InfoRequested: object
  AddRequested: object
  /** A product of the list, to be edited. */
  EditRequested: { id: Product.ProductId; product: Product.Product }
}>

const Event = Data.taggedEnum<Event>()

/** The platform's back button, which the root tells while the output says that a press is Home's. */
export type External = Readonly<{ _tag: 'BackPressed' }>

/** Whether a press of the back button is Home's: while its menu is open, or its list shows a selection. */
export type Output = Readonly<{ takesBack: boolean }>

export type Model = Readonly<{
  /**
   * `Hidden` while the list shows a selection, whose actions take the bar. A menu already open stays `Open` until
   * closed, even over a selection, which leaves its item nothing to ask.
   */
  menu: Data.TaggedEnum<{
    Hidden: object
    Closed: { open: Own }
    Open: { close: Own; maybeRequestInfo: Opt.Option<Own> }
  }>
  /** The FAB: `Hidden` while the list shows a selection. */
  add: Data.TaggedEnum<{
    Hidden: object
    Shown: { request: Own }
  }>
  products: Products.Model
}>

const { withChildren } = Tea.program<{
  state: State
  model: Model
  message: Own
  event: Event
  external: External
  output: Output
}>()

/**
 * Asks the root for a page over Home, whose menu closes on the way: it is closed as the user comes back. A menu closed
 * already is the very same state, so that Home is not drawn again as the page opens.
 */
const asking = (state: State, event: Event): Tea.Step<State, never, Event> => ({
  state: state.isMenuOpen ? { ...state, isMenuOpen: false } : state,
  events: [event],
})

export const program = withChildren({
  // Always there: only its subscriptions are turned off, by Home's parent.
  Products: Tea.child(Products.program),
}).make({
  init: { state: { isMenuOpen: false } },
  onEvent: {
    Products: (event) => (state) => asking(state, event),
  },
  // What is on top closes first: the menu, then the list's selection.
  external: (_, children) => (state) =>
    state.isMenuOpen
      ? { state: { ...state, isMenuOpen: false } }
      : children.Products.output().showsSelection
      ? { state, tell: [{ _tag: 'Products', message: { _tag: 'BackPressed' } }] }
      : Tea.defect('BackPressed with nothing to close: the root tells the press only while the output says so'),
  output: (state, children) => ({ takesBack: state.isMenuOpen || children.Products.output().showsSelection }),
  // While the list shows a selection, the menu and the FAB give way to the selection's actions.
  update: (message, children) => (state) =>
    Match.valueTags(message, {
      MenuOpened: () =>
        !state.isMenuOpen && !children.Products.output().showsSelection
          ? { state: { ...state, isMenuOpen: true } }
          : Tea.reject,
      MenuClosed: () => state.isMenuOpen ? { state: { ...state, isMenuOpen: false } } : Tea.reject,
      // Asked from the menu. Not over a selection, which a page over Home would hide.
      InfoRequested: () =>
        state.isMenuOpen && !children.Products.output().showsSelection
          ? asking(state, Event.InfoRequested())
          : Tea.reject,
      // Each tap asks: the parent opens the page once.
      AddRequested: () => !children.Products.output().showsSelection ? asking(state, Event.AddRequested()) : Tea.reject,
    }),
  makeModel: (state, children) => {
    const { showsSelection } = children.Products.output()
    return {
      menu: state.isMenuOpen
        ? {
          _tag: 'Open',
          close: Own.MenuClosed(),
          maybeRequestInfo: showsSelection ? Opt.none() : Opt.some(Own.InfoRequested()),
        }
        : showsSelection
        ? { _tag: 'Hidden' }
        : { _tag: 'Closed', open: Own.MenuOpened() },
      add: showsSelection ? { _tag: 'Hidden' } : { _tag: 'Shown', request: Own.AddRequested() },
      products: children.Products(),
    }
  },
})

export type Message = Tea.MessageOf<typeof program>

export type Command = Tea.CommandOf<typeof program>
