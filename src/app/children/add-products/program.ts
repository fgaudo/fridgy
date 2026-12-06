// The page that adds products, one after another, on one screen (`docs/add-products.md`): the name, typed or scanned,
// and the expiration date, which the child `Expiration` holds. A product added enters the child `Fridge`, over the
// page, which then starts the next. A failure is told by the child `Snackbar`. The concerns are modules: the name
// with its lookup, the scanner, and the product with its submission; the page itself is here.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Expiration from '#app/programs/expiration/program.ts'
import * as SnackbarProgram from '#app/programs/snackbar/program.ts'
import type { Category } from '#domain/category.ts'
import type * as Product from '#domain/product.ts'
import { type Feedback, vibrate } from '#infrastructure/haptics/haptics.ts'
import { dismiss, insetsAs, type Keyboard } from '#infrastructure/keyboard/keyboard.ts'
import { openLink } from '#infrastructure/links/links.ts'
import { every } from '#libs/timers/timers.ts'
import * as Fridge from './children/fridge/program.ts'
import * as Name from './name.ts'
import * as Scanner from './scanner.ts'
import * as Submission from './submission.ts'

/** What failed: the snackbar says so. */
export type Failure = 'AddFailed' | 'OrderNotKept'

export type Phase = Data.TaggedEnum<{
  /** The name and the date take input. */
  Editing: object
  /**
   * The scanned barcode is looked up, the name emptied and the lookup's: it takes nothing typed, and the date
   * takes digits. Left by the answer or a cancel.
   */
  LookingUp: Readonly<{ barcode: string }>
  /** The scanner's dialog, over the page. */
  Scanning: object
  /** The product is being added: the page takes nothing. */
  Adding: Readonly<{ product: Product.Product }>
  /**
   * The product added enters the fridge, over the page, which is already the next product's and takes nothing. Only
   * the fridge's going leaves it.
   */
  Acknowledging: object
}>

/** The phase, and what is kept in every one. */
export type State = Readonly<{
  phase: Phase
  /** The name as typed; whether it is a name is decided when adding. */
  name: string
  camera: Scanner.Camera
  lookup: Name.Lookup
  /**
   * The category the lookup gave, which the product added takes. Held only while the name has not been empty since
   * that lookup: a name edited keeps it (`docs/product-category.md`, decision 4).
   */
  maybeCategory: Opt.Option<Category>
  /** The current time, in the device's zone, once the clock has ticked: the product is created then. */
  maybeNow: Opt.Option<DateTime.Zoned>
  /** How far the keyboard covers the page's bottom, in dp, navigation bar included: the window is never resized. */
  keyboardInset: number
  /** Whether the column is scrolled to its top, where the top app bar rests on the surface. */
  isAtTop: boolean
}>

/** The page's own messages. */
type Page = Data.TaggedEnum<{
  // From the view.
  /** The page's close button. */
  Closed: object
  /** The column scrolled, to `offset` pixels from its top. */
  Scrolled: { offset: number }
  // From subscriptions.
  TimeChanged: { now: DateTime.Zoned }
  /** The keyboard has come up, changed height or gone down. */
  KeyboardMoved: { inset: number }
}>

const Page = Data.taggedEnum<Page>()

type Own = Page | Name.Message | Scanner.Message | Submission.Message

export type Command = Data.TaggedEnum<{
  /** Asks whether the device can read barcodes. */
  CheckCamera: object
  /** Adds a product that `update` has already validated. */
  Add: { product: Product.Product }
  Vibrate: { feedback: Feedback }
  OpenLink: { url: string }
  DismissKeyboard: object
}>

const Command = Data.taggedEnum<Command>()

export type Event = Data.TaggedEnum<{
  LeaveRequested: object
}>

const Event = Data.taggedEnum<Event>()

/** The platform's back button, which the root tells the page shown. */
export type External = Readonly<{ _tag: 'BackPressed' }>

/** Whether a press of the back button leaves the page, which Android's back gesture previews. */
export type Output = Readonly<{ backLeaves: boolean }>

type Key = 'clock' | 'keyboard' | Scanner.Key | Name.Key

/** The snackbar over the page: the failure told, drawn anew for each id. */
export type SnackbarShown = SnackbarProgram.Model<Failure>

/** What every phase draws. */
export type PageShown = Readonly<{
  /** How far the page keeps clear of the keyboard, which covers whatever is under it. */
  keyboardInset: number
  /** Filled by the column with its offset, at each scroll. */
  scrolled: Readonly<{ _tag: 'Scrolled' }>
  /** The top app bar takes the scrolled container's color away from the top. */
  isAtTop: boolean
  /** The name field's text. */
  name: string
  /** The category the product added would take, which the name field shows. */
  maybeCategory: Opt.Option<Category>
  supporting: Name.Supporting
  /** The date's two pieces, which the child draws. */
  date: Expiration.Model
  /** Over the whole page while a product added enters it, and away otherwise. */
  fridge: Fridge.Model
  /** Over everything. */
  snackbar: SnackbarShown
}>

