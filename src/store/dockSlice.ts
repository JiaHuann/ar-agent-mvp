/**
 * 🗂️ Dock Slice - Dock 栏状态
 * 
 * 包含:
 * - dockVisible / dockActiveApp / dockSelectedIndex
 * - dockBadges / dockAppContents
 * - agentMode: normal | silent | interest
 */

export type AgentMode = 'normal' | 'silent' | 'interest';

export interface DockSliceState {
  agentMode: AgentMode;
  _modePreview: AgentMode | null;
  _dockAppOptionIndex: number;
  dockVisible: boolean;
  dockActiveApp: string | null;
  dockSelectedIndex: number;
  dockUserHidden: boolean;
  dockBadges: Record<string, number>;
  dockAppContents: Record<string, Array<{ icon: string; title: string; subtitle: string }>>;
}

export interface DockSliceActions {
  setAgentMode: (mode: AgentMode) => void;
  toggleDock: () => void;
  showDock: () => void;
  hideDock: () => void;
  setDockActiveApp: (appId: string | null) => void;
  updateDockBadge: (appId: string, count: number) => void;
  updateDockAppContent: (appId: string, items: Array<{ icon: string; title: string; subtitle: string }>) => void;
  enterDockBrowse: () => void;
  exitDockBrowse: () => void;
}

export type DockSlice = DockSliceState & DockSliceActions;

export const DOCK_SLICE_DEFAULTS: DockSliceState = {
  agentMode: 'normal',
  _modePreview: null,
  _dockAppOptionIndex: 0,
  dockVisible: true,
  dockActiveApp: null,
  dockSelectedIndex: 0,
  dockUserHidden: false,
  dockBadges: {},
  dockAppContents: {},
};

// 🔥 Dock App 列表（Store 和 AppDock 组件共用）
export const DOCK_APP_IDS = ['social', 'schedule', 'mode', 'me'] as const;
