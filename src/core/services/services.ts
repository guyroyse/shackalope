import type { BandActivityService } from './band-activity/band-activity-service'
import type { BandConditionsService } from './band-conditions/band-conditions-service'
import type { CardImageService } from './qsl-card/card-image-service'
import type { SolarImageService } from './solar-images/solar-image-service'
import type { StationManagement } from './station/station-service'

/* the services the core offers, which the inbound side calls */
export type Services = {
  station: StationManagement
  cardImages: CardImageService
  bandActivity: BandActivityService
  bandConditions: BandConditionsService
  solarImages: SolarImageService
}
