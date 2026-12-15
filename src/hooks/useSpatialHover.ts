import { useEffect, useState, type RefObject } from 'react'
import { observeOrientation } from '../agent/sensor-service'
import { hoverTransform, screenRotation, smoothRotation, type Rotation } from '../utils/orientation'

type Listener = (rotation: Rotation | null, screenAngle: number) => void
const listeners = new Set<Listener>()
let stop: (() => void) | undefined

// A single event-driven frame for every visible panel. No per-frame React or Zustand writes.
function subscribe(listener: Listener) {
  listeners.add(listener)
  if (!stop) {
    let request = 0, timeout = 0, previousTime = 0, angle = 0
    let rotation: Rotation | null = null
    const clear = () => {
      cancelAnimationFrame(request)
      request = 0
      rotation = null
      listeners.forEach(fn => fn(null, angle))
    }
    const detach = observeOrientation(sample => {
      const nextAngle = window.screen.orientation?.angle ?? window.orientation ?? 0
      if (nextAngle !== angle) clear()
      angle = nextAngle
      const raw = screenRotation(sample, angle)
      const now = performance.now()
      const gain = 1 - Math.exp(-(now - previousTime) / 65)
      rotation = rotation ? smoothRotation(rotation, raw, gain) : raw
      previousTime = now
      if (!request) request = requestAnimationFrame(() => {
        request = 0
        listeners.forEach(fn => fn(rotation, angle))
      })
      window.clearTimeout(timeout)
      timeout = window.setTimeout(clear, 2500)
    })
    stop = () => { detach(); cancelAnimationFrame(request); window.clearTimeout(timeout) }
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      stop?.()
      stop = undefined
    }
  }
}

export function useTrackingStatus() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = false
    return subscribe(value => {
      if (live !== Boolean(value)) {
        live = Boolean(value)
        setReady(live)
      }
    })
  }, [])
  return ready
}

export function useSpatialHover(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const node = ref.current
    if (!node || !enabled) return
    let anchor: Rotation | null = null
    const reset = () => {
      anchor = null
      for (const key of ['--held-x','--held-y','--offset-x','--offset-y','--roll']) {
        node.style.removeProperty(key)
      }
    }
    const unsubscribe = subscribe(current => {
      if (!current) return reset()
      if (!anchor) {
        anchor = current
        // Suspend live QR translation while rotation is driving the card.
        for (const axis of ['x','y']) {
          const position = node.style.getPropertyValue('--marker-' + axis)
          if (position) node.style.setProperty('--held-' + axis, position)
        }
      }
      const {x,y,roll} = hoverTransform(anchor, current, window.innerWidth, window.innerHeight)
      node.style.setProperty('--offset-x', x.toFixed(2) + 'px')
      node.style.setProperty('--offset-y', y.toFixed(2) + 'px')
      node.style.setProperty('--roll', roll.toFixed(2) + 'deg')
    })
    return () => { unsubscribe(); reset() }
  }, [enabled, ref])
}
