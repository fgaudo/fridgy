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
import { dismiss } from '#infrastructure/keyboard/keyboard.ts'
import { ProductStore } from '#infrastructure/storage/products.ts'
import type * as Day from '#libs/dates/day.ts'
import * as Control from '#libs/tea-react/control.ts'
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
  /**
   * Saves the product the fields describe, while it still expires as shown. A key, or midnight, may have changed the
   * day since the frame tapped.
   */
  SaveStarted: { maybeExpirationDate: Opt.Option<Day.Day> }
  /** The app bar's close button. */
  Closed: object
  // From subscriptions.
  TimeChanged: { now: DateTime.Zoned }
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

export type Key = 'clock'

const Snackbar = SnackbarProgram.make<Failure>()

/** What the name's field takes. */
type Field = Data.TaggedEnum<{
  /** `typed` is what the field gives, filled by the view. `maybeClear` is its clear button, there with a name. */
  Editable: Readonly<{ typed: Readonly<{ _tag: 'NameTyped' }>; maybeClear: Opt.Option<Control.Control<Own>> }>
  /** The product is being saved, or is no longer stored. */
  Disabled: object
}>

export type ViewModel = Data.TaggedEnum<{
  /** The app bar alone, until the fields can be drawn: the stored date needs the order to be shown as digits. */
  Loading: Readonly<{ close: Own }>
  /** The fields and their controls. None takes during a save; once the product is gone, only the close button takes. */
  Form: Readonly<{
    /** The app bar's: off while the product is being saved. */
    close: Control.Control<Own>
    name: string
    /** The stored category, which the name field shows: the page keeps it as it is. */
    maybeCategory: Opt.Option<Category>
    field: Field
    /** The date's toggles, digits and keypad. */
    expiration: Expiration.ViewModel
    /** Takes once the fields describe a product other than the stored one. Held while the product is being saved. */
    save: Control.Control<Own>
    /** Whether the product is being saved, which "Save" shows. */
    isSaving: boolean
    /** Gives the fields back as the page opened them, once they differ from it. */
    reset: Control.Control<Own>
    /** Over the fields. */
    snackbar: SnackbarProgram.ViewModel<Failure>
  }>
}>

const ViewModel = Data.taggedEnum<ViewModel>()

/** What the form's state decides of its controls. */
type FormControls = Pick<ViewModel & { _tag: 'Form' }, 'close' | 'field' | 'save' | 'reset'>

/** The form with its fields changed, in the case it is in. */
const withFields = (
  form: Form & { _tag: 'Editing' | 'Saving' | 'Gone' },
  change: (fields: Fields) => Fields,
): Form => ({
  ...form,
  fields: change(form.fields),
})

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
  Opt.flatMap(Expiration.maybeExpirationOf(conclusion), (maybeExpirationDate) =>
    Opt.filter(
      Product.edit(state.original, { name: fields.name, maybeExpirationDate }, now.zone),
      (product) =>
        product.name !== state.original.name
        || !Expiration.isSameExpiration(product.maybeExpirationDate, state.original.maybeExpirationDate),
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

const keys: ReadonlyArray<Key> = ['clock']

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
  viewModel: ViewModel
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
    key: (state: State) => state.id,
    input: (state: State) => ({
      maybeToday: state.form._tag === 'Loading' ? Opt.none() : Opt.some(Expiration.todayOf(state.form.now)),
      lock: state.form._tag === 'Editing' ? 'Open' : 'Locked',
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
    state: { id, original: product, form: Form.Loading() },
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

      SaveStarted: ({ maybeExpirationDate }): Transition => {
        if (state.form._tag !== 'Editing') {
          return Tea.reject
        }
        const { fields, now } = state.form
        return Opt.match(
          Opt.filter(
            maybeSaved(state, state.form, children.Expiration.output().conclusion),
            (product) => Expiration.isSameExpiration(product.maybeExpirationDate, maybeExpirationDate),
          ),
          {
            onNone: (): Transition => Tea.reject,
            onSome: (product) => ({
              state: { ...state, form: Form.Saving({ fields, now, product }) },
              commands: [Command.Save({ id: state.id, product })],
            }),
          },
        )
      },

      // Each press asks the parent to leave, which removes the page on the first one. The changes are discarded.
      Closed: (): Transition => state.form._tag === 'Saving' ? Tea.reject : { state, events: [Event.LeaveRequested()] },

      TimeChanged: ({ now }): Step =>
        state.form._tag === 'Loading'
          ? { state: { ...state, form: Form.Editing({ now, fields: { name: state.original.name } }) } }
          : { state: { ...state, form: { ...state.form, now } } },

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
        // The keyboard covers the keypad. A press on the date puts it down, if it is up.
        Pressed: (): Step => ({ state, commands: [Command.DismissKeyboard()] }),
        // The order in use stays, and the failure to keep another is told, unless the product is gone, whose snackbar
        // stands until the page goes.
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
    Match.exhaustive,
  ),

  makeViewModel: (state, children) => {
    const expiration = children.Expiration()
    if (state.form._tag === 'Loading' || expiration.order._tag === 'Unknown') {
      return ViewModel.Loading({ close: Own.Closed() })
    }
    const date = children.Expiration.output()
    const { fields } = state.form
    const close = Control.takes(Own.Closed())
    const controls = Match.valueTags(state.form, {
      Editing: (edited): FormControls => ({
        close,
        field: {
          _tag: 'Editable',
          typed: { _tag: 'NameTyped' },
          maybeClear: fields.name !== '' ? Opt.some(Control.takes(Own.NameCleared())) : Opt.none(),
        },
        save: Control.takesOrOff(Opt.map(
          maybeSaved(state, edited, date.conclusion),
          ({ maybeExpirationDate }) => Own.SaveStarted({ maybeExpirationDate }),
        )),
        reset: isChanged(state, fields, date) ? Control.takes(Own.FieldsReset()) : Control.off,
      }),
      Saving: (): FormControls => ({
        close: Control.off,
        field: { _tag: 'Disabled' },
        save: Control.held,
        reset: Control.off,
      }),
      Gone: (): FormControls => ({
        close,
        field: { _tag: 'Disabled' },
        save: Control.off,
        reset: Control.off,
      }),
    })
    return ViewModel.Form({
      ...controls,
      name: fields.name,
      maybeCategory: state.original.maybeCategory,
      expiration,
      isSaving: state.form._tag === 'Saving',
      snackbar: children.Snackbar(),
    })
  },
})

export type Message = Tea.MessageOf<typeof program>
