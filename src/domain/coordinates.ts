export class Coordinates {
  #latitude: number
  #longitude: number

  private constructor(latitude: number, longitude: number) {
    this.#latitude = latitude
    this.#longitude = longitude
  }

  static of(latitude: number, longitude: number): Coordinates {
    if (!isWithin(latitude, 90))
      throw new Error(`latitude must be between -90 and 90, not ${latitude}`)

    if (!isWithin(longitude, 180))
      throw new Error(
        `longitude must be between -180 and 180, not ${longitude}`
      )

    return new Coordinates(latitude, longitude)
  }

  get latitude(): number {
    return this.#latitude
  }

  get longitude(): number {
    return this.#longitude
  }

  toJSON(): { latitude: number; longitude: number } {
    return { latitude: this.#latitude, longitude: this.#longitude }
  }
}

function isWithin(value: number, limit: number): boolean {
  return Math.abs(value) <= limit
}
