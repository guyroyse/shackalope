import { describe, expect, it } from 'vitest'

import { Coordinates } from '@domain/coordinates'

const A_LATITUDE = 41.5
const A_LONGITUDE = -72.25

function latitudeErrorFor(rendered: string): Error {
  return new Error(`latitude must be between -90 and 90, not ${rendered}`)
}

function longitudeErrorFor(rendered: string): Error {
  return new Error(`longitude must be between -180 and 180, not ${rendered}`)
}

describe('Coordinates', () => {
  describe('of', () => {
    describe('with a latitude from -90 to 90', () => {
      it.each([
        { latitude: -90, why: 'the southern limit' },
        { latitude: -89.999999, why: 'just inside the southern limit' },
        { latitude: 0, why: 'the equator' },
        { latitude: A_LATITUDE, why: 'a typical latitude' },
        { latitude: 89.999999, why: 'just inside the northern limit' },
        { latitude: 90, why: 'the northern limit' }
      ])('keeps $why ($latitude)', ({ latitude }) => {
        const coordinates = Coordinates.of(latitude, A_LONGITUDE)

        expect(coordinates.latitude).toBe(latitude)
      })
    })

    describe('with a longitude from -180 to 180', () => {
      it.each([
        { longitude: -180, why: 'the western limit' },
        { longitude: -179.999999, why: 'just inside the western limit' },
        { longitude: -91, why: 'a value beyond the latitude range' },
        { longitude: 0, why: 'the prime meridian' },
        { longitude: A_LONGITUDE, why: 'a typical longitude' },
        { longitude: 91, why: 'another value beyond the latitude range' },
        { longitude: 179.999999, why: 'just inside the eastern limit' },
        { longitude: 180, why: 'the eastern limit' }
      ])('keeps $why ($longitude)', ({ longitude }) => {
        const coordinates = Coordinates.of(A_LATITUDE, longitude)

        expect(coordinates.longitude).toBe(longitude)
      })
    })

    describe('with a latitude outside -90 to 90', () => {
      it.each([
        { latitude: -90.000001, rendered: '-90.000001' },
        { latitude: 90.000001, rendered: '90.000001' },
        { latitude: -91, rendered: '-91' },
        { latitude: 91, rendered: '91' },
        { latitude: -180, rendered: '-180' },
        { latitude: 180, rendered: '180' },
        { latitude: 1e21, rendered: '1e+21' }
      ])('throws for $rendered', ({ latitude, rendered }) => {
        const of = () => Coordinates.of(latitude, A_LONGITUDE)

        expect(of).toThrow(latitudeErrorFor(rendered))
      })
    })

    describe('with a latitude that is not finite', () => {
      it.each([
        { latitude: NaN, rendered: 'NaN' },
        { latitude: Infinity, rendered: 'Infinity' },
        { latitude: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ latitude, rendered }) => {
        const of = () => Coordinates.of(latitude, A_LONGITUDE)

        expect(of).toThrow(latitudeErrorFor(rendered))
      })
    })

    describe('with a longitude outside -180 to 180', () => {
      it.each([
        { longitude: -180.000001, rendered: '-180.000001' },
        { longitude: 180.000001, rendered: '180.000001' },
        { longitude: -180.5, rendered: '-180.5' },
        { longitude: -181, rendered: '-181' },
        { longitude: 181, rendered: '181' },
        { longitude: 360, rendered: '360' },
        { longitude: -1e21, rendered: '-1e+21' }
      ])('throws for $rendered', ({ longitude, rendered }) => {
        const of = () => Coordinates.of(A_LATITUDE, longitude)

        expect(of).toThrow(longitudeErrorFor(rendered))
      })
    })

    describe('with a longitude that is not finite', () => {
      it.each([
        { longitude: NaN, rendered: 'NaN' },
        { longitude: Infinity, rendered: 'Infinity' },
        { longitude: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ longitude, rendered }) => {
        const of = () => Coordinates.of(A_LATITUDE, longitude)

        expect(of).toThrow(longitudeErrorFor(rendered))
      })
    })

    describe('with both a latitude and a longitude that are invalid', () => {
      it.each([
        { latitude: 91, longitude: 181, rendered: '91' },
        { latitude: -91, longitude: -181, rendered: '-91' },
        { latitude: NaN, longitude: NaN, rendered: 'NaN' },
        { latitude: Infinity, longitude: 181, rendered: 'Infinity' }
      ])(
        'throws the latitude error for $latitude and $longitude',
        ({ latitude, longitude, rendered }) => {
          const of = () => Coordinates.of(latitude, longitude)

          expect(of).toThrow(latitudeErrorFor(rendered))
        }
      )
    })
  })

  describe('latitude', () => {
    it('returns the latitude it was given', () => {
      const coordinates = Coordinates.of(A_LATITUDE, A_LONGITUDE)

      expect(coordinates.latitude).toBe(A_LATITUDE)
    })

    it.each([
      { latitude: 41.123456789012345, why: 'full precision' },
      { latitude: 5e-324, why: 'the smallest positive number' },
      { latitude: -0, why: 'negative zero' }
    ])('keeps $why without rounding', ({ latitude }) => {
      const coordinates = Coordinates.of(latitude, A_LONGITUDE)

      expect(coordinates.latitude).toBe(latitude)
    })
  })

  describe('longitude', () => {
    it('returns the longitude it was given', () => {
      const coordinates = Coordinates.of(A_LATITUDE, A_LONGITUDE)

      expect(coordinates.longitude).toBe(A_LONGITUDE)
    })

    it.each([
      { longitude: -72.123456789012345, why: 'full precision' },
      { longitude: -5e-324, why: 'the smallest negative number' },
      { longitude: -0, why: 'negative zero' }
    ])('keeps $why without rounding', ({ longitude }) => {
      const coordinates = Coordinates.of(A_LATITUDE, longitude)

      expect(coordinates.longitude).toBe(longitude)
    })
  })

  describe('toJSON', () => {
    it('returns a plain object with the latitude and longitude', () => {
      const coordinates = Coordinates.of(A_LATITUDE, A_LONGITUDE)

      const json = coordinates.toJSON()

      expect(json).toStrictEqual({
        latitude: A_LATITUDE,
        longitude: A_LONGITUDE
      })
    })

    it('serializes as a JSON object', () => {
      const coordinates = Coordinates.of(A_LATITUDE, A_LONGITUDE)

      const json = JSON.stringify(coordinates)

      expect(json).toBe('{"latitude":41.5,"longitude":-72.25}')
    })

    it('serializes as a JSON object when nested', () => {
      const coordinates = Coordinates.of(A_LATITUDE, A_LONGITUDE)

      const json = JSON.stringify({ coordinates })

      expect(json).toBe('{"coordinates":{"latitude":41.5,"longitude":-72.25}}')
    })
  })
})
