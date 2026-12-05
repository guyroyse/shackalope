import type { StationJSON } from '@domain/station'

export type Contact = {
  callsign: string
  operatorName: string | null
  date: string
  time: string
  frequency: number | null
  band: string | null
  mode: string
  rst: string | null
}

export type ContactDetails = {
  callsign: string
  operatorName?: string
  date?: string
  time?: string
  frequency?: number
  band?: string
  mode: string
  rst?: string
}

export type QSL_Card = {
  station: StationJSON
  contact: Contact
  remarks: string | null
  image: { name: string; uri: string } | null
}

export type CardImage = {
  name: string
  mimeType: string
}

export type ImageSource = { url: string } | { data: string }

export type StoredCardImage = {
  name: string
  file: string
  mimeType: string
}
