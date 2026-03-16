import React, { useCallback, useRef, useEffect, useState } from 'react';
import { useQRScanner } from '../hooks/useQRScanner';
import { useAppStore } from '../store';
import { AROverlay } from '../components/ar/AROverlay';
import { ARControls } from '../components/ar/ARControls';
import { InfoFlowPanel } from '../components/info/InfoFlowPanel';
import { SidePanelOverlay } from '../components/panels/SidePanelOverlay';
import { AppDock } from '../components/dock/AppDock';
import type { QRDetection, Point2D } from '../types';
import './CameraView.css';

export const CameraView: React.FC = () => {
  const processDetections = useAppStore((s) => s.processDetections);
  const activePanels = useAppStore((s) => s.activePanels);
  const handleLeftClick = useAppStore((s) => s.handleLeftClick);
  const handleRightClick = useAppStore((s) => s.handleRightClick);
  const handleSwipeUp = useAppStore((s) => s.handleSwipeUp);
  const handleSwipeDown = useAppStore((s) => s.handleSwipeDown);
  const registerCaptureFrame = useAppStore((s) => s.registerCaptureFrame);
  const agentMessage = useAppStore((s) => s.agentMessage);
  const agentChatHistory = useAppStore((s) => s.agentChatHistory);
  const sendMessageToAgent = useAppStore((s) => s.sendMessageToAgent);
  const toggleSidePanelsVisible = useAppStore((s) => s.toggleSidePanelsVisible);
  const toggleDock = useAppStore((s) => s.toggleDock);
  const interactionMode = useAppStore((s) => s.interactionMode);
  // 🔥 Agent 面板状态提升到 store（避免闭包陷阱）
  const chatExpanded = useAppStore((s) => s.agentChatExpanded);
  const setChatExpanded = useAppStore((s) => s.setAgentChatExpanded);
  const forceOpenAgentChat = useAppStore((s) => s.forceOpenAgentChat);
  const interactionSettings = useAppStore((s) => s.interactionSettings);
  const [lastDetection, setLastDetection] = useState<QRDetection | null>(null);
  const [detectionCount, setDetectionCount] = useState(0);
  const [fps, setFps] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [agentSubmerged, setAgentSubmerged] = useState(true);
  const submergeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fpsCountRef = useRef(0);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  // 🔥 长按 D 键计时器
  const dLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dLongPressFiredRef = useRef(false);
  // 🔥 长按 U 键计时器（长按进入沉浸模式）
  const uLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uLongPressFiredRef = useRef(false);

  useEffect(() => {
    const hasActivity = !!agentMessage || chatExpanded;
    if (hasActivity) {
      setAgentSubmerged(false);
      if (submergeTimerRef.current) clearTimeout(submergeTimerRef.current);
    } else {
      if (submergeTimerRef.current) clearTimeout(submergeTimerRef.current);
      submergeTimerRef.current = setTimeout(() => setAgentSubmerged(true), 5000);
    }
    return () => { if (submergeTimerRef.current) clearTimeout(submergeTimerRef.current); };
  }, [agentMessage, chatExpanded]);

  useEffect(() => {
    const interval = setInterval(() => { setFps(fpsCountRef.current); fpsCountRef.current = 0; }, 1000);
    return () => clearInterval(interval);
  }, []);

  // 🔥 空格键 toggle Agent（通过模拟键空格触发，非触屏点击）
  const handleDoubleTap = useCallback(() => {
    if (chatExpanded) {
      setChatExpanded(false);
    } else {
      setAgentSubmerged(false);
      forceOpenAgentChat();
    }
  }, [chatExpanded, setChatExpanded, forceOpenAgentChat]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'l' || e.key === 'L') handleLeftClick();
      else if (e.key === 'r' || e.key === 'R') handleRightClick();
      else if (e.key === 'u' || e.key === 'U') {
        // 🔥 U 键 - 短按=上滑，长按=进入沉浸模式
        if (e.repeat) return;
        uLongPressFiredRef.current = false;
        const settings = useAppStore.getState().interactionSettings;
        uLongPressTimerRef.current = setTimeout(() => {
          uLongPressFiredRef.current = true;
          const mode = useAppStore.getState().interactionMode;
          if (mode === 'panel_focus' || mode === 'panel_select') {
            console.log('[CameraView] 🔥 U键长按 → 进入沉浸模式');
            // 如果是 panel_select，先进入 focus 再进入 immersive
            if (mode === 'panel_select') {
              useAppStore.getState().handleSwipeUp(); // 先确认打开面板
            }
            useAppStore.getState().enterImmersiveMode();
          }
        }, settings.longPressDurationMs);
      }
      else if (e.key === 'd' || e.key === 'D') {
        // 🔥 D 键 - 短按=下滑，长按=呼出 Agent（优先级最高）
        if (e.repeat) return; // 忽略 OS 的自动重复
        dLongPressFiredRef.current = false;
        // 从 store 读取最新设置（避免闭包捕获旧值）
        const settings = useAppStore.getState().interactionSettings;
        dLongPressTimerRef.current = setTimeout(() => {
          dLongPressFiredRef.current = true;
          // 🔥 长按：直接调 store 方法，toggle Agent 面板（打开/关闭）
          console.log('[CameraView] 🔥 D键长按 → toggle Agent 面板');
          useAppStore.getState().forceOpenAgentChat();
        }, settings.longPressDurationMs);
      }
      else if (e.key === ' ') handleDoubleTap();
      // S 键 toggle 侧边面板
      else if (e.key === 's' || e.key === 'S') toggleSidePanelsVisible();
      // T 键 toggle Dock
      else if (e.key === 't' || e.key === 'T') toggleDock();
      // H 键 toggle 空间悬停
      else if (e.key === 'h' || e.key === 'H') useAppStore.getState().toggleSpatialHover();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'u' || e.key === 'U') {
        if (uLongPressTimerRef.current) {
          clearTimeout(uLongPressTimerRef.current);
          uLongPressTimerRef.current = null;
        }
        if (!uLongPressFiredRef.current) {
          handleSwipeUp(); // 短按执行上滑
        }
        uLongPressFiredRef.current = false;
      }
      if (e.key === 'd' || e.key === 'D') {
        // D 键松开
        if (dLongPressTimerRef.current) {
          clearTimeout(dLongPressTimerRef.current);
          dLongPressTimerRef.current = null;
        }
        // 如果长按没触发（< 阈值），执行正常的下滑操作
        if (!dLongPressFiredRef.current) {
          handleSwipeDown();
        }
        dLongPressFiredRef.current = false;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => { window.removeEventListener('keydown', handleKeyDown); window.removeEventListener('keyup', handleKeyUp); };
  }, [handleLeftClick, handleRightClick, handleSwipeUp, handleSwipeDown, handleDoubleTap, toggleSidePanelsVisible, toggleDock]);

  useEffect(() => {
    const captureFrame = async (): Promise<string | null> => {
      const video = videoElRef.current;
      if (!video || video.readyState < 2) return null;
      try {
        let canvas = captureCanvasRef.current;
        if (!canvas) { canvas = document.createElement('canvas'); captureCanvasRef.current = canvas; }
        const aspectRatio = video.videoWidth / video.videoHeight;
        const tw = 640, th = Math.round(tw / aspectRatio);
        canvas.width = tw; canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(video, 0, 0, tw, th);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        const base64 = dataUrl.split(',')[1];
        console.log(`[CameraView] 📸 截图: ${tw}x${th}, ${Math.round(base64.length / 1024)}KB`);
        return base64;
      } catch (e) { console.error('[CameraView] 📸 截图失败:', e); return null; }
    };
    registerCaptureFrame(captureFrame);
  }, [registerCaptureFrame]);

  const handleDetect = useCallback(
    (detections: QRDetection[], frameWidth: number, frameHeight: number) => {
      fpsCountRef.current++;
      setDetectionCount(detections.length);
      if (detections.length > 0) {
        setLastDetection(detections[0]);
        drawDetectionOverlay(overlayCanvasRef.current, detections, frameWidth, frameHeight);
      } else {
        const canvas = overlayCanvasRef.current;
        if (canvas) { const ctx = canvas.getContext('2d'); if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height); }
      }
      processDetections(detections, frameWidth, frameHeight);
    },
    [processDetections]
  );

  const { videoRef, canvasRef, isReady, error } = useQRScanner({ enabled: true, onDetect: handleDetect });

  const mergedVideoRef = useCallback((el: HTMLVideoElement | null) => {
    (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
    videoElRef.current = el;
  }, [videoRef]);

  useEffect(() => {
    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [agentChatHistory]);

  const handleSendChat = useCallback(() => {
    if (!chatInput.trim()) return;
    sendMessageToAgent(chatInput);
    setChatInput('');
  }, [chatInput, sendMessageToAgent]);

  const submergedClass = agentSubmerged && !chatExpanded && !agentMessage ? 'submerged' : '';

  return (
    <div className="camera-view">
      <video ref={mergedVideoRef} className="camera-feed" playsInline muted />
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      <canvas ref={overlayCanvasRef} className="detection-overlay" />
      <AROverlay />
      <SidePanelOverlay />
      <ARControls />
      <InfoFlowPanel />
      <AppDock />

      {/* 🔥 Agent 对话区 */}
      <div className={`agent-chat-area ${chatExpanded ? 'expanded' : ''} ${submergedClass}`}>
        {agentMessage && !chatExpanded && !(interactionMode !== 'idle' && interactionSettings.hidePushInDockBrowse) && (
          <div className="agent-push-message">
            <span className="push-icon">✦</span>
            <span className="push-text">{agentMessage.text}</span>
            <span className="push-hint">长按▼ 展开 · 短按▼ 忽略</span>
          </div>
        )}
        {chatExpanded && (
          <div className="agent-chat-panel">
            <div className="chat-header">
              <span className="chat-title">✦ Claw</span>
              <span className="chat-hint">长按▼ 收起</span>
            </div>
            <div className="chat-messages" ref={chatScrollRef}>
              {agentChatHistory.length === 0 && <div className="chat-empty">你好！有什么我能帮你的？</div>}
              {agentChatHistory.map((msg, i) => (
                <div key={i} className={`chat-msg ${msg.role}`}>
                  <span className="msg-role">{msg.role === 'agent' ? '✦' : '👤'}</span>
                  <span className="msg-text">{msg.text}</span>
                </div>
              ))}
            </div>
            <div className="chat-input-bar">
              <input className="chat-input" type="text" placeholder="对 Agent 说点什么..." value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSendChat(); }} />
              <button className="chat-send" onClick={handleSendChat}>发送</button>
            </div>
          </div>
        )}
      </div>

      <div className="hud">
        <div className="hud-top">
          <div className="hud-status">
            <span className={`status-dot ${isReady ? 'active' : ''}`} />
            <span className="status-text">{isReady ? 'AR 扫描中' : error ? '错误' : '初始化...'}</span>
          </div>
          <div className="hud-fps">{fps} fps</div>
        </div>
        {error && <div className="hud-error">{error}</div>}
        {isReady && activePanels.length === 0 && (
          <div className="scan-hint">
            <div className="scan-crosshair">
              <div className="crosshair-corner tl" /><div className="crosshair-corner tr" />
              <div className="crosshair-corner bl" /><div className="crosshair-corner br" />
            </div>
            <p className="scan-text">将摄像头对准 AR 二维码</p>
            <p className="scan-text" style={{ fontSize: '11px', opacity: 0.5 }}>◀▶ 打开Dock · 长按▼ 唤醒Agent</p>
          </div>
        )}
        {lastDetection && (
          <div className="debug-info">
            <span className="debug-label">QR×{detectionCount}:</span>
            <span className="debug-value">{lastDetection.data.length > 35 ? lastDetection.data.slice(0, 35) + '...' : lastDetection.data}</span>
          </div>
        )}
      </div>
      {activePanels.length > 0 && <div className="panels-badge">{activePanels.length} 个面板活跃</div>}
    </div>
  );
};

function drawDetectionOverlay(canvas: HTMLCanvasElement | null, detections: QRDetection[], frameWidth: number, frameHeight: number) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect) return;
  canvas.width = rect.width; canvas.height = rect.height;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scaleX = canvas.width / frameWidth, scaleY = canvas.height / frameHeight;
  for (const det of detections) {
    const corners = det.corners.map((c: Point2D) => ({ x: c.x * scaleX, y: c.y * scaleY }));
    ctx.strokeStyle = 'rgba(84, 160, 255, 0.8)'; ctx.lineWidth = 2; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < corners.length; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(84, 160, 255, 1)';
    for (const corner of corners) { ctx.beginPath(); ctx.arc(corner.x, corner.y, 4, 0, Math.PI * 2); ctx.fill(); }
    const center = { x: corners.reduce((s: number, c: Point2D) => s + c.x, 0) / 4, y: corners.reduce((s: number, c: Point2D) => s + c.y, 0) / 4 };
    ctx.fillStyle = 'rgba(84, 160, 255, 0.4)'; ctx.beginPath(); ctx.arc(center.x, center.y, 6, 0, Math.PI * 2); ctx.fill();
  }
}
