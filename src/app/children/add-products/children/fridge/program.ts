// The fridge that a product added enters (`docs/product-flight.md`): away, open while the product is on its way, then
// closing behind it, and away again, which it tells the page. The page tells it each product added, with the day of
// its clock, one at a time. Its timers end the phases.
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Duration from 'effect/Duration'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Product from '#domain/product.ts'
import type * as Day from '#libs/dates/day.ts'
import { duration } from '#libs/material-motion/durations.ts'
import { after } from '#libs/timers/timers.ts'

/**
 * A product added, on its way into the fridge. `id` is its number among those added, which names the visit of the
 * fridge: one that comes back is drawn anew. `addedOn` is the day of the page's clock as it was added.
 */
export type Arrival = Readonly<{ id: number; product: Product.Product; addedOn: Day.Day }>

export type Fridge = Data.TaggedEnum<{
  Away: object
  /** The fridge appears, its door opens, and the product flies in. */
  Open: Readonly<{ arrival: Arrival }>
  /** The door closes behind the product; then the fridge goes. */
  Closing: Readonly<{ arrival: Arrival }>
}>

export type State = Readonly<{
  /** How many products this visit of the page has added: each one's arrival goes by its number. */
  added: number
  fridge: Fridge
}>

/** What the page tells: a product added, and the day of its clock then. */
export type External = Readonly<{ _tag: 'Admitted'; product: Product.Product; today: Day.Day }>

export type Message = Data.TaggedEnum<{
  // From subscriptions.
  /** The product added as the `id`th is in the fridge. */
  Arrived: { id: number }
  /** The fridge has closed behind the product added as the `id`th. */
  FridgeClosed: { id: number }
}>

const Message = Data.taggedEnum<Message>()

export type Event = Data.TaggedEnum<{
  /** The fridge has gone, with the product in it. */
  Gone: object
}>

const Event = Data.taggedEnum<Event>()

/** A phase's timer, keyed by the product's id: the next visit starts it anew. */
export type Key = Data.TaggedEnum<{
  Arriving: { id: number }
  Closing: { id: number }
}>

const Key = Data.taggedEnum<Key>()

/**
 * When a product entering the fridge is due, as the disc of its row in Home's list tells it: the domain's
 * `Product.ExpirationStatus` (`docs/freshness.md`). A product just added has not expired: one whose day ends during
 * its flight is due now.
 */
export type Due = Data.TaggedEnum<{
  Never: object
  /** `ExpiringNow`, or `Expired`. */
  Now: Readonly<{ expirationDate: Day.Day }>
  /** `ExpiringSoon`. */
  Soon: Readonly<{ expirationDate: Day.Day }>
  /** `Fresh`. */
  Later: Readonly<{ expirationDate: Day.Day }>
}>

/** `visit` is the product's id; `due` colors its disc. */
export type Model = Data.TaggedEnum<{
  Away: object
  Open: Readonly<{ visit: number; product: Product.Product; due: Due }>
  Closing: Readonly<{ visit: number; product: Product.Product }>
}>

// The phases of `docs/product-flight.md`, which the view's motion must fit in: what it draws is removed when they
// end. The product's flight starts as the fridge appears.
const ARRIVAL_DURATION = Duration.millis(duration.short2 + duration.medium4)

const CLOSING_DURATION = Duration.millis(duration.short3)

/** When a product is due, by the domain's status on `today`. */
const dueOf = (today: Day.Day, { maybeExpirationDate }: Product.Product): Due =>
  Opt.match(maybeExpirationDate, {
    onNone: (): Due => ({ _tag: 'Never' }),
    onSome: (expirationDate): Due =>
      Match.valueTags(Product.expirationStatus(today)(expirationDate), {
        Expired: (): Due => ({ _tag: 'Now', expirationDate }),
        ExpiringNow: (): Due => ({ _tag: 'Now', expirationDate }),
        ExpiringSoon: (): Due => ({ _tag: 'Soon', expirationDate }),
        Fresh: (): Due => ({ _tag: 'Later', expirationDate }),
      }),
  })

const { make } = Tea.program<{
  state: State
  model: Model
  message: Message
  event: Event
  external: External
  key: Key
}>()

export const program = make({
  init: { state: { added: 0, fridge: { _tag: 'Away' } } },

  // The page waits for the fridge to go before it adds the next product.
  external: ({ product, today }) => (state) =>
    state.fridge._tag === 'Away'
      ? {
        state: {
          added: state.added + 1,
          fridge: { _tag: 'Open', arrival: { id: state.added, product, addedOn: today } },
        },
      }
      : Tea.defect('Admitted while the fridge is there: the page adds a product only once the fridge has gone'),

  update: Match.typeTags<Message, (state: State) => Tea.Transition<State, never, Event>>()({
    Arrived: ({ id }) => (state) =>
      state.fridge._tag === 'Open' && state.fridge.arrival.id === id
        ? { state: { ...state, fridge: { _tag: 'Closing', arrival: state.fridge.arrival } } }
        : Tea.defect('Arrived for a product not on its way: its timer runs only while it is, keyed by its id'),

    FridgeClosed: ({ id }) => (state) =>
      state.fridge._tag === 'Closing' && state.fridge.arrival.id === id
        ? { state: { ...state, fridge: { _tag: 'Away' } }, events: [Event.Gone()] }
        : Tea.defect(
          'FridgeClosed while the fridge is not closing behind that product: its timer runs only while it is',
        ),
  }),

  subscriptions: (state) =>
    Match.valueTags(state.fridge, {
      Away: (): ReadonlyArray<Key> => [],
      Open: ({ arrival }): ReadonlyArray<Key> => [Key.Arriving({ id: arrival.id })],
      Closing: ({ arrival }): ReadonlyArray<Key> => [Key.Closing({ id: arrival.id })],
    }),

  listen: Match.typeTags<Key, Tea.Subscription<Message>>()({
    Arriving: ({ id }) => after(ARRIVAL_DURATION, Message.Arrived({ id })),
    Closing: ({ id }) => after(CLOSING_DURATION, Message.FridgeClosed({ id })),
  }),

  // A product just added is due by the day it was added on: the fridge needs no clock.
  makeModel: (state) =>
    Match.valueTags(state.fridge, {
      Away: (): Model => ({ _tag: 'Away' }),
      Open: ({ arrival: { id, product, addedOn } }): Model => ({
        _tag: 'Open',
        visit: id,
        product,
        due: dueOf(addedOn, product),
      }),
      Closing: ({ arrival: { id, product } }): Model => ({ _tag: 'Closing', visit: id, product }),
    }),
})
