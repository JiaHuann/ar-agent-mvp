import React, { useRef, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import { generateDeviceQR, generateSpatialQR } from '../utils/qr-protocol';
import type { DeviceType } from '../types';
import './QRGenerator.css';

interface QRPreset {
  id: string;
  type: 'device' | 'spatial';
  icon: string;
  name: string;
  // device fields
  deviceType?: DeviceType;
  // spatial fields
  desc?: string;
}

const ALL_PRESETS: QRPreset[] = [
  // 设备
  { id: 'ac-001', type: 'device', deviceType: 'air_conditioner', name: '客厅空调', icon: '❄️' },
  { id: 'purifier-001', type: 'device', deviceType: 'air_purifier', name: '空气净化器', icon: '🌬️' },
  { id: 'vacuum-001', type: 'device', deviceType: 'robot_vacuum', name: '扫地机器人', icon: '🤖' },
  { id: 'speaker-001', type: 'device', deviceType: 'smart_speaker', name: '智能音箱', icon: '🔊' },
  { id: 'nas-001', type: 'device', deviceType: 'nas', name: 'NAS 存储', icon: '💾' },
  { id: 'server-001', type: 'device', deviceType: 'server', name: 'K8s Master', icon: '🖥️' },
  // 空间留言
  { id: 'spot-001', type: 'spatial', name: '巷口大树', desc: '南京老城区的银杏树下', icon: '🌳' },
  { id: 'spot-002', type: 'spatial', name: '咖啡角落', desc: '一个适合发呆的咖啡店', icon: '☕' },
  { id: 'spot-003', type: 'spatial', name: '天桥漂流', desc: '深夜加班族的天桥', icon: '🌉' },
];

function getQRContent(preset: QRPreset): string {
  if (preset.type === 'device') {
    return generateDeviceQR(preset.id, preset.deviceType!, preset.name);
  }
  return generateSpatialQR(preset.id, preset.name, preset.desc);
}

/**
 * QR码生成器 - 全部二维码网格铺开
 * 
 * 所有设备和空间留言的二维码同时展示，
 * 方便测试多码同时渲染的效果
 */
export const QRGenerator: React.FC = () => {
  return (
    <div className="qr-generator">
      <div className="qr-gen-header">
        <h1>🔲 AR 二维码测试墙</h1>
        <p className="qr-gen-subtitle">所有二维码同时展示，用手机扫描测试多码渲染</p>
      </div>

      {/* 设备二维码 */}
      <div className="qr-grid-section">
        <h3>🏠 设备面板</h3>
        <div className="qr-grid">
          {ALL_PRESETS.filter(p => p.type === 'device').map((preset) => (
            <QRGridItem key={preset.id} preset={preset} />
          ))}
        </div>
      </div>

      {/* 空间留言二维码 */}
      <div className="qr-grid-section">
        <h3>💬 空间留言</h3>
        <div className="qr-grid">
          {ALL_PRESETS.filter(p => p.type === 'spatial').map((preset) => (
            <QRGridItem key={preset.id} preset={preset} />
          ))}
        </div>
      </div>

      {/* 使用说明 */}
      <div className="usage-guide">
        <h3>📱 使用方法</h3>
        <ol>
          <li>在电脑/平板上打开此页面，展示二维码墙</li>
          <li>用手机摄像头扫描，测试单码和多码效果</li>
          <li>从不同角度扫描，面板会跟随透视变化</li>
          <li>AI Agent 会自动分析设备状态并生成建议</li>
        </ol>
      </div>
    </div>
  );
};

/** 单个 QR 网格项 */
const QRGridItem: React.FC<{ preset: QRPreset }> = ({ preset }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrContent = getQRContent(preset);

  const renderQR = useCallback(async () => {
    if (!canvasRef.current) return;
    try {
      await QRCode.toCanvas(canvasRef.current, qrContent, {
        width: 160,
        margin: 1,
        color: { dark: '#000000', light: '#ffffff' },
        errorCorrectionLevel: 'M',
      });
    } catch (err) {
      console.error('QR render failed:', err);
    }
  }, [qrContent]);

  useEffect(() => {
    renderQR();
  }, [renderQR]);

  return (
    <div className="qr-grid-item">
      <div className="qr-item-header">
        <span className="qr-item-icon">{preset.icon}</span>
        <div className="qr-item-info">
          <span className="qr-item-name">{preset.name}</span>
          <span className="qr-item-id">{preset.id}</span>
        </div>
      </div>
      <canvas ref={canvasRef} className="qr-item-canvas" />
      <span className="qr-item-protocol">{qrContent}</span>
    </div>
  );
};
