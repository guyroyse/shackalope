import { z } from 'zod'

/* the input of a tool that takes no arguments; strict, so any is an error */
export const VoidInputSchema = z.strictObject({})
