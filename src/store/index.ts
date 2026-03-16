import { create } from 'zustand';
import type { ARPanel, QRDetection, AgentDecision, SpatialMessage, SidePanel, SidePanelPayload } from '../types';
import { ARClaw } from '../agent';
import { v4 as uuid } from 'uuid';
import { parseQRProtocol, getPhysicalSize } from '../utils/qr-protocol';
import { calculatePose, calculatePanelScale } from '../utils/pose-calculator';
import { EventBus, EVENTS } from '../events/event-bus';
import type { InteractionMode, InteractionSettings } from './interactionSlice';
import { DEFAULT_INTERACTION_SETTINGS } from './interactionSlice';

// ============================================================
// 🗂️ Slice 类型重新导出（拆分后的 4 个 Slice）
// ============================================================
export type { InteractionMode, InteractionSettings } from './interactionSlice';
export { DEFAULT_INTERACTION_SETTINGS } from './interactionSlice';
export type { AgentMode } from './dockSlice';
export { DOCK_APP_IDS } from './dockSlice';

interface AppStore {
  // 状态
  isScanning: boolean;
  activePanels: ARPanel[];
  agent: ARClaw;
  currentView: 'camera' | 'qr-generator' | 'settings';

  /** 当前交互模式 */
  interactionMode: InteractionMode;
  /** 当前聚焦的面板 ID */
  focusedPanelId: string | null;
  /** 最近的 Agent 建议提示 (待机状态下显示) */
  agentHint: string | null;
  /** Agent 推理文本列表（按来源分开，不再来回闪烁） */
  agentReasonings: Array<{ sourceId: string; text: string; timestamp: number }>;
  /** 🔥 兼容旧引用 */
  agentReasoning: string | null;

  /** 🔥 交互设置 */
  interactionSettings: InteractionSettings;
  updateInteractionSettings: (patch: Partial<InteractionSettings>) => void;

  /** 🔥 Agent 对话面板展开/收起 (提升到 store 层避免闭包陷阱) */
  agentChatExpanded: boolean;
  setAgentChatExpanded: (expanded: boolean) => void;
  /** 🔥 强制呼出 Agent（长按▼，优先级最高，任何模式） */
  forceOpenAgentChat: () => void;

  /** 🔥 静默推送暂存队列（非idle模式下暂存，退出后弹出） */
  _silentPushBuffer: Array<{ text: string; hint: string; timestamp: number }>;
  /** 🔥 消耗静默推送缓冲 */
  drainSilentPushBuffer: () => void;

  // 最近一次检测数据缓存（用于 AI 回调后重新处理）
  _lastDetections: QRDetection[];
  _lastFrameWidth: number;
  _lastFrameHeight: number;
  /** 🔥 检测结果指纹 (防抖) */
  _lastDetectionFingerprint: string;

  // 操作
  setScanning: (scanning: boolean) => void;
  setCurrentView: (view: 'camera' | 'qr-generator' | 'settings') => void;

  processDetections: (
    detections: QRDetection[],
    frameWidth: number,
    frameHeight: number
  ) => void;

  /** AI 更新回调 - 重新用最近缓存的检测数据刷新面板 */
  refreshPanelsFromAI: (reason: string) => void;

  /** 🔥 注册视觉扫描截图回调 */
  registerCaptureFrame: (callback: () => Promise<string | null>) => void;

  dismissPanel: (panelId: string) => void;
  togglePanelExpand: (panelId: string) => void;
  addSpatialMessage: (anchorId: string, content: string, authorName: string, anonymous: boolean) => void;
  likeMessage: (anchorId: string, messageId: string) => void;
  replyToMessage: (anchorId: string, messageId: string, content: string, authorName: string) => void;

  // ---- 交互系统 ----
  focusPanel: (panelId: string) => void;
  unfocusPanel: () => void;
  handleLeftClick: () => void;
  handleRightClick: () => void;
  /** 🔥 上滑手势 - 确认/打开选中面板 */
  handleSwipeUp: () => void;
  /** 🔥 下滑手势 - 忽略/关闭选中面板 */
  handleSwipeDown: () => void;
  dismissAgentHint: () => void;

  // ---- Agent 对话系统 ----
  /** 🔥 Agent 主动推送消息 (底部显示) */
  agentMessage: { text: string; timestamp: number } | null;
  /** 🔥 Agent 对话历史 */
  agentChatHistory: Array<{ role: 'agent' | 'user'; text: string; timestamp: number }>;
  /** 🔥 发送消息给 Agent */
  sendMessageToAgent: (text: string) => void;
  /** 🔥 清除 Agent 消息 */
  dismissAgentMessage: () => void;

  // ---- 🔥 侧边透视面板系统 ----
  /** 左右两侧面板 */
  sidePanels: SidePanel[];
  /** 当前选中的侧边面板 ID */
  focusedSidePanelId: string | null;
  /** 显示侧边面板 */
  showSidePanel: (payload: SidePanelPayload) => void;
  /** 关闭侧边面板 */
  dismissSidePanel: (panelId: string) => void;
  /** 展开/折叠侧边面板 */
  toggleSidePanelExpand: (panelId: string) => void;
  /** 关闭所有侧边面板 */
  dismissAllSidePanels: () => void;
  /** 🔥 缺陷四: 侧边面板可见性 */
  sidePanelsVisible: boolean;
  toggleSidePanelsVisible: () => void;

  // ---- 🔥 特性一: panel_focus 滚动偏移 ----
  focusedPanelScrollOffset: number;
  scrollFocusedPanel: (direction: 'up' | 'down') => void;

  // ---- 🔥 面板沉浸模式（居中放大） ----
  /** 进入沉浸模式（长按▲，面板居中放大） */
  enterImmersiveMode: () => void;
  /** 退出沉浸模式 */
  exitImmersiveMode: () => void;

  // ---- 🔥 Agent 运行模式 ----
  /** Agent 运行模式: normal=正常(主动推送), silent=静默(不主动推送), interest=兴趣模式(基于兴趣主动推送知识卡片) */
  agentMode: 'normal' | 'silent' | 'interest';
  setAgentMode: (mode: 'normal' | 'silent' | 'interest') => void;
  /** 🔥 Mode App 预览选择(左右键切换时的预览状态，上键确认后才真正生效) */
  _modePreview: 'normal' | 'silent' | 'interest' | null;
  /** 🔥 Dock App 卡片内选项索引（打开App后左右键移动选项） */
  _dockAppOptionIndex: number;

  // ---- 🔥 空间悬停 ----
  /** 空间悬停是否开启（中间键控制） */
  spatialHoverEnabled: boolean;
  /** 切换空间悬停开关 */
  toggleSpatialHover: () => void;
  /** 更新当前设备朝向（由 useSpatialHover Hook 驱动） */
  updateCurrentOrientation: (orientation: { alpha: number; beta: number; gamma: number }) => void;
  /** 当前设备朝向（实时） */
  _currentOrientation: { alpha: number; beta: number; gamma: number };

  // ---- 🔥 特性二: 应用Dock栏（纯模拟键交互） ----
  dockVisible: boolean;
  dockActiveApp: string | null;
  /** Dock 浏览模式下当前高亮的 App 索引 */
  dockSelectedIndex: number;
  /** Dock 是否被用户手动锁定隐藏（手动隐藏后不会被自动显示逻辑覆盖） */
  dockUserHidden: boolean;
  /** Dock 应用的 badge 数据 (appId → badge count) */
  dockBadges: Record<string, number>;
  /** 🔥 Dock App 动态内容 (appId → 内容列表) */
  dockAppContents: Record<string, Array<{ icon: string; title: string; subtitle: string }>>;
  toggleDock: () => void;
  /** 🔥 Agent/系统控制 Dock 显示 */
  showDock: () => void;
  /** 🔥 Agent/系统控制 Dock 隐藏 */
  hideDock: () => void;
  setDockActiveApp: (appId: string | null) => void;
  /** 🔥 Agent 更新 badge（如新消息数） */
  updateDockBadge: (appId: string, count: number) => void;
  /** 🔥 Agent 动态更新 App 卡片内容 */
  updateDockAppContent: (appId: string, items: Array<{ icon: string; title: string; subtitle: string }>) => void;
  /** 🔥 进入 Dock 浏览模式 */
  enterDockBrowse: () => void;
  /** 🔥 退出 Dock 浏览模式 */
  exitDockBrowse: () => void;
}

// 🔥 Dock App 列表（从 dockSlice 导出，此处保留内部引用）
const DOCK_APP_IDS_INTERNAL = ['social', 'schedule', 'mode', 'me'] as const;

/** 🔥 获取 Dock App 默认选项数量（用于左右键导航） */
function _getDockAppOptionCount(appId: string): number {
  switch (appId) {
    case 'mode': return 3;      // Agent / 静默 / 兴趣
    case 'social': return 1;    // 暂无消息
    case 'schedule': return 1;  // 暂无日程
    case 'me': return 1;        // 个人中心
    default: return 1;
  }
}

