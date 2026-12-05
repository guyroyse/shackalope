import { describe, expect, it } from 'vitest'

import { Frequency } from '@domain/frequency'

const BLANK_MESSAGE = "a frequency can't be blank"
const MAX_HERTZ = 9007199254740991
const A_FREQUENCY_IN_HERTZ = 14074000

const WHOLE_POSITIVE_HERTZ = 'a whole, positive number of hertz'

function hertzErrorFor(rendered: string): Error {
  return new Error(
    `a frequency must be ${WHOLE_POSITIVE_HERTZ}, not ${rendered}`
  )
}

function invalidMessageFor(text: string): Error {
  return new Error(`"${text}" doesn't look like a frequency`)
}

function outOfRangeMessageFor(text: string): Error {
  return new Error(`"${text}" isn't ${WHOLE_POSITIVE_HERTZ}`)
}

describe('Frequency', () => {
  describe('hertz', () => {
    describe('with a whole number from 1 to the largest safe integer', () => {
      it.each([
        { hertz: 1, why: 'the smallest frequency' },
        { hertz: 2, why: 'just above the smallest frequency' },
        { hertz: 800, why: 'a frequency below 1 kHz' },
        { hertz: A_FREQUENCY_IN_HERTZ, why: 'a typical frequency' },
        { hertz: MAX_HERTZ - 1, why: 'just below the largest frequency' },
        { hertz: MAX_HERTZ, why: 'the largest frequency' }
      ])('keeps $why ($hertz)', ({ hertz }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.hertz).toBe(hertz)
      })

      it('returns a Frequency', () => {
        const frequency = Frequency.hertz(A_FREQUENCY_IN_HERTZ)

        expect(frequency).toBeInstanceOf(Frequency)
      })
    })

    describe('with zero or a negative number', () => {
      it.each([
        { hertz: 0, rendered: '0' },
        { hertz: -0, rendered: '0' },
        { hertz: -1, rendered: '-1' },
        { hertz: -A_FREQUENCY_IN_HERTZ, rendered: '-14074000' },
        { hertz: -MAX_HERTZ, rendered: '-9007199254740991' }
      ])('throws for $rendered', ({ hertz, rendered }) => {
        const make = () => Frequency.hertz(hertz)

        expect(make).toThrow(hertzErrorFor(rendered))
      })
    })

    describe('with a number that is not whole', () => {
      it.each([
        { hertz: 5e-324, rendered: '5e-324' },
        { hertz: 0.5, rendered: '0.5' },
        { hertz: 0.999999, rendered: '0.999999' },
        { hertz: 1.5, rendered: '1.5' },
        { hertz: 14074000.1, rendered: '14074000.1' },
        { hertz: -0.5, rendered: '-0.5' }
      ])('throws for $rendered', ({ hertz, rendered }) => {
        const make = () => Frequency.hertz(hertz)

        expect(make).toThrow(hertzErrorFor(rendered))
      })
    })

    describe('with a number beyond the largest safe integer', () => {
      it.each([
        { hertz: MAX_HERTZ + 1, rendered: '9007199254740992' },
        { hertz: MAX_HERTZ + 3, rendered: '9007199254740994' },
        { hertz: 1e21, rendered: '1e+21' },
        { hertz: Number.MAX_VALUE, rendered: '1.7976931348623157e+308' }
      ])('throws for $rendered', ({ hertz, rendered }) => {
        const make = () => Frequency.hertz(hertz)

        expect(make).toThrow(hertzErrorFor(rendered))
      })
    })

    describe('with a number that is not finite', () => {
      it.each([
        { hertz: NaN, rendered: 'NaN' },
        { hertz: Infinity, rendered: 'Infinity' },
        { hertz: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ hertz, rendered }) => {
        const make = () => Frequency.hertz(hertz)

        expect(make).toThrow(hertzErrorFor(rendered))
      })
    })
  })

  describe('parse', () => {
    describe('with a whole number and a unit', () => {
      it.each([
        { text: '800 Hz', expected: 800 },
        { text: '1 Hz', expected: 1 },
        { text: '7 kHz', expected: 7000 },
        { text: '7 MHz', expected: 7000000 },
        { text: '7 GHz', expected: 7000000000 },
        { text: '14074 kHz', expected: 14074000 },
        { text: '9007199254740991 Hz', expected: MAX_HERTZ }
      ])('reads $text as $expected Hz', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.hertz).toBe(expected)
      })
    })

    describe('with a decimal number and a unit', () => {
      it.each([
        { text: '14.074 MHz', expected: 14074000 },
        { text: '1.7 MHz', expected: 1700000 },
        { text: '475.5 kHz', expected: 475500 },
        { text: '1.296 GHz', expected: 1296000000 },
        { text: '0.4755 MHz', expected: 475500 },
        { text: '0.001 kHz', expected: 1 },
        { text: '0.000001 MHz', expected: 1 },
        { text: '0.000000001 GHz', expected: 1 },
        { text: '0.0000008 GHz', expected: 800 }
      ])('reads $text as $expected Hz', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.hertz).toBe(expected)
      })
    })

    describe('with a decimal that float multiplication gets wrong', () => {
      it.each([
        { text: '4.1 MHz', expected: 4100000 },
        { text: '1.000000001 GHz', expected: 1000000001 },
        { text: '9007199.254740991 GHz', expected: MAX_HERTZ },
        { text: '9007199254.740001 MHz', expected: 9007199254740001 }
      ])('reads $text as exactly $expected Hz', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.hertz).toBe(expected)
      })
    })

    describe('with trailing zeros past hertz precision', () => {
      it.each([
        { text: '14.074000000 MHz', expected: 14074000 },
        { text: '7.000 Hz', expected: 7 },
        { text: '7.0 Hz', expected: 7 },
        { text: '1.0000000010 GHz', expected: 1000000001 },
        { text: '1.000000000000 GHz', expected: 1000000000 }
      ])('reads $text as $expected Hz', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.hertz).toBe(expected)
      })
    })

    describe('with leading zeros', () => {
      it.each([
        { text: '007 MHz', expected: 7000000 },
        { text: '00.5 kHz', expected: 500 }
      ])('reads $text as $expected Hz', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.hertz).toBe(expected)
      })
    })

    describe('with surrounding whitespace', () => {
      it('trims it', () => {
        const frequency = Frequency.parse(' \t 14.074 MHz \n')

        expect(frequency.hertz).toBe(14074000)
      })
    })

    describe('with blank text', () => {
      it.each([
        { text: '', what: 'an empty string' },
        { text: ' ', what: 'one space' },
        { text: ' \t\n ', what: 'mixed whitespace' }
      ])('throws for $what', ({ text }) => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(new Error(BLANK_MESSAGE))
      })
    })

    describe('without a unit', () => {
      it.each(['14.074', '7', '14074000', '14.074 ', 'MHz'])(
        'throws for "%s"',
        text => {
          const parse = () => Frequency.parse(text)

          expect(parse).toThrow(invalidMessageFor(text.trim()))
        }
      )
    })

    describe('with a unit other than Hz, kHz, MHz or GHz as written', () => {
      it.each([
        { text: '14.074 mhz', why: 'lowercase mhz' },
        { text: '14.074 MHZ', why: 'uppercase MHZ' },
        { text: '14.074 Mhz', why: 'Mhz' },
        { text: '14.074 mHz', why: 'millihertz' },
        { text: '475.5 khz', why: 'lowercase khz' },
        { text: '475.5 KHz', why: 'an uppercase K' },
        { text: '475.5 kHZ', why: 'kHZ' },
        { text: '800 hz', why: 'lowercase hz' },
        { text: '800 HZ', why: 'uppercase HZ' },
        { text: '1.296 ghz', why: 'lowercase ghz' },
        { text: '1.296 GHZ', why: 'uppercase GHZ' },
        { text: '1 THz', why: 'terahertz' },
        { text: '14.074 M', why: 'a bare prefix' },
        { text: '14.074 MHz MHz', why: 'a repeated unit' },
        { text: '14.074 MHzs', why: 'a unit with extra letters' },
        { text: '14.074 m', why: 'metres' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('without a single space before the unit', () => {
      it.each([
        { text: '14.074MHz', why: 'no space' },
        { text: '14.074  MHz', why: 'two spaces' },
        { text: '14.074\tMHz', why: 'a tab' },
        { text: '14.074 MHz', why: 'a non-breaking space' },
        { text: '14.074\nMHz', why: 'a newline' }
      ])('throws for $why', ({ text }) => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(invalidMessageFor(text))
      })
    })

    describe('with a sign', () => {
      it.each(['+14.074 MHz', '-14.074 MHz', '-0 MHz', '+1 Hz'])(
        'throws for %s',
        text => {
          const parse = () => Frequency.parse(text)

          expect(parse).toThrow(invalidMessageFor(text))
        }
      )
    })

    describe('with an exponent', () => {
      it.each(['1e6 Hz', '1E6 Hz', '1.4074e1 MHz', '14074e-3 kHz'])(
        'throws for %s',
        text => {
          const parse = () => Frequency.parse(text)

          expect(parse).toThrow(invalidMessageFor(text))
        }
      )
    })

    describe('with a malformed number', () => {
      it.each([
        { text: '.5 MHz', why: 'no digits before the point' },
        { text: '14. MHz', why: 'no digits after the point' },
        { text: '. MHz', why: 'a point alone' },
        { text: '14.0.74 MHz', why: 'two points' },
        { text: '14,074 MHz', why: 'a decimal comma' },
        { text: '14 074 kHz', why: 'a space between digits' },
        { text: '14_074 kHz', why: 'an underscore between digits' },
        { text: '0x10 Hz', why: 'a hexadecimal number' },
        { text: 'Infinity Hz', why: 'Infinity' },
        { text: 'NaN Hz', why: 'NaN' },
        { text: 'seven MHz', why: 'a word' },
        { text: '١٤ MHz', why: 'non-ASCII digits' },
        { text: '１４ MHz', why: 'fullwidth digits' },
        { text: ' MHz 14', why: 'the unit before the number' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(invalidMessageFor(text.trim()))
      })

      it('quotes the trimmed text as it was typed', () => {
        const parse = () => Frequency.parse('  14.074 mhz \n')

        expect(parse).toThrow(invalidMessageFor('14.074 mhz'))
      })
    })

    describe('with a value that is not a whole number of hertz', () => {
      it.each([
        { text: '1.2345678 MHz', why: 'a tenth of a hertz in MHz' },
        { text: '0.5 Hz', why: 'half a hertz' },
        { text: '1.5 Hz', why: 'one and a half hertz' },
        { text: '0.0001 kHz', why: 'a tenth of a hertz in kHz' },
        { text: '14.0740001 MHz', why: 'a tenth of a hertz past 14.074 MHz' },
        { text: '1.0000000001 GHz', why: 'a tenth of a hertz in GHz' },
        { text: '0.0000000001 GHz', why: 'a tenth of a hertz, with no whole' },
        { text: '7.00000000000001 Hz', why: 'a far-off fraction' }
      ])('throws for $why ($text)', ({ text }) => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(outOfRangeMessageFor(text))
      })
    })

    describe('with zero', () => {
      it.each(['0 MHz', '0.000 kHz', '0 Hz', '00 Hz', '0.0 GHz'])(
        'throws for %s',
        text => {
          const parse = () => Frequency.parse(text)

          expect(parse).toThrow(outOfRangeMessageFor(text))
        }
      )
    })

    describe('with a value beyond the largest safe integer of hertz', () => {
      it.each([
        '9007199254740992 Hz',
        '9007199.254740992 GHz',
        '9007199254740.992 kHz',
        '9007200 GHz',
        '99999999999999999999 Hz'
      ])('throws for %s', text => {
        const parse = () => Frequency.parse(text)

        expect(parse).toThrow(outOfRangeMessageFor(text))
      })
    })

    describe('with an out-of-range value and surrounding whitespace', () => {
      it('quotes the trimmed text', () => {
        const parse = () => Frequency.parse(' 0.5 Hz\t')

        expect(parse).toThrow(outOfRangeMessageFor('0.5 Hz'))
      })
    })
  })

  describe('toString', () => {
    describe('with a value below 1 kHz', () => {
      it.each([
        { hertz: 1, expected: '1 Hz' },
        { hertz: 10, expected: '10 Hz' },
        { hertz: 800, expected: '800 Hz' },
        { hertz: 999, expected: '999 Hz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.toString()).toBe(expected)
      })
    })

    describe('with a value from 1 kHz to below 1 MHz', () => {
      it.each([
        { hertz: 1000, expected: '1 kHz' },
        { hertz: 1001, expected: '1.001 kHz' },
        { hertz: 1010, expected: '1.01 kHz' },
        { hertz: 10000, expected: '10 kHz' },
        { hertz: 475500, expected: '475.5 kHz' },
        { hertz: 999999, expected: '999.999 kHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.toString()).toBe(expected)
      })
    })

    describe('with a value from 1 MHz to below 1 GHz', () => {
      it.each([
        { hertz: 1000000, expected: '1 MHz' },
        { hertz: 1000001, expected: '1.000001 MHz' },
        { hertz: 1000500, expected: '1.0005 MHz' },
        { hertz: 1700000, expected: '1.7 MHz' },
        { hertz: 4100000, expected: '4.1 MHz' },
        { hertz: 7000000, expected: '7 MHz' },
        { hertz: 14074000, expected: '14.074 MHz' },
        { hertz: 144390000, expected: '144.39 MHz' },
        { hertz: 999999999, expected: '999.999999 MHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.toString()).toBe(expected)
      })
    })

    describe('with a value of 1 GHz or more', () => {
      it.each([
        { hertz: 1000000000, expected: '1 GHz' },
        { hertz: 1000000001, expected: '1.000000001 GHz' },
        { hertz: 1296000000, expected: '1.296 GHz' },
        { hertz: 1200000000000, expected: '1200 GHz' },
        { hertz: 9007199254740001, expected: '9007199.254740001 GHz' },
        { hertz: MAX_HERTZ, expected: '9007199.254740991 GHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.toString()).toBe(expected)
      })
    })

    describe('with a parsed value', () => {
      it.each([
        { text: '14.074000000 MHz', expected: '14.074 MHz' },
        { text: '14074 kHz', expected: '14.074 MHz' },
        { text: '0.0000008 GHz', expected: '800 Hz' },
        { text: '007.0 MHz', expected: '7 MHz' }
      ])('writes $text as $expected', ({ text, expected }) => {
        const frequency = Frequency.parse(text)

        expect(frequency.toString()).toBe(expected)
      })
    })
  })

  describe('format', () => {
    describe('with Hz', () => {
      it.each([
        { hertz: 1, expected: '1 Hz' },
        { hertz: 1000, expected: '1000 Hz' },
        { hertz: 14074000, expected: '14074000 Hz' },
        { hertz: MAX_HERTZ, expected: '9007199254740991 Hz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.format('Hz')).toBe(expected)
      })
    })

    describe('with kHz', () => {
      it.each([
        { hertz: 1, expected: '0.001 kHz' },
        { hertz: 800, expected: '0.8 kHz' },
        { hertz: 1000, expected: '1 kHz' },
        { hertz: 475500, expected: '475.5 kHz' },
        { hertz: 14074000, expected: '14074 kHz' },
        { hertz: 1296000001, expected: '1296000.001 kHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.format('kHz')).toBe(expected)
      })
    })

    describe('with MHz', () => {
      it.each([
        { hertz: 1, expected: '0.000001 MHz' },
        { hertz: 123, expected: '0.000123 MHz' },
        { hertz: 475500, expected: '0.4755 MHz' },
        { hertz: 1000000, expected: '1 MHz' },
        { hertz: 14074000, expected: '14.074 MHz' },
        { hertz: 1296000000, expected: '1296 MHz' },
        { hertz: 9007199254740001, expected: '9007199254.740001 MHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.format('MHz')).toBe(expected)
      })
    })

    describe('with GHz', () => {
      it.each([
        { hertz: 1, expected: '0.000000001 GHz' },
        { hertz: 123, expected: '0.000000123 GHz' },
        { hertz: 800, expected: '0.0000008 GHz' },
        { hertz: 14074000, expected: '0.014074 GHz' },
        { hertz: 1000000000, expected: '1 GHz' },
        { hertz: 1296000000, expected: '1.296 GHz' },
        { hertz: 9007199254740001, expected: '9007199.254740001 GHz' }
      ])('writes $hertz as $expected', ({ hertz, expected }) => {
        const frequency = Frequency.hertz(hertz)

        expect(frequency.format('GHz')).toBe(expected)
      })
    })
  })

  describe('toJSON', () => {
    it('returns the hertz as a number', () => {
      const frequency = Frequency.hertz(A_FREQUENCY_IN_HERTZ)

      const json = frequency.toJSON()

      expect(json).toBe(A_FREQUENCY_IN_HERTZ)
    })

    it('serializes as a JSON number', () => {
      const frequency = Frequency.parse('14.074 MHz')

      const json = JSON.stringify({ frequency })

      expect(json).toBe('{"frequency":14074000}')
    })
  })

  describe('parse of toString', () => {
    it.each([
      1,
      999,
      1000,
      1001,
      475500,
      1000500,
      1700000,
      14074000,
      999999999,
      1000000001,
      1296000000,
      9007199254740001,
      MAX_HERTZ
    ])('gives back %d Hz', hertz => {
      const text = Frequency.hertz(hertz).toString()

      const frequency = Frequency.parse(text)

      expect(frequency.hertz).toBe(hertz)
    })
  })
})
