const UNITS = ['Hz', 'kHz', 'MHz', 'GHz'] as const
const DIGITS_PER_UNIT = 3
const FREQUENCY = /^([0-9]+)(?:\.([0-9]+))? (Hz|kHz|MHz|GHz)$/
const ZEROS = /^0*$/
const TRAILING_ZEROS = /0+$/

export type FrequencyUnit = (typeof UNITS)[number]

export class Frequency {
  #hertz: number

  private constructor(hertz: number) {
    this.#hertz = hertz
  }

  static hertz(hertz: number): Frequency {
    if (!isWholePositive(hertz))
      throw new Error(
        `a frequency must be a whole, positive number of hertz, not ${hertz}`
      )

    return new Frequency(hertz)
  }

  static parse(text: string): Frequency {
    const trimmed = text.trim()
    if (trimmed === '') throw new Error("a frequency can't be blank")

    const match = FREQUENCY.exec(trimmed)
    if (!match) throw new Error(`"${trimmed}" doesn't look like a frequency`)

    const [, whole, fraction = '', unit] = match
    const hertz = toHertz(whole, fraction, unit as FrequencyUnit)
    if (!isWholePositive(hertz))
      throw new Error(`"${trimmed}" isn't a whole, positive number of hertz`)

    return new Frequency(hertz)
  }

  get hertz(): number {
    return this.#hertz
  }

  toString(): string {
    return this.format(largestUnitFor(this.#hertz))
  }

  format(unit: FrequencyUnit): string {
    const places = exponentOf(unit)
    const digits = String(this.#hertz).padStart(places + 1, '0')
    const point = digits.length - places
    const whole = digits.slice(0, point)
    const fraction = digits.slice(point).replace(TRAILING_ZEROS, '')
    return fraction ? `${whole}.${fraction} ${unit}` : `${whole} ${unit}`
  }

  toJSON(): number {
    return this.#hertz
  }
}

function isWholePositive(hertz: number): boolean {
  return Number.isSafeInteger(hertz) && hertz > 0
}

function toHertz(whole: string, fraction: string, unit: FrequencyUnit): number {
  const places = exponentOf(unit)
  const beyondHertz = fraction.slice(places)
  if (!ZEROS.test(beyondHertz)) return NaN

  return Number(`${whole}${fraction.slice(0, places).padEnd(places, '0')}`)
}

function largestUnitFor(hertz: number): FrequencyUnit {
  const placesAbove = String(hertz).length - 1
  const index = Math.floor(placesAbove / DIGITS_PER_UNIT)
  return UNITS[Math.min(index, UNITS.length - 1)]
}

function exponentOf(unit: FrequencyUnit): number {
  return UNITS.indexOf(unit) * DIGITS_PER_UNIT
}
