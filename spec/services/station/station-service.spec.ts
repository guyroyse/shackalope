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

const THE_DEFAULT_STATION = Station.fromJSON(THE_DEFAULT_STATION_RECORD)
const A_STATION = Station.fromJSON(A_STATION_RECORD)

const A_LOAD_ERROR = new SyntaxError('Unexpected end of JSON input')
const A_SAVE_ERROR = new Error('EACCES: permission denied')

class FakeStationStorage implements StationStorage {
  saves: Station[] = []
  #station: Station
  #loadError: Error | null
  #saveError: Error | null

  constructor(
    station: Station,
    { loadError = null, saveError = null }: FakeErrors = {}
  ) {
    this.#station = station
    this.#loadError = loadError
    this.#saveError = saveError
  }

  get savedRecords(): StationJSON[] {
    return this.saves.map(station => station.toJSON())
  }

  async loadStation(): Promise<Station> {
    if (this.#loadError) throw this.#loadError
    return this.#station
  }

  async saveStation(station: Station): Promise<void> {
    if (this.#saveError) throw this.#saveError
    this.saves.push(station)
  }
}

type FakeErrors = { loadError?: Error | null; saveError?: Error | null }

function serviceLoading(station: Station, errors?: FakeErrors) {
  const storage = new FakeStationStorage(station, errors)
  return { storage, service: new StationService(storage) }
}

describe('StationService', () => {
  describe('get', () => {
    describe('with a stored station', () => {
      it('resolves to the station storage loads', async () => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.get()

        expect(station).toBe(A_STATION)
      })

      it('saves nothing', async () => {
        const { service, storage } = serviceLoading(A_STATION)

        await service.get()

        expect(storage.saves).toEqual([])
      })
    })

    describe('when loading fails', () => {
      it('rejects with the load error', async () => {
        const { service } = serviceLoading(A_STATION, {
          loadError: A_LOAD_ERROR
        })

        const getting = service.get()

        await expect(getting).rejects.toBe(A_LOAD_ERROR)
      })
    })
  })

  describe('update', () => {
    describe('with no changes', () => {
      it('returns the stored station', async () => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({})

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })

      it('saves the stored station back once', async () => {
        const { service, storage } = serviceLoading(A_STATION)

        await service.update({})

        expect(storage.savedRecords).toEqual([A_STATION_RECORD])
      })
    })

    describe('with the default station stored', () => {
      it('applies the changes to the default station', async () => {
        const { service } = serviceLoading(THE_DEFAULT_STATION)

        const station = await service.update({ qth: 'Newington, CT' })

        expect(station.toJSON()).toEqual({
          ...THE_DEFAULT_STATION_RECORD,
          qth: 'Newington, CT'
        })
      })

      it('saves the changed default station', async () => {
        const { service, storage } = serviceLoading(THE_DEFAULT_STATION)

        await service.update({ qth: 'Newington, CT' })

        expect(storage.savedRecords).toEqual([
          { ...THE_DEFAULT_STATION_RECORD, qth: 'Newington, CT' }
        ])
      })
    })

    describe('with one change', () => {
      it('leaves the other fields unchanged', async () => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({ qth: 'Boston, MA' })

        expect(station.toJSON()).toEqual({
          ...A_STATION_RECORD,
          qth: 'Boston, MA'
        })
      })
    })

    describe('with every field', () => {
      it('returns the changed station', async () => {
        const { service } = serviceLoading(THE_DEFAULT_STATION)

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

      it('saves the changed station once', async () => {
        const { service, storage } = serviceLoading(THE_DEFAULT_STATION)

        await service.update({
          callsign: 'k1abc',
          operatorName: 'Ada',
          qth: 'Boston',
          grid: 'fn42ab'
        })

        expect(storage.savedRecords).toEqual([
          {
            callsign: 'K1ABC',
            operatorName: 'Ada',
            qth: 'Boston',
            grid: 'FN42ab'
          }
        ])
      })

      it('saves the same Station it returns', async () => {
        const { service, storage } = serviceLoading(THE_DEFAULT_STATION)

        const station = await service.update({
          callsign: 'k1abc',
          operatorName: 'Ada',
          qth: 'Boston',
          grid: 'fn42ab'
        })

        expect(storage.saves[0]).toBe(station)
      })
    })

    describe('called twice', () => {
      it('loads from storage each time rather than using its last save', async () => {
        const { service } = serviceLoading(A_STATION)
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
          const { service } = serviceLoading(A_STATION)

          const station = await service.update({ callsign })

          expect(station.callsign.toString()).toBe(stored)
        }
      )

      it.each([
        { callsign: '', why: 'empty' },
        { callsign: '   ', why: 'only spaces' },
        { callsign: ' \t\n ', why: 'only whitespace' }
      ])('resets it to the default when it is $why', async ({ callsign }) => {
        const { service } = serviceLoading(A_STATION)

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
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ callsign })

        await expect(updating).rejects.toThrow(
          `"${callsign}" doesn't look like a callsign`
        )
      })

      it('reports the trimmed callsign when it rejects one', async () => {
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ callsign: '  W1 AW  ' })

        await expect(updating).rejects.toThrow(
          '"W1 AW" doesn\'t look like a callsign'
        )
      })

      it('saves nothing when it rejects one', async () => {
        const { service, storage } = serviceLoading(A_STATION)

        await service.update({ callsign: 'W1AW-1' }).catch(() => undefined)

        expect(storage.saves).toEqual([])
      })
    })

