import { randomUUID } from 'node:crypto'
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile
} from 'node:fs/promises'
import { homedir } from 'node:os'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  FolderVault,
  resolveVaultDirectory,
  vaultDirectory
} from '@stores/folder-vault'

vi.mock('node:fs/promises')
vi.mock('node:crypto')
vi.mock('node:os')

const A_VAULT_ROOT = '/vault'
const A_UUID = '00000000-1111-2222-3333-444444444444'
const A_HOME = '/home/hiram'
const A_WORKING_DIRECTORY = '/work'

const A_FILE = 'station.json'
const A_FILE_PATH = '/vault/station.json'
const A_TEMPORARY_FILE_PATH = `/vault/station.json.${A_UUID}.tmp`

const A_NESTED_FILE = 'logs/2026/contacts.json'
const A_NESTED_FOLDER_PATH = '/vault/logs/2026'
const A_NESTED_FILE_PATH = '/vault/logs/2026/contacts.json'
const A_NESTED_TEMPORARY_FILE_PATH = `/vault/logs/2026/contacts.json.${A_UUID}.tmp`

const AN_ESCAPING_FILE = '../a.json'
const AN_ESCAPE_MESSAGE = 'path escapes the vault: ../a.json'

const SOME_BYTES = Buffer.from('W1AW de K1A', 'utf8')
const SOME_MULTIBYTE_TEXT = 'Ünïcødé 73 ✓'
const A_RECORD = { callsign: 'W1AW', grid: 'FN31pr', power: 100 }
const A_RECORD_AS_WRITTEN =
  '{\n  "callsign": "W1AW",\n  "grid": "FN31pr",\n  "power": 100\n}\n'

const A_PARSE_ERROR_MESSAGE = 'Unexpected end of JSON input'
const A_BIGINT_ERROR_MESSAGE = 'Do not know how to serialize a BigInt'

