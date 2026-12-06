import type { Band } from './band'
import type { StationJSON } from './station'

export type Contact = {
  callsign: string
  operatorName: string | null
  date: string
  time: string
  frequency: number | null
  band: Band | null
  mode: string
  rst: string | null
}

export type ContactDetails = {
  callsign: string
  operatorName?: string
  date?: string
  time?: string
  frequency?: number
  band?: Band
  mode: string
  rst?: string
}

export type QSL_Card = {
  station: StationJSON
  contact: Contact
  remarks: string | null
  image: { name: string; uri: string } | null
}
