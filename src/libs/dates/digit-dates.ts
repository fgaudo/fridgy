import * as Arr from 'effect/Array'
import * as Iterable from 'effect/Iterable'
import * as Opt from 'effect/Option'
import * as Order from 'effect/Order'
import { type DateOrder, type Field, fieldsIn } from './date-order.ts'
import * as Day from './day.ts'

/** The most digits a date can be typed with: `DDMMYY`. A year is two digits, read in today's window (`yearOf`). */
export const MAX_DIGITS = 6

/** The day of `year`, `month` (from 1) and `day`, if the calendar has it. */
const dayOf = (year: number, month: number, day: number): Opt.Option<Day.Day> => Day.make({ year, month, day })

const isOnOrAfter = Order.isGreaterThanOrEqualTo(Day.Order)

// Two digits name a year of today's window: from 50 years before today's year to 49 after. The window slides with
// today, so a year can be typed in any century. Past years are ruled out by what is allowed, not here.
const windowStart = (today: Day.Day) => Day.toParts(today).year - 50

/**
 * The year of the window from `start` that ends in the two digits `text`: `27` is 2027 in 2026, and `01` is 2101 in
 * 2099.
 */
const yearOf = (text: string, start: number): number => start + ((Number(text) - start) % 100 + 100) % 100

/** A number that orders as the days do, `YYYYMMDD`, for a day not made yet. */
const keyOf = (year: number, month: number, day: number) => year * 10000 + month * 100 + day

const keyOfDay = (date: Day.Day) => {
  const { year, month, day } = Day.toParts(date)
  return keyOf(year, month, day)
}

/**
 * The day of `month` and `day` in the first of `years`, ascending, that has it, whose key is from `from` and before
 * `before`, and that `isWanted`. A day is made only once its key is in range and the years before it have failed:
 * making one is costly, and the searches run this for every day and month the digits agree with.
 */
const firstDayIn = (
  years: ReadonlyArray<number>,
  month: number,
  day: number,
  from: number,
  before: number,
  isWanted: (date: Day.Day) => boolean,
): Opt.Option<Day.Day> => {
  for (const year of years) {
    const key = keyOf(year, month, day)
    if (key >= before) return Opt.none()
    if (key >= from) {
      const maybeDate = Opt.filter(dayOf(year, month, day), isWanted)
      if (Opt.isSome(maybeDate)) return maybeDate
    }
  }
  return Opt.none()
}

/** The years a day with no year is looked for in, from today's: February 29 may be up to eight years away. */
const nextYears = (today: Day.Day) => Arr.makeBy(9, (offset) => Day.toParts(today).year + offset)

const always = () => true

/** A day with no year: the next one on or after today. */
const nextDayOf = (month: number, day: number, today: Day.Day): Opt.Option<Day.Day> =>
  firstDayIn(nextYears(today), month, day, keyOfDay(today), Infinity, always)

// A day with no month either is the next such day on or after today; the 30th may be two months away, past February.
const nextDayOfMonth = (day: number, today: Day.Day): Opt.Option<Day.Day> => {
  const { year, month } = Day.toParts(today)
  return Arr.findFirst(
    Arr.getSomes(
      Arr.makeBy(
        3,
        (offset) => dayOf(year + Math.floor((month - 1 + offset) / 12), (month - 1 + offset) % 12 + 1, day),
      ),
    ),
    (date) => isOnOrAfter(date, today),
  )
}

// A month with no day is its nearest day on or after today: today, in this month, or else the 1st of its next.
const nearestDayIn = (month: number, today: Day.Day): Opt.Option<Day.Day> => {
  const parts = Day.toParts(today)
  return month === parts.month ? Opt.some(today) : dayOf(parts.year + (month < parts.month ? 1 : 0), month, 1)
}

/**
 * The part one or two digits typed alone name: of the day and the month, the one the order writes first, as a date
 * is copied from a label. The month, where the year is not last: with no year, it is typed before the day.
 */
const aloneIn = (order: DateOrder): 'day' | 'month' =>
  fieldsIn[order].indexOf('day') < fieldsIn[order].indexOf('month') ? 'day' : 'month'

/** The day `value` names typed alone as `field`. */
const dayAlone = (field: 'day' | 'month', value: number, today: Day.Day): Opt.Option<Day.Day> =>
  field === 'day' ? nextDayOfMonth(value, today) : nearestDayIn(value, today)

/** The most a value of `field` typed alone can be. */
const mostOf = (field: 'day' | 'month') => field === 'day' ? 31 : 12

