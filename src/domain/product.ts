import * as Brand from 'effect/Brand'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Duration from 'effect/Duration'
import * as Opt from 'effect/Option'
import * as Order from 'effect/Order'
import * as Day from '#libs/dates/day.ts'
import * as PositiveInteger from '#libs/numbers/positive-integer.ts'
import * as UnitInterval from '#libs/numbers/unit-interval.ts'
import * as NormalizedString from '#libs/strings/normalized-string.ts'
import * as Category from './category.ts'

/** A product that follows every rule of a product: only `make`, `edit` and `fromSnapshot` can make one. */
export type Product = Brand.Branded<
  Readonly<{
    name: NormalizedString.NormalizedString
    creationDate: DateTime.Utc
    maybeExpirationDate: Opt.Option<Day.Day>
    maybeCategory: Opt.Option<Category.Category>
  }>,
  'Product'
>

const _Product = Brand.nominal<Product>()

/** The expiration of a product: the day it is good through, and when the product was created. */
export type Expiration = Brand.Branded<
  Readonly<{ creationDate: DateTime.Utc; expirationDate: Day.Day }>,
  'ProductExpiration'
>

const _Expiration = Brand.nominal<Expiration>()

/**
 * A stored product's id. Only the storage makes one, and only it reads the number in it: anything else compares
 * ids, and keys by them.
 */
export type ProductId = Brand.Branded<number, 'ProductId'>

/**
 * What is stored of a product: its persistent fields, never the derived ones
 * (expiration status, freshness, …). Only `toSnapshot` can make one, so a
 * snapshot always comes from a valid product.
 */
export type Snapshot = Brand.Branded<
  Readonly<{
    name: string
    creationDate: DateTime.Utc
    maybeExpirationDate: Opt.Option<Day.Day>
    maybeCategory: Opt.Option<Category.Category>
  }>,
  'ProductSnapshot'
>

const _Snapshot = Brand.nominal<Snapshot>()

/**
 * A product as a storage reads it back: each field is `None` when what is stored cannot be read. The expiration
 * read is itself an `Option`: `Some(None)` is a product that never expires. The category is the text stored, `None`
 * when there is none or it is not text: the storage does not know what it means.
 */
export type UnvalidatedSnapshot = Readonly<{
  maybeName: Opt.Option<string>
  maybeCreationDate: Opt.Option<DateTime.Utc>
  maybeExpirationDate: Opt.Option<Opt.Option<Day.Day>>
  maybeCategory: Opt.Option<string>
}>

/** A product's name, from what the user typed: normalized, and never blank. */
const nameFrom = (text: string): Opt.Option<NormalizedString.NormalizedString> => NormalizedString.fromString(text)

// A product's rules read the day it was created, in the zone of the device, whichever that is.
const canBeCreatedOn = (creationDate: DateTime.DateTime): boolean => Day.isOnCalendarInEveryZone(creationDate)

// An expiration date is a day of the calendar (`docs/dates.md`). The product is good through that day. It has
// expired from the start of the next one, in the zone of the device.
const expiresAt = (expirationDate: Day.Day, zone: DateTime.TimeZone) => Day.startOfNextIn(expirationDate, zone)

/**
 * Whether a product created on `creationDay`, in the zone the expiration is named in, may expire on
 * `expirationDate`: not before that day.
 */
export const canExpireOn = (creationDay: Day.Day) => (expirationDate: Day.Day): boolean =>
  Order.isGreaterThanOrEqualTo(Day.Order)(expirationDate, creationDay)

/**
 * A new product, from what the user entered, created at `creationDate` in the zone the expiration was named in;
 * `None` when it breaks a rule of a product.
 */
export const make = (
  input: Readonly<{
    name: string
    creationDate: DateTime.Zoned
    maybeExpirationDate: Opt.Option<Day.Day>
    maybeCategory: Opt.Option<Category.Category>
  }>,
): Opt.Option<Product> =>
  Opt.gen(function*() {
    const name = yield* nameFrom(input.name)
    if (!canBeCreatedOn(input.creationDate)) {
      return yield* Opt.none()
    }
    if (Opt.exists(input.maybeExpirationDate, (date) => !canExpireOn(Day.fromDateTime(input.creationDate))(date))) {
      return yield* Opt.none()
    }
    const creationDate = DateTime.toUtc(input.creationDate)
    return _Product({
      name,
      creationDate,
      maybeExpirationDate: input.maybeExpirationDate,
      maybeCategory: input.maybeCategory,
    })
  })

/**
 * Whether `product`, edited in `zone`, may expire on `expirationDate`: not before its creation's day there, nor
 * before the day it expires on already, which may have been set in a zone further west.
 */
export const canBeEditedToExpireOn = (
  product: Product,
  zone: DateTime.TimeZone,
): (expirationDate: Day.Day) => boolean => {
  const canExpire = canExpireOn(Day.fromDateTime(DateTime.setZone(product.creationDate, zone)))
  return (expirationDate) =>
    canExpire(expirationDate)
    || Opt.exists(product.maybeExpirationDate, (date) => Order.isGreaterThanOrEqualTo(Day.Order)(expirationDate, date))
}

/**
 * `product` with the name and the expiration edited in `zone`; `None` when they break a rule of a product. The
 * category is kept: only a scan gives one.
 */
export const edit = (
  product: Product,
  input: Readonly<{ name: string; maybeExpirationDate: Opt.Option<Day.Day> }>,
  zone: DateTime.TimeZone,
): Opt.Option<Product> =>
  Opt.gen(function*() {
    const name = yield* nameFrom(input.name)
    if (Opt.exists(input.maybeExpirationDate, (date) => !canBeEditedToExpireOn(product, zone)(date))) {
      return yield* Opt.none()
    }
    return _Product({
      name,
      creationDate: product.creationDate,
      maybeExpirationDate: input.maybeExpirationDate,
      maybeCategory: product.maybeCategory,
    })
  })

