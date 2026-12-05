import type { BandActivityMonitoring } from './band-activity/band-activity-service'
import type { BandConditionsReporting } from './band-conditions/band-conditions-service'
import type { CardImageManagement } from './qsl-card/card-image-service'
import type { SolarImageLibrary } from './solar-images/solar-image-service'
import type { StationManagement } from './station/station-service'

/* the driving ports the core offers, which the inbound side calls */
export type Services = {
  station: StationManagement
  cardImages: CardImageManagement
  bandActivity: BandActivityMonitoring
  bandConditions: BandConditionsReporting
  solarImages: SolarImageLibrary
}
