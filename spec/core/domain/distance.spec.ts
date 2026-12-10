import { describe, expect, it } from 'vitest'

import { Distance } from '@domain/distance'

const KILOMETERS_IN_A_MILE = 1.609344
const THE_APP_RADIUS_IN_MILES = 250
const THE_APP_RADIUS_IN_KILOMETERS = 402.336
const A_MILEAGE_THAT_DRIFTS = 12.7
const THE_DRIFTED_MILEAGE = 12.699999999999998
const A_HUGE_MILEAGE = 1e308
const A_MILEAGE_TOO_HUGE = 1.2e308

function kilometersErrorFor(rendered: string): Error {
  return distanceErrorFor('kilometers', rendered)
}

function milesErrorFor(rendered: string): Error {
  return distanceErrorFor('miles', rendered)
}

function distanceErrorFor(unit: string, rendered: string): Error {
  const rule = `a finite number of ${unit}, zero or more`
  return new Error(`a distance must be ${rule}, not ${rendered}`)
}

describe('Distance', () => {
  describe('km', () => {
    describe('with a finite number, zero or more', () => {
      it.each([
        { km: 0, why: 'zero' },
        { km: Number.MIN_VALUE, why: 'just above zero' },
        { km: 1, why: 'one kilometer' },
        { km: THE_APP_RADIUS_IN_KILOMETERS, why: 'a typical distance' },
        { km: Number.MAX_VALUE, why: 'the largest finite number' }
      ])('keeps $why ($km) as kilometers', ({ km }) => {
        const distance = Distance.km(km)

        expect(distance.km).toBe(km)
      })

      it.each([
        { km: 0, expected: 0 },
        { km: KILOMETERS_IN_A_MILE, expected: 1 },
        { km: THE_APP_RADIUS_IN_KILOMETERS, expected: THE_APP_RADIUS_IN_MILES }
      ])('reads $km km as $expected miles', ({ km, expected }) => {
        const distance = Distance.km(km)

        expect(distance.miles).toBe(expected)
      })

      it('returns a Distance', () => {
        const distance = Distance.km(THE_APP_RADIUS_IN_KILOMETERS)

        expect(distance).toBeInstanceOf(Distance)
      })
    })

    describe('with negative zero', () => {
      it('accepts it', () => {
        const make = () => Distance.km(-0)

        expect(make).not.toThrow()
      })
    })

    describe('with a negative number', () => {
      it.each([
        { km: -Number.MIN_VALUE, rendered: '-5e-324' },
        { km: -1, rendered: '-1' },
        { km: -THE_APP_RADIUS_IN_KILOMETERS, rendered: '-402.336' },
        { km: -Number.MAX_VALUE, rendered: '-1.7976931348623157e+308' }
      ])('throws for $rendered', ({ km, rendered }) => {
        const make = () => Distance.km(km)

        expect(make).toThrow(kilometersErrorFor(rendered))
      })
    })

    describe('with a number that is not finite', () => {
      it.each([
        { km: NaN, rendered: 'NaN' },
        { km: Infinity, rendered: 'Infinity' },
        { km: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ km, rendered }) => {
        const make = () => Distance.km(km)

        expect(make).toThrow(kilometersErrorFor(rendered))
      })
    })
  })

  describe('miles', () => {
    describe('with a finite number, zero or more', () => {
      it.each([
        { miles: 0, expected: 0 },
        { miles: 1, expected: KILOMETERS_IN_A_MILE },
        {
          miles: THE_APP_RADIUS_IN_MILES,
          expected: THE_APP_RADIUS_IN_KILOMETERS
        }
      ])('stores $miles miles as $expected km', ({ miles, expected }) => {
        const distance = Distance.miles(miles)

        expect(distance.km).toBe(expected)
      })

      it.each([
        { miles: 0, expected: 0 },
        { miles: 1, expected: 1 },
        { miles: THE_APP_RADIUS_IN_MILES, expected: THE_APP_RADIUS_IN_MILES },
        { miles: A_MILEAGE_THAT_DRIFTS, expected: THE_DRIFTED_MILEAGE }
      ])('reads $miles miles back as $expected', ({ miles, expected }) => {
        const distance = Distance.miles(miles)

        expect(distance.miles).toBe(expected)
      })

      it('returns a Distance', () => {
        const distance = Distance.miles(THE_APP_RADIUS_IN_MILES)

        expect(distance).toBeInstanceOf(Distance)
      })
    })

    describe('with negative zero', () => {
      it('accepts it', () => {
        const make = () => Distance.miles(-0)

        expect(make).not.toThrow()
      })
    })

    describe('with a negative number', () => {
      it.each([
        { miles: -Number.MIN_VALUE, rendered: '-5e-324' },
        { miles: -1, rendered: '-1' },
        { miles: -THE_APP_RADIUS_IN_MILES, rendered: '-250' },
        { miles: -Number.MAX_VALUE, rendered: '-1.7976931348623157e+308' }
      ])('throws for $rendered', ({ miles, rendered }) => {
        const make = () => Distance.miles(miles)

        expect(make).toThrow(milesErrorFor(rendered))
      })
    })

    describe('with a number that is not finite', () => {
      it.each([
        { miles: NaN, rendered: 'NaN' },
        { miles: Infinity, rendered: 'Infinity' },
        { miles: -Infinity, rendered: '-Infinity' }
      ])('throws for $rendered', ({ miles, rendered }) => {
        const make = () => Distance.miles(miles)

        expect(make).toThrow(milesErrorFor(rendered))
      })
    })

    describe('with a number whose kilometers are still finite', () => {
      it('accepts it', () => {
        const make = () => Distance.miles(A_HUGE_MILEAGE)

        expect(make).not.toThrow()
      })
    })

    describe('with a number whose kilometers are not finite', () => {
      it.each([
        { miles: A_MILEAGE_TOO_HUGE, rendered: '1.2e+308' },
        { miles: Number.MAX_VALUE, rendered: '1.7976931348623157e+308' }
      ])('throws for $rendered', ({ miles, rendered }) => {
        const make = () => Distance.miles(miles)

        expect(make).toThrow(milesErrorFor(rendered))
      })
    })
  })

  describe('isAtMost', () => {
    describe('with a longer distance', () => {
      it.each([
        { km: 0, other: Number.MIN_VALUE, why: 'just longer than zero' },
        { km: 1, other: 2, why: 'a kilometer longer' },
        {
          km: THE_APP_RADIUS_IN_KILOMETERS,
          other: Number.MAX_VALUE,
          why: 'the longest'
        }
      ])('returns true for $why', ({ km, other }) => {
        const distance = Distance.km(km)

        const atMost = distance.isAtMost(Distance.km(other))

        expect(atMost).toBe(true)
      })
    })

    describe('with an equal distance', () => {
      it.each([
        { km: 0, why: 'zero' },
        { km: 1, why: 'one kilometer' },
        { km: Number.MAX_VALUE, why: 'the largest finite number' }
      ])('returns true for $why', ({ km }) => {
        const distance = Distance.km(km)

        const atMost = distance.isAtMost(Distance.km(km))

        expect(atMost).toBe(true)
      })

      it('returns true for itself', () => {
        const distance = Distance.km(THE_APP_RADIUS_IN_KILOMETERS)

        const atMost = distance.isAtMost(distance)

        expect(atMost).toBe(true)
      })

      it('returns true for the same distance made in miles', () => {
        const distance = Distance.km(THE_APP_RADIUS_IN_KILOMETERS)

        const atMost = distance.isAtMost(
          Distance.miles(THE_APP_RADIUS_IN_MILES)
        )

        expect(atMost).toBe(true)
      })
    })

    describe('with a shorter distance', () => {
      it.each([
        { km: Number.MIN_VALUE, other: 0, why: 'zero, just shorter' },
        { km: 2, other: 1, why: 'a kilometer shorter' },
        {
          km: Number.MAX_VALUE,
          other: THE_APP_RADIUS_IN_KILOMETERS,
          why: 'a much shorter one'
        }
      ])('returns false for $why', ({ km, other }) => {
        const distance = Distance.km(km)

        const atMost = distance.isAtMost(Distance.km(other))

        expect(atMost).toBe(false)
      })

      it('returns false for a shorter distance made in miles', () => {
        const distance = Distance.km(THE_APP_RADIUS_IN_KILOMETERS)

        const atMost = distance.isAtMost(Distance.miles(1))

        expect(atMost).toBe(false)
      })
    })
  })

  describe('toJSON', () => {
    describe('with a distance made in kilometers', () => {
      it.each([
        { km: 0, expected: 0 },
        { km: KILOMETERS_IN_A_MILE, expected: 1 },
        { km: THE_APP_RADIUS_IN_KILOMETERS, expected: THE_APP_RADIUS_IN_MILES }
      ])('gives $km km as $expected miles', ({ km, expected }) => {
        const distance = Distance.km(km)

        const json = distance.toJSON()

        expect(json).toBe(expected)
      })
    })

    describe('with a distance made in miles', () => {
      it.each([
        { miles: 0, expected: 0 },
        { miles: 1, expected: 1 },
        { miles: THE_APP_RADIUS_IN_MILES, expected: THE_APP_RADIUS_IN_MILES },
        { miles: A_MILEAGE_THAT_DRIFTS, expected: THE_DRIFTED_MILEAGE }
      ])('gives $miles miles back as $expected', ({ miles, expected }) => {
        const distance = Distance.miles(miles)

        const json = distance.toJSON()

        expect(json).toBe(expected)
      })
    })

    describe('when an object holding it is stringified', () => {
      it('writes the distance as its miles', () => {
        const holder = { radius: Distance.miles(THE_APP_RADIUS_IN_MILES) }

        const json = JSON.stringify(holder)

        expect(json).toBe('{"radius":250}')
      })
    })
  })
})