/** 🔥 获取 Dock App 默认内容选项列表 */
function _getDockAppDefaultContent(appId: string): Array<{ icon: string; title: string; subtitle: string }> {
  switch (appId) {
    case 'social':
      return [{ icon: '💬', title: '暂无消息', subtitle: '消息将由 Agent 动态更新' }];
    case 'schedule':
      return [{ icon: '📅', title: '暂无日程', subtitle: '可通过 Agent 对话添加日程' }];
    case 'me':
      return [{ icon: '👤', title: '个人中心', subtitle: '数据由 Agent 自动采集' }];
    default:
      return [];
  }
}

/** 🔥 执行 Dock App 选项动作 */
function _executeDockAppAction(
  appId: string,
  option: { icon: string; title: string; subtitle: string },
  _optionIdx: number,
  get: () => AppStore,
  _set: (partial: Partial<AppStore> | ((state: any) => Partial<AppStore>)) => void,
): void {
  // 确认选项后，弹出侧边面板展示 App 内容（真正"打开 App"）
  const panelId = `dock-app-${appId}`;
  const sideMap: Record<string, 'left' | 'right'> = {
    social: 'left',
    schedule: 'right',
    me: 'right',
  };
  const side = sideMap[appId] ?? 'left';

  get().showSidePanel({
    type: 'side_panel',
    panelId,
    side,
    contentType: appId === 'schedule' ? 'schedule' : 'info_card',
    title: option.title,
    icon: option.icon,
    content: {
      primary: option.title,
      secondary: option.subtitle || undefined,
    },
    expandable: true,
    autoCloseMs: 0,
  } as any);
}

// 创建 Agent 并注册 AI 回调
const agent = new ARClaw();

// ============================================================
// 🔥 EventBus 解耦：Agent → EventBus → Store
// Agent 通过 EventBus 发布事件，Store 通过 EventBus 订阅
// 避免 Agent 直接 import Store，消除循环依赖
// ============================================================

// 🔭 注册 Agent 模式查询回调（兴趣模式需要）
// 延迟注册，等 store 创建完成后执行
let _agentModeGetterRegistered = false;

// 🔥 Agent → EventBus: AI 更新事件
agent.onAIUpdate((reason: string) => {
  EventBus.emit(EVENTS.AGENT_AI_UPDATE, reason);
});

// 🔥 Agent → EventBus: 侧边面板事件
agent.onSidePanelShow((payload) => {
  EventBus.emit(EVENTS.AGENT_SIDE_PANEL, payload);
});

// 🔥 Agent → EventBus: Dock 控制事件
agent.onDockControlAction((payload) => {
  EventBus.emit(EVENTS.AGENT_DOCK_CONTROL, payload);
});

// 🔥 Agent → EventBus: 主动推送事件
agent.onProactivePushNotification((notification) => {
  EventBus.emit(EVENTS.AGENT_PUSH, notification);
});

