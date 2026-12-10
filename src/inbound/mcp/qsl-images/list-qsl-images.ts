import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { VoidInputSchema } from '@inbound/mcp/void-input-schema'
import { qslImageURI } from '@views/uris'
import { CardImageOutputSchema } from './card-image-schema'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'

/* the model gets names to pass to show_qsl_card, not the images themselves */
export function registerListQSL_ImagesTool(
  server: McpServer,
  cardImages: CardImageManagementPort
) {
  server.registerTool(
    'list_qsl_images',
    {
      title: 'List QSL Card Images',
      description: 'Lists the saved QSL card background images',
      inputSchema: VoidInputSchema,
      outputSchema: z.object({ images: z.array(CardImageOutputSchema) }),
      annotations: { readOnlyHint: true }
    },
    async () => {
      const images = (await cardImages.list()).map(({ name }) => ({
        name,
        uri: qslImageURI(name)
      }))

      const names = images.map(image => image.name).join(', ')
      const text = names
        ? `Saved QSL card images: ${names}`
        : 'No QSL card images saved yet'

      return {
        content: [{ type: 'text', text }],
        structuredContent: { images }
      }
    }
  )
}
