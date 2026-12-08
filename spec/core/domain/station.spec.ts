import { describe, expect, it } from 'vitest'

import { Callsign } from '@domain/callsign'
import { GridSquare } from '@domain/grid-square'
import { Station } from '@domain/station'

import type { StationJSON } from '@domain/station'

const A_CALLSIGN = 'W1AW'
const A_PORTABLE_CALLSIGN = 'KH6/W1AW/P'
const AN_OPERATOR_NAME = 'Hiram Percy Maxim'
const A_QTH = 'Newington, CT'
const A_GRID = 'FN31pr'
const A_SQUARE = 'FN31'
const A_TEN_CHARACTER_LOCATOR = 'EN80ab12cd'

const A_STATION_RECORD: StationJSON = {
  callsign: A_CALLSIGN,
  operatorName: AN_OPERATOR_NAME,
  qth: A_QTH,
  grid: A_GRID
}

const AN_EMPTY_STATION_RECORD: StationJSON = {
  callsign: A_CALLSIGN,
  operatorName: null,
  qth: null,
  grid: null
}

const THE_DEFAULT_STATION_RECORD: StationJSON = {
  callsign: 'N0CALL',
  operatorName: null,
  qth: null,
  grid: null
}

const DATA_THAT_IS_NOT_A_PLAIN_OBJECT = [
  { data: null, why: 'null' },
  { data: undefined, why: 'undefined' },
  { data: 0, why: 'zero' },
  { data: 42, why: 'a number' },
  { data: '', why: 'an empty string' },
  { data: A_CALLSIGN, why: 'a callsign as a string' },
  { data: JSON.stringify(A_STATION_RECORD), why: 'a JSON string' },
  { data: true, why: 'true' },
  { data: false, why: 'false' },
  { data: [], why: 'an empty array' },
  { data: [A_STATION_RECORD], why: 'an array holding a record' },
  {
    data: Object.assign([], A_STATION_RECORD),
    why: 'an array with the fields of a record'
  }
]

const REJECTED_CALLSIGNS = [
  { text: 'not a callsign', why: 'words' },
  { text: 'W1', why: 'no suffix after the digit' },
  { text: '1234', why: 'only digits' },
  { text: 'W1AW/P/M', why: 'two suffixes' },
  { text: 'W1AW!', why: 'punctuation' }
]

const VALUES_THAT_ARE_NOT_STRINGS = [
  { value: null, why: 'null' },
  { value: undefined, why: 'undefined' },
  { value: 0, why: 'zero' },
  { value: 42, why: 'a number' },
  { value: true, why: 'true' },
  { value: false, why: 'false' },
  { value: {}, why: 'an object' },
  { value: [], why: 'an empty array' }
]

const CALLSIGNS_THAT_ARE_NOT_STRINGS = [
  ...VALUES_THAT_ARE_NOT_STRINGS,
  { value: [A_CALLSIGN], why: 'an array holding a callsign' }
]

const BLANK_STRINGS = [
  { value: '', why: 'an empty string' },
  { value: ' ', why: 'a space' },
  { value: '   ', why: 'several spaces' },
  { value: '\t\n', why: 'a tab and a newline' }
]

function aStation(): Station {
  return Station.of({
    callsign: Callsign.parse(A_CALLSIGN),
    operatorName: AN_OPERATOR_NAME,
    qth: A_QTH,
    grid: GridSquare.parse(A_GRID)
  })
}

function anEmptyStation(): Station {
  return Station.of({
    callsign: Callsign.parse(A_CALLSIGN),
    operatorName: null,
    qth: null,
    grid: null
  })
}

function aPortableStationOnASquare(): Station {
  return Station.of({
    callsign: Callsign.parse(A_PORTABLE_CALLSIGN),
    operatorName: null,
    qth: A_QTH,
    grid: GridSquare.parse(A_SQUARE)
  })
}

function aStationOnATenCharacterLocator(): Station {
  return Station.of({
    callsign: Callsign.parse(A_CALLSIGN),
    operatorName: null,
    qth: null,
    grid: GridSquare.parse(A_TEN_CHARACTER_LOCATOR)
  })
}

