import { Coordinates } from '@domain/coordinates'
import type { Distance } from '@domain/distance'

import { distanceBetween } from './maidenhead'

const LETTER_A = 'A'.charCodeAt(0)

/* squares are 2° of longitude by 1° of latitude: 180 across, 180 down */
const SQUARES_ACROSS = 180
const SQUARES_DOWN = 180
const SQUARE_WIDTH = 2
const SQUARE_HEIGHT = 1

/* every 4-character square with any part inside the circle; the broker
   filters by square, so this is the rough cut, and distances from each
   receiver's own locator make the exact one */
export function squaresWithin(center: Coordinates, radius: Distance): string[] {
  const squares: string[] = []

  for (let column = 0; column < SQUARES_ACROSS; column++) {
    for (let row = 0; row < SQUARES_DOWN; row++) {
      const nearest = nearestPoint(center, column, row)
      if (distanceBetween(center, nearest).isAtMost(radius))
        squares.push(squareName(column, row))
    }
  }

  return squares
}

/* the point in the square closest to the center; good enough for circles
   that don't reach a pole or the antimeridian */
function nearestPoint(
  center: Coordinates,
  column: number,
  row: number
): Coordinates {
  const west = column * SQUARE_WIDTH - 180
  const south = row - 90 /* rows are 1° tall, so a row is a degree */

  return Coordinates.of(
    clamp(center.latitude, south, south + SQUARE_HEIGHT),
    clamp(center.longitude, west, west + SQUARE_WIDTH)
  )
}

function squareName(column: number, row: number): string {
  const fieldLetters = [column, row]
    .map(index => String.fromCharCode(LETTER_A + Math.floor(index / 10)))
    .join('')

  return `${fieldLetters}${column % 10}${row % 10}`
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high)
}
