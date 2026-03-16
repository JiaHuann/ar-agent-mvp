/**
 * 🗂️ Panel Slice - AR面板 & 侧边面板状态
 * 
 * 包含:
 * - activePanels: AR叠加面板
 * - sidePanels: 左右侧边透视面板
 * - focusedPanelScrollOffset: 聚焦面板滚动偏移
 */

import type { ARPanel, SidePanel, SidePanelPayload } from '../types';

export interface PanelSliceState {
  activePanels: ARPanel[];
  sidePanels: SidePanel[];
  focusedSidePanelId: string | null;
  sidePanelsVisible: boolean;
  focusedPanelScrollOffset: number;
}

export interface PanelSliceActions {
  dismissPanel: (panelId: string) => void;
  togglePanelExpand: (panelId: string) => void;
  showSidePanel: (payload: SidePanelPayload) => void;
  dismissSidePanel: (panelId: string) => void;
  toggleSidePanelExpand: (panelId: string) => void;
  dismissAllSidePanels: () => void;
  toggleSidePanelsVisible: () => void;
  scrollFocusedPanel: (direction: 'up' | 'down') => void;
}

export type PanelSlice = PanelSliceState & PanelSliceActions;

export const PANEL_SLICE_DEFAULTS: PanelSliceState = {
  activePanels: [],
  sidePanels: [],
  focusedSidePanelId: null,
  sidePanelsVisible: true,
  focusedPanelScrollOffset: 0,
};