function errorWithCode(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: something failed`), { code })
}

const A_MISSING_FILE_ERROR = errorWithCode('ENOENT')
const A_PERMISSION_ERROR = errorWithCode('EACCES')
const A_DIRECTORY_ERROR = errorWithCode('ERR_FS_EISDIR')
const AN_ERROR_WITHOUT_A_CODE = new Error('something failed')

function aFile(name: string) {
  return { name, isFile: () => true }
}

function aDirectory(name: string) {
  return { name, isFile: () => false }
}

function aVault() {
  return new FolderVault(A_VAULT_ROOT)
}

function fileHolds(contents: Buffer) {
  vi.mocked(readFile).mockResolvedValue(contents as never)
}

function folderHolds(entries: object[]) {
  vi.mocked(readdir).mockResolvedValue(entries as never)
}

function writtenText() {
  return vi.mocked(writeFile).mock.lastCall?.[1]?.toString()
}

describe('FolderVault (characterization)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(randomUUID).mockReturnValue(A_UUID)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('root', () => {
    describe('with an absolute root', () => {
      it('is the root', () => {
        const vault = new FolderVault('/vault')

        expect(vault.root).toBe('/vault')
      })
    })

    describe('with a trailing separator', () => {
      it('drops the separator', () => {
        const vault = new FolderVault('/vault/')

        expect(vault.root).toBe('/vault')
      })
    })

    describe('with dot segments', () => {
      it('normalizes them away', () => {
        const vault = new FolderVault('/data/./other/../vault')

        expect(vault.root).toBe('/data/vault')
      })
    })

    describe('with a relative root', () => {
      it('resolves it against the working directory', () => {
        vi.spyOn(process, 'cwd').mockReturnValue(A_WORKING_DIRECTORY)

        const vault = new FolderVault('vault')

        expect(vault.root).toBe('/work/vault')
      })
    })
  })

  describe('readBytes', () => {
    describe('when the file exists', () => {
      it('reads the file at its full path', async () => {
        fileHolds(SOME_BYTES)

        await aVault().readBytes(A_NESTED_FILE)

        expect(readFile).toHaveBeenCalledWith(A_NESTED_FILE_PATH)
      })

      it('resolves to its bytes', async () => {
        fileHolds(SOME_BYTES)

        const bytes = await aVault().readBytes(A_FILE)

        expect(bytes).toBe(SOME_BYTES)
      })
    })

    describe('when the file is missing', () => {
      it('resolves to null', async () => {
        vi.mocked(readFile).mockRejectedValue(A_MISSING_FILE_ERROR)

        const bytes = await aVault().readBytes(A_FILE)

        expect(bytes).toBe(null)
      })
    })

    describe('when reading fails for another reason', () => {
      it('rejects with the read error', async () => {
        vi.mocked(readFile).mockRejectedValue(A_PERMISSION_ERROR)

        const reading = aVault().readBytes(A_FILE)

        await expect(reading).rejects.toBe(A_PERMISSION_ERROR)
      })
    })

    describe('when reading fails with an error without a code', () => {
      it('rejects with the read error', async () => {
        vi.mocked(readFile).mockRejectedValue(AN_ERROR_WITHOUT_A_CODE)

        const reading = aVault().readBytes(A_FILE)

        await expect(reading).rejects.toBe(AN_ERROR_WITHOUT_A_CODE)
      })
    })
  })

  describe('readText', () => {
    describe('when the file exists', () => {
      it('decodes its bytes as UTF-8', async () => {
        fileHolds(Buffer.from(SOME_MULTIBYTE_TEXT, 'utf8'))

        const text = await aVault().readText(A_FILE)

        expect(text).toBe(SOME_MULTIBYTE_TEXT)
      })

      it('reads the file at its full path', async () => {
        fileHolds(SOME_BYTES)

        await aVault().readText(A_FILE)

        expect(readFile).toHaveBeenCalledWith(A_FILE_PATH)
      })
    })

    describe('when the file is missing', () => {
      it('resolves to null', async () => {
        vi.mocked(readFile).mockRejectedValue(A_MISSING_FILE_ERROR)

        const text = await aVault().readText(A_FILE)

        expect(text).toBe(null)
      })
    })

    describe('when reading fails for another reason', () => {
      it('rejects with the read error', async () => {
        vi.mocked(readFile).mockRejectedValue(A_PERMISSION_ERROR)

        const reading = aVault().readText(A_FILE)

        await expect(reading).rejects.toBe(A_PERMISSION_ERROR)
      })
    })
  })

  describe('readJSON', () => {
    describe('when the file holds JSON', () => {
      it('resolves to the parsed value', async () => {
        fileHolds(Buffer.from(JSON.stringify(A_RECORD), 'utf8'))

        const value = await aVault().readJSON(A_FILE)

        expect(value).toEqual({ callsign: 'W1AW', grid: 'FN31pr', power: 100 })
      })

      it('reads the file at its full path', async () => {
        fileHolds(Buffer.from('{}', 'utf8'))

        await aVault().readJSON(A_FILE)

        expect(readFile).toHaveBeenCalledWith(A_FILE_PATH)
      })
    })

    describe('when the file holds the JSON null', () => {
      it('resolves to null', async () => {
        fileHolds(Buffer.from('null', 'utf8'))

        const value = await aVault().readJSON(A_FILE)

        expect(value).toBe(null)
      })
    })

    describe('when the file is missing', () => {
      it('resolves to null', async () => {
        vi.mocked(readFile).mockRejectedValue(A_MISSING_FILE_ERROR)

        const value = await aVault().readJSON(A_FILE)

        expect(value).toBe(null)
      })
    })

    describe('when the file holds malformed JSON', () => {
      it('rejects with the parse error', async () => {
        fileHolds(Buffer.from('{ "callsign": ', 'utf8'))

        const reading = aVault().readJSON(A_FILE)

        await expect(reading).rejects.toThrow(A_PARSE_ERROR_MESSAGE)
      })
    })

    describe('when the file is empty', () => {
      it('rejects with the parse error', async () => {
        fileHolds(Buffer.alloc(0))

        const reading = aVault().readJSON(A_FILE)

        await expect(reading).rejects.toThrow(A_PARSE_ERROR_MESSAGE)
      })
    })

    describe('when reading fails for another reason', () => {
      it('rejects with the read error', async () => {
        vi.mocked(readFile).mockRejectedValue(A_PERMISSION_ERROR)

        const reading = aVault().readJSON(A_FILE)

        await expect(reading).rejects.toBe(A_PERMISSION_ERROR)
      })
    })
  })

  describe('writeBytes', () => {
    describe('when every step succeeds', () => {
      it('creates the parent folder recursively', async () => {
        await aVault().writeBytes(A_NESTED_FILE, SOME_BYTES)

        expect(mkdir).toHaveBeenCalledWith(A_NESTED_FOLDER_PATH, {
          recursive: true
        })
      })

      it('writes the bytes to a temporary file beside the target', async () => {
        await aVault().writeBytes(A_NESTED_FILE, SOME_BYTES)

        expect(writeFile).toHaveBeenCalledWith(
          A_NESTED_TEMPORARY_FILE_PATH,
          SOME_BYTES
        )
      })

      it('renames the temporary file over the target', async () => {
        await aVault().writeBytes(A_NESTED_FILE, SOME_BYTES)

        expect(rename).toHaveBeenCalledWith(
          A_NESTED_TEMPORARY_FILE_PATH,
          A_NESTED_FILE_PATH
        )
      })

      it('creates the folder, then writes, then renames', async () => {
        await aVault().writeBytes(A_FILE, SOME_BYTES)

        const [creating] = vi.mocked(mkdir).mock.invocationCallOrder
        const [writing] = vi.mocked(writeFile).mock.invocationCallOrder
        const [renaming] = vi.mocked(rename).mock.invocationCallOrder
        expect([writing - creating, renaming - writing]).toEqual([1, 1])
      })

      it('removes nothing', async () => {
        await aVault().writeBytes(A_FILE, SOME_BYTES)

        expect(rm).not.toHaveBeenCalled()
      })

      it('resolves to undefined', async () => {
        const written = await aVault().writeBytes(A_FILE, SOME_BYTES)

        expect(written).toBe(undefined)
      })
    })

    describe('with a file at the root of the vault', () => {
      it('creates the vault folder', async () => {
        await aVault().writeBytes(A_FILE, SOME_BYTES)

        expect(mkdir).toHaveBeenCalledWith('/vault', { recursive: true })
      })
    })

    describe('with an empty path', () => {
      /* suspected bug: the root itself passes the path check, so the
         temporary file lands beside the vault, outside it */
      it('renames a temporary file beside the vault over the vault', async () => {
        await aVault().writeBytes('', SOME_BYTES)

        expect(rename).toHaveBeenCalledWith(`/vault.${A_UUID}.tmp`, '/vault')
      })
    })

    describe('when creating the folder fails', () => {
      it('rejects with the folder error', async () => {
        vi.mocked(mkdir).mockRejectedValue(A_PERMISSION_ERROR)

        const writing = aVault().writeBytes(A_FILE, SOME_BYTES)

        await expect(writing).rejects.toBe(A_PERMISSION_ERROR)
      })

      it('writes nothing', async () => {
        vi.mocked(mkdir).mockRejectedValue(A_PERMISSION_ERROR)

        await aVault()
          .writeBytes(A_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(writeFile).not.toHaveBeenCalled()
      })

      it('removes nothing', async () => {
        vi.mocked(mkdir).mockRejectedValue(A_PERMISSION_ERROR)

        await aVault()
          .writeBytes(A_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(rm).not.toHaveBeenCalled()
      })
    })

    describe('when writing the temporary file fails', () => {
      it('rejects with the write error', async () => {
        vi.mocked(writeFile).mockRejectedValue(A_PERMISSION_ERROR)

        const writing = aVault().writeBytes(A_FILE, SOME_BYTES)

        await expect(writing).rejects.toBe(A_PERMISSION_ERROR)
      })

      it('removes the temporary file, ignoring whether it exists', async () => {
        vi.mocked(writeFile).mockRejectedValue(A_PERMISSION_ERROR)

        await aVault()
          .writeBytes(A_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(rm).toHaveBeenCalledWith(A_TEMPORARY_FILE_PATH, { force: true })
      })

      it('renames nothing', async () => {
        vi.mocked(writeFile).mockRejectedValue(A_PERMISSION_ERROR)

        await aVault()
          .writeBytes(A_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(rename).not.toHaveBeenCalled()
      })
    })

    describe('when renaming fails', () => {
      it('rejects with the rename error', async () => {
        vi.mocked(rename).mockRejectedValue(A_PERMISSION_ERROR)

        const writing = aVault().writeBytes(A_FILE, SOME_BYTES)

        await expect(writing).rejects.toBe(A_PERMISSION_ERROR)
      })

      it('removes the temporary file, ignoring whether it exists', async () => {
        vi.mocked(rename).mockRejectedValue(A_PERMISSION_ERROR)

        await aVault()
          .writeBytes(A_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(rm).toHaveBeenCalledWith(A_TEMPORARY_FILE_PATH, { force: true })
      })
    })

    describe('when renaming fails and so does the cleanup', () => {
      /* suspected bug: the cleanup's error replaces the rename's */
      it('rejects with the cleanup error', async () => {
        vi.mocked(rename).mockRejectedValue(A_PERMISSION_ERROR)
        vi.mocked(rm).mockRejectedValue(A_DIRECTORY_ERROR)

        const writing = aVault().writeBytes(A_FILE, SOME_BYTES)

        await expect(writing).rejects.toBe(A_DIRECTORY_ERROR)
      })
    })
  })

  describe('writeText', () => {
    it('writes the text encoded as UTF-8', async () => {
      await aVault().writeText(A_FILE, SOME_MULTIBYTE_TEXT)

      expect(vi.mocked(writeFile).mock.lastCall?.[1]).toEqual(
        Buffer.from(SOME_MULTIBYTE_TEXT, 'utf8')
      )
    })

    it('renames the temporary file over the target', async () => {
      await aVault().writeText(A_FILE, SOME_MULTIBYTE_TEXT)

      expect(rename).toHaveBeenCalledWith(A_TEMPORARY_FILE_PATH, A_FILE_PATH)
    })

    describe('when writing fails', () => {
      it('rejects with the write error', async () => {
        vi.mocked(writeFile).mockRejectedValue(A_PERMISSION_ERROR)

        const writing = aVault().writeText(A_FILE, SOME_MULTIBYTE_TEXT)

        await expect(writing).rejects.toBe(A_PERMISSION_ERROR)
      })
    })
  })

  describe('writeJSON', () => {
    it('writes the value as JSON indented two spaces, ending in a newline', async () => {
      await aVault().writeJSON(A_FILE, A_RECORD)

      expect(writtenText()).toBe(A_RECORD_AS_WRITTEN)
    })

    it('renames the temporary file over the target', async () => {
      await aVault().writeJSON(A_FILE, A_RECORD)

      expect(rename).toHaveBeenCalledWith(A_TEMPORARY_FILE_PATH, A_FILE_PATH)
    })

    describe('with null', () => {
      it('writes the JSON null', async () => {
        await aVault().writeJSON(A_FILE, null)

        expect(writtenText()).toBe('null\n')
      })
    })

    describe('with undefined', () => {
      /* suspected bug: JSON.stringify gives undefined, which is written as
         the text "undefined", a file readJSON can't parse */
      it('writes the text undefined', async () => {
        await aVault().writeJSON(A_FILE, undefined)

        expect(writtenText()).toBe('undefined\n')
      })
    })

    describe('with a value JSON can not hold', () => {
      it('rejects with the serialization error', async () => {
        const writing = aVault().writeJSON(A_FILE, { big: 1n })

        await expect(writing).rejects.toThrow(A_BIGINT_ERROR_MESSAGE)
      })

      it('writes nothing', async () => {
        await aVault()
          .writeJSON(A_FILE, { big: 1n })
          .catch(() => undefined)

        expect(writeFile).not.toHaveBeenCalled()
      })
    })
  })

  describe('list', () => {
    describe('when the folder holds no entries', () => {
      it('resolves to an empty list', async () => {
        folderHolds([])

        const names = await aVault().list('logs')

        expect(names).toEqual([])
      })
    })

    describe('when the folder holds one file', () => {
      it('resolves to its name', async () => {
        folderHolds([aFile('a.json')])

        const names = await aVault().list('logs')

        expect(names).toEqual(['a.json'])
      })
    })

    describe('when the folder holds three files', () => {
      it('resolves to their names in the order read', async () => {
        folderHolds([aFile('c.json'), aFile('a.json'), aFile('b.json')])

        const names = await aVault().list('logs')

        expect(names).toEqual(['c.json', 'a.json', 'b.json'])
      })
    })

    describe('when the folder holds files and folders', () => {
      it('resolves to the names of the files only', async () => {
        folderHolds([aDirectory('2025'), aFile('a.json'), aDirectory('2026')])

        const names = await aVault().list('logs')

        expect(names).toEqual(['a.json'])
      })
    })

    describe('when the folder holds temporary files', () => {
      it('leaves them out', async () => {
        folderHolds([
          aFile('a.json'),
          aFile(`a.json.${A_UUID}.tmp`),
          aFile('b.json')
        ])

        const names = await aVault().list('logs')

        expect(names).toEqual(['a.json', 'b.json'])
      })
    })

    describe('when a name ends in tmp without a dot', () => {
      it('keeps it', async () => {
        folderHolds([aFile('notes.atmp'), aFile('tmp')])

        const names = await aVault().list('logs')

        expect(names).toEqual(['notes.atmp', 'tmp'])
      })
    })

    describe('when a name holds .tmp before its end', () => {
      it('keeps it', async () => {
        folderHolds([aFile('a.tmp.json')])

        const names = await aVault().list('logs')

        expect(names).toEqual(['a.tmp.json'])
      })
    })

    describe('when the folder exists', () => {
      it('reads it at its full path with file types', async () => {
        folderHolds([])

        await aVault().list('logs/2026')

        expect(readdir).toHaveBeenCalledWith(A_NESTED_FOLDER_PATH, {
          withFileTypes: true
        })
      })
    })

    describe('with an empty path', () => {
      it('reads the vault folder itself', async () => {
        folderHolds([])

        await aVault().list('')

        expect(readdir).toHaveBeenCalledWith('/vault', { withFileTypes: true })
      })
    })

    describe('when the folder is missing', () => {
      it('resolves to an empty list', async () => {
        vi.mocked(readdir).mockRejectedValue(A_MISSING_FILE_ERROR)

        const names = await aVault().list('logs')

        expect(names).toEqual([])
      })
    })

    describe('when reading the folder fails for another reason', () => {
      it('rejects with the read error', async () => {
        vi.mocked(readdir).mockRejectedValue(A_PERMISSION_ERROR)

        const listing = aVault().list('logs')

        await expect(listing).rejects.toBe(A_PERMISSION_ERROR)
      })
    })
  })

  describe('remove', () => {
    describe('when the file exists', () => {
      it('removes the file at its full path, with no options', async () => {
        await aVault().remove(A_NESTED_FILE)

        expect(rm).toHaveBeenCalledWith(A_NESTED_FILE_PATH)
      })

      it('resolves to true', async () => {
        const removed = await aVault().remove(A_FILE)

        expect(removed).toBe(true)
      })
    })

    describe('when the file is missing', () => {
      it('resolves to false', async () => {
        vi.mocked(rm).mockRejectedValue(A_MISSING_FILE_ERROR)

        const removed = await aVault().remove(A_FILE)

        expect(removed).toBe(false)
      })
    })

    describe('when the path is a folder', () => {
      it('rejects with the folder error', async () => {
        vi.mocked(rm).mockRejectedValue(A_DIRECTORY_ERROR)

        const removing = aVault().remove('logs')

        await expect(removing).rejects.toBe(A_DIRECTORY_ERROR)
      })
    })

    describe('when removing fails for another reason', () => {
      it('rejects with the remove error', async () => {
        vi.mocked(rm).mockRejectedValue(A_PERMISSION_ERROR)

        const removing = aVault().remove(A_FILE)

        await expect(removing).rejects.toBe(A_PERMISSION_ERROR)
      })
    })
  })

  describe('paths', () => {
    describe('with a path inside the vault', () => {
      it.each([
        { path: 'a.json', why: 'a file name', full: '/vault/a.json' },
        {
          path: 'logs/a.json',
          why: 'a nested path',
          full: '/vault/logs/a.json'
        },
        { path: './a.json', why: 'a leading dot', full: '/vault/a.json' },
        {
          path: 'logs/../a.json',
          why: 'a parent step that stays inside',
          full: '/vault/a.json'
        },
        {
          path: '/vault/a.json',
          why: 'an absolute path inside',
          full: '/vault/a.json'
        },
        { path: 'a.json/', why: 'a trailing separator', full: '/vault/a.json' }
      ])('reads $full for $why', async ({ path, full }) => {
        fileHolds(SOME_BYTES)

        await aVault().readBytes(path)

        expect(readFile).toHaveBeenCalledWith(full)
      })
    })

    describe('with a path that is the vault itself', () => {
      it.each([
        { path: '', why: 'an empty path' },
        { path: '.', why: 'a dot' },
        { path: 'logs/..', why: 'a step down and back' },
        { path: '/vault', why: 'the absolute root' }
      ])('reads the root for $why', async ({ path }) => {
        fileHolds(SOME_BYTES)

        await aVault().readBytes(path)

        expect(readFile).toHaveBeenCalledWith('/vault')
      })
    })

    describe('with a path that escapes the vault', () => {
      it.each([
        { path: '..', why: 'the parent folder' },
        { path: '../a.json', why: 'a file in the parent folder' },
        { path: '../vault-other/a.json', why: 'a sibling sharing a prefix' },
        { path: '../vaulta.json', why: 'a sibling file sharing a prefix' },
        { path: '/etc/passwd', why: 'an absolute path outside' },
        { path: 'logs/../../a.json', why: 'a step down and two up' }
      ])('rejects a read for $why, naming the path', async ({ path }) => {
        const reading = aVault().readBytes(path)

        await expect(reading).rejects.toThrow(`path escapes the vault: ${path}`)
      })

      it('reads nothing', async () => {
        await aVault()
          .readBytes(AN_ESCAPING_FILE)
          .catch(() => undefined)

        expect(readFile).not.toHaveBeenCalled()
      })

      it('rejects a write', async () => {
        const writing = aVault().writeBytes(AN_ESCAPING_FILE, SOME_BYTES)

        await expect(writing).rejects.toThrow(AN_ESCAPE_MESSAGE)
      })

      it('creates no folder for a write', async () => {
        await aVault()
          .writeBytes(AN_ESCAPING_FILE, SOME_BYTES)
          .catch(() => undefined)

        expect(mkdir).not.toHaveBeenCalled()
      })

      it('rejects a listing', async () => {
        const listing = aVault().list('..')

        await expect(listing).rejects.toThrow('path escapes the vault: ..')
      })

      it('lists nothing', async () => {
        await aVault()
          .list('..')
          .catch(() => undefined)

        expect(readdir).not.toHaveBeenCalled()
      })

      it('rejects a removal', async () => {
        const removing = aVault().remove(AN_ESCAPING_FILE)

        await expect(removing).rejects.toThrow(AN_ESCAPE_MESSAGE)
      })

      it('removes nothing', async () => {
        await aVault()
          .remove(AN_ESCAPING_FILE)
          .catch(() => undefined)

        expect(rm).not.toHaveBeenCalled()
      })
    })
  })
})

describe('resolveVaultDirectory (characterization)', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!

  function onPlatform(platform: NodeJS.Platform) {
    Object.defineProperty(process, 'platform', { value: platform })
  }

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(homedir).mockReturnValue(A_HOME)
    vi.stubEnv('LOCALAPPDATA', undefined)
    vi.stubEnv('XDG_DATA_HOME', undefined)
  })

  afterEach(() => {
    Object.defineProperty(process, 'platform', originalPlatform)
    vi.unstubAllEnvs()
  })

  describe('on Linux', () => {
    it('is under the home folder', () => {
      onPlatform('linux')

      expect(resolveVaultDirectory()).toBe(
        '/home/hiram/.local/share/shackalope/v1'
      )
    })

    it('follows XDG_DATA_HOME from the environment', () => {
      onPlatform('linux')
      vi.stubEnv('XDG_DATA_HOME', '/data')

      expect(resolveVaultDirectory()).toBe('/data/shackalope/v1')
    })
  })

  describe('on macOS', () => {
    it('is under the home folder', () => {
      onPlatform('darwin')

      expect(resolveVaultDirectory()).toBe(
        '/home/hiram/Library/Application Support/Shackalope/v1'
      )
    })
  })

  describe('on Windows', () => {
    it('is under the home folder', () => {
      onPlatform('win32')

      expect(resolveVaultDirectory()).toBe(
        '/home/hiram/AppData/Local/Shackalope/v1'
      )
    })

    it('follows LOCALAPPDATA from the environment', () => {
      onPlatform('win32')
      vi.stubEnv('LOCALAPPDATA', 'C:\\Users\\hiram\\AppData\\Local')

      expect(resolveVaultDirectory()).toBe(
        'C:\\Users\\hiram\\AppData\\Local/Shackalope/v1'
      )
    })
  })
})

/* node:path joins with the host's separator; these run on Linux, so the
   Windows cases record what posix join gives there */
describe('vaultDirectory (characterization)', () => {
  const A_WINDOWS_HOME = 'C:\\Users\\hiram'
  const A_LOCAL_APP_DATA = 'D:\\AppData'
  const AN_XDG_DATA_HOME = '/data/hiram'

  describe('on Windows', () => {
    describe('with LOCALAPPDATA', () => {
      it('is a Shackalope folder in it', () => {
        const directory = vaultDirectory({
          platform: 'win32',
          env: { LOCALAPPDATA: A_LOCAL_APP_DATA },
          home: A_WINDOWS_HOME
        })

        expect(directory).toBe('D:\\AppData/Shackalope/v1')
      })
    })

    describe('without LOCALAPPDATA', () => {
      it('is a Shackalope folder in AppData Local under the home folder', () => {
        const directory = vaultDirectory({
          platform: 'win32',
          env: {},
          home: A_WINDOWS_HOME
        })

        expect(directory).toBe('C:\\Users\\hiram/AppData/Local/Shackalope/v1')
      })
    })

    describe('with an empty LOCALAPPDATA', () => {
      it('falls back to the home folder', () => {
        const directory = vaultDirectory({
          platform: 'win32',
          env: { LOCALAPPDATA: '' },
          home: A_WINDOWS_HOME
        })

        expect(directory).toBe('C:\\Users\\hiram/AppData/Local/Shackalope/v1')
      })
    })

    describe('with XDG_DATA_HOME', () => {
      it('ignores it', () => {
        const directory = vaultDirectory({
          platform: 'win32',
          env: { XDG_DATA_HOME: AN_XDG_DATA_HOME },
          home: A_WINDOWS_HOME
        })

        expect(directory).toBe('C:\\Users\\hiram/AppData/Local/Shackalope/v1')
      })
    })
  })

  describe('on macOS', () => {
    it('is a Shackalope folder in Application Support', () => {
      const directory = vaultDirectory({
        platform: 'darwin',
        env: {},
        home: A_HOME
      })

      expect(directory).toBe(
        '/home/hiram/Library/Application Support/Shackalope/v1'
      )
    })

    describe('with XDG_DATA_HOME and LOCALAPPDATA', () => {
      it('ignores them', () => {
        const directory = vaultDirectory({
          platform: 'darwin',
          env: {
            XDG_DATA_HOME: AN_XDG_DATA_HOME,
            LOCALAPPDATA: A_LOCAL_APP_DATA
          },
          home: A_HOME
        })

        expect(directory).toBe(
          '/home/hiram/Library/Application Support/Shackalope/v1'
        )
      })
    })
  })

  describe('on Linux', () => {
    describe('without XDG_DATA_HOME', () => {
      it('is a shackalope folder in .local/share under the home folder', () => {
        const directory = vaultDirectory({
          platform: 'linux',
          env: {},
          home: A_HOME
        })

        expect(directory).toBe('/home/hiram/.local/share/shackalope/v1')
      })
    })

    describe('with XDG_DATA_HOME', () => {
      it('is a shackalope folder in it', () => {
        const directory = vaultDirectory({
          platform: 'linux',
          env: { XDG_DATA_HOME: AN_XDG_DATA_HOME },
          home: A_HOME
        })

        expect(directory).toBe('/data/hiram/shackalope/v1')
      })
    })

    describe('with an empty XDG_DATA_HOME', () => {
      it('falls back to the home folder', () => {
        const directory = vaultDirectory({
          platform: 'linux',
          env: { XDG_DATA_HOME: '' },
          home: A_HOME
        })

        expect(directory).toBe('/home/hiram/.local/share/shackalope/v1')
      })
    })

    describe('with LOCALAPPDATA', () => {
      it('ignores it', () => {
        const directory = vaultDirectory({
          platform: 'linux',
          env: { LOCALAPPDATA: A_LOCAL_APP_DATA },
          home: A_HOME
        })

        expect(directory).toBe('/home/hiram/.local/share/shackalope/v1')
      })
    })

    describe('with a relative XDG_DATA_HOME', () => {
      /* suspected bug: the XDG spec says a relative XDG_DATA_HOME is
         invalid and should be ignored; it's used, leaving the vault
         relative to the working directory */
      it('keeps it relative', () => {
        const directory = vaultDirectory({
          platform: 'linux',
          env: { XDG_DATA_HOME: 'data' },
          home: A_HOME
        })

        expect(directory).toBe('data/shackalope/v1')
      })
    })
  })

  describe('on another platform', () => {
    it('is laid out as on Linux', () => {
      const directory = vaultDirectory({
        platform: 'freebsd',
        env: {},
        home: A_HOME
      })

      expect(directory).toBe('/home/hiram/.local/share/shackalope/v1')
    })
  })
})
