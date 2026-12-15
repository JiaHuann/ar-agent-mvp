import type { AgentDecision, ARPanel, QRDetection } from '../types'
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
  focus: string | null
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
      rotation: {x: pose.panelRotationX, y: pose.panelRotationY, z: 0},
      scale: existing ? existing.scale * 0.6 + scale * 0.4 : scale,
      animationState: existing ? 'idle' : 'entering',
    })
  }
  for (const [key, panel] of old) {
    if (key && !panels.has(key) && (panel.id === scene.focus || panel.animationState === 'exiting')) {
      panels.set(key, panel)
    }
  }
  const result = [...panels.values()]
  const added = result.find(panel => !old.has(panelKey(panel.data)))
  return { added, panels: result.concat(previous.filter(p => p.type === 'notification').slice(-3)) }
}

export function panelPosition(panel: ARPanel, fw: number, fh: number, width: number, height: number) {
  if (!fw || !fh || panel.type === 'notification') return panel.position
  const mapped = coverProjection(fw, fh, width, height)({
    x: panel.position.x * fw / 100, y: panel.position.y * fh / 100,
  })
  return {x: 100 * mapped.x / width, y: 100 * mapped.y / height}
}
