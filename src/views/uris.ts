/* every URI this server serves, in one place; safe to import from views */

export const BAND_CONDITIONS_URI = 'band-conditions://current'
export const BAND_ACTIVITY_URI = 'band-activity://current'
export const STATION_URI = 'station://current'

export const SOLAR_IMAGE_PREFIX = 'solar-image://'
export const SOLAR_IMAGE_TEMPLATE = `${SOLAR_IMAGE_PREFIX}sdo/{id}`

const QSL_IMAGE_PREFIX = 'qsl-image://'
export const QSL_IMAGE_TEMPLATE = `${QSL_IMAGE_PREFIX}{name}`

export const BAND_CONDITIONS_VIEW_URI =
  'ui://band-conditions/band-conditions.html'
export const BAND_ACTIVITY_VIEW_URI = 'ui://band-activity/band-activity.html'
export const QSL_CARD_VIEW_URI = 'ui://qsl-card/qsl-card.html'
export const PROPAGATION_VIEW_URI = 'ui://propagation/propagation.html'

export function solarImageURI(id: string): string {
  return `${SOLAR_IMAGE_PREFIX}sdo/${id}`
}

export function qslImageURI(name: string): string {
  return `${QSL_IMAGE_PREFIX}${name}`
}
