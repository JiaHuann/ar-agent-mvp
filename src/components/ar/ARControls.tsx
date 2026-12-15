import React from 'react';
import { useAppStore } from '../../store';
import type { InteractionMode } from '../../store';
import { useControls } from '../../hooks/useControls';
import type { ARPanel, SidePanel } from '../../types';
import './ARControls.css';

/**
 * AR 虚拟控制键
 * 
 * 模拟 AR 眼镜上的四方向交互:
 * - 左键 ◀: 切换上一个面板
 * - 右键 ▶: 切换下一个面板  
 * - 上滑 ▲: 确认/打开面板
 * - 下滑 ▼: 忽略/关闭面板
 */
export const ARControls: React.FC = () => {
  const interactionMode = useAppStore((s) => s.interactionMode);
  const focusedPanelId = useAppStore((s) => s.focusedPanelId);
  const activePanels = useAppStore((s) => s.activePanels);
  const agentHint = useAppStore((s) => s.agentHint);
  const agentReasonings = useAppStore((s) => s.agentReasonings);
  const handleLeftClick = useAppStore((s) => s.handleLeftClick);
  const handleRightClick = useAppStore((s) => s.handleRightClick);
  const handleSwipeUp = useAppStore((s) => s.handleSwipeUp);
  const handleSwipeDown = useAppStore((s) => s.handleSwipeDown);

  const sidePanels = useAppStore((s) => s.sidePanels);
  const focusedSidePanelId = useAppStore((s) => s.focusedSidePanelId);
  const spatialHoverEnabled = useAppStore((s) => s.spatialHoverEnabled);
  const toggleSpatialHover = useAppStore((s) => s.toggleSpatialHover);

  const {up, down} = useControls();
  const dockApp = useAppStore(s => s.dockActiveApp);
  const labels = getButtonLabels(interactionMode, focusedPanelId, activePanels, agentHint, sidePanels, focusedSidePanelId, dockApp);

  return (
    <div className="ar-controls">
      {/* Agent AI 推理文本 - 多条同时显示，不再来回闪烁 */}
      {agentReasonings.length > 0 && (
        <div className="agent-reasoning-list">
          {agentReasonings.map((r) => (
            <div key={r.sourceId} className="agent-reasoning-bar">
              <span className="reasoning-icon">✦</span>
              <span className="reasoning-text">{r.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Agent 建议提示 */}
      {agentHint && interactionMode === 'idle' && (
        <div className="agent-hint-banner">
          <span className="hint-icon">✦</span>
          <span className="hint-text">{agentHint}</span>
        </div>
      )}

      {/* 交互模式指示器 */}
      <div className="mode-indicator">
        <span className={`mode-dot ${interactionMode}`} />
        <span className="mode-label">
          {interactionMode === 'idle' ? '待机' :
           interactionMode === 'panel_select' ? '选择' :
           interactionMode === 'panel_focus' ? '聚焦' :
           interactionMode === 'panel_immersive' ? '沉浸' :
           interactionMode === 'dock_browse' ? 'Dock' : '—'}
        </span>
      </div>

      {/* 🔥 四方向控制区 */}
      <div className="controls-dpad">
        {/* 🔥 上滑 - 短按=上滑，长按=进入沉浸模式 */}
        <button
          className={`control-btn up-btn ${labels.upActive ? 'active' : 'dimmed'}`}
          onPointerDown={e => { if (e.isPrimary && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); up.start(); } }}
          onPointerUp={e => { if (e.isPrimary) up.finish(); }}
          onPointerCancel={up.cancel}
          onLostPointerCapture={up.cancel}
          onClick={e => { if (e.detail === 0) handleSwipeUp(); }}
          disabled={!labels.upActive}
        >
          <span className="btn-icon">▲</span>
          <span className="btn-label">{labels.upLabel}</span>
          <span className="btn-key">U</span>
        </button>

        {/* 中间行: 左 + 状态 + 右 */}
        <div className="controls-middle-row">
          <button
            className={`control-btn left-btn ${labels.leftActive ? 'active' : 'dimmed'}`}
            onClick={handleLeftClick}
            disabled={!labels.leftActive}
          >
            <span className="btn-icon">◀</span>
            <span className="btn-label">{labels.leftLabel}</span>
            <span className="btn-key">L</span>
          </button>

          {/* 中间状态显示 */}
          <div className="controls-center">
            {/* 🔥 中间键：空间悬停开关 - 始终显示 */}
            <button
              className={`control-btn hover-btn ${spatialHoverEnabled ? 'hover-active' : ''}`}
              aria-pressed={spatialHoverEnabled}
              onClick={toggleSpatialHover}
              title={spatialHoverEnabled ? '关闭侧栏悬停' : '开启侧栏悬停'}
            >
              <span className="btn-icon">⊙</span>
              <span className="btn-label">{spatialHoverEnabled ? '侧栏悬停' : '悬停'}</span>
              <span className="btn-key">H</span>
            </button>
          </div>

          <button
            className={`control-btn right-btn ${labels.rightActive ? 'active' : 'dimmed'}`}
            onClick={handleRightClick}
            disabled={!labels.rightActive}
          >
            <span className="btn-icon">▶</span>
            <span className="btn-label">{labels.rightLabel}</span>
            <span className="btn-key">R</span>
          </button>
        </div>

        {/* 🔥 下滑 - 短按=下滑，长按=呼出Agent（优先级最高） */}
        <button
          className={`control-btn down-btn active`}
          onPointerDown={e => { if (e.isPrimary && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); down.start(); } }}
          onPointerUp={e => { if (e.isPrimary) down.finish(); }}
          onPointerCancel={down.cancel}
          onLostPointerCapture={down.cancel}
          onClick={e => { if (e.detail === 0) handleSwipeDown(); }}
        >
          <span className="btn-icon">▼</span>
          <span className="btn-label">{labels.downLabel || '长按问答'}</span>
          <span className="btn-key">D</span>
        </button>
      </div>
    </div>
  );
};

// ---- 按钮标签逻辑 ----

interface ButtonLabels {
  leftLabel: string;
  leftActive: boolean;
  rightLabel: string;
  rightActive: boolean;
  upLabel: string;
  upActive: boolean;
  downLabel: string;
  downActive: boolean;
}

function getButtonLabels(
  mode: InteractionMode,
  focusedPanelId: string | null,
  panels: ARPanel[],
  agentHint: string | null,
  sidePanels: SidePanel[],
  focusedSidePanelId: string | null,
  dockActiveApp: string | null
): ButtonLabels {
  const contentPanels = panels.filter((p) => p.type !== 'notification');
  const activeSidePanels = (sidePanels || []).filter((p) => p.animationState !== 'exiting');
  const totalPanels = contentPanels.length + activeSidePanels.length;

  if (mode === 'idle') {
    const hasPanels = totalPanels > 0;
    return {
      leftLabel: hasPanels ? '选择' : 'Dock',    // 🔥 无面板时 L/R 进入 Dock
      leftActive: true,                            // 始终可用（有面板→选择，无面板→Dock）
      rightLabel: hasPanels ? '选择' : 'Dock',
      rightActive: true,
      upLabel: hasPanels ? '打开' : '—',
      upActive: hasPanels,
      downLabel: agentHint ? '忽略' : '长按问答',  // 🔥 无 hint 时也提示长按可呼出 Agent
      downActive: true,                              // 🔥 始终可用（短按忽略/长按问答）
    };
  }

  if (mode === 'panel_select') {
    return {
      leftLabel: '上一个',
      leftActive: totalPanels > 1,
      rightLabel: '下一个',
      rightActive: totalPanels > 1,
      upLabel: '打开',
      upActive: true,
      downLabel: '忽略',
      downActive: true,
    };
  }

  if (mode === 'dock_browse') {
    // 🔥 Dock 浏览模式的按钮标签

    if (dockActiveApp) {
      // 🔥 Dock 聚焦模式：App 打开后，左右键=选项移动，上键=确定，下键=退出
      return {
        leftLabel: '上一个',      // 左键切换上一个选项
        leftActive: true,
        rightLabel: '下一个',      // 右键切换下一个选项
        rightActive: true,
        upLabel: '确定',           // 上键确认
        upActive: true,
        downLabel: '关闭',        // 下键关闭卡片
        downActive: true,
      };
    }
    return {
      leftLabel: '上一个',       // 切换上一个 App
      leftActive: true,
      rightLabel: '下一个',       // 切换下一个 App
      rightActive: true,
      upLabel: '打开',            // 确认打开选中 App
      upActive: true,
      downLabel: '退出',          // 退出 Dock 浏览
      downActive: true,
    };
  }

  // panel_focus — 同时支持 AR 面板和侧边面板
  const focusedPanel = focusedSidePanelId
    ? activeSidePanels.find((p) => p.id === focusedSidePanelId)
    : focusedPanelId
      ? panels.find((p) => p.id === focusedPanelId)
      : null;

  if (focusedPanel && mode !== 'panel_immersive') {
    return {
      leftLabel: focusedPanel.expanded ? '上滚' : '—',   // 聚焦+展开: L=向上滚动
      leftActive: !!focusedPanel.expanded,
      rightLabel: focusedPanel.expanded ? '下滚' : '—',   // 聚焦+展开: R=向下滚动
      rightActive: !!focusedPanel.expanded,
      upLabel: focusedPanel.expanded ? '选择' : '展开',   // 🔥 已展开→上键=回到选择模式
      upActive: true,
      downLabel: focusedPanel.expanded ? '返回' : '退出',  // 下滑: 先滚回再收起
      downActive: true,
    };
  }

  // panel_immersive — 沉浸模式
  if (mode === 'panel_immersive') {
    return {
      leftLabel: '上滚',
      leftActive: true,
      rightLabel: '下滚',
      rightActive: true,
      upLabel: '上滚',
      upActive: true,
      downLabel: '返回',
      downActive: true,
    };
  }

  return {
    leftLabel: '—',
    leftActive: false,
    rightLabel: '—',
    rightActive: false,
    upLabel: '—',
    upActive: false,
    downLabel: '—',
    downActive: false,
  };
}
