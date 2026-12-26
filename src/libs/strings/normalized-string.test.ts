import { describe, expect, test } from 'bun:test'
import * as Opt from 'effect/Option'
import * as fc from 'fast-check'
import * as NormalizedStringArbitrary from './normalized-string.test_arbitrary.ts'
import * as NormalizedString from './normalized-string.ts'

const whitespace = [' ', '\t', '\n', '\r', '\f', '\v', ' ', ' ', '　']
// Control characters, invisible marks and bidirectional overrides, which normalization removes.
const invisible = ['\u0000', '\u0007', '\u0085', '­', '​', '⁠', '\u202a', '\u202e']

const isInvisible = (char: string) => /^[\p{Cc}­​⁠\u202a-\u202e]$/u.test(char) && !/^\s$/.test(char)

// Drawn as nothing too, but kept in a name, where an emoji sequence or a right-to-left text may need them: the
// joiners, the direction marks and isolates, a variation selector, the Hangul fillers and a tag.
const keptMarks = [
  '\u200c',
  '\u200d',
  '\u200e',
  '\u200f',
  '\u2066',
  '\u2069',
  '\ufe0f',
  '\u115f',
  '\u3164',
  '\u{e0020}',
]

// Mixes plain text with the characters normalization cares about: whitespace, marks drawn as nothing, a combining
// accent, and compatibility characters that NFC keeps as they are.
const messyString = fc.string({
  unit: fc.oneof(
    fc.constantFrom(...whitespace, ...invisible, ...keptMarks, 'é', 'ﬁ', 'Ａ', '①', '₂'),
    fc.string({ minLength: 1, maxLength: 1 }),
  ),
  maxLength: 12,
})

const blank = fc.string({ unit: fc.constantFrom(...whitespace, ...invisible, ...keptMarks), maxLength: 12 })

describe('NormalizedString.fromString', () => {
  test('rejects strings with nothing visible: empty, whitespace, invisible marks', () => {
    fc.assert(fc.property(blank, (input) => Opt.isNone(NormalizedString.fromString(input))))
  })

  test('only produces non-empty NFC strings, trimmed, single-spaced, without the marks it removes', () => {
    fc.assert(fc.property(messyString, (input) =>
      Opt.match(NormalizedString.fromString(input), {
        onNone: () => true,
        onSome: (normalized) =>
          normalized.length > 0
          && normalized === normalized.trim()
          && !/\s{2,}|[^\S ]/.test(normalized)
          && ![...normalized].some(isInvisible)
          && normalized === normalized.normalize('NFC'),
      })))
  })

  test('accepts every string with some visible content', () => {
    fc.assert(fc.property(messyString, (input) => {
      const hasContent = [...input.normalize('NFC')].some((char) =>
        !/^\s$/.test(char) && !isInvisible(char) && !keptMarks.includes(char)
      )
      return Opt.isSome(NormalizedString.fromString(input)) === hasContent
    }))
  })

  test('is idempotent: a normalized string normalizes to itself', () => {
    fc.assert(fc.property(NormalizedStringArbitrary.arbitrary, (normalized) => {
      const again = NormalizedString.fromString(normalized)
      return Opt.isSome(again) && again.value === normalized
    }))
  })

  test('regressions', () => {
    for (const input of ['', ' ', '\t', '\r', '\f', '\t\r', '　', '​', '­⁠']) {
      expect(Opt.isNone(NormalizedString.fromString(input))).toBe(true)
    }
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['  Latte  intero ', 'Latte intero'],
      ['Latte\tintero', 'Latte intero'],
      ['Latte\nintero', 'Latte intero'],
      [' Latte  intero', 'Latte intero'],
      ['Latte​intero', 'Latteintero'],
      ['\u0007Latte', 'Latte'],
      ['Café', 'Café'],
      // NFC keeps what NFKC would rewrite.
      ['H₂O', 'H₂O'],
      ['ﬁsh', 'ﬁsh'],
      // A mark between a letter and its accent goes, and they compose.
      ['Cafe​\u0301', 'Café'],
      ['e\u0000\u0301x', 'éx'],
      // An override would draw the name backwards.
      ['\u202eabc', 'abc'],
      // ZWJ joins the family emoji: it stays.
      ['\u{1F468}‍\u{1F469}‍\u{1F467} famiglia', '\u{1F468}‍\u{1F469}‍\u{1F467} famiglia'],
      // ZWNJ keeps two letters of a Persian word apart: it stays.
      ['\u0645\u06cc\u200c\u062e\u0648\u0631\u0645', '\u0645\u06cc\u200c\u062e\u0648\u0631\u0645'],
      // A Braille pattern with no dot is a symbol to Unicode, drawn blank as it is.
      ['\u2800', '\u2800'],
    ]
    for (const [input, expected] of cases) {
      expect<string | undefined>(Opt.getOrUndefined(NormalizedString.fromString(input))).toBe(expected)
    }
  })
})
