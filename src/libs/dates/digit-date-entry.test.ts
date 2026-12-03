import { describe, expect, test } from 'bun:test'
import * as Arr from 'effect/Array'
import * as Equal from 'effect/Equal'
import * as Opt from 'effect/Option'
import * as Order from 'effect/Order'
import * as Schema from 'effect/Schema'
import * as fc from 'fast-check'
import { assertProperty } from '#libs/testing/update.test_support.ts'
import { arbitrary as order } from './date-order.test_arbitrary.ts'
import { type DateOrder, fieldsIn } from './date-order.ts'
import { arbitrary as anyDay } from './day.test_arbitrary.ts'
import * as Day from './day.ts'
import { digit, digits } from './digit-date-entry.test_arbitrary.ts'
import {
  choose,
  clear,
  type Entry,
  empty,
  eraseDigit,
  named,
  offered,
  readingsOf,
  typeDigit,
} from './digit-date-entry.ts'
import { datesOf, MAX_DIGITS, nearestBegun, nearestCompletion, readingOf } from './digit-dates.ts'

const always = () => true

const day = Schema.decodeSync(Day.Schema)

/** Days on or after `from`: what an `isAllowed` of the module takes, every later day allowed. */
const onOrAfter = (from: Day.Day) => (date: Day.Day) => Order.isGreaterThanOrEqualTo(Day.Order)(date, from)

/** An entry whose day picked is at times one it offers from `today` in `order`, at times another, or none. */
const entry: fc.Arbitrary<Readonly<{ entry: Entry; today: Day.Day; order: DateOrder }>> = fc.tuple(
  digits,
  anyDay,
  order,
  fc.constantFrom('offered', 'other', 'none'),
  fc.nat(),
  anyDay,
).map((
  [digits, today, order, picked, index, other],
) => {
  const days = readingsOf(offered({ ...empty, digits }, today, order, always)).map(({ date }) => date)
  const maybeChosenDate = picked === 'offered' && days.length > 0
    ? Opt.fromNullishOr(days[index % days.length])
    : picked === 'other'
    ? Opt.some(other)
    : Opt.none()
  return { entry: { digits, maybeChosenDate }, today, order }
})

describe('the keys', () => {
  test('a digit is typed after the others, the day picked forgotten, until a date\'s longest is typed', () => {
    assertProperty([entry, digit], ({ entry }, typed) =>
      Equal.equals(
        typeDigit(typed)(entry),
        entry.digits.length < MAX_DIGITS
          ? Opt.some({ digits: entry.digits + typed, maybeChosenDate: Opt.none() })
          : Opt.none(),
      ))
  })

  test('the backspace erases the last digit, the day picked forgotten, and does nothing with no digits', () => {
    assertProperty([entry], ({ entry }) =>
      Equal.equals(
        eraseDigit(entry),
        entry.digits === '' ? Opt.none() : Opt.some({ digits: entry.digits.slice(0, -1), maybeChosenDate: Opt.none() }),
      ))
  })

  test('the clear key erases every digit and the day picked, and does nothing with no digits', () => {
    assertProperty(
      [entry],
      ({ entry }) => Equal.equals(clear(entry), entry.digits === '' ? Opt.none() : Opt.some(empty)),
    )
  })
})

