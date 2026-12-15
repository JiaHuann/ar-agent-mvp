import React, { useCallback, useRef, useEffect, useState } from 'react';
import { useQRScanner } from '../hooks/useQRScanner';
import { useAppStore } from '../store';
import { AROverlay } from '../components/ar/AROverlay';
import { ARControls } from '../components/ar/ARControls';
import { InfoFlowPanel } from '../components/info/InfoFlowPanel';
import { SidePanelOverlay } from '../components/panels/SidePanelOverlay';
import { AppDock } from '../components/dock/AppDock';
import type { QRDetection } from '../types';
import { coverProjection } from '../utils/marker-tracker';
import { useTrackingStatus } from '../hooks/useSpatialHover';
import { getTextApiConfig, hasApiKey } from '../agent/api-config';
import './CameraView.css';

function TrackingLabel() {
  const tracking = useTrackingStatus();
  return <span className="tracking-label">{tracking ? '3DoF' : '等待方向数据'}</span>;
}

export const CameraView: React.FC = () => {
  const processDetections = useAppStore((s) => s.processDetections);
  const panelCount = useAppStore(s => s.activePanels.length);
  const sideCount = useAppStore(s => s.sidePanels.length);
  const hover = useAppStore(s => s.spatialHoverEnabled);
  const hasText = hasApiKey(getTextApiConfig().apiKey);
  const registerCaptureFrame = useAppStore((s) => s.registerCaptureFrame);
  const agentMessage = useAppStore((s) => s.agentMessage);
  const agentChatHistory = useAppStore((s) => s.agentChatHistory);
  const sendMessageToAgent = useAppStore((s) => s.sendMessageToAgent);
  const interactionMode = useAppStore((s) => s.interactionMode);
  // 🔥 Agent 面板状态提升到 store（避免闭包陷阱）
  const chatExpanded = useAppStore((s) => s.agentChatExpanded);
  const setChatExpanded = useAppStore((s) => s.setAgentChatExpanded);

  const interactionSettings = useAppStore((s) => s.interactionSettings);
  const [hz, setHz] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const meter = useRef({start: 0, count: 0});

  const handleDetect = useCallback((detections: QRDetection[], width: number, height: number) => {
    const t = performance.now();
    const m = meter.current;
    if (!m.start) m.start = t;
    m.count++;
    if (t - m.start >= 1000) {
      setHz(Math.round(m.count * 1000 / (t - m.start)));
      meter.current = {start: t, count: 0};
    }
    drawDetectionOverlay(overlayCanvasRef.current, detections, width, height);
    processDetections(detections, width, height);
  }, [processDetections]);

  const { videoRef, canvasRef, isReady, error, retry } = useQRScanner({ onDetect: handleDetect });

  useEffect(() => {
    const canvas = document.createElement('canvas');
    registerCaptureFrame(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || document.hidden) return null;
      canvas.width = 640;
      canvas.height = Math.round(640 * video.videoHeight / video.videoWidth);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
    });
    return () => {
      registerCaptureFrame(null);
      useAppStore.getState().clearCameraScene();
    };
  }, [registerCaptureFrame, videoRef]);

  useEffect(() => {
    if (!error) return;
    useAppStore.getState().clearCameraScene();
    const canvas = overlayCanvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    meter.current = {start: 0, count: 0};
  }, [error]);

  useEffect(() => {
    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [agentChatHistory, chatExpanded]);

  const handleSendChat = useCallback(() => {
    if (!hasText || !chatInput.trim()) return;
    sendMessageToAgent(chatInput);
    setChatInput('');
  }, [chatInput, hasText, sendMessageToAgent]);

  return (
    <div className={`camera-view ${chatExpanded ? "chat-open" : ""}`}>
      <video ref={videoRef} className="camera-feed" playsInline muted />
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      <canvas ref={overlayCanvasRef} className="detection-overlay" />
      <AROverlay />
      <SidePanelOverlay />
      <ARControls />
      <InfoFlowPanel />
      {!chatExpanded && <AppDock />}

      {/* 🔥 Agent 对话区 */}
      <div className={`agent-chat-area ${chatExpanded ? 'expanded' : ''}`}>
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
              <button className="chat-hint" onClick={() => setChatExpanded(false)}>收起 ×</button>
            </div>
            <div className="chat-messages" ref={chatScrollRef}>
              {agentChatHistory.length === 0 && <div className="chat-empty">{hasText ? '你想了解眼前的哪台设备？' : '在设置中配置文本 Token 后可自由对话。日程卡片支持本地查询。'}</div>}
              {agentChatHistory.map((msg, i) => (
                <div key={i} className={`chat-msg ${msg.role}`}>
                  <span className="msg-role">{msg.role === 'agent' ? msg.local ? '本地查询' : 'Claw' : '我'}</span>
                  <span className="msg-text">{msg.text}</span>
                </div>
              ))}
            </div>
            <div className="chat-input-bar">
              <input className="chat-input" type="text" aria-label="发送给 Claw" placeholder={hasText ? "问问 Claw…" : "自由对话需配置文本 Token"} value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSendChat(); }} />
              {hasText ? <button className="chat-send" onClick={handleSendChat}>发送</button>
                : <button className="chat-send" onClick={() => useAppStore.getState().setCurrentView('settings')}>设置</button>}
            </div>
          </div>
        )}
      </div>

      <div className="hud">
        <div className="hud-top">
          <div className="hud-brand"><span className="claw-symbol">✦</span> AR-Claw</div>
          <div className="hud-status">
            <span className={`status-dot ${isReady ? 'active' : ''}`} />
            {isReady ? '扫描中' : error ? '相机未连接' : '正在启动相机'}
            {isReady && <span className="decode-rate">{hz} Hz</span>}
            {panelCount > 0 && <span className="hud-count">{panelCount} 个面板</span>}
            {hover && <TrackingLabel />}
          </div>
        </div>
        {error && <div className="hud-error">{error}<button onClick={retry}>重试</button></div>}
        {isReady && !panelCount && !sideCount && !chatExpanded && interactionMode === 'idle' && (
          <div className="scan-hint">
            <div className="scan-crosshair"><i /><i /><i /><i /></div>
            <p>将 AR 二维码放入视野</p>
          </div>
        )}
      </div>
    </div>
  );
};

function drawDetectionOverlay(canvas: HTMLCanvasElement | null, detections: QRDetection[], frameWidth: number, frameHeight: number) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = window.innerWidth, h = window.innerHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  const project = coverProjection(frameWidth, frameHeight, w, h);
  ctx.strokeStyle = '#75f4d4';
  ctx.lineWidth = 2;
  for (const det of detections) {
    const corners = det.corners.map(project);
    ctx.beginPath();
    corners.forEach((p, i) => {
      for (const adjacent of [corners[(i+1)%4], corners[(i+3)%4]]) {
        ctx.moveTo(p.x,p.y);
        ctx.lineTo(p.x+(adjacent.x-p.x)*0.15, p.y+(adjacent.y-p.y)*0.15);
      }
    });
    ctx.stroke();
  }
}
