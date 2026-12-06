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
 * The user's scroll: at rest, under the finger, or carried by its momentum. The messages `ScrollStarted`,
 * `ScrollReleased`, `ScrollEnded` and `TouchEnded`.
 */
export type Scroll = Data.TaggedEnum<{ Resting: object; Dragging: object; Coasting: object }>

const resting: Scroll = { _tag: 'Resting' }

const dragging: Scroll = { _tag: 'Dragging' }

const coasting: Scroll = { _tag: 'Coasting' }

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
  scroll: Scroll
  moved: Way
}>

/** The page's own messages: its child's are made by `withChildren`. */
type Own = Data.TaggedEnum<{
  // From the view.
  MenuOpened: object
  MenuClosed: object
  InfoRequested: object
  AddRequested: object
  /** The finger starts to drag the list. */
  ScrollStarted: object
  /** The finger leaves the list. */
  ScrollReleased: object
  /**
   * How far the list has scrolled, in dp from its top, and its speed in dp a millisecond, positive down the list.
   * The first event of a scroll view may give the wrong sign: React Native's difference overflows (`docs/motion.md`,
   * "Home's top app bar and its FAB").
   */
  Scrolled: { offset: number; velocity: number }
  /** The end of a momentum, which follows every release, even one without a fling. */
  ScrollEnded: object
  /** A touch on the list is over: lifted, or taken away by Android (`canceled`), as when the app leaves under it. */
  TouchEnded: { canceled: boolean }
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
  scrollStarted: Own
  scrollReleased: Own
  scrollEnded: Own
  // Filled by the view with what the list reports.
  scrolled: Readonly<{ _tag: 'Scrolled' }>
  touchEnded: Readonly<{ _tag: 'TouchEnded' }>
  headlineLaidOut: Readonly<{ _tag: 'HeadlineLaidOut' }>
  listLaidOut: Readonly<{ _tag: 'ListLaidOut' }>
  contentSized: Readonly<{ _tag: 'ContentSized' }>
  products: Products.Model
}>

// In dp a millisecond, as React Native gives a scroll's speed. A finger held on the list trembles a few pixels each way,
// a frame apart: slower than this, a scroll tells no way, and the add button does not flicker under it
// (`docs/motion.md`, "Home's top app bar and its FAB", decision 7).
const leastSpeed = 0.2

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
  // The list drawn anew is at rest: the old one's end of momentum never comes.
  if (isResized && state.collapse > 0) {
    return { ...state, layout, collapse: 0, generation: state.generation + 1, scroll: resting }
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
  // moves.
  Products: Tea.child(Products.program, {
    tell: (state: State) => ({ _tag: 'ScrollChanged', isScrolling: state.scroll._tag !== 'Resting' }),
  }),
}).make({
  init: {
    state: {
      isMenuOpen: false,
      layout: { headline: 0, list: 0, content: 0 },
      collapse: 0,
      generation: 0,
      scroll: resting,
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
      // A drag can catch a momentum.
      ScrollStarted: () => ({
        state: state.scroll._tag === 'Dragging' ? state : { ...state, scroll: dragging },
      }),
      ScrollReleased: () => ({
        state: state.scroll._tag === 'Dragging' ? { ...state, scroll: coasting } : state,
      }),
      // As far as the bar's collapse and the way tell it apart. A slow scroll tells no way, and nor does one at the
      // list's top, where the button is extended whatever the way: the bounce back from past the top draws nothing.
      Scrolled: ({ offset, velocity }) => {
        const collapse = collapseAt(offset, state.layout)
        const moved = collapse === 0 || Math.abs(velocity) < leastSpeed ? state.moved : velocity > 0 ? down : up
        return {
          state: collapse === state.collapse && moved._tag === state.moved._tag ? state : { ...state, collapse, moved },
        }
      },
      // Only a momentum ends. An end during a drag is the previous release's, which React Native may send once the
      // next drag has begun (`docs/motion.md`, "Home's top app bar and its FAB").
      ScrollEnded: () => ({
        state: state.scroll._tag === 'Coasting' ? { ...state, scroll: resting } : state,
      }),
      // A drag that Android cancels has neither a release nor a momentum: React Native's scroll view sends neither
      // (`docs/motion.md`, "Home's top app bar and its FAB"). A lifted touch is the release's to tell.
      TouchEnded: ({ canceled }) => ({
        state: canceled && state.scroll._tag === 'Dragging' ? { ...state, scroll: resting } : state,
      }),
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
    scrollStarted: Own.ScrollStarted(),
    scrollReleased: Own.ScrollReleased(),
    scrollEnded: Own.ScrollEnded(),
    scrolled: { _tag: 'Scrolled' },
    touchEnded: { _tag: 'TouchEnded' },
    headlineLaidOut: { _tag: 'HeadlineLaidOut' },
    listLaidOut: { _tag: 'ListLaidOut' },
    contentSized: { _tag: 'ContentSized' },
    products: children.Products(),
  }),
})

export type Message = Tea.MessageOf<typeof program>

export type Command = Tea.CommandOf<typeof program>
