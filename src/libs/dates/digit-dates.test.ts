import { describe, expect, test } from 'bun:test'
import * as Arr from 'effect/Array'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as Order from 'effect/Order'
import * as Schema from 'effect/Schema'
import * as fc from 'fast-check'
import { assertProperty } from '#libs/testing/update.test_support.ts'
import { arbitrary as order } from './date-order.test_arbitrary.ts'
import type { DateOrder, Field } from './date-order.ts'
import { fieldsIn } from './date-order.ts'
import { arbitrary as anyDay } from './day.test_arbitrary.ts'
import * as Day from './day.ts'
import {
  canComplete,
  datesOf,
  digitsOf,
  MAX_DIGITS,
  nearestBegun,
  nearestCompletion,
  type Part,
  readingOf,
} from './digit-dates.ts'

const digits = fc.string({ unit: fc.constantFrom(...'0123456789'), maxLength: MAX_DIGITS })

const isOnOrAfter = Order.isGreaterThanOrEqualTo(Day.Order)

/** The day `months` months before `date`'s, if that month has it. */
const monthsBefore = (date: Day.Day, months: number) => {
  const { year, month, day } = Day.toParts(date)
  const index = year * 12 + month - 1 - months
  return Day.make({ year: Math.floor(index / 12), month: index % 12 + 1, day })
}

/** Whether `year` is in `today`'s window: from 50 years before today's year to 49 after. */
const isInWindow = (year: number, today: Day.Day) =>
  year >= Day.toParts(today).year - 50 && year <= Day.toParts(today).year + 49

/** The part one or two digits typed alone name: of the day and the month, the one the order writes first. */
const aloneIn = (order: DateOrder): Field => fieldsIn[order].find((field) => field !== 'year') ?? 'day'

/**
 * Every way `date` can be typed in `order`: alone, the day in `DMY` and the month in the others, with or without a
 * leading zero, or the day and the month so, then no year or the two last digits of one in today's window, the year
 * where the order puts it.
 */
const spellings = (date: Day.Day, today: Day.Day, order: DateOrder): ReadonlyArray<string> => {
  const { year, month, day } = Day.toParts(date)
  const both = (n: number) => Arr.dedupe([String(n), String(n).padStart(2, '0')])
  const years: Array<string> = []
  if (isInWindow(year, today)) years.push(String(year % 100).padStart(2, '0'))
  // With no year, only the next such day is meant: none in the eight years before is on or after today.
  const earlierYears = Arr.getSomes(Arr.makeBy(8, (back) => monthsBefore(date, 12 * (back + 1))))
  if (isOnOrAfter(date, today) && earlierYears.every((before) => !isOnOrAfter(before, today))) years.push('')
  // A day alone is only the next such day: none in the two months before is on or after today.
  const earlier = Arr.getSomes(Arr.makeBy(2, (back) => monthsBefore(date, back + 1)))
  const isNextDay = isOnOrAfter(date, today) && earlier.every((before) => !isOnOrAfter(before, today))
  // A month alone is only its earliest day on or after today: the day before is not, nor the month a year before.
  const firstOfMonth = Day.makeUnsafe({ year, month, day: 1 })
  const isNearestOfMonth = isOnOrAfter(date, today)
    && (day === 1 || !isOnOrAfter(Day.addDays(date, -1), today))
    && Opt.exists(monthsBefore(firstOfMonth, 11), (after) => isOnOrAfter(today, after))
  const alone = aloneIn(order) === 'day'
    ? (isNextDay ? both(day) : [])
    : (isNearestOfMonth ? both(month) : [])
  return [
    ...alone,
    ...both(day).flatMap((d) =>
      both(month).flatMap((m) =>
        years.map((y) => order === 'DMY' ? d + m + y : order === 'MDY' ? m + d + y : y + m + d)
      )
    ),
  ]
}

/** Every string of digits from one to `length` long. */
const more = (length: number): ReadonlyArray<string> =>
  length === 0 ? [] : [...'0123456789'].flatMap((digit) => [digit, ...more(length - 1).map((rest) => digit + rest)])

/** How far `date` is from `today`, either way, in days. */
const distanceFrom = (today: Day.Day) => (date: Day.Day) => Math.abs(Day.daysBetween(today, date))

