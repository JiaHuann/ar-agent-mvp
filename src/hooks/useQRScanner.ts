import { useRef, useCallback, useEffect, useState } from 'react';
import type { QRDetection, Point2D } from '../types';
import QRWorker from '../workers/qr-worker?worker';

interface UseQRScannerOptions {
  enabled?: boolean;
  onDetect?: (detections: QRDetection[], frameWidth: number, frameHeight: number) => void;
}

// 🔥 提升扫描分辨率到 960，改善多码检测（640 分辨率下小码容易丢失）
const SCAN_WIDTH = 960;
// 🔥 缺陷修复: 大幅增加保持帧数 10→30，解决"一会有一会没"的问题
const HOLD_FRAMES = 30;

interface TrackedDet { det: QRDetection; miss: number; }

export function useQRScanner(opts: UseQRScannerOptions = {}) {
  const { enabled = true, onDetect } = opts;
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrkRef = useRef<Worker | null>(null);
  const busy = useRef(false);
  const fidRef = useRef(0);
  const tracked = useRef(new Map<string, TrackedDet>());
  const latest = useRef<QRDetection[]>([]);
  const vwRef = useRef(0);

  // Worker init - multi-code support
  useEffect(() => {
    const w = new QRWorker();
    wrkRef.current = w;
    w.onmessage = (ev: MessageEvent) => {
      if (ev.data.type !== 'result') return;
      busy.current = false;
      const vw = vwRef.current;
      const inv = vw / SCAN_WIDTH;
      const dets: QRDetection[] = [];
      const seen = new Set<string>();
      const codes: any[] = ev.data.codes || [];
      for (const c of codes) {
        const l = c.location;
        const cns: Point2D[] = [
          { x: l.topLeftCorner.x * inv, y: l.topLeftCorner.y * inv },
          { x: l.topRightCorner.x * inv, y: l.topRightCorner.y * inv },
          { x: l.bottomRightCorner.x * inv, y: l.bottomRightCorner.y * inv },
          { x: l.bottomLeftCorner.x * inv, y: l.bottomLeftCorner.y * inv },
        ];
        const cx = cns.reduce((s, p) => s + p.x, 0) / 4;
        const cy = cns.reduce((s, p) => s + p.y, 0) / 4;
        const md = Math.max(...cns.map(p => Math.sqrt((p.x - cx) ** 2 + (p.y - cy) ** 2)));
        const det: QRDetection = {
          data: c.data, corners: cns, center: { x: cx, y: cy },
          size: md * 2, timestamp: Date.now(),
        };
        // key 用 QR 码自身大小作为网格单元：确保只有几乎重叠的码才会被合并
        // 之前用 vw/4 只分4格，两个码在同一象限就会互相覆盖
        const gridSize = Math.max(md * 2, 60); // 至少60px的网格
        const k = c.data + '_' + String(Math.round(cx / gridSize)) + '_' + String(Math.round(cy / gridSize));
        seen.add(k);
        tracked.current.set(k, { det, miss: 0 });
        dets.push(det);
      }
      // Keep cached detections for codes that went missing briefly
      for (const [k, t] of tracked.current) {
        if (!seen.has(k)) {
          t.miss++;
          if (t.miss > HOLD_FRAMES) tracked.current.delete(k);
          else dets.push({ ...t.det, timestamp: Date.now() });
        }
      }
      latest.current = dets;
    };
    return () => { w.terminate(); wrkRef.current = null; };
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsReady(true);
        setError(null);
      }
    } catch (err) {
      console.error('Camera error:', err);
      setError('无法访问摄像头，请确保已授权相机权限');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
    setIsReady(false);
  }, []);

  // Main rAF loop: callback every frame with last Worker results
  const scan = useCallback(() => {
    const v = videoRef.current;
    const cv = canvasRef.current;
    if (!v || !cv || !enabled || v.readyState < 2) {
      rafRef.current = requestAnimationFrame(scan);
      return;
    }
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) { rafRef.current = requestAnimationFrame(scan); return; }
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    vwRef.current = vw;
    onDetect?.(latest.current, vw, vh);
    if (!busy.current && wrkRef.current) {
      const sc = SCAN_WIDTH / vw;
      const sw = Math.round(vw * sc);
      const sh = Math.round(vh * sc);
      cv.width = sw;
      cv.height = sh;
      ctx.drawImage(v, 0, 0, sw, sh);
      const img = ctx.getImageData(0, 0, sw, sh);
      busy.current = true;
      fidRef.current++;
      wrkRef.current.postMessage(
        { type: 'decode', data: img.data, width: sw, height: sh, id: fidRef.current },
        [img.data.buffer]
      );
    }
    rafRef.current = requestAnimationFrame(scan);
  }, [enabled, onDetect]);

  useEffect(() => {
    if (enabled) startCamera();
    else stopCamera();
    return () => stopCamera();
  }, [enabled, startCamera, stopCamera]);

  useEffect(() => {
    if (isReady && enabled) rafRef.current = requestAnimationFrame(scan);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [isReady, enabled, scan]);

  return { videoRef, canvasRef, isReady, error, startCamera, stopCamera };
}
