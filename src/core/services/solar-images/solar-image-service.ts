import type { SolarImage } from './model'

/* what SolarImageService needs from a source of images */
export interface SolarImageSource {
  fetchSolarImage(id: string): Promise<Buffer>
}

type CachedImage = {
  bytes: Promise<Buffer>
  fetchedAt: number
}

/* SDO refreshes its "latest" images about every 15 minutes */
const CACHE_TTL_MS = 15 * 60 * 1000

export const SOLAR_IMAGES: SolarImage[] = [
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

/* what solar images offer the inbound side: a driving port */
export interface SolarImageLibrary {
  find(id: string): SolarImage | null
  fetch(id: string): Promise<Buffer>
}

export class SolarImageService implements SolarImageLibrary {
  #source: SolarImageSource
  #now: () => number
  #cache = new Map<string, CachedImage>()

  constructor(source: SolarImageSource, now: () => number) {
    this.#source = source
    this.#now = now
  }

  find(id: string): SolarImage | null {
    return SOLAR_IMAGES.find(image => image.id === id) ?? null
  }

  /* caches the promise, so simultaneous requests share a single download */
  fetch(id: string): Promise<Buffer> {
    if (!this.find(id)) throw new Error(`unknown solar image: ${id}`)

    const cached = this.#cache.get(id)
    if (cached && this.#now() - cached.fetchedAt < CACHE_TTL_MS)
      return cached.bytes

    const bytes = this.#source.fetchSolarImage(id)
    this.#cache.set(id, { bytes, fetchedAt: this.#now() })
    bytes.catch(() => this.#cache.delete(id))
    return bytes
  }
}