/**
 * The page's controls, while it takes nothing: under the scanner and while it waits. Each is drawn on where it was,
 * or where it will be once the page takes input again, so that nothing changes meanwhile.
 */
type HeldShown = Readonly<{
  /** The name's clearing button. */
  clearName: Held
  scan: Held
  add: Held
}>

/** A control that takes nothing for now: drawn as it is, or drawn disabled. */
export type Held = 'Held' | 'Off'

const heldIf = (isOn: boolean): Held => isOn ? 'Held' : 'Off'

export type Model = Data.TaggedEnum<{
  Editing:
    & PageShown
    & Readonly<{
      close: Own
      nameTyped: Name.NameTyped
      /** Empties the name, while there is one. */
      maybeClearName: Opt.Option<Own>
      /** Opens the scanner, once the device can read barcodes. */
      maybeScan: Opt.Option<Own>
      /** Adds the product the page describes, once it describes one. */
      maybeAdd: Opt.Option<Own>
    }>
  /** The name is read-only, and only cancelling the lookup and leaving the page take, but for the date's keys. */
  LookingUp: PageShown & Readonly<{ close: Own; cancelLookup: Own }>
  /** The scanner's dialog, over the page, which takes nothing until it closes. */
  Scanning:
    & PageShown
    & HeldShown
    & Readonly<{
      /** Once unavailable, the scanner says that the name can only be typed. */
      camera: Scanner.Camera
      closeScanner: Own
    }>
  /**
   * A product is added, or acknowledged under the fridge: the page takes nothing. The name is read-only, which
   * closes the keyboard.
   */
  Waiting: PageShown & HeldShown
}>

const Snackbar = SnackbarProgram.make<Failure>()

// The product is created at the last tick: `docs/add-products.md`, "The program", says why 30 seconds will do.
const clock = every('30 seconds', (now) => Page.TimeChanged({ now }))

// Observed as long as the page is shown.
const keyboard: Tea.Subscription<Page, Keyboard> = insetsAs((inset) => Page.KeyboardMoved({ inset }))

const { withChildren } = Tea.program<{
  state: State
  model: Model
  message: Own
  command: Command
  event: Event
  external: External
  output: Output
  key: Key
}>()

/** Whether the page waits: for a product's write, or for its acknowledgement. */
const isWaiting = (state: State) => state.phase._tag === 'Adding' || state.phase._tag === 'Acknowledging'

const children = {
  Snackbar: Tea.child(Snackbar),
  Fridge: Tea.child(Fridge.program),
  // One for the visit of the page: each product added tells it to start anew. It is held, not disabled, while the
  // page waits: the date under the fridge already looks as it will once the fridge has gone.
  Expiration: Tea.child(Expiration.program, {
    flags: () => Submission.newDate,
    tell: (state: State) => ({
      _tag: 'PageChanged',
      maybeToday: Opt.map(state.maybeNow, Expiration.todayOf),
      input: isWaiting(state) ? 'Held' : 'Taken',
    }),
  }),
}

/** What a step of the page tells its children. */
export type Tell = Tea.TellOf<typeof children>

/** What the page's functions read of its children: what the date concludes, and the notice standing. */
export type Outputs = Tea.OutputsOf<typeof children>

export type Transition = Tea.Transition<State, Command, Event, Tell>

/** Whether the page is left by its close button and the back button: not while it is covered, nor while it writes. */
const leaves = (state: State) =>
  state.phase._tag === 'Editing' || state.phase._tag === 'LookingUp' || state.phase._tag === 'Acknowledging'

const updatePage = Match.typeTags<Page, (state: State) => Transition>()({
  TimeChanged: ({ now }) => (state) => ({ state: { ...state, maybeNow: Opt.some(now) } }),

  KeyboardMoved: ({ inset }) => (state) => ({ state: { ...state, keyboardInset: inset } }),

  // An offset above the top is the column bouncing back to it.
  Scrolled: ({ offset }) => (state) => {
    const isAtTop = offset <= 0
    return isAtTop === state.isAtTop ? { state } : { state: { ...state, isAtTop } }
  },

  // Each press asks the parent to leave, which removes the page on the first one. Leaving while the barcode is
  // looked up interrupts the lookup, with the page. The button is under the fridge's layer while it acknowledges.
  Closed: () => (state) =>
    state.phase._tag === 'Editing' || state.phase._tag === 'LookingUp'
      ? { state, events: [Event.LeaveRequested()] }
      : Tea.reject,
})

