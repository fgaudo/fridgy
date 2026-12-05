// The product of `AddProducts`: the name with what the date concludes, its addition (`Adding`), and its
// acknowledgement (`Acknowledging`), which the fridge's going ends. A failure is told by the snackbar.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type * as Expiration from '#app/programs/expiration/program.ts'
import * as Product from '#domain/product.ts'
import { ProductStore } from '#infrastructure/storage/products.ts'
import * as Day from '#libs/dates/day.ts'
import type { Command, Event, Failure, Outputs, State, Tell, Transition } from './program.ts'

export type Message = Data.TaggedEnum<{
  // From the view.
  /** "Add": adds the product the page describes. */
  Started: object
  // From commands.
  Completed: { succeeded: boolean }
}>

const Message = Data.taggedEnum<Message>()

const Command = Data.taggedEnum<Command>()

// A product to be: the date has no stored one to start from.
export const newDate: Expiration.Flags = { maybeStored: Opt.none() }

/** A snackbar telling of a failure: it takes the place of the one standing. */
const telling = (failure: Failure): Tell => ({
  _tag: 'Snackbar',
  message: { _tag: 'Told', notice: failure, lasting: 'Short' },
})

/**
 * The product the page describes: the name with its category, never expiring with no digits, or expiring on the day
 * the date concludes. Digits that name no day add nothing. `update` and `makeModel` both ask this.
 */
const productOf = (state: State, concluded: Expiration.Conclusion): Opt.Option<Product.Product> =>
  Opt.flatMap(
    Match.valueTags(concluded, {
      Undecided: () => Opt.none(),
      Never: () => Opt.some(Opt.none<Day.Day>()),
      On: ({ day }) => Opt.some(Opt.some(day)),
    }),
    (maybeExpirationDate) =>
      Opt.flatMap(
        state.maybeNow,
        (creationDate) =>
          Product.make({ name: state.name, creationDate, maybeExpirationDate, maybeCategory: state.maybeCategory }),
      ),
  )

export const add = Effect.fn('AddProduct')(
  function*({ product }: Readonly<{ product: Product.Product }>) {
    const { insertAll } = yield* ProductStore
    yield* Effect.logDebug('Adding a product', product.name)
    const ids = yield* insertAll([Product.toSnapshot(product)]).pipe(
      Effect.tapError((error) => Effect.logWarning('Could not add the product', error)),
    )
    yield* Effect.logInfo('Added a product', { ids })
  },
  Effect.match({
    onSuccess: () => Message.Completed({ succeeded: true }),
    onFailure: () => Message.Completed({ succeeded: false }),
  }),
  Effect.asSome,
  Effect.withLogSpan('AddProduct'),
)

export const update = Match.typeTags<Message, (state: State, children: Outputs) => Transition>()({
  Started: () => (state, children) =>
    state.phase._tag === 'Editing'
      ? Opt.match(productOf(state, children.Expiration.output().conclusion), {
        onNone: (): Transition => Tea.reject,
        onSome: (product): Transition => ({
          state: { ...state, phase: { _tag: 'Adding', product } },
          commands: [Command.Add({ product })],
        }),
      })
      : Tea.reject,

  // A failure gives the page back with its digits, and its name as the field shows it, a key typed during the write
  // included. A success sends the product into the fridge, due by the day of the clock, and starts the next product
  // under it as the page opened: no name, no category, no digits. A name kept for a second package would leave "Add"
  // lit on a product with no date.
  Completed: ({ succeeded }) => (state) => {
    if (state.phase._tag !== 'Adding') {
      return Tea.defect('Completed while no product is being added: only a completion leaves Adding')
    }
    const { product } = state.phase
    if (!succeeded) {
      return {
        state: { ...state, phase: { _tag: 'Editing' } },
        commands: [Command.Vibrate({ feedback: 'Reject' })],
        tell: [telling('AddFailed')],
      }
    }
    return Opt.match(state.maybeNow, {
      onNone: () => Tea.defect('Completed before the clock has ticked: a product is made only once it has'),
      onSome: (now): Transition => ({
        state: {
          ...state,
          phase: { _tag: 'Acknowledging' },
          name: '',
          lookup: { _tag: 'Idle' },
          maybeCategory: Opt.none(),
        },
        commands: [Command.Vibrate({ feedback: 'Confirm' })],
        tell: [
          { _tag: 'Fridge', message: { _tag: 'Admitted', product, today: Day.fromDateTime(now) } },
          { _tag: 'Expiration', message: { _tag: 'Restarted' } },
        ],
      }),
    })
  },
})

/** The fridge's going, which ends the acknowledgement: the page takes input again. */
export const fridgeGone = (state: State): Tea.Step<State, Command, Event, Tell> =>
  state.phase._tag === 'Acknowledging'
    ? { state: { ...state, phase: { _tag: 'Editing' } } }
    : Tea.defect('The fridge has gone outside an acknowledgement: only a product added brings it')

/** The date's event. The order picked stays in use for this date either way: only the failure to keep it is told. */
export const orderNotKept = (state: State): Tea.Step<State, Command, Event, Tell> => ({
  state,
  commands: [Command.Vibrate({ feedback: 'Reject' })],
  tell: [telling('OrderNotKept')],
})

/** Adds the product, once the page describes one. */
export const maybeAddOf = (state: State, concluded: Expiration.Conclusion): Opt.Option<Message> =>
  Opt.map(productOf(state, concluded), () => Message.Started())
