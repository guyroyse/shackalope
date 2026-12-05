import { describe, expect, it } from 'vitest'

import { Station } from '@domain/station'
import {
  describeStation,
  StationService
} from '@services/station/station-service'

import type { StationJSON } from '@domain/station'
import type { StationStorage } from '@services/station/station-service'

const THE_DEFAULT_STATION_RECORD: StationJSON = {
  callsign: 'N0CALL',
  operatorName: null,
  qth: null,
  grid: null
}

const A_STATION_RECORD: StationJSON = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const A_PARTIAL_STATION_RECORD = { callsign: 'W1AW', grid: 'FN31pr' }

const A_RECORD_WITH_AN_EXTRA_FIELD = { ...A_STATION_RECORD, power: 100 }

const A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE = {
  callsign: 42,
  operatorName: true,
  qth: ['Newington'],
  grid: { square: 'FN31' }
}

const A_RECORD_WITH_NULL_FIELDS = {
  callsign: null,
  operatorName: null,
  qth: null,
  grid: null
}

const A_RECORD_WITH_AN_INVALID_CALLSIGN = {
  ...A_STATION_RECORD,
  callsign: 'W1AW-1'
}

const A_RECORD_WITH_AN_INVALID_GRID = { ...A_STATION_RECORD, grid: 'SN42' }

const A_RECORD_WITH_A_LEGACY_GRID = { ...A_STATION_RECORD, grid: 'FN31pr45' }

const A_READ_ERROR = new SyntaxError('Unexpected end of JSON input')
const A_WRITE_ERROR = new Error('EACCES: permission denied')

/* reads hand back a fresh copy each time, as FolderVault.readJSON parses anew;
   a missing file reads as null */
class FakeStationStorage implements StationStorage {
  writes: object[] = []
  #record: unknown
  #readError: Error | null
  #writeError: Error | null

  constructor(
    record: unknown,
    { readError = null, writeError = null }: FakeErrors = {}
  ) {
    this.#record = record
    this.#readError = readError
    this.#writeError = writeError
  }

