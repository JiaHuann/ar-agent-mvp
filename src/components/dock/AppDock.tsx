import React from 'react';
import { useAppStore, DOCK_APP_IDS } from '../../store';
import './AppDock.css';

/**
 * 🔥 应用 Dock 栏（纯模拟键交互，无触屏点击）
 * 
 * 所有操作通过 L/R/U/D 模拟键进行：
 * - idle 时 L/R → 进入 dock_browse 模式
 * - dock_browse 时 L/R → 切换高亮 App
 * - dock_browse 时 U → 打开高亮 App 的卡片
 * - dock_browse 时 D → 关闭卡片 / 退出 Dock
 * - Agent 可通过 dock_control Tool 全权控制
 */

interface DockApp {
  id: string;
  name: string;
  icon: string;
  defaultBadge: number;
  description: string;
}

const DOCK_APPS: DockApp[] = [
  { id: 'social', name: '社交', icon: 'chat', defaultBadge: 0, description: '消息中心' },
  { id: 'schedule', name: '日程', icon: 'calendar', defaultBadge: 0, description: '日程管理' },
  { id: 'mode', name: '模式', icon: 'mode', defaultBadge: 0, description: 'Agent 运行模式' },
  { id: 'me', name: '我', icon: 'user', defaultBadge: 0, description: '个人中心' },
];

