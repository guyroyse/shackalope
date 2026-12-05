import { describe, expect, it } from 'vitest'

import { BandConditionsService } from '@services/band-conditions/band-conditions-service'

import type { BandConditionsSource } from '@services/band-conditions/band-conditions-service'
import type {
  BandConditions,
  SolarIndices
} from '@services/band-conditions/model'

const NO_SOLAR_INDICES: SolarIndices = {
  solarFlux: null,
  sunspots: null,
  aIndex: null,
  kIndex: null,
  xray: null,
  solarWind: null,
  magneticField: null,
  protonFlux: null,
  electronFlux: null,
  aurora: null
}

const SOME_CONDITIONS: BandConditions = {
  source: 'N0NBH via HamQSL (hamqsl.com)',
  updated: '2026-12-04T21:00:00.000Z',
  solar: { ...NO_SOLAR_INDICES, solarFlux: 125 },
  geomagneticField: 'Quiet',
  signalNoise: 'S0-S1',
  hf: [{ bands: '80m-40m', day: 'Fair', night: 'Good' }],
  vhf: []
}

const NEWER_CONDITIONS: BandConditions = {
  ...SOME_CONDITIONS,
  updated: '2026-12-04T22:00:00.000Z',
  solar: { ...NO_SOLAR_INDICES, solarFlux: 131 }
}

const A_FETCH_ERROR = new TypeError('fetch failed')
const A_STATUS_ERROR = new Error('HamQSL responded 503 Service Unavailable')

const START = Date.UTC(2026, 11, 4, 21, 0)
const ONE_MILLISECOND = 1
const FIVE_MINUTES = 5 * 60 * 1000
const FIFTEEN_MINUTES = 15 * 60 * 1000
const TWENTY_MINUTES = 20 * 60 * 1000
const THIRTY_MINUTES = 30 * 60 * 1000

type Outcome = BandConditions | Error

class FakeClock {
  time = START

  now = (): number => this.time
}

/* gives one outcome per fetch, in order, and can move the clock while a
   fetch is under way, as a slow response would */
class FakeBandConditionsSource implements BandConditionsSource {
  fetches = 0
  #outcomes: Outcome[]
  #duringFetch: () => void

  constructor(outcomes: Outcome[], duringFetch: () => void = () => {}) {
    this.#outcomes = outcomes
    this.#duringFetch = duringFetch
  }

  async fetchBandConditions(): Promise<BandConditions> {
    const outcome = this.#outcomes[this.fetches]
    this.fetches++
    this.#duringFetch()
    if (outcome === undefined) throw new Error('the fake has no more outcomes')
    if (outcome instanceof Error) throw outcome
    return outcome
  }
}

function serviceFetching(outcomes: Outcome[]) {
  const clock = new FakeClock()
  const source = new FakeBandConditionsSource(outcomes)
  const service = new BandConditionsService(source, clock.now)
  return { clock, source, service }
}

