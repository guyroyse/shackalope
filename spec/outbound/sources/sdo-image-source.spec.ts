import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SDO_ImageSource } from '@sources/sdo-image-source'

const SDO_LATEST = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_'
const FIFTEEN_SECONDS = 15_000

const SOME_BYTES = [0xff, 0xd8, 0xff, 0xe0]
const OTHER_BYTES = [0x01, 0x02, 0x03]

const A_NETWORK_ERROR = new TypeError('fetch failed')
const A_TIMEOUT_ERROR = new DOMException('timed out', 'TimeoutError')

describe('SDO_ImageSource', () => {
  describe('fetchSolarImage', () => {
    const fetchStub = vi.fn<typeof fetch>()

    beforeEach(() => {
      fetchStub.mockReset()
      vi.stubGlobal('fetch', fetchStub)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    describe('when SDO responds with an image', () => {
      it.each(['211193171', '0193', '0304', 'HMIIC', 'HMIB'])(
        'fetches the latest 512 pixel JPEG for %s',
        async id => {
          fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
          const source = new SDO_ImageSource()

          await source.fetchSolarImage(id)

          expect(fetchStub.mock.calls[0]?.[0]).toBe(`${SDO_LATEST}${id}.jpg`)
        }
      )

      it('fetches an id outside the catalog without checking it', async () => {
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const source = new SDO_ImageSource()

        await source.fetchSolarImage('0171')

        expect(fetchStub.mock.calls[0]?.[0]).toBe(`${SDO_LATEST}0171.jpg`)
      })

      it('asks AbortSignal for a 15 second timeout', async () => {
        const timeout = vi
          .spyOn(AbortSignal, 'timeout')
          .mockReturnValue(new AbortController().signal)
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const source = new SDO_ImageSource()

        await source.fetchSolarImage('HMIB')

        expect(timeout).toHaveBeenCalledWith(FIFTEEN_SECONDS)
      })

      it('passes the timeout signal to fetch', async () => {
        const timeoutSignal = new AbortController().signal
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal)
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const source = new SDO_ImageSource()

        await source.fetchSolarImage('HMIB')

        expect(fetchStub.mock.calls[0]?.[1]).toStrictEqual({
          signal: timeoutSignal
        })
      })

      it('resolves to a Buffer of the body', async () => {
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const source = new SDO_ImageSource()

        const bytes = await source.fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
      })

      it('resolves to an empty Buffer for an empty body', async () => {
        fetchStub.mockResolvedValue(new Response(null, { status: 200 }))
        const source = new SDO_ImageSource()

        const bytes = await source.fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.alloc(0))
      })

      it('resolves for a 299 status', async () => {
        fetchStub.mockResolvedValue(
          new Response(new Uint8Array(SOME_BYTES), { status: 299 })
        )
        const source = new SDO_ImageSource()

        const bytes = await source.fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
      })
    })

    describe('when called three times for the same id', () => {
      it('fetches every time, caching nothing', async () => {
        fetchStub.mockImplementation(async () => anOK_Response(SOME_BYTES))
        const source = new SDO_ImageSource()
        await source.fetchSolarImage('HMIB')
        await source.fetchSolarImage('HMIB')

        await source.fetchSolarImage('HMIB')

        expect(fetchStub).toHaveBeenCalledTimes(3)
      })

      it('resolves to what each fetch returned', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const source = new SDO_ImageSource()
        await source.fetchSolarImage('HMIB')
        await source.fetchSolarImage('HMIB')

        const bytes = await source.fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })
    })

    describe('when SDO responds with an error status', () => {
      it.each([
        { status: 404, statusText: 'Not Found' },
        { status: 503, statusText: 'Service Unavailable' },
        { status: 500, statusText: '' },
        { status: 302, statusText: 'Found' }
      ])(
        'rejects with "SDO responded $status $statusText"',
        async ({ status, statusText }) => {
          fetchStub.mockResolvedValue(
            new Response('oops', { status, statusText })
          )
          const source = new SDO_ImageSource()

          const fetching = source.fetchSolarImage('HMIB')

          await expect(fetching).rejects.toThrow(
            new Error(`SDO responded ${status} ${statusText}`)
          )
        }
      )
    })

    describe('when the fetch itself rejects', () => {
      it.each([{ error: A_NETWORK_ERROR }, { error: A_TIMEOUT_ERROR }])(
        'rejects with the same $error.name',
        async ({ error }) => {
          fetchStub.mockRejectedValue(error)
          const source = new SDO_ImageSource()

          const fetching = source.fetchSolarImage('HMIB')

          await expect(fetching).rejects.toBe(error)
        }
      )
    })
  })
})

function anOK_Response(bytes: number[]): Response {
  return new Response(new Uint8Array(bytes), { status: 200, statusText: 'OK' })
}
