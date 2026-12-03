import * as Duration from 'effect/Duration'
import * as fc from 'fast-check'

/** A delay of a long press, as the system tells it: Android offers 400 ms to 1.5 s, and earlier versions 500 ms. */
export const delay: fc.Arbitrary<Duration.Duration> = fc.integer({ min: 100, max: 3000 }).map(Duration.millis)
