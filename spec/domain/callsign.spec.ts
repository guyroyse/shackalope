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

    it('serializes as a plain JSON string', () => {
      const call = Callsign.parse(' kh6/w1aw ')

      const json = JSON.stringify({ call })

      expect(json).toBe('{"call":"KH6/W1AW"}')
    })
  })
})
