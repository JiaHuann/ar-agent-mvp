import React, { useCallback, useRef } from 'react';
import { useAppStore } from '../../store';
import type { InteractionMode } from '../../store';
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

  const onLeftClick = useCallback(() => { handleLeftClick(); }, [handleLeftClick]);
  const onRightClick = useCallback(() => { handleRightClick(); }, [handleRightClick]);

  // 🔥 ▲ 按钮长按检测（短按=上滑，长按=进入沉浸模式）
  const upLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const upLongPressFiredRef = useRef(false);

  const onUpPressStart = useCallback(() => {
    upLongPressFiredRef.current = false;
    const settings = useAppStore.getState().interactionSettings;
    upLongPressTimerRef.current = setTimeout(() => {
      upLongPressFiredRef.current = true;
      const mode = useAppStore.getState().interactionMode;
      if (mode === 'panel_focus' || mode === 'panel_select') {
        console.log('[ARControls] 🔥 长按▲ → 进入沉浸模式');
        if (mode === 'panel_select') {
          useAppStore.getState().handleSwipeUp();
        }
        useAppStore.getState().enterImmersiveMode();
      } else if (mode === 'dock_browse' && useAppStore.getState().dockActiveApp) {
        // 🔥 Dock 聚焦模式：长按上键 → 进入 Dock 沉浸模式
        console.log('[ARControls] 🔥 长按▲ → 进入 Dock 沉浸模式');
        useAppStore.getState().enterImmersiveMode();
      }
    }, settings.longPressDurationMs);
  }, []);

  const onUpPressEnd = useCallback(() => {
    if (upLongPressTimerRef.current) {
      clearTimeout(upLongPressTimerRef.current);
      upLongPressTimerRef.current = null;
    }
    if (!upLongPressFiredRef.current) {
      handleSwipeUp();
    }
    upLongPressFiredRef.current = false;
  }, [handleSwipeUp]);

  const onUpPressCancel = useCallback(() => {
    if (upLongPressTimerRef.current) {
      clearTimeout(upLongPressTimerRef.current);
      upLongPressTimerRef.current = null;
    }
    upLongPressFiredRef.current = false;
  }, []);

  // 🔥 ▼ 按钮长按检测（手机无物理键盘，必须在按钮上实现长按）
  const downLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downLongPressFiredRef = useRef(false);

  const onDownPressStart = useCallback(() => {
    downLongPressFiredRef.current = false;
    const settings = useAppStore.getState().interactionSettings;
    downLongPressTimerRef.current = setTimeout(() => {
      downLongPressFiredRef.current = true;
      // 🔥 长按：直接调 store 方法，toggle Agent 面板（打开/关闭）
      console.log('[ARControls] 🔥 长按▼ → toggle Agent 面板');
      useAppStore.getState().forceOpenAgentChat();
    }, settings.longPressDurationMs);
  }, []);

  const onDownPressEnd = useCallback(() => {
    if (downLongPressTimerRef.current) {
      clearTimeout(downLongPressTimerRef.current);
      downLongPressTimerRef.current = null;
    }
    // 如果长按没触发，执行正常的短按下滑操作
    if (!downLongPressFiredRef.current) {
      handleSwipeDown();
    }
    downLongPressFiredRef.current = false;
  }, [handleSwipeDown]);

  const onDownPressCancel = useCallback(() => {
    if (downLongPressTimerRef.current) {
      clearTimeout(downLongPressTimerRef.current);
      downLongPressTimerRef.current = null;
    }
    downLongPressFiredRef.current = false;
  }, []);

  // 获取当前按钮功能标签
  const labels = getButtonLabels(interactionMode, focusedPanelId, activePanels, agentHint, sidePanels, focusedSidePanelId);

  return (
    <div className="ar-controls">
      {/* Agent AI 推理文本 - 多条同时显示，不再来回闪烁 */}
      {agentReasonings.length > 0 && (
        <div className="agent-reasoning-list">
          {agentReasonings.map((r) => (
            <div key={r.sourceId} className="agent-reasoning-bar">
              <span className="reasoning-icon">🧠</span>
              <span className="reasoning-text">{r.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Agent 建议提示 */}
      {agentHint && interactionMode === 'idle' && (
        <div className="agent-hint-banner">
          <span className="hint-icon">🤖</span>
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
          onTouchStart={onUpPressStart}
          onTouchEnd={onUpPressEnd}
          onTouchCancel={onUpPressCancel}
          onMouseDown={onUpPressStart}
          onMouseUp={onUpPressEnd}
          onMouseLeave={onUpPressCancel}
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
            onClick={onLeftClick}
            disabled={!labels.leftActive}
          >
            <span className="btn-icon">◀</span>
            <span className="btn-label">{labels.leftLabel}</span>
            <span className="btn-key">L</span>
          </button>

          {/* 中间状态显示 */}
          <div className="controls-center">
            {(interactionMode === 'panel_focus' || interactionMode === 'panel_select') && focusedPanelId && (
              <FocusedPanelInfo panelId={focusedPanelId} />
            )}
            {/* 🔥 中间键：空间悬停开关 */}
            {interactionMode !== 'panel_focus' && interactionMode !== 'panel_select' && (
              <button
                className={`control-btn hover-btn ${spatialHoverEnabled ? 'hover-active' : ''}`}
                onClick={toggleSpatialHover}
                title={spatialHoverEnabled ? '关闭空间悬停' : '开启空间悬停'}
              >
                <span className="btn-icon">⊙</span>
                <span className="btn-label">{spatialHoverEnabled ? '悬停中' : '悬停'}</span>
                <span className="btn-key">H</span>
              </button>
            )}
          </div>

          <button
            className={`control-btn right-btn ${labels.rightActive ? 'active' : 'dimmed'}`}
            onClick={onRightClick}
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
          onTouchStart={onDownPressStart}
          onTouchEnd={onDownPressEnd}
          onTouchCancel={onDownPressCancel}
          onMouseDown={onDownPressStart}
          onMouseUp={onDownPressEnd}
          onMouseLeave={onDownPressCancel}
        >
          <span className="btn-icon">▼</span>
          <span className="btn-label">{labels.downLabel || '长按Agent'}</span>
          <span className="btn-key">D</span>
        </button>
      </div>
    </div>
  );
};

/** 聚焦面板的简要信息 */
const FocusedPanelInfo: React.FC<{ panelId: string }> = ({ panelId }) => {
  const panel = useAppStore((s) => s.activePanels.find((p) => p.id === panelId));
  const activePanels = useAppStore((s) => s.activePanels);
  const interactionMode = useAppStore((s) => s.interactionMode);
  if (!panel) return null;

  const contentPanels = activePanels.filter(p => p.type !== 'notification');
  const currentIdx = contentPanels.findIndex(p => p.id === panelId);
  const icon = panel.type === 'device' ? '🏠' : panel.type === 'spatial_message' ? '💬' : '🔔';
  const status = interactionMode === 'panel_select'
    ? `${currentIdx + 1}/${contentPanels.length}`
    : panel.expanded ? '已展开' : '预览中';

  return (
    <div className="focused-info">
      <span className="focused-icon">{icon}</span>
      <span className="focused-status">{status}</span>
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
  panels: any[],
  agentHint: string | null,
  sidePanels?: any[],
  focusedSidePanelId?: string | null
): ButtonLabels {
  const contentPanels = panels.filter((p: any) => p.type !== 'notification');
  const activeSidePanels = (sidePanels || []).filter((p: any) => p.animationState !== 'exiting');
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
      downLabel: agentHint ? '忽略' : '长按Agent',  // 🔥 无 hint 时也提示长按可呼出 Agent
      downActive: true,                              // 🔥 始终可用（短按忽略/长按Agent）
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
    const dockActiveApp = useAppStore.getState().dockActiveApp;
    if (dockActiveApp) {
      // 🔥 Dock 聚焦模式：App 打开后，左右键=选项移动，上键=确定，下键=退出
      return {
        leftLabel: '◀选项',      // 左键切换上一个选项
        leftActive: true,
        rightLabel: '选项▶',      // 右键切换下一个选项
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
    ? activeSidePanels.find((p: any) => p.id === focusedSidePanelId)
    : focusedPanelId
      ? panels.find((p: any) => p.id === focusedPanelId)
      : null;

  if (focusedPanel) {
    return {
      leftLabel: focusedPanel.expanded ? '▲滚' : '—',   // 聚焦+展开: L=向上滚动
      leftActive: !!focusedPanel.expanded,
      rightLabel: focusedPanel.expanded ? '▼滚' : '—',   // 聚焦+展开: R=向下滚动
      rightActive: !!focusedPanel.expanded,
      upLabel: focusedPanel.expanded ? '选择' : '展开',   // 🔥 已展开→上键=回到选择模式
      upActive: true,
      downLabel: focusedPanel.expanded ? '▼滚/退' : '退出',  // 下滑: 先滚回再收起
      downActive: true,
    };
  }

  // panel_immersive — 沉浸模式
  if (mode === 'panel_immersive') {
    return {
      leftLabel: '▲滚',
      leftActive: true,
      rightLabel: '▼滚',
      rightActive: true,
      upLabel: '▲滚',
      upActive: true,
      downLabel: '退出沉浸',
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
