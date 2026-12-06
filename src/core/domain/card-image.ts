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
