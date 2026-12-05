import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SolarImage } from '@services/solar-images/sdo'

type SDO_Module = typeof import('@services/solar-images/sdo')

type DeferredResponse = {
  promise: Promise<Response>
  reject: (error: Error) => void
}

const SDO_LATEST = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_'

const A_START = new Date('2026-12-04T12:00:00.000Z')
const JUST_UNDER_FIFTEEN_MINUTES = 15 * 60 * 1000 - 1
const FIFTEEN_MINUTES = 15 * 60 * 1000

const SOME_BYTES = [0xff, 0xd8, 0xff, 0xe0]
const OTHER_BYTES = [0x01, 0x02, 0x03]

const THE_CATALOG: SolarImage[] = [
  {
    id: '211193171',
    title: 'Composite',
    description:
      'AIA 211, 193, and 171 Å blended: the corona at several temperatures'
  },
  {
    id: '0193',
    title: 'Corona',
    description:
      'AIA 193 Å: the corona and hot flare plasma; coronal holes look dark'
  },
  {
    id: '0304',
    title: 'Chromosphere',
    description: 'AIA 304 Å: the chromosphere, with prominences and filaments'
  },
  {
    id: 'HMIIC',
    title: 'Sunspots',
    description: 'HMI intensitygram: the visible surface, where sunspots show'
  },
  {
    id: 'HMIB',
    title: 'Magnetogram',
    description: 'HMI magnetogram: magnetic polarity across the surface'
  }
]

const A_NETWORK_ERROR = new TypeError('fetch failed')

