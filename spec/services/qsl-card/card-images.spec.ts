import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CardImageService, toImageName } from '@services/qsl-card/card-images'
import { CardImageFileStore } from '@stores/card-image-file-store'
import { FolderVault } from '@stores/folder-vault'

import type { StoredImage } from '@stores/card-image-file-store'

vi.mock('@stores/card-image-file-store')
vi.mock('@stores/folder-vault')

const A_VAULT_ROOT = '/vault'
const FIVE_MEGABYTES = 5 * 1024 * 1024
const FIFTEEN_SECONDS = 15_000

const A_STORED_PNG: StoredImage = {
  name: 'antenna',
  file: 'antenna.png',
  mimeType: 'image/png'
}
const A_STORED_JPG: StoredImage = {
  name: 'beam',
  file: 'beam.jpg',
  mimeType: 'image/jpeg'
}
const A_STORED_WEBP: StoredImage = {
  name: 'tower',
  file: 'tower.webp',
  mimeType: 'image/webp'
}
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

const A_PNG_CARD_IMAGE = { name: 'antenna', mimeType: 'image/png' }
const A_JPG_CARD_IMAGE = { name: 'beam', mimeType: 'image/jpeg' }
const A_WEBP_CARD_IMAGE = { name: 'tower', mimeType: 'image/webp' }

const TOO_LARGE = 'image is larger than 5 MB'
const NOT_AN_IMAGE = 'not a PNG, JPEG, GIF, or WebP image'
const ONLY_HTTP = 'only http and https URLs are supported'

const A_LIST_ERROR = new Error('EACCES: permission denied, scandir')
const A_READ_ERROR = new Error('EACCES: permission denied, open')
const A_WRITE_ERROR = new Error('EACCES: permission denied, rename')
const A_REMOVE_ERROR = new Error('EACCES: permission denied, unlink')
const A_NETWORK_ERROR = new TypeError('fetch failed')
const A_TIMEOUT_ERROR = new DOMException(
  'The operation was aborted due to timeout',
  'TimeoutError'
)

function pngOfLength(length: number) {
  const bytes = Buffer.alloc(length)
  PNG_BYTES.copy(bytes)
  return bytes
}

function base64Of(bytes: Buffer) {
  return bytes.toString('base64')
}

function serviceWithStore() {
  const store = new CardImageFileStore(new FolderVault(A_VAULT_ROOT))
  return { store, service: new CardImageService(store) }
}

function serviceListing(images: StoredImage[]) {
  const { store, service } = serviceWithStore()
  vi.mocked(store.list).mockResolvedValue(images)
  return { store, service }
}

function serviceWriting(stored: StoredImage) {
  const { store, service } = serviceWithStore()
  vi.mocked(store.write).mockResolvedValue(stored)
  return { store, service }
}

function aResponse(bytes: Buffer, init: ResponseInit = {}) {
  return new Response(new Uint8Array(bytes), { status: 200, ...init })
}