// Of two days as near, the later comes first: an expiration is more often ahead than behind.
const nearestFirst = (today: Day.Day): Order.Order<Day.Day> =>
  Order.combine(
    Order.mapInput(Order.Number, (date: Day.Day) => Math.abs(Day.daysBetween(today, date))),
    Order.flip(Day.Order),
  )

/** The digits cut into the fields, each as long as given, in the order they are typed in. */
const fieldsOf = (digits: string, order: DateOrder, lengths: Readonly<Record<Field, number>>) => {
  const fields: Record<Field, string> = { day: '', month: '', year: '' }
  let from = 0
  for (const field of fieldsIn[order]) {
    fields[field] = digits.slice(from, from + lengths[field])
    from += lengths[field]
  }
  return fields
}

/** A part of a day digits are typed towards: the digits typed in it, and how many it takes, none if not typed. */
export type Part = Readonly<{ typed: string; length: number }>

/** A day, and how the digits typed fall in its parts. */
export type Reading = Readonly<{ date: Day.Day; parts: Readonly<Record<Field, Part>> }>

/** Each part typed whole. */
const wholeParts = (fields: Readonly<Record<Field, string>>): Readonly<Record<Field, Part>> => ({
  day: { typed: fields.day, length: fields.day.length },
  month: { typed: fields.month, length: fields.month.length },
  year: { typed: fields.year, length: fields.year.length },
})

const none: Part = { typed: '', length: 0 }

/** `part` in `field`, and no other part. */
const onlyPart = (field: Field, part: Part): Readonly<Record<Field, Part>> => ({
  day: none,
  month: none,
  year: none,
  [field]: part,
})

const readingsOf = (digits: string, today: Day.Day, order: DateOrder): ReadonlyArray<Reading> => [
  ...(digits.length === 1 || digits.length === 2
    ? Opt.toArray(dayAlone(aloneIn(order), Number(digits), today)).map((date) => ({
      date,
      parts: onlyPart(aloneIn(order), { typed: digits, length: digits.length }),
    }))
    : []),
  ...[1, 2].flatMap((dayLength) =>
    [1, 2].flatMap((monthLength) => {
      const yearLength = digits.length - dayLength - monthLength
      if (yearLength < 0) return []
      const fields = fieldsOf(digits, order, { day: dayLength, month: monthLength, year: yearLength })
      const { day, month, year } = fields
      const maybeDate = (() => {
        switch (yearLength) {
          case 0:
            return nextDayOf(Number(month), Number(day), today)
          case 2:
            return dayOf(yearOf(year, windowStart(today)), Number(month), Number(day))
          default:
            return Opt.none()
        }
      })()
      return Opt.toArray(maybeDate).map((date) => ({ date, parts: wholeParts(fields) }))
    })
  ),
]

/**
 * The digits that name `date` alone in `order`, from a today whose window holds its year (`yearOf`): a date's
 * longest form, a day, a month and a year of two digits each (`DDMMYY` in `DMY`). Six digits name one day at most
 * (see `datesOf`).
 */
export const digitsOf = (date: Day.Day, order: DateOrder): string => {
  const { year, month, day } = Day.toParts(date)
  const fields: Readonly<Record<Field, string>> = {
    day: String(day).padStart(2, '0'),
    month: String(month).padStart(2, '0'),
    year: String(year % 100).padStart(2, '0'),
  }
  return fieldsIn[order].map((field) => fields[field]).join('')
}

/**
 * The days that `digits`, typed with no separators in `order`, can name: one or two digits alone, or a day and a
 * month of one or two digits each, and no year or two digits (in `today`'s window, `yearOf`), the year last or
 * first as `order` says. Digits alone are the part `order` writes first of the day and the month: a day in `DMY`,
 * the next such day on or after `today`; a month in `MDY` and `YMD`, its nearest day on or after `today` (today in
 * this month, else the 1st). With no year, a day and a month are the next such day on or after `today`. They come
 * the nearest to `today` first, without repeats. A string that is not only digits names none.
 *
 * They are two at most: of the four ways to cut a day and a month, only those that leave the year 0 or 2 digits
 * read, and for a given count of digits, that is two of them at most. Digits alone add one only to one or two
 * digits, which a day and a month can cut in one way only.
 */
export const datesOf = (digits: string, today: Day.Day, order: DateOrder): ReadonlyArray<Day.Day> =>
  /^\d*$/.test(digits)
    ? Arr.dedupe(Arr.sort(readingsOf(digits, today, order).map(({ date }) => date), nearestFirst(today)))
    : []

