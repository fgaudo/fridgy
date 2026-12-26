import * as fc from 'fast-check'
import { utc } from '#libs/testing/date-time.test_arbitrary.ts'
import * as Day from './day.ts'

/** Any day from 1970 to 2100. */
export const arbitrary = utc.map(Day.fromDateTime)

const first = Day.makeUnsafe({ year: 0, month: 1, day: 1 })
const last = Day.makeUnsafe({ year: 9999, month: 12, day: 31 })

/** Any day of the calendar, often its first or its last. */
export const anyOnCalendar = fc.oneof(
  { weight: 4, arbitrary: fc.nat({ max: Day.daysBetween(first, last) }).map((days) => Day.addDays(first, days)) },
  { weight: 1, arbitrary: fc.constantFrom(first, last) },
)
