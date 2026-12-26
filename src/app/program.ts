// The root: Home, and at most one page over it. The only module that runs the pages' programs (the root view draws
// their views). The back button is the root's, which spans the pages: its view model takes a press while a page is over
// Home, or Home says that it has something to close, and tells it to the page shown. Otherwise the platform leaves
// the app.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as About from './children/about/program.ts'
import * as AddProducts from './children/add-products/program.ts'
import * as EditProduct from './children/edit-product/program.ts'
import * as Home from './children/home/program.ts'

/** A page shown over Home, with what it starts from. */
export type Page = Data.TaggedEnum<{
  AddProducts: object
  EditProduct: Readonly<{ flags: EditProduct.Flags }>
  About: object
}>

const Page = Data.taggedEnum<Page>()

export type State = Readonly<{
  /** None while Home is shown. */
  maybePage: Opt.Option<Page>
}>

type Own = Readonly<{ _tag: 'BackPressed' }>

/**
 * Home always, and the page shown: Home itself, or a page over it. A page over Home is another instance of its program
 * at each visit: it is drawn, and sent to, by the instance's number, which no later visit has.
 */
export type ViewModel = Readonly<{
  /** Kept as it is under a page, so that Home is drawn again only when its state changes. */
  home: Home.ViewModel
  /**
   * What a press of the back button sends, while a program takes it: the entrypoint binds the platform's button to
   * it (`src/infrastructure/back-button`). With none, the platform leaves the app.
   */
  back: Opt.Option<Own>
  /** A page over Home carries whether a press of the back button leaves it, as the page says. */
  page: Data.TaggedEnum<{
    Home: object
    AddProducts: { instance: number; viewModel: AddProducts.ViewModel; backLeaves: boolean }
    EditProduct: { instance: number; viewModel: EditProduct.ViewModel; backLeaves: boolean }
    About: { instance: number; viewModel: About.ViewModel; backLeaves: boolean }
  }>
}>

const PageViewModel = Data.taggedEnum<ViewModel['page']>()

const isHomeShown = (state: State) => Opt.isNone(state.maybePage)

const isShown = (tag: Page['_tag']) => (state: State) => Opt.exists(state.maybePage, (page) => page._tag === tag)

/** Shows a page over Home. */
const show = (page: Page): Tea.Step<State> => ({ state: { maybePage: Opt.some(page) } })

/**
 * Leaves a page that asks to: by its close button, by the back button, or by a save that completes. Only the page
 * shown can ask: the library drops what is sent to one that is gone.
 */
const leave = () => (): Tea.Step<State> => ({ state: { maybePage: Opt.none() } })

const { withChildren } = Tea.program<{ state: State; viewModel: ViewModel; message: Own }>()

export const program = withChildren({
  // Always there. Under another page it keeps its state and hears its commands' answers, but listens to nothing:
  // the window and its scrolling belong to the page shown.
  Home: Tea.child(Home.program, { listening: isHomeShown }),
  // A page over Home is there while it is shown: it starts as the page is shown and goes as it is left, so that each
  // visit is another instance. An answer for a visit that is over is rejected, and so is a tap of a frame drawn for
  // one, since the view's dispatch names the instance.
  AddProducts: Tea.childWhen(AddProducts.program, { there: isShown('AddProducts') }),
  EditProduct: Tea.childWhen(EditProduct.program, {
    flags: (state) =>
      Opt.flatMap(state.maybePage, (page) => page._tag === 'EditProduct' ? Opt.some(page.flags) : Opt.none()),
    key: (state) => state.maybePage,
  }),
  About: Tea.childWhen(About.program, { there: isShown('About') }),
}).make({
  init: { state: { maybePage: Opt.none() } },
  // A press goes to the page shown over Home, which closes what it has open, asks to be left or holds the press. On
  // Home it goes to Home, which says while it takes one.
  update: (_, children) => (state) =>
    Opt.match(state.maybePage, {
      onSome: (page) => ({ state, tell: [{ _tag: page._tag, message: { _tag: 'BackPressed' } }] }),
      onNone: () =>
        children.Home.output().takesBack
          ? { state, tell: [{ _tag: 'Home', message: { _tag: 'BackPressed' } }] }
          : Tea.defect(
            'BackPressed with nothing to close: the view model gives the press only while something takes it',
          ),
    }),
  onEvent: {
    // Home's requests are honoured only while it is shown. Its view asks on every tap, so two taps of one frame,
    // or a tap from a frame drawn before a page covered Home, ask for what the user has already moved past.
    Home: (event) => (state) =>
      !isHomeShown(state)
        ? { state }
        : Match.valueTags(event, {
          InfoRequested: () => show(Page.About()),
          AddRequested: () => show(Page.AddProducts()),
          EditRequested: ({ id, product }) => show(Page.EditProduct({ flags: { id, product } })),
        }),
    AddProducts: leave,
    EditProduct: leave,
    About: leave,
  },
  // The page that is there, which the state lists one of at most.
  makeViewModel: (state, children) => ({
    home: children.Home(),
    back: !isHomeShown(state) || children.Home.output().takesBack ? Opt.some({ _tag: 'BackPressed' }) : Opt.none(),
    page: Opt.getOrElse(
      Opt.firstSomeOf<ViewModel['page']>([
        Opt.map(
          Opt.all({
            instance: children.AddProducts.instance(),
            viewModel: children.AddProducts(),
            output: children.AddProducts.output(),
          }),
          ({ instance, viewModel, output }) =>
            PageViewModel.AddProducts({ instance, viewModel, backLeaves: output.backLeaves }),
        ),
        Opt.map(
          Opt.all({
            instance: children.EditProduct.instance(),
            viewModel: children.EditProduct(),
            output: children.EditProduct.output(),
          }),
          ({ instance, viewModel, output }) =>
            PageViewModel.EditProduct({ instance, viewModel, backLeaves: output.backLeaves }),
        ),
        Opt.map(
          Opt.all({
            instance: children.About.instance(),
            viewModel: children.About(),
            output: children.About.output(),
          }),
          ({ instance, viewModel, output }) =>
            PageViewModel.About({ instance, viewModel, backLeaves: output.backLeaves }),
        ),
      ]),
      () => PageViewModel.Home(),
    ),
  }),
})

export type Message = Tea.MessageOf<typeof program>

export type Command = Tea.CommandOf<typeof program>
