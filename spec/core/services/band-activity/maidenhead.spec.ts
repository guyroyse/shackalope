import { describe, expect, it } from 'vitest'

import { Coordinates } from '@domain/coordinates'
import { GridSquare } from '@domain/grid-square'
import {
  distanceBetween,
  gridCenter,
  locatorCenter
} from '@services/band-activity/maidenhead'

/* decimal places for toBeCloseTo, where the result is a fraction that
   binary floating point can't hold exactly */
const DEGREE_PRECISION = 9
const KM_PRECISION = 6

const THE_ORIGIN = Coordinates.of(0, 0)
const ONE_DEGREE_EAST = Coordinates.of(0, 1)
const ONE_DEGREE_NORTH = Coordinates.of(1, 0)
const THE_ANTIPODE = Coordinates.of(0, 180)
const THE_NORTH_POLE = Coordinates.of(90, 0)
const THE_SOUTH_POLE = Coordinates.of(-90, 0)
const HARTFORD = Coordinates.of(41.7, -72.7)
const LONDON = Coordinates.of(51.5, -0.1)
const SYDNEY = Coordinates.of(-33.9, 151.2)
const NEW_YORK = Coordinates.of(40.7, -74)
const WEST_OF_THE_ANTIMERIDIAN = Coordinates.of(0, 170)
const EAST_OF_THE_ANTIMERIDIAN = Coordinates.of(0, -170)
const SIXTY_NORTH = Coordinates.of(60, 0)
const SIXTY_NORTH_TEN_EAST = Coordinates.of(60, 10)

describe('gridCenter', () => {
  describe('with a 4-character square', () => {
    it.each([
      { grid: 'AA00', center: { latitude: -89.5, longitude: -179 } },
      { grid: 'RR99', center: { latitude: 89.5, longitude: 179 } },
      { grid: 'FN31', center: { latitude: 41.5, longitude: -73 } },
      { grid: 'fn31', center: { latitude: 41.5, longitude: -73 } }
    ])('returns the exact center of $grid', ({ grid, center }) => {
      const coordinates = gridCenter(GridSquare.parse(grid))

      expect(coordinates.latitude).toBe(center.latitude)
      expect(coordinates.longitude).toBe(center.longitude)
    })
  })

  describe('with a 6-character subsquare', () => {
    it.each([
      {
        grid: 'FN31pr',
        center: { latitude: 41.72916666666667, longitude: -72.70833333333333 }
      },
      {
        grid: 'fn31PR',
        center: { latitude: 41.72916666666667, longitude: -72.70833333333333 }
      },
      {
        grid: 'AA00aa',
        center: { latitude: -89.97916666666667, longitude: -179.95833333333334 }
      },
      {
        grid: 'RR99xx',
        center: { latitude: 89.97916666666666, longitude: 179.95833333333331 }
      }
    ])('returns the center of $grid', ({ grid, center }) => {
      const coordinates = gridCenter(GridSquare.parse(grid))

      expect(coordinates.latitude).toBeCloseTo(
        center.latitude,
        DEGREE_PRECISION
      )
      expect(coordinates.longitude).toBeCloseTo(
        center.longitude,
        DEGREE_PRECISION
      )
    })
  })

  describe('with any grid square', () => {
    it.each([{ grid: 'FN31' }, { grid: 'FN31pr' }])(
      'returns Coordinates for $grid',
      ({ grid }) => {
        const coordinates = gridCenter(GridSquare.parse(grid))

        expect(coordinates).toBeInstanceOf(Coordinates)
      }
    )
  })
})

describe('locatorCenter', () => {
  describe('with a 2-character field', () => {
    it.each([
      { locator: 'AA', center: { latitude: -85, longitude: -170 } },
      { locator: 'RR', center: { latitude: 85, longitude: 170 } },
      { locator: 'FN', center: { latitude: 45, longitude: -70 } },
      { locator: 'fn', center: { latitude: 45, longitude: -70 } }
    ])('returns the exact center of $locator', ({ locator, center }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates?.latitude).toBe(center.latitude)
      expect(coordinates?.longitude).toBe(center.longitude)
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

      expect(coordinates?.latitude).toBe(center.latitude)
      expect(coordinates?.longitude).toBe(center.longitude)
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

  describe('with a locator of any length', () => {
    it.each([
      { locator: 'FN' },
      { locator: 'FN31' },
      { locator: 'FN31pr' },
      { locator: 'FN31pr45' },
      { locator: 'FN31pr45ab' }
    ])('returns Coordinates for $locator', ({ locator }) => {
      const coordinates = locatorCenter(locator)

      expect(coordinates).toBeInstanceOf(Coordinates)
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

describe('distanceBetween', () => {
  describe('between a point and itself', () => {
    it.each([
      { name: 'the origin', point: THE_ORIGIN },
      { name: 'Hartford', point: HARTFORD }
    ])('returns a distance of exactly 0 km for $name', ({ point }) => {
      const distance = distanceBetween(point, point)

      expect(distance.km).toBe(0)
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
    ])('returns a distance of $km km from $route', ({ from, to, km }) => {
      const distance = distanceBetween(from, to)

      expect(distance.km).toBeCloseTo(km, KM_PRECISION)
    })
  })
})
