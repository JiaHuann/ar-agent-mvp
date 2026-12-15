import React, { useEffect, useRef } from 'react';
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


  const isImmersive = interactionMode === 'panel_immersive' && !!focusedSidePanelId;
  const leftPanels = sidePanels.filter(p => p.side === 'left' && p.animationState !== 'hidden' && (!isImmersive || focusedSidePanelId === p.id));
  const rightPanels = sidePanels.filter(p => p.side === 'right' && p.animationState !== 'hidden' && (!isImmersive || focusedSidePanelId === p.id));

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
}> = ({ panel, index: _index, isFocused, interactionMode, onToggleExpand, scrollOffset, spatialHoverEnabled }) => {
  const { payload, expanded, animationState, side } = panel;

  const cardRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useSpatialHover(cardRef, spatialHoverEnabled && interactionMode !== 'panel_immersive');
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = scrollOffset;
  }, [scrollOffset, expanded]);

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

        {/* 🔥 悬停状态指示 */}
        {spatialHoverEnabled && (
          <span className="sp-hover-badge" title="空间悬停已开启">⊙</span>
        )}
      </div>

      {/* 面板主内容 - 特性一: 展开后可滚动 */}
      <div className={`sp-body ${expanded ? 'sp-body-expanded' : ''}`}
        ref={bodyRef}>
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
