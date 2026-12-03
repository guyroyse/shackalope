import { describe, expect, it } from 'vitest'

import { GridSquare } from '@domain/grid-square'

const BLANK_MESSAGE = "a grid square can't be blank"

const SQUARES = ['EN80', 'AA00', 'RR99', 'JO01', 'FN31']
const SUBSQUARES = ['EN80ab', 'AA00aa', 'RR99xx', 'JO01xa', 'FN31pr']

function invalidMessageFor(text: string): Error {
  return new Error(`"${text}" doesn't look like a grid square`)
}

describe('GridSquare', () => {
  describe('parse', () => {
    describe('with a field and a square', () => {
      it.each(SQUARES)('reads %s', text => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(text)
      })
    })

    describe('with a field, a square and a subsquare', () => {
      it.each(SUBSQUARES)('reads %s', text => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(text)
      })
    })

    describe('with field letters at the ends of A to R', () => {
      it.each([
        { text: 'AR00', expected: 'AR00' },
        { text: 'RA00', expected: 'RA00' },
        { text: 'ar00', expected: 'AR00' },
        { text: 'ra00', expected: 'RA00' }
      ])('reads $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with square digits at the ends of 0 to 9', () => {
      it.each(['EN09', 'EN90'])('reads %s', text => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(text)
      })
    })

    describe('with subsquare letters at the ends of a to x', () => {
      it.each([
        { text: 'EN80ax', expected: 'EN80ax' },
        { text: 'EN80xa', expected: 'EN80xa' },
        { text: 'EN80AX', expected: 'EN80ax' },
        { text: 'EN80XA', expected: 'EN80xa' }
      ])('reads $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with a field letter beyond R', () => {
      it.each([
        { text: 'SN80', why: 'a first letter of S' },
        { text: 'ES80', why: 'a second letter of S' },
        { text: 'sn80', why: 'a lowercase first letter of s' },
        { text: 'es80', why: 'a lowercase second letter of s' },
        { text: 'ZN80', why: 'a first letter of Z' },
        { text: 'SN80ab', why: 'a first letter of S with a subsquare' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with a subsquare letter beyond X', () => {
      it.each([
        { text: 'EN80ay', why: 'a second letter of y' },
        { text: 'EN80ya', why: 'a first letter of y' },
        { text: 'EN80za', why: 'a first letter of z' },
        { text: 'EN80AY', why: 'an uppercase second letter of Y' },
        { text: 'EN80YA', why: 'an uppercase first letter of Y' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with characters just outside the letter and digit ranges', () => {
      it.each([
        { text: '@N80', why: 'the character before A in the field' },
        { text: 'E[80', why: 'the character after Z in the field' },
        { text: '`n80', why: 'the character before a in the field' },
        { text: 'e{80', why: 'the character after z in the field' },
        { text: 'EN/0', why: 'the character before 0 in the square' },
        { text: 'EN8:', why: 'the character after 9 in the square' },
        { text: 'EN80`b', why: 'the character before a in the subsquare' },
        { text: 'EN80a{', why: 'the character after z in the subsquare' },
        { text: 'EN80@b', why: 'the character before A in the subsquare' },
        { text: 'EN80A[', why: 'the character after Z in the subsquare' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with characters in the wrong positions', () => {
      it.each([
        { text: '8N80', why: 'a digit first in the field' },
        { text: 'E880', why: 'a digit second in the field' },
        { text: 'ENA0', why: 'a letter first in the square' },
        { text: 'EN8A', why: 'a letter second in the square' },
        { text: 'EN801b', why: 'a digit first in the subsquare' },
        { text: 'EN80a1', why: 'a digit second in the subsquare' },
        { text: '80EN', why: 'the square before the field' },
        {
          text: 'xy80',
          why: 'subsquare letters beyond R in place of the field'
        }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with a length other than 4 or 6', () => {
      it.each([
        { text: 'E', length: 1 },
        { text: 'EN', length: 2 },
        { text: 'EN8', length: 3 },
        { text: 'EN80a', length: 5 },
        { text: 'EN80ab1', length: 7 },
        { text: 'EN80ab12', length: 8 },
        { text: 'EN80ab12cd', length: 10 }
      ])('throws for $length characters ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with text that is not a grid square', () => {
      it.each([
        { text: 'EN 80', why: 'inner whitespace in the 4-character form' },
        { text: 'EN80 ab', why: 'inner whitespace before the subsquare' },
        { text: 'EN-80', why: 'a hyphen' },
        { text: 'ÉN80', why: 'a non-ASCII field letter' },
        { text: 'EN80äb', why: 'a non-ASCII subsquare letter' },
        { text: 'ıN80', why: 'a dotless i, which uppercases to I' },
        { text: 'EN80Ka', why: 'a Kelvin sign, which lowercases to k' },
        { text: 'ＥN80', why: 'a fullwidth letter' },
        { text: 'EN٨0', why: 'a non-ASCII digit' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })

      it('quotes the trimmed text as it was typed', () => {
        const parse = () => GridSquare.parse('  en80ay \n')

        expect(parse).toThrow(invalidMessageFor('en80ay'))
      })
    })

    describe('with blank text', () => {
      it.each([
        { text: '', what: 'an empty string' },
        { text: ' ', what: 'one space' },
        { text: ' \t\n ', what: 'mixed whitespace' }
      ])('throws for $what', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(new Error(BLANK_MESSAGE))
      })
    })

    describe('with surrounding whitespace', () => {
      it.each([
        { text: ' \t EN80 \n', expected: 'EN80' },
        { text: ' \t EN80ab \n', expected: 'EN80ab' }
      ])('trims it from $expected', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with a lowercase field', () => {
      it.each([
        { text: 'en80', expected: 'EN80' },
        { text: 'eN80', expected: 'EN80' },
        { text: 'En80', expected: 'EN80' },
        { text: 'en80ab', expected: 'EN80ab' }
      ])('uppercases $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with an uppercase subsquare', () => {
      it.each([
        { text: 'EN80AB', expected: 'EN80ab' },
        { text: 'EN80Ab', expected: 'EN80ab' },
        { text: 'EN80aB', expected: 'EN80ab' }
      ])('lowercases $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with a lowercase field, an uppercase subsquare and whitespace', () => {
      it('normalizes them all', () => {
        const grid = GridSquare.parse('  en80AB ')

        expect(grid.toString()).toBe('EN80ab')
      })
    })
  })

  describe('toString', () => {
    it('returns the normalized text', () => {
      const grid = GridSquare.parse(' en80AB ')

      const text = grid.toString()

      expect(text).toBe('EN80ab')
    })
  })

  describe('toJSON', () => {
    it('returns the normalized text', () => {
      const grid = GridSquare.parse(' en80AB ')

      const json = grid.toJSON()

      expect(json).toBe('EN80ab')
    })

    it('serializes as a plain JSON string', () => {
      const grid = GridSquare.parse(' en80AB ')

      const json = JSON.stringify({ grid })

      expect(json).toBe('{"grid":"EN80ab"}')
    })
  })

  describe('field', () => {
    describe('with a field and a square', () => {
      it.each([
        { text: 'EN80', expected: 'EN' },
        { text: 'AA00', expected: 'AA' },
        { text: 'RR99', expected: 'RR' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const field = grid.field

        expect(field).toBe(expected)
      })
    })

    describe('with a field, a square and a subsquare', () => {
      it.each([
        { text: 'EN80ab', expected: 'EN' },
        { text: 'AA00aa', expected: 'AA' },
        { text: 'RR99xx', expected: 'RR' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const field = grid.field

        expect(field).toBe(expected)
      })
    })

    describe('with mixed-case input', () => {
      it.each([
        { text: 'en80', expected: 'EN' },
        { text: 'En80AB', expected: 'EN' },
        { text: ' eN80aB ', expected: 'EN' }
      ])('returns the uppercase field for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const field = grid.field

        expect(field).toBe(expected)
      })
    })
  })

  describe('square', () => {
    describe('with a field and a square', () => {
      it.each(SQUARES)('returns a grid square of %s', text => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square.toString()).toBe(text)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80')

        const square = grid.square

        expect(square).toBeInstanceOf(GridSquare)
      })
    })

    describe('with a field, a square and a subsquare', () => {
      it.each([
        { text: 'EN80ab', expected: 'EN80' },
        { text: 'AA00aa', expected: 'AA00' },
        { text: 'RR99xx', expected: 'RR99' },
        { text: 'JO01xa', expected: 'JO01' },
        { text: 'FN31pr', expected: 'FN31' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square.toString()).toBe(expected)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab')

        const square = grid.square

        expect(square).toBeInstanceOf(GridSquare)
      })

      it('returns a grid square without a subsquare', () => {
        const grid = GridSquare.parse('EN80ab')

        const square = grid.square

        expect(square.subsquare).toBeNull()
      })
    })

    describe('with mixed-case input', () => {
      it.each([
        { text: 'en80', expected: 'EN80' },
        { text: 'En80AB', expected: 'EN80' },
        { text: ' eN80aB ', expected: 'EN80' }
      ])('returns $expected for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square.toString()).toBe(expected)
      })
    })
  })

  describe('subsquare', () => {
    describe('with a field and a square', () => {
      it.each(SQUARES)('returns null for %s', text => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare).toBeNull()
      })
    })

    describe('with a field, a square and a subsquare', () => {
      it.each(SUBSQUARES)('returns a grid square of %s', text => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare?.toString()).toBe(text)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab')

        const subsquare = grid.subsquare

        expect(subsquare).toBeInstanceOf(GridSquare)
      })
    })

    describe('with mixed-case input', () => {
      it.each([
        { text: 'En80AB', expected: 'EN80ab' },
        { text: 'en80Ab', expected: 'EN80ab' },
        { text: ' eN80aB ', expected: 'EN80ab' }
      ])('returns $expected for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare?.toString()).toBe(expected)
      })
    })
  })
})