  async read(): Promise<unknown> {
    if (this.#readError) throw this.#readError
    return structuredClone(this.#record)
  }

  async write(record: object): Promise<void> {
    if (this.#writeError) throw this.#writeError
    this.writes.push(structuredClone(record))
  }
}

type FakeErrors = { readError?: Error | null; writeError?: Error | null }

function serviceReading(record: unknown, errors?: FakeErrors) {
  const storage = new FakeStationStorage(record, errors)
  return { storage, service: new StationService(storage) }
}

describe('StationService', () => {
  describe('get', () => {
    describe('when nothing is stored', () => {
      it('returns a Station', async () => {
        const { service } = serviceReading(null)

        const station = await service.get()

        expect(station).toBeInstanceOf(Station)
      })

      it('returns the default station', async () => {
        const { service } = serviceReading(null)

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('with a complete record', () => {
      it('returns a Station', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.get()

        expect(station).toBeInstanceOf(Station)
      })

      it('returns the station the record holds', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.get()

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })
    })

    describe('with a partial record', () => {
      it('leaves the missing fields empty', async () => {
        const { service } = serviceReading(A_PARTIAL_STATION_RECORD)

        const station = await service.get()

        expect(station.toJSON()).toEqual({
          callsign: 'W1AW',
          operatorName: null,
          qth: null,
          grid: 'FN31pr'
        })
      })
    })

    describe('with an empty record', () => {
      it('returns the default station', async () => {
        const { service } = serviceReading({})

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('with a record holding an extra field', () => {
      it('drops the extra field', async () => {
        const { service } = serviceReading(A_RECORD_WITH_AN_EXTRA_FIELD)

        const station = await service.get()

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })
    })

    describe('with a record whose fields are the wrong type', () => {
      it('returns the default station', async () => {
        const { service } = serviceReading(
          A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE
        )

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('with a record holding null fields', () => {
      it('returns the default station', async () => {
        const { service } = serviceReading(A_RECORD_WITH_NULL_FIELDS)

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('with a record holding an invalid callsign', () => {
      it('returns the default callsign', async () => {
        const { service } = serviceReading(A_RECORD_WITH_AN_INVALID_CALLSIGN)

        const station = await service.get()

        expect(station.toJSON()).toEqual({
          ...A_STATION_RECORD,
          callsign: 'N0CALL'
        })
      })
    })

    describe('with a record holding an invalid grid', () => {
      it('returns no grid', async () => {
        const { service } = serviceReading(A_RECORD_WITH_AN_INVALID_GRID)

        const station = await service.get()

        expect(station.toJSON()).toEqual({ ...A_STATION_RECORD, grid: null })
      })
    })

    describe('with a record holding an 8-character grid', () => {
      it('returns its 6-character grid square', async () => {
        const { service } = serviceReading(A_RECORD_WITH_A_LEGACY_GRID)

        const station = await service.get()

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })
    })

    describe('with an array', () => {
      it('returns the default station', async () => {
        const { service } = serviceReading(['W1AW', 'FN31pr'])

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('with data that is not an object', () => {
      it.each([
        { record: 'W1AW', why: 'a string' },
        { record: 42, why: 'a number' },
        { record: true, why: 'a boolean' },
        { record: undefined, why: 'undefined' }
      ])('returns the default station for $why', async ({ record }) => {
        const { service } = serviceReading(record)

        const station = await service.get()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when reading fails', () => {
      it('rejects with the read error', async () => {
        const { service } = serviceReading(null, { readError: A_READ_ERROR })

        const getting = service.get()

        await expect(getting).rejects.toBe(A_READ_ERROR)
      })
    })
  })

  describe('update', () => {
    describe('with no changes', () => {
      it('returns the stored station', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({})

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })

      it('writes the stored station back once', async () => {
        const { service, storage } = serviceReading(A_STATION_RECORD)

        await service.update({})

        expect(storage.writes).toEqual([A_STATION_RECORD])
      })
    })

    describe('when nothing is stored', () => {
      it('applies the changes to the default station', async () => {
        const { service } = serviceReading(null)

        const station = await service.update({ qth: 'Newington, CT' })

        expect(station.toJSON()).toEqual({
          ...THE_DEFAULT_STATION_RECORD,
          qth: 'Newington, CT'
        })
      })

      it('writes the changed default station', async () => {
        const { service, storage } = serviceReading(null)

        await service.update({ qth: 'Newington, CT' })

        expect(storage.writes).toEqual([
          { ...THE_DEFAULT_STATION_RECORD, qth: 'Newington, CT' }
        ])
      })
    })

    describe('with one change', () => {
      it('leaves the other fields unchanged', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ qth: 'Boston, MA' })

        expect(station.toJSON()).toEqual({
          ...A_STATION_RECORD,
          qth: 'Boston, MA'
        })
      })
    })

    describe('with every field', () => {
      it('returns the changed station', async () => {
        const { service } = serviceReading(null)

        const station = await service.update({
          callsign: 'k1abc',
          operatorName: '  Ada  ',
          qth: '  Boston  ',
          grid: 'fn42AB'
        })

        expect(station.toJSON()).toEqual({
          callsign: 'K1ABC',
          operatorName: 'Ada',
          qth: 'Boston',
          grid: 'FN42ab'
        })
      })

      it('writes the same station it returns', async () => {
        const { service, storage } = serviceReading(null)

        const station = await service.update({
          callsign: 'k1abc',
          operatorName: 'Ada',
          qth: 'Boston',
          grid: 'fn42ab'
        })

        expect(storage.writes).toEqual([station.toJSON()])
      })
    })

    describe('with a record holding an extra field', () => {
      it('writes the station without the extra field', async () => {
        const { service, storage } = serviceReading(
          A_RECORD_WITH_AN_EXTRA_FIELD
        )

        await service.update({ qth: 'Boston' })

        expect(storage.writes).toEqual([{ ...A_STATION_RECORD, qth: 'Boston' }])
      })
    })

    describe('with a record whose fields are the wrong type', () => {
      it('writes the untouched fields as the default station has them', async () => {
        const { service, storage } = serviceReading(
          A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE
        )

        await service.update({ callsign: 'W1AW' })

        expect(storage.writes).toEqual([
          { ...THE_DEFAULT_STATION_RECORD, callsign: 'W1AW' }
        ])
      })
    })

    describe('with a record holding an 8-character grid', () => {
      it('writes its 6-character grid square', async () => {
        const { service, storage } = serviceReading(A_RECORD_WITH_A_LEGACY_GRID)

        await service.update({ qth: 'Boston' })

        expect(storage.writes).toEqual([{ ...A_STATION_RECORD, qth: 'Boston' }])
      })
    })

    describe('called twice', () => {
      it('reads from storage each time rather than its last write', async () => {
        const { service } = serviceReading(A_STATION_RECORD)
        await service.update({ qth: 'Boston' })

        const station = await service.update({ operatorName: 'Ada' })

        expect(station.toJSON()).toEqual({
          ...A_STATION_RECORD,
          operatorName: 'Ada'
        })
      })
    })

    describe('with a callsign', () => {
      it.each([
        { callsign: 'k1abc', stored: 'K1ABC', why: 'lowercase' },
        { callsign: '  W1AW  ', stored: 'W1AW', why: 'padded with spaces' },
        {
          callsign: 'kh6/w1aw/p',
          stored: 'KH6/W1AW/P',
          why: 'with a prefix and a suffix'
        }
      ])(
        'stores it as $stored when it is $why',
        async ({ callsign, stored }) => {
          const { service } = serviceReading(A_STATION_RECORD)

          const station = await service.update({ callsign })

          expect(station.callsign.toString()).toBe(stored)
        }
      )

      it.each([
        { callsign: '', why: 'empty' },
        { callsign: '   ', why: 'only spaces' },
        { callsign: ' \t\n ', why: 'only whitespace' }
      ])('resets it to the default when it is $why', async ({ callsign }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ callsign })

        expect(station.callsign.toString()).toBe('N0CALL')
      })

      it.each([
        { callsign: 'W1 AW', why: 'an inner space' },
        { callsign: 'W1AW-1', why: 'a hyphen' },
        { callsign: '/W1AW', why: 'a leading slash' },
        { callsign: 'W1AW/', why: 'a trailing slash' },
        { callsign: 'W1AW//P', why: 'an empty part' },
        { callsign: 'W1ÅW', why: 'a letter outside A to Z' },
        { callsign: '1', why: 'only a digit' },
        { callsign: 'A/B/C/D', why: 'four parts' }
      ])('rejects it when it has $why', async ({ callsign }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ callsign })

        await expect(updating).rejects.toThrow(
          `"${callsign}" doesn't look like a callsign`
        )
      })

      it('reports the trimmed callsign when it rejects one', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ callsign: '  W1 AW  ' })

        await expect(updating).rejects.toThrow(
          '"W1 AW" doesn\'t look like a callsign'
        )
      })

      it('writes nothing when it rejects one', async () => {
        const { service, storage } = serviceReading(A_STATION_RECORD)

        await service.update({ callsign: 'W1AW-1' }).catch(() => undefined)

        expect(storage.writes).toEqual([])
      })
    })

    describe('with an operator name', () => {
      it('stores it trimmed', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ operatorName: '  Ada L.  ' })

        expect(station.operatorName).toBe('Ada L.')
      })

      it.each([
        { operatorName: '', why: 'empty' },
        { operatorName: '   ', why: 'only spaces' },
        { operatorName: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ operatorName }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ operatorName })

        expect(station.operatorName).toBe(null)
      })
    })

    describe('with a QTH', () => {
      it('stores it trimmed', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ qth: '  Boston, MA  ' })

        expect(station.qth).toBe('Boston, MA')
      })

      it.each([
        { qth: '', why: 'empty' },
        { qth: '   ', why: 'only spaces' },
        { qth: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ qth }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ qth })

        expect(station.qth).toBe(null)
      })
    })

    describe('with a grid', () => {
      it.each([
        { grid: 'fn42', stored: 'FN42', why: 'a lowercase square' },
        { grid: 'FN42AB', stored: 'FN42ab', why: 'an uppercase subsquare' },
        { grid: '  FN42ab  ', stored: 'FN42ab', why: 'padded with spaces' },
        { grid: 'AA00aa', stored: 'AA00aa', why: 'the lowest letters' },
        { grid: 'RR99XX', stored: 'RR99xx', why: 'the highest letters' }
      ])('stores it as $stored when it is $why', async ({ grid, stored }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ grid })

        expect(station.grid?.toString()).toBe(stored)
      })

      it.each([
        { grid: '', why: 'empty' },
        { grid: '   ', why: 'only spaces' },
        { grid: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ grid }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ grid })

        expect(station.grid).toBe(null)
      })

      it.each([
        { grid: 'FN', why: 'only a field' },
        { grid: 'FN4', why: 'a partial square' },
        { grid: 'FN42a', why: 'a partial subsquare' },
        { grid: 'FN42ab1', why: 'a partial extended square' },
        { grid: 'FN42ab12', why: 'an extended square' },
        { grid: 'FN42ab12cd', why: 'too many pairs' },
        { grid: 'SN42', why: 'a field letter past R' },
        { grid: 'FN42ay', why: 'a subsquare letter past X' },
        { grid: '42FN', why: 'its pairs swapped' },
        { grid: 'FN 42', why: 'an inner space' }
      ])('rejects it when it has $why', async ({ grid }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ grid })

        await expect(updating).rejects.toThrow(
          `"${grid}" doesn't look like a grid square`
        )
      })

      it('reports the trimmed grid when it rejects one', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ grid: '  SN42  ' })

