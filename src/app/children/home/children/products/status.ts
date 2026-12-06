// Home's status of a product: what its row says of the day it expires, made from the domain's status
// (`Domain.expirationStatus`) and the time the clock tells (`clock.ts`).
import type * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Domain from '#domain/product.ts'
import * as Day from '#libs/dates/day.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import type * as UnitInterval from '#libs/numbers/unit-interval.ts'

/** How much of a product's life is left (`Domain.freshness`). */
type Freshness = UnitInterval.UnitInterval

/** The expiration day, and whether the row writes its year: it does when the year is not today's. */
export type DateShown = Readonly<{ day: Day.Day; withYear: boolean }>

/**
 * A rough count of days, rounded down so that it never says more time than there is: days, whole weeks, whole spans
 * of 30 days or of 365 (`docs/freshness.md`, "The time left").
 */
export type Span = Data.TaggedEnum<{
  Days: Readonly<{ count: PositiveInteger.PositiveInteger }>
  Weeks: Readonly<{ count: PositiveInteger.PositiveInteger }>
  Months: Readonly<{ count: PositiveInteger.PositiveInteger }>
  Years: Readonly<{ count: PositiveInteger.PositiveInteger }>
}>

const spanIn = (tag: Span['_tag'], days: number, length: number): Span => ({
  _tag: tag,
  // Each unit starts at two of it: the count is 2 at least.
  count: PositiveInteger.makeUnsafe(Math.floor(days / length)),
})

/** The span `days` days make. */
export const spanOf = (days: PositiveInteger.PositiveInteger): Span =>
  days < 14
    ? { _tag: 'Days', count: days }
    : days < 63
    ? spanIn('Weeks', days, 7)
    : days < 730
    ? spanIn('Months', days, 30)
    : spanIn('Years', days, 365)

export type ProductStatus = Data.TaggedEnum<{
  Everlasting: object
  /** `Domain.expirationStatus`'s `Expired`, two days ago at least: yesterday has a case of its own. */
  Stale: Readonly<{ expirationDate: DateShown; ago: Span }>
  /** Good through yesterday, and no longer today. */
  ExpiredYesterday: Readonly<{ expirationDate: DateShown }>
  /** Good through today, and no longer tomorrow. */
  ExpiringToday: Readonly<{ expirationDate: DateShown; freshness: Freshness }>
  /** Good through tomorrow. */
  ExpiringTomorrow: Readonly<{ expirationDate: DateShown; freshness: Freshness }>
  /** `Domain.expirationStatus`'s `ExpiringSoon`, good through the day `left` ahead. */
  ExpiringSoon: Readonly<{ expirationDate: DateShown; left: Span; freshness: Freshness }>
  /** `Domain.expirationStatus`'s `GettingOld`, good through the day `left` ahead. */
  GettingOld: Readonly<{ expirationDate: DateShown; left: Span; freshness: Freshness }>
  /** `Domain.expirationStatus`'s `Fresh`, good through the day `left` ahead. */
  Fresh: Readonly<{ expirationDate: DateShown; left: Span; freshness: Freshness }>
}>

const statusAt = (now: DateTime.Zoned, expiration: Domain.Expiration): ProductStatus => {
  const today = Day.fromDateTime(now)
  const expirationDate: DateShown = {
    day: expiration.expirationDate,
    withYear: Day.toParts(expiration.expirationDate).year !== Day.toParts(today).year,
  }
  const freshness = Domain.freshness(now)(expiration)
  return Match.valueTags(Domain.expirationStatus(now)(expiration), {
    Expired: ({ daysAgo }): ProductStatus =>
      daysAgo === 1
        ? { _tag: 'ExpiredYesterday', expirationDate }
        : { _tag: 'Stale', expirationDate, ago: spanOf(daysAgo) },
    ExpiringNow: ({ daysLeft }): ProductStatus => ({
      _tag: daysLeft === 0 ? 'ExpiringToday' : 'ExpiringTomorrow',
      expirationDate,
      freshness,
    }),
    ExpiringSoon: ({ daysLeft }): ProductStatus => ({
      _tag: 'ExpiringSoon',
      expirationDate,
      left: spanOf(daysLeft),
      freshness,
    }),
    GettingOld: ({ daysLeft }): ProductStatus => ({
      _tag: 'GettingOld',
      expirationDate,
      left: spanOf(daysLeft),
      freshness,
    }),
    Fresh: ({ daysLeft }): ProductStatus => ({ _tag: 'Fresh', expirationDate, left: spanOf(daysLeft), freshness }),
  })
}

/** The status of a product: `None` for one that expires while the clock has not ticked yet. */
export const maybeStatusAt = (
  maybeNow: Opt.Option<DateTime.Zoned>,
  product: Domain.Product,
): Opt.Option<ProductStatus> =>
  Opt.match(Domain.maybeExpiration(product), {
    onNone: () => Opt.some({ _tag: 'Everlasting' }),
    onSome: (expiration) => Opt.map(maybeNow, (now) => statusAt(now, expiration)),
  })