/** Days on or after `from`: what an `isAllowed` of the module takes, every later day allowed. */
const onOrAfter = (from: Day.Day) => (date: Day.Day) => isOnOrAfter(date, from)

/** The parts of a reading, each typed whole. */
const whole = (fields: Readonly<Record<'day' | 'month' | 'year', string>>): Readonly<Record<Field, Part>> => ({
  day: { typed: fields.day, length: fields.day.length },
  month: { typed: fields.month, length: fields.month.length },
  year: { typed: fields.year, length: fields.year.length },
})

const sameDays = (a: ReadonlyArray<Day.Day>, b: ReadonlyArray<Day.Day>) => expect(a).toEqual(b)

const day = Schema.decodeSync(Day.Schema)

const today = day('2026-10-24')

describe('datesOf', () => {
  test('names only days that the digits spell in the order', () => {
    assertProperty(
      [digits, anyDay, order],
      (typed, today, order) =>
        datesOf(typed, today, order).every((date) => Arr.contains(spellings(date, today, order), typed)),
    )
  })

  test('names every day from each way it can be typed in the order', () => {
    assertProperty(
      [anyDay, anyDay, order],
      (date, now, order) =>
        spellings(date, now, order).every((typed) => datesOf(typed, now, order).some((named) => named === date)),
    )
  })

  test('names a day with no year on the next such day, today included', () => {
    const offsets = fc.integer({ min: 0, max: 364 })
    assertProperty([anyDay, offsets, order], (now, offset, order) => {
      const date = Day.addDays(now, offset)
      const { month, day } = Day.toParts(date)
      const [d, m] = [String(day).padStart(2, '0'), String(month).padStart(2, '0')]
      const typed = order === 'DMY' ? d + m : m + d
      return datesOf(typed, now, order).some((named) => named === date)
    })
  })

  test('names a day alone, day first, on the next such day, today included', () => {
    const offsets = fc.integer({ min: 0, max: 27 })
    assertProperty([anyDay, offsets], (now, offset) => {
      const date = Day.addDays(now, offset)
      const typed = String(Day.toParts(date).day)
      return datesOf(typed, now, 'DMY').some((named) => named === date)
    })
  })

  // A date is copied from a label as written: `12` on a label in month and day is December.
  test('names a month alone, month first, on its nearest day: today in this month, else the 1st of its next', () => {
    const offsets = fc.integer({ min: 0, max: 11 })
    assertProperty([anyDay, offsets, fc.constantFrom<DateOrder>('MDY', 'YMD')], (now, offset, order) => {
      const { year, month } = Day.toParts(now)
      const date = offset === 0
        ? now
        : Day.makeUnsafe({
          year: year + Math.floor((month - 1 + offset) / 12),
          month: (month - 1 + offset) % 12 + 1,
          day: 1,
        })
      const typed = String(Day.toParts(date).month)
      return datesOf(typed, now, order).some((named) => named === date)
    })
  })

  test('sorts the days nearest to today first, the later of two as near, without repeats', () => {
    assertProperty([digits, anyDay, order], (typed, now, order) => {
      const dates = datesOf(typed, now, order)
      const distance = distanceFrom(now)
      return Arr.zip(dates, dates.slice(1)).every(([first, second]) =>
        distance(first) < distance(second)
        || (distance(first) === distance(second) && Order.isGreaterThan(Day.Order)(first, second))
      )
    })
  })

  // The view relies on it: two chips fit a row of the narrowest phone.
  test('names two days at most', () => {
    assertProperty([digits, anyDay, order], (typed, now, order) => datesOf(typed, now, order).length <= 2)
  })

  test('names nothing from what is not only digits', () => {
    assertProperty(
      [fc.string().filter((text) => /\D/.test(text)), anyDay, order],
      (text, now, order) => datesOf(text, now, order).length === 0,
    )
  })

  test('reads two digits of a year as one of today\'s window, from 50 years before its year to 49 after', () => {
    const sixDigits = fc.string({
      unit: fc.constantFrom(...'0123456789'),
      minLength: MAX_DIGITS,
      maxLength: MAX_DIGITS,
    })
    assertProperty(
      [sixDigits, anyDay, order],
      (typed, now, order) =>
        datesOf(typed, now, order).every((date) => {
          const { year } = Day.toParts(date)
          return isInWindow(year, now)
            && String(year % 100).padStart(2, '0') === typed.slice(order === 'YMD' ? 0 : 4).slice(0, 2)
        }),
    )
  })

  test('reads the examples of a year as a person would, the window sliding with today', () => {
    const now = day('2026-12-03')
    sameDays(datesOf('010127', now, 'DMY'), [day('2027-01-01')])
    sameDays(datesOf('010112', now, 'DMY'), [day('2012-01-01')])
    sameDays(datesOf('010176', now, 'DMY'), [day('1976-01-01')])
    sameDays(datesOf('010175', now, 'DMY'), [day('2075-01-01')])
    const late = day('2099-12-03')
    sameDays(datesOf('010201', late, 'DMY'), [day('2101-02-01')])
    sameDays(datesOf('010249', late, 'DMY'), [day('2049-02-01')])
    sameDays(datesOf('010248', late, 'DMY'), [day('2148-02-01')])
    sameDays(datesOf('1201', late, 'DMY'), [day('2100-01-12'), day('2101-02-01')])
    sameDays(datesOf('010201', late, 'YMD'), [day('2101-02-01')])
  })

  test('reads the examples as a person would, the day first', () => {
    sameDays(datesOf('1212', today, 'DMY'), [day('2026-12-12'), day('2012-02-01')])
    sameDays(datesOf('111', today, 'DMY'), [day('2026-11-01'), day('2027-01-11')])
    sameDays(datesOf('0503', today, 'DMY'), [day('2027-03-05')])
    sameDays(datesOf('21227', today, 'DMY'), [day('2027-02-21'), day('2027-12-02')])
    sameDays(datesOf('241026', today, 'DMY'), [day('2026-10-24')])
    sameDays(datesOf('2902', today, 'DMY'), [day('2028-02-29'), day('2002-09-02')])
    sameDays(datesOf('31', today, 'DMY'), [day('2026-10-31'), day('2027-01-03')])
    sameDays(datesOf('24', today, 'DMY'), [day('2026-10-24'), day('2027-04-02')])
    sameDays(datesOf('1', today, 'DMY'), [day('2026-11-01')])
    sameDays(datesOf('05', today, 'DMY'), [day('2026-11-05')])
    sameDays(datesOf('30', day('2027-01-31'), 'DMY'), [day('2027-03-30')])
    sameDays(datesOf('0', today, 'DMY'), [])
    sameDays(datesOf('4040', today, 'DMY'), [])
  })

  test('reads the examples as a person would, the month first', () => {
    sameDays(datesOf('1212', today, 'MDY'), [day('2026-12-12'), day('2012-01-02')])
    sameDays(datesOf('31', today, 'MDY'), [day('2027-03-01')])
    sameDays(datesOf('10', today, 'MDY'), [day('2026-10-24')])
    sameDays(datesOf('12', today, 'MDY'), [day('2026-12-01'), day('2027-01-02')])
    sameDays(datesOf('1', today, 'MDY'), [day('2027-01-01')])
    sameDays(datesOf('05', today, 'MDY'), [day('2027-05-01')])
    sameDays(datesOf('0', today, 'MDY'), [])
    sameDays(datesOf('13', today, 'MDY'), [day('2027-01-03')])
    sameDays(datesOf('111', today, 'MDY'), [day('2026-11-01'), day('2027-01-11')])
    sameDays(datesOf('0305', today, 'MDY'), [day('2027-03-05')])
    sameDays(datesOf('12227', today, 'MDY'), [day('2027-01-22'), day('2027-12-02')])
    sameDays(datesOf('102426', today, 'MDY'), [day('2026-10-24')])
    sameDays(datesOf('0229', today, 'MDY'), [day('2028-02-29')])
    sameDays(datesOf('4040', today, 'MDY'), [])
  })

  test('reads the examples as a person would, the year first', () => {
    sameDays(datesOf('1212', today, 'YMD'), [day('2026-12-12'), day('2012-01-02')])
    sameDays(datesOf('31', today, 'YMD'), [day('2027-03-01')])
    sameDays(datesOf('12', today, 'YMD'), [day('2026-12-01'), day('2027-01-02')])
    sameDays(datesOf('1', today, 'YMD'), [day('2027-01-01')])
    sameDays(datesOf('111', today, 'YMD'), [day('2026-11-01'), day('2027-01-11')])
    sameDays(datesOf('0305', today, 'YMD'), [day('2027-03-05')])
    sameDays(datesOf('27122', today, 'YMD'), [day('2027-01-22'), day('2027-12-02')])
    sameDays(datesOf('261024', today, 'YMD'), [day('2026-10-24')])
    sameDays(datesOf('2026102', today, 'YMD'), [])
    sameDays(datesOf('4040', today, 'YMD'), [])
  })
})

