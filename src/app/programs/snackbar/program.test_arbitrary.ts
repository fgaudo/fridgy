import * as Duration from 'effect/Duration'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import { utc } from '#libs/testing/date-time.test_arbitrary.ts'
import type { Entrance, Lasting, State, Time } from './program.ts'

export const lasting: fc.Arbitrary<Lasting> = fc.constantFrom('Short', 'Long')

/** The time of a snackbar, of 4 seconds to 2 minutes. */
export const time: fc.Arbitrary<Time> = fc.record({
  until: utc,
  atMost: fc.integer({ min: 4_000, max: 120_000 }).map(Duration.millis),
})

/**
 * A snackbar standing, of the notices `notice` makes: the last told, with the id it was given. The first one
 * told came alone.
 */
export const standing = <Notice>(notice: fc.Arbitrary<Notice>): fc.Arbitrary<State<Notice>> =>
  fc.record({
    id: fc.nat({ max: 20 }),
    notice,
    entrance: fc.constantFrom<Entrance>('Alone', 'AfterAnother'),
    maybeTime: fc.option(time, { nil: undefined }).map(Opt.fromNullishOr),
  }).map(({ id, entrance, ...rest }): State<Notice> => ({
    told: id + 1,
    maybeStanding: Opt.some({ id, entrance: id === 0 ? 'Alone' : entrance, ...rest }),
  }))

/** No snackbar standing, after any number told. */
export const none = <Notice>(): fc.Arbitrary<State<Notice>> =>
  fc.nat({ max: 20 }).map((told): State<Notice> => ({ told, maybeStanding: Opt.none() }))

/** Any state of the snackbar of the notices `notice` makes. */
export const state = <Notice>(notice: fc.Arbitrary<Notice>): fc.Arbitrary<State<Notice>> =>
  fc.oneof(none<Notice>(), standing(notice))