export const useAppStore = create<AppStore>((set, get) => {
  // 🔭 注册 Agent 模式查询回调（通过 EventBus 解耦）
  if (!_agentModeGetterRegistered) {
    _agentModeGetterRegistered = true;
    setTimeout(() => {
      // Store → Agent: 提供模式查询能力
      agent.registerAgentModeGetter(() => useAppStore.getState().agentMode);
    }, 0);
  }

  // 🔥 Store 订阅 EventBus: AI 更新 → 刷新面板
  EventBus.on(EVENTS.AGENT_AI_UPDATE, (reason: string) => {
    console.log(`[Store] 🔄 AI 回调触发刷新: ${reason}`);
    get().refreshPanelsFromAI(reason);
  });

  // 🔥 注册 Agent 主动推送回调
  // 缺陷一修复: 通知节流 - 避免多通知同时涌入导致右侧消息不停切换
  let _lastPushTime = 0;
  const PUSH_THROTTLE_MS = 8000; // 8秒节流
  let _pushQueue: Array<{ text: string; hint: string; timestamp: number }> = [];
  let _pushDrainTimer: ReturnType<typeof setTimeout> | null = null;

  const drainPushQueue = () => {
    if (_pushQueue.length === 0) return;
    const next = _pushQueue.shift()!;
    _lastPushTime = Date.now();
    set((state: any) => ({
      agentHint: next.hint || null,
      agentMessage: { text: next.text, timestamp: next.timestamp },
      agentChatHistory: [
        ...state.agentChatHistory.slice(-19),
        { role: 'agent' as const, text: next.text, timestamp: next.timestamp },
      ],
    }));
    // 如果队列中还有消息，延迟继续消费
    if (_pushQueue.length > 0) {
      _pushDrainTimer = setTimeout(drainPushQueue, PUSH_THROTTLE_MS);
    }
  };

  // 🔥 Store 订阅 EventBus: Agent 模式切换事件
  EventBus.on(EVENTS.AGENT_MODE_SWITCH, ({ mode }: { mode: 'normal' | 'silent' | 'interest' }) => {
    console.log(`[Store] 🔄 EventBus 模式切换: ${mode}`);
    if (mode === 'normal' || mode === 'silent' || mode === 'interest') {
      set({ agentMode: mode });
    }
  });

  // 🔥 Store 订阅 EventBus: 侧边面板事件
  EventBus.on(EVENTS.AGENT_SIDE_PANEL, (payload) => {
    console.log(`[Store] 📐 Agent 弹出侧边面板: ${payload.side} - ${payload.title}`);
    get().showSidePanel(payload);
  });

  // 🔥 Store 订阅 EventBus: Dock 控制事件
  EventBus.on(EVENTS.AGENT_DOCK_CONTROL, (payload) => {
    console.log(`[Store] 🔲 Agent Dock 控制: ${payload.action}`);
    switch (payload.action) {
      case 'show': get().showDock(); break;
      case 'hide': get().hideDock(); break;
      case 'open_app': if (payload.app_id) get().setDockActiveApp(payload.app_id); break;
      case 'close_app': get().setDockActiveApp(null); break;
      case 'update_badge': if (payload.app_id) get().updateDockBadge(payload.app_id, payload.badge_count ?? 0); break;
      case 'update_content': if (payload.app_id && payload.content_items) get().updateDockAppContent(payload.app_id, payload.content_items); break;
    }
  });

  // 🔥 Store 订阅 EventBus: 主动推送事件
  EventBus.on(EVENTS.AGENT_PUSH, (notification) => {
    console.log(`[Store] 📢 Agent 主动推送: ${notification.reasoning}`);

    const msgBody = (notification.payload as any).body || '';
    const msgTitle = (notification.payload as any).title || '';
    const agentText = msgTitle ? `${msgTitle}: ${msgBody}` : msgBody;
    const now = Date.now();

    // 🔥 交互设置驱动：非idle模式下是否静默推送
    const { interactionSettings } = get();
    const currentMode = get().interactionMode;
    if (interactionSettings.silentPushInNonIdle && currentMode !== 'idle') {
      console.log(`[Store] 📢 推送静默（当前模式: ${currentMode}），存入历史+缓冲`);
      set((state: any) => ({
        agentChatHistory: [
          ...state.agentChatHistory.slice(-19),
          { role: 'agent' as const, text: agentText, timestamp: now },
        ],
        // 🔥 同时存入静默缓冲，退出模式后弹出
        _silentPushBuffer: interactionSettings.resumePushAfterExit
          ? [...state._silentPushBuffer.slice(-2), { text: agentText, hint: msgBody, timestamp: now }]
          : state._silentPushBuffer,
      }));
      return;
    }

    // 🔥 节流: 距上次推送不到 8 秒，加入队列而非立即显示
    if (now - _lastPushTime < PUSH_THROTTLE_MS) {
      // 队列最多保留 3 条，丢弃最旧的
      if (_pushQueue.length >= 3) _pushQueue.shift();
      _pushQueue.push({ text: agentText, hint: msgBody, timestamp: now });
      // 确保有定时器消费队列
      if (!_pushDrainTimer) {
        const waitMs = PUSH_THROTTLE_MS - (now - _lastPushTime);
        _pushDrainTimer = setTimeout(() => { _pushDrainTimer = null; drainPushQueue(); }, waitMs);
      }
      return;
    }

    // 距上次推送超过 8 秒，立即显示
    _lastPushTime = now;
    set((state: any) => ({
      agentHint: msgBody || null,
      agentMessage: { text: agentText, timestamp: now },
      agentChatHistory: [
        ...state.agentChatHistory.slice(-19),
        { role: 'agent' as const, text: agentText, timestamp: now },
      ],
    }));
  });

  // 🔥 监听 QuickTimer 到时事件（Tool 通过 CustomEvent 触发）
  if (typeof window !== 'undefined') {
    window.addEventListener('agent-timer-fire', ((e: CustomEvent) => {
      const { message, icon, minutes: _minutes } = e.detail || {};
      console.log(`[Store] ⏰ 计时器到时: ${message}`);
      const agentText = `${icon || '⏰'} ${message || '计时器到时了！'}`;
      set((state) => ({
        agentMessage: { text: agentText, timestamp: Date.now() },
        agentChatHistory: [
          ...state.agentChatHistory.slice(-19),
          { role: 'agent' as const, text: agentText, timestamp: Date.now() },
        ],
      }));
    }) as EventListener);
  }

  return {
    isScanning: false,
    activePanels: [],
    agent,
    currentView: 'camera',
    interactionMode: 'idle',
    focusedPanelId: null,
    agentHint: null,
    agentReasonings: [],
    agentReasoning: null,
    agentMessage: null,
    agentChatHistory: [],
    sidePanels: [],
    focusedSidePanelId: null,
    sidePanelsVisible: true,
    focusedPanelScrollOffset: 0,
    agentMode: 'normal' as const,
    _modePreview: null,
    _dockAppOptionIndex: 0,
    dockVisible: true,
    dockActiveApp: null,
    dockSelectedIndex: 0,
    dockUserHidden: false,
    dockBadges: {},
    dockAppContents: {},
    _lastDetections: [],
    _lastFrameWidth: 0,
    _lastFrameHeight: 0,
    _lastDetectionFingerprint: '',
    spatialHoverEnabled: false,
    _currentOrientation: { alpha: 0, beta: 0, gamma: 0 },

    // 🔥 交互设置
    interactionSettings: { ...DEFAULT_INTERACTION_SETTINGS },
    updateInteractionSettings: (patch: Partial<InteractionSettings>) => {
      set((s) => ({ interactionSettings: { ...s.interactionSettings, ...patch } }));
    },

    // 🔥 Agent 面板状态提升到 store
    agentChatExpanded: false,
    setAgentChatExpanded: (expanded: boolean) => set({ agentChatExpanded: expanded }),
    forceOpenAgentChat: () => {
      const current = get().agentChatExpanded;
      console.log(`[Store] 🔥 长按▼ → ${current ? '关闭' : '呼出'} Agent 面板`);
      set({ agentChatExpanded: !current });
    },

    // 🔥 静默推送缓冲
    _silentPushBuffer: [],
    drainSilentPushBuffer: () => {
      const { _silentPushBuffer } = get();
      if (_silentPushBuffer.length === 0) return;
      // 弹出最新的一条
      const latest = _silentPushBuffer[_silentPushBuffer.length - 1];
      set((_state: any) => ({
        agentHint: latest.hint || null,
        agentMessage: { text: latest.text, timestamp: latest.timestamp },
        _silentPushBuffer: [], // 清空缓冲
      }));
      console.log(`[Store] 📢 退出非idle模式，恢复弹出静默推送: ${latest.text.slice(0, 30)}...`);
    },

    setScanning: (scanning) => set({ isScanning: scanning }),
    setCurrentView: (view) => set({ currentView: view }),

    registerCaptureFrame: (callback) => {
      agent.registerCaptureFrame(callback);
    },

    processDetections: (detections, frameWidth, frameHeight) => {
      const { agent: agentInstance } = get();

      // 🔥 防抖: 对比检测结果指纹，相同则只更新位置不重建面板
      const fingerprint = detections
        .map(d => d.data)
        .sort()
        .join('|') + '|' + detections.length;
      const isSameDetection = fingerprint === get()._lastDetectionFingerprint;

      // 缓存最近的检测数据（用于 AI 回调后重新处理）
      set({
        _lastDetections: detections,
        _lastFrameWidth: frameWidth,
        _lastFrameHeight: frameHeight,
        _lastDetectionFingerprint: fingerprint,
      });

      const decisions = agentInstance.process(detections, frameWidth, frameHeight);

      if (isSameDetection) {
        // 🔥 相同检测: 只更新面板位置（pose），不做全量重建
        applyPositionUpdate(set, get, decisions, detections, frameWidth, frameHeight);
      } else {
        // 不同检测: 全量重建面板
        applyDecisions(set, get, decisions, detections, frameWidth, frameHeight);
      }
    },

    /**
     * AI 回调触发 - 用缓存的检测数据重新 process
     * 这样 AI 更新后的建议/分析就能反映到面板上
     */
    refreshPanelsFromAI: (_reason) => {
      const { agent: agentInstance, _lastDetections, _lastFrameWidth, _lastFrameHeight } = get();
      if (_lastDetections.length === 0) return;

      // 🔥 缺陷四修复: 只在内容变化时更新推理文本
      const reasonings = agentInstance.getDecisionEngine().getAllReasonings();
      if (reasonings.length > 0) {
        maybeUpdateReasonings(set, get, reasonings);
      }

      // 重新处理（这次 AI 缓存已经有新数据了）
      const decisions = agentInstance.process(_lastDetections, _lastFrameWidth, _lastFrameHeight);
      applyDecisions(set, get, decisions, _lastDetections, _lastFrameWidth, _lastFrameHeight);
    },

    dismissPanel: (panelId) => {
      const { focusedPanelId } = get();
      set((state) => ({
        activePanels: state.activePanels.map((p) =>
          p.id === panelId ? { ...p, animationState: 'exiting' as const } : p
        ),
      }));
      if (focusedPanelId === panelId) {
        set({ focusedPanelId: null, interactionMode: 'idle' });
      }
      setTimeout(() => {
        set((state) => ({
          activePanels: state.activePanels.filter((p) => p.id !== panelId),
        }));
      }, 300);
    },

    togglePanelExpand: (panelId) => {
      set((state) => ({
        activePanels: state.activePanels.map((p) =>
          p.id === panelId ? { ...p, expanded: !p.expanded } : p
        ),
      }));
    },

    addSpatialMessage: (anchorId, content, authorName, anonymous) => {
      const { agent: agentInstance } = get();
      const message: SpatialMessage = {
        id: uuid(),
        content,
        author: { name: anonymous ? '匿名' : authorName, anonymous },
        location: null,
        anchorQrId: anchorId,
        createdAt: Date.now(),
        likes: 0,
        replies: [],
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        emotion: 'neutral',
        pinned: false,
      };
      agentInstance.addSpatialMessage(anchorId, message);
      set((state) => ({ activePanels: [...state.activePanels] }));
    },

    likeMessage: (anchorId, messageId) => {
      const { agent: agentInstance } = get();
      agentInstance.likeMessage(anchorId, messageId);
      set((state) => ({ activePanels: [...state.activePanels] }));
    },

    replyToMessage: (anchorId, messageId, content, authorName) => {
      const { agent: agentInstance } = get();
      agentInstance.replyToMessage(anchorId, messageId, {
        id: uuid(),
        content,
        author: { name: authorName, anonymous: false },
        createdAt: Date.now(),
        likes: 0,
      });
      set((state) => ({ activePanels: [...state.activePanels] }));
    },

    // ---- 交互系统 ----

    focusPanel: (panelId) => {
      set({
        interactionMode: 'panel_focus',
        focusedPanelId: panelId,
        agentHint: null,
      });
    },

    unfocusPanel: () => {
      set({
        interactionMode: 'idle',
        focusedPanelId: null,
      });
    },

    dismissAgentHint: () => {
      set({ agentHint: null });
    },

    /**
     * 🔥 交互系统 v3 - 五种交互方式清晰分工（宪章级规范）
     * 
     * | 交互       | idle（待机）          | panel_select（选择）  | panel_focus（聚焦）              | dock_browse          |
     * |------------|----------------------|----------------------|----------------------------------|----------------------|
     * | 左键 ◀     | 有面板→进入选择模式   | 切换上一个面板        | 展开时→向上滚动                   | 切换上一个App        |
     * | 右键 ▶     | 有面板→进入选择模式   | 切换下一个面板        | 展开时→向下滚动                   | 切换下一个App        |
     * | 短按 ▼     | 忽略agentHint/消息   | 忽略(关闭)选中面板    | 收起面板→回到选择/待机            | 关闭卡片/退出Dock    |
     * | 上滑 ▲     | 有面板→直接打开首个   | 确认打开选中面板      | 未展开→展开 / 已展开→选择(回到panel_select) | 打开选中App |
     * | 长按▼ 1s   | 呼出Agent面板（最高优先级，任何模式均可触发）                                              |
     * 
     * 🔥 缺陷一修复: dock_browse/panel_focus/panel_select 模式下，Agent 推送不打断用户操作
     */

    handleLeftClick: () => {
      const { interactionMode, focusedPanelId, activePanels, sidePanels, focusedSidePanelId, dockSelectedIndex, dockVisible: _dockVisible, dockActiveApp } = get();
      const contentPanels = activePanels.filter(p => p.type !== 'notification');
      // 🔥 合并侧边面板和内容面板到统一导航序列
      const allNavigable = [
        ...sidePanels.filter(p => p.animationState !== 'exiting').map(p => ({ id: p.id, source: 'side' as const })),
        ...contentPanels.map(p => ({ id: p.id, source: 'ar' as const })),
      ];
      const currentFocusId = focusedSidePanelId || focusedPanelId;

      if (interactionMode === 'idle') {
        if (allNavigable.length > 0) {
          const first = allNavigable[0];
          set({
            interactionMode: 'panel_select',
            focusedPanelId: first.source === 'ar' ? first.id : null,
            focusedSidePanelId: first.source === 'side' ? first.id : null,
            agentHint: null,
          });
        } else {
          // 🔥 没有面板时 → 进入 Dock 浏览模式
          get().enterDockBrowse();
        }
      } else if (interactionMode === 'panel_select') {
        if (allNavigable.length > 0) {
          const currentIdx = allNavigable.findIndex(p => p.id === currentFocusId);
          const prevIdx = (currentIdx - 1 + allNavigable.length) % allNavigable.length;
          const prev = allNavigable[prevIdx];
          set({
            focusedPanelId: prev.source === 'ar' ? prev.id : null,
            focusedSidePanelId: prev.source === 'side' ? prev.id : null,
          });
        }
      } else if (interactionMode === 'panel_focus') {
        // 🔥 聚焦模式下左键 = 向上滚动卡片内容（仅卡片已展开时）
        const panel = focusedSidePanelId
          ? sidePanels.find(p => p.id === focusedSidePanelId)
          : activePanels.find(p => p.id === focusedPanelId);
        if (panel && panel.expanded) {
          get().scrollFocusedPanel('up');
        }
      } else if (interactionMode === 'panel_immersive') {
        // 🔥 沉浸模式左键 = 向上滚动
        get().scrollFocusedPanel('up');
      } else if (interactionMode === 'dock_browse') {
        // 🔥 Dock 浏览模式：左键
        if (dockActiveApp) {
          // 🔥 App 打开时，左键 = 选项上移
          if (dockActiveApp === 'mode') {
            // mode App: 在 Agent/静默/兴趣 三个模式之间切换
            const modes: Array<'normal' | 'silent' | 'interest'> = ['normal', 'silent', 'interest'];
            const current = (get() as any)._modePreview || get().agentMode;
            const curIdx = modes.indexOf(current);
            const nextMode = modes[(curIdx - 1 + modes.length) % modes.length];
            set({ _modePreview: nextMode });
          } else {
            // 🔥 其他 App: 通用选项索引上移
            const contents = get().dockAppContents[dockActiveApp];
            const optionCount = contents && contents.length > 0 ? contents.length : _getDockAppOptionCount(dockActiveApp);
            if (optionCount > 1) {
              const curIdx = (get() as any)._dockAppOptionIndex || 0;
              set({ _dockAppOptionIndex: (curIdx - 1 + optionCount) % optionCount });
            }
          }
          return;
        }
        const prevIdx = (dockSelectedIndex - 1 + DOCK_APP_IDS_INTERNAL.length) % DOCK_APP_IDS_INTERNAL.length;
        set({ dockSelectedIndex: prevIdx });
      }
    },

    handleRightClick: () => {
      const { interactionMode, focusedPanelId, activePanels, sidePanels, focusedSidePanelId, dockSelectedIndex, dockActiveApp } = get();
      const contentPanels = activePanels.filter(p => p.type !== 'notification');
      const allNavigable = [
        ...sidePanels.filter(p => p.animationState !== 'exiting').map(p => ({ id: p.id, source: 'side' as const })),
        ...contentPanels.map(p => ({ id: p.id, source: 'ar' as const })),
      ];
      const currentFocusId = focusedSidePanelId || focusedPanelId;

      if (interactionMode === 'idle') {
        if (allNavigable.length > 0) {
          const first = allNavigable[0];
          set({
            interactionMode: 'panel_select',
            focusedPanelId: first.source === 'ar' ? first.id : null,
            focusedSidePanelId: first.source === 'side' ? first.id : null,
            agentHint: null,
          });
        } else {
          // 🔥 没有面板时 → 进入 Dock 浏览模式
          get().enterDockBrowse();
        }
      } else if (interactionMode === 'panel_select') {
        if (allNavigable.length > 0) {
          const currentIdx = allNavigable.findIndex(p => p.id === currentFocusId);
          const nextIdx = (currentIdx + 1) % allNavigable.length;
          const next = allNavigable[nextIdx];
          set({
            focusedPanelId: next.source === 'ar' ? next.id : null,
            focusedSidePanelId: next.source === 'side' ? next.id : null,
          });
        }
      } else if (interactionMode === 'panel_focus') {
        // 🔥 聚焦模式下右键 = 向下滚动卡片内容（仅卡片已展开时）
        const panel = focusedSidePanelId
          ? sidePanels.find(p => p.id === focusedSidePanelId)
          : activePanels.find(p => p.id === focusedPanelId);
        if (panel && panel.expanded) {
          get().scrollFocusedPanel('down');
        }
      } else if (interactionMode === 'panel_immersive') {
        // 🔥 沉浸模式右键 = 向下滚动
        get().scrollFocusedPanel('down');
      } else if (interactionMode === 'dock_browse') {
        // 🔥 Dock 浏览模式：右键
        if (dockActiveApp) {
          // 🔥 App 打开时，右键 = 选项下移
          if (dockActiveApp === 'mode') {
            const modes: Array<'normal' | 'silent' | 'interest'> = ['normal', 'silent', 'interest'];
            const current = (get() as any)._modePreview || get().agentMode;
            const curIdx = modes.indexOf(current);
            const nextMode = modes[(curIdx + 1) % modes.length];
            set({ _modePreview: nextMode });
          } else {
            // 🔥 其他 App: 通用选项索引下移
            const contents = get().dockAppContents[dockActiveApp];
            const optionCount = contents && contents.length > 0 ? contents.length : _getDockAppOptionCount(dockActiveApp);
            if (optionCount > 1) {
              const curIdx = (get() as any)._dockAppOptionIndex || 0;
              set({ _dockAppOptionIndex: (curIdx + 1) % optionCount });
            }
          }
          return;
        }
        const nextIdx = (dockSelectedIndex + 1) % DOCK_APP_IDS_INTERNAL.length;
        set({ dockSelectedIndex: nextIdx });
      }
    },

    // 🔥 上滑手势 ▲ - 确认/打开/展开（支持侧边面板 + Dock 浏览）
    handleSwipeUp: () => {
      const { interactionMode, focusedPanelId, focusedSidePanelId, activePanels, sidePanels, dockSelectedIndex, dockActiveApp } = get();
      const contentPanels = activePanels.filter(p => p.type !== 'notification');
      const allNavigable = [
        ...sidePanels.filter(p => p.animationState !== 'exiting').map(p => ({ id: p.id, source: 'side' as const })),
        ...contentPanels.map(p => ({ id: p.id, source: 'ar' as const })),
      ];

      if (interactionMode === 'idle') {
        if (allNavigable.length > 0) {
          const target = allNavigable[0];
          if (target.source === 'side') {
            set({
              interactionMode: 'panel_focus',
              focusedSidePanelId: target.id,
              focusedPanelId: null,
              agentHint: null,
              dockVisible: false, // 🔥 进入聚焦时自动隐藏 Dock
            });
            set((state: any) => ({
              sidePanels: state.sidePanels.map((p: SidePanel) =>
                p.id === target.id ? { ...p, expanded: true } : p
              ),
            }));
          } else {
            set({
              interactionMode: 'panel_focus',
              focusedPanelId: target.id,
              focusedSidePanelId: null,
              agentHint: null,
              dockVisible: false, // 🔥 进入聚焦时自动隐藏 Dock
            });
            set((state: any) => ({
              activePanels: state.activePanels.map((p: ARPanel) =>
                p.id === target.id ? { ...p, expanded: true } : p
              ),
            }));
          }
        }
      } else if (interactionMode === 'panel_select') {
        const currentFocusId = focusedSidePanelId || focusedPanelId;
        if (currentFocusId) {
          if (focusedSidePanelId) {
            set({ interactionMode: 'panel_focus', agentHint: null, dockVisible: false });
            set((state: any) => ({
              sidePanels: state.sidePanels.map((p: SidePanel) =>
                p.id === focusedSidePanelId ? { ...p, expanded: true } : p
              ),
            }));
          } else if (focusedPanelId) {
            set({ interactionMode: 'panel_focus', agentHint: null, dockVisible: false });
            set((state: any) => ({
              activePanels: state.activePanels.map((p: ARPanel) =>
                p.id === focusedPanelId ? { ...p, expanded: true } : p
              ),
            }));
          }
        }
      } else if (interactionMode === 'panel_focus') {
        // 🔥 聚焦模式 → 未展开则展开，已展开则收起并回到选择模式（上键=选择）
        if (focusedSidePanelId) {
          const panel = sidePanels.find(p => p.id === focusedSidePanelId);
          if (panel && !panel.expanded) {
            set((state: any) => ({
              sidePanels: state.sidePanels.map((p: SidePanel) =>
                p.id === focusedSidePanelId ? { ...p, expanded: true } : p
              ),
            }));
          } else if (panel && panel.expanded) {
            // 🔥 已展开 → 收起面板，回到 panel_select 让用户重新选择
            set((state: any) => ({
              sidePanels: state.sidePanels.map((p: SidePanel) =>
                p.id === focusedSidePanelId ? { ...p, expanded: false } : p
              ),
              interactionMode: 'panel_select' as InteractionMode,
              focusedPanelScrollOffset: 0,
              dockVisible: state.dockUserHidden ? false : true,
            }));
          }
        } else if (focusedPanelId) {
          const panel = activePanels.find(p => p.id === focusedPanelId);
          if (panel && !panel.expanded) {
            set((state: any) => ({
              activePanels: state.activePanels.map((p: ARPanel) =>
                p.id === focusedPanelId ? { ...p, expanded: true } : p
              ),
            }));
          } else if (panel && panel.expanded) {
            // 🔥 已展开 → 收起面板，回到 panel_select 让用户重新选择
            set((state: any) => ({
              activePanels: state.activePanels.map((p: ARPanel) =>
                p.id === focusedPanelId ? { ...p, expanded: false } : p
              ),
              interactionMode: 'panel_select' as InteractionMode,
              focusedPanelScrollOffset: 0,
              dockVisible: state.dockUserHidden ? false : true,
            }));
          }
        }
      } else if (interactionMode === 'panel_immersive') {
        // 🔥 沉浸模式：上滑 = 向上滚动内容
        get().scrollFocusedPanel('up');
      } else if (interactionMode === 'dock_browse') {
        // 🔥 Dock 浏览模式：上滑 = 确认打开高亮的 App
        if (dockActiveApp) {
          // 🔥 App 打开时，上键 = 确认当前选项
          if (dockActiveApp === 'mode') {
            const previewMode = (get() as any)._modePreview;
            if (previewMode && previewMode !== get().agentMode) {
              get().setAgentMode(previewMode);
            }
          } else {
            // 🔥 非 mode App: 执行选中选项的动作
            const optionIdx = (get() as any)._dockAppOptionIndex || 0;
            const contents = get().dockAppContents[dockActiveApp];
            const options = contents && contents.length > 0
              ? contents
              : _getDockAppDefaultContent(dockActiveApp);
            const selectedOption = options[optionIdx];
            if (selectedOption) {
              console.log(`[Store] 🔲 Dock App "${dockActiveApp}" 确认选项: ${selectedOption.title}`);
              // 🔥 通过 Agent 触发选项对应的动作
              _executeDockAppAction(dockActiveApp, selectedOption, optionIdx, get, set);
            }
            // 执行后关闭卡片回到 Dock 浏览
            set({ dockActiveApp: null, _dockAppOptionIndex: 0 });
          }
          return;
        }
        const appId = DOCK_APP_IDS_INTERNAL[dockSelectedIndex];
        if (appId) {
          set({ dockActiveApp: appId });
        }
      }
    },

    // 🔥 下滑手势 ▼ - 忽略/关闭/收起/退出（支持侧边面板 + Dock）
    handleSwipeDown: () => {
      const { interactionMode, focusedPanelId, focusedSidePanelId, activePanels, sidePanels, agentHint, dockActiveApp } = get();

      if (interactionMode === 'idle') {
        if (agentHint) set({ agentHint: null });
        set({ agentMessage: null });
      } else if (interactionMode === 'panel_select') {
        const currentFocusId = focusedSidePanelId || focusedPanelId;
        if (currentFocusId) {
          if (focusedSidePanelId) {
            get().dismissSidePanel(focusedSidePanelId);
          } else if (focusedPanelId) {
            get().dismissPanel(focusedPanelId);
          }
          // 检查剩余可导航面板
          const contentPanels = get().activePanels.filter(p => p.type !== 'notification');
          const remainingSide = get().sidePanels.filter(p => p.animationState !== 'exiting');
          const allRemaining = [...remainingSide, ...contentPanels];
          if (allRemaining.length === 0) {
            set({ interactionMode: 'idle', focusedPanelId: null, focusedSidePanelId: null, agentHint: null });
            // 🔥 退出非idle → 恢复弹出静默推送
            setTimeout(() => get().drainSilentPushBuffer(), 300);
          } else {
            const next = allRemaining[0];
            const isSide = remainingSide.some(p => p.id === next.id);
            set({
              focusedPanelId: isSide ? null : next.id,
              focusedSidePanelId: isSide ? next.id : null,
            });
          }
        }
      } else if (interactionMode === 'panel_focus') {
        if (focusedSidePanelId) {
          const panel = sidePanels.find(p => p.id === focusedSidePanelId);
          // 🔥 特性一: 如果已展开且有滚动偏移，先向下滚动回去
          const scrollOff = get().focusedPanelScrollOffset;
          if (panel && panel.expanded && scrollOff > 0) {
            get().scrollFocusedPanel('down');
            return;
          }
          // 收起侧边面板
          set((state: any) => ({
            sidePanels: state.sidePanels.map((p: SidePanel) =>
              p.id === focusedSidePanelId ? { ...p, expanded: false } : p
            ),
            focusedPanelScrollOffset: 0,
          }));
          const allNav = [...sidePanels.filter(p => p.animationState !== 'exiting'), ...activePanels.filter(p => p.type !== 'notification')];
          if (allNav.length > 1) {
            set({ interactionMode: 'panel_select' });
          } else {
            // 🔥 退出聚焦回到idle，恢复 Dock（如果用户没有手动隐藏）
            set((s: any) => ({
              interactionMode: 'idle', focusedSidePanelId: null,
              dockVisible: s.dockUserHidden ? false : true,
            }));
            // 🔥 退出非idle → 恢复弹出静默推送
            setTimeout(() => get().drainSilentPushBuffer(), 300);
          }
        } else if (focusedPanelId) {
          const panel = activePanels.find(p => p.id === focusedPanelId);
          const scrollOff = get().focusedPanelScrollOffset;
          if (panel && panel.expanded && scrollOff > 0) {
            get().scrollFocusedPanel('down');
            return;
          }
          if (panel) {
            set((state: any) => ({
              activePanels: state.activePanels.map((p: ARPanel) =>
                p.id === focusedPanelId ? { ...p, expanded: false } : p
              ),
              focusedPanelScrollOffset: 0,
            }));
            const contentPanels = activePanels.filter(p => p.type !== 'notification');
            const allNav = [...sidePanels.filter(p => p.animationState !== 'exiting'), ...contentPanels];
            if (allNav.length > 1) {
              set({ interactionMode: 'panel_select' });
            } else {
              // 🔥 退出聚焦回到idle，恢复 Dock
              set((s: any) => ({
                interactionMode: 'idle', focusedPanelId: null,
                dockVisible: s.dockUserHidden ? false : true,
              }));
              // 🔥 退出非idle → 恢复弹出静默推送
              setTimeout(() => get().drainSilentPushBuffer(), 300);
            }
          }
        }
      } else if (interactionMode === 'panel_immersive') {
        // 🔥 沉浸模式下滑：有滚动偏移先滚回，否则退出沉浸模式
        const immScrollOff = get().focusedPanelScrollOffset;
        if (immScrollOff > 0) {
          get().scrollFocusedPanel('down');
        } else {
          get().exitImmersiveMode();
        }
      } else if (interactionMode === 'dock_browse') {
        // 🔥 Dock 浏览模式：下滑
        if (dockActiveApp) {
          // 已打开 App 卡片 → 关闭卡片（回到 Dock 浏览）
          set({ dockActiveApp: null });
        } else {
          // 未打开卡片 → 退出 Dock 浏览模式
          get().exitDockBrowse();
        }
      }
    },

    // 🔥 发送消息给 Agent (ReAct 推理链驱动)
    sendMessageToAgent: (text: string) => {
      if (!text.trim()) return;
      const { agent: agentInstance, agentChatHistory } = get();

      // 添加用户消息到历史
      set({
        agentChatHistory: [
          ...agentChatHistory.slice(-19),
          { role: 'user' as const, text: text.trim(), timestamp: Date.now() },
        ],
      });

      // 记录到记忆系统
      const contextEngine = agentInstance.getContextEngine();
      const memorySystem = contextEngine.getMemorySystem();
      memorySystem.recordInteraction({
        type: 'chat_user_message',
        targetId: 'agent_chat',
        timestamp: Date.now(),
        details: { text: text.trim().slice(0, 200) },
      });
      memorySystem.remember('interaction', `chat_user_${Date.now()}`, {
        role: 'user',
        text: text.trim(),
        timestamp: Date.now(),
      }, 0.6);

      // 先显示"🔧 思考中..."
      set(() => ({
        agentMessage: { text: '🔧 ReAct 推理中...', timestamp: Date.now() },
      }));

      // 🔥 注册推理步骤回调 - 实时显示推理过程
      agentInstance.onReActStepUpdate((step) => {
        const prefix = step.type === 'thought' ? '💭' :
                       step.type === 'action'  ? '🔧' :
                       step.type === 'observation' ? '👁️' : '✅';
        const preview = `${prefix} ${step.content.slice(0, 60)}${step.content.length > 60 ? '...' : ''}`;
        set(() => ({
          agentMessage: { text: preview, timestamp: Date.now() },
        }));
      });

      // 🔥 使用 ReAct 推理链 (带超时保护)
      const historyForReAct = get().agentChatHistory.slice(-8).map(
        m => ({ role: m.role as 'user' | 'agent', text: m.text })
      );

      // 🔥 超时保护: 60秒后强制返回（单次LLM 30s * 最多3轮）
      const REACT_TIMEOUT = 60_000;
      let reactDone = false;

      const timeoutPromise = new Promise<null>((resolve) => {
        setTimeout(() => {
          if (!reactDone) resolve(null);
        }, REACT_TIMEOUT);
      });

      const chatPromise = agentInstance.chat(text.trim(), historyForReAct);

      Promise.race([chatPromise, timeoutPromise]).then((result) => {
        reactDone = true;

        if (!result) {
          // 超时
          console.warn('[Store] ⏰ ReAct 推理超时 (30s)');
          set((state) => ({
            agentMessage: { text: '⏰ 推理超时了，可能是网络较慢。请稍后再试，或换个简单的问题 😅', timestamp: Date.now() },
            agentChatHistory: [
              ...state.agentChatHistory.slice(-19),
              { role: 'agent' as const, text: '推理超时，请稍后重试', timestamp: Date.now() },
            ],
          }));
          return;
        }

        const reply = result.finalAnswer;

        // 构建带推理过程的完整回复
        let displayReply = reply;
        if (result.toolCalls.length > 0) {
          const toolSummary = result.toolCalls
            .map(tc => `🔧 ${tc.toolName}`)
            .join(' → ');
          displayReply = `${reply}\n\n_${toolSummary} (${result.steps.length}步, ${Math.round(result.totalTime / 100) / 10}s)_`;
        }

        set((state) => ({
          agentMessage: { text: displayReply, timestamp: Date.now() },
          agentChatHistory: [
            ...state.agentChatHistory.slice(-19),
            { role: 'agent' as const, text: reply, timestamp: Date.now() },
          ],
        }));

        // 记忆存储
        memorySystem.recordInteraction({
          type: 'chat_agent_reply',
          targetId: 'agent_chat',
          timestamp: Date.now(),
          details: {
            text: reply.slice(0, 200),
            toolsCalled: result.toolCalls.map(tc => tc.toolName),
            steps: result.steps.length,
          },
        });
        memorySystem.remember('interaction', `chat_agent_${Date.now()}`, {
          role: 'agent',
          text: reply,
          timestamp: Date.now(),
          toolsCalled: result.toolCalls.map(tc => tc.toolName),
        }, 0.6);

        // 提取用户意图/偏好
        extractAndStoreUserIntent(memorySystem, text.trim(), reply);
      }).catch((err) => {
        reactDone = true;
        console.error('[Store] ReAct 推理失败:', err);
        set(() => ({
          agentMessage: { text: `⚠️ 推理失败: ${err?.message || '未知错误'}`, timestamp: Date.now() },
        }));
      });

      // 记录交互
      contextEngine.recordInteraction('chat_message', 'agent_chat', { userText: text.trim().slice(0, 50) });
    },

    // 🔥 清除 Agent 消息
    dismissAgentMessage: () => {
      set({ agentMessage: null });
    },

    // ---- 🔥 侧边透视面板系统 ----

    showSidePanel: (payload: SidePanelPayload) => {
      const { sidePanels } = get();

      // 同侧最多 2 个面板
      const sameSidePanels = sidePanels.filter(p => p.payload.side === payload.side && p.animationState !== 'exiting');
      if (sameSidePanels.length >= 2) {
        // 关闭最旧的
        const oldest = sameSidePanels[0];
        get().dismissSidePanel(oldest.id);
      }

      // 检查是否已存在同 ID 面板（更新内容而非新建）
      const existing = sidePanels.find(p => p.id === payload.panelId);
      if (existing) {
        set((state) => ({
          sidePanels: state.sidePanels.map(p =>
            p.id === payload.panelId
              ? { ...p, payload, animationState: 'idle' as const }
              : p
          ),
        }));
        return;
      }

      // 🔥 空间悬停：弹出时自动锁定当前设备朝向为锚点
      const currentOrientation = get()._currentOrientation;
      const newPanel: SidePanel = {
        id: payload.panelId,
        side: payload.side,
        contentType: payload.contentType,
        payload,
        expanded: false,
        selected: false,
        animationState: 'entering',
        createdAt: Date.now(),
        spatialAnchor: {
          orientation: { ...currentOrientation },
          screenX: 50,
          screenY: 50,
        },
      };

      // 自动关闭定时器
      if (payload.autoCloseMs > 0) {
        newPanel.autoCloseTimer = setTimeout(() => {
          get().dismissSidePanel(payload.panelId);
        }, payload.autoCloseMs);
      }

      set((state) => ({
        sidePanels: [...state.sidePanels, newPanel],
      }));

      // 入场动画结束后切换到 idle
      setTimeout(() => {
        set((state) => ({
          sidePanels: state.sidePanels.map(p =>
            p.id === payload.panelId ? { ...p, animationState: 'idle' as const } : p
          ),
        }));
      }, 400);

      console.log(`[Store] 📐 侧边面板弹出: ${payload.side} - ${payload.title}`);
    },

    dismissSidePanel: (panelId: string) => {
      const { sidePanels, focusedSidePanelId } = get();
      const panel = sidePanels.find(p => p.id === panelId);
      if (!panel) return;

      // 清除自动关闭定时器
      if (panel.autoCloseTimer) clearTimeout(panel.autoCloseTimer);

      // 退出动画
      set((state) => ({
        sidePanels: state.sidePanels.map(p =>
          p.id === panelId ? { ...p, animationState: 'exiting' as const } : p
        ),
      }));

      if (focusedSidePanelId === panelId) {
        set({ focusedSidePanelId: null });
      }

      // 🔥 缺陷五: 加速退出动画（180ms 替代 350ms）
      setTimeout(() => {
        set((state) => ({
          sidePanels: state.sidePanels.filter(p => p.id !== panelId),
        }));
      }, 180);
    },

    toggleSidePanelExpand: (panelId: string) => {
      set((state) => ({
        sidePanels: state.sidePanels.map(p =>
          p.id === panelId ? { ...p, expanded: !p.expanded } : p
        ),
      }));
    },

    dismissAllSidePanels: () => {
      const { sidePanels } = get();
      for (const panel of sidePanels) {
        if (panel.autoCloseTimer) clearTimeout(panel.autoCloseTimer);
      }
      set((state) => ({
        sidePanels: state.sidePanels.map(p => ({ ...p, animationState: 'exiting' as const })),
      }));
      setTimeout(() => {
        set({ sidePanels: [], focusedSidePanelId: null });
      }, 350);
    },

    // 🔥 缺陷四: 侧边面板可见性切换
    toggleSidePanelsVisible: () => {
      set((state) => ({ sidePanelsVisible: !state.sidePanelsVisible }));
    },

    // 🔥 空间悬停开关
    toggleSpatialHover: () => {
      const next = !get().spatialHoverEnabled;
      console.log(`[Store] 🔥 空间悬停: ${next ? '开启' : '关闭'}`);
      set({ spatialHoverEnabled: next });
    },

    // 🔥 更新当前设备朝向（由 useSpatialHover Hook 驱动）
    updateCurrentOrientation: (orientation) => {
      set({ _currentOrientation: orientation });
    },

    // 🔥 特性一: panel_focus 模式下的滚动偏移控制
    scrollFocusedPanel: (direction: 'up' | 'down') => {
      set((state) => {
        const delta = direction === 'up' ? -80 : 80;
        return { focusedPanelScrollOffset: state.focusedPanelScrollOffset + delta };
      });
    },

    // 🔥 面板沉浸模式（居中放大）
    enterImmersiveMode: () => {
      const { focusedSidePanelId, focusedPanelId, interactionMode: curMode, dockActiveApp } = get();
      // 🔥 支持从 dock_browse 进入沉浸模式
      if (curMode === 'dock_browse' && dockActiveApp) {
        console.log('[Store] 🔥 进入 Dock 沉浸模式: App 卡片居中放大');
        set({
          interactionMode: 'panel_immersive' as InteractionMode,
          focusedPanelScrollOffset: 0,
          // 🔥 保留 dockActiveApp 和 dockVisible 以便沉浸时显示内容
        });
        return;
      }
      if (!focusedSidePanelId && !focusedPanelId) return;
      console.log('[Store] 🔥 进入沉浸模式: 面板居中放大');
      set({
        interactionMode: 'panel_immersive' as InteractionMode,
        dockVisible: false,
        focusedPanelScrollOffset: 0,
      });
      // 确保面板展开
      if (focusedSidePanelId) {
        set((state: any) => ({
          sidePanels: state.sidePanels.map((p: SidePanel) =>
            p.id === focusedSidePanelId ? { ...p, expanded: true } : p
          ),
        }));
      } else if (focusedPanelId) {
        set((state: any) => ({
          activePanels: state.activePanels.map((p: ARPanel) =>
            p.id === focusedPanelId ? { ...p, expanded: true } : p
          ),
        }));
      }
    },
    exitImmersiveMode: () => {
      const { dockActiveApp } = get();
      // 🔥 如果从 Dock 沉浸退出，回到 dock_browse 模式
      if (dockActiveApp) {
        console.log('[Store] 🔥 退出 Dock 沉浸模式 → dock_browse');
        set({
          interactionMode: 'dock_browse' as InteractionMode,
          focusedPanelScrollOffset: 0,
        });
        return;
      }
      console.log('[Store] 🔥 退出沉浸模式 → panel_focus');
      set((s: any) => ({
        interactionMode: 'panel_focus' as InteractionMode,
        focusedPanelScrollOffset: 0,
        dockVisible: s.dockUserHidden ? false : true,
      }));
    },

    // 🔥 Agent 运行模式
    setAgentMode: (mode: 'normal' | 'silent' | 'interest') => {
      console.log(`[Store] 🔥 Agent 模式切换: ${mode}`);
      set({ agentMode: mode });
    },

    // 🔥 特性二: Dock 栏（Agent + 用户 + 模拟键三方控制）
    toggleDock: () => {
      set((state) => {
        const next = !state.dockVisible;
        if (next) {
          // 打开 Dock → 进入 dock_browse 模式
          return { dockVisible: true, dockUserHidden: false, interactionMode: 'dock_browse' as InteractionMode, dockSelectedIndex: 0 };
        } else {
          // 关闭 Dock → 退出到 idle
          return { dockVisible: false, dockUserHidden: true, dockActiveApp: null, interactionMode: 'idle' as InteractionMode };
        }
      });
    },
    showDock: () => set({ dockVisible: true, dockUserHidden: false }),
    hideDock: () => set({ dockVisible: false, dockActiveApp: null }),
    setDockActiveApp: (appId: string | null) => {
      set((s) => ({
        dockActiveApp: appId,
        dockVisible: appId ? true : s.dockVisible,
        // 🔥 打开 mode App 时初始化预览为当前模式
        _modePreview: appId === 'mode' ? s.agentMode : null,
        // 🔥 打开 App 卡片时初始化选项索引为 0
        _dockAppOptionIndex: 0,
      }));
    },
    updateDockBadge: (appId: string, count: number) => {
      set((s) => ({ dockBadges: { ...s.dockBadges, [appId]: count } }));
    },
    updateDockAppContent: (appId: string, items: Array<{ icon: string; title: string; subtitle: string }>) => {
      console.log(`[Store] 🔥 Dock App「${appId}」内容更新: ${items.length}项`);
      set((s) => ({ dockAppContents: { ...s.dockAppContents, [appId]: items } }));
    },
    enterDockBrowse: () => {
      set({ interactionMode: 'dock_browse' as InteractionMode, dockVisible: true, dockSelectedIndex: 0, dockActiveApp: null, dockUserHidden: false });
    },
    exitDockBrowse: () => {
      set((s) => ({
        interactionMode: 'idle' as InteractionMode,
        dockActiveApp: null,
        dockVisible: s.dockUserHidden ? false : true,
      }));
      // 🔥 退出Dock后，恢复弹出静默推送
      setTimeout(() => get().drainSilentPushBuffer(), 300);
    },
  };
});

