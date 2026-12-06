import { z } from 'zod'

import { BANDS } from '@domain/band'

export const BAND_SCHEMA = z.enum(BANDS)