        await expect(updating).rejects.toThrow(
          '"SN42" doesn\'t look like a grid square'
        )
      })

      it('writes nothing when it rejects one', async () => {
        const { service, storage } = serviceReading(A_STATION_RECORD)

        await service.update({ grid: 'SN42' }).catch(() => undefined)

        expect(storage.writes).toEqual([])
      })
    })

    describe('with a valid callsign and an invalid grid', () => {
      it('rejects for the grid', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ callsign: 'K1ABC', grid: 'SN42' })

        await expect(updating).rejects.toThrow(
          '"SN42" doesn\'t look like a grid square'
        )
      })

      it('writes nothing', async () => {
        const { service, storage } = serviceReading(A_STATION_RECORD)

        await service
          .update({ callsign: 'K1ABC', grid: 'SN42' })
          .catch(() => undefined)

        expect(storage.writes).toEqual([])
      })
    })

    describe('with an invalid callsign and an invalid grid', () => {
      it('rejects for the callsign', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ callsign: 'W1AW-1', grid: 'SN42' })

        await expect(updating).rejects.toThrow(
          '"W1AW-1" doesn\'t look like a callsign'
        )
      })
    })

    describe('when reading fails', () => {
      it('rejects with the read error', async () => {
        const { service } = serviceReading(null, { readError: A_READ_ERROR })

        const updating = service.update({ qth: 'Boston' })

        await expect(updating).rejects.toBe(A_READ_ERROR)
      })

      it('writes nothing', async () => {
        const { service, storage } = serviceReading(null, {
          readError: A_READ_ERROR
        })

        await service.update({ qth: 'Boston' }).catch(() => undefined)

        expect(storage.writes).toEqual([])
      })
    })

    describe('when writing fails', () => {
      it('rejects with the write error', async () => {
        const { service } = serviceReading(A_STATION_RECORD, {
          writeError: A_WRITE_ERROR
        })

        const updating = service.update({ qth: 'Boston' })

        await expect(updating).rejects.toBe(A_WRITE_ERROR)
      })
    })
  })
})

