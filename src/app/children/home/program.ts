// The page: its child (the products), and what is the page's own (the top app bar's menu, the ways to the pages that
// add and edit products, and the scrolling, which the top app bar and the add button follow). A press of the back
// button is Home's while it has something to close, which its output says.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Equal from 'effect/Equal'
import * as Match from 'effect/Match'
import type * as Product from '#domain/product.ts'
import * as Products from './children/products/program.ts'

/**
 * The heights the list's layout gives, 0 until it gives them: its headline's, its own and its content's. The messages
 * `HeadlineLaidOut`, `ListLaidOut` and `ContentSized`.
 */
export type Layout = Readonly<{ headline: number; list: number; content: number }>

/**
 * Whether the list holds a touch: free, or held from the touch it takes to the touch's end. The messages `ListHeld`
 * and `ListLetGo`.
 */
export type Touch = Data.TaggedEnum<{ Free: object; Held: object }>

const free: Touch = { _tag: 'Free' }

const held: Touch = { _tag: 'Held' }

/** The way the list last moved below its top: up at first. The message `Scrolled`. */
export type Way = Data.TaggedEnum<{ Up: object; Down: object }>

const up: Way = { _tag: 'Up' }

const down: Way = { _tag: 'Down' }

export type State = Readonly<{
  isMenuOpen: boolean
  layout: Layout
  /**
   * How far the top app bar has collapsed, from 0 to 1, as its headline, the top of the list, scrolls out of view
   * (`docs/motion.md`, "Home's top app bar and its FAB"). In twentieths. The message `Scrolled`.
   */
  collapse: number
  /** Counts the times the list was drawn anew, at its top. */
  generation: number
  touch: Touch
  moved: Way
}>

/** The page's own messages: its child's are made by `withChildren`. */
type Own = Data.TaggedEnum<{
  // From the view.
  MenuOpened: object
  MenuClosed: object
  InfoRequested: object
  AddRequested: object
  /** The list takes a touch: a drag starts, or a finger lands on the list while it coasts. */
  ListHeld: object
  /**
   * A touch on the list is over: lifted, or taken away by Android, as when the app leaves under it. A tap on a row
   * ends one that the list never took.
   */
  ListLetGo: object
  /**
   * How far the list has scrolled, in dp from its top, and its speed in dp a millisecond, positive down the list.
   * The first event of a scroll view may give the wrong sign: React Native's difference overflows (`docs/motion.md`,
   * "Home's top app bar and its FAB").
   */
  Scrolled: { offset: number; velocity: number }
  HeadlineLaidOut: { height: number }
  ListLaidOut: { height: number }
  ContentSized: { height: number }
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
  menu: Data.TaggedEnum<{
    Closed: { open: Own }
    Open: { close: Own; requestInfo: Own }
  }>
  add: Own
  /** From 0 to 1: the headline fades out, and the small title and the bar's color fade in. */
  collapse: number
  /** A new key draws the list anew, at its top. */
  listKey: number
  /**
   * Where the list rests: at its top, with the headline just out of view, or past it a dp apart to the list's end.
   * Free until the headline is laid out.
   */
  snap: Data.TaggedEnum<{ Free: object; Snapping: { offsets: ReadonlyArray<number> } }>
  /** The add button is the icon alone after a move down the list, but at its top. */
  fab: Data.TaggedEnum<{ Extended: object; Icon: object }>
  // What the list reports, whatever the state: a report the model withheld would be lost by a view not yet drawn
  // again.
  listHeld: Own
  listLetGo: Own
  // Filled by the view with what the list reports.
  scrolled: Readonly<{ _tag: 'Scrolled' }>
  headlineLaidOut: Readonly<{ _tag: 'HeadlineLaidOut' }>
  listLaidOut: Readonly<{ _tag: 'ListLaidOut' }>
  contentSized: Readonly<{ _tag: 'ContentSized' }>
  products: Products.Model
}>

// In dp a millisecond, as React Native gives a scroll's speed: as slow as Android's least fling. A finger lifted from
// the list rolls back a little, slower than this, and turns no add button (`docs/motion.md`, "Home's top app bar and
// its FAB", decision 7).
const leastSpeed = 0.05

// Each step draws a frame: twenty are a fade, and leave the frames between them to the scroll.
const steps = 20

// Rounded, so that a snap that lands a device pixel short of the headline's end collapses it whole.
const collapseAt = (top: number, { headline }: Layout) =>
  headline > 0 ? Math.round(Math.min(Math.max(top / headline, 0), 1) * steps) / steps : 0

// Android stops a fling at the last offset, so the offsets go on past the headline to the list's end
// (`docs/motion.md`, "Home's top app bar and its FAB", decision 4).
const snapOffsets = ({ headline, list, content }: Layout): ReadonlyArray<number> => {
  const end = content - list
  const past = end > headline ? Math.ceil(end - headline) : 0
  return [0, headline, ...Array.from({ length: past }, (_, i) => Math.min(headline + i + 1, end))]
}

/**
 * A new layout, which Android follows with no scroll event. A new size of the screen or of the font moves the scroll
 * where nothing tells: the list is drawn anew at its top, and the bar expands. A list that gets shorter is pulled back
 * within its end: the bar collapses no further than the list can scroll. The layout it already has is the very same
 * state. A recreated activity mounts the list anew, at its top. The safe area gives the system bars' insets after the
 * first layout: the list's height changes, and the bar expands (`docs/motion.md`, "Home's top app bar").
 */
