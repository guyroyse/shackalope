import { describe, expect, it } from 'vitest'

import {
  SOLAR_IMAGES,
  SolarImageService
} from '@services/solar-images/solar-image-service'

import type { SolarImage } from '@services/solar-images/model'
import type { SolarImageSource } from '@services/solar-images/solar-image-service'

type Outcome = Buffer | Error | Promise<Buffer>

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}

const START = Date.UTC(2026, 11, 4, 12, 0)
const ONE_MILLISECOND = 1
const FIVE_MINUTES = 5 * 60 * 1000
const FIFTEEN_MINUTES = 15 * 60 * 1000

const SOME_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
const OTHER_BYTES = Buffer.from([0x01, 0x02, 0x03])
const MORE_BYTES = Buffer.from([0x04, 0x05])

const A_NETWORK_ERROR = new TypeError('fetch failed')
const A_STATUS_ERROR = new Error('SDO responded 503 Service Unavailable')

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

class FakeClock {
  time = START

  now = (): number => this.time
}

/* gives one outcome per request, in order, whatever the id: bytes to
   resolve to, an error to reject with, or a promise still under way */
class FakeSolarImageSource implements SolarImageSource {
  requests: string[] = []
  #outcomes: Outcome[]

  constructor(outcomes: Outcome[]) {
    this.#outcomes = outcomes
  }

  async fetchSolarImage(id: string): Promise<Buffer> {
    const outcome = this.#outcomes[this.requests.length]
    this.requests.push(id)
    if (outcome === undefined) throw new Error('the fake has no more outcomes')
    if (outcome instanceof Error) throw outcome
    return await outcome
  }
}

function serviceFetching(outcomes: Outcome[]) {
  const clock = new FakeClock()
  const source = new FakeSolarImageSource(outcomes)
  const service = new SolarImageService(source, clock.now)
  return { clock, source, service }
}

describe('SOLAR_IMAGES', () => {
  it('lists five images', () => {
    expect(SOLAR_IMAGES).toStrictEqual(THE_CATALOG)
  })
})

