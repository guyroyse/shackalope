import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CardImageFileStore } from '@stores/card-image-file-store'
import { FolderVault } from '@stores/folder-vault'

vi.mock('@stores/folder-vault')

const A_VAULT_ROOT = '/vault'
const THE_IMAGE_DIRECTORY = 'qsl-images'

const A_PNG_FILE = 'tower.png'
const A_JPG_FILE = 'antenna.jpg'
const A_GIF_FILE = 'dipole.gif'
const A_WEBP_FILE = 'yagi.webp'
const THE_SAME_NAME_AS_A_JPG = 'tower.jpg'
const THE_SAME_NAME_AS_A_GIF = 'tower.gif'
const AN_UPPERCASE_PNG_FILE = 'shack.PNG'

const A_PNG_IMAGE = { name: 'tower', file: A_PNG_FILE, mimeType: 'image/png' }
const A_JPG_IMAGE = {
  name: 'antenna',
  file: A_JPG_FILE,
  mimeType: 'image/jpeg'
}
const A_WEBP_IMAGE = { name: 'yagi', file: A_WEBP_FILE, mimeType: 'image/webp' }

const SOME_BYTES = Buffer.from('89504e470d0a1a0a', 'hex')

const A_LIST_ERROR = new Error('EACCES: permission denied, scandir')
const A_READ_ERROR = new Error('EACCES: permission denied, open')
const A_WRITE_ERROR = new Error('EACCES: permission denied, rename')
const A_REMOVE_ERROR = new Error('EACCES: permission denied, unlink')

function storeWithVault() {
  const vault = new FolderVault(A_VAULT_ROOT)
  return { vault, store: new CardImageFileStore(vault) }
}

function storeListing(files: string[]) {
  const { vault, store } = storeWithVault()
  vi.mocked(vault.list).mockResolvedValue(files)
  vi.mocked(vault.readBytes).mockResolvedValue(SOME_BYTES)
  vi.mocked(vault.writeBytes).mockResolvedValue()
  vi.mocked(vault.remove).mockResolvedValue(true)
  return { vault, store }
}

function writeOrder(vault: FolderVault) {
  return vi.mocked(vault.writeBytes).mock.invocationCallOrder[0]
}