describe('readingOf', () => {
  test('cuts the digits, in the order, into the parts of each day they name, each typed whole, a day and a month or the first of them alone, and of no other day', () => {
    assertProperty([digits, anyDay, order, anyDay], (typed, today, order, other) => {
      const named = datesOf(typed, today, order)
      return named.every((date) =>
        Opt.exists(
          readingOf(typed, date, today, order),
          (parts) =>
            fieldsIn[order].map((field) => parts[field].typed).join('') === typed
            && fieldsIn[order].every((field) => parts[field].typed.length === parts[field].length)
            && (parts.day.typed !== '' && parts.month.typed !== ''
              || fieldsIn[order].every((field) => (parts[field].typed !== '') === (field === aloneIn(order)))),
        )
      ) && (named.includes(other) || Opt.isNone(readingOf(typed, other, today, order)))
    })
  })

  test('reads the examples as a person would', () => {
    const today = day('2026-12-03')
    expect(readingOf('34', day('2027-04-03'), today, 'DMY')).toEqual(
      Opt.some(whole({ day: '3', month: '4', year: '' })),
    )
    expect(readingOf('15', day('2026-12-15'), today, 'DMY')).toEqual(
      Opt.some(whole({ day: '15', month: '', year: '' })),
    )
    expect(readingOf('15', day('2027-05-01'), today, 'DMY')).toEqual(
      Opt.some(whole({ day: '1', month: '5', year: '' })),
    )
    expect(readingOf('1231', day('2026-12-31'), today, 'MDY')).toEqual(
      Opt.some(whole({ day: '31', month: '12', year: '' })),
    )
    expect(readingOf('12', day('2026-12-03'), today, 'MDY')).toEqual(
      Opt.some(whole({ day: '', month: '12', year: '' })),
    )
    expect(readingOf('1', day('2027-01-01'), today, 'YMD')).toEqual(
      Opt.some(whole({ day: '', month: '1', year: '' })),
    )
    expect(readingOf('15', day('2026-12-15'), today, 'MDY')).toEqual(Opt.none())
    expect(readingOf('270315', day('2027-03-15'), today, 'YMD')).toEqual(
      Opt.some(whole({ day: '15', month: '03', year: '27' })),
    )
  })
})

