import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAppStore } from '../../store'
import { panelPosition } from '../../store/panelScene'
import { useSpatialHover } from '../../hooks/useSpatialHover'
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
  const [size, setSize] = useState(viewport)
  useEffect(() => {
    const resize = () => setSize(viewport())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return <div className="ar-overlay">
    {panels.map(panel => <Panel key={panel.id} panel={panel}
      point={panelPosition(panel, fw, fh, size.width, size.height)} />)}
  </div>
}

function Panel({panel, point}: {panel: ARPanel; point: Point2D}) {
  const ref = useRef<HTMLDivElement>(null)
  const mode = useAppStore(s => s.interactionMode)
  const focused = useAppStore(s => s.focusedPanelId === panel.id)
  const offset = useAppStore(s => focused ? s.focusedPanelScrollOffset : 0)
  const hover = useAppStore(s => s.spatialHoverEnabled)
  const immersive = mode === 'panel_immersive'
  const {payload} = panel.data
  const enabled = hover && !immersive && panel.type !== 'notification'
  useSpatialHover(ref, enabled)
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
  const scale = panel.expanded ? 1 : Math.min(1.08, Math.max(0.84, panel.scale))

  // Layout is valid on the first paint, even if new camera frames arrive before a RAF.
  const style = {
    '--marker-x': point.x + '%', '--marker-y': point.y + '%',
    '--tilt-x': panel.expanded ? '0deg' : panel.rotation.x * 0.32 + 'deg',
    '--tilt-y': panel.expanded ? '0deg' : panel.rotation.y * 0.42 + 'deg',
    '--panel-size': scale,
  } as CSSProperties
  return <div ref={ref} className={['ar-panel-wrapper',state,animation,panel.expanded ? 'is-open' : ''].join(' ')} style={style}>
    {payload.type === 'device_panel' && <DevicePanel {...actions} payload={payload} />}
    {payload.type === 'spatial_messages' && <SpatialMessagePanel {...actions} payload={payload} />}
    {payload.type === 'notification' && <NotificationPanel onDismiss={onDismiss} payload={payload} />}
  </div>
}
