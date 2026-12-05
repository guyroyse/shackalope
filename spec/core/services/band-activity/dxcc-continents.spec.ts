import { describe, expect, it } from 'vitest'

import { continentOf } from '@services/band-activity/dxcc-continents'

const NORTH_AMERICAN_ENTITIES = [
  1, 6, 12, 17, 36, 37, 43, 50, 60, 62, 64, 65, 66, 69, 70, 72, 74, 76, 77, 78,
  79, 80, 82, 84, 86, 88, 89, 94, 95, 96, 97, 98, 105, 182, 202, 204, 211, 213,
  216, 237, 249, 252, 277, 285, 289, 291, 308, 516, 518, 519
]

const SOUTH_AMERICAN_ENTITIES = [
  13, 47, 56, 63, 71, 90, 91, 100, 104, 108, 112, 116, 120, 125, 129, 132, 136,
  140, 141, 144, 148, 161, 199, 217, 235, 238, 240, 241, 253, 273, 517, 520
]

const EUROPEAN_ENTITIES = [
  5, 7, 21, 27, 40, 45, 52, 54, 61, 106, 114, 117, 118, 122, 126, 145, 146, 149,
  167, 179, 180, 203, 206, 209, 212, 214, 221, 222, 223, 224, 225, 227, 230,
  233, 236, 239, 242, 245, 246, 248, 251, 254, 257, 259, 260, 263, 265, 266,
  269, 272, 275, 278, 279, 281, 284, 287, 288, 294, 295, 296, 497, 499, 501,
  502, 503, 504, 514, 522
]

const AFRICAN_ENTITIES = [
  4, 10, 24, 29, 32, 33, 41, 49, 51, 53, 99, 107, 109, 111, 124, 131, 165, 169,
  181, 187, 195, 201, 205, 207, 219, 232, 250, 256, 274, 276, 286, 302, 379,
  382, 400, 401, 402, 404, 406, 408, 409, 410, 411, 412, 414, 416, 420, 422,
  424, 428, 430, 432, 434, 436, 438, 440, 442, 444, 446, 450, 452, 453, 454,
  456, 458, 462, 464, 466, 468, 470, 474, 478, 480, 482, 483, 521
]

const ASIAN_ENTITIES = [
  3, 11, 14, 15, 18, 75, 130, 135, 137, 142, 143, 152, 159, 192, 215, 247, 262,
  280, 283, 292, 293, 299, 304, 305, 306, 309, 312, 315, 318, 321, 324, 330,
  333, 336, 339, 342, 344, 348, 354, 363, 369, 370, 372, 376, 378, 381, 384,
  386, 387, 390, 391, 492, 505, 506, 510
]

const OCEANIAN_ENTITIES = [
  9, 16, 20, 22, 31, 34, 35, 38, 46, 48, 103, 110, 123, 133, 138, 147, 150, 153,
  157, 158, 160, 162, 163, 166, 168, 170, 171, 172, 173, 174, 175, 176, 177,
  185, 188, 189, 190, 191, 197, 234, 270, 282, 297, 298, 301, 303, 327, 345,
  375, 460, 489, 490, 507, 508, 509, 511, 512, 513, 515
]

const UNLISTED_ENTITIES = [0, 2, 8, 19, 101, 300, 399, 500, 523, 999]

const NOT_ENTITY_NUMBERS = [-1, 1.5, NaN, Infinity, -Infinity]

describe('continentOf (characterization)', () => {
  describe('with a North American entity', () => {
    it.each(NORTH_AMERICAN_ENTITIES)('returns NA for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('NA')
    })
  })

  describe('with a South American entity', () => {
    it.each(SOUTH_AMERICAN_ENTITIES)('returns SA for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('SA')
    })
  })

  describe('with a European entity', () => {
    it.each(EUROPEAN_ENTITIES)('returns EU for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('EU')
    })
  })

  describe('with an African entity', () => {
    it.each(AFRICAN_ENTITIES)('returns AF for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('AF')
    })
  })

  describe('with an Asian entity', () => {
    it.each(ASIAN_ENTITIES)('returns AS for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('AS')
    })
  })

  describe('with an Oceanian entity', () => {
    it.each(OCEANIAN_ENTITIES)('returns OC for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBe('OC')
    })
  })

  describe('with an entity number in no list', () => {
    it.each(UNLISTED_ENTITIES)('returns null for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBeNull()
    })
  })

  describe('with a number that is no entity number', () => {
    it.each(NOT_ENTITY_NUMBERS)('returns null for %d', entity => {
      const continent = continentOf(entity)

      expect(continent).toBeNull()
    })
  })
})