// ============================================================
// 🔥 缺陷四修复: 推理内容对比 - 避免相同内容重复 set 导致 React 重渲染闪烁
// ============================================================

/** 上一次推理内容指纹 (用于防抖) */
let _lastReasoningsFingerprint = '';

/**
 * 仅在推理内容真正变化时才更新 state，避免 React 无意义重渲染
 */
function maybeUpdateReasonings(
  set: any,
  _get: () => AppStore,
  reasonings: Array<{ sourceId: string; text: string; timestamp: number }>
): void {
  // 构建指纹：sourceId+text 的组合（忽略 timestamp 变化）
  const fingerprint = reasonings.map(r => `${r.sourceId}:${r.text}`).join('|');
  if (fingerprint === _lastReasoningsFingerprint) return; // 内容没变，不更新
  _lastReasoningsFingerprint = fingerprint;

  set({
    agentReasonings: reasonings,
    agentReasoning: reasonings.length > 0 ? reasonings[0].text : null,
  });
}

// ============================================================
// 🔥 轻量位置更新 - 相同检测结果时只更新 pose，不重建面板
// ============================================================

function applyPositionUpdate(
  set: any,
  get: () => AppStore,
  decisions: AgentDecision[],
  detections: QRDetection[],
  frameWidth: number,
  frameHeight: number
) {
  const state = get();

  // 只处理设备和空间留言决策
  const contentDecisions = decisions.filter(d =>
    d.type === 'show_device_panel' || d.type === 'show_spatial_messages'
  );

  let hasChange = false;
  const updatedPanels = state.activePanels.map((panel) => {
    if (panel.type === 'notification') return panel;

    const key = getPanelKey(panel);
    const matchingDecision = contentDecisions.find(d => getDecisionKey(d) === key);
    if (!matchingDecision) return panel;

    const { pose, detection } = getPoseAndDetection(matchingDecision, detections, frameWidth, frameHeight);
    if (!pose) return { ...panel, data: matchingDecision };

    const scale = detection
      ? calculatePanelScale(detection.size, frameWidth, getPhysicalSizeFromDetection(detection))
      : panel.scale;

    hasChange = true;
    return {
      ...panel,
      position: { x: pose.screenPosition.x * 100, y: pose.screenPosition.y * 100 },
      rotation: { x: pose.panelRotationX, y: pose.panelRotationY, z: 0 },
      scale,
      data: matchingDecision,
      animationState: 'idle' as const,
    };
  });

  if (hasChange) {
    set({ activePanels: updatedPanels });
  }
}

