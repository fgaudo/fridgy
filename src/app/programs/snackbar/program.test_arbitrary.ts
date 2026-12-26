import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import type { Entrance, Lasting, State } from './program.ts'

export const lasting: fc.Arbitrary<Lasting> = fc.constantFrom('Short', 'Long')

/** When a snackbar leaves, in nanoseconds of the monotonic time: in the first year of a phone turned on. */
export const until: fc.Arbitrary<bigint> = fc.bigInt({ min: 0n, max: 31_536_000_000_000_000n })

/**
 * A snackbar standing, of the notices `notice` makes: the last told, with the id it was given. The first one
 * told came alone.
 */
export const standing = <Notice>(notice: fc.Arbitrary<Notice>): fc.Arbitrary<State<Notice>> =>
  fc.record({
    id: fc.nat({ max: 20 }),
    notice,
    entrance: fc.constantFrom<Entrance>('Alone', 'AfterAnother'),
    maybeUntil: fc.option(until, { nil: undefined }).map(Opt.fromNullishOr),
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
