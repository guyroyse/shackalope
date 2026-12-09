import { describe, expect, it } from 'vitest'

import { GridSquare } from '@domain/grid-square'

const BLANK_MESSAGE = "a grid square can't be blank"

const FIELDS = ['EN', 'AA', 'RR', 'JO', 'FN']
const SQUARES = ['EN80', 'AA00', 'RR99', 'JO01', 'FN31']
const SUBSQUARES = ['EN80ab', 'AA00aa', 'RR99xx', 'JO01xa', 'FN31pr']
const EXTENDED_SQUARES = [
  'EN80ab12',
  'AA00aa00',
  'RR99xx99',
  'JO01xa90',
  'FN31pr45'
]
const EXTENDED_SUBSQUARES = [
  'EN80ab12cd',
  'AA00aa00aa',
  'RR99xx99xx',
  'JO01xa90xa',
  'FN31pr45ab'
]

function invalidMessageFor(text: string): Error {
  return new Error(`"${text}" doesn't look like a grid square`)
}

function notTextMessageFor(given: string): Error {
  return new Error(`a grid square must be text, not ${given}`)
}

describe('GridSquare', () => {
  describe('parse', () => {
    describe('with a field alone', () => {
      it.each(FIELDS)('reads %s', text => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(text)
      })
    })

    describe('with a field alone at the ends of A to R', () => {
      it.each([
        { text: 'AR', expected: 'AR' },
        { text: 'RA', expected: 'RA' },
        { text: 'ar', expected: 'AR' },
        { text: 'ra', expected: 'RA' }
      ])('reads $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with a field alone that is not a field', () => {
      it.each([
        { text: 'SN', why: 'a first letter of S' },
        { text: 'ES', why: 'a second letter of S' },
        { text: 'sn', why: 'a lowercase first letter of s' },
        { text: 'es', why: 'a lowercase second letter of s' },
        { text: 'ZZ', why: 'letters of Z' },
        { text: 'xy', why: 'subsquare letters beyond R' },
        { text: '@N', why: 'the character before A' },
        { text: 'E[', why: 'the character after Z' },
        { text: '`n', why: 'the character before a' },
        { text: 'e{', why: 'the character after z' },
        { text: '8N', why: 'a digit first' },
        { text: 'E8', why: 'a digit second' },
        { text: '80', why: 'a square without a field' },
        { text: 'E-', why: 'a hyphen' },
        { text: 'ÉN', why: 'a non-ASCII letter' },
        { text: 'ıN', why: 'a dotless i, which uppercases to I' },
        { text: 'ＥN', why: 'a fullwidth letter' },
        { text: 'E N', why: 'inner whitespace' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })

      it('quotes the trimmed text as it was typed', () => {
        const parse = () => GridSquare.parse('  sn \n')

        expect(parse).toThrow(invalidMessageFor('sn'))
      })
    })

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

    describe('with a field, a square, a subsquare and an extended square', () => {
      it.each(EXTENDED_SQUARES)('reads %s', text => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(text)
      })
    })

    describe('with a field, a square, a subsquare and both extended pairs', () => {
      it.each(EXTENDED_SUBSQUARES)('reads %s', text => {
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

    describe('with extended square digits at the ends of 0 to 9', () => {
      it.each(['EN80ab09', 'EN80ab90', 'EN80ab09cd', 'EN80ab90cd'])(
        'reads %s',
        text => {
          const grid = GridSquare.parse(text)

          expect(grid.toString()).toBe(text)
        }
      )
    })

    describe('with extended subsquare letters at the ends of a to x', () => {
      it.each([
        { text: 'EN80ab12ax', expected: 'EN80ab12ax' },
        { text: 'EN80ab12xa', expected: 'EN80ab12xa' },
        { text: 'EN80ab12AX', expected: 'EN80ab12ax' },
        { text: 'EN80ab12XA', expected: 'EN80ab12xa' }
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
        { text: 'SN80ab', why: 'a first letter of S with a subsquare' },
        {
          text: 'SN80ab12',
          why: 'a first letter of S with an extended square'
        },
        {
          text: 'SN80ab12cd',
          why: 'a first letter of S with an extended subsquare'
        }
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
        { text: 'EN80YA', why: 'an uppercase first letter of Y' },
        { text: 'EN80ay12', why: 'a second letter of y before more pairs' },
        { text: 'EN80ya12cd', why: 'a first letter of y before more pairs' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with an extended subsquare letter beyond X', () => {
      it.each([
        { text: 'EN80ab12ay', why: 'a second letter of y' },
        { text: 'EN80ab12ya', why: 'a first letter of y' },
        { text: 'EN80ab12za', why: 'a first letter of z' },
        { text: 'EN80ab12AY', why: 'an uppercase second letter of Y' },
        { text: 'EN80ab12YA', why: 'an uppercase first letter of Y' }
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
        { text: 'EN80A[', why: 'the character after Z in the subsquare' },
        {
          text: 'EN80ab/0',
          why: 'the character before 0 in the extended square'
        },
        {
          text: 'EN80ab1:',
          why: 'the character after 9 in the extended square'
        },
        {
          text: 'EN80ab12`d',
          why: 'the character before a in the extended subsquare'
        },
        {
          text: 'EN80ab12c{',
          why: 'the character after z in the extended subsquare'
        },
        {
          text: 'EN80ab12@d',
          why: 'the character before A in the extended subsquare'
        },
        {
          text: 'EN80ab12C[',
          why: 'the character after Z in the extended subsquare'
        }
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
        { text: 'EN80abc2', why: 'a letter first in the extended square' },
        { text: 'EN80ab1c', why: 'a letter second in the extended square' },
        {
          text: 'EN80ab123d',
          why: 'a digit first in the extended subsquare'
        },
        {
          text: 'EN80ab12c4',
          why: 'a digit second in the extended subsquare'
        },
        {
          text: 'EN801234',
          why: 'an extended square in place of the subsquare'
        },
        {
          text: 'EN8012cd',
          why: 'an extended square with no subsquare before it'
        },
        {
          text: 'EN80abcd',
          why: 'an extended subsquare with no extended square before it'
        },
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

    describe('with a length other than 2, 4, 6, 8 or 10', () => {
      it.each([
        { text: 'E', length: 1 },
        { text: 'EN8', length: 3 },
        { text: 'EN80a', length: 5 },
        { text: 'EN80ab1', length: 7 },
        { text: 'EN80ab12c', length: 9 },
        { text: 'EN80ab12cd3', length: 11 },
        { text: 'EN80ab12cd34', length: 12 },
        { text: 'EN80ab12cdef', length: 12 }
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
        { text: 'EN٨0', why: 'a non-ASCII digit' },
        {
          text: 'EN80ab 12',
          why: 'inner whitespace before the extended square'
        },
        {
          text: 'EN80ab12 cd',
          why: 'inner whitespace before the extended subsquare'
        },
        { text: 'EN80ab٨0', why: 'a non-ASCII extended square digit' },
        { text: 'EN80ab12äd', why: 'a non-ASCII extended subsquare letter' },
        {
          text: 'EN80ab12Ka',
          why: 'a Kelvin sign in the extended subsquare, which lowercases to k'
        }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => GridSquare.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })

      it('quotes the trimmed text as it was typed', () => {
        const parse = () => GridSquare.parse('  en80ay \n')

        expect(parse).toThrow(invalidMessageFor('en80ay'))
      })
    })

    describe('with a value that is not text', () => {
      it.each<{ value: unknown; given: string; what: string }>([
        { value: 42, given: '42', what: 'a number' },
        { value: 0, given: '0', what: 'zero' },
        { value: true, given: 'true', what: 'true' },
        { value: false, given: 'false', what: 'false' },
        { value: null, given: 'null', what: 'null' },
        { value: undefined, given: 'undefined', what: 'undefined' },
        { value: [], given: 'an array', what: 'an empty array' },
        {
          value: ['FN31'],
          given: 'an array',
          what: 'an array of a grid square'
        },
        {
          value: ['FN', '31', 'pr'],
          given: 'an array',
          what: 'an array of three strings'
        },
        { value: {}, given: 'an object', what: 'an empty object' },
        {
          value: { grid: 'FN31' },
          given: 'an object',
          what: 'an object holding a grid square'
        },
        {
          value: { toString: () => 'FN31' },
          given: 'an object',
          what: 'an object that converts to a grid square'
        }
      ])('throws for $what', ({ value, given }) => {
        const parse = () => GridSquare.parse(value)

        expect(parse).toThrow(notTextMessageFor(given))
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
        { text: ' \t EN \n', expected: 'EN' },
        { text: ' rr ', expected: 'RR' },
        { text: ' \t EN80 \n', expected: 'EN80' },
        { text: ' \t EN80ab \n', expected: 'EN80ab' },
        { text: ' \t EN80ab12 \n', expected: 'EN80ab12' },
        { text: ' \t EN80ab12cd \n', expected: 'EN80ab12cd' }
      ])('trims it from $expected', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with a lowercase field', () => {
      it.each([
        { text: 'fn', expected: 'FN' },
        { text: 'fN', expected: 'FN' },
        { text: 'Fn', expected: 'FN' },
        { text: 'en80', expected: 'EN80' },
        { text: 'eN80', expected: 'EN80' },
        { text: 'En80', expected: 'EN80' },
        { text: 'en80ab', expected: 'EN80ab' },
        { text: 'en80ab12', expected: 'EN80ab12' },
        { text: 'en80ab12cd', expected: 'EN80ab12cd' }
      ])('uppercases $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with an uppercase subsquare', () => {
      it.each([
        { text: 'EN80AB', expected: 'EN80ab' },
        { text: 'EN80Ab', expected: 'EN80ab' },
        { text: 'EN80aB', expected: 'EN80ab' },
        { text: 'EN80AB12', expected: 'EN80ab12' },
        { text: 'EN80AB12cd', expected: 'EN80ab12cd' }
      ])('lowercases $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        expect(grid.toString()).toBe(expected)
      })
    })

    describe('with an uppercase extended subsquare', () => {
      it.each([
        { text: 'EN80ab12CD', expected: 'EN80ab12cd' },
        { text: 'EN80ab12Cd', expected: 'EN80ab12cd' },
        { text: 'EN80ab12cD', expected: 'EN80ab12cd' }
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

      it('normalizes them all with an extended subsquare', () => {
        const grid = GridSquare.parse('  en80AB12CD ')

        expect(grid.toString()).toBe('EN80ab12cd')
      })
    })
  })

  describe('toString', () => {
    it('returns the normalized text', () => {
      const grid = GridSquare.parse(' en80AB ')

      const text = grid.toString()

      expect(text).toBe('EN80ab')
    })

    it('returns the whole normalized locator with an extended subsquare', () => {
      const grid = GridSquare.parse(' en80AB12CD ')

      const text = grid.toString()

      expect(text).toBe('EN80ab12cd')
    })
  })

  describe('toJSON', () => {
    it('returns the normalized field alone', () => {
      const grid = GridSquare.parse(' fn ')

      const json = grid.toJSON()

      expect(json).toBe('FN')
    })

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

    it('returns the whole normalized locator with an extended square', () => {
      const grid = GridSquare.parse(' en80AB12 ')

      const json = grid.toJSON()

      expect(json).toBe('EN80ab12')
    })

    it('returns the whole normalized locator with an extended subsquare', () => {
      const grid = GridSquare.parse(' en80AB12CD ')

      const json = grid.toJSON()

      expect(json).toBe('EN80ab12cd')
    })
  })

  describe('field', () => {
    describe('with a field alone', () => {
      it.each([
        { text: 'EN', expected: 'EN' },
        { text: 'AA', expected: 'AA' },
        { text: 'RR', expected: 'RR' },
        { text: ' fn ', expected: 'FN' }
      ])('returns $expected for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const field = grid.field

        expect(field).toBe(expected)
      })
    })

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

    describe('with an extended square', () => {
      it.each([
        { text: 'EN80ab12', expected: 'EN' },
        { text: 'AA00aa00', expected: 'AA' },
        { text: 'RR99xx99', expected: 'RR' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const field = grid.field

        expect(field).toBe(expected)
      })
    })

    describe('with an extended subsquare', () => {
      it.each([
        { text: 'EN80ab12cd', expected: 'EN' },
        { text: 'AA00aa00aa', expected: 'AA' },
        { text: 'RR99xx99xx', expected: 'RR' },
        { text: 'en80AB12CD', expected: 'EN' }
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
    describe('with a field alone', () => {
      it.each(FIELDS)('returns null for %s', text => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square).toBeNull()
      })
    })

    describe('with a field and a square', () => {
      it.each(SQUARES)('returns a grid square of %s', text => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square?.toString()).toBe(text)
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

        expect(square?.toString()).toBe(expected)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab')

        const square = grid.square

        expect(square).toBeInstanceOf(GridSquare)
      })

      it('returns a grid square without a subsquare', () => {
        const grid = GridSquare.parse('EN80ab')

        const square = grid.square

        expect(square?.subsquare).toBeNull()
      })
    })

    describe('with an extended square', () => {
      it.each([
        { text: 'EN80ab12', expected: 'EN80' },
        { text: 'AA00aa00', expected: 'AA00' },
        { text: 'RR99xx99', expected: 'RR99' },
        { text: 'JO01xa90', expected: 'JO01' },
        { text: 'FN31pr45', expected: 'FN31' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square?.toString()).toBe(expected)
      })

      it('returns a grid square without a subsquare', () => {
        const grid = GridSquare.parse('EN80ab12')

        const square = grid.square

        expect(square?.subsquare).toBeNull()
      })
    })

    describe('with an extended subsquare', () => {
      it.each([
        { text: 'EN80ab12cd', expected: 'EN80' },
        { text: 'AA00aa00aa', expected: 'AA00' },
        { text: 'RR99xx99xx', expected: 'RR99' },
        { text: 'JO01xa90xa', expected: 'JO01' },
        { text: 'FN31pr45ab', expected: 'FN31' },
        { text: ' en80AB12CD ', expected: 'EN80' }
      ])('returns $expected for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const square = grid.square

        expect(square?.toString()).toBe(expected)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab12cd')

        const square = grid.square

        expect(square).toBeInstanceOf(GridSquare)
      })

      it('returns a grid square without a subsquare', () => {
        const grid = GridSquare.parse('EN80ab12cd')

        const square = grid.square

        expect(square?.subsquare).toBeNull()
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

        expect(square?.toString()).toBe(expected)
      })
    })
  })

  describe('subsquare', () => {
    describe('with a field alone', () => {
      it.each(FIELDS)('returns null for %s', text => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare).toBeNull()
      })
    })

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

    describe('with an extended square', () => {
      it.each([
        { text: 'EN80ab12', expected: 'EN80ab' },
        { text: 'AA00aa00', expected: 'AA00aa' },
        { text: 'RR99xx99', expected: 'RR99xx' },
        { text: 'JO01xa90', expected: 'JO01xa' },
        { text: 'FN31pr45', expected: 'FN31pr' }
      ])('returns $expected for $text', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare?.toString()).toBe(expected)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab12')

        const subsquare = grid.subsquare

        expect(subsquare).toBeInstanceOf(GridSquare)
      })
    })

    describe('with an extended subsquare', () => {
      it.each([
        { text: 'EN80ab12cd', expected: 'EN80ab' },
        { text: 'AA00aa00aa', expected: 'AA00aa' },
        { text: 'RR99xx99xx', expected: 'RR99xx' },
        { text: 'JO01xa90xa', expected: 'JO01xa' },
        { text: 'FN31pr45ab', expected: 'FN31pr' },
        { text: ' en80AB12CD ', expected: 'EN80ab' }
      ])('returns $expected for "$text"', ({ text, expected }) => {
        const grid = GridSquare.parse(text)

        const subsquare = grid.subsquare

        expect(subsquare?.toString()).toBe(expected)
      })

      it('returns a GridSquare', () => {
        const grid = GridSquare.parse('EN80ab12cd')

        const subsquare = grid.subsquare

        expect(subsquare).toBeInstanceOf(GridSquare)
      })

      it('returns a subsquare whose own subsquare is itself', () => {
        const grid = GridSquare.parse('EN80ab12cd')

        const subsquare = grid.subsquare

        expect(subsquare?.subsquare?.toString()).toBe('EN80ab')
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
