// Home's status of a product: what its row says of the day it expires, made from the domain's status
// (`Domain.expirationStatus`) and the time the clock tells (`clock.ts`).
import type * as Data from 'effect/Data'
import type * as DateTime from 'effect/DateTime'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import * as Domain from '#domain/product.ts'
import * as Day from '#libs/dates/day.ts'
import type * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import type * as UnitInterval from '#libs/numbers/unit-interval.ts'

/** How much of a product's life is left (`Domain.freshness`). */
type Freshness = UnitInterval.UnitInterval

export type ProductStatus = Data.TaggedEnum<{
  Everlasting: object
  /** `Domain.expirationStatus`'s `Expired`, two days ago at least: yesterday has a case of its own. */
  Stale: Readonly<{ expirationDate: Day.Day; daysAgo: PositiveInteger.PositiveInteger }>
  /** Good through yesterday, and no longer today. */
  ExpiredYesterday: Readonly<{ expirationDate: Day.Day }>
  /** Good through today, and no longer tomorrow. */
  ExpiringToday: Readonly<{ expirationDate: Day.Day; freshness: Freshness }>
  /** Good through tomorrow. */
  ExpiringTomorrow: Readonly<{ expirationDate: Day.Day; freshness: Freshness }>
  /** `Domain.expirationStatus`'s `ExpiringSoon`, good through the day `inDays` days ahead. */
  ExpiringSoon: Readonly<{ expirationDate: Day.Day; inDays: PositiveInteger.PositiveInteger; freshness: Freshness }>
  /** `Domain.expirationStatus`'s `Fresh`, good through the day `inDays` days ahead. */
  Fresh: Readonly<{ expirationDate: Day.Day; inDays: PositiveInteger.PositiveInteger; freshness: Freshness }>
}>

const statusAt = (now: DateTime.Zoned, expiration: Domain.Expiration): ProductStatus => {
  const { expirationDate } = expiration
  const freshness = Domain.freshness(now)(expiration)
  return Match.valueTags(Domain.expirationStatus(Day.fromDateTime(now))(expirationDate), {
    Expired: ({ daysAgo }): ProductStatus =>
      daysAgo === 1 ? { _tag: 'ExpiredYesterday', expirationDate } : { _tag: 'Stale', expirationDate, daysAgo },
    ExpiringNow: ({ daysLeft }): ProductStatus => ({
      _tag: daysLeft === 0 ? 'ExpiringToday' : 'ExpiringTomorrow',
      expirationDate,
      freshness,
    }),
    ExpiringSoon: ({ daysLeft }): ProductStatus => ({
      _tag: 'ExpiringSoon',
      expirationDate,
      inDays: daysLeft,
      freshness,
    }),
    Fresh: ({ daysLeft }): ProductStatus => ({ _tag: 'Fresh', expirationDate, inDays: daysLeft, freshness }),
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
