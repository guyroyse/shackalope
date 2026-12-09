import { describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'

const BLANK_MESSAGE = "a callsign can't be blank"

const BASE_CALLS = ['W1AW', 'K1A', '2E0ABC', '4U1UN', 'VK100WIA', 'GB13COL']
const PREFIXED_CALLS = ['KH6/W1AW', 'VE3/W1AW', '3D2/W1AW', 'A/W1AW']
const SUFFIXED_CALLS = [
  'W1AW/P',
  'W1AW/M',
  'W1AW/MM',
  'W1AW/AM',
  'W1AW/QRP',
  'W1AW/7'
]

const LONE_LETTER_PREFIXES = [...'BFGIKMNRW']
const PAIRED_LETTER_PREFIXES = [...'ACDEHJLOPQSTUVXYZ']
const TWO_CHARACTER_PREFIX_CALLS = [
  'VE3ABC',
  'DL1ABC',
  'KH6XYZ',
  'WA1ABC',
  'E71ABC',
  'H44AB',
  'T77C',
  'V31AB',
  '2E0ABC',
  '4U1UN',
  '9A1A',
  '3D2AB',
  '1A0KM'
]

type Parts = {
  prefix: string | null
  baseCall: string
  suffix: string | null
}

function partsOf(callsign: Callsign): Parts {
  const { prefix, baseCall, suffix } = callsign
  return { prefix, baseCall: baseCall.toString(), suffix }
}

describe('Callsign', () => {
  describe('parse', () => {
    describe('with a base call only', () => {
      it.each(BASE_CALLS)('reads %s', text => {
        const callsign = Callsign.parse(text)

        expect(callsign.toString()).toBe(text)
      })
    })

    describe('with a prefix', () => {
      it.each(PREFIXED_CALLS)('reads %s', text => {
        const callsign = Callsign.parse(text)

        expect(callsign.toString()).toBe(text)
      })
    })

    describe('with a suffix', () => {
      it.each(SUFFIXED_CALLS)('reads %s', text => {
        const callsign = Callsign.parse(text)

        expect(callsign.toString()).toBe(text)
      })
    })

    describe('with a prefix and a suffix', () => {
      it('reads them both', () => {
        const callsign = Callsign.parse('KH6/W1AW/P')

        expect(callsign.toString()).toBe('KH6/W1AW/P')
      })
    })

    describe('with two parts that read only as a prefix and a base call', () => {
      it('reads them as a prefix and a base call', () => {
        const callsign = Callsign.parse('ABCD/W1AW')

        expect(callsign.toString()).toBe('ABCD/W1AW')
      })
    })

    describe('with two parts that read only as a base call and a suffix', () => {
      it('reads them as a base call and a suffix', () => {
        const callsign = Callsign.parse('W1AW/ABCD')

        expect(callsign.toString()).toBe('W1AW/ABCD')
      })
    })

    describe('with a base call whose country prefix is a lone letter', () => {
      it.each(LONE_LETTER_PREFIXES)('reads %s1A', letter => {
        const callsign = Callsign.parse(`${letter}1A`)

        expect(callsign.toString()).toBe(`${letter}1A`)
      })
    })

    describe('with a base call whose country prefix is a letter that needs a partner', () => {
      it.each(PAIRED_LETTER_PREFIXES)('throws for %s1A', letter => {
        const parse = () => Callsign.parse(`${letter}1A`)

        expect(parse).toThrow(
          new Error(`"${letter}1A" doesn't look like a callsign`)
        )
      })
    })

    describe('with a base call whose country prefix has two characters', () => {
      it.each(TWO_CHARACTER_PREFIX_CALLS)('reads %s', text => {
        const callsign = Callsign.parse(text)

        expect(callsign.toString()).toBe(text)
      })
    })

    describe('with a base call whose country prefix has three characters', () => {
      it('reads it', () => {
        const callsign = Callsign.parse('3DA0RU')

        expect(callsign.toString()).toBe('3DA0RU')
      })
    })

    describe('with a base call that does not read as a country prefix, a digit and a group', () => {
      it.each([
        { text: 'ABC1', why: 'a base call ending in a digit' },
        { text: 'W1A1', why: 'a group ending in a digit' },
        { text: 'W12', why: 'a group of only a digit' },
        { text: 'KH6', why: 'no group after the digit' },
        { text: 'A1ABC', why: 'a lone letter that needs a partner' },
        { text: '22ABC', why: 'a country prefix of two digits' },
        { text: '0A1AB', why: 'a country prefix that starts with 0' },
        { text: 'ABC1D', why: 'a country prefix of three letters' },
        { text: '3DAB1C', why: 'a country prefix of four characters' },
        { text: 'KH6/VE3', why: 'two parts with no base call' },
        { text: 'VE3/KH6/W1AW', why: 'a prefix, a non-base call and a suffix' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => Callsign.parse(text)

        expect(parse).toThrow(
          new Error(`"${text}" doesn't look like a callsign`)
        )
      })
    })

    describe('with two parts where only the second is a base call', () => {
      it('reads them as a prefix and a base call', () => {
        const callsign = Callsign.parse('KH6/W1AW')

        expect(partsOf(callsign)).toEqual({
          prefix: 'KH6',
          baseCall: 'W1AW',
          suffix: null
        })
      })
    })

    describe('with two parts where only the first is a base call', () => {
      it.each([
        { text: 'W1AW/P', suffix: 'P' },
        { text: 'W1AW/KH6', suffix: 'KH6' },
        { text: 'W1AW/7', suffix: '7' }
      ])('reads $text as a base call and a suffix', ({ text, suffix }) => {
        const callsign = Callsign.parse(text)

        expect(partsOf(callsign)).toEqual({
          prefix: null,
          baseCall: 'W1AW',
          suffix
        })
      })
    })

    describe('with two parts that both fit both roles', () => {
      it('reads the longer second part as the base call', () => {
        const callsign = Callsign.parse('K1A/W1AW')

        expect(partsOf(callsign)).toEqual({
          prefix: 'K1A',
          baseCall: 'W1AW',
          suffix: null
        })
      })

      it('reads the longer first part as the base call', () => {
        const callsign = Callsign.parse('W1AW/K1A')

        expect(partsOf(callsign)).toEqual({
          prefix: null,
          baseCall: 'W1AW',
          suffix: 'K1A'
        })
      })
    })

    describe('with two parts of the same length that both fit both roles', () => {
      it.each([
        { text: 'K1AB/W1AW', prefix: 'K1AB', baseCall: 'W1AW' },
        { text: 'W1AW/K1AB', prefix: 'W1AW', baseCall: 'K1AB' }
      ])(
        'reads the first part of $text as the prefix',
        ({ text, prefix, baseCall }) => {
          const callsign = Callsign.parse(text)

          expect(partsOf(callsign)).toEqual({ prefix, baseCall, suffix: null })
        }
      )
    })

    describe('with three parts', () => {
      it('reads them as a prefix, a base call and a suffix', () => {
        const callsign = Callsign.parse('F/G3ABC/P')

        expect(partsOf(callsign)).toEqual({
          prefix: 'F',
          baseCall: 'G3ABC',
          suffix: 'P'
        })
      })
    })

    describe('with surrounding whitespace', () => {
      it('trims it', () => {
        const callsign = Callsign.parse(' \t W1AW \n')

        expect(callsign.toString()).toBe('W1AW')
      })
    })

    describe('with lowercase letters', () => {
      it('uppercases them', () => {
        const callsign = Callsign.parse('kh6/w1aw/qrp')

        expect(callsign.toString()).toBe('KH6/W1AW/QRP')
      })

      it('uppercases them after trimming', () => {
        const callsign = Callsign.parse('  w1aw ')

        expect(callsign.toString()).toBe('W1AW')
      })
    })

    describe('with a base call at its length limits', () => {
      it.each([
        { text: 'K1A', length: 3 },
        { text: 'VK100WIAXY', length: 10 }
      ])('reads one of $length characters', ({ text }) => {
        const callsign = Callsign.parse(text)

        expect(callsign.toString()).toBe(text)
      })
    })

    describe('with text that is not a callsign', () => {
      it.each([
        { text: 'ABC', why: 'a base call with no digit' },
        { text: '123', why: 'a base call with no letter' },
        { text: 'K1', why: 'a base call of 2 characters' },
        { text: 'VK100WIAXYZ', why: 'a base call of 11 characters' },
        { text: 'W1 AW', why: 'inner whitespace' },
        { text: 'W1-AW', why: 'a hyphen' },
        { text: 'W1ÄW', why: 'a letter outside A to Z' },
        { text: 'W1AW//P', why: 'an empty segment in the middle' },
        { text: '/W1AW', why: 'an empty prefix' },
        { text: 'W1AW/', why: 'an empty suffix' },
        { text: '/', why: 'a slash alone' },
        { text: 'ABCDE/W1AW', why: 'a prefix of 5 characters' },
        { text: 'W1AW/ABCDE', why: 'a suffix of 5 characters' },
        { text: 'ABCDE/W1AW/P', why: 'a prefix of 5 characters and a suffix' },
        {
          text: 'KH6/W1AW/ABCDE',
          why: 'a prefix and a suffix of 5 characters'
        },
        { text: 'KH6/K1/P', why: 'a prefix and a suffix around a short base' },
        { text: 'W1AW/P/M', why: 'two suffixes' },
        { text: 'VE3/KH6/W1AW/P', why: 'four parts' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => Callsign.parse(text)

        expect(parse).toThrow(
          new Error(`"${text}" doesn't look like a callsign`)
        )
      })

      it('quotes the trimmed text as it was typed', () => {
        const parse = () => Callsign.parse('  w1-aw ')

        expect(parse).toThrow(new Error(`"w1-aw" doesn't look like a callsign`))
      })
    })

    describe('with a value that is not text', () => {
      it.each([
        { value: 42, given: '42', what: 'a number' },
        { value: true, given: 'true', what: 'a boolean' },
        { value: null, given: 'null', what: 'null' },
        { value: undefined, given: 'undefined', what: 'undefined' },
        { value: [], given: 'an array', what: 'an empty array' },
        { value: ['W1AW'], given: 'an array', what: 'an array of a callsign' },
        { value: {}, given: 'an object', what: 'an empty object' },
        { value: { call: 'W1AW' }, given: 'an object', what: 'an object' }
      ])('throws for $what, saying what was given', ({ value, given }) => {
        const parse = () => Callsign.parse(value)

        expect(parse).toThrow(
          new Error(`a callsign must be text, not ${given}`)
        )
      })
    })

    describe('with blank text', () => {
      it.each([
        { text: '', what: 'an empty string' },
        { text: ' ', what: 'one space' },
        { text: ' \t\n ', what: 'mixed whitespace' }
      ])('throws for $what', ({ text }) => {
        const parse = () => Callsign.parse(text)

        expect(parse).toThrow(new Error(BLANK_MESSAGE))
      })
    })
  })

  describe('prefix', () => {
    it.each([
      { text: 'W1AW', what: 'a base call only' },
      { text: 'W1AW/P', what: 'a suffix only' }
    ])('is null for $what ($text)', ({ text }) => {
      const callsign = Callsign.parse(text)

      expect(callsign.prefix).toBeNull()
    })

    it('returns the prefix', () => {
      const callsign = Callsign.parse('KH6/W1AW')

      expect(callsign.prefix).toBe('KH6')
    })

    it('returns the prefix when there is a suffix too', () => {
      const callsign = Callsign.parse('KH6/W1AW/P')

      expect(callsign.prefix).toBe('KH6')
    })

    it('returns it normalized', () => {
      const callsign = Callsign.parse(' kh6/w1aw ')

      expect(callsign.prefix).toBe('KH6')
    })
  })

  describe('suffix', () => {
    it.each([
      { text: 'W1AW', what: 'a base call only' },
      { text: 'KH6/W1AW', what: 'a prefix only' }
    ])('is null for $what ($text)', ({ text }) => {
      const callsign = Callsign.parse(text)

      expect(callsign.suffix).toBeNull()
    })

    it('returns the suffix', () => {
      const callsign = Callsign.parse('W1AW/QRP')

      expect(callsign.suffix).toBe('QRP')
    })

    it('returns the suffix when there is a prefix too', () => {
      const callsign = Callsign.parse('KH6/W1AW/QRP')

      expect(callsign.suffix).toBe('QRP')
    })

    it('returns it normalized', () => {
      const callsign = Callsign.parse(' w1aw/qrp ')

      expect(callsign.suffix).toBe('QRP')
    })
  })

  describe('baseCall', () => {
    it('returns a callsign', () => {
      const callsign = Callsign.parse('KH6/W1AW/P')

      expect(callsign.baseCall).toBeInstanceOf(Callsign)
    })

    it.each([
      { text: 'W1AW', what: 'a base call only' },
      { text: 'KH6/W1AW', what: 'a prefix' },
      { text: 'W1AW/P', what: 'a suffix' },
      { text: 'KH6/W1AW/P', what: 'a prefix and a suffix' }
    ])('holds just the base call with $what ($text)', ({ text }) => {
      const callsign = Callsign.parse(text)

      expect(callsign.baseCall.toString()).toBe('W1AW')
    })

    it('holds it normalized', () => {
      const callsign = Callsign.parse(' kh6/w1aw/p ')

      expect(callsign.baseCall.toString()).toBe('W1AW')
    })

    it('has no prefix of its own', () => {
      const callsign = Callsign.parse('KH6/W1AW/P')

      expect(callsign.baseCall.prefix).toBeNull()
    })

    it('has no suffix of its own', () => {
      const callsign = Callsign.parse('KH6/W1AW/P')

      expect(callsign.baseCall.suffix).toBeNull()
    })
  })

  describe('toString', () => {
    it('returns the normalized text', () => {
      const callsign = Callsign.parse(' kh6/w1aw ')

      const text = callsign.toString()

      expect(text).toBe('KH6/W1AW')
    })
  })

  describe('toJSON', () => {
    it('returns the normalized text', () => {
      const callsign = Callsign.parse(' kh6/w1aw ')

      const json = callsign.toJSON()

      expect(json).toBe('KH6/W1AW')
    })

    it.each([
      { text: 'W1AW', what: 'a base call only' },
      { text: 'W1AW/P', what: 'a suffix' },
      { text: 'KH6/W1AW/P', what: 'a prefix and a suffix' }
    ])('joins the parts present with $what ($text)', ({ text }) => {
      const callsign = Callsign.parse(text)

      const json = callsign.toJSON()

      expect(json).toBe(text)
    })

    it('serializes as a plain JSON string', () => {
      const call = Callsign.parse(' kh6/w1aw ')

      const json = JSON.stringify({ call })

      expect(json).toBe('{"call":"KH6/W1AW"}')
    })
  })
})