/**
 * A stored product, as a storage gives it back. More forgiving than `make`: a name that is no longer valid
 * is replaced, so that the product can still be shown and deleted. An expiration that cannot be read is no
 * product, never one that never expires. A creation date that `make` would refuse is no product either. The
 * expiration is not checked against the creation: the creation's day depends on the zone the product was created
 * in. A text that is no category, written by a later version or damaged, is no category: it never hides the product.
 */
export const fromSnapshot = (p: UnvalidatedSnapshot): Opt.Option<Product> =>
  Opt.gen(function*() {
    const [name, creationDate, maybeExpirationDate] = yield* Opt.all([
      Opt.gen(function*() {
        const maybeName = NormalizedString.fromString(yield* p.maybeName)
        if (Opt.isNone(maybeName)) {
          return yield* NormalizedString.fromString('Undefined name')
        }
        return maybeName.value
      }),
      Opt.filter(p.maybeCreationDate, canBeCreatedOn),
      p.maybeExpirationDate,
    ])
    const maybeCategory = Opt.flatMap(p.maybeCategory, Category.fromText)
    return _Product({ creationDate, maybeExpirationDate, name, maybeCategory })
  })

export const toSnapshot = ({ name, creationDate, maybeExpirationDate, maybeCategory }: Product): Snapshot =>
  _Snapshot({ name, creationDate, maybeExpirationDate, maybeCategory })

export const maybeExpiration = ({ creationDate, maybeExpirationDate }: Product): Opt.Option<Expiration> =>
  Opt.map(maybeExpirationDate, (expirationDate) => _Expiration({ creationDate, expirationDate }))

// The days ahead within which a product is to be eaten soon: a few days of a weekly shopping (`docs/freshness.md`).
export const SOON_DAYS = 3

// The share of its life, in days, that a product is getting old within (`docs/freshness.md`).
export const GETTING_OLD_SHARE = 0.25

/**
 * How soon a product is to be eaten, by the calendar's count of days from today to its expiration day, as the user
 * counts from the date on the package: it changes at midnight only (`docs/freshness.md`).
 */
export type ExpirationStatus = Data.TaggedEnum<{
  /** Past its expiration day: `daysAgo` is 1 the day after it. */
  Expired: Readonly<{ daysAgo: PositiveInteger.PositiveInteger }>
  /** Good through today (`daysLeft` 0) or tomorrow (1). */
  ExpiringNow: Readonly<{ daysLeft: 0 | 1 }>
  /** Good through a day two to `SOON_DAYS` days ahead. */
  ExpiringSoon: Readonly<{ daysLeft: PositiveInteger.PositiveInteger }>
  /**
   * Good through a day more than `SOON_DAYS` days ahead, and no more than `GETTING_OLD_SHARE` of the days from its
   * creation's day to its expiration day.
   */
  GettingOld: Readonly<{ daysLeft: PositiveInteger.PositiveInteger }>
  /** Good through a day more than `SOON_DAYS` days ahead, and not getting old. */
  Fresh: Readonly<{ daysLeft: PositiveInteger.PositiveInteger }>
}>

const ExpirationStatus = Data.taggedEnum<ExpirationStatus>()

/** The status of `expiration` at `now`, its days counted in the zone of `now`. */
export const expirationStatus = (now: DateTime.Zoned) => (expiration: Expiration): ExpirationStatus => {
  const today = Day.fromDateTime(now)
  const daysLeft = Day.daysBetween(today, expiration.expirationDate)
  if (daysLeft < 0) {
    return ExpirationStatus.Expired({ daysAgo: PositiveInteger.makeUnsafe(-daysLeft) })
  }
  if (daysLeft === 0 || daysLeft === 1) {
    return ExpirationStatus.ExpiringNow({ daysLeft })
  }
  if (daysLeft <= SOON_DAYS) {
    return ExpirationStatus.ExpiringSoon({ daysLeft: PositiveInteger.makeUnsafe(daysLeft) })
  }
  // Whole days, so that a product turns old at midnight, as the other cases change.
  const lifeDays = Day.daysBetween(
    Day.fromDateTime(DateTime.setZone(expiration.creationDate, now.zone)),
    expiration.expirationDate,
  )
  return daysLeft <= lifeDays * GETTING_OLD_SHARE
    ? ExpirationStatus.GettingOld({ daysLeft: PositiveInteger.makeUnsafe(daysLeft) })
    : ExpirationStatus.Fresh({ daysLeft: PositiveInteger.makeUnsafe(daysLeft) })
}

/**
 * How much of a product's life is left at `currentDate`, from its creation to the end of its expiration day in the
 * zone of `currentDate`: 1 until it is created, 0 once it has expired.
 */
export const freshness = (currentDate: DateTime.Zoned) => ({ creationDate, expirationDate }: Expiration) => {
  const end = expiresAt(expirationDate, currentDate.zone)
  if (DateTime.isGreaterThanOrEqualTo(currentDate, end)) {
    return UnitInterval.makeUnsafe(0)
  }
  if (DateTime.isLessThan(currentDate, creationDate)) {
    return UnitInterval.makeUnsafe(1)
  }
  // A stored product may be created after its end. With the end checked first, creation <= now < end here, and the
  // total duration is never zero.
  const remainingDuration = DateTime.distance(currentDate, end)
  const totalDuration = DateTime.distance(creationDate, end)
  return UnitInterval.makeUnsafe(Duration.toMillis(remainingDuration) / Duration.toMillis(totalDuration))
}
