import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FolderVault } from '@stores/folder-vault'
import { StationFileStore } from '@stores/station-file-store'

vi.mock('@stores/folder-vault')

const A_VAULT_ROOT = '/vault'

const A_STATION_RECORD = {
  callsign: 'W1AW',
  operatorName: 'Hiram Percy Maxim',
  qth: 'Newington, CT',
  grid: 'FN31pr'
}

const A_PARSE_ERROR = new SyntaxError('Unexpected end of JSON input')
const A_READ_ERROR = new Error('EACCES: permission denied, open')
const A_WRITE_ERROR = new Error('EACCES: permission denied, rename')

function storeWithVault() {
  const vault = new FolderVault(A_VAULT_ROOT)
  return { vault, store: new StationFileStore(vault) }
}

/* characterization: these record what StationFileStore does today */
describe('StationFileStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('read', () => {
    describe('when the file holds a record', () => {
      it('reads station.json from the vault', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(A_STATION_RECORD)

        await store.read()

        expect(vault.readJSON).toHaveBeenCalledWith('station.json')
      })

      it('reads only once', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(A_STATION_RECORD)

        await store.read()

        expect(vault.readJSON).toHaveBeenCalledTimes(1)
      })

      it('resolves to the record the vault parsed', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(A_STATION_RECORD)

        const record = await store.read()

        expect(record).toBe(A_STATION_RECORD)
      })

      it('writes nothing', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(A_STATION_RECORD)

        await store.read()

        expect(vault.writeJSON).not.toHaveBeenCalled()
      })
    })

    describe('when the file holds JSON that is not an object', () => {
      it.each([
        { parsed: 'W1AW', why: 'a string' },
        { parsed: 42, why: 'a number' },
        { parsed: ['W1AW'], why: 'an array' }
      ])('resolves to it unchanged when it is $why', async ({ parsed }) => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(parsed)

        const record = await store.read()

        expect(record).toEqual(parsed)
      })
    })

    describe('when the file is missing', () => {
      it('resolves to null', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockResolvedValue(null)

        const record = await store.read()

        expect(record).toBe(null)
      })
    })

    describe('when the file holds malformed JSON', () => {
      it('rejects with the parse error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockRejectedValue(A_PARSE_ERROR)

        const reading = store.read()

        await expect(reading).rejects.toBe(A_PARSE_ERROR)
      })
    })

    describe('when reading fails', () => {
      it('rejects with the read error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.readJSON).mockRejectedValue(A_READ_ERROR)

        const reading = store.read()

        await expect(reading).rejects.toBe(A_READ_ERROR)
      })
    })
  })

  describe('write', () => {
    describe('when the vault writes', () => {
      it('writes the record to station.json in the vault', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.write(A_STATION_RECORD)

        expect(vault.writeJSON).toHaveBeenCalledWith(
          'station.json',
          A_STATION_RECORD
        )
      })

      it('passes the record itself rather than a copy', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.write(A_STATION_RECORD)

        expect(vi.mocked(vault.writeJSON).mock.calls[0][1]).toBe(
          A_STATION_RECORD
        )
      })

      it('writes only once', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.write(A_STATION_RECORD)

        expect(vault.writeJSON).toHaveBeenCalledTimes(1)
      })

      it('reads nothing', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        await store.write(A_STATION_RECORD)

        expect(vault.readJSON).not.toHaveBeenCalled()
      })

      it('resolves to undefined', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockResolvedValue()

        const written = await store.write(A_STATION_RECORD)

        expect(written).toBe(undefined)
      })
    })

    describe('when the vault has not finished writing', () => {
      it('stays pending until the vault write settles', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockReturnValue(new Promise(() => {}))
        const settled = vi.fn()

        store.write(A_STATION_RECORD).then(settled, settled)
        await new Promise(resolve => setTimeout(resolve, 0))

        expect(settled).not.toHaveBeenCalled()
      })
    })

    describe('when writing fails', () => {
      it('rejects with the write error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.writeJSON).mockRejectedValue(A_WRITE_ERROR)

        const writing = store.write(A_STATION_RECORD)

        await expect(writing).rejects.toBe(A_WRITE_ERROR)
      })
    })
  })
})
