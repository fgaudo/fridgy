import * as Data from 'effect/Data'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import { arbitrary as product } from '#domain/product.test_arbitrary.ts'
import { arbitrary as day } from '#libs/dates/day.test_arbitrary.ts'
import * as Day from '#libs/dates/day.ts'
import type { Arrival, External, Message, State } from './program.ts'

const Msg = Data.taggedEnum<Message>()

// Added on any day, or on one of the days before its expiration, as a product is most often.
const arrival = (id: number): fc.Arbitrary<Arrival> =>
  fc.record({
    product,
    anyDay: day,
    daysLeft: fc.oneof(fc.constant(-1), fc.nat({ max: 10 })),
  }).map(({ product, anyDay, daysLeft }) => ({
    id,
    product,
    addedOn: Opt.match(product.maybeExpirationDate, {
      onNone: () => anyDay,
      onSome: (date) => daysLeft < 0 ? anyDay : Day.addDays(date, -daysLeft),
    }),
  }))

/** The fridge away, after any number of products; or there with the last of those the page has added. */
export const away: fc.Arbitrary<State> = fc.nat({ max: 9 }).map((added): State => ({ added, fridge: { _tag: 'Away' } }))

export const there: fc.Arbitrary<State> = fc.tuple(fc.nat({ max: 9 }), fc.boolean()).chain(([id, isOpen]) =>
  arrival(id).map((arrival): State => ({
    added: id + 1,
    fridge: isOpen ? { _tag: 'Open', arrival } : { _tag: 'Closing', arrival },
  }))
)

export const state: fc.Arbitrary<State> = fc.oneof(away, there)

export const external: fc.Arbitrary<External> = fc.tuple(product, day).map(([product, today]) => ({
  _tag: 'Admitted',
  product,
  today,
}))

export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.nat({ max: 12 }).map((id) => Msg.Arrived({ id })),
  fc.nat({ max: 12 }).map((id) => Msg.FridgeClosed({ id })),
)
