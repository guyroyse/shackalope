import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WebImageSource } from '@sources/web-image-source'

const ONE_MEGABYTE = 1024 * 1024
const TWO_MEGABYTES = 2 * ONE_MEGABYTE
const FIVE_MEGABYTES = 5 * ONE_MEGABYTE
const ONE_AND_A_HALF_MEGABYTES = 1.5 * ONE_MEGABYTE
const FIFTEEN_SECONDS = 15_000

const A_URL = 'https://example.com/card.png'

const SOME_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')

const ONLY_HTTP = 'only http and https URLs are supported'

const A_NETWORK_ERROR = new TypeError('fetch failed')
const A_TIMEOUT_ERROR = new DOMException(
  'The operation was aborted due to timeout',
  'TimeoutError'
)

describe('WebImageSource', () => {
  describe('downloadImage', () => {
    const fetchStub = vi.fn<typeof fetch>()

    beforeEach(() => {
      fetchStub.mockReset()
      vi.stubGlobal('fetch', fetchStub)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    describe('with an http or https URL', () => {
      it.each([
        { url: 'https://example.com/card.png' },
        { url: 'http://example.com/card.png' },
        { url: 'HTTPS://EXAMPLE.COM/CARD.PNG' },
        { url: 'Http://example.com/card.png' }
      ])('fetches $url', async ({ url }) => {
        fetchStub.mockResolvedValue(aResponse(SOME_BYTES))
        const source = new WebImageSource()

        await source.downloadImage(url, FIVE_MEGABYTES)

        expect(fetchStub.mock.calls[0]?.[0]).toBe(url)
      })

      it('asks AbortSignal for a 15 second timeout', async () => {
        const timeout = vi
          .spyOn(AbortSignal, 'timeout')
          .mockReturnValue(new AbortController().signal)
        fetchStub.mockResolvedValue(aResponse(SOME_BYTES))
        const source = new WebImageSource()

        await source.downloadImage(A_URL, FIVE_MEGABYTES)

        expect(timeout).toHaveBeenCalledWith(FIFTEEN_SECONDS)
      })

      it('passes the timeout signal to fetch', async () => {
        const timeoutSignal = new AbortController().signal
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal)
        fetchStub.mockResolvedValue(aResponse(SOME_BYTES))
        const source = new WebImageSource()

        await source.downloadImage(A_URL, FIVE_MEGABYTES)

        expect(fetchStub.mock.calls[0]?.[1]).toStrictEqual({
          signal: timeoutSignal
        })
      })

      it('resolves to a Buffer of the body', async () => {
        fetchStub.mockResolvedValue(aResponse(SOME_BYTES))
        const source = new WebImageSource()

        const bytes = await source.downloadImage(A_URL, FIVE_MEGABYTES)

        expect(bytes).toStrictEqual(SOME_BYTES)
      })

      it('resolves to an empty Buffer for an empty body', async () => {
        fetchStub.mockResolvedValue(new Response(null, { status: 200 }))
        const source = new WebImageSource()

        const bytes = await source.downloadImage(A_URL, FIVE_MEGABYTES)

        expect(bytes).toStrictEqual(Buffer.alloc(0))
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
        const source = new WebImageSource()

        const downloading = source.downloadImage(url, FIVE_MEGABYTES)

        await expect(downloading).rejects.toThrow(new Error(ONLY_HTTP))
      })

      it('fetches nothing', async () => {
        const source = new WebImageSource()

        await source
          .downloadImage('ftp://example.com/card.png', FIVE_MEGABYTES)
          .catch(() => {})

        expect(fetchStub).not.toHaveBeenCalled()
      })
    })

    describe('when the response is not OK', () => {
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
          aResponse(SOME_BYTES, { status, statusText })
        )
        const source = new WebImageSource()

        const downloading = source.downloadImage(A_URL, FIVE_MEGABYTES)

        await expect(downloading).rejects.toThrow(new Error(message))
      })
    })

    describe('when the fetch itself rejects', () => {
      it.each([{ error: A_NETWORK_ERROR }, { error: A_TIMEOUT_ERROR }])(
        'rejects with the same $error.name',
        async ({ error }) => {
          fetchStub.mockRejectedValue(error)
          const source = new WebImageSource()

          const downloading = source.downloadImage(A_URL, FIVE_MEGABYTES)

          await expect(downloading).rejects.toBe(error)
        }
      )
    })

    describe('when the response declares a length', () => {
      it.each([
        { length: FIVE_MEGABYTES - 1, maxBytes: FIVE_MEGABYTES },
        { length: FIVE_MEGABYTES, maxBytes: FIVE_MEGABYTES },
        { length: TWO_MEGABYTES - 1, maxBytes: TWO_MEGABYTES },
        { length: TWO_MEGABYTES, maxBytes: TWO_MEGABYTES }
      ])(
        'resolves to a body declared as $length bytes, at most $maxBytes',
        async ({ length, maxBytes }) => {
          const body = bytesOfLength(length)
          fetchStub.mockResolvedValue(aResponseDeclaring(body, length))
          const source = new WebImageSource()

          const bytes = await source.downloadImage(A_URL, maxBytes)

          expect(bytes).toStrictEqual(body)
        }
      )

      it.each([
        {
          maxBytes: FIVE_MEGABYTES,
          message: 'image is larger than 5 MB'
        },
        {
          maxBytes: TWO_MEGABYTES,
          message: 'image is larger than 2 MB'
        },
        {
          maxBytes: ONE_AND_A_HALF_MEGABYTES,
          message: 'image is larger than 1.5 MB'
        }
      ])(
        'rejects a body declared one byte over $maxBytes bytes',
        async ({ maxBytes, message }) => {
          const length = maxBytes + 1
          fetchStub.mockResolvedValue(
            aResponseDeclaring(bytesOfLength(length), length)
          )
          const source = new WebImageSource()

          const downloading = source.downloadImage(A_URL, maxBytes)

          await expect(downloading).rejects.toThrow(new Error(message))
        }
      )

      it('leaves an oversized body unread', async () => {
        const length = FIVE_MEGABYTES + 1
        const response = aResponseDeclaring(bytesOfLength(length), length)
        fetchStub.mockResolvedValue(response)
        const source = new WebImageSource()

        await source.downloadImage(A_URL, FIVE_MEGABYTES).catch(() => {})

        expect(response.bodyUsed).toBe(false)
      })

      it('resolves to a body whose length is not a number', async () => {
        fetchStub.mockResolvedValue(
          aResponse(SOME_BYTES, { headers: { 'content-length': 'lots' } })
        )
        const source = new WebImageSource()

        const bytes = await source.downloadImage(A_URL, FIVE_MEGABYTES)

        expect(bytes).toStrictEqual(SOME_BYTES)
      })
    })

    describe('when the response declares no length', () => {
      it('resolves to a body over the limit, leaving the check to the caller', async () => {
        const body = bytesOfLength(TWO_MEGABYTES + 1)
        fetchStub.mockResolvedValue(aResponse(body))
        const source = new WebImageSource()

        const bytes = await source.downloadImage(A_URL, TWO_MEGABYTES)

        expect(bytes).toStrictEqual(body)
      })
    })
  })
})

function bytesOfLength(length: number): Buffer {
  const bytes = Buffer.alloc(length)
  SOME_BYTES.copy(bytes)
  return bytes
}

function aResponse(bytes: Buffer, init: ResponseInit = {}): Response {
  return new Response(new Uint8Array(bytes), { status: 200, ...init })
}

function aResponseDeclaring(bytes: Buffer, length: number): Response {
  return aResponse(bytes, { headers: { 'content-length': String(length) } })
}