describe('BandConditionsService', () => {
  describe('get', () => {
    describe('on its first call', () => {
      it('fetches from the source once', async () => {
        const { source, service } = serviceFetching([SOME_CONDITIONS])

        await service.get()

        expect(source.fetches).toBe(1)
      })

      it('resolves to the conditions the source fetched', async () => {
        const { service } = serviceFetching([SOME_CONDITIONS])

        const conditions = await service.get()

        expect(conditions).toBe(SOME_CONDITIONS)
      })
    })

    describe('when the first fetch fails', () => {
      it.each([{ error: A_FETCH_ERROR }, { error: A_STATUS_ERROR }])(
        'rejects with the same $error.message',
        async ({ error }) => {
          const { service } = serviceFetching([error])

          const getting = service.get()

          await expect(getting).rejects.toBe(error)
        }
      )

      it('fetches again on the next call', async () => {
        const { source, service } = serviceFetching([
          A_FETCH_ERROR,
          SOME_CONDITIONS
        ])
        await service.get().catch(() => null)

        await service.get()

        expect(source.fetches).toBe(2)
      })

      it('resolves the next call to the conditions fetched then', async () => {
        const { service } = serviceFetching([A_FETCH_ERROR, SOME_CONDITIONS])
        await service.get().catch(() => null)

        const conditions = await service.get()

        expect(conditions).toBe(SOME_CONDITIONS)
      })
    })

    describe('after a successful fetch', () => {
      describe('when called again just before 15 minutes have passed', () => {
        it('does not fetch again', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES - ONE_MILLISECOND

          await service.get()

          expect(source.fetches).toBe(1)
        })

        it('resolves to the same conditions object', async () => {
          const { clock, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES - ONE_MILLISECOND

          const conditions = await service.get()

          expect(conditions).toBe(SOME_CONDITIONS)
        })
      })

      describe('when called three more times within 15 minutes', () => {
        it('fetches only the once', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS
          ])
          await service.get()
          await service.get()
          clock.time = START + FIVE_MINUTES
          await service.get()
          clock.time = START + FIFTEEN_MINUTES - ONE_MILLISECOND

          await service.get()

          expect(source.fetches).toBe(1)
        })
      })

      describe('when called again once 15 minutes have passed', () => {
        it('fetches again', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES

          await service.get()

          expect(source.fetches).toBe(2)
        })

        it('resolves to the newly fetched conditions', async () => {
          const { clock, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES

          const conditions = await service.get()

          expect(conditions).toBe(NEWER_CONDITIONS)
        })

        it('keeps the new conditions for 15 minutes from then', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS,
            SOME_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES
          await service.get()
          clock.time = START + THIRTY_MINUTES - ONE_MILLISECOND

          await service.get()

          expect(source.fetches).toBe(2)
        })

        it('fetches again once 15 more minutes have passed', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            NEWER_CONDITIONS,
            SOME_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES
          await service.get()
          clock.time = START + THIRTY_MINUTES

          await service.get()

          expect(source.fetches).toBe(3)
        })
      })

      describe('when the fetch after 15 minutes fails', () => {
        it('rejects rather than serving stale conditions', async () => {
          const { clock, service } = serviceFetching([
            SOME_CONDITIONS,
            A_FETCH_ERROR
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES

          const getting = service.get()

          await expect(getting).rejects.toBe(A_FETCH_ERROR)
        })

        it('fetches again on the next call', async () => {
          const { clock, source, service } = serviceFetching([
            SOME_CONDITIONS,
            A_FETCH_ERROR,
            NEWER_CONDITIONS
          ])
          await service.get()
          clock.time = START + FIFTEEN_MINUTES
          await service.get().catch(() => null)

          await service.get()

          expect(source.fetches).toBe(3)
        })
      })
    })

    describe('when the fetch resolved five minutes after it began', () => {
      function serviceWithASlowFetch() {
        const clock = new FakeClock()
        const source = new FakeBandConditionsSource(
          [SOME_CONDITIONS, NEWER_CONDITIONS],
          () => (clock.time += FIVE_MINUTES)
        )
        const service = new BandConditionsService(source, clock.now)
        return { clock, source, service }
      }

      it('does not fetch again 15 minutes after it began', async () => {
        const { clock, source, service } = serviceWithASlowFetch()
        await service.get()
        clock.time = START + FIFTEEN_MINUTES

        await service.get()

        expect(source.fetches).toBe(1)
      })

      it('does not fetch just before 20 minutes after it began', async () => {
        const { clock, source, service } = serviceWithASlowFetch()
        await service.get()
        clock.time = START + TWENTY_MINUTES - ONE_MILLISECOND

        await service.get()

        expect(source.fetches).toBe(1)
      })

      it('fetches again 20 minutes after it began', async () => {
        const { clock, source, service } = serviceWithASlowFetch()
        await service.get()
        clock.time = START + TWENTY_MINUTES

        await service.get()

        expect(source.fetches).toBe(2)
      })
    })
  })
})
