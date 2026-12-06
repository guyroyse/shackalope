import type { BandConditions } from '@domain/band-conditions'

export interface BandConditionsReportingPort {
  get(): Promise<BandConditions>
}

export interface BandConditionsSourcePort {
  fetchBandConditions(): Promise<BandConditions>
}

type CacheEntry = { conditions: BandConditions; fetchedAt: number }

/* N0NBH updates roughly hourly; caching keeps us polite to a
   volunteer-run site */
const CACHE_TTL_MS = 15 * 60 * 1000

export class BandConditionsService implements BandConditionsReportingPort {
  #source: BandConditionsSourcePort
  #now: () => number
  #cache: CacheEntry | null = null

  constructor(source: BandConditionsSourcePort, now: () => number) {
    this.#source = source
    this.#now = now
  }

  async get(): Promise<BandConditions> {
    if (this.#cache && this.#now() - this.#cache.fetchedAt < CACHE_TTL_MS)
      return this.#cache.conditions

    const conditions = await this.#source.fetchBandConditions()
    this.#cache = { conditions, fetchedAt: this.#now() }
    return conditions
  }
}
