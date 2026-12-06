import { basename, extname } from 'node:path'

import type { CardImageStoragePort } from '@services/qsl-card/card-image-service'
import type { CardImage, CardImageBytes } from '@domain/card-image'

import type { FolderVault } from './folder-vault'

type ImageFile = CardImage & { file: string }

const IMAGE_DIRECTORY = 'qsl-images'

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
}

const EXTENSIONS_BY_MIME_TYPE: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp'
}

export class CardImageFileStore implements CardImageStoragePort {
  #vault: FolderVault

  constructor(vault: FolderVault) {
    this.#vault = vault
  }

  async listCardImages(): Promise<CardImage[]> {
    const images = await this.#listImageFiles()
    return images.map(({ name, mimeType }) => ({ name, mimeType }))
  }

  async readCardImage(name: string): Promise<CardImageBytes | null> {
    const image = await this.#find(name)
    if (!image) return null

    const bytes = await this.#vault.readBytes(pathOf(image.file))
    return bytes && { bytes, mimeType: image.mimeType }
  }

  /* the new file lands first, so a failed write leaves the older copy */
  async saveCardImage(
    name: string,
    { bytes, mimeType }: CardImageBytes
  ): Promise<void> {
    const extension = EXTENSIONS_BY_MIME_TYPE[mimeType]
    if (!extension) throw new Error(`can't save an image of type "${mimeType}"`)

    await this.#vault.writeBytes(pathOf(`${name}${extension}`), bytes)
    await this.#removeOtherFormats(name, extension)
  }

  async deleteCardImage(name: string): Promise<boolean> {
    const matches = (await this.#listImageFiles()).filter(
      image => image.name === name
    )
    for (const { file } of matches) await this.#vault.remove(pathOf(file))
    return matches.length > 0
  }

  async #listImageFiles(): Promise<ImageFile[]> {
    const files = await this.#vault.list(IMAGE_DIRECTORY)

    return files
      .flatMap(file => {
        const extension = extname(file)
        const mimeType = MIME_TYPES_BY_EXTENSION[extension.toLowerCase()]
        return mimeType
          ? [{ name: basename(file, extension), file, mimeType }]
          : []
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  async #find(name: string): Promise<ImageFile | null> {
    const images = await this.#listImageFiles()
    return images.find(image => image.name === name) ?? null
  }

  /* a case-insensitive filesystem may list the written file under another
     case, and removing it then would remove what was just written */
  async #removeOtherFormats(name: string, extension: string): Promise<void> {
    const otherFormats = (await this.#listImageFiles()).filter(
      image =>
        image.name === name && extname(image.file).toLowerCase() !== extension
    )
    for (const { file } of otherFormats) await this.#vault.remove(pathOf(file))
  }
}

function pathOf(file: string): string {
  return `${IMAGE_DIRECTORY}/${file}`
}