// ============================================================
// 核心面板逻辑 - 共享的 applyDecisions
// processDetections 和 refreshPanelsFromAI 都用这个
// ============================================================

function applyDecisions(
  set: any,
  get: () => AppStore,
  decisions: AgentDecision[],
  detections: QRDetection[],
  frameWidth: number,
  frameHeight: number
) {
  const state = get();

  // 🔥 过滤: 只处理设备和空间留言决策，notification 不走这个管道
  // notification 只通过 onProactivePush 推送系统管理（有 8 秒自动消失）
  const contentDecisions = decisions.filter(d =>
    d.type === 'show_device_panel' || d.type === 'show_spatial_messages'
  );

  // 🔥 关键修复：把通知面板从 activePanels 中分离出来
  // 通知面板由推送系统独立管理，不参与 decision 重建
  const notificationPanels = state.activePanels.filter(p => p.type === 'notification');
  const nonNotificationPanels = state.activePanels.filter(p => p.type !== 'notification');

  const newContentPanels: ARPanel[] = contentDecisions.map((decision) => {
    const existingPanel = nonNotificationPanels.find(
      (p) => getPanelKey(p) === getDecisionKey(decision)
    );

    if (existingPanel) {
      return updatePanelFromDecision(existingPanel, decision, detections, frameWidth, frameHeight);
    }
    return createPanelFromDecision(decision, detections, frameWidth, frameHeight);
  });

  // 🔥 缺陷五修复: 交互模式下仅保留正在聚焦的面板（不锁定全部面板）
  // 退出聚焦后面板可以快速消失
  const { interactionMode: currentMode, focusedPanelId: currentFocusId } = get();
  let finalContentPanels = newContentPanels;

  if (currentMode === 'panel_select' || currentMode === 'panel_focus') {
    const newKeys = new Set(newContentPanels.map(getPanelKey));
    // 只保留当前正在聚焦的面板（不是所有旧面板）
    const lockedPanels = nonNotificationPanels.filter(p => {
      if (newKeys.has(getPanelKey(p))) return false;
      // 只保留正在聚焦的那个面板
      return p.id === currentFocusId;
    });

    if (lockedPanels.length > 0) {
      finalContentPanels = [...newContentPanels, ...lockedPanels];
    }
  }

  // 合并：内容面板 + 通知面板（通知面板最多保留 3 个）
  const cappedNotifications = notificationPanels.slice(-3);
  const newPanels = [...finalContentPanels, ...cappedNotifications];

  // 如果有新内容面板出现且处于待机状态，显示 agent 建议
  const oldKeys = new Set(nonNotificationPanels.map(getPanelKey));
  const hasNew = finalContentPanels.some((p) => !oldKeys.has(getPanelKey(p)));

  const updates: Record<string, any> = { activePanels: newPanels };

  // 🔥 缺陷四修复: 使用防抖对比，避免推理文字无意义闪烁
  const reasonings = state.agent.getDecisionEngine().getAllReasonings();
  if (reasonings.length > 0) {
    maybeUpdateReasonings(set, get, reasonings);
  }

  if (hasNew && state.interactionMode === 'idle' && finalContentPanels.length > 0) {
    const newestPanel = finalContentPanels[finalContentPanels.length - 1];
    const hintText = newestPanel.type === 'device'
      ? '检测到设备，◀▶选择 ▲打开'
      : newestPanel.type === 'spatial_message'
      ? '发现空间留言，◀▶选择 ▲打开'
      : '收到通知';
    updates.agentHint = hintText;
  }

  // 只有内容面板全消失时才重置交互状态（通知面板不影响）
  if (finalContentPanels.length === 0 && state.interactionMode !== 'idle') {
    // 如果还有通知面板，不重置
    if (notificationPanels.length === 0) {
      updates.interactionMode = 'idle';
      updates.focusedPanelId = null;
      updates.agentHint = null;
    }
  }

  if (state.focusedPanelId && !newPanels.find((p) => p.id === state.focusedPanelId)) {
    updates.focusedPanelId = null;
    updates.interactionMode = 'idle';
  }

  set(updates);
}