function recordWith(fields: Record<string, unknown>): Record<string, unknown> {
  return { ...A_STATION_RECORD, ...fields }
}

function recordWithout(field: keyof StationJSON): Record<string, unknown> {
  const record: Record<string, unknown> = { ...A_STATION_RECORD }
  delete record[field]
  return record
}

describe('Station', () => {
  describe('DEFAULT_CALLSIGN', () => {
    it('is a Callsign', () => {
      const callsign = Station.DEFAULT_CALLSIGN

      expect(callsign).toBeInstanceOf(Callsign)
    })

    it('reads as N0CALL', () => {
      const callsign = Station.DEFAULT_CALLSIGN

      expect(callsign.toString()).toBe('N0CALL')
    })

    it('is the same instance every time it is read', () => {
      const first = Station.DEFAULT_CALLSIGN

      const second = Station.DEFAULT_CALLSIGN

      expect(second).toBe(first)
    })

    it('cannot be reassigned', () => {
      function reassign(): void {
        /* @ts-expect-error the type check fails unless it is read only */
        Station.DEFAULT_CALLSIGN = Callsign.parse(A_CALLSIGN)
      }

      expect(reassign).toBeTypeOf('function')
    })
  })

  describe('of', () => {
    it('returns a Station', () => {
      const station = aStation()

      expect(station).toBeInstanceOf(Station)
    })

    describe('with every field', () => {
      it('holds the callsign it was given', () => {
        const callsign = Callsign.parse(A_CALLSIGN)

        const station = Station.of({
          callsign,
          operatorName: AN_OPERATOR_NAME,
          qth: A_QTH,
          grid: GridSquare.parse(A_GRID)
        })

        expect(station.callsign).toBe(callsign)
      })

      it('holds the operator name it was given', () => {
        const station = aStation()

        expect(station.operatorName).toBe(AN_OPERATOR_NAME)
      })

      it('holds the QTH it was given', () => {
        const station = aStation()

        expect(station.qth).toBe(A_QTH)
      })

      it('holds the grid square it was given', () => {
        const grid = GridSquare.parse(A_GRID)

        const station = Station.of({
          callsign: Callsign.parse(A_CALLSIGN),
          operatorName: AN_OPERATOR_NAME,
          qth: A_QTH,
          grid
        })

        expect(station.grid).toBe(grid)
      })
    })

    describe('with only a callsign', () => {
      it('holds a null operator name', () => {
        const station = anEmptyStation()

        expect(station.operatorName).toBeNull()
      })

      it('holds a null QTH', () => {
        const station = anEmptyStation()

        expect(station.qth).toBeNull()
      })

      it('holds a null grid square', () => {
        const station = anEmptyStation()

        expect(station.grid).toBeNull()
      })
    })

    describe('with text that fromJSON would clean up', () => {
      it.each([
        { text: '  Hiram  ', why: 'surrounding spaces' },
        { text: '', why: 'an empty string' },
        { text: '   ', why: 'a blank string' }
      ])('keeps an operator name with $why as given', ({ text }) => {
        const station = Station.of({
          callsign: Callsign.parse(A_CALLSIGN),
          operatorName: text,
          qth: null,
          grid: null
        })

        expect(station.operatorName).toBe(text)
      })

      it.each([
        { text: '  Newington  ', why: 'surrounding spaces' },
        { text: '', why: 'an empty string' },
        { text: '   ', why: 'a blank string' }
      ])('keeps a QTH with $why as given', ({ text }) => {
        const station = Station.of({
          callsign: Callsign.parse(A_CALLSIGN),
          operatorName: null,
          qth: text,
          grid: null
        })

        expect(station.qth).toBe(text)
      })
    })
  })

  describe('toJSON', () => {
    describe('with every field', () => {
      it('returns the fields as plain data', () => {
        const station = aStation()

        const json = station.toJSON()

        expect(json).toStrictEqual(A_STATION_RECORD)
      })

      it('returns the keys in order', () => {
        const station = aStation()

        const json = station.toJSON()

        expect(Object.keys(json)).toStrictEqual([
          'callsign',
          'operatorName',
          'qth',
          'grid'
        ])
      })
    })

    describe('with only a callsign', () => {
      it('returns nulls for the other fields', () => {
        const station = anEmptyStation()

        const json = station.toJSON()

        expect(json).toStrictEqual(AN_EMPTY_STATION_RECORD)
      })

      it('returns the keys in order', () => {
        const station = anEmptyStation()

        const json = station.toJSON()

        expect(Object.keys(json)).toStrictEqual([
          'callsign',
          'operatorName',
          'qth',
          'grid'
        ])
      })
    })

    describe('with a callsign and grid square that were normalized', () => {
      it.each([
        { text: 'w1aw', expected: 'W1AW' },
        { text: ' kh6/w1aw/p ', expected: 'KH6/W1AW/P' }
      ])('returns $expected as the callsign', ({ text, expected }) => {
        const station = Station.of({
          callsign: Callsign.parse(text),
          operatorName: null,
          qth: null,
          grid: null
        })

        const json = station.toJSON()

        expect(json.callsign).toBe(expected)
      })

      it.each([
        { text: 'fn31', expected: 'FN31' },
        { text: 'fn31PR', expected: 'FN31pr' },
        { text: ' en80AB ', expected: 'EN80ab' }
      ])('returns $expected as the grid square', ({ text, expected }) => {
        const station = Station.of({
          callsign: Callsign.parse(A_CALLSIGN),
          operatorName: null,
          qth: null,
          grid: GridSquare.parse(text)
        })

        const json = station.toJSON()

        expect(json.grid).toBe(expected)
      })
    })

    describe('with JSON.stringify', () => {
      it('serializes the same as its toJSON', () => {
        const station = aStation()

        const json = JSON.stringify(station)

        expect(json).toBe(JSON.stringify(station.toJSON()))
      })

      it('serializes as a JSON object with its keys in order', () => {
        const station = aStation()

        const json = JSON.stringify(station)

        expect(json).toBe(JSON.stringify(A_STATION_RECORD))
      })

      it('serializes nulls as JSON nulls', () => {
        const station = anEmptyStation()

        const json = JSON.stringify(station)

        expect(json).toBe(
          '{"callsign":"W1AW","operatorName":null,"qth":null,"grid":null}'
        )
      })

      it('serializes as a JSON object when nested', () => {
        const station = anEmptyStation()

        const json = JSON.stringify({ station })

        expect(json).toBe(JSON.stringify({ station: AN_EMPTY_STATION_RECORD }))
      })
    })
  })

  describe('fromJSON', () => {
    describe('with a complete, valid record', () => {
      it('returns a Station', () => {
        const station = Station.fromJSON(A_STATION_RECORD)

        expect(station).toBeInstanceOf(Station)
      })

      it('reads every field', () => {
        const station = Station.fromJSON(A_STATION_RECORD)

        expect(station.toJSON()).toStrictEqual(A_STATION_RECORD)
      })
    })

    describe('with data that is not a plain object', () => {
      it.each(DATA_THAT_IS_NOT_A_PLAIN_OBJECT)(
        'returns the default station for $why',
        ({ data }) => {
          const station = Station.fromJSON(data)

          expect(station.toJSON()).toStrictEqual(THE_DEFAULT_STATION_RECORD)
        }
      )

      it.each(DATA_THAT_IS_NOT_A_PLAIN_OBJECT)(
        'gives it DEFAULT_CALLSIGN itself for $why',
        ({ data }) => {
          const station = Station.fromJSON(data)

          expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
        }
      )
    })

    describe('with an empty object', () => {
      it('returns the default station', () => {
        const station = Station.fromJSON({})

        expect(station.toJSON()).toStrictEqual(THE_DEFAULT_STATION_RECORD)
      })

      it('gives it DEFAULT_CALLSIGN itself', () => {
        const station = Station.fromJSON({})

        expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
      })
    })

    describe('with a record where every field is invalid', () => {
      it('returns the default station', () => {
        const record = {
          callsign: 'not a callsign',
          operatorName: '   ',
          qth: 42,
          grid: 'ZZ99'
        }

        const station = Station.fromJSON(record)

        expect(station.toJSON()).toStrictEqual(THE_DEFAULT_STATION_RECORD)
      })

      it('gives it DEFAULT_CALLSIGN itself', () => {
        const record = {
          callsign: 'not a callsign',
          operatorName: '   ',
          qth: 42,
          grid: 'ZZ99'
        }

        const station = Station.fromJSON(record)

        expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
      })
    })

    describe('with a callsign that Callsign.parse accepts', () => {
      it.each([
        { text: A_CALLSIGN, expected: 'W1AW' },
        { text: 'w1aw', expected: 'W1AW' },
        { text: '  W1AW  ', expected: 'W1AW' },
        { text: 'N0CALL', expected: 'N0CALL' },
        { text: A_PORTABLE_CALLSIGN, expected: 'KH6/W1AW/P' },
        { text: 'kh6/w1aw/p', expected: 'KH6/W1AW/P' }
      ])('reads $text as $expected', ({ text, expected }) => {
        const station = Station.fromJSON(recordWith({ callsign: text }))

        expect(station.callsign.toString()).toBe(expected)
      })
    })

    describe('with a callsign that Callsign.parse rejects', () => {
      it.each(REJECTED_CALLSIGNS)(
        'returns N0CALL for $why ($text)',
        ({ text }) => {
          const station = Station.fromJSON(recordWith({ callsign: text }))

          expect(station.callsign.toString()).toBe('N0CALL')
        }
      )

      it.each(REJECTED_CALLSIGNS)(
        'returns DEFAULT_CALLSIGN itself for $why ($text)',
        ({ text }) => {
          const station = Station.fromJSON(recordWith({ callsign: text }))

          expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
        }
      )
    })

    describe('with a blank callsign', () => {
      it.each(BLANK_STRINGS)('returns N0CALL for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ callsign: value }))

        expect(station.callsign.toString()).toBe('N0CALL')
      })

      it.each(BLANK_STRINGS)(
        'returns DEFAULT_CALLSIGN itself for $why',
        ({ value }) => {
          const station = Station.fromJSON(recordWith({ callsign: value }))

          expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
        }
      )
    })

    describe('with a callsign that is not a string', () => {
      it.each(CALLSIGNS_THAT_ARE_NOT_STRINGS)(
        'returns N0CALL for $why',
        ({ value }) => {
          const station = Station.fromJSON(recordWith({ callsign: value }))

          expect(station.callsign.toString()).toBe('N0CALL')
        }
      )

      it.each(CALLSIGNS_THAT_ARE_NOT_STRINGS)(
        'returns DEFAULT_CALLSIGN itself for $why',
        ({ value }) => {
          const station = Station.fromJSON(recordWith({ callsign: value }))

          expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
        }
      )
    })

    describe('without a callsign', () => {
      it('returns N0CALL', () => {
        const station = Station.fromJSON(recordWithout('callsign'))

        expect(station.callsign.toString()).toBe('N0CALL')
      })

      it('returns DEFAULT_CALLSIGN itself', () => {
        const station = Station.fromJSON(recordWithout('callsign'))

        expect(station.callsign).toBe(Station.DEFAULT_CALLSIGN)
      })
    })

    describe('with an invalid callsign and valid other fields', () => {
      it('keeps the other fields', () => {
        const record = recordWith({ callsign: 'not a callsign' })

        const station = Station.fromJSON(record)

        expect(station.toJSON()).toStrictEqual({
          ...A_STATION_RECORD,
          callsign: 'N0CALL'
        })
      })
    })

    describe('with an operator name that is not blank', () => {
      it.each([
        { text: AN_OPERATOR_NAME, expected: AN_OPERATOR_NAME },
        { text: 'H', expected: 'H' },
        { text: '  Hiram  ', expected: 'Hiram' },
        { text: '\tHiram\n', expected: 'Hiram' },
        { text: 'Hiram  Percy', expected: 'Hiram  Percy' },
        { text: ' Hiram Percy Maxim ', expected: AN_OPERATOR_NAME }
      ])('reads $text as $expected', ({ text, expected }) => {
        const station = Station.fromJSON(recordWith({ operatorName: text }))

        expect(station.operatorName).toBe(expected)
      })
    })

    describe('with a blank operator name', () => {
      it.each(BLANK_STRINGS)('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ operatorName: value }))

        expect(station.operatorName).toBeNull()
      })
    })

    describe('with an operator name that is not a string', () => {
      it.each([
        ...VALUES_THAT_ARE_NOT_STRINGS,
        { value: [AN_OPERATOR_NAME], why: 'an array holding a name' }
      ])('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ operatorName: value }))

        expect(station.operatorName).toBeNull()
      })
    })

    describe('without an operator name', () => {
      it('returns null', () => {
        const station = Station.fromJSON(recordWithout('operatorName'))

        expect(station.operatorName).toBeNull()
      })
    })

    describe('with a QTH that is not blank', () => {
      it.each([
        { text: A_QTH, expected: A_QTH },
        { text: 'X', expected: 'X' },
        { text: '  Newington  ', expected: 'Newington' },
        { text: '\tNewington\n', expected: 'Newington' },
        { text: 'Newington,  CT', expected: 'Newington,  CT' },
        { text: ' Newington, CT ', expected: A_QTH }
      ])('reads $text as $expected', ({ text, expected }) => {
        const station = Station.fromJSON(recordWith({ qth: text }))

        expect(station.qth).toBe(expected)
      })
    })

    describe('with a blank QTH', () => {
      it.each(BLANK_STRINGS)('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ qth: value }))

        expect(station.qth).toBeNull()
      })
    })

    describe('with a QTH that is not a string', () => {
      it.each([
        ...VALUES_THAT_ARE_NOT_STRINGS,
        { value: [A_QTH], why: 'an array holding a QTH' }
      ])('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ qth: value }))

        expect(station.qth).toBeNull()
      })
    })

    describe('without a QTH', () => {
      it('returns null', () => {
        const station = Station.fromJSON(recordWithout('qth'))

        expect(station.qth).toBeNull()
      })
    })

    describe('with a grid square that GridSquare.parse accepts', () => {
      it.each([
        { text: A_SQUARE, expected: 'FN31' },
        { text: 'fn31', expected: 'FN31' },
        { text: A_GRID, expected: 'FN31pr' },
        { text: 'fn31PR', expected: 'FN31pr' },
        { text: '  FN31pr  ', expected: 'FN31pr' },
        { text: '  FN31  ', expected: 'FN31' }
      ])('reads $text as $expected', ({ text, expected }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid?.toString()).toBe(expected)
      })
    })

    describe('with an 8- or 10-character Maidenhead locator', () => {
      it.each([
        { text: 'EN80ab12', expected: 'EN80ab12', why: 'an extended square' },
        { text: 'en80AB12', expected: 'EN80ab12', why: 'mixed case' },
        { text: '  EN80ab12  ', expected: 'EN80ab12', why: 'spaces around it' },
        { text: 'AA00aa00', expected: 'AA00aa00', why: 'the lowest letters' },
        { text: 'RR99xx99', expected: 'RR99xx99', why: 'the highest letters' },
        { text: 'EN80ab12cd', expected: 'EN80ab12cd', why: 'ten characters' },
        {
          text: ' en80AB12cd ',
          expected: 'EN80ab12cd',
          why: 'ten, mixed case'
        },
        { text: 'EN80AB12CD', expected: 'EN80ab12cd', why: 'ten, uppercase' },
        { text: 'AA00aa00aa', expected: 'AA00aa00aa', why: 'ten, lowest' },
        { text: 'rr99XX99xx', expected: 'RR99xx99xx', why: 'ten, highest' }
      ])('reads $text as $expected, for $why', ({ text, expected }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid?.toString()).toBe(expected)
      })
    })

    describe('with a string of 7, 9 or 11 characters', () => {
      it.each([
        { text: 'EN80xyz', why: 'letters after a square' },
        { text: 'EN80ab1', why: 'one extended digit' },
        { text: 'EN80ab12c', why: 'half an extended subsquare' },
        { text: 'EN80ab 12', why: 'a space before the extended square' },
        { text: 'EN80ab12cd3', why: 'a digit after ten characters' },
        { text: 'EN80ab12 cd', why: 'a space inside ten characters' }
      ])('returns null for $why ($text)', ({ text }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid).toBeNull()
      })
    })

    describe('with extra characters before a locator', () => {
      it.each([
        { text: 'XEN80ab12', why: 'a letter before 8' },
        { text: '1EN80ab12', why: 'a digit before 8' },
        { text: '-EN80ab12', why: 'punctuation before 8' },
        { text: 'XEN80ab12cd', why: 'a letter before 10' },
        { text: '1EN80ab12cd', why: 'a digit before 10' },
        { text: 'XYZEN80ab12', why: 'three letters before 8' },
        { text: ' XEN80ab12cd ', why: 'a letter before 10, inside spaces' }
      ])('returns null for $why ($text)', ({ text }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid).toBeNull()
      })
    })

    describe('with 8 or 10 characters that are not a locator', () => {
      it.each([
        { text: 'EN80  12', why: 'spaces where the subsquare goes' },
        { text: 'EN80abxy', why: 'letters where digits belong' },
        { text: 'EN80abXY', why: 'capital letters where digits belong' },
        { text: 'EN80ab1a', why: 'a letter for the second extended digit' },
        { text: 'SS99ab12', why: 'field letters beyond R' },
        { text: 'EN80yz12', why: 'subsquare letters beyond X' },
        { text: 'EN80ab12zz', why: 'extended subsquare letters beyond X' },
        { text: 'EN80ab12xy', why: 'one extended subsquare letter beyond X' },
        { text: 'EN80ab1234', why: 'digits for the extended subsquare' },
        { text: 'EN80ab12c4', why: 'a digit in the extended subsquare' },
        { text: 'EN80abcd12', why: 'letters before the extended digits' }
      ])('returns null for $why ($text)', ({ text }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid).toBeNull()
      })
    })

    describe('with a string that is no grid square or locator', () => {
      it.each([
        { text: 'E', why: 'one character' },
        { text: 'EN8', why: 'three characters' },
        { text: 'EN80a', why: 'half a subsquare' },
        { text: 'EN801', why: 'a digit after the square' },
        { text: 'EN8012', why: 'digits for a subsquare' },
        { text: 'ZZ99', why: 'field letters beyond R' },
        { text: 'EN80yz', why: 'subsquare letters beyond X' },
        { text: 'ZZ99ab12', why: 'an extended square with a bad field' },
        { text: 'EN80a12', why: 'an extended square with half a subsquare' },
        { text: 'EN80 ab', why: 'a space inside the first six' },
        { text: 'EN8012ab', why: 'digits where the subsquare goes' },
        { text: 'not a grid', why: 'words' }
      ])('returns null for $why ($text)', ({ text }) => {
        const station = Station.fromJSON(recordWith({ grid: text }))

        expect(station.grid).toBeNull()
      })
    })

    describe('with a blank grid square', () => {
      it.each(BLANK_STRINGS)('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ grid: value }))

        expect(station.grid).toBeNull()
      })
    })

    describe('with a grid square that is not a string', () => {
      it.each([
        ...VALUES_THAT_ARE_NOT_STRINGS,
        { value: [A_GRID], why: 'an array holding a grid square' }
      ])('returns null for $why', ({ value }) => {
        const station = Station.fromJSON(recordWith({ grid: value }))

        expect(station.grid).toBeNull()
      })
    })

    describe('without a grid square', () => {
      it('returns null', () => {
        const station = Station.fromJSON(recordWithout('grid'))

        expect(station.grid).toBeNull()
      })
    })

    describe('with keys it does not know', () => {
      it('ignores them', () => {
        const record = recordWith({ locator: 'EN80', bands: ['20m'], x: 1 })

        const station = Station.fromJSON(record)

        expect(station.toJSON()).toStrictEqual(A_STATION_RECORD)
      })
    })

    describe('with data from toJSON', () => {
      it.each([
        { makeStation: aStation, why: 'every field' },
        { makeStation: anEmptyStation, why: 'only a callsign' },
        {
          makeStation: aPortableStationOnASquare,
          why: 'a portable callsign and a square'
        },
        {
          makeStation: aStationOnATenCharacterLocator,
          why: 'a 10-character locator'
        }
      ])('round trips a station with $why', ({ makeStation }) => {
        const original = makeStation().toJSON()

        const restored = Station.fromJSON(original)

        expect(restored.toJSON()).toStrictEqual(original)
      })
    })
  })
})
