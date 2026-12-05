import { describe, expect, it } from 'vitest'

import { distanceKm, locatorCenter } from '@services/band-activity/maidenhead'

import type { Coordinates } from '@services/band-activity/maidenhead'

/* decimal places for toBeCloseTo, where the result is a fraction that
   binary floating point can't hold exactly */
const DEGREE_PRECISION = 9
const KM_PRECISION = 6

const THE_ORIGIN: Coordinates = { latitude: 0, longitude: 0 }
const ONE_DEGREE_EAST: Coordinates = { latitude: 0, longitude: 1 }
const ONE_DEGREE_NORTH: Coordinates = { latitude: 1, longitude: 0 }
const THE_ANTIPODE: Coordinates = { latitude: 0, longitude: 180 }
const THE_NORTH_POLE: Coordinates = { latitude: 90, longitude: 0 }
const THE_SOUTH_POLE: Coordinates = { latitude: -90, longitude: 0 }
const HARTFORD: Coordinates = { latitude: 41.7, longitude: -72.7 }
const LONDON: Coordinates = { latitude: 51.5, longitude: -0.1 }
const SYDNEY: Coordinates = { latitude: -33.9, longitude: 151.2 }
const NEW_YORK: Coordinates = { latitude: 40.7, longitude: -74 }
const WEST_OF_THE_ANTIMERIDIAN: Coordinates = { latitude: 0, longitude: 170 }
const EAST_OF_THE_ANTIMERIDIAN: Coordinates = { latitude: 0, longitude: -170 }
const SIXTY_NORTH: Coordinates = { latitude: 60, longitude: 0 }
const SIXTY_NORTH_TEN_EAST: Coordinates = { latitude: 60, longitude: 10 }

describe('locatorCenter (characterization)', () => {
  describe('with a 2-character field', () => {
    it.each([
      { locator: 'AA', center: { latitude: -85, longitude: -170 } },
      { locator: 'RR', center: { latitude: 85, longitude: 170 } },
      { locator: 'FN', center: { latitude: 45, longitude: -70 } },
      { locator: 'fn', center: { latitude: 45, longitude: -70 } }
    ])('returns the exact center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates).toStrictEqual(center)
    })
  })

  describe('with a 4-character square', () => {
    it.each([
      { locator: 'AA00', center: { latitude: -89.5, longitude: -179 } },
      { locator: 'RR99', center: { latitude: 89.5, longitude: 179 } },
      { locator: 'FN31', center: { latitude: 41.5, longitude: -73 } },
      { locator: 'fn31', center: { latitude: 41.5, longitude: -73 } }
    ])('returns the exact center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates).toStrictEqual(center)
    })
  })

  describe('with a 6-character subsquare', () => {
    it.each([
      {
        locator: 'FN31pr',
        center: { latitude: 41.72916666666667, longitude: -72.70833333333333 }
      },
      {
        locator: 'FN31PR',
        center: { latitude: 41.72916666666667, longitude: -72.70833333333333 }
      },
      {
        locator: 'fn31pr',
        center: { latitude: 41.72916666666667, longitude: -72.70833333333333 }
      },
      {
        locator: 'AA00aa',
        center: { latitude: -89.97916666666667, longitude: -179.95833333333334 }
      },
      {
        locator: 'RR99xx',
        center: { latitude: 89.97916666666666, longitude: 179.95833333333331 }
      }
    ])('returns the center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates?.latitude).toBeCloseTo(
        center.latitude,
        DEGREE_PRECISION
      )
      expect(coordinates?.longitude).toBeCloseTo(
        center.longitude,
        DEGREE_PRECISION
      )
    })
  })

  describe('with an 8-character extended square', () => {
    it.each([
      {
        locator: 'FN31pr00',
        center: { latitude: 41.71041666666667, longitude: -72.74583333333334 }
      },
      {
        locator: 'FN31pr99',
        center: { latitude: 41.74791666666667, longitude: -72.67083333333333 }
      },
      {
        locator: 'FN31pr45',
        center: { latitude: 41.73125, longitude: -72.7125 }
      }
    ])('returns the center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates?.latitude).toBeCloseTo(
        center.latitude,
        DEGREE_PRECISION
      )
      expect(coordinates?.longitude).toBeCloseTo(
        center.longitude,
        DEGREE_PRECISION
      )
    })
  })

  describe('with a 10-character locator', () => {
    it.each([
      {
        locator: 'FN31pr45ab',
        center: { latitude: 41.729427083333334, longitude: -72.71649305555556 }
      },
      {
        locator: 'FN31pr45XX',
        center: { latitude: 41.73324652777778, longitude: -72.70850694444445 }
      },
      {
        locator: 'AA00aa00aa',
        center: { latitude: -89.99991319444445, longitude: -179.9998263888889 }
      },
      {
        locator: 'RR99xx99xx',
        center: { latitude: 89.99991319444443, longitude: 179.99982638888886 }
      },
      {
        locator: 'JJ55mm55mm',
        center: { latitude: 5.523003472222221, longitude: 11.046006944444443 }
      }
    ])('returns the center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates?.latitude).toBeCloseTo(
        center.latitude,
        DEGREE_PRECISION
      )
      expect(coordinates?.longitude).toBeCloseTo(
        center.longitude,
        DEGREE_PRECISION
      )
    })
  })

  describe('with something that is not a locator', () => {
    it.each([
      { locator: '' },
      { locator: 'F' },
      { locator: 'FN3' },
      { locator: 'FN31p' },
      { locator: 'FN31pr4' },
      { locator: 'FN31pr45a' },
      { locator: 'FN31pr45abc' },
      { locator: 'FN31pr45ab00' },
      { locator: 'S00' },
      { locator: 'FS31' },
      { locator: 'AY' },
      { locator: 'FN31yy' },
      { locator: 'FNAB' },
      { locator: 'FN31p1' },
      { locator: '12AB' },
      { locator: ' FN31' },
      { locator: 'FN31 ' },
      { locator: 'FN 31' },
      { locator: 'FN31\n' }
    ])('returns null for $locator', ({ locator }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates).toBeNull()
    })
  })
})