// ---- Helpers ----

function getPanelKey(panel: ARPanel): string {
  if (panel.type === 'device') {
    const payload = panel.data.payload as { device: { id: string } };
    return `device_${payload.device.id}`;
  }
  if (panel.type === 'spatial_message') {
    const payload = panel.data.payload as { anchorQrId: string };
    return `spatial_${payload.anchorQrId}`;
  }
  return panel.id;
}

function getDecisionKey(decision: AgentDecision): string {
  if (decision.type === 'show_device_panel') {
    const payload = decision.payload as { device: { id: string } };
    return `device_${payload.device.id}`;
  }
  if (decision.type === 'show_spatial_messages') {
    const payload = decision.payload as { anchorQrId: string };
    return `spatial_${payload.anchorQrId}`;
  }
  return '';
}

function createPanelFromDecision(
  decision: AgentDecision,
  detections: QRDetection[],
  frameWidth: number,
  frameHeight: number
): ARPanel {
  const { pose, detection } = getPoseAndDetection(decision, detections, frameWidth, frameHeight);
  const scale = detection
    ? calculatePanelScale(detection.size, frameWidth, getPhysicalSizeFromDetection(detection))
    : 1;

  // 🔥 空间悬停：锁定当前设备朝向为锚点
  const currentOrientation = useAppStore.getState()._currentOrientation;
  const screenX = pose ? pose.screenPosition.x * 100 : 50;
  const screenY = pose ? pose.screenPosition.y * 100 : 50;

  return {
    id: uuid(),
    type: decision.type === 'show_device_panel'
      ? 'device'
      : decision.type === 'show_spatial_messages'
      ? 'spatial_message'
      : 'notification',
    expanded: false,
    position: pose
      ? {
          x: pose.screenPosition.x * 100,
          y: pose.screenPosition.y * 100,
        }
      : { x: 50, y: 50 },
    rotation: pose
      ? { x: pose.panelRotationX, y: pose.panelRotationY, z: 0 }
      : { x: 0, y: 0, z: 0 },
    scale,
    data: decision,
    animationState: 'entering',
    spatialAnchor: {
      orientation: { ...currentOrientation },
      screenX,
      screenY,
    },
  };
}

