// Home: the stored products, the selection of some for deletion, and the ways to the pages over it. The concerns read
// each other's state: the list, the selection and the clock are modules beside this one, and the menu, the FAB and the
// back button are here. Its child, the snackbar, tells of the last deletion, or of a failure.
import * as Tea from '@fgaudo/effect-tea'
import type * as Arr from 'effect/Array'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as SnackbarProgram from '#app/programs/snackbar/program.ts'
import type * as Domain from '#domain/product.ts'
import { type Feedback, vibrate } from '#infrastructure/haptics/haptics.ts'
import type * as NonEmptyHashSet from '#libs/collections/non-empty-hash-set.ts'
import { type Control, held, takes } from '#libs/tea-react/control.ts'
import * as Clock from './clock.ts'
import * as List from './list.ts'
import * as Selection from './selection.ts'

export type State = Readonly<{
  /** The current time, in the device's zone: known exactly while a listed product expires (`clock.ts`). */
  maybeNow: Opt.Option<DateTime.Zoned>
  list: List.List
  /** With the menu, which is open only while nothing is selected. */
  selection: Selection.Selection
}>

/** What the page itself is asked, from the view. */
type PageMessage = Data.TaggedEnum<{
  MenuOpened: object
  MenuClosed: object
  InfoRequested: object
  AddRequested: object
}>

const PageMessage = Data.taggedEnum<PageMessage>()

/** The program's own messages: its child's are made by `withChildren`. */
type Own = PageMessage | List.Message | Selection.Message | Clock.Message

export type Command = Data.TaggedEnum<{
  Delete: { ids: NonEmptyHashSet.NonEmptyHashSet<Domain.ProductId> }
  Restore: { products: Arr.NonEmptyReadonlyArray<Domain.Product> }
  Vibrate: { feedback: Feedback }
}>

export type Event = Data.TaggedEnum<{
  InfoRequested: object
  AddRequested: object
  /** The product to edit, as the row shows it. */
  EditRequested: { id: Domain.ProductId; product: Domain.Product }
}>

const Event = Data.taggedEnum<Event>()

type Key = List.Key | Clock.Key

/** The platform's back button, which the root tells while the output says that a press is Home's. */
export type External = Readonly<{ _tag: 'BackPressed' }>

/** Whether a press of the back button is Home's: while its menu is open, or its list shows a selection. */
export type Output = Readonly<{ takesBack: boolean }>

export type ViewModel = Readonly<{
  /** The top app bar's menu, and the button that opens it: `Hidden` while the list shows a selection. */
  menu: Data.TaggedEnum<{
    Hidden: object
    /** The button is held while products are deleted and the list shows none: a menu opens only over no selection. */
    Closed: { open: Control<Own> }
    Open: { open: Control<never>; close: Own; requestInfo: Own }
  }>
  /** The FAB: `Hidden` while the list shows a selection. */
  add: Data.TaggedEnum<{
    Hidden: object
    Shown: { request: Own }
  }>
  list: List.ListViewModel
  snackbar: Selection.SnackbarViewModel
}>

const Snackbar = SnackbarProgram.make<Selection.Notice>()

const { withChildren } = Tea.program<{
  state: State
  viewModel: ViewModel
  message: Own
  command: Command
  event: Event
  external: External
  output: Output
  key: Key
}>()

const children = { Snackbar: Tea.child(Snackbar) }

/** What a step of the program tells its child. */
export type Tell = Tea.TellOf<typeof children>

/** What the program's functions read of its child: the notice standing. */
export type Outputs = Tea.OutputsOf<typeof children>

export type Step = Tea.Step<State, Command, Event, Tell>

export type Transition = Tea.Transition<State, Command, Event, Tell>

const isMenuOpen = ({ selection }: State) => selection._tag === 'Idle' && selection.isMenuOpen

const canOpenMenu = ({ selection }: State) => selection._tag === 'Idle' && !selection.isMenuOpen

const updatePage = Match.typeTags<PageMessage, (state: State) => Transition>()({
  MenuOpened: () => (state) =>
    canOpenMenu(state) ? { state: { ...state, selection: Selection.idle({ isMenuOpen: true }) } } : Tea.reject,
  MenuClosed: () => (state) => isMenuOpen(state) ? { state: Selection.menuClosed(state) } : Tea.reject,
  // Asked from the menu, which closes on the way.
  InfoRequested: () => (state) =>
    isMenuOpen(state) ? { state: Selection.menuClosed(state), events: [Event.InfoRequested()] } : Tea.reject,
  // Each tap asks: the root opens the page once. A menu that was opening is closed as the user comes back.
  AddRequested: () => (state) =>
    Selection.showsSelection(state)
      ? Tea.reject
      : { state: Selection.menuClosed(state), events: [Event.AddRequested()] },
})

const menuViewModel = (state: State): ViewModel['menu'] =>
  Selection.showsSelection(state)
    ? { _tag: 'Hidden' }
    : isMenuOpen(state)
    ? { _tag: 'Open', open: held, close: PageMessage.MenuClosed(), requestInfo: PageMessage.InfoRequested() }
    : { _tag: 'Closed', open: canOpenMenu(state) ? takes(PageMessage.MenuOpened()) : held }

export const program = withChildren(children).make({
  init: {
    state: {
      maybeNow: Opt.none(),
      list: { _tag: 'Loading' },
      selection: Selection.idle({ isMenuOpen: false }),
    },
  },

  update: (message, children) => (state) => {
    switch (message._tag) {
      case 'MenuOpened':
      case 'MenuClosed':
      case 'InfoRequested':
      case 'AddRequested':
        return updatePage(message)(state)
      case 'ListChanged':
        return List.update(message)(state)
      case 'ItemSelected':
      case 'ItemDeselected':
      case 'EditRequested':
      case 'SelectionCleared':
      case 'DeleteStarted':
      case 'UndoRequested':
      case 'Deleted':
      case 'DeleteFailed':
      case 'RestoreFailed':
        return Selection.update(message)(state, children)
      case 'TimeChanged':
        return Clock.update(message)(state)
    }
  },

  external: () => (state) => isMenuOpen(state) ? { state: Selection.menuClosed(state) } : Selection.backPressed(state),

  output: (state) => ({ takesBack: isMenuOpen(state) || Selection.showsSelection(state) }),

  // The snackbar's notice has stood its time: nothing is left to do.
  onEvent: { Snackbar: () => (state) => ({ state }) },

  runCommand: Match.typeTags<Command>()({
    Delete: Selection.deleteProducts,
    Restore: Selection.restoreProducts,
    Vibrate: vibrate,
  }),

  subscriptions: (state): ReadonlyArray<Key> => [
    ...List.subscriptions,
    ...Clock.subscriptions(state),
  ],

  listen: Match.type<Key>().pipe(
    Match.when('changes', () => List.changes),
    Match.when('clock', () => Clock.clock),
    Match.exhaustive,
  ),

  makeViewModel: (state, children) => ({
    menu: menuViewModel(state),
    add: Selection.showsSelection(state)
      ? { _tag: 'Hidden' }
      : { _tag: 'Shown', request: PageMessage.AddRequested() },
    list: List.viewModel(state),
    snackbar: Selection.snackbarViewModel(children.Snackbar()),
  }),
})

export type Message = Tea.MessageOf<typeof program>
