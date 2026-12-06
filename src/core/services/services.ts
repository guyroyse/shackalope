import type { BandActivityMonitoringPort } from './band-activity/band-activity-service'
import type { BandConditionsReportingPort } from './band-conditions/band-conditions-service'
import type { CardImageManagementPort } from './qsl-card/card-image-service'
import type { SolarImageLibraryPort } from './solar-images/solar-image-service'
import type { StationManagementPort } from './station/station-service'

export type Services = {
  station: StationManagementPort
  cardImages: CardImageManagementPort
  bandActivity: BandActivityMonitoringPort
  bandConditions: BandConditionsReportingPort
  solarImages: SolarImageLibraryPort
}