function updatePanelFromDecision(
  existing: ARPanel,
  decision: AgentDecision,
  detections: QRDetection[],
  frameWidth: number,
  frameHeight: number
): ARPanel {
  const { pose, detection } = getPoseAndDetection(decision, detections, frameWidth, frameHeight);

  if (!pose) return { ...existing, data: decision };

  const scale = detection
    ? calculatePanelScale(detection.size, frameWidth, getPhysicalSizeFromDetection(detection))
    : existing.scale;

  return {
    ...existing,
    position: {
      x: pose.screenPosition.x * 100,
      y: pose.screenPosition.y * 100,
    },
    rotation: {
      x: pose.panelRotationX,
      y: pose.panelRotationY,
      z: 0,
    },
    scale,
    data: decision,
    animationState: 'idle',
  };
}

function getPhysicalSizeFromDetection(detection: QRDetection): number {
  const protocol = parseQRProtocol(detection.data);
  return getPhysicalSize(protocol);
}

function getPoseAndDetection(
  decision: AgentDecision,
  detections: QRDetection[],
  frameWidth: number,
  frameHeight: number
): { pose: ReturnType<typeof calculatePose> | null; detection: QRDetection | null } {
  let targetQR: string | undefined;

  if (decision.type === 'show_device_panel') {
    const payload = decision.payload as { device: { qrData: string } };
    targetQR = payload.device.qrData;
  } else if (decision.type === 'show_spatial_messages') {
    const payload = decision.payload as { anchorQrId: string };
    for (const det of detections) {
      const protocol = parseQRProtocol(det.data);
      if (protocol.type === 'spatial' && protocol.id === payload.anchorQrId) {
        const physicalSize = getPhysicalSize(protocol);
        return { pose: calculatePose(det, frameWidth, frameHeight, physicalSize), detection: det };
      }
    }
  }

  if (targetQR) {
    const det = detections.find((d) => d.data === targetQR);
    if (det) {
      const protocol = parseQRProtocol(det.data);
      const physicalSize = getPhysicalSize(protocol);
      return { pose: calculatePose(det, frameWidth, frameHeight, physicalSize), detection: det };
    }
  }

  return { pose: null, detection: null };
}

