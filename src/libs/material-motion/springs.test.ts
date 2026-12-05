import { describe, expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { curveOf, motionScheme, type Spring } from './springs.ts'

const stiffness = fc.double({ min: 50, max: 10000, noNaN: true })

const oscillating = fc.record({ dampingRatio: fc.double({ min: 0.1, max: 0.99, noNaN: true }), stiffness })

const steady = fc.record({ dampingRatio: fc.double({ min: 1, max: 3, noNaN: true }), stiffness })

const anySpring = fc.oneof(oscillating, steady)

// A spring released from rest at 0 passes its end by at most this, on its first swing.
const overshootOf = ({ dampingRatio: zeta }: Spring) => Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta))

describe('a spring curve', () => {
  test('starts at 0 and ends at 1, in a positive whole number of ms', () => {
    fc.assert(fc.property(anySpring, (spring) => {
      const { duration, points } = curveOf(spring)
      expect(points[0]).toBe(0)
      expect(points.at(-1)).toBe(1)
      expect(Number.isInteger(duration) && duration > 0).toBe(true)
    }))
  })

  test('has two points at least, and a point every 1/120 s or closer', () => {
    fc.assert(fc.property(anySpring, (spring) => {
      const { duration, points } = curveOf(spring)
      expect(points.length).toBeGreaterThanOrEqual(2)
      // The duration is rounded up to the ms, the points spaced over the exact time.
      expect((duration - 1) / 1000 / (points.length - 1)).toBeLessThanOrEqual(1 / 120)
    }))
  })

  test('of a spring that does not oscillate, never goes back nor past its end', () => {
    fc.assert(fc.property(steady, (spring) => {
      const { points } = curveOf(spring)
      points.forEach((point, index) => {
        expect(point).toBeLessThanOrEqual(1)
        expect(point).toBeGreaterThanOrEqual(points[index - 1] ?? 0)
      })
    }))
  })

  test('of an oscillating spring, passes its end by no more than its first swing', () => {
    fc.assert(fc.property(oscillating, (spring) => {
      expect(Math.max(...curveOf(spring).points)).toBeLessThanOrEqual(1 + overshootOf(spring) + 1e-9)
    }))
  })

  test('jumps to its end by no more than its 1% threshold, grown over one point\'s interval', () => {
    fc.assert(fc.property(anySpring, (spring) => {
      const { points } = curveOf(spring)
      // The point before the end is up to 1/120 s before settling.
      // No spring's offset shrinks faster than its natural frequency, √stiffness.
      const bound = 0.01 * Math.exp(Math.sqrt(spring.stiffness) / 120)
      expect(Math.abs(1 - (points.at(-2) ?? 0))).toBeLessThan(bound)
    }))
  })

  test('rejects a spring that does not move', () => {
    expect(() => curveOf({ dampingRatio: 0, stiffness: 800 })).toThrow(RangeError)
    expect(() => curveOf({ dampingRatio: 0.6, stiffness: 0 })).toThrow(RangeError)
  })
})

describe('Material\'s springs', () => {
  test('expressive\'s fast spatial overshoots by about 10% and settles in under 300 ms', () => {
    const { duration, points } = curveOf(motionScheme.expressive.fastSpatial)
    expect(Math.max(...points)).toBeGreaterThan(1.09)
    expect(Math.max(...points)).toBeLessThan(1.1)
    expect(duration).toBeLessThan(300)
  })

  test('standard\'s fast spatial barely overshoots and settles in under 200 ms', () => {
    const { duration, points } = curveOf(motionScheme.standard.fastSpatial)
    expect(Math.max(...points)).toBeLessThan(1.002)
    expect(duration).toBeLessThan(200)
  })
})
