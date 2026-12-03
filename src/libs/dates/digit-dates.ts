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

// A day with no year is the next one on or after today; February 29 may be up to eight years away.
const nextDayOf = (month: number, day: number, today: Day.Day): Opt.Option<Day.Day> =>
  Arr.findFirst(
    Arr.getSomes(Arr.makeBy(9, (offset) => dayOf(Day.toParts(today).year + offset, month, day))),
    (date) => isOnOrAfter(date, today),
  )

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

const readingsOf = (digits: string, today: Day.Day, order: DateOrder): ReadonlyArray<Reading> => [
  ...(digits.length === 1 || digits.length === 2
    ? Opt.toArray(nextDayOfMonth(Number(digits), today)).map((date) => ({
      date,
      parts: wholeParts({ day: digits, month: '', year: '' }),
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
 * The days that `digits`, typed with no separators in `order`, can name: a day of one or two digits alone, or a
 * day and a month of one or two digits each, and no year or two digits (in `today`'s window, `yearOf`), the year
 * last or first as `order` says. With no month or no year, the day is the next one on or after `today`. They come
 * the nearest to `today` first, without repeats. A string that is not only digits names none.
 *
 * They are two at most: of the four ways to cut a day and a month, only those that leave the year 0 or 2 digits
 * read, and for a given count of digits, that is two of them at most. A day alone adds one only to one or two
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
  for (const length of [1, 2].filter((length) => length >= digits.length)) {
    for (const day of valuesAgreeing(31, length, digits, 0)) yield* Opt.toArray(nextDayOfMonth(day, today))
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
): Opt.Option<Reading> => {
  if (!/^\d*$/.test(digits) || digits.length >= MAX_DIGITS) return Opt.none()
  const found: Array<Reading> = []
  const none: Part = { typed: '', length: 0 }
  const start = windowStart(today)
  const thisYear = Day.toParts(today).year
  if (digits.length === 1) {
    for (const day of valuesAgreeing(31, 2, digits, 0)) {
      for (const date of Opt.toArray(nextDayOfMonth(day, today))) {
        found.push({ date, parts: { day: { typed: digits, length: 2 }, month: none, year: none } })
      }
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
        const years = Arr.reverse(yearsBegunBy(parts.year.typed, start)).filter((year) => year >= thisYear)
        for (const month of valuesAgreeing(12, monthLength, digits, from('month'))) {
          for (const day of valuesAgreeing(31, dayLength, digits, from('day'))) {
            const maybeDate = yearLength === 0
              ? nextDayOf(month, day, today)
              : Arr.findFirst(
                Arr.getSomes(years.map((year) => dayOf(year, month, day))),
                (date) => isOnOrAfter(date, today) && isAllowed(date),
              )
            for (const date of Opt.toArray(maybeDate)) found.push({ date, parts })
          }
        }
      }
    }
  }
  return Arr.head(
    Arr.sort(
      found.filter(({ date }) => isAllowed(date)),
      Order.mapInput(Day.Order, (completion: Reading) => completion.date),
    ),
  )
}

/**
 * The nearest day `isAllowed`, other than `date`, that `digits` begin where they name `date` (see `readingOf`) and the
 * part they end in is a day or a month of one digit: the same cut, that part made two digits beginning with its own.
 * Parts not typed are inferred as `datesOf` infers them. Typed day first from December 3, 2026, `1` names January 1
 * and begins December 10, and `121` names January 12 and begins December 12. `None` when there is no such day.
 */
export const nearestBegun = (
  digits: string,
  date: Day.Day,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): Opt.Option<Reading> =>
  Opt.flatMap(readingOf(digits, date, today, order), (parts) => {
    const maybeLast = Arr.findLast(fieldsIn[order], (field) => parts[field].typed !== '')
    if (Opt.isNone(maybeLast) || maybeLast.value === 'year' || parts[maybeLast.value].length !== 1) return Opt.none()
    const last = maybeLast.value
    const begun = { ...parts, [last]: { typed: parts[last].typed, length: 2 } }
    const values = Arr.makeBy(10, (at) => Number(parts[last].typed) * 10 + at)
      .filter((value) => value <= (last === 'day' ? 31 : 12))
    const dateWith = (value: number) => {
      const day = last === 'day' ? value : Number(parts.day.typed)
      const month = last === 'month' ? value : Number(parts.month.typed)
      return parts.month.typed === ''
        ? nextDayOfMonth(day, today)
        : parts.year.typed === ''
        ? nextDayOf(month, day, today)
        : dayOf(yearOf(parts.year.typed, windowStart(today)), month, day)
    }
    return Opt.map(
      Arr.findFirst(
        Arr.sort(Arr.getSomes(values.map(dateWith)), nearestFirst(today)),
        (other) => other !== date && isAllowed(other),
      ),
      (other) => ({ date: other, parts: begun }),
    )
  })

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
