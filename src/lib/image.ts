export const MAX_COVER_DIMENSION = 1024

/** Scale (w, h) to fit inside a max×max box, never upscaling. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 }
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export class ImageDecodeError extends Error {
  constructor() {
    super('The image could not be decoded')
    this.name = 'ImageDecodeError'
  }
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Applies the EXIF orientation where supported, so portrait photos stay upright.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Fall back to <img> (older Safari rejects some options).
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new ImageDecodeError()
  }
}

/**
 * Downscale a photo so the longer side is at most `maxDimension` and re-encode it as JPEG.
 * Re-encoding also strips EXIF metadata (e.g. GPS location) before upload.
 */
export async function compressImage(
  file: Blob,
  { maxDimension = MAX_COVER_DIMENSION, quality = 0.82 }: { maxDimension?: number; quality?: number } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const decoded = await decode(file)
  try {
    const { width, height } = fitWithin(decoded.width, decoded.height, maxDimension)
    if (!width || !height) throw new ImageDecodeError()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new ImageDecodeError()
    context.fillStyle = '#ffffff' // JPEG has no alpha: flatten transparent PNGs on white
    context.fillRect(0, 0, width, height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(decoded.source, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new ImageDecodeError()
    return { blob, width, height }
  } finally {
    decoded.close()
  }
}
