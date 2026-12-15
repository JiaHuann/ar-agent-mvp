import { useCallback, useEffect, useRef, useState } from 'react'
import type { QRDetection } from '../types'
import { MarkerTracker, measureMarker, type DecodedMarker } from '../utils/marker-tracker'
import QRWorker from '../workers/qr-worker?worker'

interface Options {
  enabled?: boolean
  onDetect: (detections: QRDetection[], width: number, height: number) => void
}

type Result = { type: 'result'; id: number; codes: DecodedMarker[] } | { type: 'error'; id: number }

// Keep a single frame in flight and bound canvas readbacks even on high-refresh screens.
const INTERVAL_MS = 1000 / 12
const MAX_EDGE = 960

export function useQRScanner({enabled = true, onDetect}: Options) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isReady, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(n => n+1), [])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!enabled || !video || !canvas) return

    let disposed = false
    let stream: MediaStream | undefined
    let worker: Worker | undefined
    let raf = 0, serial = 0, lastStart = -Infinity, lastTime = -1
    let tracker = new MarkerTracker()
    let pending: {id: number; w: number; h: number; sx: number; sy: number} | null = null
    const ctx = canvas.getContext('2d', {willReadFrequently: true})

    function release() {
      cancelAnimationFrame(raf)
      worker?.terminate()
      stream?.getTracks().forEach(track => track.stop())
      if (video && video.srcObject === stream) video.srcObject = null
    }
    function fail(reason: string) {
      release()
      if (!disposed) {
        setReady(false)
        setError(reason)
      }
    }

    function scan(time: number) {
      if (disposed || !video || !canvas || !worker || !ctx) return
      raf = requestAnimationFrame(scan)
      if (pending || video.readyState < 2 || video.currentTime === lastTime || time - lastStart < INTERVAL_MS) return
      const w = video.videoWidth, h = video.videoHeight
      if (!w || !h) return
      const scale = Math.min(1, MAX_EDGE / Math.max(w,h))
      const sw = Math.round(w*scale), sh = Math.round(h*scale)
      if (canvas.width !== sw || canvas.height !== sh) {
        canvas.width = sw
        canvas.height = sh
        tracker = new MarkerTracker()
      }
      lastTime = video.currentTime
      lastStart = time
      try {
        ctx.drawImage(video, 0, 0, sw, sh)
        const {data} = ctx.getImageData(0, 0, sw, sh)
        pending = {id: ++serial, w, h, sx: w/sw, sy: h/sh}
        worker.postMessage({type: 'decode', id: serial, width: sw, height: sh, data}, [data.buffer])
      } catch {
        fail('无法读取画面，请重启相机')
      }
    }

    async function start() {
      if (!ctx || !video) return fail('浏览器不支持画面读取')
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: 'environment', width: {ideal: 1280}, height: {ideal: 720}},
        })
        if (disposed) return release()
        video.srcObject = stream
        await video.play()
      } catch {
        return fail('无法访问相机，请检查相机权限和 HTTPS 连接')
      }
      if (disposed) return release()
      try {
        worker = new QRWorker()
      } catch {
        return fail('扫码模块未能启动')
      }
      worker.onerror = () => fail('扫码模块已停止')
      worker.onmessage = ({data}: MessageEvent<Result>) => {
        if (disposed || !pending || pending.id !== data.id) return
        const {w,h,sx,sy} = pending
        pending = null
        if (data.type === 'error') return fail('无法解析画面')
        if (video.videoWidth !== w || video.videoHeight !== h) return
        const now = Date.now()
        const detections = data.codes.map(code => measureMarker(code, sx, sy, now))
        onDetect(tracker.update(detections, now), w, h)
      }
      setError(null)
      setReady(true)
      raf = requestAnimationFrame(scan)
    }
    void start()
    return () => { disposed = true; release() }
  }, [attempt, enabled, onDetect])

  return { videoRef, canvasRef, isReady: enabled && isReady, error, retry }
}
