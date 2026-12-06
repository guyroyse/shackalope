import type { CardImage, CardImageBytes, ImageSource } from '@domain/card-image'

export interface CardImageManagementPort {
  list(): Promise<CardImage[]>
  choose(requested: string | null): Promise<CardImage | null>
  read(requestedName: string): Promise<CardImageBytes>
  save(requestedName: string, source: ImageSource): Promise<CardImage>
  delete(requestedName: string): Promise<boolean>
}

export interface CardImageStoragePort {
  listCardImages(): Promise<CardImage[]>
  readCardImage(name: string): Promise<CardImageBytes | null>
  saveCardImage(name: string, image: CardImageBytes): Promise<void>
  deleteCardImage(name: string): Promise<boolean>
}

export interface CardImageSourcePort {
  downloadImage(url: string, maxBytes: number): Promise<Buffer>
}

type ImageFormat = {
  mimeType: string
  matches: (bytes: Buffer) => boolean
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const NON_NAME_CHARACTERS = /[^a-z0-9]+/g
const EDGE_HYPHENS = /^-|-$/g

/* identified by magic bytes, so a mislabeled upload can't sneak through */
const FORMATS: ImageFormat[] = [
  {
    mimeType: 'image/png',
    matches: bytes => bytes.subarray(0, 4).toString('hex') === '89504e47'
  },
  {
    mimeType: 'image/jpeg',
    matches: bytes => bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
  },
  {
    mimeType: 'image/gif',
    matches: bytes => bytes.subarray(0, 4).toString('ascii') === 'GIF8'
  },
  {
    mimeType: 'image/webp',
    matches: bytes =>
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  }
]

export class CardImageService implements CardImageManagementPort {
  #storage: CardImageStoragePort
  #source: CardImageSourcePort
  #random: () => number

  constructor(
    storage: CardImageStoragePort,
    source: CardImageSourcePort,
    random: () => number
  ) {
    this.#storage = storage
    this.#source = source
    this.#random = random
  }

  async list(): Promise<CardImage[]> {
    return this.#storage.listCardImages()
  }

  async choose(requested: string | null): Promise<CardImage | null> {
    const images = await this.list()

    if (requested !== null) {
      const name = toImageName(requested)
      const image = images.find(image => image.name === name)
      if (image) return image

      const available = images.map(image => image.name).join(', ') || 'none'
      throw new Error(`no QSL card image named "${name}" (saved: ${available})`)
    }

    if (images.length === 0) return null
    return images[Math.floor(this.#random() * images.length)]
  }

  async read(requestedName: string): Promise<CardImageBytes> {
    const name = toImageName(requestedName)
    const image = await this.#storage.readCardImage(name)
    if (!image) throw new Error(`no QSL card image named "${name}"`)

    return image
  }

  async save(requestedName: string, source: ImageSource): Promise<CardImage> {
    const name = toImageName(requestedName)
    const bytes =
      'url' in source
        ? await this.#source.downloadImage(source.url, MAX_IMAGE_BYTES)
        : decode(source.data)

    if (bytes.length > MAX_IMAGE_BYTES)
      throw new Error(
        `image is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB`
      )

    const format = FORMATS.find(format => format.matches(bytes))
    if (!format) throw new Error('not a PNG, JPEG, GIF, or WebP image')

    const { mimeType } = format
    await this.#storage.saveCardImage(name, { bytes, mimeType })
    return { name, mimeType }
  }

  async delete(requestedName: string): Promise<boolean> {
    return this.#storage.deleteCardImage(toImageName(requestedName))
  }
}

export function toImageName(raw: string): string {
  const name = raw
    .toLowerCase()
    .replace(NON_NAME_CHARACTERS, '-')
    .replace(EDGE_HYPHENS, '')

  if (name === '') throw new Error(`"${raw}" can't be used as an image name`)
  return name
}

function decode(data: string): Buffer {
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length === 0) throw new Error('image data is empty or not base64')
  return bytes
}