describe('the days', () => {
  /** The days offered, in the order shown. */
  const daysOf = (entry: Entry, today: Day.Day, order: DateOrder, isAllowed: (date: Day.Day) => boolean) =>
    readingsOf(offered(entry, today, order, isAllowed)).map(({ date }) => date)

  test('offered are two days only where the digits read as a day and a month either way, with no year; else the nearest they name, named, then the nearest other day more digits would name, cut another way; or, naming none, the nearest ahead more digits would, named', () => {
    assertProperty([entry, anyDay], ({ entry, today, order }, bound) => {
      const isAllowed = (date: Day.Day) => Order.isGreaterThanOrEqualTo(Day.Order)(date, bound)
      const names = datesOf(entry.digits, today, order).filter(isAllowed)
      const hasNoYear = (date: Day.Day) =>
        Opt.exists(readingOf(entry.digits, date, today, order), ({ year }) => year.typed === '')
      const { _tag } = offered(entry, today, order, isAllowed)
      const days = daysOf(entry, today, order, isAllowed)
      return names.length === 2 && names.every(hasNoYear)
        ? _tag === 'Either' && Equal.equals(days, names)
        : names.length > 0
        ? _tag === 'One' && Equal.equals(
          days,
          names.slice(0, 1).flatMap((date) => [
            date,
            ...Opt.toArray(
              Opt.map(nearestBegun(entry.digits, date, today, order, isAllowed), (begun) => begun.date),
            ),
          ]),
        )
        : Equal.equals(
          days,
          entry.digits === ''
            ? []
            : Opt.toArray(Opt.map(nearestCompletion(entry.digits, today, order, isAllowed), ({ date }) => date)),
        ) && _tag === (days.length === 0 ? 'Nothing' : 'One')
    })
  })

  test('offered come with how the digits typed fall in their parts, each typed no longer than it takes, as the day writes them', () => {
    assertProperty([entry, anyDay], ({ entry, today, order }, bound) => {
      const isAllowed = (date: Day.Day) => Order.isGreaterThanOrEqualTo(Day.Order)(date, bound)
      return readingsOf(offered(entry, today, order, isAllowed)).every(({ date, parts }) => {
        const values = Day.toParts(date)
        return fieldsIn[order].map((field) => parts[field].typed).join('') === entry.digits
          && fieldsIn[order].every((field) => {
            const { typed, length } = parts[field]
            const value = field === 'year' ? values.year % 100 : values[field]
            return typed.length <= length && String(value).padStart(length, '0').startsWith(typed)
          })
      })
    })
  })

  // On December 3, 2026, with no day before it allowed. The day named comes first, the day begun after it.
  test('offered reads the examples as a person would, the day first', () => {
    const today = day('2026-12-03')
    const days = (digits: string) => daysOf({ ...empty, digits }, today, 'DMY', onOrAfter(today))
    expect(days('112')).toEqual([day('2027-02-11'), day('2027-12-01')])
    expect(days('12')).toEqual([day('2026-12-12'), day('2027-02-01')])
    expect(days('1212')).toEqual([day('2026-12-12')])
    expect(days('21227')).toEqual([day('2027-02-21')])
    expect(days('344')).toEqual([day('2040-04-03')])
    expect(days('12124')).toEqual([day('2040-12-12')])
    expect(days('1')).toEqual([day('2027-01-01'), day('2026-12-10')])
    expect(days('3')).toEqual([day('2026-12-03'), day('2026-12-30')])
    expect(days('4')).toEqual([day('2026-12-04')])
    expect(days('121')).toEqual([day('2027-01-12'), day('2026-12-12')])
    expect(days('41')).toEqual([day('2027-01-04'), day('2026-12-04')])
    expect(days('10')).toEqual([day('2026-12-10'), day('2027-01-01')])
    expect(days('0')).toEqual([day('2026-12-03')])
    expect(days('')).toEqual([])
  })

  // With no year, the month is typed before the day: one or two digits alone are a month.
  test('offered reads the examples as a person would, the month first', () => {
    const today = day('2026-12-03')
    const days = (digits: string) => daysOf({ ...empty, digits }, today, 'MDY', onOrAfter(today))
    expect(days('1')).toEqual([day('2027-01-01'), day('2026-12-03')])
    expect(days('5')).toEqual([day('2027-05-01')])
    expect(days('2')).toEqual([day('2027-02-01')])
    expect(days('12')).toEqual([day('2026-12-03'), day('2027-01-02')])
    expect(days('120')).toEqual([day('2027-01-20'), day('2026-12-03')])
    expect(days('1203')).toEqual([day('2026-12-03')])
    expect(days('10')).toEqual([day('2027-10-01'), day('2027-01-01')])
    expect(days('51')).toEqual([day('2027-05-01'), day('2027-05-10')])
    expect(days('1231')).toEqual([day('2026-12-31')])
    expect(days('012')).toEqual([day('2027-01-02'), day('2027-01-20')])
    expect(days('121')).toEqual([day('2027-01-21'), day('2027-12-01')])
  })

  test('offered reads the examples as a person would, the year first', () => {
    const today = day('2026-12-03')
    const days = (digits: string) => daysOf({ ...empty, digits }, today, 'YMD', onOrAfter(today))
    expect(days('1')).toEqual([day('2027-01-01'), day('2026-12-03')])
    expect(days('12')).toEqual([day('2026-12-03'), day('2027-01-02')])
    expect(days('1203')).toEqual([day('2026-12-03')])
    expect(days('26')).toEqual([day('2027-02-06'), day('2026-12-03')])
    expect(days('261')).toEqual([day('2026-12-03')])
    expect(days('2612')).toEqual([day('2026-12-03')])
    expect(days('261203')).toEqual([day('2026-12-03')])
    expect(days('27011')).toEqual([day('2027-01-01'), day('2027-01-10')])
    expect(days('0121')).toEqual([day('2027-01-21')])
  })

  test('offered is, where the digits read either way, two days to pick and none named', () => {
    const today = day('2026-12-03')
    const tagOf = (digits: string, order: DateOrder) =>
      offered({ ...empty, digits }, today, order, onOrAfter(today))._tag
    expect(tagOf('12', 'DMY')).toBe('Either')
    expect(tagOf('12', 'MDY')).toBe('Either')
    expect(tagOf('12', 'YMD')).toBe('Either')
    expect(tagOf('1', 'MDY')).toBe('One')
    expect(tagOf('344', 'DMY')).toBe('One')
    expect(tagOf('', 'DMY')).toBe('Nothing')
  })

  test('offered reads the examples as a person would at the turn of a century', () => {
    const today = day('2099-12-03')
    const days = (digits: string) => daysOf({ ...empty, digits }, today, 'DMY', onOrAfter(today))
    expect(days('1201')).toEqual([day('2100-01-12')])
    expect(days('010201')).toEqual([day('2101-02-01')])
    expect(days('01029')).toEqual([])
  })

  test('named is the day picked while it is offered, or else the one offered named, which comes first', () => {
    assertProperty([entry], ({ entry, today, order }) => {
      const offers = offered(entry, today, order, always)
      const days = readingsOf(offers).map(({ date }) => date)
      const isOffered = Opt.exists(entry.maybeChosenDate, (date) => days.includes(date))
      return Equal.equals(
        named(entry, offers),
        isOffered ? entry.maybeChosenDate : offers._tag === 'One' ? Arr.head(days) : Opt.none(),
      )
    })
  })

  test('named is, with no day picked, none of two read either way, and the one the digits name rather than the day it begins', () => {
    const today = day('2026-12-03')
    const namedBy = (digits: string) =>
      named({ ...empty, digits }, offered({ ...empty, digits }, today, 'DMY', onOrAfter(today)))
    expect(namedBy('12')).toEqual(Opt.none())
    expect(namedBy('1')).toEqual(Opt.some(day('2027-01-01')))
    expect(namedBy('121')).toEqual(Opt.some(day('2027-01-12')))
    expect(namedBy('10')).toEqual(Opt.some(day('2026-12-10')))
  })

  test('choose picks an offered day other than the one named, and does nothing on any other', () => {
    assertProperty([entry, anyDay], ({ entry, today, order }, other) => {
      const offers = offered(entry, today, order, always)
      const days = readingsOf(offers).map(({ date }) => date)
      return [...days, other].every((date) => {
        const isOffered = days.includes(date)
        return Equal.equals(
          choose(date, offers)(entry),
          isOffered && !Opt.contains(named(entry, offers), date)
            ? Opt.some({ ...entry, maybeChosenDate: Opt.some(date) })
            : Opt.none(),
        )
      })
    })
  })

  test('once a day is chosen, it is the day named', () => {
    assertProperty([entry], ({ entry, today, order }) => {
      const offers = offered(entry, today, order, always)
      return readingsOf(offers).every(({ date }) =>
        Opt.match(choose(date, offers)(entry), {
          onNone: () => Opt.contains(named(entry, offers), date),
          onSome: (chosen) => Opt.contains(named(chosen, offers), date),
        })
      )
    })
  })
})
