import type * as Tea from '@fgaudo/effect-tea'
import { stateOf } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as fc from 'fast-check'
import * as Products from './children/products/program.test_arbitrary.ts'
import type * as ProductsProgram from './children/products/program.ts'
import { type Message, program, type Scroll, type State, type Way } from './program.ts'

type ProductsMessage = ProductsProgram.Message

// A child's message as the page receives it: the library makes it, the test builds it.
const fromProducts = (message: ProductsMessage): Message => ({ _tag: 'Products', message })

const Msg = Data.taggedEnum<Message>()

/** A height, as a layout gives it. */
export const height = fc.integer({ min: 0, max: 400 })

/** A scroll's distance from the top, a little past it too. */
export const top = fc.integer({ min: -10, max: 10_000 })

/** Any layout of the list, laid out or not. */
const layout = fc.record({ headline: height, list: height, content: fc.integer({ min: 0, max: 2_000 }) })

/** A collapse of the bar, in twentieths. */
const collapse = fc.integer({ min: 0, max: 20 }).map((step) => step / 20)

/** Any phase of the user's scroll. */
const scroll: fc.Arbitrary<Scroll> = fc.constantFrom<Scroll>(
  { _tag: 'Resting' },
  { _tag: 'Dragging' },
  { _tag: 'Coasting' },
)

/** Any way the list last moved. */
const moved: fc.Arbitrary<Way> = fc.constantFrom<Way>({ _tag: 'Up' }, { _tag: 'Down' })

/** A scroll's speed in dp a millisecond, positive down the list: 0, slow, and fast. */
export const velocity = fc.oneof(
  fc.constant(0),
  fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  fc.double({ min: -20, max: 20, noNaN: true }),
)

/** Any state of the page's own. The bar collapses only once the headline is laid out. */
export const own: fc.Arbitrary<State> = fc.record({
  isMenuOpen: fc.boolean(),
  layout,
  collapse,
  generation: fc.nat({ max: 5 }),
  scroll,
  moved,
}).map((state) => state.layout.headline > 0 ? state : { ...state, collapse: 0 })

/** The page's whole state: its own, and its child's. */
export type Whole = Tea.StateOf<typeof program>

/** The whole states of those own states, with any state of the products, told whether the list moves. */
export const wholeOf = (owns: fc.Arbitrary<State>): fc.Arbitrary<Whole> =>
  fc.tuple(owns, Products.state).map(([own, products]) =>
    stateOf(program, own, {
      Products: { ...products, own: { ...products.own, isScrolling: own.scroll._tag !== 'Resting' } },
    })
  )

/** Any state of the page. */
export const state: fc.Arbitrary<Whole> = wholeOf(own)

/** What the list reports of its layout and its scroll, with the value it gives. */
export const reported: fc.Arbitrary<Message> = fc.oneof(
  height.map((height) => Msg.HeadlineLaidOut({ height })),
  height.map((height) => Msg.ListLaidOut({ height })),
  height.map((height) => Msg.ContentSized({ height })),
  fc.tuple(top, velocity).map(([offset, velocity]) => Msg.Scrolled({ offset, velocity })),
  fc.constant(Msg.ScrollStarted()),
  fc.constant(Msg.ScrollReleased()),
  fc.constant(Msg.ScrollEnded()),
  fc.boolean().map((canceled) => Msg.TouchEnded({ canceled })),
)

/** Any message of the page, its child's included. */
export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.constant(Msg.MenuOpened()),
  fc.constant(Msg.MenuClosed()),
  fc.constant(Msg.InfoRequested()),
  fc.constant(Msg.AddRequested()),
  reported,
  Products.message.map(fromProducts),
)