describe('CardImageFileStore (characterization)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('listCardImages', () => {
    it('lists the image directory', async () => {
      const { vault, store } = storeListing([])

      await store.listCardImages()

      expect(vault.list).toHaveBeenCalledWith(THE_IMAGE_DIRECTORY)
    })

    describe('when the directory holds no files', () => {
      it('resolves to no images', async () => {
        const { store } = storeListing([])

        const images = await store.listCardImages()

        expect(images).toEqual([])
      })
    })

    describe('when the directory holds one image', () => {
      it('resolves to the image', async () => {
        const { store } = storeListing([A_PNG_FILE])

        const images = await store.listCardImages()

        expect(images).toEqual([A_PNG_IMAGE])
      })
    })

    describe('when the directory holds three images', () => {
      it('resolves to them sorted by name', async () => {
        const { store } = storeListing([A_WEBP_FILE, A_PNG_FILE, A_JPG_FILE])

        const images = await store.listCardImages()

        expect(images).toEqual([A_JPG_IMAGE, A_PNG_IMAGE, A_WEBP_IMAGE])
      })
    })

    describe('with each supported extension', () => {
      it.each([
        { file: 'a.png', mimeType: 'image/png' },
        { file: 'a.jpg', mimeType: 'image/jpeg' },
        { file: 'a.jpeg', mimeType: 'image/jpeg' },
        { file: 'a.gif', mimeType: 'image/gif' },
        { file: 'a.webp', mimeType: 'image/webp' },
        { file: 'a.PNG', mimeType: 'image/png' },
        { file: 'a.JpEg', mimeType: 'image/jpeg' },
        { file: 'a.WEBP', mimeType: 'image/webp' }
      ])('gives $file the type $mimeType', async ({ file, mimeType }) => {
        const { store } = storeListing([file])

        const [image] = await store.listCardImages()

        expect(image.mimeType).toEqual(mimeType)
      })
    })

    describe('with unsupported files', () => {
      it.each([
        { file: 'notes.txt', why: 'a text file' },
        { file: 'scan.bmp', why: 'a bitmap' },
        { file: 'logo.svg', why: 'an SVG' },
        { file: 'README', why: 'no extension' },
        { file: '.png', why: 'a dotfile named like an extension' },
        { file: 'tower.png.bak', why: 'a backup of an image' },
        { file: 'tower.', why: 'a trailing dot' }
      ])('skips $why', async ({ file }) => {
        const { store } = storeListing([file])

        const images = await store.listCardImages()

        expect(images).toEqual([])
      })
    })

    describe('with a name holding dots', () => {
      it('keeps everything before the last dot as the name', async () => {
        const { store } = storeListing(['qsl.card.v2.png'])

        const images = await store.listCardImages()

        expect(images).toEqual([
          {
            name: 'qsl.card.v2',
            file: 'qsl.card.v2.png',
            mimeType: 'image/png'
          }
        ])
      })
    })

    describe('with an uppercase extension', () => {
      it('keeps the extension as it is in the file name', async () => {
        const { store } = storeListing([AN_UPPERCASE_PNG_FILE])

        const images = await store.listCardImages()

        expect(images).toEqual([
          { name: 'shack', file: AN_UPPERCASE_PNG_FILE, mimeType: 'image/png' }
        ])
      })
    })

    describe('with names differing in case', () => {
      it('sorts them by locale, not by code unit', async () => {
        const { store } = storeListing([
          'Beam.png',
          'antenna.png',
          'cubical.png'
        ])

        const images = await store.listCardImages()

        expect(images.map(image => image.file)).toEqual([
          'antenna.png',
          'Beam.png',
          'cubical.png'
        ])
      })
    })

    describe('with one name in three formats', () => {
      it('lists each, in the order the vault gave them', async () => {
        const { store } = storeListing([
          THE_SAME_NAME_AS_A_GIF,
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        const images = await store.listCardImages()

        expect(images.map(image => image.file)).toEqual([
          THE_SAME_NAME_AS_A_GIF,
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])
      })
    })

    describe('with images among unsupported files', () => {
      it('lists only the images', async () => {
        const { store } = storeListing([
          'notes.txt',
          A_GIF_FILE,
          'README',
          A_PNG_FILE
        ])

        const images = await store.listCardImages()

        expect(images.map(image => image.file)).toEqual([
          A_GIF_FILE,
          A_PNG_FILE
        ])
      })
    })

    describe('when listing fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeWithVault()
        vi.mocked(vault.list).mockRejectedValue(A_LIST_ERROR)

        const listing = store.listCardImages()

        await expect(listing).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('readCardImage', () => {
    describe('when the image exists', () => {
      it('reads its file from the image directory', async () => {
        const { vault, store } = storeListing([A_JPG_FILE, A_PNG_FILE])

        await store.readCardImage('tower')

        expect(vault.readBytes).toHaveBeenCalledWith('qsl-images/tower.png')
      })

      it('reads only once', async () => {
        const { vault, store } = storeListing([A_JPG_FILE, A_PNG_FILE])

        await store.readCardImage('tower')

        expect(vault.readBytes).toHaveBeenCalledTimes(1)
      })

      it('resolves to its bytes and MIME type', async () => {
        const { store } = storeListing([A_JPG_FILE, A_PNG_FILE])

        const image = await store.readCardImage('tower')

        expect(image).toEqual({ bytes: SOME_BYTES, mimeType: 'image/png' })
      })
    })

    describe('when the image has an uppercase extension', () => {
      it('reads the file by its name as listed', async () => {
        const { vault, store } = storeListing([AN_UPPERCASE_PNG_FILE])

        await store.readCardImage('shack')

        expect(vault.readBytes).toHaveBeenCalledWith('qsl-images/shack.PNG')
      })

      it('resolves to the MIME type of the lowercase extension', async () => {
        const { store } = storeListing([AN_UPPERCASE_PNG_FILE])

        const image = await store.readCardImage('shack')

        expect(image?.mimeType).toEqual('image/png')
      })
    })

    describe('when the name is in three formats', () => {
      it('reads the first the vault listed', async () => {
        const { vault, store } = storeListing([
          THE_SAME_NAME_AS_A_GIF,
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.readCardImage('tower')

        expect(vault.readBytes).toHaveBeenCalledWith('qsl-images/tower.gif')
      })
    })

    describe('when no image has the name', () => {
      it('resolves to null', async () => {
        const { store } = storeListing([A_JPG_FILE])

        const image = await store.readCardImage('tower')

        expect(image).toBeNull()
      })

      it('reads nothing', async () => {
        const { vault, store } = storeListing([A_JPG_FILE])

        await store.readCardImage('tower')

        expect(vault.readBytes).not.toHaveBeenCalled()
      })
    })

    describe('when the name differs only in case', () => {
      it('resolves to null', async () => {
        const { store } = storeListing([A_PNG_FILE])

        const image = await store.readCardImage('Tower')

        expect(image).toBeNull()
      })
    })

    describe('when the name includes the extension', () => {
      it('resolves to null', async () => {
        const { store } = storeListing([A_PNG_FILE])

        const image = await store.readCardImage(A_PNG_FILE)

        expect(image).toBeNull()
      })
    })

    describe('when the file is gone by the time it is read', () => {
      it('resolves to null', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])
        vi.mocked(vault.readBytes).mockResolvedValue(null)

        const image = await store.readCardImage('tower')

        expect(image).toBeNull()
      })
    })

    describe('when reading fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])
        vi.mocked(vault.readBytes).mockRejectedValue(A_READ_ERROR)

        const reading = store.readCardImage('tower')

        await expect(reading).rejects.toThrow(A_READ_ERROR)
      })
    })

    describe('when listing fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeListing([])
        vi.mocked(vault.list).mockRejectedValue(A_LIST_ERROR)

        const reading = store.readCardImage('tower')

        await expect(reading).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('saveCardImage', () => {
    describe('with no older copy', () => {
      it('writes the bytes to the file in the image directory', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(vault.writeBytes).toHaveBeenCalledWith(
          'qsl-images/tower.png',
          SOME_BYTES
        )
      })

      it('lists the image directory after writing', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(writeOrder(vault)).toBeLessThan(
          vi.mocked(vault.list).mock.invocationCallOrder[0]
        )
      })

      it('removes nothing', async () => {
        const { vault, store } = storeListing([A_PNG_FILE, A_JPG_FILE])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(vault.remove).not.toHaveBeenCalled()
      })

      it('resolves to the stored image', async () => {
        const { store } = storeListing([A_PNG_FILE])

        const image = await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(image).toEqual(A_PNG_IMAGE)
      })
    })

    describe('with each supported lowercase extension', () => {
      it.each([
        { extension: '.png', mimeType: 'image/png' },
        { extension: '.jpg', mimeType: 'image/jpeg' },
        { extension: '.jpeg', mimeType: 'image/jpeg' },
        { extension: '.gif', mimeType: 'image/gif' },
        { extension: '.webp', mimeType: 'image/webp' }
      ])(
        'resolves "$extension" to the type $mimeType',
        async ({ extension, mimeType }) => {
          const { store } = storeListing([`tower${extension}`])

          const image = await store.saveCardImage(
            'tower',
            extension,
            SOME_BYTES
          )

          expect(image.mimeType).toEqual(mimeType)
        }
      )
    })

    describe('with an extension outside the lowercase table', () => {
      /* suspected bug: list and read lowercase the extension, write doesn't */
      it.each([
        { extension: '.PNG', why: 'an uppercase supported extension' },
        { extension: '.txt', why: 'an unsupported extension' },
        { extension: '', why: 'no extension' }
      ])('resolves $why to no MIME type', async ({ extension }) => {
        const { store } = storeListing([`tower${extension}`])

        const image = await store.saveCardImage('tower', extension, SOME_BYTES)

        expect(image.mimeType).toBeUndefined()
      })
    })

    describe('with an older copy in another format', () => {
      it('removes the older copy', async () => {
        const { vault, store } = storeListing([
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(vault.remove).toHaveBeenCalledWith('qsl-images/tower.jpg')
      })

      it('removes only once', async () => {
        const { vault, store } = storeListing([
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(vault.remove).toHaveBeenCalledTimes(1)
      })

      it('removes after writing', async () => {
        const { vault, store } = storeListing([
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(writeOrder(vault)).toBeLessThan(
          vi.mocked(vault.remove).mock.invocationCallOrder[0]
        )
      })
    })

    describe('with older copies in two other formats', () => {
      it('removes each older copy and nothing else', async () => {
        const { vault, store } = storeListing([
          A_JPG_FILE,
          THE_SAME_NAME_AS_A_GIF,
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(vi.mocked(vault.remove).mock.calls).toEqual([
          ['qsl-images/tower.gif'],
          ['qsl-images/tower.jpg']
        ])
      })
    })

    describe('with an older copy whose extension differs only in case', () => {
      it('removes the older copy', async () => {
        const { vault, store } = storeListing([
          'shack.png',
          AN_UPPERCASE_PNG_FILE
        ])

        await store.saveCardImage('shack', '.PNG', SOME_BYTES)

        expect(vi.mocked(vault.remove).mock.calls).toEqual([
          ['qsl-images/shack.png']
        ])
      })
    })

    describe('when an older copy is already gone', () => {
      it('resolves to the stored image', async () => {
        const { vault, store } = storeListing([
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])
        vi.mocked(vault.remove).mockResolvedValue(false)

        const image = await store.saveCardImage('tower', '.png', SOME_BYTES)

        expect(image).toEqual(A_PNG_IMAGE)
      })
    })

    describe('when writing fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeListing([THE_SAME_NAME_AS_A_JPG])
        vi.mocked(vault.writeBytes).mockRejectedValue(A_WRITE_ERROR)

        const writing = store.saveCardImage('tower', '.png', SOME_BYTES)

        await expect(writing).rejects.toThrow(A_WRITE_ERROR)
      })

      it('removes nothing', async () => {
        const { vault, store } = storeListing([THE_SAME_NAME_AS_A_JPG])
        vi.mocked(vault.writeBytes).mockRejectedValue(A_WRITE_ERROR)

        await store.saveCardImage('tower', '.png', SOME_BYTES).catch(() => {})

        expect(vault.remove).not.toHaveBeenCalled()
      })
    })

    describe('when removing an older copy fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeListing([
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])
        vi.mocked(vault.remove).mockRejectedValue(A_REMOVE_ERROR)

        const writing = store.saveCardImage('tower', '.png', SOME_BYTES)

        await expect(writing).rejects.toThrow(A_REMOVE_ERROR)
      })
    })
  })

  describe('deleteCardImage', () => {
    describe('when no image has the name', () => {
      it('resolves to false', async () => {
        const { store } = storeListing([A_JPG_FILE])

        const deleted = await store.deleteCardImage('tower')

        expect(deleted).toBe(false)
      })

      it('removes nothing', async () => {
        const { vault, store } = storeListing([A_JPG_FILE])

        await store.deleteCardImage('tower')

        expect(vault.remove).not.toHaveBeenCalled()
      })
    })

    describe('when one image has the name', () => {
      it('resolves to true', async () => {
        const { store } = storeListing([A_JPG_FILE, A_PNG_FILE])

        const deleted = await store.deleteCardImage('tower')

        expect(deleted).toBe(true)
      })

      it('removes its file from the image directory', async () => {
        const { vault, store } = storeListing([A_JPG_FILE, A_PNG_FILE])

        await store.deleteCardImage('tower')

        expect(vi.mocked(vault.remove).mock.calls).toEqual([
          ['qsl-images/tower.png']
        ])
      })
    })

    describe('when the name is in three formats', () => {
      it('removes each of them', async () => {
        const { vault, store } = storeListing([
          THE_SAME_NAME_AS_A_GIF,
          A_JPG_FILE,
          A_PNG_FILE,
          THE_SAME_NAME_AS_A_JPG
        ])

        await store.deleteCardImage('tower')

        expect(vi.mocked(vault.remove).mock.calls).toEqual([
          ['qsl-images/tower.gif'],
          ['qsl-images/tower.png'],
          ['qsl-images/tower.jpg']
        ])
      })
    })

    describe('when the listed file is already gone', () => {
      it('resolves to true', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])
        vi.mocked(vault.remove).mockResolvedValue(false)

        const deleted = await store.deleteCardImage('tower')

        expect(deleted).toBe(true)
      })
    })

    describe('when removing fails', () => {
      it('rejects with the error', async () => {
        const { vault, store } = storeListing([A_PNG_FILE])
        vi.mocked(vault.remove).mockRejectedValue(A_REMOVE_ERROR)

        const deleting = store.deleteCardImage('tower')

        await expect(deleting).rejects.toThrow(A_REMOVE_ERROR)
      })
    })
  })
})