describe('SDO solar images (characterization)', () => {
  const fetchStub = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.resetModules()
    fetchStub.mockReset()
    vi.stubGlobal('fetch', fetchStub)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(A_START)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('SOLAR_IMAGES', () => {
    it('lists five images', async () => {
      const { SOLAR_IMAGES } = await loadSDO()

      expect(SOLAR_IMAGES).toStrictEqual(THE_CATALOG)
    })
  })

  describe('findSolarImage', () => {
    it.each([
      { id: '211193171', index: 0 },
      { id: '0193', index: 1 },
      { id: '0304', index: 2 },
      { id: 'HMIIC', index: 3 },
      { id: 'HMIB', index: 4 }
    ])('returns catalog entry $index for $id', async ({ id, index }) => {
      const { findSolarImage, SOLAR_IMAGES } = await loadSDO()

      const image = findSolarImage(id)

      expect(image).toBe(SOLAR_IMAGES[index])
    })

    it.each([
      { case: 'an unknown id', id: '0171' },
      { case: 'a lowercase id', id: 'hmiic' },
      { case: 'a padded id', id: ' HMIB' },
      { case: 'an empty id', id: '' }
    ])('returns null for $case', async ({ id }) => {
      const { findSolarImage } = await loadSDO()

      const image = findSolarImage(id)

      expect(image).toBeNull()
    })
  })

  describe('fetchSolarImage', () => {
    describe('with an id not in the catalog', () => {
      it('throws synchronously', async () => {
        const { fetchSolarImage } = await loadSDO()

        const fetching = () => fetchSolarImage('0171')

        expect(fetching).toThrow(new Error('unknown solar image: 0171'))
      })

      it('does not fetch', async () => {
        const { fetchSolarImage } = await loadSDO()

        const fetching = () => fetchSolarImage('0171')

        expect(fetching).toThrow()
        expect(fetchStub).not.toHaveBeenCalled()
      })
    })

    describe('with a catalog id', () => {
      it.each(['211193171', '0193', '0304', 'HMIIC', 'HMIB'])(
        'fetches the latest 512 pixel JPEG for %s',
        async id => {
          fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
          const { fetchSolarImage } = await loadSDO()

          await fetchSolarImage(id)

          expect(fetchStub.mock.calls[0]?.[0]).toBe(`${SDO_LATEST}${id}.jpg`)
        }
      )

      it('asks AbortSignal for a 15 second timeout', async () => {
        const timeout = vi
          .spyOn(AbortSignal, 'timeout')
          .mockReturnValue(new AbortController().signal)
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const { fetchSolarImage } = await loadSDO()

        await fetchSolarImage('HMIB')

        expect(timeout).toHaveBeenCalledWith(15_000)
      })

      it('passes the timeout signal to fetch', async () => {
        const timeoutSignal = new AbortController().signal
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal)
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const { fetchSolarImage } = await loadSDO()

        await fetchSolarImage('HMIB')

        expect(fetchStub.mock.calls[0]?.[1]).toStrictEqual({
          signal: timeoutSignal
        })
      })

      it('resolves to a Buffer of the body', async () => {
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const { fetchSolarImage } = await loadSDO()

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
      })

      it('resolves to an empty Buffer for an empty body', async () => {
        fetchStub.mockResolvedValue(new Response(null, { status: 200 }))
        const { fetchSolarImage } = await loadSDO()

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.alloc(0))
      })

      it('resolves for a 299 status', async () => {
        fetchStub.mockResolvedValue(
          new Response(new Uint8Array(SOME_BYTES), { status: 299 })
        )
        const { fetchSolarImage } = await loadSDO()

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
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
          const { fetchSolarImage } = await loadSDO()

          const fetching = fetchSolarImage('HMIB')

          await expect(fetching).rejects.toThrow(
            new Error(`SDO responded ${status} ${statusText}`)
          )
        }
      )
    })

    describe('when fetch rejects', () => {
      it('rejects with the same error', async () => {
        fetchStub.mockRejectedValue(A_NETWORK_ERROR)
        const { fetchSolarImage } = await loadSDO()

        const fetching = fetchSolarImage('HMIB')

        await expect(fetching).rejects.toBe(A_NETWORK_ERROR)
      })
    })

    describe('the cache', () => {
      it('shares one download between simultaneous requests', async () => {
        fetchStub.mockReturnValue(aPendingResponse())
        const { fetchSolarImage } = await loadSDO()
        fetchSolarImage('HMIB')

        fetchSolarImage('HMIB')

        expect(fetchStub).toHaveBeenCalledOnce()
      })

      it('returns the same promise to simultaneous requests', async () => {
        fetchStub.mockResolvedValue(anOK_Response(SOME_BYTES))
        const { fetchSolarImage } = await loadSDO()
        const first = fetchSolarImage('HMIB')

        const second = fetchSolarImage('HMIB')

        expect(second).toBe(first)
      })

      it('reuses a download just under 15 minutes old', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB')
        vi.setSystemTime(A_START.getTime() + JUST_UNDER_FIFTEEN_MINUTES)

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
      })

      it('downloads again once the download is 15 minutes old', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB')
        vi.setSystemTime(A_START.getTime() + FIFTEEN_MINUTES)

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })

      it('times the 15 minutes from the latest download', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValueOnce(anOK_Response(OTHER_BYTES))
          .mockResolvedValue(anOK_Response(SOME_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB')
        vi.setSystemTime(A_START.getTime() + FIFTEEN_MINUTES)
        await fetchSolarImage('HMIB')
        vi.setSystemTime(
          A_START.getTime() + FIFTEEN_MINUTES + JUST_UNDER_FIFTEEN_MINUTES
        )

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })

      it('reuses a download when the clock goes backward', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB')
        vi.setSystemTime(A_START.getTime() - FIFTEEN_MINUTES)

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(SOME_BYTES))
      })

      it('keeps each id separately', async () => {
        fetchStub
          .mockResolvedValueOnce(anOK_Response(SOME_BYTES))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB')

        const bytes = await fetchSolarImage('HMIIC')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })

      it('downloads again after fetch rejects', async () => {
        fetchStub
          .mockRejectedValueOnce(A_NETWORK_ERROR)
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB').catch(() => null)

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })

      it('downloads again after an error status', async () => {
        fetchStub
          .mockResolvedValueOnce(new Response('oops', { status: 503 }))
          .mockResolvedValue(anOK_Response(OTHER_BYTES))
        const { fetchSolarImage } = await loadSDO()
        await fetchSolarImage('HMIB').catch(() => null)

        const bytes = await fetchSolarImage('HMIB')

        expect(bytes).toStrictEqual(Buffer.from(OTHER_BYTES))
      })

      it('rejects every simultaneous request with the failure', async () => {
        fetchStub.mockRejectedValue(A_NETWORK_ERROR)
        const { fetchSolarImage } = await loadSDO()
        fetchSolarImage('HMIB').catch(() => null)

        const fetching = fetchSolarImage('HMIB')

        await expect(fetching).rejects.toBe(A_NETWORK_ERROR)
      })

      /* suspected bug: a stale download that fails removes the cache entry
         for the newer download that replaced it, so the next request starts
         a third download instead of sharing the second */
      it('drops a newer download when the stale one it replaced fails', async () => {
        const staleDownload = aDeferredResponse()
        fetchStub
          .mockReturnValueOnce(staleDownload.promise)
          .mockReturnValue(aPendingResponse())
        const { fetchSolarImage } = await loadSDO()
        const stale = fetchSolarImage('HMIB')
        vi.setSystemTime(A_START.getTime() + FIFTEEN_MINUTES)
        fetchSolarImage('HMIB')
        staleDownload.reject(A_NETWORK_ERROR)
        await stale.catch(() => null)

        fetchSolarImage('HMIB')

        expect(fetchStub).toHaveBeenCalledTimes(3)
      })
    })
  })
})

async function loadSDO(): Promise<SDO_Module> {
  return await import('@services/solar-images/sdo')
}

function anOK_Response(bytes: number[]): Response {
  return new Response(new Uint8Array(bytes), { status: 200, statusText: 'OK' })
}

function aDeferredResponse(): DeferredResponse {
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<Response>((_resolve, onReject) => {
    reject = onReject
  })
  return { promise, reject }
}

function aPendingResponse(): Promise<Response> {
  return new Promise<Response>(() => {})
}