/**
 * How `digits` name `date` in `order`, as `datesOf` reads them: the digits of each part, typed whole, none for a part
 * not typed. `None` when they do not name it.
 */
export const readingOf = (
  digits: string,
  date: Day.Day,
  today: Day.Day,
  order: DateOrder,
): Opt.Option<Readonly<Record<Field, Part>>> =>
  /^\d*$/.test(digits)
    ? Opt.map(
      Arr.findFirst(readingsOf(digits, today, order), (reading) => reading.date === date),
      ({ parts }) => parts,
    )
    : Opt.none()

/** `value` written in `length` digits, or `None` when it needs more. A field of one digit is never `0`. */
const written = (value: number, length: number): Opt.Option<string> =>
  value > 0 && String(value).length <= length ? Opt.some(String(value).padStart(length, '0')) : Opt.none()

/** Whether `text`, as a field from `from` on, agrees with what is typed there: nothing is, past the end. */
const agrees = (digits: string, from: number) => (text: string) =>
  text.split('').every((digit, at) => (digits[from + at] ?? digit) === digit)

/** The years of the window from `start` whose two digits begin with `typed`, the latest first. */
const yearsBegunBy = (typed: string, start: number): Arr.NonEmptyReadonlyArray<number> =>
  typed.length >= 2
    ? [yearOf(typed, start)]
    : typed.length === 1
    ? Arr.makeBy(10, (rest) => yearOf(typed + rest, start)).sort((one, other) => other - one)
    : Arr.makeBy(100, (back) => start + 99 - back)

/** The values from 1 to `count` that agree, written in a field of `length` digits from `from` on. */
const valuesAgreeing = (count: number, length: number, digits: string, from: number): ReadonlyArray<number> =>
  Arr.makeBy(count, (index) => index + 1).filter((value) => Opt.exists(written(value, length), agrees(digits, from)))

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

// For each way to cut the digits and each day and month they agree with, only the latest year of the window is tried,
// as a later day is allowed wherever an earlier one is; February 29 takes the latest leap year. Lazy, as the first
// allowed day ends the search.
function* completions(digits: string, today: Day.Day, order: DateOrder): Generator<Day.Day> {
  const start = windowStart(today)
  const alone = aloneIn(order)
  for (const length of [1, 2].filter((length) => length >= digits.length)) {
    for (const value of valuesAgreeing(mostOf(alone), length, digits, 0)) {
      yield* Opt.toArray(dayAlone(alone, value, today))
    }
  }
  for (const dayLength of [1, 2]) {
    for (const monthLength of [1, 2]) {
      for (const yearLength of [0, 2].filter((length) => dayLength + monthLength + length >= digits.length)) {
        const lengths: Readonly<Record<Field, number>> = { day: dayLength, month: monthLength, year: yearLength }
        const fields = fieldsIn[order]
        const from = (field: Field) =>
          fields.slice(0, fields.indexOf(field)).reduce((sum, before) => sum + lengths[before], 0)
        const typedYear = digits.slice(from('year'), from('year') + yearLength)
        const latestYear = typedYear === '' ? start + 99 : Arr.headNonEmpty(yearsBegunBy(typedYear, start))
        for (const month of valuesAgreeing(12, monthLength, digits, from('month'))) {
          for (const day of valuesAgreeing(31, dayLength, digits, from('day'))) {
            yield* Opt.toArray(
              yearLength === 0
                ? nextDayOf(month, day, today)
                : Opt.flatMap(
                  month === 2 && day === 29
                    ? Arr.findFirst(yearsBegunBy(typedYear, start), isLeap)
                    : Opt.some(latestYear),
                  (year) => dayOf(year, month, day),
                ),
            )
          }
        }
      }
    }
  }
}

/** Which readings a search wants: by how the digits fall in their parts, then by their day. */
type Wanted = Readonly<{ parts: (parts: Reading['parts']) => boolean; date: (date: Day.Day) => boolean }>

/**
 * The earliest day on or after `today` whose reading is wanted, for each way to cut `digits` and more digits typed
 * after them, up to `MAX_DIGITS`, and each day and month they agree with; the first found of two on the same day. A
 * cut whose parts are not wanted is skipped, and a day no earlier than the one kept is never made.
 */
