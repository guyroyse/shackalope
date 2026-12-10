const KILOMETERS_IN_A_MILE = 1.609344

export class Distance {
  #km: number

  private constructor(km: number) {
    this.#km = km
  }

  static km(km: number): Distance {
    if (!isValid(km)) throw invalidDistance('kilometers', km)
    return new Distance(km)
  }

  static miles(miles: number): Distance {
    const km = miles * KILOMETERS_IN_A_MILE
    if (!isValid(km)) throw invalidDistance('miles', miles)
    return new Distance(km)
  }

  get km(): number {
    return this.#km
  }

  get miles(): number {
    return this.#km / KILOMETERS_IN_A_MILE
  }

  isAtMost(other: Distance): boolean {
    return this.#km <= other.#km
  }

  toJSON(): number {
    return this.miles
  }
}

function isValid(km: number): boolean {
  return Number.isFinite(km) && km >= 0
}

function invalidDistance(unit: string, value: number): Error {
  const rule = `a finite number of ${unit}, zero or more`
  return new Error(`a distance must be ${rule}, not ${value}`)
}
