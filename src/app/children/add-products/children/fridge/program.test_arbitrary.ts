import * as Data from 'effect/Data'
import * as fc from 'fast-check'
import { arbitrary as product } from '#domain/product.test_arbitrary.ts'
import type { Arrival, External, Message, State } from './program.ts'

const Msg = Data.taggedEnum<Message>()

const arrival = (id: number): fc.Arbitrary<Arrival> => product.map((product) => ({ id, product }))

/** The fridge away, after any number of products; or there with the last of those the page has added. */
export const away: fc.Arbitrary<State> = fc.nat({ max: 9 }).map((added): State => ({ added, fridge: { _tag: 'Away' } }))

export const there: fc.Arbitrary<State> = fc.tuple(fc.nat({ max: 9 }), fc.boolean()).chain(([id, isOpen]) =>
  arrival(id).map((arrival): State => ({
    added: id + 1,
    fridge: isOpen ? { _tag: 'Open', arrival } : { _tag: 'Closing', arrival },
  }))
)

export const state: fc.Arbitrary<State> = fc.oneof(away, there)

export const external: fc.Arbitrary<External> = product.map((product) => ({ _tag: 'Admitted', product }))

export const message: fc.Arbitrary<Message> = fc.oneof(
  fc.nat({ max: 12 }).map((id) => Msg.Arrived({ id })),
  fc.nat({ max: 12 }).map((id) => Msg.FridgeClosed({ id })),
)
