/**
 * 🗂️ Interaction Slice - 交互模式状态
 * 
 * 包含:
 * - interactionMode: 五种交互模式
 * - focusedPanelId: 当前聚焦面板
 * - agentHint: 待机状态提示
 * - interactionSettings: 交互行为配置
 */

export type InteractionMode = 'idle' | 'panel_select' | 'panel_focus' | 'panel_immersive' | 'dock_browse';

export interface InteractionSettings {
  longPressDurationMs: number;
  silentPushInNonIdle: boolean;
  resumePushAfterExit: boolean;
  hidePushInDockBrowse: boolean;
}

export const DEFAULT_INTERACTION_SETTINGS: InteractionSettings = {
  longPressDurationMs: 1000,
  silentPushInNonIdle: true,
  resumePushAfterExit: true,
  hidePushInDockBrowse: true,
};

export interface InteractionSliceState {
  interactionMode: InteractionMode;
  focusedPanelId: string | null;
  agentHint: string | null;
  interactionSettings: InteractionSettings;
}

export interface InteractionSliceActions {
  focusPanel: (panelId: string) => void;
  unfocusPanel: () => void;
  handleLeftClick: () => void;
  handleRightClick: () => void;
  handleSwipeUp: () => void;
  handleSwipeDown: () => void;
  dismissAgentHint: () => void;
  updateInteractionSettings: (patch: Partial<InteractionSettings>) => void;
  enterImmersiveMode: () => void;
  exitImmersiveMode: () => void;
}

export type InteractionSlice = InteractionSliceState & InteractionSliceActions;

export const INTERACTION_SLICE_DEFAULTS: InteractionSliceState = {
  interactionMode: 'idle',
  focusedPanelId: null,
  agentHint: null,
  interactionSettings: { ...DEFAULT_INTERACTION_SETTINGS },
};