describe('nearestCompletion', () => {
  test('is the earliest day on or after today, allowed, that digits typed after those typed name', () => {
    const typed = fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: 3, maxLength: MAX_DIGITS })
    fc.assert(
      fc.property(typed, anyDay, anyDay, order, (typed, now, from, order) => {
        const allowed = (date: Day.Day) => isOnOrAfter(date, from)
        const reached = more(MAX_DIGITS - typed.length)
          .flatMap((after) => datesOf(typed + after, now, order))
          .filter((date) => isOnOrAfter(date, now) && allowed(date))
        const earliest = Arr.head(Arr.sort(reached, Day.Order))
        expect(Opt.map(nearestCompletion(typed, now, order, allowed), ({ date }) => date)).toEqual(earliest)
      }),
      { numRuns: 200 },
    )
  })

  test('cuts the digits typed into its parts, each typed no longer than it takes, as its day writes them', () => {
    assertProperty(
      [digits, anyDay, order],
      (typed, now, order) =>
        Opt.match(nearestCompletion(typed, now, order, () => true), {
          onNone: () => true,
          onSome: ({ date, parts }) => {
            const values = Day.toParts(date)
            return fieldsIn[order].map((field) => parts[field].typed).join('') === typed
              && fieldsIn[order].every((field) => {
                const { typed, length } = parts[field]
                const value = field === 'year' ? values.year % 100 : values[field]
                return typed.length <= length && String(value).padStart(length, '0').startsWith(typed)
              })
          },
        }),
    )
  })

  test('reads the examples as a person would, the day first', () => {
    const today = day('2026-12-03')
    const dateOf = (typed: string) => Opt.map(nearestCompletion(typed, today, 'DMY', () => true), ({ date }) => date)
    expect(dateOf('344')).toEqual(Opt.some(day('2040-04-03')))
    expect(dateOf('12124')).toEqual(Opt.some(day('2040-12-12')))
    expect(dateOf('06112')).toEqual(Opt.some(day('2027-11-06')))
    expect(dateOf('0')).toEqual(Opt.some(day('2026-12-03')))
    expect(dateOf('061126')).toEqual(Opt.none())
    expect(Opt.map(nearestCompletion('344', today, 'DMY', () => true), ({ parts }) => parts)).toEqual(Opt.some({
      day: { typed: '3', length: 1 },
      month: { typed: '4', length: 1 },
      year: { typed: '4', length: 2 },
    }))
  })

  test('reads the examples as a person would at the turn of a century', () => {
    const today = day('2099-12-03')
    const dateOf = (typed: string) => Opt.map(nearestCompletion(typed, today, 'DMY', () => true), ({ date }) => date)
    expect(dateOf('01020')).toEqual(Opt.some(day('2100-02-01')))
    expect(dateOf('344')).toEqual(Opt.some(day('2140-04-03')))
    expect(dateOf('01029')).toEqual(Opt.none())
  })

  test('reads the examples as a person would, the month first', () => {
    const today = day('2026-12-03')
    const dateOf = (typed: string, order: DateOrder) =>
      Opt.map(nearestCompletion(typed, today, order, () => true), ({ date }) => date)
    expect(dateOf('0', 'MDY')).toEqual(Opt.some(day('2027-01-01')))
    expect(dateOf('1', 'MDY')).toEqual(Opt.some(day('2026-12-03')))
    expect(dateOf('261', 'YMD')).toEqual(Opt.some(day('2026-12-03')))
    expect(dateOf('2612', 'YMD')).toEqual(Opt.some(day('2026-12-03')))
  })
})

