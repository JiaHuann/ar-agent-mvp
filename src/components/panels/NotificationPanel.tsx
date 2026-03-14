import React from 'react';
import type { NotificationPayload } from '../../types';
import './panels.css';

interface NotificationPanelProps {
  payload: NotificationPayload;
  onDismiss: () => void;
}

/**
 * Agent 主动推送通知面板
 * 
 * 显示 Agent 基于环境感知主动生成的通知:
 * - 欢迎消息
 * - 设备告警推送
 * - AI 洞察建议
 * - 空闲时问候
 */
export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  payload,
  onDismiss,
}) => {
  return (
    <div className="glass-panel notification-panel" onClick={onDismiss}>
      <button
        className="panel-close"
        onClick={(e) => { e.stopPropagation(); onDismiss(); }}
      >
        ✕
      </button>
      <div className="notification-header">
        <span className="notification-icon">{payload.icon}</span>
        <span className="notification-title">{payload.title}</span>
      </div>
      <div className="notification-body">{payload.body}</div>
      <div className="notification-dismiss-hint">点击关闭</div>
    </div>
  );
};
