import { ResourceTemplate } from '@modelcontextprotocol/server'
import type { McpServer } from '@modelcontextprotocol/server'

import { QSL_IMAGE_TEMPLATE, qslImageURI } from '@views/uris'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'

export function registerQSL_ImageResource(
  server: McpServer,
  cardImages: CardImageManagementPort
) {
  const template = new ResourceTemplate(QSL_IMAGE_TEMPLATE, {
    list: async () => {
      const images = await cardImages.list()
      return {
        resources: images.map(({ name, mimeType }) => ({
          uri: qslImageURI(name),
          name: `qsl-image-${name}`,
          title: name,
          description: `QSL card background "${name}"`,
          mimeType
        }))
      }
    },
    complete: {
      name: async value => {
        const images = await cardImages.list()
        return images
          .map(image => image.name)
          .filter(name => name.startsWith(value))
      }
    }
  })

  server.registerResource(
    'qsl-image',
    template,
    {
      title: 'QSL Card Background',
      description: 'A saved background image for QSL cards'
    },
    async (uri, { name }) => {
      const { bytes, mimeType } = await cardImages.read(String(name))
      const blob = bytes.toString('base64')
      return { contents: [{ uri: uri.href, mimeType, blob }] }
    }
  )
}
