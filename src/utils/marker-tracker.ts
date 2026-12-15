import type { Point2D, QRDetection } from '../types'
import { parseQRProtocol } from './qr-protocol.ts'

export interface DecodedMarker {
  data: string
  location: {
    topLeftCorner: Point2D
    topRightCorner: Point2D
    bottomRightCorner: Point2D
    bottomLeftCorner: Point2D
  }
}

export const HOLD_MS = 850

export function markerKey(data: string) {
  const {type, id} = parseQRProtocol(data)
  return type === 'unknown' || !id ? null : type + '/' + id
}

/** Average the four edges, not the diagonal. Both size and center use source pixels. */
export function measureMarker(code: DecodedMarker, sx: number, sy: number, now: number): QRDetection {
  const l = code.location
  const corners = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner]
    .map(({x,y}) => ({ x: x * sx, y: y * sy }))
  const center = { x: 0, y: 0 }
  let size = 0
  corners.forEach((p,i) => {
    const next = corners[(i+1)%4]
    center.x += p.x / 4
    center.y += p.y / 4
    size += Math.hypot(p.x - next.x, p.y - next.y) / 4
  })
  return { data: code.data, corners, center, size, timestamp: now }
}

/** One physical entity per protocol identity. A moving marker must not leave
 * a trail of stale grid cells. Never refresh the timestamp of a held sample. */
export class MarkerTracker {
  private tracks = new Map<string, QRDetection>()

  update(detections: QRDetection[], now: number) {
    const frame = new Map<string, QRDetection>()
    for (const det of detections) {
      const key = markerKey(det.data)
      if (key && det.size > (frame.get(key)?.size ?? 0)) frame.set(key, det)
    }
    for (const [key,det] of this.tracks) {
      if (now - det.timestamp >= HOLD_MS) this.tracks.delete(key)
    }
    for (const [key, det] of frame) this.tracks.set(key, det)
    return [...this.tracks.values()]
  }
}

/** Map the source frame into a centered object-fit: cover viewport. */
export function coverProjection(fw: number, fh: number, width: number, height: number) {
  const s = Math.max(width / fw, height / fh)
  const dx = (width - fw*s)/2, dy = (height - fh*s)/2
  return ({x,y}: Point2D) => ({x: dx + x*s, y: dy + y*s})
}