export const program = withChildren(children).make({
  init: {
    state: {
      phase: { _tag: 'Editing' },
      name: '',
      camera: 'Checking',
      lookup: { _tag: 'Idle' },
      maybeCategory: Opt.none(),
      maybeNow: Opt.none(),
      keyboardInset: 0,
      isAtTop: true,
    },
    commands: [Command.CheckCamera()],
  },

  update: (message, children) => (state) => {
    switch (message._tag) {
      case 'Closed':
      case 'TimeChanged':
      case 'KeyboardMoved':
      case 'Scrolled':
        return updatePage(message)(state)
      case 'NameTyped':
      case 'NameCleared':
      case 'LookupCancelled':
      case 'LinkPressed':
      case 'LookedUp':
        return Name.update(message)(state)
      case 'ScanRequested':
      case 'ScanClosed':
      case 'Scanned':
      case 'CameraFailed':
      case 'CameraChecked':
        return Scanner.update(message)(state)
      case 'Started':
      case 'Completed':
        return Submission.update(message)(state, children)
    }
  },

  // The back button closes the scanner first, then leaves the page. The press is held while a product is being
  // added: the page is not left in the middle of a write. Once it is written, nothing is in the middle of anything.
  external: () => (state) =>
    leaves(state)
      ? { state, events: [Event.LeaveRequested()] }
      : state.phase._tag === 'Scanning'
      ? { state: { ...state, phase: { _tag: 'Editing' } } }
      : { state },

  output: (state) => ({ backLeaves: leaves(state) }),

  onEvent: {
    Expiration: (event) =>
      Match.valueTags(event, {
        // The keyboard covers the keypad. A press on the date puts it down.
        Pressed: () => (state: State) =>
          state.keyboardInset > 0 ? { state, commands: [Command.DismissKeyboard()] } : { state },
        OrderNotKept: () => Submission.orderNotKept,
      }),
    Fridge: () => Submission.fridgeGone,
    Snackbar: () => (state) => ({ state }),
  },

  runCommand: Match.typeTags<Command>()({
    CheckCamera: Scanner.checkCamera,
    Add: Submission.add,
    Vibrate: vibrate,
    OpenLink: openLink,
    DismissKeyboard: dismiss,
  }),

  subscriptions: (state): ReadonlyArray<Key> => [
    'clock',
    'keyboard',
    ...Scanner.subscriptions(state),
    ...Name.subscriptions(state),
  ],

  listen: Match.type<Key>().pipe(
    Match.when('clock', () => clock),
    Match.when('keyboard', () => keyboard),
    Match.when('scanner', () => Scanner.scanner),
    Match.tag('Lookup', ({ barcode }) => Name.lookup(barcode)),
    Match.exhaustive,
  ),

  makeModel: (state, children): Model => {
    const { conclusion } = children.Expiration.output()
    const pageShown: PageShown = {
      keyboardInset: state.keyboardInset,
      scrolled: { _tag: 'Scrolled' },
      isAtTop: state.isAtTop,
      name: state.name,
      maybeCategory: state.maybeCategory,
      supporting: Name.supportingOf(state),
      date: children.Expiration(),
      fridge: children.Fridge(),
      snackbar: children.Snackbar(),
    }
    const heldShown = (): HeldShown => ({
      clearName: heldIf(Name.hasName(state)),
      scan: heldIf(Scanner.canScan(state)),
      add: heldIf(Opt.isSome(Submission.maybeAddOf(state, conclusion))),
    })
    return Match.valueTags(state.phase, {
      Editing: (): Model => ({
        _tag: 'Editing',
        ...pageShown,
        close: Page.Closed(),
        nameTyped: Name.nameTyped,
        maybeClearName: Name.maybeClearNameOf(state),
        maybeScan: Scanner.maybeScanOf(state),
        maybeAdd: Submission.maybeAddOf(state, conclusion),
      }),
      LookingUp: (): Model => ({
        _tag: 'LookingUp',
        ...pageShown,
        close: Page.Closed(),
        cancelLookup: Name.cancelLookup,
      }),
      Scanning: (): Model => ({
        _tag: 'Scanning',
        ...pageShown,
        ...heldShown(),
        camera: state.camera,
        closeScanner: Scanner.closeScanner,
      }),
      Adding: (): Model => ({ _tag: 'Waiting', ...pageShown, ...heldShown() }),
      Acknowledging: (): Model => ({ _tag: 'Waiting', ...pageShown, ...heldShown() }),
    })
  },
})

export type Message = Tea.MessageOf<typeof program>
