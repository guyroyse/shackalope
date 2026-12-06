import type { CardImageSourcePort } from '@services/qsl-card/card-image-service'

const FETCH_TIMEOUT_MS = 15_000

const HTTP_URL = /^https?:\/\//i

export class WebImageSource implements CardImageSourcePort {
  async downloadImage(url: string, maxBytes: number): Promise<Buffer> {
    if (!HTTP_URL.test(url))
      throw new Error('only http and https URLs are supported')

    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    })

    if (!response.ok)
      throw new Error(
        `download failed: ${response.status} ${response.statusText}`
      )

    const length = Number(response.headers.get('content-length'))
    if (length > maxBytes)
      throw new Error(`image is larger than ${maxBytes / 1024 / 1024} MB`)

    return Buffer.from(await response.arrayBuffer())
  }
}