describe('CardImageService (characterization)', () => {
  const fetchStub = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.clearAllMocks()
    fetchStub.mockReset()
    vi.stubGlobal('fetch', fetchStub)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('list', () => {
    describe('when the store holds no images', () => {
      it('resolves to no images', async () => {
        const { service } = serviceListing([])

        const images = await service.list()

        expect(images).toEqual([])
      })
    })

    describe('when the store holds one image', () => {
      it('resolves to its name and MIME type', async () => {
        const { service } = serviceListing([A_STORED_PNG])

        const images = await service.list()

        expect(images).toStrictEqual([A_PNG_CARD_IMAGE])
      })
    })

    describe('when the store holds three images', () => {
      it('resolves to their names and MIME types in the store order', async () => {
        const { service } = serviceListing([
          A_STORED_WEBP,
          A_STORED_PNG,
          A_STORED_JPG
        ])

        const images = await service.list()

        expect(images).toStrictEqual([
          A_WEBP_CARD_IMAGE,
          A_PNG_CARD_IMAGE,
          A_JPG_CARD_IMAGE
        ])
      })
    })

    describe('when the store fails', () => {
      it('rejects with the error', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.list).mockRejectedValue(A_LIST_ERROR)

        const listing = service.list()

        await expect(listing).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('choose', () => {
    describe('with a name that matches an image', () => {
      it('resolves to that image', async () => {
        const { service } = serviceListing(THREE_STORED_IMAGES)

        const image = await service.choose('beam')

        expect(image).toStrictEqual(A_JPG_CARD_IMAGE)
      })
    })

    describe('with a name that matches once normalized', () => {
      it('resolves to that image', async () => {
        const { service } = serviceListing([
          { name: 'big-tower', file: 'big-tower.png', mimeType: 'image/png' }
        ])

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
          const { service } = serviceListing(images)

          const choosing = service.choose('Dipole Shot')

          await expect(choosing).rejects.toThrow(new Error(message))
        }
      )
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceListing(THREE_STORED_IMAGES)

        const choosing = service.choose('!!!')

        await expect(choosing).rejects.toThrow(
          new Error(`"!!!" can't be used as an image name`)
        )
      })

      it('lists the store anyway', async () => {
        const { store, service } = serviceListing(THREE_STORED_IMAGES)

        await service.choose('!!!').catch(() => {})

        expect(store.list).toHaveBeenCalledTimes(1)
      })
    })

    describe('with an empty name', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceListing(THREE_STORED_IMAGES)

        const choosing = service.choose('')

        await expect(choosing).rejects.toThrow(
          new Error(`"" can't be used as an image name`)
        )
      })
    })

    describe('without a name', () => {
      describe('when the store holds no images', () => {
        it('resolves to null', async () => {
          const { service } = serviceListing([])

          const image = await service.choose(null)

          expect(image).toBeNull()
        })
      })

      describe('when the store holds one image', () => {
        it.each([0, 0.5, 0.999999])(
          'resolves to it when random gives %s',
          async random => {
            vi.spyOn(Math, 'random').mockReturnValue(random)
            const { service } = serviceListing([A_STORED_PNG])

            const image = await service.choose(null)

            expect(image).toStrictEqual(A_PNG_CARD_IMAGE)
          }
        )
      })

      describe('when the store holds three images', () => {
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
            vi.spyOn(Math, 'random').mockReturnValue(random)
            const { service } = serviceListing(THREE_STORED_IMAGES)

            const image = await service.choose(null)

            expect(image).toStrictEqual(chosen)
          }
        )
      })
    })

    describe('when the store fails', () => {
      it('rejects with the error', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.list).mockRejectedValue(A_LIST_ERROR)

        const choosing = service.choose(null)

        await expect(choosing).rejects.toThrow(A_LIST_ERROR)
      })
    })
  })

  describe('read', () => {
    describe('when the image exists', () => {
      it('reads the normalized name from the store', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.read).mockResolvedValue({
          bytes: PNG_BYTES,
          mimeType: 'image/png'
        })

        await service.read('  Big Tower! ')

        expect(store.read).toHaveBeenCalledWith('big-tower')
      })

      it('resolves to its bytes in base64 and its MIME type', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.read).mockResolvedValue({
          bytes: PNG_BYTES,
          mimeType: 'image/png'
        })

        const image = await service.read('antenna')

        expect(image).toStrictEqual({
          data: 'iVBORw0KGgoAAAANSUhEUg==',
          mimeType: 'image/png'
        })
      })
    })

    describe('when the image is missing', () => {
      it('rejects, naming the normalized name', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.read).mockResolvedValue(null)

        const reading = service.read('Big Tower')

        await expect(reading).rejects.toThrow(
          new Error('no QSL card image named "big-tower"')
        )
      })
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWithStore()

        const reading = service.read('***')

        await expect(reading).rejects.toThrow(
          new Error(`"***" can't be used as an image name`)
        )
      })

      it('reads nothing', async () => {
        const { store, service } = serviceWithStore()

        await service.read('***').catch(() => {})

        expect(store.read).not.toHaveBeenCalled()
      })
    })

    describe('when the store fails', () => {
      it('rejects with the error', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.read).mockRejectedValue(A_READ_ERROR)

        const reading = service.read('antenna')

        await expect(reading).rejects.toThrow(A_READ_ERROR)
      })
    })
  })

  describe('save', () => {
    describe('with base64 data', () => {
      it.each([
        { bytes: PNG_BYTES, extension: '.png', why: 'a PNG' },
        { bytes: JPG_BYTES, extension: '.jpg', why: 'a JPEG' },
        { bytes: GIF_BYTES, extension: '.gif', why: 'a GIF' },
        { bytes: WEBP_BYTES, extension: '.webp', why: 'a WebP' },
        {
          bytes: THE_THREE_JPG_MAGIC_BYTES,
          extension: '.jpg',
          why: 'just the three JPEG magic bytes'
        }
      ])('writes $why as $extension', async ({ bytes, extension }) => {
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { data: base64Of(bytes) })

        expect(store.write).toHaveBeenCalledWith('antenna', extension, bytes)
      })

      it('writes under the normalized name', async () => {
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('  Big Tower! ', { data: base64Of(PNG_BYTES) })

        expect(vi.mocked(store.write).mock.calls[0]?.[0]).toBe('big-tower')
      })

      it('resolves to the name and the MIME type the store gives', async () => {
        const { service } = serviceWriting(A_STORED_JPG)

        const image = await service.save('Big Tower', {
          data: base64Of(PNG_BYTES)
        })

        expect(image).toStrictEqual({
          name: 'big-tower',
          mimeType: 'image/jpeg'
        })
      })

      it('fetches nothing', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { data: base64Of(PNG_BYTES) })

        expect(fetchStub).not.toHaveBeenCalled()
      })
    })

    describe('with base64 data of exactly five megabytes', () => {
      it('writes it', async () => {
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', {
          data: base64Of(pngOfLength(FIVE_MEGABYTES))
        })

        expect(store.write).toHaveBeenCalledTimes(1)
      })
    })

    describe('with base64 data one byte over five megabytes', () => {
      it('rejects as too large', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          data: base64Of(pngOfLength(FIVE_MEGABYTES + 1))
        })

        await expect(saving).rejects.toThrow(new Error(TOO_LARGE))
      })

      it('writes nothing', async () => {
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service
          .save('antenna', { data: base64Of(pngOfLength(FIVE_MEGABYTES + 1)) })
          .catch(() => {})

        expect(store.write).not.toHaveBeenCalled()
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
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', { data: base64Of(bytes) })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })

      it('writes nothing', async () => {
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service
          .save('antenna', { data: base64Of(TEXT_BYTES) })
          .catch(() => {})

        expect(store.write).not.toHaveBeenCalled()
      })
    })

    describe('with data that decodes to nothing', () => {
      it.each([
        { data: '', why: 'empty data' },
        { data: '!!!!', why: 'no base64 characters' },
        { data: '=', why: 'only padding' }
      ])('rejects $why', async ({ data }) => {
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', { data })

        await expect(saving).rejects.toThrow(
          new Error('image data is empty or not base64')
        )
      })
    })

    describe('with a data URL', () => {
      it('rejects, decoding the prefix as base64', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          data: `data:image/png;base64,${base64Of(PNG_BYTES)}`
        })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })

    describe('with base64url data', () => {
      it('writes the decoded bytes', async () => {
        const { store, service } = serviceWriting(A_STORED_JPG)

        await service.save('beam', { data: JPG_BYTES.toString('base64url') })

        expect(vi.mocked(store.write).mock.calls[0]?.[2]).toStrictEqual(
          JPG_BYTES
        )
      })
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('???', { url: 'https://example.com/a.png' })

        await expect(saving).rejects.toThrow(
          new Error(`"???" can't be used as an image name`)
        )
      })

      it('fetches nothing', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        await service
          .save('???', { url: 'https://example.com/a.png' })
          .catch(() => {})

        expect(fetchStub).not.toHaveBeenCalled()
      })
    })

    describe('when the store fails', () => {
      it('rejects with the error', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.write).mockRejectedValue(A_WRITE_ERROR)

        const saving = service.save('antenna', { data: base64Of(PNG_BYTES) })

        await expect(saving).rejects.toThrow(A_WRITE_ERROR)
      })
    })

    describe('with both a URL and data', () => {
      it('downloads from the URL', async () => {
        fetchStub.mockResolvedValue(aResponse(PNG_BYTES))
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', {
          url: 'https://example.com/a.png',
          data: base64Of(JPG_BYTES)
        })

        expect(vi.mocked(store.write).mock.calls[0]?.[1]).toBe('.png')
      })
    })

    describe('with a URL', () => {
      it.each([
        { url: 'https://example.com/card.png' },
        { url: 'http://example.com/card.png' },
        { url: 'HTTPS://EXAMPLE.COM/CARD.PNG' },
        { url: 'Http://example.com/card.png' }
      ])('fetches $url', async ({ url }) => {
        fetchStub.mockResolvedValue(aResponse(PNG_BYTES))
        const { service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { url })

        expect(fetchStub.mock.calls[0]?.[0]).toBe(url)
      })

      it('asks AbortSignal for a 15 second timeout', async () => {
        const timeout = vi
          .spyOn(AbortSignal, 'timeout')
          .mockReturnValue(new AbortController().signal)
        fetchStub.mockResolvedValue(aResponse(PNG_BYTES))
        const { service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { url: 'https://example.com/a.png' })

        expect(timeout).toHaveBeenCalledWith(FIFTEEN_SECONDS)
      })

      it('passes the timeout signal to fetch', async () => {
        const timeoutSignal = new AbortController().signal
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal)
        fetchStub.mockResolvedValue(aResponse(PNG_BYTES))
        const { service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { url: 'https://example.com/a.png' })

        expect(fetchStub.mock.calls[0]?.[1]).toStrictEqual({
          signal: timeoutSignal
        })
      })

      it('writes the downloaded bytes', async () => {
        fetchStub.mockResolvedValue(aResponse(GIF_BYTES))
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { url: 'https://example.com/a.gif' })

        expect(store.write).toHaveBeenCalledWith('antenna', '.gif', GIF_BYTES)
      })

      it('resolves to the name and the MIME type the store gives', async () => {
        fetchStub.mockResolvedValue(aResponse(GIF_BYTES))
        const { service } = serviceWriting({
          name: 'antenna',
          file: 'antenna.gif',
          mimeType: 'image/gif'
        })

        const image = await service.save('Antenna', {
          url: 'https://example.com/a.gif'
        })

        expect(image).toStrictEqual({ name: 'antenna', mimeType: 'image/gif' })
      })
    })

    describe('with a URL that is not http or https', () => {
      it.each([
        { url: 'ftp://example.com/card.png' },
        { url: 'file:///home/hiram/card.png' },
        { url: 'example.com/card.png' },
        { url: 'see https://example.com/card.png' },
        { url: 'https:/example.com/card.png' },
        { url: 'httpss://example.com/card.png' },
        { url: '' }
      ])('rejects "$url"', async ({ url }) => {
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', { url })

        await expect(saving).rejects.toThrow(new Error(ONLY_HTTP))
      })

      it('fetches nothing', async () => {
        const { service } = serviceWriting(A_STORED_PNG)

        await service
          .save('antenna', { url: 'ftp://example.com/card.png' })
          .catch(() => {})

        expect(fetchStub).not.toHaveBeenCalled()
      })
    })

    describe('when the download is not OK', () => {
      it.each([
        {
          status: 404,
          statusText: 'Not Found',
          message: 'download failed: 404 Not Found'
        },
        {
          status: 500,
          statusText: 'Internal Server Error',
          message: 'download failed: 500 Internal Server Error'
        },
        {
          status: 302,
          statusText: 'Found',
          message: 'download failed: 302 Found'
        },
        { status: 403, statusText: '', message: 'download failed: 403 ' }
      ])('rejects with $status', async ({ status, statusText, message }) => {
        fetchStub.mockResolvedValue(
          aResponse(PNG_BYTES, { status, statusText })
        )
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(new Error(message))
      })

      it('writes nothing', async () => {
        fetchStub.mockResolvedValue(
          aResponse(PNG_BYTES, { status: 404, statusText: 'Not Found' })
        )
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service
          .save('antenna', { url: 'https://example.com/a.png' })
          .catch(() => {})

        expect(store.write).not.toHaveBeenCalled()
      })
    })

    describe('when the download fails', () => {
      it('rejects with the error', async () => {
        fetchStub.mockRejectedValue(A_NETWORK_ERROR)
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(A_NETWORK_ERROR)
      })
    })

    describe('when the download times out', () => {
      it('rejects with the timeout error', async () => {
        fetchStub.mockRejectedValue(A_TIMEOUT_ERROR)
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(A_TIMEOUT_ERROR)
      })
    })

    describe('when the download declares a length', () => {
      it.each([{ length: FIVE_MEGABYTES - 1 }, { length: FIVE_MEGABYTES }])(
        'writes a body declared as $length bytes',
        async ({ length }) => {
          fetchStub.mockResolvedValue(
            aResponse(pngOfLength(length), {
              headers: { 'content-length': String(length) }
            })
          )
          const { store, service } = serviceWriting(A_STORED_PNG)

          await service.save('antenna', { url: 'https://example.com/a.png' })

          expect(store.write).toHaveBeenCalledTimes(1)
        }
      )

      it('rejects a body declared one byte over five megabytes', async () => {
        const response = aResponse(pngOfLength(FIVE_MEGABYTES + 1), {
          headers: { 'content-length': String(FIVE_MEGABYTES + 1) }
        })
        fetchStub.mockResolvedValue(response)
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(new Error(TOO_LARGE))
      })

      it('leaves an oversized body unread', async () => {
        const response = aResponse(pngOfLength(FIVE_MEGABYTES + 1), {
          headers: { 'content-length': String(FIVE_MEGABYTES + 1) }
        })
        fetchStub.mockResolvedValue(response)
        const { service } = serviceWriting(A_STORED_PNG)

        await service
          .save('antenna', { url: 'https://example.com/a.png' })
          .catch(() => {})

        expect(response.bodyUsed).toBe(false)
      })

      it('writes a body whose length is not a number', async () => {
        fetchStub.mockResolvedValue(
          aResponse(PNG_BYTES, { headers: { 'content-length': 'lots' } })
        )
        const { store, service } = serviceWriting(A_STORED_PNG)

        await service.save('antenna', { url: 'https://example.com/a.png' })

        expect(store.write).toHaveBeenCalledTimes(1)
      })
    })

    describe('when the download declares no length', () => {
      it('rejects a body over five megabytes', async () => {
        fetchStub.mockResolvedValue(aResponse(pngOfLength(FIVE_MEGABYTES + 1)))
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(new Error(TOO_LARGE))
      })
    })

    describe('when the download is not a supported image', () => {
      it('rejects it', async () => {
        fetchStub.mockResolvedValue(aResponse(TEXT_BYTES))
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })

    describe('when the download is empty', () => {
      it('rejects it', async () => {
        fetchStub.mockResolvedValue(new Response(null, { status: 200 }))
        const { service } = serviceWriting(A_STORED_PNG)

        const saving = service.save('antenna', {
          url: 'https://example.com/a.png'
        })

        await expect(saving).rejects.toThrow(new Error(NOT_AN_IMAGE))
      })
    })
  })

  describe('delete', () => {
    it.each([{ deleted: true }, { deleted: false }])(
      'resolves to $deleted when the store does',
      async ({ deleted }) => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.delete).mockResolvedValue(deleted)

        const result = await service.delete('antenna')

        expect(result).toBe(deleted)
      }
    )

    it('deletes the normalized name', async () => {
      const { store, service } = serviceWithStore()
      vi.mocked(store.delete).mockResolvedValue(true)

      await service.delete('  Big Tower! ')

      expect(store.delete).toHaveBeenCalledWith('big-tower')
    })

    describe('with a name that has no usable characters', () => {
      it('rejects with the naming error', async () => {
        const { service } = serviceWithStore()

        const deleting = service.delete('---')

        await expect(deleting).rejects.toThrow(
          new Error(`"---" can't be used as an image name`)
        )
      })
    })

    describe('when the store fails', () => {
      it('rejects with the error', async () => {
        const { store, service } = serviceWithStore()
        vi.mocked(store.delete).mockRejectedValue(A_REMOVE_ERROR)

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
