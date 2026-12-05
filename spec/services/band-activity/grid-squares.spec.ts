import { describe, expect, it } from 'vitest'

import { squaresWithin } from '@services/band-activity/grid-squares'

import type { Coordinates } from '@services/band-activity/maidenhead'

const MID_FN31: Coordinates = { latitude: 41.5, longitude: -73 }
const MID_JJ00: Coordinates = { latitude: 0.5, longitude: 1 }
const MID_AA00: Coordinates = { latitude: -89.5, longitude: -179 }
const MID_RR99: Coordinates = { latitude: 89.5, longitude: 179 }
const A_SQUARE_CORNER: Coordinates = { latitude: 41, longitude: -72 }
const THE_NORTH_POLE: Coordinates = { latitude: 90, longitude: 0 }
const THE_SOUTH_POLE: Coordinates = { latitude: -90, longitude: 0 }
const ON_THE_ANTIMERIDIAN: Coordinates = { latitude: 0, longitude: 180 }
const ON_THE_ANTIMERIDIAN_WEST: Coordinates = { latitude: 0, longitude: -180 }
const NEAR_THE_ANTIMERIDIAN: Coordinates = { latitude: 0, longitude: 179.5 }
const THE_ORIGIN: Coordinates = { latitude: 0, longitude: 0 }
const OFF_THE_GLOBE: Coordinates = { latitude: 100, longitude: 200 }
const NO_LATITUDE: Coordinates = { latitude: NaN, longitude: -73 }

/* the distances from MID_JJ00 to its square's north and east edges, as
   distanceKm computes them */
const HALF_A_DEGREE_KM = 55.59746332227937
const ONE_DEGREE_KM = 111.19492664455873

describe('squaresWithin (characterization)', () => {
  describe('with a radius of 0', () => {
    it.each([
      { place: 'the middle of FN31', center: MID_FN31, touching: ['FN31'] },
      { place: 'the middle of AA00', center: MID_AA00, touching: ['AA00'] },
      { place: 'the middle of RR99', center: MID_RR99, touching: ['RR99'] },
      {
        place: 'a corner shared by four squares',
        center: A_SQUARE_CORNER,
        touching: ['FN30', 'FN31', 'FN40', 'FN41']
      },
      /* suspected bug: every square along the pole touches it, but
         floating point leaves a sliver of distance to all but the two at
         longitude 0 */
      {
        place: 'the north pole',
        center: THE_NORTH_POLE,
        touching: ['IR99', 'JR09']
      },
      {
        place: 'the south pole',
        center: THE_SOUTH_POLE,
        touching: ['IA90', 'JA00']
      },
      {
        place: 'the antimeridian at 180',
        center: ON_THE_ANTIMERIDIAN,
        touching: ['RI99', 'RJ90']
      },
      {
        place: 'the antimeridian at -180',
        center: ON_THE_ANTIMERIDIAN_WEST,
        touching: ['AI09', 'AJ00']
      }
    ])('returns $touching for $place', ({ center, touching }) => {
      const squares = squaresWithin(center, 0)

      expect(squares).toStrictEqual(touching)
    })

    it('returns no squares for a point off the globe', () => {
      const squares = squaresWithin(OFF_THE_GLOBE, 0)

      expect(squares).toStrictEqual([])
    })
  })

  describe('with a negative radius', () => {
    it('returns no squares', () => {
      const squares = squaresWithin(MID_FN31, -1)

      expect(squares).toStrictEqual([])
    })
  })

  describe('with a radius that is not a number', () => {
    it('returns no squares', () => {
      const squares = squaresWithin(MID_FN31, NaN)

      expect(squares).toStrictEqual([])
    })
  })

  describe('with a center that is not a number', () => {
    it('returns no squares', () => {
      const squares = squaresWithin(NO_LATITUDE, 1000)

      expect(squares).toStrictEqual([])
    })
  })

  describe('with a growing radius around the middle of FN31', () => {
    it.each([
      { radiusKm: 50, within: ['FN31'] },
      {
        radiusKm: 100,
        within: ['FN21', 'FN22', 'FN30', 'FN31', 'FN32', 'FN41', 'FN42']
      },
      {
        radiusKm: 200,
        within: [
          'FM29',
          'FN20',
          'FN21',
          'FN22',
          'FN23',
          'FM39',
          'FN30',
          'FN31',
          'FN32',
          'FN33',
          'FM49',
          'FN40',
          'FN41',
          'FN42',
          'FN43'
        ]
      }
    ])(
      'returns the squares within $radiusKm km, column by column',
      ({ radiusKm, within }) => {
        const squares = squaresWithin(MID_FN31, radiusKm)

        expect(squares).toStrictEqual(within)
      }
    )
  })

  describe('with a radius at the distance to an edge', () => {
    it.each([
      {
        edge: 'just short of the north edge',
        radiusKm: 55.5974633,
        within: ['JJ00']
      },
      {
        edge: 'exactly the north edge',
        radiusKm: HALF_A_DEGREE_KM,
        within: ['JI09', 'JJ00', 'JJ01']
      },
      {
        edge: 'exactly the east edge',
        radiusKm: ONE_DEGREE_KM,
        within: ['IJ90', 'JI09', 'JJ00', 'JJ01', 'JJ10']
      }
    ])('returns $within for $edge', ({ radiusKm, within }) => {
      const squares = squaresWithin(MID_JJ00, radiusKm)

      expect(squares).toStrictEqual(within)
    })
  })

  /* a known limit, noted in the source: the squares just across the
     antimeridian (AI, AJ) are left out */
  describe('with a circle that crosses the antimeridian', () => {
    it('returns the squares on its own side only', () => {
      const squares = squaresWithin(NEAR_THE_ANTIMERIDIAN, 200)

      expect(squares).toStrictEqual([
        'RI89',
        'RJ80',
        'RI98',
        'RI99',
        'RJ90',
        'RJ91'
      ])
    })
  })

  describe('with a radius that covers the globe', () => {
    it('returns every square', () => {
      const squares = squaresWithin(THE_ORIGIN, 20100)

      expect(squares).toHaveLength(32400)
    })
  })
})
