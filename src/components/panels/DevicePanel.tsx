import React from 'react';
import type { DevicePanelPayload } from '../../types';
import './panels.css';

interface DevicePanelProps {
  payload: DevicePanelPayload;
  expanded: boolean;
  onToggleExpand: () => void;
  onDismiss: () => void;
}

const DEVICE_ICONS: Record<string, string> = {
  air_conditioner: '❄',
  air_purifier: '🌬️',
  robot_vacuum: '🤖',
  smart_speaker: '🔊',
  nas: '💾',
  server: '🖥️',
  ups: '🔋',
  generic: '📱',
};

/**
 * 设备状态面板
 * 
 * 对应计划书 Story1:
 * 扫视空调(贴有AR二维码) → 浮现半透明卡片:
 * 制冷模式 · 26°C · 功耗 680W · 滤网寿命 72%
 */
export const DevicePanel: React.FC<DevicePanelProps> = ({
  payload,
  expanded,
  onToggleExpand,
  onDismiss,
}) => {
  const { device, suggestions } = payload;
  const { status } = device;
  const icon = DEVICE_ICONS[device.type] || '📱';

  const showClimate = expanded && device.type === 'air_conditioner' &&
    status.metrics.temperature != null && status.metrics.targetTemp != null;
  const hasAlerts = status.alerts.length > 0;
  const criticalAlerts = status.alerts.filter((a) => a.level === 'critical');
  const warningAlerts = status.alerts.filter((a) => a.level === 'warning');

  return (
    <div
      className={`glass-panel device-panel ${expanded ? 'expanded' : ''} ${
        criticalAlerts.length > 0 ? 'alert-critical' : warningAlerts.length > 0 ? 'alert-warning' : ''
      }`}
      onClick={onToggleExpand}
    >
      {/* 关闭按钮 */}
      <button aria-label="关闭设备" className="panel-close" onClick={(e) => { e.stopPropagation(); onDismiss(); }}>
        ✕
      </button>

      {/* 折叠状态: 紧凑信息卡 */}
      <div className="panel-header">
        <span className="device-icon">{icon}</span>
        <div className="device-info">
          <span className="device-name">{device.name}</span>
          <span className="device-status-dot" data-online={status.online}>
            {status.online ? '在线' : '离线'}
          </span>
        </div>
      </div>

      {/* 关键指标条 */}
      {showClimate ? (
        <div className="climate-readout">
          <div>当前温度<strong>{status.metrics.temperature}°C</strong></div>
          <span aria-hidden="true">→</span>
          <div>目标温度<strong>{status.metrics.targetTemp}°C</strong></div>
        </div>
      ) : <div className="metrics-bar">{renderQuickMetrics(device.type, status.metrics)}</div>}

      {/* 告警提示 */}
      {hasAlerts && (
        <div className="alerts-section">
          {status.alerts.map((alert, i) => (
            <div key={i} className={`alert-item alert-${alert.level}`}>
              <span className="alert-icon">
                {alert.level === 'critical' ? '🔴' : alert.level === 'warning' ? '⚠️' : 'ℹ️'}
              </span>
              <span className="alert-text">{alert.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* 展开状态: 详细信息和Agent建议 */}
      {expanded && (
        <div className="panel-expanded-content">
          {/* 详细指标 */}
          <div className="metrics-detail">
            {Object.entries(status.metrics).filter(([key]) => !showClimate || !['temperature','targetTemp'].includes(key)).map(([key, value]) => (
              <div key={key} className="metric-row">
                <span className="metric-label">{formatMetricLabel(key)}</span>
                <span className="metric-value">{formatMetricValue(key, value)}</span>
              </div>
            ))}
          </div>

          {/* Agent 建议 */}
          {suggestions.length > 0 && (
            <div className="suggestions-section">
              <div className="suggestions-title">💡 Agent 建议</div>
              {suggestions.map((s) => (
                <div
                  key={s.id}
                  className="suggestion-item"
                  onClick={(e) => {
                    e.stopPropagation();
                    s.action();
                  }}
                >
                  <span className="suggestion-icon">{s.icon}</span>
                  <span className="suggestion-text">{s.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 展开提示 */}
      {!expanded && (
        <div className="expand-hint">查看设备详情  ›</div>
      )}
    </div>
  );
};

// ---- Helpers ----

function renderQuickMetrics(type: string, metrics: Record<string, string | number | boolean>) {
  switch (type) {
    case 'air_conditioner':
      if ((metrics.targetTemp ?? metrics.temperature) == null || metrics.power == null) {
        return <span className="quick-metric">暂无完整温控数据</span>;
      }
      return (
        <>
          <span className="quick-metric">{metrics.mode}</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">{metrics.targetTemp ?? metrics.temperature}°C</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">{metrics.power}W</span>
        </>
      );
    case 'air_purifier':
      return (
        <>
          <span className="quick-metric">PM2.5: {metrics.pm25}</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">滤芯 {metrics.filterLife}%</span>
        </>
      );
    case 'robot_vacuum':
      return (
        <>
          <span className="quick-metric">{metrics.status}</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">尘盒 {metrics.dustBin}%</span>
        </>
      );
    case 'nas':
      return (
        <>
          <span className="quick-metric">CPU {metrics.cpu}%</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">MEM {metrics.memory}%</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">DISK {metrics.disk}%</span>
        </>
      );
    case 'server':
      return (
        <>
          <span className="quick-metric highlight-danger">CPU {metrics.cpu}%</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric highlight-danger">MEM {metrics.memory}%</span>
          <span className="quick-metric-divider">·</span>
          <span className="quick-metric">Pods {metrics.pods}</span>
        </>
      );
    default:
      return Object.entries(metrics).slice(0, 3).map(([k, v], i) => (
        <React.Fragment key={k}>
          {i > 0 && <span className="quick-metric-divider">·</span>}
          <span className="quick-metric">{String(v)}</span>
        </React.Fragment>
      ));
  }
}

function formatMetricLabel(key: string): string {
  const labels: Record<string, string> = {
    mode: '模式',
    temperature: '当前温度',
    targetTemp: '目标温度',
    power: '功耗',
    filterLife: '滤芯寿命',
    humidity: '湿度',
    pm25: 'PM2.5',
    fanSpeed: '风速',
    battery: '电量',
    status: '状态',
    lastClean: '上次清扫',
    dustBin: '尘盒',
    area: '清扫面积',
    todayCommands: '今日指令',
    lastCommand: '最近指令',
    volume: '音量',
    cpu: 'CPU',
    memory: '内存',
    disk: '磁盘',
    uploadSpeed: '上传速度',
    downloadSpeed: '下载速度',
    raidStatus: 'RAID 状态',
    pods: 'Pods',
    restarts: '重启次数',
  };
  return labels[key] || key;
}

function formatMetricValue(key: string, value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (key === 'temperature' || key === 'targetTemp') return `${value}°C`;
  if (key === 'power') return `${value}W`;
  if (key === 'humidity') return `${value}%`;
  if (key === 'filterLife' || key === 'cpu' || key === 'memory' || key === 'disk' || key === 'dustBin' || key === 'battery')
    return `${value}%`;
  if (key === 'volume') return `${value}%`;
  return String(value);
}
