export type CardImage = {
  name: string
  mimeType: string
}

export type ImageSource = { url: string } | { data: string }

export type CardImageBytes = {
  bytes: Buffer
  mimeType: string
}
