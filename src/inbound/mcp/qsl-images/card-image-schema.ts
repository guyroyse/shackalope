import { z } from 'zod'

export const CARD_IMAGE_SCHEMA = z.object({
  name: z.string(),
  uri: z.string()
})
