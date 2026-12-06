import { basename, extname } from 'node:path'

import type { CardImageStoragePort } from '@services/qsl-card/card-image-service'
import type { StoredCardImage } from '@domain/card-image'

import type { FolderVault } from './folder-vault'

const IMAGE_DIRECTORY = 'qsl-images'

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
}

export class CardImageFileStore implements CardImageStoragePort {
  #vault: FolderVault

  constructor(vault: FolderVault) {
    this.#vault = vault
  }

  async listCardImages(): Promise<StoredCardImage[]> {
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

  async readCardImage(
    name: string
  ): Promise<{ bytes: Buffer; mimeType: string } | null> {
    const image = await this.#find(name)
    if (!image) return null

    const bytes = await this.#vault.readBytes(pathOf(image.file))
    return bytes && { bytes, mimeType: image.mimeType }
  }

  /* the new file lands first, then any older copy in another format goes */
  async saveCardImage(
    name: string,
    extension: string,
    bytes: Buffer
  ): Promise<StoredCardImage> {
    const file = `${name}${extension}`
    await this.#vault.writeBytes(pathOf(file), bytes)

    const replaced = (await this.listCardImages()).filter(
      image => image.name === name && image.file !== file
    )
    for (const image of replaced) await this.#vault.remove(pathOf(image.file))

    return { name, file, mimeType: MIME_TYPES_BY_EXTENSION[extension] }
  }

  async deleteCardImage(name: string): Promise<boolean> {
    const matches = (await this.listCardImages()).filter(
      image => image.name === name
    )
    for (const { file } of matches) await this.#vault.remove(pathOf(file))
    return matches.length > 0
  }

  async #find(name: string): Promise<StoredCardImage | null> {
    const images = await this.listCardImages()
    return images.find(image => image.name === name) ?? null
  }
}

function pathOf(file: string): string {
  return `${IMAGE_DIRECTORY}/${file}`
}
