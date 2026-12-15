import jsQR from 'jsqr'
import type { DecodedMarker } from '../utils/marker-tracker'

const MAX_CODES = 8

// Only erase the detected symbol. Large padding can wipe out adjacent markers.
function mask(data: Uint8ClampedArray, width: number, height: number, l: DecodedMarker['location']) {
  const corners = [l.topLeftCorner, l.topRightCorner, l.bottomLeftCorner, l.bottomRightCorner]
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y)
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2)
  const x1 = Math.min(width, Math.ceil(Math.max(...xs)) + 2)
  const y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2)
  const y1 = Math.min(height, Math.ceil(Math.max(...ys)) + 2)
  for (let y = y0; y < y1; y++) data.fill(255, (y*width+x0)*4, (y*width+x1)*4)
}

type Frame = { type: 'decode'; id: number; data: Uint8ClampedArray; width: number; height: number }

// Two similarly sized symbols can confuse jsQR's finder-pattern selection.
// On a miss, periodically isolate the two halves along the longer axis.
function decodeRegion(frame: Frame, codes: DecodedMarker[], x0: number, y0: number, w: number, h: number) {
  const fullFrame = w === frame.width && h === frame.height
  const pixels = fullFrame ? frame.data : new Uint8ClampedArray(w * h * 4)
  if (!fullFrame) {
    for (let y = 0; y < h; y++) {
      const i = ((y + y0) * frame.width + x0) * 4
      pixels.set(frame.data.subarray(i, i + w * 4), y * w * 4)
    }
  }
  const absolute = ({x,y}: {x:number; y:number}) => ({x: x+x0, y: y+y0})
  while (codes.length < MAX_CODES) {
    const code = jsQR(pixels, w, h, {inversionAttempts: 'attemptBoth'})
    if (!code) break
    const l = code.location
    codes.push({data: code.data, location: {
      topLeftCorner: absolute(l.topLeftCorner), topRightCorner: absolute(l.topRightCorner),
      bottomLeftCorner: absolute(l.bottomLeftCorner), bottomRightCorner: absolute(l.bottomRightCorner),
    }})
    mask(pixels, w, h, l)
  }
}

self.onmessage = ({data: frame}: MessageEvent<Frame>) => {
  if (frame.type !== 'decode') return
  const {width, height, id} = frame
  const codes: DecodedMarker[] = []
  try {
    decodeRegion(frame, codes, 0, 0, width, height)
    if (codes.length === 0 && id % 3 === 1) {
      if (width >= height) {
        const mid = Math.floor(width / 2)
        decodeRegion(frame, codes, 0, 0, mid, height)
        decodeRegion(frame, codes, mid, 0, width-mid, height)
      } else {
        const mid = Math.floor(height / 2)
        decodeRegion(frame, codes, 0, 0, width, mid)
        decodeRegion(frame, codes, 0, mid, width, height-mid)
      }
    }
  } catch {
    self.postMessage({ type: 'error', id })
    return
  }
  self.postMessage({ type: 'result', id, codes })
}