    describe('with an operator name', () => {
      it('stores it trimmed', async () => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({ operatorName: '  Ada L.  ' })

        expect(station.operatorName).toBe('Ada L.')
      })

      it.each([
        { operatorName: '', why: 'empty' },
        { operatorName: '   ', why: 'only spaces' },
        { operatorName: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ operatorName }) => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({ operatorName })

        expect(station.operatorName).toBe(null)
      })
    })

    describe('with a QTH', () => {
      it('stores it trimmed', async () => {
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({ qth: '  Boston, MA  ' })

        expect(station.qth).toBe('Boston, MA')
      })

      it.each([
        { qth: '', why: 'empty' },
        { qth: '   ', why: 'only spaces' },
        { qth: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ qth }) => {
        const { service } = serviceLoading(A_STATION)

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
        const { service } = serviceLoading(A_STATION)

        const station = await service.update({ grid })

        expect(station.grid?.toString()).toBe(stored)
      })

      it.each([
        { grid: '', why: 'empty' },
        { grid: '   ', why: 'only spaces' },
        { grid: ' \t\n ', why: 'only whitespace' }
      ])('clears it when it is $why', async ({ grid }) => {
        const { service } = serviceLoading(A_STATION)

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
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ grid })

        await expect(updating).rejects.toThrow(
          `"${grid}" doesn't look like a grid square`
        )
      })

      it('reports the trimmed grid when it rejects one', async () => {
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ grid: '  SN42  ' })

        await expect(updating).rejects.toThrow(
          '"SN42" doesn\'t look like a grid square'
        )
      })

      it('saves nothing when it rejects one', async () => {
        const { service, storage } = serviceLoading(A_STATION)

        await service.update({ grid: 'SN42' }).catch(() => undefined)

        expect(storage.saves).toEqual([])
      })
    })

    describe('with a valid callsign and an invalid grid', () => {
      it('rejects for the grid', async () => {
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ callsign: 'K1ABC', grid: 'SN42' })

        await expect(updating).rejects.toThrow(
          '"SN42" doesn\'t look like a grid square'
        )
      })

      it('saves nothing', async () => {
        const { service, storage } = serviceLoading(A_STATION)

        await service
          .update({ callsign: 'K1ABC', grid: 'SN42' })
          .catch(() => undefined)

        expect(storage.saves).toEqual([])
      })
    })

    describe('with an invalid callsign and an invalid grid', () => {
      it('rejects for the callsign', async () => {
        const { service } = serviceLoading(A_STATION)

        const updating = service.update({ callsign: 'W1AW-1', grid: 'SN42' })

        await expect(updating).rejects.toThrow(
          '"W1AW-1" doesn\'t look like a callsign'
        )
      })
    })

    describe('when loading fails', () => {
      it('rejects with the load error', async () => {
        const { service } = serviceLoading(A_STATION, {
          loadError: A_LOAD_ERROR
        })

        const updating = service.update({ qth: 'Boston' })

        await expect(updating).rejects.toBe(A_LOAD_ERROR)
      })

      it('saves nothing', async () => {
        const { service, storage } = serviceLoading(A_STATION, {
          loadError: A_LOAD_ERROR
        })

        await service.update({ qth: 'Boston' }).catch(() => undefined)

        expect(storage.saves).toEqual([])
      })
    })

    describe('when saving fails', () => {
      it('rejects with the save error', async () => {
        const { service } = serviceLoading(A_STATION, {
          saveError: A_SAVE_ERROR
        })

        const updating = service.update({ qth: 'Boston' })

        await expect(updating).rejects.toBe(A_SAVE_ERROR)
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
