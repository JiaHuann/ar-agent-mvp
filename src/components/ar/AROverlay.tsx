import React, { useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '../../store';
import { useSpatialHover } from '../../hooks/useSpatialHover';
import { DevicePanel } from '../panels/DevicePanel';
import { SpatialMessagePanel } from '../panels/SpatialMessagePanel';
import { NotificationPanel } from '../panels/NotificationPanel';
import type { DevicePanelPayload, SpatialMessagePayload, NotificationPayload, ARPanel } from '../../types';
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
  const spatialHoverEnabled = useAppStore((s) => s.spatialHoverEnabled);

  const { getOffset } = useSpatialHover();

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

        return (
          <ARPanelWrapper
            key={panel.id}
            panel={panel}
            isFocused={isFocused}
            interactionClass={interactionClass}
            spatialHoverEnabled={spatialHoverEnabled}
            getOffset={getOffset}
            onFocus={() => focusPanel(panel.id)}
            onToggleExpand={() => togglePanelExpand(panel.id)}
            onDismiss={() => dismissPanel(panel.id)}
          />
        );
      })}
    </div>
  );
};

/** 单个 AR 面板包装器（支持空间悬停） */
const ARPanelWrapper: React.FC<{
  panel: ARPanel;
  isFocused: boolean;
  interactionClass: string;
  spatialHoverEnabled: boolean;
  getOffset: (anchor: any) => { x: number; y: number };
  onFocus: () => void;
  onToggleExpand: () => void;
  onDismiss: () => void;
}> = ({ panel, isFocused: _isFocused, interactionClass, spatialHoverEnabled, getOffset, onFocus, onToggleExpand, onDismiss }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  const updateTransform = useCallback(() => {
    if (!wrapperRef.current) return;

    let hoverOffsetX = 0;
    let hoverOffsetY = 0;

    if (spatialHoverEnabled && panel.spatialAnchor) {
      const offset = getOffset(panel.spatialAnchor);
      hoverOffsetX = offset.x;
      hoverOffsetY = offset.y;
    }

    wrapperRef.current.style.left = `${panel.position.x}%`;
    wrapperRef.current.style.top = `${panel.position.y}%`;
    wrapperRef.current.style.transform = `
      translate(calc(-50% + ${hoverOffsetX}px), calc(-50% + ${hoverOffsetY}px))
      perspective(800px)
      rotateY(${panel.rotation.y}deg)
      rotateX(${panel.rotation.x}deg)
      scale(${panel.scale})
    `;

    rafRef.current = requestAnimationFrame(updateTransform);
  }, [spatialHoverEnabled, panel.spatialAnchor, panel.position, panel.rotation, panel.scale, getOffset]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(updateTransform);
    return () => cancelAnimationFrame(rafRef.current);
  }, [updateTransform]);

  const animClass =
    panel.animationState === 'entering'
      ? 'panel-enter'
      : panel.animationState === 'exiting'
      ? 'panel-exit'
      : '';

  const style: React.CSSProperties = {
    position: 'absolute',
    transition: panel.animationState === 'idle' && !spatialHoverEnabled
      ? 'left 0.15s ease-out, top 0.15s ease-out, transform 0.15s ease-out'
      : 'none',
  };

  return (
    <div
      ref={wrapperRef}
      className={`ar-panel-wrapper ${animClass} ${interactionClass}`}
      style={style}
      onClick={onFocus}
    >
      {panel.type === 'device' && (
        <DevicePanel
          payload={panel.data.payload as DevicePanelPayload}
          expanded={panel.expanded}
          onToggleExpand={onToggleExpand}
          onDismiss={onDismiss}
        />
      )}
      {panel.type === 'spatial_message' && (
        <SpatialMessagePanel
          payload={panel.data.payload as SpatialMessagePayload}
          expanded={panel.expanded}
          onToggleExpand={onToggleExpand}
          onDismiss={onDismiss}
        />
      )}
      {panel.type === 'notification' && (
        <NotificationPanel
          payload={panel.data.payload as NotificationPayload}
          onDismiss={onDismiss}
        />
      )}
    </div>
  );
};
