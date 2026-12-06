import { describe, expect, it } from 'vitest'

import {
  CardImageService,
  toImageName
} from '@services/qsl-card/card-image-service'

import type {
  CardImageSourcePort,
  CardImageStoragePort
} from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'

type StorageSetup = {
  images?: CardImage[]
  stored?: CardImageBytes | null
  deleted?: boolean
  error?: Error | null
}

type ServiceSetup = StorageSetup & {
  download?: Buffer | Error
  random?: number
}

const FIVE_MEGABYTES = 5 * 1024 * 1024

const A_URL = 'https://example.com/card.png'

const A_STORED_PNG: CardImage = { name: 'antenna', mimeType: 'image/png' }
const A_STORED_JPG: CardImage = { name: 'beam', mimeType: 'image/jpeg' }
const A_STORED_WEBP: CardImage = { name: 'tower', mimeType: 'image/webp' }
const THREE_STORED_IMAGES = [A_STORED_PNG, A_STORED_JPG, A_STORED_WEBP]

const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const JPG_BYTES = Buffer.from('ffd8ffe000104a464946', 'hex')
const GIF_BYTES = Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1')
const WEBP_BYTES = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1')

const TEXT_BYTES = Buffer.from('W1AW de K1ABC 73', 'utf8')
const A_RIFF_THAT_IS_NOT_WEBP = Buffer.from(
  'RIFF\x24\x00\x00\x00AVI LIST',
  'latin1'
)
const WEBP_WITHOUT_RIFF = Buffer.from('RIFX\x24\x00\x00\x00WEBPVP8 ', 'latin1')
const ALMOST_PNG = Buffer.from('89504e480d0a1a0a', 'hex')
const ALMOST_JPG = Buffer.from('ffd8fe00', 'hex')
const ALMOST_GIF = Buffer.from('GIF7a', 'latin1')
const THE_FIRST_THREE_PNG_BYTES = Buffer.from('89504e', 'hex')
const THE_THREE_JPG_MAGIC_BYTES = Buffer.from('ffd8ff', 'hex')
const NO_BYTES = Buffer.alloc(0)

const A_PNG_CARD_IMAGE = { name: 'antenna', mimeType: 'image/png' }
const A_JPG_CARD_IMAGE = { name: 'beam', mimeType: 'image/jpeg' }
const A_WEBP_CARD_IMAGE = { name: 'tower', mimeType: 'image/webp' }

const TOO_LARGE = 'image is larger than 5 MB'
const NOT_AN_IMAGE = 'not a PNG, JPEG, GIF, or WebP image'

const A_LIST_ERROR = new Error('EACCES: permission denied, scandir')
const A_READ_ERROR = new Error('EACCES: permission denied, open')
const A_WRITE_ERROR = new Error('EACCES: permission denied, rename')
const A_REMOVE_ERROR = new Error('EACCES: permission denied, unlink')
const A_NETWORK_ERROR = new TypeError('fetch failed')
const A_TIMEOUT_ERROR = new DOMException(
  'The operation was aborted due to timeout',
  'TimeoutError'
)
const AN_UNSUPPORTED_URL_ERROR = new Error(
  'only http and https URLs are supported'
)
const A_FAILED_DOWNLOAD_ERROR = new Error('download failed: 404 Not Found')
const A_DECLARED_TOO_LARGE_ERROR = new Error(TOO_LARGE)

/* every call rejects with the error, when there is one */
class FakeCardImageStorage implements CardImageStoragePort {
  lists = 0
  reads: string[] = []
  saves: [string, CardImageBytes][] = []
  deletes: string[] = []
  #images: CardImage[]
  #stored: CardImageBytes | null
  #deleted: boolean
  #error: Error | null

  constructor({
    images = [],
    stored = null,
    deleted = true,
    error = null
  }: StorageSetup) {
    this.#images = images
    this.#stored = stored
    this.#deleted = deleted
    this.#error = error
  }

