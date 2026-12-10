import { z } from 'zod'

export const CardImageOutputSchema = z.object({
  name: z.string().describe("What to pass as show_qsl_card's image argument"),
  uri: z.string().describe('The qsl-image resource holding the image')
})