describe('describeStation', () => {
  describe('with only a callsign', () => {
    it('names the station', () => {
      const station = Station.fromJSON({ callsign: 'K1ABC' })

      const description = describeStation(station)

      expect(description).toBe('Station K1ABC')
    })
  })

  describe('with one detail', () => {
    it.each([
      {
        record: { callsign: 'K1ABC', operatorName: 'Hiram' },
        expected: 'Station K1ABC: Hiram',
        why: 'an operator name'
      },
      {
        record: { callsign: 'K1ABC', qth: 'Newington CT' },
        expected: 'Station K1ABC: Newington CT',
        why: 'a QTH'
      },
      {
        record: { callsign: 'K1ABC', grid: 'FN31pr' },
        expected: 'Station K1ABC: grid FN31pr',
        why: 'a grid'
      }
    ])('adds it when it is $why', ({ record, expected }) => {
      const station = Station.fromJSON(record)

      const description = describeStation(station)

      expect(description).toBe(expected)
    })
  })

  describe('with two details', () => {
    it.each([
      {
        record: {
          callsign: 'K1ABC',
          operatorName: 'Hiram',
          qth: 'Newington CT'
        },
        expected: 'Station K1ABC: Hiram, Newington CT',
        why: 'no grid'
      },
      {
        record: { callsign: 'K1ABC', operatorName: 'Hiram', grid: 'FN31pr' },
        expected: 'Station K1ABC: Hiram, grid FN31pr',
        why: 'no QTH'
      },
      {
        record: { callsign: 'K1ABC', qth: 'Newington CT', grid: 'FN31pr' },
        expected: 'Station K1ABC: Newington CT, grid FN31pr',
        why: 'no operator name'
      }
    ])('joins them with commas when it has $why', ({ record, expected }) => {
      const station = Station.fromJSON(record)

      const description = describeStation(station)

      expect(description).toBe(expected)
    })
  })

  describe('with every detail', () => {
    it('joins them with commas in order', () => {
      const station = Station.fromJSON({
        callsign: 'K1ABC',
        operatorName: 'Hiram',
        qth: 'Newington CT',
        grid: 'FN31pr'
      })

      const description = describeStation(station)

      expect(description).toBe(
        'Station K1ABC: Hiram, Newington CT, grid FN31pr'
      )
    })
  })
})
