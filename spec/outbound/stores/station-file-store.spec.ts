import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Station } from '@domain/station'
import { FolderVault } from '@stores/folder-vault'
import { StationFileStore } from '@stores/station-file-store'

import type { StationJSON } from '@domain/station'

vi.mock('@stores/folder-vault')

const A_VAULT_ROOT = '/vault'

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

const A_RECORD_WITH_AN_8_CHARACTER_GRID = {
  ...A_STATION_RECORD,
  grid: 'FN31pr45'
}

const A_STATION = Station.fromJSON(A_STATION_RECORD)

const A_PARSE_ERROR = new SyntaxError('Unexpected end of JSON input')
const A_READ_ERROR = new Error('EACCES: permission denied, open')
const A_WRITE_ERROR = new Error('EACCES: permission denied, rename')

function storeWithVault() {
  const vault = new FolderVault(A_VAULT_ROOT)
  return { vault, store: new StationFileStore(vault) }
}

function storeReading(parsed: unknown) {
  const { vault, store } = storeWithVault()
  vi.mocked(vault.readJSON).mockResolvedValue(parsed)
  return { vault, store }
}

describe('StationFileStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('loadStation', () => {
    describe('when the file holds a complete record', () => {
      it('reads station.json from the vault', async () => {
        const { vault, store } = storeReading(A_STATION_RECORD)

        await store.loadStation()

        expect(vault.readJSON).toHaveBeenCalledWith('station.json')
      })

      it('reads only once', async () => {
        const { vault, store } = storeReading(A_STATION_RECORD)

        await store.loadStation()

        expect(vault.readJSON).toHaveBeenCalledTimes(1)
      })

      it('resolves to a Station', async () => {
        const { store } = storeReading(A_STATION_RECORD)

        const station = await store.loadStation()

        expect(station).toBeInstanceOf(Station)
      })

      it('resolves to the station the record holds', async () => {
        const { store } = storeReading(A_STATION_RECORD)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })

      it('writes nothing', async () => {
        const { vault, store } = storeReading(A_STATION_RECORD)

        await store.loadStation()

        expect(vault.writeJSON).not.toHaveBeenCalled()
      })
    })

    describe('when the file is missing', () => {
      it('resolves to a Station', async () => {
        const { store } = storeReading(null)

        const station = await store.loadStation()

        expect(station).toBeInstanceOf(Station)
      })

      it('resolves to the default station', async () => {
        const { store } = storeReading(null)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })

      it('writes nothing', async () => {
        const { vault, store } = storeReading(null)

        await store.loadStation()

        expect(vault.writeJSON).not.toHaveBeenCalled()
      })
    })

    describe('when the file holds a partial record', () => {
      it('leaves the missing fields empty', async () => {
        const { store } = storeReading(A_PARTIAL_STATION_RECORD)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual({
          callsign: 'W1AW',
          operatorName: null,
          qth: null,
          grid: 'FN31pr'
        })
      })
    })

    describe('when the file holds an empty record', () => {
      it('resolves to the default station', async () => {
        const { store } = storeReading({})

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when the file holds a record with an extra field', () => {
      it('drops the extra field', async () => {
        const { store } = storeReading(A_RECORD_WITH_AN_EXTRA_FIELD)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(A_STATION_RECORD)
      })
    })

    describe('when the file holds a record whose fields are the wrong type', () => {
      it('resolves to the default station', async () => {
        const { store } = storeReading(A_RECORD_WITH_FIELDS_OF_THE_WRONG_TYPE)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when the file holds a record with null fields', () => {
      it('resolves to the default station', async () => {
        const { store } = storeReading(A_RECORD_WITH_NULL_FIELDS)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when the file holds a record with an invalid callsign', () => {
      it('resolves to the default callsign', async () => {
        const { store } = storeReading(A_RECORD_WITH_AN_INVALID_CALLSIGN)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual({
          ...A_STATION_RECORD,
          callsign: 'N0CALL'
        })
      })
    })

    describe('when the file holds a record with an invalid grid', () => {
      it('resolves to no grid', async () => {
        const { store } = storeReading(A_RECORD_WITH_AN_INVALID_GRID)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual({ ...A_STATION_RECORD, grid: null })
      })
    })

    describe('when the file holds a record with an 8-character grid', () => {
      it('resolves to its whole 8-character grid square', async () => {
        const { store } = storeReading(A_RECORD_WITH_AN_8_CHARACTER_GRID)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(A_RECORD_WITH_AN_8_CHARACTER_GRID)
      })
    })

    describe('when the file holds an array', () => {
      it('resolves to the default station', async () => {
        const { store } = storeReading(['W1AW', 'FN31pr'])

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when the file holds JSON that is not an object', () => {
      it.each([
        { parsed: 'W1AW', why: 'a string' },
        { parsed: 42, why: 'a number' },
        { parsed: true, why: 'a boolean' }
      ])('resolves to the default station for $why', async ({ parsed }) => {
        const { store } = storeReading(parsed)

        const station = await store.loadStation()

        expect(station.toJSON()).toEqual(THE_DEFAULT_STATION_RECORD)
      })
    })

    describe('when the file holds malformed JSON', () => {
      it('rejects with the parse error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockRejectedValue(A_PARSE_ERROR)

        const loading = store.loadStation()

        await expect(loading).rejects.toBe(A_PARSE_ERROR)
      })

      it('writes nothing', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockRejectedValue(A_PARSE_ERROR)

        await store.loadStation().catch(() => undefined)

        expect(vault.writeJSON).not.toHaveBeenCalled()
      })
    })

    describe('when reading fails', () => {
      it('rejects with the read error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockRejectedValue(A_READ_ERROR)

        const loading = store.loadStation()

        await expect(loading).rejects.toBe(A_READ_ERROR)
      })
    })
  })

  describe('saveStation', () => {
    describe('when the vault writes', () => {
      it('writes to station.json in the vault', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.saveStation(A_STATION)

        expect(vault.writeJSON).toHaveBeenCalledWith(
          'station.json',
          expect.anything()
        )
      })

      it('passes the station itself rather than a copy', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.saveStation(A_STATION)

        expect(vi.mocked(vault.writeJSON).mock.lastCall?.[1]).toBe(A_STATION)
      })

      it('writes only once', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.saveStation(A_STATION)

        expect(vault.writeJSON).toHaveBeenCalledTimes(1)
      })

      it('reads nothing', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.saveStation(A_STATION)

        expect(vault.readJSON).not.toHaveBeenCalled()
      })

      it('resolves to undefined', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        const saved = await store.saveStation(A_STATION)

        expect(saved).toBe(undefined)
      })
    })

    describe('when the vault has not finished writing', () => {
      it('stays pending until the vault write settles', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockReturnValue(new Promise(() => {}))
        const settled = vi.fn()

        store.saveStation(A_STATION).then(settled, settled)
        await new Promise(resolve => setTimeout(resolve, 0))

        expect(settled).not.toHaveBeenCalled()
      })
    })

    describe('when writing fails', () => {
      it('rejects with the write error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockRejectedValue(A_WRITE_ERROR)

        const saving = store.saveStation(A_STATION)

        await expect(saving).rejects.toBe(A_WRITE_ERROR)
      })
    })
  })
})