describe('distanceKm (characterization)', () => {
  describe('between a point and itself', () => {
    it.each([
      { name: 'the origin', point: THE_ORIGIN },
      { name: 'Hartford', point: HARTFORD }
    ])('returns exactly 0 for $name', ({ point }) => {
      const distance = distanceKm(point, point)

      expect(distance).toBe(0)
    })
  })

  describe('between two different points', () => {
    it.each([
      {
        from: THE_ORIGIN,
        to: ONE_DEGREE_EAST,
        route: 'the origin to one degree east',
        km: 111.19492664455873
      },
      {
        from: THE_ORIGIN,
        to: ONE_DEGREE_NORTH,
        route: 'the origin to one degree north',
        km: 111.19492664455873
      },
      {
        from: THE_ORIGIN,
        to: THE_ANTIPODE,
        route: 'the origin to its antipode',
        km: 20015.086796020572
      },
      {
        from: THE_NORTH_POLE,
        to: THE_SOUTH_POLE,
        route: 'the north pole to the south pole',
        km: 20015.086796020572
      },
      {
        from: HARTFORD,
        to: LONDON,
        route: 'Hartford to London',
        km: 5418.540549191779
      },
      {
        from: LONDON,
        to: HARTFORD,
        route: 'London to Hartford',
        km: 5418.540549191779
      },
      {
        from: SYDNEY,
        to: NEW_YORK,
        route: 'Sydney to New York',
        km: 15991.374131711947
      },
      {
        from: SIXTY_NORTH,
        to: SIXTY_NORTH_TEN_EAST,
        route: '60° north to 10° east of it',
        km: 555.445132971842
      },
      {
        from: WEST_OF_THE_ANTIMERIDIAN,
        to: EAST_OF_THE_ANTIMERIDIAN,
        route: '170° east to 170° west, across the antimeridian',
        km: 2223.898532891174
      }
    ])('returns $km km from $route', ({ from, to, km }) => {
      const distance = distanceKm(from, to)

      expect(distance).toBeCloseTo(km, KM_PRECISION)
    })
  })
})
