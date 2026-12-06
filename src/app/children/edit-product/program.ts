// The page that edits a stored product: its name, and its expiration date, a child typed on a keypad
// (`docs/edit-product.md`). Its form waits for the clock (`Loading`), takes input (`Editing`), is written (`Saving`)
// or stands for a product no longer stored (`Gone`). Once the product is saved, the page asks to be left. A failure
// is told by its snackbar, a child that leaves on its own.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Expiration from '#app/programs/expiration/program.ts'
import * as SnackbarProgram from '#app/programs/snackbar/program.ts'
import type { Category } from '#domain/category.ts'
import * as Product from '#domain/product.ts'
import { type Feedback, vibrate } from '#infrastructure/haptics/haptics.ts'
import { dismiss, insetsAs, type Keyboard } from '#infrastructure/keyboard/keyboard.ts'
import { ProductStore } from '#infrastructure/storage/products.ts'
import type * as Day from '#libs/dates/day.ts'
import { every } from '#libs/timers/timers.ts'

/** What the page starts from: the product as the row the user tapped shows it, and its id in the storage. */
export type Flags = Readonly<{ id: Product.ProductId; product: Product.Product }>

/** What the user types: a save that fails gives it back. */
export type Fields = Readonly<{
  /** The name as typed; whether it is a name is decided when saving. */
  name: string
}>

/** What the page holds once the time is known: the fields, and the time they are edited at. */
export type Edited = Readonly<{
  /** The current time, in the device's zone: the product is edited in its zone. */
  now: DateTime.Zoned
  fields: Fields
}>

type Form = Data.TaggedEnum<{
  /** Until the clock has told the time: the date offers no day without today, and a product is edited in a zone. */
  Loading: object
  Editing: Edited
  /** The product is being saved: only its completion leaves this state. */
  Saving: Edited & Readonly<{ product: Product.Product }>
  /**
   * Nothing is stored under the id any more: the fields stay, taking no input, while its snackbar says so. Its end
   * asks to be left.
   */
  Gone: Edited
}>

const Form = Data.taggedEnum<Form>()

export type State = Readonly<{
  id: Product.ProductId
  /** The product as it was opened: what the fields started from, and what "changed" is measured against. */
  original: Product.Product
  /** How far the keyboard covers the page's bottom, in dp, navigation bar included: the window is never resized. */
  keyboardInset: number
  /** Whether the column is scrolled to its top, where the top app bar rests on the surface. */
  isAtTop: boolean
  form: Form
}>

/** What the write answered: done, failed, or nothing is stored under the id any more. */
export type Outcome = Data.TaggedEnum<{
  Saved: object
  Failed: object
  Gone: object
}>

/** What failed: the snackbar says so. */
export type Failure = 'SaveFailed' | 'OrderNotKept' | 'ProductGone'

type Own = Data.TaggedEnum<{
  // From the view.
  /** The name's field, with the text it holds. */
  NameTyped: { value: string }
  /** The name field's clear button: empties the name. */
  NameCleared: object
  /** Gives the fields back as the page opened them: the stored name, and the stored date untouched. */
  FieldsReset: object
  /** Saves the product the fields describe. */
  SaveStarted: object
  /** The app bar's close button. */
  Closed: object
  /** The column scrolled, to `offset` pixels from its top. */
  Scrolled: { offset: number }
  // From subscriptions.
  TimeChanged: { now: DateTime.Zoned }
  /** The keyboard has come up, changed height or gone down. */
  KeyboardMoved: { inset: number }
  // From commands.
  Saved: { outcome: Outcome }
}>

const Own = Data.taggedEnum<Own>()