/** 🔥 缺陷四: 透明 outline SVG 图标 */
const DockSvgIcon: React.FC<{ name: string; size?: number; color?: string }> = ({
  name,
  size = 20,
  color = 'rgba(255, 255, 255, 0.7)',
}) => {
  const strokeWidth = 1.5;
  const props = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

  switch (name) {
    case 'chat':
      return (
        <svg {...props}>
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case 'mode':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'user':
      return (
        <svg {...props}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    default:
      return <span style={{ fontSize: size }}>{name}</span>;
  }
};

export const AppDock: React.FC = () => {
  const dockVisible = useAppStore((s) => s.dockVisible);
  const dockActiveApp = useAppStore((s) => s.dockActiveApp);
  const dockBadges = useAppStore((s) => s.dockBadges);
  const dockSelectedIndex = useAppStore((s) => s.dockSelectedIndex);
  const interactionMode = useAppStore((s) => s.interactionMode);

  // 是否处于 Dock 浏览模式
  const isDockBrowse = interactionMode === 'dock_browse';

  // 获取 app 的 badge 数（优先从 store 读取，否则用默认值）
  const getBadge = (app: DockApp): number => {
    return dockBadges[app.id] !== undefined ? dockBadges[app.id] : app.defaultBadge;
  };

  // 当前高亮的 App ID
  const highlightedAppId = isDockBrowse ? DOCK_APP_IDS[dockSelectedIndex] : null;

  return (
    <>
      {/* 🔥 Dock 状态提示（dock_browse 模式时显示操作提示） */}
      {isDockBrowse && !dockActiveApp && (
        <div className="dock-browse-hint">
          <span className="dock-hint-text">◀▶ 切换应用 · ▲ 打开 · ▼ 退出</span>
        </div>
      )}
      {isDockBrowse && dockActiveApp && (
        <div className="dock-browse-hint">
          <span className="dock-hint-text">◀▶ 选项 · ▲ 确认 · ▼ 关闭 · 长按▲ 沉浸</span>
        </div>
      )}

      {/* Dock 主体 */}
      <div className={`app-dock ${dockVisible ? 'dock-visible' : 'dock-hidden'}`}>
        {/* 所有 App 水平排列 */}
        <div className="dock-apps-row">
          {DOCK_APPS.map((app, index) => (
            <DockIcon
              key={app.id}
              app={app}
              badge={getBadge(app)}
              isActive={dockActiveApp === app.id}
              isHighlighted={highlightedAppId === app.id}
              isDockBrowse={isDockBrowse}
            />
          ))}
        </div>

        {/* 活跃 App 的弹出卡片 */}
        {dockActiveApp && (
          <DockAppCard
            app={DOCK_APPS.find(a => a.id === dockActiveApp)!}
          />
        )}
      </div>
    </>
  );
};

/** Dock 图标（纯展示，无点击，SVG outline 图标） */
const DockIcon: React.FC<{
  app: DockApp;
  badge: number;
  isActive: boolean;
  isHighlighted: boolean;
  isDockBrowse: boolean;
}> = ({ app, badge, isActive, isHighlighted, isDockBrowse }) => {
  // 🔥 缺陷四: 图标颜色随状态变化
  const iconColor = isHighlighted
    ? 'rgba(84, 160, 255, 0.95)'
    : isActive
      ? 'rgba(84, 160, 255, 0.8)'
      : 'rgba(255, 255, 255, 0.6)';

  return (
    <div
      className={`dock-icon ${isActive ? 'dock-icon-active' : ''} ${isHighlighted ? 'dock-icon-highlighted' : ''} ${isDockBrowse ? 'dock-browsing' : ''}`}
    >
      <span className="dock-icon-svg">
        <DockSvgIcon name={app.icon} size={20} color={iconColor} />
      </span>
      {badge > 0 && (
        <span className="dock-badge">{badge > 99 ? '99+' : badge}</span>
      )}
      <span className="dock-icon-name">{app.name}</span>
      {/* 高亮指示器 */}
      {isHighlighted && <span className="dock-highlight-ring" />}
    </div>
  );
};

/** App 弹出卡片（纯展示，无关闭按钮点击） */
const DockAppCard: React.FC<{
  app: DockApp;
}> = ({ app }) => {
  // 🔥 优先使用 Agent 动态更新的内容，否则用默认 mock
  const dockAppContents = useAppStore((s) => s.dockAppContents);
  const agentMode = useAppStore((s) => s.agentMode);
  const modePreview = useAppStore((s) => (s as any)._modePreview);
  const optionIndex = useAppStore((s) => (s as any)._dockAppOptionIndex);
  const dynamicContent = dockAppContents[app.id];

  // 🔥 mode App 使用特殊卡片
  if (app.id === 'mode') {
    return (
      <div className="dock-app-card">
        <div className="dock-card-header">
          <span className="dock-card-icon">{app.icon}</span>
          <span className="dock-card-title">Agent 模式</span>
          <span className="dock-card-hint">▼ 关闭</span>
        </div>
        <div className="dock-card-body">
          <ModeCardItem
            icon="✦"
            title="Agent 模式"
            subtitle="主动推送通知、决策面板"
            isActive={agentMode === 'normal'}
            isPreview={modePreview === 'normal'}
          />
          <ModeCardItem
            icon="🔇"
            title="静默模式"
            subtitle="暂停所有主动推送"
            isActive={agentMode === 'silent'}
            isPreview={modePreview === 'silent'}
          />
          <ModeCardItem
            icon="🔭"
            title="兴趣模式"
            subtitle="基于兴趣推送知识卡片"
            isActive={agentMode === 'interest'}
            isPreview={modePreview === 'interest'}
          />
          <div className="dock-card-item" style={{ opacity: 0.5, justifyContent: 'center', paddingTop: 4 }}>
            <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>
              ◀ ▶ 选择 · ▲ 确认 · ▼ 关闭
            </span>
          </div>
        </div>
      </div>
    );
  }

  const content = dynamicContent && dynamicContent.length > 0
    ? dynamicContent
    : getMockContent(app.id);

  return (
    <div className="dock-app-card">
      <div className="dock-card-header">
        <span className="dock-card-icon">{app.icon}</span>
        <span className="dock-card-title">{app.name}</span>
        {dynamicContent && dynamicContent.length > 0 && (
          <span className="dock-card-live-badge">LIVE</span>
        )}
        <span className="dock-card-hint">▼ 关闭</span>
      </div>
      <div className="dock-card-body">
        {content.map((item, i) => (
          <div key={i} className={`dock-card-item ${i === optionIndex ? 'dock-option-selected' : ''}`}>
            <span className="dock-card-item-icon">{item.icon}</span>
            <div className="dock-card-item-info">
              <span className="dock-card-item-title">{item.title}</span>
              <span className="dock-card-item-sub">{item.subtitle}</span>
            </div>
            {i === optionIndex && (
              <span className="dock-option-arrow">▶</span>
            )}
          </div>
        ))}
        {content.length > 1 && (
          <div className="dock-card-item" style={{ opacity: 0.5, justifyContent: 'center', paddingTop: 4 }}>
            <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>
              ◀ ▶ 选择 · ▲ 确认 · ▼ 关闭
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

/** 🔥 模式切换卡片的选项行 */
const ModeCardItem: React.FC<{
  icon: string;
  title: string;
  subtitle: string;
  isActive: boolean;
  isPreview?: boolean;
}> = ({ icon, title, subtitle, isActive, isPreview }) => (
  <div className={`dock-card-item ${isActive ? 'dock-mode-active' : 'dock-mode-inactive'} ${isPreview && !isActive ? 'dock-mode-preview' : ''}`}>
    <span className="dock-card-item-icon">{icon}</span>
    <div className="dock-card-item-info">
      <span className="dock-card-item-title">{title}</span>
      <span className="dock-card-item-sub">{subtitle}</span>
    </div>
    {isActive && (
      <span className="dock-mode-check">✓</span>
    )}
    {isPreview && !isActive && (
      <span className="dock-mode-check" style={{ opacity: 0.5 }}>→</span>
    )}
  </div>
);

function getMockContent(appId: string): Array<{ icon: string; title: string; subtitle: string }> {
  switch (appId) {
    case 'social':
      return [
        { icon: '💬', title: '暂无消息', subtitle: '消息将由 Agent 动态更新' },
      ];
    case 'schedule':
      return [
        { icon: '📅', title: '暂无日程', subtitle: '可通过 Agent 对话添加日程' },
      ];
    case 'me':
      return [
        { icon: '👤', title: '个人中心', subtitle: '数据由 Agent 自动采集' },
      ];
    default:
      return [];
  }
}
