import type { SolarImage } from '@domain/solar-image'

export interface SolarImageLibraryPort {
  list(): SolarImage[]
  fetch(id: string): Promise<Buffer>
}

export interface SolarImageSourcePort {
  fetchSolarImage(id: string): Promise<Buffer>
}

type CachedImage = {
  bytes: Promise<Buffer>
  fetchedAt: number
}

/* SDO refreshes its "latest" images about every 15 minutes */
const CACHE_TTL_MS = 15 * 60 * 1000

const SOLAR_IMAGES: SolarImage[] = [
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

export class SolarImageService implements SolarImageLibraryPort {
  #source: SolarImageSourcePort
  #now: () => number
  #cache = new Map<string, CachedImage>()

  constructor(source: SolarImageSourcePort, now: () => number) {
    this.#source = source
    this.#now = now
  }

  list(): SolarImage[] {
    return SOLAR_IMAGES
  }

  /* caches the promise, so simultaneous requests share a single download */
  fetch(id: string): Promise<Buffer> {
    if (!inCatalog(id)) throw new Error(`unknown solar image: ${id}`)

    const cached = this.#cache.get(id)
    if (cached && this.#now() - cached.fetchedAt < CACHE_TTL_MS)
      return cached.bytes

    const bytes = this.#source.fetchSolarImage(id)
    this.#cache.set(id, { bytes, fetchedAt: this.#now() })
    bytes.catch(() => this.#cache.delete(id))
    return bytes
  }
}

function inCatalog(id: string): boolean {
  return SOLAR_IMAGES.some(image => image.id === id)
}
