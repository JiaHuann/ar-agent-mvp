import React from 'react';
import { useAppStore } from '../../store';
import { DevicePanel } from '../panels/DevicePanel';
import { SpatialMessagePanel } from '../panels/SpatialMessagePanel';
import { NotificationPanel } from '../panels/NotificationPanel';
import type { DevicePanelPayload, SpatialMessagePayload, NotificationPayload } from '../../types';
import './AROverlay.css';

/**
 * AR叠加层
 * 在摄像头画面上叠加半透明的AR面板
 * 面板位置和旋转根据QR码的姿态计算
 * 
 * 交互逻辑:
 * - 点击面板 → 聚焦该面板 (进入 panel_focus 模式)
 * - 聚焦状态下面板高亮边框
 * - 展开/折叠/关闭都由左右键控制
 */
export const AROverlay: React.FC = () => {
  const activePanels = useAppStore((s) => s.activePanels);
  const focusedPanelId = useAppStore((s) => s.focusedPanelId);
  const interactionMode = useAppStore((s) => s.interactionMode);
  const focusPanel = useAppStore((s) => s.focusPanel);
  const dismissPanel = useAppStore((s) => s.dismissPanel);
  const togglePanelExpand = useAppStore((s) => s.togglePanelExpand);

  return (
    <div className="ar-overlay">
      {activePanels.map((panel) => {
        const isFocused = panel.id === focusedPanelId;

        // 根据交互模式决定面板 CSS 类
        let interactionClass = '';
        if (interactionMode === 'panel_select') {
          if (isFocused) {
            interactionClass = 'panel-selected';
          } else if (panel.type !== 'notification') {
            interactionClass = 'panel-dimmed';
          }
        } else if (interactionMode === 'panel_focus' && isFocused) {
          interactionClass = 'panel-focused';
        }

        const style: React.CSSProperties = {
          position: 'absolute',
          left: `${panel.position.x}%`,
          top: `${panel.position.y}%`,
          transform: `
            translate(-50%, -50%)
            perspective(800px)
            rotateY(${panel.rotation.y}deg)
            rotateX(${panel.rotation.x}deg)
            scale(${panel.scale})
          `,
          transformOrigin: 'center center',
          transition: panel.animationState === 'idle'
            ? 'left 0.15s ease-out, top 0.15s ease-out, transform 0.15s ease-out'
            : 'none',
        };

        const animClass =
          panel.animationState === 'entering'
            ? 'panel-enter'
            : panel.animationState === 'exiting'
            ? 'panel-exit'
            : '';

        return (
          <div
            key={panel.id}
            className={`ar-panel-wrapper ${animClass} ${interactionClass}`}
            style={style}
            onClick={() => focusPanel(panel.id)}
          >
            {panel.type === 'device' && (
              <DevicePanel
                payload={panel.data.payload as DevicePanelPayload}
                expanded={panel.expanded}
                onToggleExpand={() => togglePanelExpand(panel.id)}
                onDismiss={() => dismissPanel(panel.id)}
              />
            )}
            {panel.type === 'spatial_message' && (
              <SpatialMessagePanel
                payload={panel.data.payload as SpatialMessagePayload}
                expanded={panel.expanded}
                onToggleExpand={() => togglePanelExpand(panel.id)}
                onDismiss={() => dismissPanel(panel.id)}
              />
            )}
            {panel.type === 'notification' && (
              <NotificationPanel
                payload={panel.data.payload as NotificationPayload}
                onDismiss={() => dismissPanel(panel.id)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};
