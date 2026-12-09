import type { GridSquare } from '@domain/grid-square'

import { Coordinates } from '@domain/coordinates'
import { Distance } from '@domain/distance'

const LETTER_A = 'A'.charCodeAt(0)
const EARTH_RADIUS_KM = 6371

/* a grid square's pairs alternate letters and digits, and each divides the
   one before: letters by 18 or 24, digits by 10 */
const DIVISIONS = [18, 10, 24, 10, 24]

/* the center of the grid square's area */
export function gridCenter(grid: GridSquare): Coordinates {
  return centerOf(grid.toString())
}

/* great-circle distance, by the haversine formula */
export function distanceBetween(from: Coordinates, to: Coordinates): Distance {
  const latitudeChange = radians(to.latitude - from.latitude)
  const longitudeChange = radians(to.longitude - from.longitude)

  const haversine =
    Math.sin(latitudeChange / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeChange / 2) ** 2

  return Distance.km(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine)))
}

function centerOf(locator: string): Coordinates {
  const upper = locator.toUpperCase()
  let longitude = -180
  let latitude = -90
  let width = 360
  let height = 180

  for (let pair = 0; pair * 2 < upper.length; pair++) {
    const division = DIVISIONS[pair]
    width /= division
    height /= division

    longitude += width * pairValue(upper[pair * 2])
    latitude += height * pairValue(upper[pair * 2 + 1])
  }

  return Coordinates.of(latitude + height / 2, longitude + width / 2)
}

function pairValue(character: string): number {
  const digit = Number(character)
  return Number.isNaN(digit) ? character.charCodeAt(0) - LETTER_A : digit
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180
}
