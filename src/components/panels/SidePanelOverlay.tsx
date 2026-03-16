import React, { useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '../../store';
import { useSpatialHover } from '../../hooks/useSpatialHover';
import type { SidePanel, SidePanelContent } from '../../types';
import './SidePanelOverlay.css';

/**
 * 🔥 侧边透视面板叠加层
 * 
 * 在屏幕左右两侧渲染 Agent 弹出的透视面板
 * - 左侧面板向右倾斜 (rotateY 正值)
 * - 右侧面板向左倾斜 (rotateY 负值)
 * - 毛玻璃半透明效果
 * - 符合交互宪章：左右键导航，上滑确认，下滑关闭
 */
export const SidePanelOverlay: React.FC = () => {
  const sidePanels = useAppStore((s) => s.sidePanels);
  const focusedSidePanelId = useAppStore((s) => s.focusedSidePanelId);
  const interactionMode = useAppStore((s) => s.interactionMode);
  const toggleSidePanelExpand = useAppStore((s) => s.toggleSidePanelExpand);
  const sidePanelsVisible = useAppStore((s) => s.sidePanelsVisible);
  const focusedPanelScrollOffset = useAppStore((s) => s.focusedPanelScrollOffset);
  const spatialHoverEnabled = useAppStore((s) => s.spatialHoverEnabled);
  const updateCurrentOrientation = useAppStore((s) => s.updateCurrentOrientation);

  const isImmersive = interactionMode === 'panel_immersive';
  const leftPanels = sidePanels.filter(p => p.side === 'left' && p.animationState !== 'hidden');
  const rightPanels = sidePanels.filter(p => p.side === 'right' && p.animationState !== 'hidden');

  // 🔥 空间悬停 Hook
  const { getOffset, getCurrentOrientation } = useSpatialHover();

  // 🔥 每帧更新传感器朝向到 Store（供 showSidePanel 锁定锚点用）
  useEffect(() => {
    let rafId: number;
    const tick = () => {
      const ori = getCurrentOrientation();
      updateCurrentOrientation(ori);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [getCurrentOrientation, updateCurrentOrientation]);

  return (
    <div className={`side-panel-overlay ${!sidePanelsVisible ? 'sp-hidden' : ''} ${isImmersive ? 'sp-immersive-mode' : ''}`}>
      {/* 🔥 沉浸模式暗背景 */}
      {isImmersive && <div className="sp-immersive-backdrop" />}
      {/* 左侧面板容器 */}
      {leftPanels.length > 0 && (
        <div className="side-panel-container side-left">
          {leftPanels.map((panel, idx) => (
            <SidePanelCard
              key={panel.id}
              panel={panel}
              index={idx}
              isFocused={panel.id === focusedSidePanelId}
              interactionMode={interactionMode}
              onToggleExpand={() => toggleSidePanelExpand(panel.id)}
              scrollOffset={panel.id === focusedSidePanelId ? focusedPanelScrollOffset : 0}
              spatialHoverEnabled={spatialHoverEnabled}
              getOffset={getOffset}
            />
          ))}
        </div>
      )}

      {/* 右侧面板容器 */}
      {rightPanels.length > 0 && (
        <div className="side-panel-container side-right">
          {rightPanels.map((panel, idx) => (
            <SidePanelCard
              key={panel.id}
              panel={panel}
              index={idx}
              isFocused={panel.id === focusedSidePanelId}
              interactionMode={interactionMode}
              onToggleExpand={() => toggleSidePanelExpand(panel.id)}
              scrollOffset={panel.id === focusedSidePanelId ? focusedPanelScrollOffset : 0}
              spatialHoverEnabled={spatialHoverEnabled}
              getOffset={getOffset}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * 单个侧边面板卡片
 */
const SidePanelCard: React.FC<{
  panel: SidePanel;
  index: number;
  isFocused: boolean;
  interactionMode: string;
  onToggleExpand: () => void;
  scrollOffset: number;
  spatialHoverEnabled: boolean;
  getOffset: (anchor: any) => { x: number; y: number };
}> = ({ panel, index: _index, isFocused, interactionMode, onToggleExpand, scrollOffset, spatialHoverEnabled, getOffset }) => {
  const { payload, expanded, animationState, side } = panel;

  // 🔥 空间悬停：用 rAF 每帧更新 transform
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  // 根据面板侧边获取基础 transform（保留原有透视旋转效果）
  const getBaseTransform = useCallback((panelSide: string, isExpanded: boolean) => {
    if (panelSide === 'left') {
      return isExpanded
        ? 'perspective(800px) rotateY(4deg) translateX(6px)'
        : 'perspective(800px) rotateY(8deg) translateX(4px)';
    } else {
      return isExpanded
        ? 'perspective(800px) rotateY(-6deg) translateX(-4px)'
        : 'perspective(800px) rotateY(-12deg) translateX(0)';
    }
  }, []);

  const updateHoverTransform = useCallback(() => {
    if (!cardRef.current) return;

    if (spatialHoverEnabled && panel.spatialAnchor) {
      // 悬停激活：在原有透视旋转基础上叠加传感器偏移
      // 不改变 position，避免面板消失
      const offset = getOffset(panel.spatialAnchor);
      const baseTransform = getBaseTransform(side, expanded);
      cardRef.current.style.transform = `${baseTransform} translate(${offset.x}px, ${offset.y}px)`;
    } else {
      // 悬停关闭：恢复原始 transform（由 CSS 类控制，这里清空内联样式）
      cardRef.current.style.transform = '';
    }

    rafRef.current = requestAnimationFrame(updateHoverTransform);
  }, [spatialHoverEnabled, panel.spatialAnchor, getOffset, getBaseTransform, side, expanded]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(updateHoverTransform);
    return () => cancelAnimationFrame(rafRef.current);
  }, [updateHoverTransform]);

  // 交互状态 CSS 类
  let interactionClass = '';
  if (interactionMode === 'panel_select') {
    interactionClass = isFocused ? 'sp-selected' : 'sp-dimmed';
  } else if (interactionMode === 'panel_focus' && isFocused) {
    interactionClass = 'sp-focused';
  } else if (interactionMode === 'panel_immersive' && isFocused) {
    interactionClass = 'sp-immersive';
  } else if (interactionMode === 'panel_immersive' && !isFocused) {
    interactionClass = 'sp-dimmed';
  }

  // 动画 CSS 类
  const animClass = animationState === 'entering' ? 'sp-entering' :
                    animationState === 'exiting' ? 'sp-exiting' : '';

  return (
    <div
      ref={cardRef}
      className={`side-panel-card side-${side} ${animClass} ${interactionClass} ${expanded ? 'sp-expanded' : ''} ${spatialHoverEnabled ? 'sp-hover-active' : ''}`}
      data-scroll-offset={scrollOffset}
      onClick={onToggleExpand}
    >
      {/* 面板头部 */}
      <div className="sp-header">
        <span className="sp-icon">{payload.icon}</span>
        <span className="sp-title">{payload.title}</span>
        <span className="sp-type-badge">{getContentTypeLabel(payload.contentType)}</span>
        {/* 🔥 悬停状态指示 */}
        {spatialHoverEnabled && panel.spatialAnchor && (
          <span className="sp-hover-badge" title="空间悬停中">⊙</span>
        )}
      </div>

      {/* 面板主内容 - 特性一: 展开后可滚动 */}
      <div className={`sp-body ${expanded ? 'sp-body-expanded' : ''}`}
        style={expanded && scrollOffset !== 0 ? { transform: `translateY(${-scrollOffset}px)` } : undefined}>
        <SidePanelBody content={payload.content} expanded={expanded} />
      </div>

      {/* 展开提示 */}
      {!expanded && payload.expandable && (
        <div className="sp-expand-hint">▲ 展开详情</div>
      )}
    </div>
  );
};

/**
 * 面板内容渲染
 */
const SidePanelBody: React.FC<{
  content: SidePanelContent;
  expanded: boolean;
}> = ({ content, expanded }) => {
  return (
    <>
      {/* 主文本 */}
      <div className="sp-primary">{content.primary}</div>

      {/* 次要文本 */}
      {content.secondary && (
        <div className="sp-secondary">{content.secondary}</div>
      )}

      {/* 进度条 */}
      {content.progress !== undefined && (
        <div className="sp-progress-bar">
          <div
            className="sp-progress-fill"
            style={{ width: `${Math.min(100, content.progress)}%` }}
          />
          <span className="sp-progress-text">{content.progress}%</span>
        </div>
      )}

      {/* 标签 */}
      {content.tags && content.tags.length > 0 && (
        <div className="sp-tags">
          {content.tags.map((tag, i) => (
            <span key={i} className="sp-tag" style={{ borderColor: tag.color, color: tag.color }}>
              {tag.text}
            </span>
          ))}
        </div>
      )}

      {/* 展开时的全部键值对 / 未展开时预览前2条 */}
      {content.items && content.items.length > 0 && (
        <div className="sp-items">
          {(expanded ? content.items : content.items.slice(0, 2)).map((item, i) => (
            <div key={i} className={`sp-item ${item.highlight ? 'sp-item-highlight' : ''}`}>
              {item.icon && <span className="sp-item-icon">{item.icon}</span>}
              <span className="sp-item-label">{item.label}</span>
              <span className="sp-item-value">{item.value}</span>
            </div>
          ))}
          {!expanded && content.items.length > 2 && (
            <div className="sp-more-hint">...还有 {content.items.length - 2} 项</div>
          )}
        </div>
      )}

      {/* 操作按钮 */}
      {expanded && content.actions && content.actions.length > 0 && (
        <div className="sp-actions">
          {content.actions.map((action) => (
            <button
              key={action.id}
              className="sp-action-btn"
              onClick={(e) => { e.stopPropagation(); console.log('[SidePanel] Action:', action.id); }}
            >
              <span>{action.icon}</span>
              <span>{action.text}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
};

function getContentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    info_card: '📋',
    device_detail: '🏠',
    schedule: '📅',
    memory: '🧠',
    suggestion: '💡',
    custom: '✨',
  };
  return labels[type] || '📋';
}
