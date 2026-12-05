import { describe, expect, it } from 'vitest'

import { DEFAULT_STATION } from '@services/station/model'
import { StationService } from '@services/station/station-service'

import type { StationStorage } from '@services/station/station-service'

const THE_DEFAULT_STATION = {
  callsign: 'N0CALL',
  operatorName: null,
  qth: null,
  grid: null
}

const A_STATION_RECORD = {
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

const A_READ_ERROR = new SyntaxError('Unexpected end of JSON input')
const A_WRITE_ERROR = new Error('EACCES: permission denied')

/* reads hand back a fresh copy each time, as Vault.readJSON parses anew;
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

describe('StationService (characterization)', () => {
  describe('get', () => {
    describe('when nothing is stored', () => {
      it('returns the default station', async () => {
        const { service } = serviceReading(null)

        const station = await service.get()

        expect(station).toEqual(THE_DEFAULT_STATION)
      })

      /* suspected bug: a caller that changes the station it gets back
         changes DEFAULT_STATION for everyone after it */
      it('returns the DEFAULT_STATION object itself', async () => {
        const { service } = serviceReading(null)

        const station = await service.get()

        expect(station).toBe(DEFAULT_STATION)
      })
    })

    describe('with a complete record', () => {
      it('returns the record', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.get()

        expect(station).toEqual(A_STATION_RECORD)
      })
    })

    describe('with a partial record', () => {
      it('fills the missing fields from the default station', async () => {
        const { service } = serviceReading(A_PARTIAL_STATION_RECORD)

        const station = await service.get()

        expect(station).toEqual({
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

        expect(station).toEqual(THE_DEFAULT_STATION)
      })

      it('returns a copy, not the DEFAULT_STATION object', async () => {
        const { service } = serviceReading({})

        const station = await service.get()

        expect(station).not.toBe(DEFAULT_STATION)
      })
    })

    describe('with a record holding an extra field', () => {
      it('keeps the extra field', async () => {
        const { service } = serviceReading(A_RECORD_WITH_AN_EXTRA_FIELD)

        const station = await service.get()

        expect(station).toEqual(A_RECORD_WITH_AN_EXTRA_FIELD)
      })
    })

    describe('with a record whose fields are the wrong type', () => {
      /* suspected bug: nothing checks the stored fields against Station */
      it('returns the fields as stored', async () => {
        const { service } = serviceReading(
          A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE
        )

        const station = await service.get()

        expect(station).toEqual(A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE)
      })
    })

    describe('with a record holding null fields', () => {
      /* suspected bug: Station.callsign is never null, but this one is */
      it('keeps the nulls, including the callsign', async () => {
        const { service } = serviceReading({
          callsign: null,
          operatorName: null,
          qth: null,
          grid: null
        })

        const station = await service.get()

        expect(station).toEqual({
          callsign: null,
          operatorName: null,
          qth: null,
          grid: null
        })
      })
    })

    describe('with an array', () => {
      /* suspected bug: typeof [] is 'object', so an array gets past the
         check and its indexes become fields */
      it('spreads its elements over the default station', async () => {
        const { service } = serviceReading(['W1AW', 'FN31pr'])

        const station = await service.get()

        expect(station).toEqual({
          0: 'W1AW',
          1: 'FN31pr',
          ...THE_DEFAULT_STATION
        })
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

        expect(station).toEqual(THE_DEFAULT_STATION)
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
    describe('with an empty update', () => {
      it('returns the stored station', async () => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({})

        expect(station).toEqual(A_STATION_RECORD)
      })

      it('writes the stored station back', async () => {
        const { service, storage } = serviceReading(A_STATION_RECORD)

        await service.update({})

        expect(storage.writes).toEqual([A_STATION_RECORD])
      })
    })

    describe('when nothing is stored', () => {
      it('applies the update to the default station', async () => {
        const { service } = serviceReading(null)

        const station = await service.update({ qth: 'Newington, CT' })

        expect(station).toEqual({
          callsign: 'N0CALL',
          operatorName: null,
          qth: 'Newington, CT',
          grid: null
        })
      })

      it('writes the updated default station', async () => {
        const { service, storage } = serviceReading(null)

        await service.update({ qth: 'Newington, CT' })

        expect(storage.writes).toEqual([
          {
            callsign: 'N0CALL',
            operatorName: null,
            qth: 'Newington, CT',
            grid: null
          }
        ])
      })

      it('leaves DEFAULT_STATION unchanged', async () => {
        const { service } = serviceReading(null)

        await service.update({ qth: 'Newington, CT' })

        expect(DEFAULT_STATION).toEqual(THE_DEFAULT_STATION)
      })
    })

    describe('with every field', () => {
      it('returns the updated station', async () => {
        const { service } = serviceReading(null)

        const station = await service.update({
          callsign: 'k1abc',
          operatorName: '  Ada  ',
          qth: '  Boston  ',
          grid: 'fn42AB'
        })

        expect(station).toEqual({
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

        expect(storage.writes).toEqual([station])
      })
    })

    describe('with a record holding an extra field', () => {
      it('writes the extra field back', async () => {
        const { service, storage } = serviceReading(
          A_RECORD_WITH_AN_EXTRA_FIELD
        )

        await service.update({ qth: 'Boston' })

        expect(storage.writes).toEqual([
          { ...A_RECORD_WITH_AN_EXTRA_FIELD, qth: 'Boston' }
        ])
      })
    })

    describe('with a record whose fields are the wrong type', () => {
      it('writes the untouched fields back as stored', async () => {
        const { service, storage } = serviceReading(
          A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE
        )

        await service.update({ callsign: 'W1AW' })

        expect(storage.writes).toEqual([
          { ...A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE, callsign: 'W1AW' }
        ])
      })
    })

    describe('called twice', () => {
      it('reads from storage each time rather than its last write', async () => {
        const { service } = serviceReading(A_STATION_RECORD)
        await service.update({ qth: 'Boston' })

        const station = await service.update({ operatorName: 'Ada' })

        expect(station).toEqual({ ...A_STATION_RECORD, operatorName: 'Ada' })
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
        },
        { callsign: '1', stored: '1', why: 'a single digit' }
      ])(
        'stores it as $stored when it is $why',
        async ({ callsign, stored }) => {
          const { service } = serviceReading(A_STATION_RECORD)

          const station = await service.update({ callsign })

          expect(station.callsign).toBe(stored)
        }
      )

      it.each([
        { callsign: null, why: 'null' },
        { callsign: '', why: 'empty' },
        { callsign: '   ', why: 'only spaces' }
      ])('resets it to the default when it is $why', async ({ callsign }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ callsign })

        expect(station.callsign).toBe('N0CALL')
      })

      it.each([
        { callsign: 'W1 AW', why: 'an inner space' },
        { callsign: 'W1AW-1', why: 'a hyphen' },
        { callsign: '/W1AW', why: 'a leading slash' },
        { callsign: 'W1AW/', why: 'a trailing slash' },
        { callsign: 'W1AW//P', why: 'an empty part' },
        { callsign: 'W1ÅW', why: 'a letter outside A to Z' }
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
        { operatorName: null, why: 'null' },
        { operatorName: '', why: 'empty' },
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
        { qth: null, why: 'null' },
        { qth: '', why: 'empty' },
        { qth: '   ', why: 'only spaces' }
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
        { grid: 'fn42ab12', stored: 'FN42ab12', why: 'an extended square' },
        { grid: '  FN42ab  ', stored: 'FN42ab', why: 'padded with spaces' },
        { grid: 'AA00aa', stored: 'AA00aa', why: 'the lowest letters' },
        { grid: 'RR99XX99', stored: 'RR99xx99', why: 'the highest letters' }
      ])('stores it as $stored when it is $why', async ({ grid, stored }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const station = await service.update({ grid })

        expect(station.grid).toBe(stored)
      })

      it.each([
        { grid: null, why: 'null' },
        { grid: '', why: 'empty' },
        { grid: '   ', why: 'only spaces' }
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
        { grid: 'FN42ab12cd', why: 'too many pairs' },
        { grid: 'SN42', why: 'a field letter past R' },
        { grid: 'FN42ay', why: 'a subsquare letter past X' },
        { grid: '42FN', why: 'its pairs swapped' },
        { grid: 'FN 42', why: 'an inner space' }
      ])('rejects it when it has $why', async ({ grid }) => {
        const { service } = serviceReading(A_STATION_RECORD)

        const updating = service.update({ grid })

        await expect(updating).rejects.toThrow(
          `"${grid}" isn't a Maidenhead grid locator`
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
          '"SN42" isn\'t a Maidenhead grid locator'
        )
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
