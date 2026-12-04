import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import { arbitrary as product } from '#domain/product.test_arbitrary.ts'
import * as Product from '#domain/product.ts'
import { delay } from '#infrastructure/long-press/long-press.test_arbitrary.ts'
import { arbitrary as order } from '#libs/dates/date-order.test_arbitrary.ts'
import type { DateOrder } from '#libs/dates/date-order.ts'
import { arbitrary as day } from '#libs/dates/day.test_arbitrary.ts'
import * as Day from '#libs/dates/day.ts'
import { digit, digits } from '#libs/dates/digit-date-entry.test_arbitrary.ts'
import * as DigitDateEntry from '#libs/dates/digit-date-entry.ts'
import * as DigitDates from '#libs/dates/digit-dates.ts'
import { arbitrary as maybe } from '#libs/option/option.test_arbitrary.ts'
import { zone, zoned } from '#libs/testing/date-time.test_arbitrary.ts'
import { type DateForm, type External, type Input, type Message, program, type State, todayOf } from './program.ts'

const Msg = Data.taggedEnum<Message>()

export { digit }

/**
 * The stored product, or none, and the time. For a stored one, today is often after its creation, as it is on a
 * phone, and at times before it, as a clock set back.
 */
const opened: fc.Arbitrary<Readonly<{ maybeStored: Opt.Option<Product.Product>; now: DateTime.Zoned }>> = fc.oneof(
  zoned.map((now) => ({ maybeStored: Opt.none(), now })),
  fc.tuple(product, fc.integer({ min: -10, max: 1_000 }), zone, zoned, fc.boolean()).map((
    [stored, days, zone, other, isAfter],
  ) => ({
    maybeStored: Opt.some(stored),
    now: isAfter ? DateTime.setZone(DateTime.add(stored.creationDate, { days }), zone) : other,
  })),
)

/** The days a product may expire on, as the program reads them. */
const isAllowed = (maybeStored: Opt.Option<Product.Product>, now: DateTime.Zoned) =>
  Opt.match(maybeStored, {
    onNone: () => Product.canExpireOn(Day.fromDateTime(now)),
    onSome: (stored) => Product.canBeEditedToExpireOn(stored, now.zone),
  })

/**
 * Digits as typed: any, those of a day around today or around the stored product's creation, whole or only its
 * first two, three or four, and those of the stored date, in the order in use or another. On a stored product, also
 * a past day being typed in the order in use, its year begun: a correction, which no day ahead completes.
 */
const typedDigits = (maybeStored: Opt.Option<Product.Product>, now: DateTime.Zoned, inUse: DateOrder) => {
  const around = (from: DateTime.DateTime) =>
    fc.tuple(fc.integer({ min: -400, max: 400 }), order, fc.constantFrom(2, 3, 4, 6)).map(([days, order, length]) =>
      DigitDates.digitsOf(Day.fromDateTime(DateTime.setZone(DateTime.add(from, { days }), now.zone)), order).slice(
        0,
        length,
      )
    )
  return Opt.match(maybeStored, {
    onNone: () => fc.oneof(digits, around(now)),
    onSome: (stored) =>
      fc.oneof(
        digits,
        around(now),
        around(stored.creationDate),
        fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom(3, 4, 5)).map(([at, length]) => {
          const from = DateTime.toEpochMillis(stored.creationDate)
          const past = DateTime.makeUnsafe(from + at * Math.max(0, DateTime.toEpochMillis(now) - from))
          return DigitDates.digitsOf(Day.fromDateTime(DateTime.setZone(past, now.zone)), inUse).slice(0, length)
        }),
        order.map((order) =>
          Opt.match(stored.maybeExpirationDate, {
            onNone: () => '',
            onSome: (date) => DigitDates.digitsOf(date, order),
          })
        ),
      ),
  })
}

// The day picked is often one offered, and sometimes one no longer offered, as after the day or the
// order changed, or none.
const typed = (
  maybeStored: Opt.Option<Product.Product>,
  now: DateTime.Zoned,
  order: DateOrder,
): fc.Arbitrary<DateForm> =>
  fc.tuple(typedDigits(maybeStored, now, order), fc.constantFrom('offered', 'other', 'none'), fc.nat(), day).map((
    [digits, picked, index, other],
  ): DateForm => {
    const offered = DigitDateEntry.readingsOf(
      DigitDateEntry.offered(
        { ...DigitDateEntry.empty, digits },
        Day.fromDateTime(now),
        order,
        isAllowed(maybeStored, now),
      ),
    ).map(({ date }) => date)
    const maybeChosenDate = picked === 'offered' && offered.length > 0
      ? Opt.fromNullishOr(offered[index % offered.length])
      : picked === 'other'
      ? Opt.some(other)
      : Opt.none()
    return { _tag: 'Typed', entry: { digits, maybeChosenDate } }
  })

/** Whether the date takes input, as a page tells it. */
const input = fc.constantFrom<Input>('Taken', 'Held', 'Locked')

/**
 * Any state the date can be in, with the time its page read today from: none until the page has told it. A key is
 * taken only once the order is known, and the order, once known, stays known: digits are typed only with an order.
 */
export const timed: fc.Arbitrary<readonly [Opt.Option<DateTime.Zoned>, State]> = fc.tuple(
  opened,
  fc.nat({ max: 3 }),
  input,
  maybe(order),
  maybe(delay),
).chain(([{ maybeStored, now }, told, input, maybeOrder, maybeLongPressDelay]) => {
  // Most often, the page has told today.
  const maybeNow = told === 0 ? Opt.none() : Opt.some(now)
  const page = { maybeToday: Opt.map(maybeNow, todayOf), input }
  const kept = fc.constant<DateForm>({ _tag: 'Kept' })
  const date = Opt.match(maybeOrder, {
    onNone: () => kept,
    onSome: (order) => fc.oneof(kept, typed(maybeStored, now, order)),
  })
  return date.map((date) => [maybeNow, { maybeStored, page, maybeOrder, date, maybeLongPressDelay }] as const)
})

/** Any state the date can be in. */
export const state: fc.Arbitrary<State> = timed.map(([, s]) => s)

/** A state whose date concludes on a day. */
export const concludingOn = state.filter((s) => program.output(s).conclusion._tag === 'On')

/** A state whose date concludes nothing yet. */
export const undecided = state.filter((s) => program.output(s).conclusion._tag === 'Undecided')

/** A state whose date says the product never expires. */
export const concludingNever = state.filter((s) => program.output(s).conclusion._tag === 'Never')

/** What a page tells: at times today, and whether the date takes input; or that it starts anew. */
export const external: fc.Arbitrary<External> = fc.oneof(
  fc.record({ maybeToday: maybe(zoned.map(todayOf)), input }).map((page): External => ({
    _tag: 'PageChanged',
    ...page,
  })),
  fc.constant<External>({ _tag: 'Restarted' }),
)

export const message: fc.Arbitrary<Message> = fc.oneof(
  digit.map((digit) => Msg.DigitTyped({ digit })),
  fc.constant(Msg.DigitErased()),
  fc.constant(Msg.DateCleared()),
  day.map((date) => Msg.DateChosen({ date })),
  order.map((order) => Msg.OrderPicked({ order })),
  order.map((order) => Msg.OrderChanged({ order })),
  fc.boolean().map((succeeded) => Msg.OrderKept({ succeeded })),
  delay.map((delay) => Msg.LongPressDelayChanged({ delay })),
)