const laidOut = (state: State, layout: Layout): State => {
  if (Equal.equals(layout, state.layout)) {
    return state
  }
  const isResized = layout.headline !== state.layout.headline || layout.list !== state.layout.list
  // The list drawn anew is free: the old one's end of a touch never comes.
  if (isResized && state.collapse > 0) {
    return { ...state, layout, collapse: 0, generation: state.generation + 1, touch: free }
  }
  return { ...state, layout, collapse: Math.min(state.collapse, collapseAt(layout.content - layout.list, layout)) }
}

const { withChildren } = Tea.program<{
  state: State
  model: Model
  message: Own
  event: Event
  external: External
  output: Output
}>()

export const program = withChildren({
  // Always there: only its subscriptions are turned off, by Home's parent. Its rows take no press while the list
  // is held.
  Products: Tea.child(Products.program, {
    tell: (state: State) => ({ _tag: 'HoldChanged', isHeld: state.touch._tag === 'Held' }),
  }),
}).make({
  init: {
    state: {
      isMenuOpen: false,
      layout: { headline: 0, list: 0, content: 0 },
      collapse: 0,
      generation: 0,
      touch: free,
      moved: up,
    },
  },
  onEvent: {
    Products: (event) => (state) => ({ state, events: [event] }),
  },
  // What is on top closes first: the menu, then the list's selection.
  external: (_, children) => (state) =>
    state.isMenuOpen
      ? { state: { ...state, isMenuOpen: false } }
      : children.Products.output().takesBack
      ? { state, tell: [{ _tag: 'Products', message: { _tag: 'BackPressed' } }] }
      : Tea.defect('BackPressed with nothing to close: the root tells the press only while the output says so'),
  output: (state, children) => ({ takesBack: state.isMenuOpen || children.Products.output().takesBack }),
  // The list reports its scroll and its layout at every event, and most change nothing: those keep the very same
  // state, so that no frame is drawn.
  update: (message) => (state) =>
    Match.valueTags(message, {
      MenuOpened: () => !state.isMenuOpen ? { state: { ...state, isMenuOpen: true } } : Tea.reject,
      MenuClosed: () => state.isMenuOpen ? { state: { ...state, isMenuOpen: false } } : Tea.reject,
      // Asked from the menu, which closes on the way.
      InfoRequested: () =>
        state.isMenuOpen
          ? { state: { ...state, isMenuOpen: false }, events: [Event.InfoRequested()] }
          : Tea.reject,
      // Each tap asks: the parent opens the page once.
      AddRequested: () => ({ state, events: [Event.AddRequested()] }),
      // Both are one gesture's, which ends however it ends: a hold never outlives its touch (`docs/motion.md`, "Home's
      // rows", decision 5).
      ListHeld: () => ({ state: state.touch._tag === 'Held' ? state : { ...state, touch: held } }),
      // A tap's end, which the list never held, keeps the very same state.
      ListLetGo: () => ({ state: state.touch._tag === 'Free' ? state : { ...state, touch: free } }),
      // As far as the bar's collapse and the way tell it apart. A slow scroll tells no way, and nor does one at the
      // list's top, where the button is extended whatever the way: the bounce back from past the top draws nothing.
      Scrolled: ({ offset, velocity }) => {
        const collapse = collapseAt(offset, state.layout)
        const moved = collapse === 0 || Math.abs(velocity) < leastSpeed ? state.moved : velocity > 0 ? down : up
        return {
          state: collapse === state.collapse && moved._tag === state.moved._tag ? state : { ...state, collapse, moved },
        }
      },
      HeadlineLaidOut: ({ height }) => ({ state: laidOut(state, { ...state.layout, headline: height }) }),
      ListLaidOut: ({ height }) => ({ state: laidOut(state, { ...state.layout, list: height }) }),
      ContentSized: ({ height }) => ({ state: laidOut(state, { ...state.layout, content: height }) }),
    }),
  makeModel: (state, children) => ({
    menu: state.isMenuOpen
      ? { _tag: 'Open', close: Own.MenuClosed(), requestInfo: Own.InfoRequested() }
      : { _tag: 'Closed', open: Own.MenuOpened() },
    add: Own.AddRequested(),
    collapse: state.collapse,
    listKey: state.generation,
    snap: state.layout.headline > 0 ? { _tag: 'Snapping', offsets: snapOffsets(state.layout) } : { _tag: 'Free' },
    fab: state.collapse > 0 && state.moved._tag === 'Down' ? { _tag: 'Icon' } : { _tag: 'Extended' },
    listHeld: Own.ListHeld(),
    listLetGo: Own.ListLetGo(),
    scrolled: { _tag: 'Scrolled' },
    headlineLaidOut: { _tag: 'HeadlineLaidOut' },
    listLaidOut: { _tag: 'ListLaidOut' },
    contentSized: { _tag: 'ContentSized' },
    products: children.Products(),
  }),
})

export type Message = Tea.MessageOf<typeof program>

export type Command = Tea.CommandOf<typeof program>
