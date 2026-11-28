/**
 * Barcode detection: the native BarcodeDetector where it supports retail formats
 * (Chrome on Android/macOS), otherwise the zxing-wasm ponyfill (Safari/iOS, Firefox, Linux).
 */

export const RETAIL_FORMATS = ['ean_13', 'upc_a', 'ean_8', 'upc_e'] as const

export interface DetectedBarcode {
  rawValue: string
  format: string
}

export interface Detector {
  readonly kind: 'native' | 'wasm'
  detect(source: ImageData): Promise<DetectedBarcode[]>
}

interface NativeBarcodeDetectorCtor {
  new (options: { formats: string[] }): { detect(source: ImageBitmapSource): Promise<DetectedBarcode[]> }
  getSupportedFormats(): Promise<string[]>
}

async function nativeDetector(): Promise<Detector | null> {
  const Ctor = (globalThis as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector
  if (!Ctor?.getSupportedFormats) return null
  try {
    const supported = await Ctor.getSupportedFormats()
    const formats = RETAIL_FORMATS.filter((f) => supported.includes(f))
    if (!formats.includes('ean_13')) return null
    const detector = new Ctor({ formats: [...formats] })
    return { kind: 'native', detect: (source) => detector.detect(source) }
  } catch {
    return null
  }
}

async function wasmDetector(): Promise<Detector> {
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  // Serve the WASM binary from our own origin (precached by the service worker) instead of a CDN.
  await prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
    fireImmediately: true,
  })
  const detector = new BarcodeDetector({ formats: [...RETAIL_FORMATS] })
  return { kind: 'wasm', detect: (source) => detector.detect(source) }
}

let pending: Promise<Detector> | null = null

/** Creates (once) the best available detector. */
export function getDetector(): Promise<Detector> {
  pending ??= (async () => (await nativeDetector()) ?? (await wasmDetector()))().catch((error: unknown) => {
    pending = null
    throw error
  })
  return pending
}
