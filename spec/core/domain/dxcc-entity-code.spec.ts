import { describe, expect, it } from 'vitest'

import { DXCC_EntityCode } from '@domain/dxcc-entity-code'

const NOT_WITHIN_AN_ENTITY = 0
const CANADA = 1
const UNITED_STATES = 291
const A_RECENT_ENTITY = 522
const A_FAR_FUTURE_ENTITY = Number.MAX_SAFE_INTEGER

function notANumberErrorFor(given: string): Error {
  return new Error(`a DXCC entity code must be a number, not ${given}`)
}

function notWholeErrorFor(rendered: string): Error {
  const rule = 'a whole number, zero or more'
  return new Error(`a DXCC entity code must be ${rule}, not ${rendered}`)
}

describe('DXCC_EntityCode', () => {
  describe('parse', () => {
    describe('with a whole number, zero or more', () => {
      it.each([
        { value: NOT_WITHIN_AN_ENTITY, what: 'zero, for no entity' },
        { value: CANADA, what: 'one, for Canada' },
        { value: UNITED_STATES, what: 'the United States' },
        { value: A_RECENT_ENTITY, what: 'a recent entity' },
        { value: A_FAR_FUTURE_ENTITY, what: 'the largest safe integer' }
      ])('reads $what ($value)', ({ value }) => {
        const code = DXCC_EntityCode.parse(value)

        expect(code.number).toBe(value)
      })

      it('returns a DXCC_EntityCode', () => {
        const code = DXCC_EntityCode.parse(UNITED_STATES)

        expect(code).toBeInstanceOf(DXCC_EntityCode)
      })
    })

    describe('with negative zero', () => {
      it('reads it as zero', () => {
        const code = DXCC_EntityCode.parse(-0)

        expect(code.number).toBe(0)
      })
    })

    describe('with a negative number', () => {
      it.each([
        { value: -1, rendered: '-1', what: 'just below zero' },
        { value: -UNITED_STATES, rendered: '-291', what: 'a negated code' },
        { value: -0.5, rendered: '-0.5', what: 'a negative fraction' }
      ])('throws for $what ($rendered)', ({ value, rendered }) => {
        const parse = () => DXCC_EntityCode.parse(value)

        expect(parse).toThrow(notWholeErrorFor(rendered))
      })
    })

    describe('with a fractional part', () => {
      it.each([
        { value: 0.5, rendered: '0.5', what: 'between zero and one' },
        { value: 1.5, rendered: '1.5', what: 'between one and two' },
        { value: 291.25, rendered: '291.25', what: 'a fraction of a code' },
        { value: 291.000001, rendered: '291.000001', what: 'a tiny fraction' }
      ])('throws for $what ($rendered)', ({ value, rendered }) => {
        const parse = () => DXCC_EntityCode.parse(value)

        expect(parse).toThrow(notWholeErrorFor(rendered))
      })
    })

    describe('with a number that is not finite', () => {
      it.each([
        { value: NaN, rendered: 'NaN' },
        { value: Infinity, rendered: 'Infinity' },
        { value: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ value, rendered }) => {
        const parse = () => DXCC_EntityCode.parse(value)

        expect(parse).toThrow(notWholeErrorFor(rendered))
      })
    })

    describe('with a value that is not a number', () => {
      it.each([
        { value: '291', given: '291', what: 'numeric text' },
        { value: 'K', given: 'K', what: 'text' },
        { value: 291n, given: '291', what: 'a bigint' },
        { value: true, given: 'true', what: 'a boolean' },
        { value: null, given: 'null', what: 'null' },
        { value: undefined, given: 'undefined', what: 'undefined' },
        { value: [], given: 'an array', what: 'an empty array' },
        { value: [291], given: 'an array', what: 'an array of a code' },
        { value: {}, given: 'an object', what: 'an empty object' },
        { value: { dxcc: 291 }, given: 'an object', what: 'an object' },
        { value: new Number(291), given: 'an object', what: 'a boxed number' }
      ])('throws for $what, saying what was given', ({ value, given }) => {
        const parse = () => DXCC_EntityCode.parse(value)

        expect(parse).toThrow(notANumberErrorFor(given))
      })
    })
  })

  describe('number', () => {
    it('is the same for two codes parsed from the same number', () => {
      const codes = new Map([
        [DXCC_EntityCode.parse(UNITED_STATES).number, 'K']
      ])

      const prefix = codes.get(DXCC_EntityCode.parse(UNITED_STATES).number)

      expect(prefix).toBe('K')
    })
  })

  describe('toString', () => {
    it.each([
      { value: NOT_WITHIN_AN_ENTITY, text: '0' },
      { value: CANADA, text: '1' },
      { value: UNITED_STATES, text: '291' },
      { value: A_RECENT_ENTITY, text: '522' },
      { value: A_FAR_FUTURE_ENTITY, text: '9007199254740991' }
    ])('returns the digits $text', ({ value, text }) => {
      const code = DXCC_EntityCode.parse(value)

      expect(code.toString()).toBe(text)
    })

    it('returns 0 for negative zero', () => {
      const code = DXCC_EntityCode.parse(-0)

      expect(code.toString()).toBe('0')
    })
  })

  describe('toJSON', () => {
    it.each([NOT_WITHIN_AN_ENTITY, CANADA, UNITED_STATES, A_RECENT_ENTITY])(
      'returns the number %i',
      value => {
        const code = DXCC_EntityCode.parse(value)

        const json = code.toJSON()

        expect(json).toBe(value)
      }
    )

    it('serializes as a bare JSON number', () => {
      const dxcc = DXCC_EntityCode.parse(UNITED_STATES)

      const json = JSON.stringify({ dxcc })

      expect(json).toBe('{"dxcc":291}')
    })

    it('serializes zero as a bare JSON number', () => {
      const dxcc = DXCC_EntityCode.parse(NOT_WITHIN_AN_ENTITY)

      const json = JSON.stringify({ dxcc })

      expect(json).toBe('{"dxcc":0}')
    })
  })
})
