import type { BandConditions } from './model'

/* what BandConditionsService needs from a source of conditions */
export interface BandConditionsSource {
  fetchBandConditions(): Promise<BandConditions>
}

type CacheEntry = { conditions: BandConditions; fetchedAt: number }

/* N0NBH updates roughly hourly; caching keeps us polite to a
   volunteer-run site */
const CACHE_TTL_MS = 15 * 60 * 1000

/* what band conditions offer the inbound side: a driving port */
export interface BandConditionsReporting {
  get(): Promise<BandConditions>
}

export class BandConditionsService implements BandConditionsReporting {
  #source: BandConditionsSource
  #now: () => number
  #cache: CacheEntry | null = null

  constructor(source: BandConditionsSource, now: () => number) {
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
