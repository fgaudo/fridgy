import type * as Tea from '@fgaudo/effect-tea'
import { stateOf } from '@fgaudo/effect-tea/testing'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import * as AboutArbitrary from './children/about/program.test_arbitrary.ts'
import * as AddProductsArbitrary from './children/add-products/program.test_arbitrary.ts'
import * as EditProductArbitrary from './children/edit-product/program.test_arbitrary.ts'
import * as HomeArbitrary from './children/home/program.test_arbitrary.ts'
import * as Home from './children/home/program.ts'
import { type Page, program, type State } from './program.ts'

/** The app's whole state: the root's own, and its pages'. */
export type Whole = Tea.StateOf<typeof program>

const showing = (page: Page): State => ({ maybePage: Opt.some(page) })

/** Home shown, in any state. */
const onHome: fc.Arbitrary<Whole> = HomeArbitrary.state.map((home) =>
  stateOf(program, { maybePage: Opt.none() }, { Home: home })
)

// Home under a page takes no press. One with a selection there, or its menu open, is a known gap (`AGENTS.md`):
// left out.
const covered = HomeArbitrary.state.filter((home) => !Home.program.output(home).takesBack)

const onAddProducts: fc.Arbitrary<Whole> = fc.tuple(covered, AddProductsArbitrary.state).map((
  [home, page],
) => stateOf(program, showing({ _tag: 'AddProducts' }), { Home: home, AddProducts: page }))

// The page starts from the product that its state holds.
const onEditProduct: fc.Arbitrary<Whole> = fc.tuple(covered, EditProductArbitrary.state).map((
  [home, page],
) =>
  stateOf(program, showing({ _tag: 'EditProduct', flags: { id: page.own.id, product: page.own.original } }), {
    Home: home,
    EditProduct: page,
  })
)

const onAbout: fc.Arbitrary<Whole> = fc.tuple(covered, AboutArbitrary.state).map((
  [home, page],
) => stateOf(program, showing({ _tag: 'About' }), { Home: home, About: page }))

/** Any state. */
export const state: fc.Arbitrary<Whole> = fc.oneof(onHome, onAddProducts, onEditProduct, onAbout)
