import { expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { isExtendedAfter } from './fab.tsx'

const leastSpeed = 0.05

const below = fc.double({ min: Number.MIN_VALUE, max: 1e6, noNaN: true })

const fast = fc.double({ min: leastSpeed, max: 1e4, noNaN: true })

test('at the top, or bounced past it, the FAB is extended whatever the move', () => {
  fc.assert(
    fc.property(
      fc.boolean(),
      fc.double({ min: -1e3, max: 0, noNaN: true }),
      fc.double({ noNaN: true }),
      (isExtended, y, speed) => {
        expect(isExtendedAfter(isExtended, { contentOffset: { x: 0, y }, velocity: { x: 0, y: speed } })).toBe(true)
      },
    ),
  )
})

test('below the top, a move down shrinks the FAB and a move up extends it', () => {
  fc.assert(
    fc.property(fc.boolean(), below, fast, (isExtended, y, speed) => {
      const after = (velocity: number) =>
        isExtendedAfter(isExtended, { contentOffset: { x: 0, y }, velocity: { x: 0, y: velocity } })
      expect({ down: after(speed), up: after(-speed) }).toEqual({ down: false, up: true })
    }),
  )
})

// A finger lifted from the list rolls it back slower than the least speed.
test('below the top, a move slower than the least speed, or with no speed, keeps the FAB as it is', () => {
  fc.assert(
    fc.property(
      fc.boolean(),
      below,
      fc.option(fc.double({ min: -leastSpeed, max: leastSpeed, maxExcluded: true, minExcluded: true, noNaN: true })),
      (isExtended, y, speed) => {
        const velocity = speed === null ? undefined : { x: 0, y: speed }
        expect(isExtendedAfter(isExtended, { contentOffset: { x: 0, y }, velocity })).toBe(isExtended)
      },
    ),
  )
})
