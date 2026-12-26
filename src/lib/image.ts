import { ApiError } from './api'

/** Resizes in the browser, so a phone photo of several megabytes is sent as a small WebP (JPEG where WebP is unavailable). */
export async function shrinkImage(file: File, max = 800, type = 'image/webp'): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new ApiError('UNSUPPORTED_FILE', 0, null) })
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height)); const c = document.createElement('canvas'); c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k)
  c.getContext('2d')?.drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close()
  const encode = (mime: string, quality: number) => new Promise<Blob | null>((r) => c.toBlob(r, mime, quality))
  for (const q of [0.8, 0.6, 0.4]) { const b = await encode(type, q); const out = b?.type === type ? b : await encode('image/jpeg', q); if (out && out.size <= 390_000) return out }
  throw new ApiError('PAYLOAD_TOO_LARGE', 0, null)
}
