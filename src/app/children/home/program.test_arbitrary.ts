import type * as Tea from '@fgaudo/effect-tea'
import { stateOf } from '@fgaudo/effect-tea/testing'
import * as Data from 'effect/Data'
import * as fc from 'fast-check'
import * as Products from './children/products/program.test_arbitrary.ts'
import type * as ProductsProgram from './children/products/program.ts'
import { type Message, program, type State } from './program.ts'

type ProductsMessage = ProductsProgram.Message

// A child's message as the page receives it: the library makes it, the test builds it.
const fromProducts = (message: ProductsMessage): Message => ({ _tag: 'Products', message })

const Msg = Data.taggedEnum<Message>()

/** Any state of the page's own. */
export const own: fc.Arbitrary<State> = fc.record({ isMenuOpen: fc.boolean() })

/** The page's whole state: its own, and its child's. */
export type Whole = Tea.StateOf<typeof program>

/** The whole states of those own states, with any state of the products. */
export const wholeOf = (owns: fc.Arbitrary<State>): fc.Arbitrary<Whole> =>
  fc.tuple(owns, Products.state).map(([own, products]) => stateOf(program, own, { Products: products }))

/** Any state of the page. */
export const state: fc.Arbitrary<Whole> = wholeOf(own)

/** Any message of the page, its child's included. */
export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.constant(Msg.MenuOpened()),
  fc.constant(Msg.MenuClosed()),
  fc.constant(Msg.InfoRequested()),
  fc.constant(Msg.AddRequested()),
  Products.message.map(fromProducts),
)
