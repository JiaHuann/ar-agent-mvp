import { useMemo, useEffect } from 'react'
import { useAppStore } from '../store'

type Direction = 'up' | 'down'

function makePress(direction: Direction) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => { clearTimeout(timer); timer = undefined }
  const start = () => {
    if (timer !== undefined) return
    timer = setTimeout(() => {
      timer = undefined
      const s = useAppStore.getState()
      if (direction === 'down') return s.forceOpenAgentChat()
      if (s.interactionMode === 'panel_select') s.handleSwipeUp()
      useAppStore.getState().enterImmersiveMode()
    }, useAppStore.getState().interactionSettings.longPressDurationMs)
  }
  const finish = () => {
    if (timer === undefined) return
    cancel()
    const s = useAppStore.getState()
    if (direction === 'up') s.handleSwipeUp()
    else s.handleSwipeDown()
  }
  return {start, finish, cancel}
}

const keys: Record<string, string> = {arrowleft:'l', arrowright:'r', arrowup:'u', arrowdown:'d'}
const keyOf = (e: KeyboardEvent) => keys[e.key.toLowerCase()] ?? e.key.toLowerCase()

// Share timing semantics between touch, mouse, keyboard and physical controllers.
export function useControls() {
  const controls = useMemo(() => ({up: makePress('up'), down: makePress('down')}), [])
  useEffect(() => {
    const {up, down} = controls
    const cancel = () => { up.cancel(); down.cancel() }
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select'))) return
      const key = keyOf(e)
      if (!['u','d','l','r','h','s','t',' '].includes(key)) return
      e.preventDefault()
      if (e.repeat) return
      const s = useAppStore.getState()
      switch (key) {
        case 'u': up.start(); break
        case 'd': down.start(); break
        case 'l': s.handleLeftClick(); break
        case 'r': s.handleRightClick(); break
        case 'h': s.toggleSpatialHover(); break
        case 't': s.toggleDock(); break
        case 's': s.toggleSidePanelsVisible(); break
        case ' ': s.forceOpenAgentChat(); break
      }
    }
    const onRelease = (e: KeyboardEvent) => {
      if (keyOf(e) === 'u') up.finish()
      if (keyOf(e) === 'd') down.finish()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onRelease)
    window.addEventListener('blur', cancel)
    return () => {
      cancel()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onRelease)
      window.removeEventListener('blur', cancel)
    }
  }, [controls])
  return controls
}
