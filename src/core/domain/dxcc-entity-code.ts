export class DXCC_EntityCode {
  #number: number

  private constructor(number: number) {
    this.#number = number
  }

  static parse(value: unknown): DXCC_EntityCode {
    if (typeof value !== 'number') {
      const given = describeValue(value)
      throw new Error(`a DXCC entity code must be a number, not ${given}`)
    }

    if (!isWholeNumber(value)) {
      const rule = 'a whole number, zero or more'
      throw new Error(`a DXCC entity code must be ${rule}, not ${value}`)
    }

    /* Math.abs turns -0 into 0 */
    return new DXCC_EntityCode(Math.abs(value))
  }

  get number(): number {
    return this.#number
  }

  toString(): string {
    return String(this.#number)
  }

  toJSON(): number {
    return this.#number
  }
}

function describeValue(value: unknown): string {
  if (Array.isArray(value)) return 'an array'
  if (typeof value === 'object' && value !== null) return 'an object'
  return String(value)
}

function isWholeNumber(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0
}