  async listCardImages(): Promise<CardImage[]> {
    this.lists++
    if (this.#error) throw this.#error
    return this.#images
  }

  async readCardImage(name: string): Promise<CardImageBytes | null> {
    this.reads.push(name)
    if (this.#error) throw this.#error
    return this.#stored
  }

  async saveCardImage(name: string, image: CardImageBytes): Promise<void> {
    this.saves.push([name, image])
    if (this.#error) throw this.#error
  }

  async deleteCardImage(name: string): Promise<boolean> {
    this.deletes.push(name)
    if (this.#error) throw this.#error
    return this.#deleted
  }
}

/* resolves to the bytes, or rejects with the error, for every URL */
class FakeCardImageSource implements CardImageSourcePort {
  downloads: { url: string; maxBytes: number }[] = []
  #download: Buffer | Error

  constructor(download: Buffer | Error) {
    this.#download = download
  }

  async downloadImage(url: string, maxBytes: number): Promise<Buffer> {
    this.downloads.push({ url, maxBytes })
    if (this.#download instanceof Error) throw this.#download
    return this.#download
  }
}

function serviceWith(setup: ServiceSetup = {}) {
  const { download = PNG_BYTES, random = 0, ...storageSetup } = setup
  const storage = new FakeCardImageStorage(storageSetup)
  const source = new FakeCardImageSource(download)
  const service = new CardImageService(storage, source, () => random)
  return { storage, source, service }
}

function pngOfLength(length: number): Buffer {
  const bytes = Buffer.alloc(length)
  PNG_BYTES.copy(bytes)
  return bytes
}

function base64Of(bytes: Buffer): string {
  return bytes.toString('base64')
}

describe('CardImageService', () => {
  describe('list', () => {
    describe('when storage holds no images', () => {
      it('resolves to no images', async () => {
        const { service } = serviceWith({ images: [] })

        const images = await service.list()

        expect(images).toEqual([])
      })
    })

    describe('when storage holds one image', () => {
      it('resolves to its name and MIME type', async () => {
        const { service } = serviceWith({ images: [A_STORED_PNG] })

        const images = await service.list()

        expect(images).toStrictEqual([A_PNG_CARD_IMAGE])
      })
    })

    describe('when storage holds three images', () => {
      it('resolves to their names and MIME types in storage order', async () => {
        const { service } = serviceWith({
          images: [A_STORED_WEBP, A_STORED_PNG, A_STORED_JPG]
        })

        const images = await service.list()

        expect(images).toStrictEqual([
          A_WEBP_CARD_IMAGE,
          A_PNG_CARD_IMAGE,
          A_JPG_CARD_IMAGE
        ])
      })
    })

    describe('when storage fails', () => {
      it('rejects with the error', async () => {
        const { service } = serviceWith({ error: A_LIST_ERROR })

        const listing = service.list()

        await expect(listing).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('choose', () => {
    describe('with a name that matches an image', () => {
      it('resolves to that image', async () => {
        const { service } = serviceWith({ images: THREE_STORED_IMAGES })

        const image = await service.choose('beam')

        expect(image).toStrictEqual(A_JPG_CARD_IMAGE)
      })
    })

    describe('with a name that matches once normalized', () => {
      it('resolves to that image', async () => {
        const { service } = serviceWith({
          images: [{ name: 'big-tower', mimeType: 'image/png' }]
        })

        const image = await service.choose('  Big Tower! ')

        expect(image).toStrictEqual({
          name: 'big-tower',
          mimeType: 'image/png'
        })
      })
    })

    describe('with a name that matches no image', () => {
      it.each([
        {
          images: [],
          message: 'no QSL card image named "dipole-shot" (saved: none)',
          why: 'no images'
        },
        {
          images: [A_STORED_PNG],
          message: 'no QSL card image named "dipole-shot" (saved: antenna)',
          why: 'one image'
        },
        {
          images: THREE_STORED_IMAGES,
          message:
            'no QSL card image named "dipole-shot" (saved: antenna, beam, tower)',
          why: 'three images'
        }
      ])(
        'rejects, naming what is saved, with $why',
        async ({ images, message }) => {
          const { service } = serviceWith({ images })

          const choosing = service.choose('Dipole Shot')

          await expect(choosing).rejects.toThrow(new Error(message))
        }
      )
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWith({ images: THREE_STORED_IMAGES })

        const choosing = service.choose('!!!')

        await expect(choosing).rejects.toThrow(
          new Error(`"!!!" can't be used as an image name`)
        )
      })

      it('lists storage anyway', async () => {
        const { storage, service } = serviceWith({
          images: THREE_STORED_IMAGES
        })

        await service.choose('!!!').catch(() => {})

        expect(storage.lists).toBe(1)
      })
    })

    describe('with an empty name', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWith({ images: THREE_STORED_IMAGES })

        const choosing = service.choose('')

        await expect(choosing).rejects.toThrow(
          new Error(`"" can't be used as an image name`)
        )
      })
    })

    describe('without a name', () => {
      describe('when storage holds no images', () => {
        it('resolves to null', async () => {
          const { service } = serviceWith({ images: [] })

          const image = await service.choose(null)

          expect(image).toBeNull()
        })
      })

      describe('when storage holds one image', () => {
        it.each([0, 0.5, 0.999999])(
          'resolves to it when random gives %s',
          async random => {
            const { service } = serviceWith({ images: [A_STORED_PNG], random })

            const image = await service.choose(null)

            expect(image).toStrictEqual(A_PNG_CARD_IMAGE)
          }
        )
      })

      describe('when storage holds three images', () => {
        it.each([
          { random: 0, chosen: A_PNG_CARD_IMAGE },
          { random: 0.333333, chosen: A_PNG_CARD_IMAGE },
          { random: 0.333334, chosen: A_JPG_CARD_IMAGE },
          { random: 0.5, chosen: A_JPG_CARD_IMAGE },
          { random: 0.666666, chosen: A_JPG_CARD_IMAGE },
          { random: 0.666667, chosen: A_WEBP_CARD_IMAGE },
          { random: 0.999999, chosen: A_WEBP_CARD_IMAGE }
        ])(
          'resolves to $chosen.name when random gives $random',
          async ({ random, chosen }) => {
            const { service } = serviceWith({
              images: THREE_STORED_IMAGES,
              random
            })

            const image = await service.choose(null)

            expect(image).toStrictEqual(chosen)
          }
        )
      })
    })

    describe('when storage fails', () => {
      it('rejects with the error', async () => {
        const { service } = serviceWith({ error: A_LIST_ERROR })

        const choosing = service.choose(null)

        await expect(choosing).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('read', () => {
    describe('when the image exists', () => {
      it('reads the normalized name from storage', async () => {
        const { storage, service } = serviceWith({
          stored: { bytes: PNG_BYTES, mimeType: 'image/png' }
        })

        await service.read('  Big Tower! ')

        expect(storage.reads).toStrictEqual(['big-tower'])
      })

      it('resolves to the bytes and MIME type storage gives, unencoded', async () => {
        const { service } = serviceWith({
          stored: { bytes: PNG_BYTES, mimeType: 'image/png' }
        })

        const image = await service.read('antenna')

        expect(image).toStrictEqual({ bytes: PNG_BYTES, mimeType: 'image/png' })
      })

      it('resolves to another image as storage gives it', async () => {
        const { service } = serviceWith({
          stored: { bytes: JPG_BYTES, mimeType: 'image/jpeg' }
        })

        const image = await service.read('beam')

        expect(image).toStrictEqual({
          bytes: JPG_BYTES,
          mimeType: 'image/jpeg'
        })
      })
    })

    describe('when the image is missing', () => {
      it('rejects, naming the normalized name', async () => {
        const { service } = serviceWith({ stored: null })

        const reading = service.read('Big Tower')

        await expect(reading).rejects.toThrow(
          new Error('no QSL card image named "big-tower"')
        )
      })
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWith()

        const reading = service.read('***')

        await expect(reading).rejects.toThrow(
          new Error(`"***" can't be used as an image name`)
        )
      })

      it('reads nothing', async () => {
        const { storage, service } = serviceWith()

        await service.read('***').catch(() => {})

        expect(storage.reads).toStrictEqual([])
      })
    })

    describe('when storage fails', () => {
      it('rejects with the error', async () => {
        const { service } = serviceWith({ error: A_READ_ERROR })

        const reading = service.read('antenna')

        await expect(reading).rejects.toThrow(A_READ_ERROR)
      })
    })
  })

  describe('save', () => {
    describe('with base64 data', () => {
      it.each([
        { bytes: PNG_BYTES, mimeType: 'image/png', why: 'a PNG' },
        { bytes: JPG_BYTES, mimeType: 'image/jpeg', why: 'a JPEG' },
        { bytes: GIF_BYTES, mimeType: 'image/gif', why: 'a GIF' },
        { bytes: WEBP_BYTES, mimeType: 'image/webp', why: 'a WebP' },
        {
          bytes: THE_THREE_JPG_MAGIC_BYTES,
          mimeType: 'image/jpeg',
          why: 'just the three JPEG magic bytes'
        }
      ])('saves $why as $mimeType', async ({ bytes, mimeType }) => {
        const { storage, service } = serviceWith()

        await service.save('antenna', { data: base64Of(bytes) })

        expect(storage.saves).toStrictEqual([['antenna', { bytes, mimeType }]])
      })

      it('saves under the normalized name', async () => {
        const { storage, service } = serviceWith()

        await service.save('  Big Tower! ', { data: base64Of(PNG_BYTES) })

        expect(storage.saves[0]?.[0]).toBe('big-tower')
      })

      it.each([
        { bytes: PNG_BYTES, mimeType: 'image/png', why: 'a PNG' },
        { bytes: JPG_BYTES, mimeType: 'image/jpeg', why: 'a JPEG' },
        { bytes: GIF_BYTES, mimeType: 'image/gif', why: 'a GIF' },
        { bytes: WEBP_BYTES, mimeType: 'image/webp', why: 'a WebP' }
      ])(
        'resolves $why to the name and $mimeType',
        async ({ bytes, mimeType }) => {
          const { service } = serviceWith()

          const image = await service.save('Big Tower', {
            data: base64Of(bytes)
          })

          expect(image).toStrictEqual({ name: 'big-tower', mimeType })
        }
      )

      it('downloads nothing', async () => {
        const { source, service } = serviceWith()

        await service.save('antenna', { data: base64Of(PNG_BYTES) })

        expect(source.downloads).toStrictEqual([])
      })
    })

    describe('with base64 data of exactly five megabytes', () => {
      it('saves it', async () => {
        const { storage, service } = serviceWith()

        await service.save('antenna', {
          data: base64Of(pngOfLength(FIVE_MEGABYTES))
        })

        expect(storage.saves).toHaveLength(1)
      })
    })

    describe('with base64 data one byte over five megabytes', () => {
      it('rejects as too large', async () => {
        const { service } = serviceWith()

        const saving = service.save('antenna', {
          data: base64Of(pngOfLength(FIVE_MEGABYTES + 1))
        })

        await expect(saving).rejects.toThrow(new Error(TOO_LARGE))
      })

      it('saves nothing', async () => {
        const { storage, service } = serviceWith()

        await service
          .save('antenna', { data: base64Of(pngOfLength(FIVE_MEGABYTES + 1)) })
          .catch(() => {})

        expect(storage.saves).toStrictEqual([])
      })
    })

    describe('with data that is not a supported image', () => {
      it.each([
        { bytes: TEXT_BYTES, why: 'text' },
        { bytes: A_RIFF_THAT_IS_NOT_WEBP, why: 'a RIFF that is not WebP' },
        { bytes: WEBP_WITHOUT_RIFF, why: 'WEBP without RIFF' },
        { bytes: ALMOST_PNG, why: 'a near miss on the PNG magic' },
        { bytes: ALMOST_JPG, why: 'a near miss on the JPEG magic' },
        { bytes: ALMOST_GIF, why: 'a near miss on the GIF magic' },
        { bytes: THE_FIRST_THREE_PNG_BYTES, why: 'a truncated PNG magic' }
      ])('rejects $why', async ({ bytes }) => {
        const { service } = serviceWith()

        const saving = service.save('antenna', { data: base64Of(bytes) })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })

      it('saves nothing', async () => {
        const { storage, service } = serviceWith()

        await service
          .save('antenna', { data: base64Of(TEXT_BYTES) })
          .catch(() => {})

        expect(storage.saves).toStrictEqual([])
      })
    })

    describe('with data that decodes to nothing', () => {
      it.each([
        { data: '', why: 'empty data' },
        { data: '!!!!', why: 'no base64 characters' },
        { data: '=', why: 'only padding' }
      ])('rejects $why', async ({ data }) => {
        const { service } = serviceWith()

        const saving = service.save('antenna', { data })

        await expect(saving).rejects.toThrow(
          new Error('image data is empty or not base64')
        )
      })
    })

    describe('with a data URL', () => {
      it('rejects, decoding the prefix as base64', async () => {
        const { service } = serviceWith()

        const saving = service.save('antenna', {
          data: `data:image/png;base64,${base64Of(PNG_BYTES)}`
        })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })

    describe('with base64url data', () => {
      it('saves the decoded bytes', async () => {
        const { storage, service } = serviceWith()

        await service.save('beam', { data: JPG_BYTES.toString('base64url') })

        expect(storage.saves[0]?.[1].bytes).toStrictEqual(JPG_BYTES)
      })
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWith()

        const saving = service.save('???', { url: A_URL })

        await expect(saving).rejects.toThrow(
          new Error(`"???" can't be used as an image name`)
        )
      })

      it('downloads nothing', async () => {
        const { source, service } = serviceWith()

        await service.save('???', { url: A_URL }).catch(() => {})

        expect(source.downloads).toStrictEqual([])
      })
    })

    describe('when storage fails', () => {
      it('rejects with the error', async () => {
        const { service } = serviceWith({ error: A_WRITE_ERROR })

        const saving = service.save('antenna', { data: base64Of(PNG_BYTES) })

        await expect(saving).rejects.toThrow(A_WRITE_ERROR)
      })
    })

    describe('with both a URL and data', () => {
      it('saves what it downloads from the URL', async () => {
        const { storage, service } = serviceWith({ download: PNG_BYTES })

        await service.save('antenna', {
          url: A_URL,
          data: base64Of(JPG_BYTES)
        })

        expect(storage.saves).toStrictEqual([
          ['antenna', { bytes: PNG_BYTES, mimeType: 'image/png' }]
        ])
      })
    })

    describe('with a URL', () => {
      it('downloads it with a five megabyte limit', async () => {
        const { source, service } = serviceWith({ download: PNG_BYTES })

        await service.save('antenna', { url: A_URL })

        expect(source.downloads).toStrictEqual([
          { url: A_URL, maxBytes: FIVE_MEGABYTES }
        ])
      })

      it('saves the downloaded bytes', async () => {
        const { storage, service } = serviceWith({ download: GIF_BYTES })

        await service.save('antenna', { url: 'https://example.com/a.gif' })

        expect(storage.saves).toStrictEqual([
          ['antenna', { bytes: GIF_BYTES, mimeType: 'image/gif' }]
        ])
      })

      it('resolves to the name and the MIME type it detected', async () => {
        const { service } = serviceWith({ download: GIF_BYTES })

        const image = await service.save('Antenna', {
          url: 'https://example.com/a.gif'
        })

        expect(image).toStrictEqual({ name: 'antenna', mimeType: 'image/gif' })
      })
    })

    describe('when the download fails', () => {
      it.each([
        { error: AN_UNSUPPORTED_URL_ERROR, why: 'an unsupported URL' },
        { error: A_FAILED_DOWNLOAD_ERROR, why: 'a status that is not OK' },
        { error: A_DECLARED_TOO_LARGE_ERROR, why: 'a declared length' },
        { error: A_NETWORK_ERROR, why: 'a network failure' },
        { error: A_TIMEOUT_ERROR, why: 'a timeout' }
      ])('rejects with the same error for $why', async ({ error }) => {
        const { service } = serviceWith({ download: error })

        const saving = service.save('antenna', { url: A_URL })

        await expect(saving).rejects.toBe(error)
      })

      it('saves nothing', async () => {
        const { storage, service } = serviceWith({
          download: A_FAILED_DOWNLOAD_ERROR
        })

        await service.save('antenna', { url: A_URL }).catch(() => {})

        expect(storage.saves).toStrictEqual([])
      })
    })

    describe('when the download is at most five megabytes', () => {
      it.each([{ length: FIVE_MEGABYTES - 1 }, { length: FIVE_MEGABYTES }])(
        'saves $length bytes',
        async ({ length }) => {
          const { storage, service } = serviceWith({
            download: pngOfLength(length)
          })

          await service.save('antenna', { url: A_URL })

          expect(storage.saves).toHaveLength(1)
        }
      )
    })

    describe('when the download is one byte over five megabytes', () => {
      it('rejects as too large', async () => {
        const { service } = serviceWith({
          download: pngOfLength(FIVE_MEGABYTES + 1)
        })

        const saving = service.save('antenna', { url: A_URL })

        await expect(saving).rejects.toThrow(new Error(TOO_LARGE))
      })

      it('saves nothing', async () => {
        const { storage, service } = serviceWith({
          download: pngOfLength(FIVE_MEGABYTES + 1)
        })

        await service.save('antenna', { url: A_URL }).catch(() => {})

        expect(storage.saves).toStrictEqual([])
      })
    })

    describe('when the download is not a supported image', () => {
      it('rejects it', async () => {
        const { service } = serviceWith({ download: TEXT_BYTES })

        const saving = service.save('antenna', { url: A_URL })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })

    describe('when the download is empty', () => {
      it('rejects it as not an image', async () => {
        const { service } = serviceWith({ download: NO_BYTES })

        const saving = service.save('antenna', { url: A_URL })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })
  })

  describe('delete', () => {
    it.each([{ deleted: true }, { deleted: false }])(
      'resolves to $deleted when storage does',
      async ({ deleted }) => {
        const { service } = serviceWith({ deleted })

        const result = await service.delete('antenna')

        expect(result).toBe(deleted)
      }
    )

    it('deletes the normalized name', async () => {
      const { storage, service } = serviceWith()

      await service.delete('  Big Tower! ')

      expect(storage.deletes).toStrictEqual(['big-tower'])
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWith()

        const deleting = service.delete('---')

        await expect(deleting).rejects.toThrow(
          new Error(`"---" can't be used as an image name`)
        )
      })

      it('deletes nothing', async () => {
        const { storage, service } = serviceWith()

        await service.delete('---').catch(() => {})

        expect(storage.deletes).toStrictEqual([])
      })
    })

    describe('when storage fails', () => {
      it('rejects with the error', async () => {
        const { service } = serviceWith({ error: A_REMOVE_ERROR })

        const deleting = service.delete('antenna')

        await expect(deleting).rejects.toThrow(A_REMOVE_ERROR)
      })
    })
  })
})

describe('toImageName (characterization)', () => {
  it.each([
    { raw: 'antenna', expected: 'antenna' },
    { raw: 'Antenna', expected: 'antenna' },
    { raw: 'big tower', expected: 'big-tower' },
    { raw: 'big   tower', expected: 'big-tower' },
    { raw: 'Big_Tower.PNG', expected: 'big-tower-png' },
    { raw: '  big tower  ', expected: 'big-tower' },
    { raw: '--big--tower--', expected: 'big-tower' },
    { raw: '-a-', expected: 'a' },
    { raw: '!a!b!c!', expected: 'a-b-c' },
    { raw: 'W1AW 2026', expected: 'w1aw-2026' },
    { raw: '42', expected: '42' },
    { raw: 'a', expected: 'a' }
  ])('turns "$raw" into "$expected"', ({ raw, expected }) => {
    const name = toImageName(raw)

    expect(name).toBe(expected)
  })

  /* suspected bug: letters outside a to z are dropped, not transliterated */
  it.each([
    { raw: 'Ünïcødé card', expected: 'n-c-d-card' },
    { raw: 'café', expected: 'caf' }
  ])('drops the accented letters of "$raw"', ({ raw, expected }) => {
    const name = toImageName(raw)

    expect(name).toBe(expected)
  })

  it.each([
    { raw: '', why: 'an empty string' },
    { raw: '   ', why: 'only spaces' },
    { raw: '---', why: 'only hyphens' },
    { raw: '!@#$%', why: 'only symbols' },
    { raw: 'ÜÖÄ', why: 'only accented letters' }
  ])('throws for $why', ({ raw }) => {
    const naming = () => toImageName(raw)

    expect(naming).toThrow(new Error(`"${raw}" can't be used as an image name`))
  })
})
