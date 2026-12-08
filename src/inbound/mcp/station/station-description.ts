import type { Station } from '@domain/station'

export function describeStation(station: Station): string {
  const { callsign, operatorName, qth, grid } = station
  const details = [operatorName, qth, grid && `grid ${grid}`].filter(Boolean)
  const name = `Station ${callsign}`
  return details.length ? `${name}: ${details.join(', ')}` : name
}
