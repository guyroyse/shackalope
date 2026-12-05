import { Callsign } from '@domain/callsign'

import { bandForFrequency } from './bands'
import type { Contact, ContactDetails } from './model'

const PHONE_MODES = ['SSB', 'USB', 'LSB', 'AM', 'FM']
const TONE_MODES = ['CW', 'RTTY']

export function buildContact(details: ContactDetails, now: Date): Contact {
  const timestamp = now.toISOString()
  const mode = details.mode.trim().toUpperCase()
  const frequency = details.frequency ?? null

  return {
    callsign: Callsign.parse(details.callsign).toString(),
    operatorName: details.operatorName ?? null,
    date: details.date ?? timestamp.slice(0, 10),
    time: details.time ?? timestamp.slice(11, 16),
    frequency,
    band: details.band ?? (frequency ? bandForFrequency(frequency) : null),
    mode,
    rst: details.rst ?? defaultReport(mode)
  }
}

function defaultReport(mode: string): string | null {
  if (PHONE_MODES.includes(mode)) return '59'
  if (TONE_MODES.includes(mode)) return '599'
  return null
}