describe('nearestBegun', () => {
  /** How the first `count` digits typed fall in `parts`, each part as long. */
  const typedIn = (parts: Readonly<Record<Field, Part>>, count: number, order: DateOrder) =>
    fieldsIn[order].reduce(
      ({ cut, left }, field) => ({
        cut: { ...cut, [field]: { typed: parts[field].typed.slice(0, left), length: parts[field].length } },
        left: left - Math.min(left, parts[field].typed.length),
      }),
      { cut: parts, left: count },
    ).cut

  /** Whether the digits typed fall in `parts` as in a day they name: the same digits, each part typed as long. */
  const fallsAsNamed = (typed: string, now: Day.Day, order: DateOrder) => (parts: Readonly<Record<Field, Part>>) =>
    datesOf(typed, now, order).some((date) =>
      Opt.exists(
        readingOf(typed, date, now, order),
        (named) =>
          fieldsIn[order].every((field) =>
            parts[field].typed === named[field].typed
            && (parts[field].typed === '' || parts[field].length === named[field].length)
          ),
      )
    )

  const isYearBegun = ({ year }: Readonly<Record<Field, Part>>) => year.typed !== '' && year.typed.length < year.length

  test('is the nearest day ahead, allowed and not the one given, that more digits name, unless the digits typed fall in it as in a day they name, or begin its year', () => {
    const typed = fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: 3, maxLength: MAX_DIGITS })
    fc.assert(
      fc.property(typed, anyDay, anyDay, anyDay, order, (typed, now, from, other, order) => {
        const allowed = onOrAfter(from)
        const given = Opt.getOrElse(Arr.head(datesOf(typed, now, order)), () => other)
        const reached = more(MAX_DIGITS - typed.length).flatMap((after) =>
          datesOf(typed + after, now, order).filter((date) => {
            const parts = typedIn(Opt.getOrThrow(readingOf(typed + after, date, now, order)), typed.length, order)
            return !fallsAsNamed(typed, now, order)(parts) && !isYearBegun(parts)
          })
        ).filter((date) => date !== given && isOnOrAfter(date, now) && allowed(date))
        expect(Opt.map(nearestBegun(typed, given, now, order, allowed), ({ date }) => date)).toEqual(
          Arr.head(Arr.sort(reached, Day.Order)),
        )
      }),
      { numRuns: 200 },
    )
  })

  test('cuts the digits typed into its parts as its day writes them, never as in a day they name, nor in a year begun', () => {
    assertProperty(
      [digits, anyDay, anyDay, order],
      (typed, now, other, order) =>
        Opt.match(nearestBegun(typed, other, now, order, () => true), {
          onNone: () => true,
          onSome: ({ date, parts }) => {
            const values = Day.toParts(date)
            return fieldsIn[order].map((field) => parts[field].typed).join('') === typed
              && fieldsIn[order].every((field) => {
                const { typed, length } = parts[field]
                const value = field === 'year' ? values.year % 100 : values[field]
                return typed.length <= length && String(value).padStart(length, '0').startsWith(typed)
              })
              && !fallsAsNamed(typed, now, order)(parts) && !isYearBegun(parts)
          },
        }),
    )
  })

  // On December 3, 2026, with no day before it allowed.
  test('reads the examples as a person would', () => {
    const today = day('2026-12-03')
    const allowed = onOrAfter(today)
    const begun = (typed: string, named: string, order: DateOrder) =>
      Opt.map(nearestBegun(typed, day(named), today, order, allowed), ({ date }) => date)
    const partsBegun = (typed: string, named: string, order: DateOrder) =>
      Opt.map(nearestBegun(typed, day(named), today, order, allowed), ({ parts }) => parts)
    expect(begun('1', '2027-01-01', 'DMY')).toEqual(Opt.some(day('2026-12-10')))
    expect(begun('3', '2026-12-03', 'DMY')).toEqual(Opt.some(day('2026-12-30')))
    expect(begun('4', '2026-12-04', 'DMY')).toEqual(Opt.none())
    expect(begun('10', '2026-12-10', 'DMY')).toEqual(Opt.some(day('2027-01-01')))
    expect(begun('121', '2027-01-12', 'DMY')).toEqual(Opt.some(day('2026-12-12')))
    expect(begun('1212', '2026-12-12', 'DMY')).toEqual(Opt.none())
    expect(begun('1', '2027-01-01', 'MDY')).toEqual(Opt.some(day('2026-12-03')))
    expect(begun('5', '2027-05-01', 'MDY')).toEqual(Opt.none())
    expect(begun('120', '2027-01-20', 'MDY')).toEqual(Opt.some(day('2026-12-03')))
    expect(begun('1203', '2026-12-03', 'MDY')).toEqual(Opt.none())
    expect(begun('10', '2027-10-01', 'MDY')).toEqual(Opt.some(day('2027-01-01')))
    expect(begun('51', '2027-05-01', 'MDY')).toEqual(Opt.some(day('2027-05-10')))
    expect(begun('1231', '2026-12-31', 'MDY')).toEqual(Opt.none())
    expect(begun('26', '2027-02-06', 'YMD')).toEqual(Opt.some(day('2026-12-03')))
    expect(begun('1203', '2026-12-03', 'YMD')).toEqual(Opt.none())
    const none = { typed: '', length: 0 }
    expect(partsBegun('10', '2026-12-10', 'DMY')).toEqual(
      Opt.some({ day: { typed: '1', length: 1 }, month: { typed: '0', length: 2 }, year: none }),
    )
    expect(partsBegun('1', '2027-01-01', 'MDY')).toEqual(
      Opt.some({ day: none, month: { typed: '1', length: 2 }, year: none }),
    )
    expect(partsBegun('120', '2027-01-20', 'MDY')).toEqual(
      Opt.some({ day: { typed: '0', length: 2 }, month: { typed: '12', length: 2 }, year: none }),
    )
    expect(partsBegun('26', '2027-02-06', 'YMD')).toEqual(
      Opt.some({ day: { typed: '', length: 1 }, month: { typed: '', length: 2 }, year: { typed: '26', length: 2 } }),
    )
  })
})

