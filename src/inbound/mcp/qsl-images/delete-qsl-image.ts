import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { toImageName } from '@services/qsl-card/card-image-service'
import type { CardImageManagementPort } from '@services/qsl-card/card-image-service'

const DeleteQSL_ImageInputSchema = z.strictObject({
  name: z.string().describe('Name of the image to delete')
})

export function registerDeleteQSL_ImageTool(
  server: McpServer,
  cardImages: CardImageManagementPort
) {
  server.registerTool(
    'delete_qsl_image',
    {
      title: 'Delete QSL Card Image',
      description: 'Deletes a saved QSL card background image',
      inputSchema: DeleteQSL_ImageInputSchema,
      outputSchema: z.object({ deleted: z.boolean() }),
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    async ({ name }) => {
      const deleted = await cardImages.delete(name)
      const text = deleted
        ? `Deleted QSL card image "${toImageName(name)}"`
        : `No QSL card image named "${toImageName(name)}"`

      return {
        content: [{ type: 'text', text }],
        structuredContent: { deleted }
      }
    }
  )
}
