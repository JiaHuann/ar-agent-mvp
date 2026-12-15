import type { QRDetection, QRPose, Point2D } from '../types'

const DEG = 180 / Math.PI
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Unit square -> image, with H[2][2] = 1. jsQR order is TL, TR, BR, BL. */
function markerPlane(corners: Point2D[]) {
  if (corners.length !== 4 || corners.some(p => !Number.isFinite(p.x + p.y))) return null
  const [p, q, r, s] = corners
  const dx1 = q.x - r.x, dx2 = s.x - r.x, dx3 = p.x - q.x + r.x - s.x
  const dy1 = q.y - r.y, dy2 = s.y - r.y, dy3 = p.y - q.y + r.y - s.y
  const det = dx1 * dy2 - dx2 * dy1
  if (Math.abs(det) < 1e-6) return null
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const h = (dx1 * dy3 - dx3 * dy1) / det
  // A horizon crossing the square means the observation is invalid.
  if (Math.min(1 + g, 1 + h, 1 + g + h) < 1e-4) return null
  const a = q.x - p.x + g * q.x, b = s.x - p.x + h * s.x
  const d = q.y - p.y + g * q.y, e = s.y - p.y + h * s.y
  const depth = 1 + (g + h) / 2
  const x = (p.x + (a + b) / 2) / depth, y = (p.y + (d + e) / 2) / depth
  return {a,b,d,e,g,h,x,y,depth}
}

export function calculatePose(
  detection: QRDetection, frameWidth: number, frameHeight: number, qrPhysicalSize = 0.1,
): QRPose {
  const cx = frameWidth / 2, cy = frameHeight / 2
  const f = cx / Math.tan(Math.PI / 6) // 60° horizontal FOV until intrinsics are available
  const plane = markerPlane(detection.corners)
  const {x, y} = plane ?? detection.center
  let yawDeg = 0, pitchDeg = 0, rollDeg = 0
  let pixels = detection.size
  if (plane) {
    // K^-1 H gives the directions of the printed right and down axes, up to scale.
    const {a,b,d,e,g,h,depth} = plane
    const right = Math.hypot(a - cx*g, d - cy*g)
    const down = Math.hypot(b - cx*h, e - cy*h)
    yawDeg = Math.atan2(f*g, right) * DEG
    pitchDeg = -Math.atan2(f*h, down) * DEG
    // Tangent at the projected centre, independent of where it sits on screen.
    rollDeg = Math.atan2(d - y*g, a - x*g) * DEG
    pixels = (Math.hypot(right, f*g) + Math.hypot(down, f*h)) / (2*depth)
  }
  return {
    yawDeg, pitchDeg, rollDeg,
    estimatedDistance: clamp(qrPhysicalSize*f / Math.max(1,pixels), 0.1, 10),
    screenPosition: {x: x / frameWidth, y: y / frameHeight},
    panelRotationX: clamp(pitchDeg, -50, 50),
    panelRotationY: clamp(yawDeg, -60, 60),
  }
}

/** Compress distance changes so the label remains readable at the edge of detection. */
export function calculatePanelScale(qrPixelSize: number, frameWidth: number, qrPhysicalSize = 0.1) {
  return clamp(Math.sqrt(qrPixelSize / (frameWidth * qrPhysicalSize * 0.65)), 0.78, 1.14)
}

export function smoothPose(current: QRPose, previous: QRPose | null, alpha = 0.3): QRPose {
  if (!previous) return current
  const delta = (current.rollDeg - previous.rollDeg + 540) % 360 - 180
  return {
    ...current, // The anchor and the four drawn corners must always use the same frame.
    yawDeg: lerp(previous.yawDeg, current.yawDeg, alpha),
    pitchDeg: lerp(previous.pitchDeg, current.pitchDeg, alpha),
    rollDeg: (previous.rollDeg + delta * alpha + 540) % 360 - 180,
    estimatedDistance: lerp(previous.estimatedDistance, current.estimatedDistance, alpha),
    panelRotationY: lerp(previous.panelRotationY, current.panelRotationY, alpha),
    panelRotationX: lerp(previous.panelRotationX, current.panelRotationX, alpha),
  }
}