describe('SolarImageService', () => {
  describe('find', () => {
    it.each([
      { id: '211193171', index: 0 },
      { id: '0193', index: 1 },
      { id: '0304', index: 2 },
      { id: 'HMIIC', index: 3 },
      { id: 'HMIB', index: 4 }
    ])('returns catalog entry $index for $id', ({ id, index }) => {
      const { service } = serviceFetching([])

      const image = service.find(id)

      expect(image).toBe(SOLAR_IMAGES[index])
    })

    it.each([
      { case: 'an unknown id', id: '0171' },
      { case: 'a lowercase id', id: 'hmiic' },
      { case: 'a padded id', id: ' HMIB' },
      { case: 'an empty id', id: '' }
    ])('returns null for $case', ({ id }) => {
      const { service } = serviceFetching([])

      const image = service.find(id)

      expect(image).toBeNull()
    })
  })

  describe('fetch', () => {
    describe('with an id not in the catalog', () => {
      it('throws synchronously', () => {
        const { service } = serviceFetching([SOME_BYTES])

        const fetching = () => service.fetch('0171')

        expect(fetching).toThrow(new Error('unknown solar image: 0171'))
      })

      it('does not ask the source', () => {
        const { source, service } = serviceFetching([SOME_BYTES])

        const fetching = () => service.fetch('0171')

        expect(fetching).toThrow()
        expect(source.requests).toStrictEqual([])
      })
    })

    describe('with a catalog id', () => {
      it.each(['211193171', '0193', '0304', 'HMIIC', 'HMIB'])(
        'asks the source for %s',
        async id => {
          const { source, service } = serviceFetching([SOME_BYTES])

          await service.fetch(id)

          expect(source.requests).toStrictEqual([id])
        }
      )

      it('resolves to the bytes the source fetched', async () => {
        const { service } = serviceFetching([SOME_BYTES])

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(SOME_BYTES)
      })
    })

    describe('when the source rejects', () => {
      it.each([{ error: A_NETWORK_ERROR }, { error: A_STATUS_ERROR }])(
        'rejects with the same $error.message',
        async ({ error }) => {
          const { service } = serviceFetching([error])

          const fetching = service.fetch('HMIB')

          await expect(fetching).rejects.toBe(error)
        }
      )

      it.each([{ error: A_NETWORK_ERROR }, { error: A_STATUS_ERROR }])(
        'asks the source again on the next call after $error.message',
        async ({ error }) => {
          const { source, service } = serviceFetching([error, OTHER_BYTES])
          await service.fetch('HMIB').catch(() => null)

          await service.fetch('HMIB')

          expect(source.requests).toStrictEqual(['HMIB', 'HMIB'])
        }
      )

      it('resolves the next call to the bytes fetched then', async () => {
        const { service } = serviceFetching([A_NETWORK_ERROR, OTHER_BYTES])
        await service.fetch('HMIB').catch(() => null)

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(OTHER_BYTES)
      })

      it('rejects every simultaneous request with the failure', async () => {
        const { service } = serviceFetching([A_NETWORK_ERROR])
        service.fetch('HMIB').catch(() => null)

        const fetching = service.fetch('HMIB')

        await expect(fetching).rejects.toBe(A_NETWORK_ERROR)
      })
    })

    describe('while a download is under way', () => {
      it('shares it with a simultaneous request', () => {
        const { source, service } = serviceFetching([aPendingDownload()])
        service.fetch('HMIB')

        service.fetch('HMIB')

        expect(source.requests).toStrictEqual(['HMIB'])
      })

      it('returns the same promise to a simultaneous request', () => {
        const { service } = serviceFetching([aPendingDownload()])
        const first = service.fetch('HMIB')

        const second = service.fetch('HMIB')

        expect(second).toBe(first)
      })
    })

    describe('after a successful download', () => {
      it('reuses it just under 15 minutes later', async () => {
        const { clock, service } = serviceFetching([SOME_BYTES, OTHER_BYTES])
        await service.fetch('HMIB')
        clock.time = START + FIFTEEN_MINUTES - ONE_MILLISECOND

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(SOME_BYTES)
      })

      it('downloads again 15 minutes later', async () => {
        const { clock, service } = serviceFetching([SOME_BYTES, OTHER_BYTES])
        await service.fetch('HMIB')
        clock.time = START + FIFTEEN_MINUTES

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(OTHER_BYTES)
      })

      it('times the 15 minutes from the latest download', async () => {
        const { clock, service } = serviceFetching([
          SOME_BYTES,
          OTHER_BYTES,
          MORE_BYTES
        ])
        await service.fetch('HMIB')
        clock.time = START + FIFTEEN_MINUTES
        await service.fetch('HMIB')
        clock.time = START + 2 * FIFTEEN_MINUTES - ONE_MILLISECOND

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(OTHER_BYTES)
      })

      it('reuses it when the clock goes backward', async () => {
        const { clock, service } = serviceFetching([SOME_BYTES, OTHER_BYTES])
        await service.fetch('HMIB')
        clock.time = START - FIFTEEN_MINUTES

        const bytes = await service.fetch('HMIB')

        expect(bytes).toBe(SOME_BYTES)
      })

      it('downloads another id separately', async () => {
        const { service } = serviceFetching([SOME_BYTES, OTHER_BYTES])
        await service.fetch('HMIB')

        const bytes = await service.fetch('HMIIC')

        expect(bytes).toBe(OTHER_BYTES)
      })
    })

    describe('after downloading three ids', () => {
      it('asks the source once per id', async () => {
        const { source, service } = serviceFetching([
          SOME_BYTES,
          OTHER_BYTES,
          MORE_BYTES
        ])
        await service.fetch('HMIB')
        await service.fetch('HMIIC')
        await service.fetch('0304')

        await service.fetch('HMIIC')

        expect(source.requests).toStrictEqual(['HMIB', 'HMIIC', '0304'])
      })
    })

    describe('when the download took five minutes', () => {
      async function serviceAfterASlowDownload() {
        const download = aDeferredDownload()
        const { clock, source, service } = serviceFetching([
          download.promise,
          OTHER_BYTES
        ])
        const first = service.fetch('HMIB')
        clock.time = START + FIVE_MINUTES
        download.resolve(SOME_BYTES)
        await first
        return { clock, source, service }
      }

      it('reuses it just under 15 minutes after it began', async () => {
        const { clock, source, service } = await serviceAfterASlowDownload()
        clock.time = START + FIFTEEN_MINUTES - ONE_MILLISECOND

        await service.fetch('HMIB')

        expect(source.requests).toStrictEqual(['HMIB'])
      })

      it('downloads again 15 minutes after it began', async () => {
        const { clock, source, service } = await serviceAfterASlowDownload()
        clock.time = START + FIFTEEN_MINUTES

        await service.fetch('HMIB')

        expect(source.requests).toStrictEqual(['HMIB', 'HMIB'])
      })
    })

    /* suspected bug: a stale download that fails removes the cache entry
       for the newer download that replaced it, so the next request starts
       a third download instead of sharing the second */
    describe('when a stale download fails after a newer one began', () => {
      it('drops the newer download', async () => {
        const staleDownload = aDeferredDownload()
        const { clock, source, service } = serviceFetching([
          staleDownload.promise,
          aPendingDownload(),
          aPendingDownload()
        ])
        const stale = service.fetch('HMIB')
        clock.time = START + FIFTEEN_MINUTES
        service.fetch('HMIB')
        staleDownload.reject(A_NETWORK_ERROR)
        await stale.catch(() => null)

        service.fetch('HMIB')

        expect(source.requests).toStrictEqual(['HMIB', 'HMIB', 'HMIB'])
      })
    })
  })
})

function aDeferredDownload(): Deferred<Buffer> {
  let resolve: (value: Buffer) => void = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<Buffer>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  /* a download the service never awaits must not fail the run */
  promise.catch(() => null)
  return { promise, resolve, reject }
}

function aPendingDownload(): Promise<Buffer> {
  return new Promise<Buffer>(() => {})
}
