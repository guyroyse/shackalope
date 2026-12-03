type PartCheck = (part: string) => boolean

const AFFIX = /^[A-Z0-9]{1,4}$/
const BASE_CALL = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{3,10}$/

const READINGS: PartCheck[][] = [
  [isBaseCall],
  [isAffix, isBaseCall],
  [isBaseCall, isAffix],
  [isAffix, isBaseCall, isAffix]
]

export class Callsign {
  #text: string

  private constructor(text: string) {
    this.#text = text
  }

  static parse(text: string): Callsign {
    const trimmed = text.trim()
    if (trimmed === '') throw new Error("a callsign can't be blank")

    const normalized = trimmed.toUpperCase()
    if (!looksLikeCallsign(normalized))
      throw new Error(`"${trimmed}" doesn't look like a callsign`)

    return new Callsign(normalized)
  }

  toString(): string {
    return this.#text
  }

  toJSON(): string {
    return this.#text
  }
}

function looksLikeCallsign(text: string): boolean {
  const parts = text.split('/')
  return READINGS.some(reading => fitsReading(parts, reading))
}

function fitsReading(parts: string[], reading: PartCheck[]): boolean {
  return (
    reading.length === parts.length &&
    reading.every((fits, index) => fits(parts[index]))
  )
}

function isAffix(part: string): boolean {
  return AFFIX.test(part)
}

function isBaseCall(part: string): boolean {
  return BASE_CALL.test(part)
}