// ============================================================
// 🔥 Agent 对话已升级为 ReAct 推理链
// 旧的 callAgentChatLLM 已被 ARClaw.chat() 替代
// ============================================================

// ============================================================
// 🔥 缺陷二: 从对话中提取用户意图/偏好存入记忆系统
// ============================================================

function extractAndStoreUserIntent(
  memorySystem: import('../agent/memory-system').MemorySystem,
  userText: string,
  agentReply: string
): void {
  // 提取偏好类关键词
  const preferencePatterns = [
    { pattern: /喜欢(.{1,20})/, type: 'preference', key: 'likes' },
    { pattern: /不喜欢(.{1,20})/, type: 'preference', key: 'dislikes' },
    { pattern: /习惯(.{1,20})/, type: 'preference', key: 'habits' },
    { pattern: /一般(\d+)点/, type: 'preference', key: 'schedule' },
    { pattern: /偏好(.{1,15})/, type: 'preference', key: 'preference' },
    { pattern: /常去(.{1,15})/, type: 'preference', key: 'frequent_places' },
    { pattern: /工作是(.{1,20})/, type: 'knowledge', key: 'occupation' },
    { pattern: /住在(.{1,15})/, type: 'knowledge', key: 'location' },
    { pattern: /最近(.{1,20})/, type: 'event', key: 'recent_activity' },
    { pattern: /目标(.{1,20})/, type: 'knowledge', key: 'goals' },
  ];

  for (const { pattern, type, key } of preferencePatterns) {
    const match = userText.match(pattern);
    if (match) {
      memorySystem.remember(
        type as any,
        `user_${key}_${Date.now()}`,
        { extracted: match[0], context: userText.slice(0, 100), reply: agentReply.slice(0, 100) },
        0.7
      );
      memorySystem.addKnowledge({
        entityType: 'person',
        entityId: `user_${key}`,
        relation: match[0],
        weight: 1,
        lastInteraction: Date.now(),
      });
    }
  }

  // 🔥 缺陷三修复: 活动/游戏/运动/出行等意图识别
  const activityPatterns = [
    // 游戏类
    { pattern: /(?:要|想|去|准备|打算)(?:打|玩|开)(LOL|英雄联盟|王者荣耀|吃鸡|原神|崩铁|绝区零|CSGO|CS2|DOTA|PUBG|Apex|守望先锋|VALORANT|minecraft|我的世界|塞尔达|艾尔登法环|黑神话)/i, key: 'gaming' },
    { pattern: /(?:要|想|去|准备|打算)(?:打|玩)(.{1,10}?)(?:游戏|了|吧|呢|啦|！|$)/, key: 'gaming' },
    // 运动类
    { pattern: /(?:要|想|去|准备|打算)(?:跑步|健身|游泳|瑜伽|打球|篮球|足球|羽毛球|乒乓球|网球|登山|爬山|骑车|骑行|滑雪)/, key: 'exercise' },
    // 出行类
    { pattern: /(?:要|想|准备|打算)(?:出门|出去|出发|去上班|回家|外出|去公司|去学校|去商场|去超市|逛街)/, key: 'commute' },
    // 饮食类
    { pattern: /(?:要|想|去|准备|打算)(?:吃|喝|做饭|点外卖|吃饭|喝咖啡|喝茶)(.{0,10})/, key: 'dining' },
    // 学习工作类
    { pattern: /(?:要|想|准备|打算)(?:学习|看书|写代码|coding|开会|工作|做项目|写文档|刷题|写作业)/, key: 'working' },
    // 休息类
    { pattern: /(?:要|想|准备|打算)(?:休息|睡觉|小憩|午睡|放松|看电影|看剧|看视频|刷抖音|刷B站|追剧)/, key: 'relaxing' },
  ];

  for (const { pattern, key } of activityPatterns) {
    const match = userText.match(pattern);
    if (match) {
      const activityDesc = match[0];
      // 存入记忆
      memorySystem.remember('event', `activity_intent_${Date.now()}`, {
        type: key,
        description: activityDesc,
        fullText: userText.slice(0, 100),
        timestamp: Date.now(),
      }, 0.9);
      memorySystem.addKnowledge({
        entityType: 'action',
        entityId: `user_${key}`,
        relation: activityDesc,
        weight: 2,
        lastInteraction: Date.now(),
      });

      // 🔥 关键：同时更新 UserInfoService 的当前活动
      try {
        const agentInstance = agent; // 直接引用模块级 agent 实例
        const userInfoService = agentInstance.getContextEngine().getUserInfoService();
        const activityTypeMap: Record<string, any> = {
          gaming: 'relaxing', exercise: 'exercising', commute: 'commuting',
          dining: 'relaxing', working: 'working', relaxing: 'relaxing',
        };
        userInfoService.updateCurrentActivityManual(
          activityDesc,
          activityTypeMap[key] || 'idle'
        );
        userInfoService.updateInferredIntent(`用户表达了意图: ${activityDesc}`);
      } catch (e) {
        console.warn('[extractIntent] 更新活动失败:', e);
      }
      break; // 只匹配第一个
    }
  }

  // 记录对话对到记忆（作为交互历史 / 过去信息）
  memorySystem.remember('interaction', `conversation_${Date.now()}`, {
    userMessage: userText.slice(0, 200),
    agentReply: agentReply.slice(0, 200),
    timestamp: Date.now(),
  }, 0.5);
}

// fallbackReply 已迁移到 ReAct 引擎内部
