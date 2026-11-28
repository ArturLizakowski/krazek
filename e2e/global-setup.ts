import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** EAN-13 of a release present in the mock fixtures (Kali – V8T). */
export const FAKE_CAMERA_BARCODE = '5902898173314'

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

/** 95-module bit pattern of an EAN-13 code. */
export function ean13Modules(code: string): string {
  const digits = code.split('').map(Number)
  const first = digits[0]!
  const parity = PARITY[first]!
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? L : G)[digits[i]!]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[digits[i]!]
  return `${bits}101`
}

/**
 * Writes a Y4M video (the format Chromium's fake camera accepts) that shows a
 * black-on-white EAN-13 barcode in the middle of a 640x480 frame.
 */
export function writeBarcodeVideo(path: string, code: string) {
  const width = 640
  const height = 480
  const moduleWidth = 4
  const barHeight = 260
  const modules = ean13Modules(code)
  const barcodeWidth = modules.length * moduleWidth
  const left = Math.floor((width - barcodeWidth) / 2)
  const top = Math.floor((height - barHeight) / 2)

  const y = Buffer.alloc(width * height, 235)
  for (let row = top; row < top + barHeight; row++) {
    for (let m = 0; m < modules.length; m++) {
      if (modules[m] !== '1') continue
      const start = row * width + left + m * moduleWidth
      y.fill(16, start, start + moduleWidth)
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2), 128)
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F15:1 Ip A1:1 C420jpeg\n`)
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, chroma, chroma])
  const frames = Array.from({ length: 15 }, () => frame)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, Buffer.concat([header, ...frames]))
}

export default function globalSetup() {
  const target = fileURLToPath(new URL('./.fixtures/barcode.y4m', import.meta.url))
  writeBarcodeVideo(target, FAKE_CAMERA_BARCODE)
}
