import { describe, expect, it } from 'vitest'

import { BANDS } from '@domain/band'

const THE_AMATEUR_BANDS = [
  '2200m',
  '630m',
  '160m',
  '80m',
  '60m',
  '40m',
  '30m',
  '20m',
  '17m',
  '15m',
  '12m',
  '10m',
  '6m',
  '4m',
  '2m',
  '1.25m',
  '70cm',
  '33cm',
  '23cm'
]

describe('BANDS', () => {
  it('lists the amateur bands from the longest wavelength to the shortest', () => {
    expect(BANDS).toEqual(THE_AMATEUR_BANDS)
  })
})
