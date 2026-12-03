import { describe, expect, test } from 'bun:test'
import * as Tea from '@fgaudo/effect-tea'
import * as Data from 'effect/Data'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import * as Product from '#domain/product.ts'
import * as Day from '#libs/dates/day.ts'
import { messagesSentBy } from '#libs/tea-react/view.test_support.ts'
import { assertProperty, outcomesOf } from '#libs/testing/update.test_support.ts'
import { away, external, message, state, there } from './program.test_arbitrary.ts'
import { type Due, type Event, type Key, type Message, type Model, program, type State } from './program.ts'
import { view } from './view.tsx'

const Msg = Data.taggedEnum<Message>()
const K = Data.taggedEnum<Key>()
const Ev = Data.taggedEnum<Event>()

const { outcome, step } = outcomesOf(program.update)

const { makeModel } = program

/** A timer's end for a product, or a phase, it does not wait for. */
const cannotArrive = (msg: Message, { fridge }: State) =>
  (msg._tag === 'Arrived' && !(fridge._tag === 'Open' && fridge.arrival.id === msg.id))
  || (msg._tag === 'FridgeClosed' && !(fridge._tag === 'Closing' && fridge.arrival.id === msg.id))

describe('Fridge update', () => {
  test('is total and deterministic, but for a message that cannot arrive', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(!cannotArrive(msg, before))
      return Equal.equals(outcome(msg, before), outcome(msg, before))
    })
  })

  // The timers are keyed by the product they wait for, so an end heard for any other is a bug.
  test('Arrived is a defect for a product not on its way, FridgeClosed for one the fridge is not closing behind', () => {
    assertProperty([state, message], (before, msg) => {
      fc.pre(cannotArrive(msg, before))
      expect(() => program.update(msg)(before)).toThrow(Tea.InvariantDefect)
      return true
    })
  })

  test('Arrived closes the door behind the product', () => {
    assertProperty([there], (before) => {
      const { fridge } = before
      return fridge._tag !== 'Open' || Equal.equals(step(Msg.Arrived({ id: fridge.arrival.id }), before), {
        rejected: false,
        after: { ...before, fridge: { _tag: 'Closing', arrival: fridge.arrival } },
        commands: [],
        events: [],
      })
    })
  })

  test('FridgeClosed sends the fridge away, and tells the page it has gone', () => {
    assertProperty([there], (before) => {
      const { fridge } = before
      return fridge._tag !== 'Closing' || Equal.equals(step(Msg.FridgeClosed({ id: fridge.arrival.id }), before), {
        rejected: false,
        after: { ...before, fridge: { _tag: 'Away' } },
        commands: [],
        events: [Ev.Gone()],
      })
    })
  })
})

describe('Admitted', () => {
  // Two products added within a second have the same creation date: their numbers tell them apart.
  test('brings the fridge with the product, by its number, on the day told', () => {
    assertProperty([away, external], (before, told) =>
      Equal.equals(program.external(told)(before), {
        state: {
          added: before.added + 1,
          fridge: { _tag: 'Open', arrival: { id: before.added, product: told.product, addedOn: told.today } },
        },
      }))
  })

  // The page waits for the fridge to go before it adds another.
  test('is a defect while the fridge is there', () => {
    assertProperty([there, external], (before, told) => {
      expect(() => program.external(told)(before)).toThrow(Tea.InvariantDefect)
      return true
    })
  })
})

test('times the product on its way into the fridge, then the closing behind it', () => {
  assertProperty([state], (s) => {
    const { fridge } = s
    const expected: ReadonlyArray<Key> = fridge._tag === 'Open'
      ? [K.Arriving({ id: fridge.arrival.id })]
      : fridge._tag === 'Closing'
      ? [K.Closing({ id: fridge.arrival.id })]
      : []
    return Equal.equals(program.subscriptions(s), expected)
  })
})

describe('the model', () => {
  // A product just added has not expired: one whose day ends during its flight is due now.
  test('shows the product by the visit of its number, due by the days from the day it was added on, as Home tells it', () => {
    assertProperty([state], (s) => {
      const { fridge } = s
      const expected: Model = fridge._tag === 'Open'
        ? {
          _tag: 'Open',
          visit: fridge.arrival.id,
          product: fridge.arrival.product,
          due: Opt.match(fridge.arrival.product.maybeExpirationDate, {
            onNone: (): Due => ({ _tag: 'Never' }),
            onSome: (expirationDate): Due => {
              const days = Day.daysBetween(fridge.arrival.addedOn, expirationDate)
              return days <= 1
                ? { _tag: 'Now', expirationDate }
                : days <= Product.SOON_DAYS
                ? { _tag: 'Soon', expirationDate }
                : { _tag: 'Later', expirationDate }
            },
          }),
        }
        : fridge._tag === 'Closing'
        ? { _tag: 'Closing', visit: fridge.arrival.id, product: fridge.arrival.product }
        : { _tag: 'Away' }
      return Equal.equals(makeModel(s), expected)
    })
  })

  test('is data: equal states, built apart, have equal models', () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const [one] = fc.sample(state, { seed, numRuns: 1 })
      const [other] = fc.sample(state, { seed, numRuns: 1 })
      if (one === undefined || other === undefined) throw new Error('nothing sampled')
      expect(one).not.toBe(other)
      expect(Equal.equals(makeModel(one), makeModel(other))).toBe(true)
    }))
  })

  // Guards against the properties above passing on one case only.
  test('the arbitrary state covers every phase, and every due', () => {
    const models = fc.sample(state, 1_000).map(makeModel)
    const dues = models.flatMap((model) => model._tag === 'Open' ? [model.due._tag] : [])
    expect(new Set(models.map((model) => model._tag))).toEqual(new Set(['Away', 'Open', 'Closing']))
    expect(new Set(dues)).toEqual(new Set(['Never', 'Now', 'Soon', 'Later']))
  })
})

// Only its timers send its messages.
test('the view sends nothing', () => {
  assertProperty([state], (s) => messagesSentBy<Model, Message>(view, makeModel(s)).length === 0)
})
