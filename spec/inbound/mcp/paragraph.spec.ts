import { describe, expect, it } from 'vitest'

import { paragraph } from '@inbound/mcp/paragraph'

const A_SENTENCE = 'Reads the station.'
const A_WORD = 'station'
const A_SYMBOL = Symbol('a symbol')

function templateOf(text: string): TemplateStringsArray {
  return Object.assign([text], { raw: [text] })
}

describe('paragraph', () => {
  describe('with no interpolations', () => {
    describe('with an empty template', () => {
      it('returns an empty string', () => {
        const text = paragraph``

        expect(text).toBe('')
      })
    })

    describe('with only whitespace', () => {
      it.each([
        { template: ' ', why: 'one space' },
        { template: '   ', why: 'three spaces' },
        { template: '\t', why: 'a tab' },
        { template: '\n', why: 'a newline' },
        { template: '\n    \t \n  ', why: 'mixed whitespace' }
      ])('returns an empty string for $why', ({ template }) => {
        const text = paragraph(templateOf(template))

        expect(text).toBe('')
      })

      it('returns an empty string for an indented, multi-line template', () => {
        const text = paragraph`
        `

        expect(text).toBe('')
      })
    })

    describe('with one line', () => {
      it('returns it unchanged', () => {
        const text = paragraph`Reads the station.`

        expect(text).toBe(A_SENTENCE)
      })

      it.each([
        { template: '  Reads the station.', why: 'leading spaces' },
        { template: 'Reads the station.  ', why: 'trailing spaces' },
        { template: '\tReads the station.\t', why: 'tabs at both ends' },
        { template: '\nReads the station.\n', why: 'newlines at both ends' }
      ])('removes $why', ({ template }) => {
        const text = paragraph(templateOf(template))

        expect(text).toBe(A_SENTENCE)
      })

      it.each([
        { template: 'Reads  the station.', why: 'two spaces' },
        { template: 'Reads   the station.', why: 'three spaces' },
        { template: 'Reads\tthe station.', why: 'a tab' },
        { template: 'Reads\t\t\tthe station.', why: 'three tabs' },
        { template: 'Reads \t the station.', why: 'spaces and a tab' },
        { template: 'Reads\nthe station.', why: 'a newline' },
        { template: 'Reads\r\nthe station.', why: 'a Windows newline' },
        { template: 'Reads\n\n\nthe station.', why: 'three newlines' },
        { template: 'Reads\n    the station.', why: 'a newline and indent' }
      ])('turns $why between words into one space', ({ template }) => {
        const text = paragraph(templateOf(template))

        expect(text).toBe(A_SENTENCE)
      })

      it('interprets escape sequences before collapsing whitespace', () => {
        const text = paragraph`Reads\n\tthe  station.`

        expect(text).toBe(A_SENTENCE)
      })
    })

    describe('with three lines', () => {
      it('joins them into one line with single spaces', () => {
        const text = paragraph`
          Reads the station: its callsign,
          operator, location and grid square,
          as plain text.
        `

        expect(text).toBe(
          'Reads the station: its callsign, operator, location and grid square, as plain text.'
        )
      })

      it('joins them when indented with tabs', () => {
        const text = paragraph`
\t\tReads the station:
\t\t\tits callsign
\t\tand grid square.
`

        expect(text).toBe('Reads the station: its callsign and grid square.')
      })

      it('joins them when separated by blank lines', () => {
        const text = paragraph`Reads the station.

          Returns its callsign.


          Returns its grid square.`

        expect(text).toBe(
          'Reads the station. Returns its callsign. Returns its grid square.'
        )
      })
    })
  })

  describe('with one interpolation', () => {
    it.each<{ value: unknown; expected: string; why: string }>([
      { value: A_WORD, expected: 'station', why: 'a string' },
      { value: 14074000, expected: '14074000', why: 'a number' },
      { value: 7.5, expected: '7.5', why: 'a fractional number' },
      { value: 0, expected: '0', why: 'zero' },
      { value: true, expected: 'true', why: 'true' },
      { value: false, expected: 'false', why: 'false' },
      { value: null, expected: 'null', why: 'null' },
      { value: undefined, expected: 'undefined', why: 'undefined' },
      { value: 10n, expected: '10', why: 'a bigint' },
      { value: [1, 2, 3], expected: '1,2,3', why: 'an array' },
      { value: {}, expected: '[object Object]', why: 'a plain object' },
      {
        value: { toString: () => 'a value' },
        expected: 'a value',
        why: 'an object with its own toString'
      },
      { value: A_SYMBOL, expected: 'Symbol(a symbol)', why: 'a symbol' }
    ])('inserts $why as String would give it', ({ value, expected }) => {
      const text = paragraph`Reads ${value} now.`

      expect(text).toBe(`Reads ${expected} now.`)
    })

    it('adds no whitespace around the value', () => {
      const text = paragraph`K${1}ABC`

      expect(text).toBe('K1ABC')
    })

    it('returns the value alone when it is the whole template', () => {
      const text = paragraph`${A_WORD}`

      expect(text).toBe(A_WORD)
    })

    it.each([
      { value: 'the  station', why: 'spaces' },
      { value: 'the\tstation', why: 'a tab' },
      { value: 'the\nstation', why: 'a newline' },
      { value: 'the\n    station', why: 'a newline and indent' },
      { value: 'the \t\n station', why: 'mixed whitespace' }
    ])('collapses $why inside the value', ({ value }) => {
      const text = paragraph`Reads ${value}.`

      expect(text).toBe(A_SENTENCE)
    })

    it('collapses whitespace that spans the edges of the value', () => {
      const text = paragraph`Reads ${'  the  '}  station.`

      expect(text).toBe(A_SENTENCE)
    })

    it('collapses the spaces on either side of an empty value', () => {
      const text = paragraph`Reads ${''} the station.`

      expect(text).toBe(A_SENTENCE)
    })

    it('removes leading whitespace that comes from the value', () => {
      const text = paragraph`${'\n  Reads'} the station.`

      expect(text).toBe(A_SENTENCE)
    })

    it('removes trailing whitespace that comes from the value', () => {
      const text = paragraph`Reads the ${'station.\n  '}`

      expect(text).toBe(A_SENTENCE)
    })

    it('returns an empty string when the value is only whitespace', () => {
      const text = paragraph`  ${' \t\n '}  `

      expect(text).toBe('')
    })

    it('returns an empty string when the value is empty', () => {
      const text = paragraph`${''}`

      expect(text).toBe('')
    })
  })

  describe('with three interpolations', () => {
    it('inserts each value in order', () => {
      const text = paragraph`${'K1ABC'} on ${14.074} MHz in ${'FN31'}`

      expect(text).toBe('K1ABC on 14.074 MHz in FN31')
    })

    it('inserts each value in order across three lines', () => {
      const text = paragraph`
        Sets the station's callsign (${'K1ABC'}),
        operator name (${'Hiram'}),
        and grid square (${'FN31'}).
      `

      expect(text).toBe(
        "Sets the station's callsign (K1ABC), operator name (Hiram), and grid square (FN31)."
      )
    })

    it('collapses whitespace across adjacent values into one space', () => {
      const text = paragraph`Reads${' '}${'\n  the  '}${'\t'}station.`

      expect(text).toBe(A_SENTENCE)
    })

    it('inserts adjacent values with nothing between them', () => {
      const text = paragraph`${'K'}${1}${'ABC'}`

      expect(text).toBe('K1ABC')
    })
  })
})