const earliestAhead = (digits: string, today: Day.Day, order: DateOrder, isWanted: Wanted): Opt.Option<Reading> => {
  if (!/^\d*$/.test(digits) || digits.length >= MAX_DIGITS) return Opt.none()
  let kept: Opt.Option<Reading> = Opt.none()
  let keptKey = Infinity
  const keep = (date: Day.Day, parts: Reading['parts']) => {
    if (keyOfDay(date) < keptKey && isWanted.parts(parts) && isWanted.date(date)) {
      kept = Opt.some({ date, parts })
      keptKey = keyOfDay(date)
    }
  }
  const start = windowStart(today)
  const thisYear = Day.toParts(today).year
  const todayKey = keyOfDay(today)
  const yearsWithNone = nextYears(today)
  const alone = aloneIn(order)
  for (const length of [1, 2].filter((length) => length > digits.length)) {
    const parts = onlyPart(alone, { typed: digits, length })
    for (const value of valuesAgreeing(mostOf(alone), length, digits, 0)) {
      for (const date of Opt.toArray(dayAlone(alone, value, today))) keep(date, parts)
    }
  }
  for (const dayLength of [1, 2]) {
    for (const monthLength of [1, 2]) {
      for (const yearLength of [0, 2].filter((length) => dayLength + monthLength + length > digits.length)) {
        const lengths: Readonly<Record<Field, number>> = { day: dayLength, month: monthLength, year: yearLength }
        const fields = fieldsIn[order]
        const from = (field: Field) =>
          fields.slice(0, fields.indexOf(field)).reduce((sum, before) => sum + lengths[before], 0)
        const part = (field: Field): Part => ({
          typed: digits.slice(from(field), from(field) + lengths[field]),
          length: lengths[field],
        })
        const parts = { day: part('day'), month: part('month'), year: part('year') }
        if (!isWanted.parts(parts)) continue
        // With no year, the next day on or after today, wanted or not, as `datesOf` reads it.
        const [years, isWantedIn] = yearLength === 0
          ? [yearsWithNone, always]
          : [Arr.reverse(yearsBegunBy(parts.year.typed, start)).filter((year) => year >= thisYear), isWanted.date]
        const days = valuesAgreeing(31, dayLength, digits, from('day'))
        for (const month of valuesAgreeing(12, monthLength, digits, from('month'))) {
          for (const day of days) {
            for (const date of Opt.toArray(firstDayIn(years, month, day, todayKey, keptKey, isWantedIn))) {
              keep(date, parts)
            }
          }
        }
      }
    }
  }
  return kept
}

/**
 * The nearest day on or after `today` among those `isAllowed` that `digits` and more digits typed after them, up to
 * `MAX_DIGITS`, would name (see `datesOf`), and how the digits typed fall in its parts: `344`, typed day first, is
 * April 3, 2040, from 2026. `None` when no day ahead can be reached.
 */
export const nearestCompletion = (
  digits: string,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): Opt.Option<Reading> => earliestAhead(digits, today, order, { parts: () => true, date: isAllowed })

/**
 * The nearest day on or after `today`, `isAllowed` and other than `date`, that more digits typed after `digits` would
 * name, as `nearestCompletion` reads them, and how the digits typed fall in its parts. Two readings are left out:
 * one where the digits typed fall as in a reading they name already (the same digits, each part typed as long), as
 * it is that day with other parts inferred; and one whose year is begun, as a year is offered only typed whole.
 * Typed day first from December 3, 2026, `1` names January 1 and begins December 10, `10` names December 10 and
 * begins January 1 (`1/0▒`), and `4` begins none: January 4 is `4` with another month inferred. `None` when there is
 * no such day.
 */
export const nearestBegun = (
  digits: string,
  date: Day.Day,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): Opt.Option<Reading> => {
  const named = /^\d*$/.test(digits) ? readingsOf(digits, today, order) : []
  const fallsAsNamed = (parts: Reading['parts']) =>
    named.some((reading) =>
      fieldsIn[order].every((field) =>
        parts[field].typed === reading.parts[field].typed
        && (parts[field].typed === '' || parts[field].length === reading.parts[field].length)
      )
    )
  const isYearBegun = ({ year }: Reading['parts']) => year.typed !== '' && year.typed.length < year.length
  return earliestAhead(digits, today, order, {
    parts: (parts) => !isYearBegun(parts) && !fallsAsNamed(parts),
    date: (other) => other !== date && isAllowed(other),
  })
}

/**
 * Whether `digits`, or some more digits typed after them, up to `MAX_DIGITS`, name a day that `isAllowed` (see
 * `datesOf`). `isAllowed` must allow every day after one it allows.
 */
export const canComplete = (
  digits: string,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): boolean => /^\d*$/.test(digits) && Iterable.some(completions(digits, today, order), isAllowed)