describe('canComplete', () => {
  /** Every string of digits up to `length` long. */
  const allDigits = (length: number): ReadonlyArray<string> =>
    length === 0 ? [''] : ['', ...allDigits(length - 1).flatMap((rest) => [...'0123456789'].map((d) => d + rest))]

  test('holds for every beginning of a way to type an allowed day', () => {
    assertProperty([anyDay, anyDay, anyDay, order], (date, now, from, order) =>
      !onOrAfter(from)(date)
      || spellings(date, now, order).every((typed) =>
        Arr.makeBy(typed.length + 1, (length) => typed.slice(0, length)).every((start) =>
          canComplete(start, now, order, onOrAfter(from))
        )
      ))
  })

  test('holds from five digits on only when some digits typed after them name an allowed day', () => {
    const typed = fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: 5, maxLength: MAX_DIGITS })
    assertProperty(
      [typed, anyDay, anyDay, order],
      (typed, now, from, order) =>
        canComplete(typed, now, order, onOrAfter(from))
          === allDigits(MAX_DIGITS - typed.length).some((more) =>
            datesOf(typed + more, now, order).some(onOrAfter(from))
          ),
    )
  })

  // `nearestCompletion` reads every count of digits, where trying every digit after them is too slow below five.
  test('holds, where no day before today is allowed, exactly when the digits name an allowed day or more digits would', () => {
    assertProperty(
      [digits, anyDay, fc.nat({ max: 20_000 }), order],
      (typed, now, after, order) => {
        const allowed = onOrAfter(Day.addDays(now, after))
        return canComplete(typed, now, order, allowed)
          === (datesOf(typed, now, order).some(allowed) || Opt.isSome(nearestCompletion(typed, now, order, allowed)))
      },
    )
  })

  test('holds whenever the digits name an allowed day', () => {
    assertProperty(
      [digits, anyDay, anyDay, order],
      (typed, now, from, order) =>
        !datesOf(typed, now, order).some(onOrAfter(from)) || canComplete(typed, now, order, onOrAfter(from)),
    )
  })

  test('reads the examples as a person would, the day first', () => {
    const allowed = onOrAfter(today)
    expect(canComplete('', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('0', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('24102', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('241026', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('29022', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('290228', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('29022', today, 'DMY', onOrAfter(day('2030-01-01')))).toBe(false)
    expect(canComplete('290228', today, 'DMY', onOrAfter(day('2030-01-01')))).toBe(false)
    expect(canComplete('00', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('4040', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('24101', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('231026', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('2410262', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('2a', today, 'DMY', allowed)).toBe(false)
  })

  test('reads the examples as a person would, the month first', () => {
    const allowed = onOrAfter(today)
    expect(canComplete('0', today, 'MDY', allowed)).toBe(true)
    expect(canComplete('00', today, 'MDY', allowed)).toBe(false)
    expect(canComplete('12', today, 'MDY', onOrAfter(day('2027-10-01')))).toBe(true)
    expect(canComplete('10', today, 'YMD', allowed)).toBe(true)
    expect(canComplete('4040', today, 'YMD', allowed)).toBe(true)
    expect(canComplete('4000', today, 'YMD', allowed)).toBe(false)
  })

  test('reads the examples as a person would at the turn of a century', () => {
    const today = day('2099-12-03')
    const allowed = onOrAfter(today)
    expect(canComplete('0102', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('01020', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('010201', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('01029', today, 'DMY', allowed)).toBe(false)
    expect(canComplete('290248', today, 'DMY', allowed)).toBe(true)
    expect(canComplete('290249', today, 'DMY', allowed)).toBe(false)
  })
})

describe('digitsOf', () => {
  test('names its day alone, in every order, from any today whose window holds its year', () => {
    const inWindow = fc.tuple(anyDay, anyDay).filter(([date, now]) => isInWindow(Day.toParts(date).year, now))
    assertProperty(
      [inWindow, order],
      ([date, now], order) =>
        Equal.equals(datesOf(digitsOf(date, order), now, order), [date])
        && digitsOf(date, order).length === MAX_DIGITS,
    )
  })

  test('writes the day, the month and the year where the order puts them', () => {
    expect(digitsOf(day('2027-03-05'), 'DMY')).toBe('050327')
    expect(digitsOf(day('2027-03-05'), 'MDY')).toBe('030527')
    expect(digitsOf(day('2027-03-05'), 'YMD')).toBe('270305')
    expect(digitsOf(day('2101-02-01'), 'DMY')).toBe('010201')
  })
})
