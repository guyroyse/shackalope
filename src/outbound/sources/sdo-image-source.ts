import type { SolarImageSourcePort } from '@services/solar-images/solar-image-service'

const SDO_LATEST = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_'

const FETCH_TIMEOUT_MS = 15_000

export class SDO_ImageSource implements SolarImageSourcePort {
  async fetchSolarImage(id: string): Promise<Buffer> {
    const response = await fetch(`${SDO_LATEST}${id}.jpg`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    })

    if (!response.ok)
      throw new Error(`SDO responded ${response.status} ${response.statusText}`)

    return Buffer.from(await response.arrayBuffer())
  }
}