export type Command = Data.TaggedEnum<{
  /** Writes a product that `update` has already validated, under its id. */
  Save: { id: Product.ProductId; product: Product.Product }
  Vibrate: { feedback: Feedback }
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

export type Key = 'clock' | 'keyboard'

const Snackbar = SnackbarProgram.make<Failure>()

/** What every state draws: how far the page keeps clear of the keyboard, which covers whatever is under it. */
type PageShown = Readonly<{ keyboardInset: number }>

/** What is drawn in every state but `Loading`: the fields, and the snackbar over them. */
export type FieldsShown = Readonly<{
  /** Filled by the column with its offset, at each scroll. */
  scrolled: Readonly<{ _tag: 'Scrolled' }>
  /** The top app bar takes the scrolled container's color away from the top. */
  isAtTop: boolean
  name: string
  /** The stored category, which the name field shows: the page keeps it as it is. */
  maybeCategory: Opt.Option<Category>
  /** The date's toggles, digits and keypad. */
  expiration: Expiration.Model
  /** Over the fields. */
  snackbar: SnackbarProgram.Model<Failure>
}>

export type Model = Data.TaggedEnum<{
  /** The app bar alone, until the fields can be drawn: the stored date needs the order to be shown as digits. */
  Loading: PageShown & Readonly<{ close: Own }>
  Editing:
    & PageShown
    & FieldsShown
    & Readonly<{
      close: Own
      /** The name's field, filled with the text it holds. */
      nameTyped: Readonly<{ _tag: 'NameTyped' }>
      /** Empties the name, while there is one. */
      maybeClearName: Opt.Option<Own>
      /** Saves, once the fields describe a product other than the stored one. */
      maybeSave: Opt.Option<Own>
      /** Gives the fields back as the page opened them, once they differ from it. */
      maybeReset: Opt.Option<Own>
    }>
  /** The product is being saved: the fields, their controls disabled. */
  Saving: PageShown & FieldsShown
  /** The product is no longer stored: the fields, their controls disabled, and the app bar's close button. */
  Gone: PageShown & FieldsShown & Readonly<{ close: Own }>
}>

const Model = Data.taggedEnum<Model>()

/** The form with its fields changed, in the case it is in. */
const withFields = (
  form: Form & { _tag: 'Editing' | 'Saving' | 'Gone' },
  change: (fields: Fields) => Fields,
): Form => ({
  ...form,
  fields: change(form.fields),
})

/** The expiration the date concludes on: `None` while its digits name no day. */
const maybeExpirationOf = (conclusion: Expiration.Conclusion): Opt.Option<Opt.Option<Day.Day>> =>
  Match.valueTags(conclusion, {
    Undecided: () => Opt.none(),
    Never: () => Opt.some(Opt.none()),
    On: ({ day }) => Opt.some(Opt.some(day)),
  })

const isSameExpiration = Opt.makeEquivalence((a: Day.Day, b: Day.Day) => a === b)

/**
 * The product "Save" writes: the one made from the name and what the date concludes, when it is one and differs
 * from the stored one. The made product is compared, not the typed text: a name retyped with other spacing is no
 * change.
 */
const maybeSaved = (
  state: State,
  { fields, now }: Edited,
  conclusion: Expiration.Conclusion,
): Opt.Option<Product.Product> =>
  Opt.flatMap(maybeExpirationOf(conclusion), (maybeExpirationDate) =>
    Opt.filter(
      Product.edit(state.original, { name: fields.name, maybeExpirationDate }, now.zone),
      (product) =>
        product.name !== state.original.name
        || !isSameExpiration(product.maybeExpirationDate, state.original.maybeExpirationDate),
    ))

/**
 * Whether the fields differ from the page as it opened: the name as typed, not as made, and the date once a key was
 * pressed on it. A name retyped with other spacing, or digits naming the stored day, can be reset though not saved.
 */
const isChanged = (state: State, fields: Fields, date: Expiration.Output): boolean =>
  fields.name !== state.original.name || !date.isKept

// Only today and the zone are needed: a date typed without a year is read from today, and a product is edited in
// the zone. The product's own dates never come from the clock.
const clock = every('30 seconds', (now) => Own.TimeChanged({ now }))

// Observed as long as the page is there: the keyboard covers the fields and the button docked under them.
const keyboard: Tea.Subscription<Own, Keyboard> = insetsAs((inset) => Own.KeyboardMoved({ inset }))

const keys: ReadonlyArray<Key> = ['clock', 'keyboard']

const save = Effect.fn('SaveProduct')(
  function*({ id, product }: Readonly<{ id: Product.ProductId; product: Product.Product }>) {
    const { update } = yield* ProductStore
    yield* Effect.logDebug('Saving a product', { id })
    yield* update(id, Product.toSnapshot(product)).pipe(
      Effect.tapError((error) => Effect.logWarning('Could not save the product', error)),
    )
    yield* Effect.logInfo('Saved a product', { id })
    return Own.Saved({ outcome: { _tag: 'Saved' } })
  },
  Effect.catch((error) =>
    error._tag === 'ProductNotStored'
      ? Effect.succeed(Own.Saved({ outcome: { _tag: 'Gone' } }))
      : Effect.succeed(Own.Saved({ outcome: { _tag: 'Failed' } }))
  ),
  Effect.asSome,
  Effect.withLogSpan('SaveProduct'),
)

const { withChildren } = Tea.program<{
  state: State
  model: Model
  message: Own
  command: Command
  event: Event
  external: External
  output: Output
  flags: Flags
  key: Key
}>()

const children = {
  // Always there, so that the order of a date's digits is read while the page waits for the clock. It takes a key
  // only while the form is edited: the stored date is edited in the zone, and its days are offered from today.
  Expiration: Tea.child(Expiration.program, {
    flags: (state: State) => ({ maybeStored: Opt.some(state.original) }),
    tell: (state: State) => ({
      _tag: 'PageChanged',
      maybeToday: state.form._tag === 'Loading' ? Opt.none() : Opt.some(Expiration.todayOf(state.form.now)),
      input: state.form._tag === 'Editing' ? 'Taken' : 'Locked',
    }),
  }),
  Snackbar: Tea.child(Snackbar),
}

/** Whether the back button leaves the page: not while a product is being saved. */
const backLeaves = (state: State) => state.form._tag !== 'Saving'

type Step = Tea.Step<State, Command, Event, Tea.TellOf<typeof children>>

type Transition = Tea.Transition<State, Command, Event, Tea.TellOf<typeof children>>

/** A failure told: its snackbar, which takes the place of the one standing, and a vibration. */
const telling = (failure: Failure) => (state: State): Step => ({
  state,
  commands: [Command.Vibrate({ feedback: 'Reject' })],
  tell: [{ _tag: 'Snackbar', message: { _tag: 'Told', notice: failure, lasting: 'Short' } }],
})

export const program = withChildren(children).make({
  init: ({ id, product }) => ({
    state: { id, original: product, keyboardInset: 0, isAtTop: true, form: Form.Loading() },
  }),

  update: (message, children) => (state) =>
    Match.valueTags(message, {
      // Kept while saving too, the field drawn read-only: a key typed just before the save may come after it, and
      // the field, which holds its own text, shows it. A save that fails gives the name back as the field shows it.
      // A product that is gone has nothing to save to.
      NameTyped: ({ value }): Transition =>
        state.form._tag === 'Editing' || state.form._tag === 'Saving'
          ? { state: { ...state, form: withFields(state.form, (fields) => ({ ...fields, name: value })) } }
          : Tea.reject,

      NameCleared: (): Transition =>
        state.form._tag === 'Editing' && state.form.fields.name !== ''
          ? { state: { ...state, form: withFields(state.form, (fields) => ({ ...fields, name: '' })) } }
          : Tea.reject,

      FieldsReset: (): Transition =>
        state.form._tag === 'Editing' && isChanged(state, state.form.fields, children.Expiration.output())
          ? {
            state: {
              ...state,
              form: withFields(state.form, (fields) => ({ ...fields, name: state.original.name })),
            },
            tell: [{ _tag: 'Expiration', message: { _tag: 'Restarted' } }],
          }
          : Tea.reject,

      SaveStarted: (): Transition => {
        if (state.form._tag !== 'Editing') {
          return Tea.reject
        }
        const { fields, now } = state.form
        return Opt.match(maybeSaved(state, state.form, children.Expiration.output().conclusion), {
          onNone: (): Transition => Tea.reject,
          onSome: (product) => ({
            state: { ...state, form: Form.Saving({ fields, now, product }) },
            commands: [Command.Save({ id: state.id, product })],
          }),
        })
      },

      // Each press asks the parent to leave, which removes the page on the first one. The changes are discarded.
      Closed: (): Transition => state.form._tag === 'Saving' ? Tea.reject : { state, events: [Event.LeaveRequested()] },

      TimeChanged: ({ now }): Step =>
        state.form._tag === 'Loading'
          ? { state: { ...state, form: Form.Editing({ now, fields: { name: state.original.name } }) } }
          : { state: { ...state, form: { ...state.form, now } } },

      KeyboardMoved: ({ inset }): Step => ({ state: { ...state, keyboardInset: inset } }),

      // An offset above the top is the column bouncing back to it.
      Scrolled: ({ offset }): Step => {
        const isAtTop = offset <= 0
        return isAtTop === state.isAtTop ? { state } : { state: { ...state, isAtTop } }
      },

      // Once saved, the page asks to be left: Home's list shows the change. Once there is nothing to save to, the
      // page says so, and is left when its snackbar is.
      Saved: ({ outcome }): Step => {
        if (state.form._tag !== 'Saving') {
          return Tea.defect('Saved while no product is being saved: only a completion leaves Saving')
        }
        const { fields, now } = state.form
        return Match.valueTags(outcome, {
          Saved: (): Step => ({
            state: { ...state, form: Form.Editing({ fields, now }) },
            commands: [Command.Vibrate({ feedback: 'Confirm' })],
            events: [Event.LeaveRequested()],
          }),
          Failed: () => telling('SaveFailed')({ ...state, form: Form.Editing({ fields, now }) }),
          Gone: () => telling('ProductGone')({ ...state, form: Form.Gone({ fields, now }) }),
        })
      },
    }),

  // The page is not left in the middle of a write: the press is held. Otherwise the changes are discarded.
  external: () => (state) => backLeaves(state) ? { state, events: [Event.LeaveRequested()] } : { state },

  output: (state) => ({ backLeaves: backLeaves(state) }),

  onEvent: {
    Expiration: (event) => (state) =>
      Match.valueTags(event, {
        // The keyboard covers the keypad. A press on the date puts it down.
        Pressed: (): Step => state.keyboardInset > 0 ? { state, commands: [Command.DismissKeyboard()] } : { state },
        // The order picked stays in use for this date either way: only the failure to keep it is told, unless the
        // product is gone, whose snackbar stands until the page goes.
        OrderNotKept: (): Step => state.form._tag === 'Gone' ? { state } : telling('OrderNotKept')(state),
      }),
    // A product that is gone has been told: the page asks to be left. Any other snackbar just leaves.
    Snackbar: () => (state) => state.form._tag === 'Gone' ? { state, events: [Event.LeaveRequested()] } : { state },
  },

  runCommand: Match.typeTags<Command>()({
    Save: save,
    Vibrate: vibrate,
    DismissKeyboard: dismiss,
  }),

  subscriptions: () => keys,

  listen: Match.type<Key>().pipe(
    Match.when('clock', () => clock),
    Match.when('keyboard', () => keyboard),
    Match.exhaustive,
  ),

  makeModel: (state, children) => {
    const { keyboardInset } = state
    const expiration = children.Expiration()
    if (state.form._tag === 'Loading' || expiration.order._tag === 'Unknown') {
      return Model.Loading({ keyboardInset, close: Own.Closed() })
    }
    const date = children.Expiration.output()
    const edited = state.form
    const { fields } = edited
    const shown = {
      keyboardInset,
      scrolled: { _tag: 'Scrolled' } as const,
      isAtTop: state.isAtTop,
      name: fields.name,
      maybeCategory: state.original.maybeCategory,
      expiration,
      snackbar: children.Snackbar(),
    }
    return Match.valueTags(state.form, {
      Editing: () =>
        Model.Editing({
          ...shown,
          close: Own.Closed(),
          nameTyped: { _tag: 'NameTyped' },
          maybeClearName: fields.name !== '' ? Opt.some(Own.NameCleared()) : Opt.none(),
          maybeSave: Opt.map(maybeSaved(state, edited, date.conclusion), () => Own.SaveStarted()),
          maybeReset: isChanged(state, fields, date) ? Opt.some(Own.FieldsReset()) : Opt.none(),
        }),
      Saving: () => Model.Saving(shown),
      Gone: () => Model.Gone({ ...shown, close: Own.Closed() }),
    })
  },
})

export type Message = Tea.MessageOf<typeof program>
