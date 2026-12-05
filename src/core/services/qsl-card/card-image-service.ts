import type { CardImage, ImageSource, StoredCardImage } from './model'

/* what CardImageService needs from storage */
/* what card images offer the inbound side: a driving port */
export interface CardImageManagement {
  list(): Promise<CardImage[]>
  choose(requested: string | null): Promise<CardImage | null>
  read(requestedName: string): Promise<{ data: string; mimeType: string }>
  save(requestedName: string, source: ImageSource): Promise<CardImage>
  delete(requestedName: string): Promise<boolean>
}

export interface CardImageStorage {
  listCardImages(): Promise<StoredCardImage[]>
  readCardImage(
    name: string
  ): Promise<{ bytes: Buffer; mimeType: string } | null>
  saveCardImage(
    name: string,
    extension: string,
    bytes: Buffer
  ): Promise<StoredCardImage>
  deleteCardImage(name: string): Promise<boolean>
}

/* what CardImageService needs to fetch an image from the web */
export interface CardImageSource {
  downloadImage(url: string, maxBytes: number): Promise<Buffer>
}

type ImageFormat = {
  extension: string
  matches: (bytes: Buffer) => boolean
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const NON_NAME_CHARACTERS = /[^a-z0-9]+/g
const EDGE_HYPHENS = /^-|-$/g

/* identified by magic bytes, so a mislabeled upload can't sneak through */
const FORMATS: ImageFormat[] = [
  {
    extension: '.png',
    matches: bytes => bytes.subarray(0, 4).toString('hex') === '89504e47'
  },
  {
    extension: '.jpg',
    matches: bytes => bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
  },
  {
    extension: '.gif',
    matches: bytes => bytes.subarray(0, 4).toString('ascii') === 'GIF8'
  },
  {
    extension: '.webp',
    matches: bytes =>
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  }
]

export class CardImageService implements CardImageManagement {
  #storage: CardImageStorage
  #source: CardImageSource
  #random: () => number

  constructor(
    storage: CardImageStorage,
    source: CardImageSource,
    random: () => number
  ) {
    this.#storage = storage
    this.#source = source
    this.#random = random
  }

  async list(): Promise<CardImage[]> {
    const images = await this.#storage.listCardImages()
    return images.map(({ name, mimeType }) => ({ name, mimeType }))
  }

  /* a named image, or else the only one, or else one at random */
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

  async read(
    requestedName: string
  ): Promise<{ data: string; mimeType: string }> {
    const name = toImageName(requestedName)
    const image = await this.#storage.readCardImage(name)
    if (!image) throw new Error(`no QSL card image named "${name}"`)

    return { data: image.bytes.toString('base64'), mimeType: image.mimeType }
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

    const { mimeType } = await this.#storage.saveCardImage(
      name,
      format.extension,
      bytes
    )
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
