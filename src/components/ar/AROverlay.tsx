import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAppStore } from '../../store'
import { labelAngle, layoutPanels } from '../../store/panelScene'
import { DevicePanel } from '../panels/DevicePanel'
import { SpatialMessagePanel } from '../panels/SpatialMessagePanel'
import { NotificationPanel } from '../panels/NotificationPanel'
import type { ARPanel, Point2D } from '../../types'
import './AROverlay.css'

const viewport = () => ({width: window.innerWidth, height: window.innerHeight})

export function AROverlay() {
  const panels = useAppStore(s => s.activePanels)
  const fw = useAppStore(s => s._lastFrameWidth)
  const fh = useAppStore(s => s._lastFrameHeight)
  const detections = useAppStore(s => s._lastDetections)
  const immersive = useAppStore(s => s.interactionMode === 'panel_immersive')
  const [size, setSize] = useState(viewport)
  useEffect(() => {
    const resize = () => setSize(viewport())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const layouts = layoutPanels(panels, detections, fw, fh, size.width, size.height)
  return <div className="ar-overlay">
    {!immersive && <svg className="marker-links" aria-hidden="true">
      {layouts.map(({panel, point, anchor}) => anchor && (
        <g key={panel.id}>
          <line x1={anchor.x} y1={anchor.y} x2={point.x} y2={point.y} />
          <circle cx={anchor.x} cy={anchor.y} r="3.5" />
        </g>
      ))}
    </svg>}
    {layouts.map(({panel, point}) => <Panel key={panel.id} panel={panel} point={point} />)}
  </div>
}

function Panel({panel, point}: {panel: ARPanel; point: Point2D}) {
  const ref = useRef<HTMLDivElement>(null)
  const mode = useAppStore(s => s.interactionMode)
  const focused = useAppStore(s => s.focusedPanelId === panel.id)
  const offset = useAppStore(s => focused ? s.focusedPanelScrollOffset : 0)
  const immersive = mode === 'panel_immersive'
  const {payload} = panel.data
  useEffect(() => {
    const scroll = ref.current?.querySelector('.glass-panel')
    if (scroll) scroll.scrollTop = offset
  }, [offset, panel.expanded])
  const onDismiss = () => useAppStore.getState().dismissPanel(panel.id)
  const onToggleExpand = () => {
    const store = useAppStore.getState()
    if (panel.expanded && focused) store.handleSwipeDown()
    else {
      store.focusPanel(panel.id)
      if (!panel.expanded) store.togglePanelExpand(panel.id)
    }
  }
  const actions = {expanded: panel.expanded, onToggleExpand, onDismiss}
  const state = mode === 'panel_select' ? (focused ? 'panel-selected' : 'panel-dimmed')
    : immersive ? (focused ? 'panel-immersive' : 'panel-muted')
    : focused ? 'panel-focused' : ''
  const animation = panel.animationState === 'exiting' ? 'panel-exit' :
    panel.animationState === 'entering' ? 'panel-enter' : ''
  const flat = panel.expanded || panel.type === 'notification'
  const style = {
    '--panel-x': point.x + 'px', '--panel-y': point.y + 'px',
    '--tilt-x': flat ? '0deg' : panel.rotation.x * 0.55 + 'deg',
    '--tilt-y': flat ? '0deg' : panel.rotation.y * 0.60 + 'deg',
    '--tilt-z': flat ? '0deg' : labelAngle(panel.rotation.z) + 'deg',
    '--panel-size': flat ? 1 : panel.scale,
  } as CSSProperties
  return <div ref={ref} className={['ar-panel-wrapper',state,animation,panel.expanded ? 'is-open' : ''].join(' ')} style={style}>
    {payload.type === 'device_panel' && <DevicePanel {...actions} payload={payload} />}
    {payload.type === 'spatial_messages' && <SpatialMessagePanel {...actions} payload={payload} />}
    {payload.type === 'notification' && <NotificationPanel onDismiss={onDismiss} payload={payload} />}
  </div>
}
