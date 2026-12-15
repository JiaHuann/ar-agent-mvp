import type { AgentDecision, ARPanel, Point2D, QRDetection } from '../types'
import { markerKey, coverProjection } from '../utils/marker-tracker.ts'
import { calculatePanelScale } from '../utils/pose-calculator.ts'
import { getPhysicalSize, parseQRProtocol } from '../utils/qr-protocol.ts'

export function panelKey({ payload }: AgentDecision) {
  if (payload.type === 'device_panel') return 'device/' + payload.device.id
  if (payload.type === 'spatial_messages') return 'spatial/' + payload.anchorQrId
  return null
}

type Scene = {
  previous: ARPanel[]
  decisions: AgentDecision[]
  detections: QRDetection[]
  width: number
  height: number
  reading: string | null
  dismissed: Set<string>
  nextId: () => string
}

// Pure reconciliation. The agent owns content and smoothed poses, the renderer
// owns projection. Identity, expansion and focus survive changes in detection order.
export function reconcilePanels(scene: Scene) {
  const {previous, decisions, detections, width, dismissed, nextId} = scene
  const markers = new Map(detections.map(d => [markerKey(d.data), d]))
  const old = new Map(previous.map(p => [panelKey(p.data), p]))
  const panels = new Map<string, ARPanel>()
  for (const data of decisions) {
    const key = panelKey(data)
    if (!key || dismissed.has(key) || panels.has(key)) continue
    const marker = markers.get(key)
    const {payload} = data
    const pose = payload.type === 'device_panel' ? payload.device.pose
      : payload.type === 'spatial_messages' ? payload.pose : undefined
    if (!marker || !pose) continue
    const existing = old.get(key)
    const size = getPhysicalSize(parseQRProtocol(marker.data))
    const scale = calculatePanelScale(marker.size, width, size)
    panels.set(key, {
      id: existing?.id ?? nextId(), data,
      type: payload.type === 'device_panel' ? 'device' : 'spatial_message',
      expanded: existing?.expanded ?? false,
      position: {x: pose.screenPosition.x * 100, y: pose.screenPosition.y * 100},
      rotation: {x: pose.panelRotationX, y: pose.panelRotationY, z: pose.rollDeg},
      scale: existing ? existing.scale * 0.6 + scale * 0.4 : scale,
      animationState: existing ? 'idle' : 'entering',
    })
  }
  for (const [key, panel] of old) {
    if (key && !panels.has(key) && (panel.id === scene.reading || panel.animationState === 'exiting')) {
      panels.set(key, panel)
    }
  }
  const result = [...panels.values()]
  const added = result.find(panel => !old.has(panelKey(panel.data)))
  return { added, panels: result.concat(previous.filter(p => p.type === 'notification').slice(-3)) }
}

type Bounds = {left: number; top: number; right: number; bottom: number}
type Placement = {panel: ARPanel; point: Point2D; anchor?: Point2D}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
function overlap(a: Bounds, b: Bounds) {
  return Math.max(0, Math.min(a.right,b.right) - Math.max(a.left,b.left)) *
    Math.max(0, Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top))
}

// Keep text upright when a printed marker has been turned sideways or upside down.
export const labelAngle = (roll: number) => clamp((roll + 225) % 90 - 45, -18, 18)

/** Project the corners through the same cover crop as the video. Prefer the two
 * sides of the printed label, with vertical fallbacks for tight groups or portrait. */
export function layoutPanels(panels: ARPanel[], detections: QRDetection[], fw: number, fh: number,
  width: number, height: number): Placement[] {
  const project = coverProjection(fw || width, fh || height, width, height)
  const blocked: Bounds[] = []
  const labels = new Map<string, {corners: Point2D[]; box: Bounds}>()
  for (const detection of detections) {
    const key = markerKey(detection.data)
    if (!key || detection.corners.length !== 4) continue
    const corners = detection.corners.map(project)
    const xs = corners.map(p => p.x), ys = corners.map(p => p.y)
    const margin = Math.max(Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys)) * 0.13 + 7
    const box = {left: Math.min(...xs)-margin, top: Math.min(...ys)-margin,
      right: Math.max(...xs)+margin, bottom: Math.max(...ys)+margin}
    labels.set(key, {corners, box})
    blocked.push(box)
  }
  // Stable tie-breaking if the decoder changes order between frames.
  return [...panels].sort((a,b) => a.id.localeCompare(b.id)).map(original => {
    const panel = labels.size > 1 && original.type !== 'notification'
      ? {...original, scale:Math.min(original.scale, 0.8)} : original
    const label = labels.get(panelKey(panel.data) ?? '')
    if (!label) return {panel, point: {x: panel.position.x * width/100, y: panel.position.y * height/100}}
    const {box, corners} = label
    const center = project({x: panel.position.x * fw/100, y: panel.position.y * fh/100})
    const w = panel.expanded ? Math.min(304, width-84) : 192 * panel.scale
    const h = panel.expanded ? height * 0.65 : 128 * panel.scale
    const slope = Math.tan(labelAngle(panel.rotation.z) * Math.PI / 180)
    const gap = labels.size > 1 ? 19 : 26
    const candidates = [box.right + gap + w/2, box.left - gap - w/2].map(x => ({
      x, y: center.y + (x-center.x) * slope,
    }))
    candidates.push({x:center.x, y:box.top-gap-h/2}, {x:center.x, y:box.bottom+gap+h/2})
    // The control pad occupies only the lower right. Allow a compact card above it.
    const keypad = clamp(0.12 * height,45,57)
    const reserve = width > 680 ? 3*keypad + 32 : 14
    const abovePad = height - 3*keypad - 76
    if (!panel.expanded && width > 680 && h + 63 <= abovePad) {
      candidates.push({x:box.right + gap + w/2, y:abovePad - h/2})
    }
    const ranked = candidates.map((p, i) => {
      const x = clamp(p.x, Math.min(68+w/2, width-w/2-8), width-(i === 4 ? 14 : reserve)-w/2)
      const y = clamp(p.y, (panel.expanded ? 8 : 45)+h/2, height-h/2-(panel.expanded ? 12 : 74))
      const rect = {left:x-w/2, right:x+w/2, top:y-h/2, bottom:y+h/2}
      const collisions = blocked.reduce((total, b) => total + overlap(rect,b), 0)
      // Prefer the outer edges when the gap between two physical objects is narrow.
      const inward = labels.size > 1 && (x-center.x)*(width/2-center.x) > 0
      const cost = collisions + Math.hypot(p.x-x,p.y-y) +
        (inward ? 130 : 0) + (i === 4 ? 45 : i >= 2 ? 100 : 0)
      return {point:{x,y}, rect, cost}
    })
    const best = ranked.reduce((a,b) => a.cost <= b.cost ? a : b)
    blocked.push(best.rect)
    // Use the actual projected edge, even if the marker is rotated in the image.
    const edges = corners.map((p,i) => {
      const q = corners[(i+1)%4]
      const x = (p.x+q.x)/2, y = (p.y+q.y)/2
      return {x, y, distance:Math.hypot(best.point.x-x,best.point.y-y)}
    })
    const anchor = edges.reduce((a,b) => a.distance < b.distance ? a : b)
    return {panel, point:best.point, anchor}
  })
}
