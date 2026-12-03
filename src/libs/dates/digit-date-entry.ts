// The rules of typing a date as digits on a keypad: which keys apply, which days the digits name, and which one
// of them is the date. A page keeps an `Entry` in its state and asks these rules what a key does to it.
import * as Arr from 'effect/Array'
import * as Data from 'effect/Data'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import type { DateOrder } from './date-order.ts'
import type * as Day from './day.ts'
import * as DigitDates from './digit-dates.ts'

export type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

/** A date being typed: the digits, and the day picked among those they name, until a key changes them. */
export type Entry = Readonly<{ digits: string; maybeChosenDate: Opt.Option<Day.Day> }>

export const empty: Entry = { digits: '', maybeChosenDate: Opt.none() }

// New digits name other days: the day picked goes with the old ones.

/** The entry with `digit` typed after the others, or `None` once a date's longest is typed. */
export const typeDigit = (digit: Digit) => (entry: Entry): Opt.Option<Entry> =>
  entry.digits.length < DigitDates.MAX_DIGITS
    ? Opt.some({ digits: entry.digits + digit, maybeChosenDate: Opt.none() })
    : Opt.none()

/** The entry with its last digit erased, or `None` with nothing to erase. */
export const eraseDigit = (entry: Entry): Opt.Option<Entry> =>
  entry.digits !== '' ? Opt.some({ digits: entry.digits.slice(0, -1), maybeChosenDate: Opt.none() }) : Opt.none()

/** The entry with no digits, or `None` with nothing to clear. */
export const clear = (entry: Entry): Opt.Option<Entry> => entry.digits !== '' ? Opt.some(empty) : Opt.none()

/** The days an entry offers, each with how the digits typed fall in its parts (`readingsOf` lists them). */
export type Offered = Data.TaggedEnum<{
  /** No digits, or none that name or lead to a day allowed. */
  Nothing: object
  /** Two days the digits name either way, as a day and a month with no year: none is named until one is picked. */
  Either: Readonly<{ first: DigitDates.Reading; second: DigitDates.Reading }>
  /** The day named until another is picked, and the nearest other day the digits begin, to pick. */
  One: Readonly<{ named: DigitDates.Reading; maybeBegun: Opt.Option<DigitDates.Reading> }>
}>

const Offered = Data.taggedEnum<Offered>()

/**
 * The days the entry offers, read in `order` from `today`, among those `isAllowed`. Two only where the digits read
 * as a day and a month either way, neither with a year (`112`: December 1 or February 11). Otherwise the nearest
 * day the digits name (`DigitDates.datesOf`), then the nearest other day that more digits would, cut another way
 * (`1`, day first: the 1st, then the 10th to the 19th; `10`: the 10th, then the 1st of a month `0▒`,
 * `DigitDates.nearestBegun`). Naming none, the nearest day ahead that more digits would (`344`: April 3, 2040,
 * `DigitDates.nearestCompletion`).
 */
export const offered = (
  entry: Entry,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): Offered => {
  const named = Arr.flatMap(
    DigitDates.datesOf(entry.digits, today, order).filter(isAllowed),
    (date) =>
      Opt.toArray(Opt.map(DigitDates.readingOf(entry.digits, date, today, order), (parts) => ({ date, parts }))),
  )
  const [first, second] = named
  if (first === undefined) {
    return Opt.match(
      entry.digits === '' ? Opt.none() : DigitDates.nearestCompletion(entry.digits, today, order, isAllowed),
      {
        onNone: () => Offered.Nothing(),
        onSome: (completion) => Offered.One({ named: completion, maybeBegun: Opt.none() }),
      },
    )
  }
  return second !== undefined && named.every(({ parts }) => parts.year.typed === '')
    ? Offered.Either({ first, second })
    : Offered.One({
      named: first,
      maybeBegun: DigitDates.nearestBegun(entry.digits, first.date, today, order, isAllowed),
    })
}

/** The days offered, the one named first, as the page shows them. */
export const readingsOf = (offered: Offered): ReadonlyArray<DigitDates.Reading> =>
  Match.valueTags(offered, {
    Nothing: () => [],
    Either: ({ first, second }) => [first, second],
    One: ({ named, maybeBegun }) => [named, ...Opt.toArray(maybeBegun)],
  })

/**
 * Whether the digits, or more typed after them, name a day `isAllowed` (`DigitDates.canComplete`): while they do,
 * digits that name none are a date not typed yet, not a wrong one.
 */
export const canComplete = (
  entry: Entry,
  today: Day.Day,
  order: DateOrder,
  isAllowed: (date: Day.Day) => boolean,
): boolean => DigitDates.canComplete(entry.digits, today, order, isAllowed)

const isAmong = (offered: Offered) => (date: Day.Day) => readingsOf(offered).some((reading) => reading.date === date)

/**
 * The day the entry names: the one picked, while still offered, or else the one offered named. Of two read either
 * way, none until one is picked.
 */
export const named = (entry: Entry, offered: Offered): Opt.Option<Day.Day> =>
  Opt.orElse(
    Opt.filter(entry.maybeChosenDate, isAmong(offered)),
    () => offered._tag === 'One' ? Opt.some(offered.named.date) : Opt.none(),
  )

/**
 * The entry with `date` picked, or `None` when it is not offered or is the day already named: a tap on the chosen
 * chip does nothing.
 */
export const choose = (date: Day.Day, offered: Offered) => (entry: Entry): Opt.Option<Entry> =>
  isAmong(offered)(date) && !Opt.contains(named(entry, offered), date)
    ? Opt.some({ ...entry, maybeChosenDate: Opt.some(date) })
    : Opt.none()
