import { describe, expect, test } from 'bun:test'
import * as Arr from 'effect/Array'
import { all, fieldsIn, next, ofLocale } from './date-order.ts'

describe('ofLocale', () => {
  test('reads the order of a locale\'s numeric dates', () => {
    expect(ofLocale('it-IT')).toBe('DMY')
    expect(ofLocale('en-GB')).toBe('DMY')
    expect(ofLocale('de-DE')).toBe('DMY')
    expect(ofLocale('en-US')).toBe('MDY')
    expect(ofLocale('ja-JP')).toBe('YMD')
    expect(ofLocale('hu-HU')).toBe('YMD')
    expect(ofLocale('sv-SE')).toBe('YMD')
  })

  test('gives an order for the runtime\'s own locale', () => {
    expect(Arr.contains(all, ofLocale())).toBe(true)
  })
})

describe('next', () => {
  test('goes through every order, in the order of `all`, and back to the first', () => {
    expect(all.map(next)).toEqual([...all.slice(1), ...all.slice(0, 1)])
  })
})

describe('fieldsIn', () => {
  test('writes the day, the month and the year once each, the year last or first', () => {
    for (const order of all) {
      const fields = fieldsIn[order]
      expect([...fields].sort()).toEqual(['day', 'month', 'year'])
      expect(fields[0] === 'year' || fields[2] === 'year').toBe(true)
    }
  })
})
