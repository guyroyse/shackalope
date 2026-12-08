import { z } from 'zod'

import { BANDS } from '@domain/band'

export const BandSchema = z.enum(BANDS)
