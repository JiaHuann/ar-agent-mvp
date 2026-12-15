import { getVisionApiConfig, hasApiKey } from './api-config';
import { ContextEngine } from './context-engine';
import { DecisionEngine } from './decision-engine';
import { ClawRegistry } from './claw-interface';
import { SkillManager } from './skill-manager';
import type { AIUpdateCallback } from './decision-engine';
import { agentReasoning as callAgentReasoning, analyzeEnvironmentVision } from './ai-service';
import type { VisionAnalysisResult } from './ai-service';
import { EventBus, EVENTS } from '../events/event-bus';
import {
  ToolRegistry,
  ToolExecutor,
  ReActEngine,
  DeviceControlTool,
  DeviceQueryTool,
  EnvironmentQueryTool,
  ScheduleManageTool,
  MemoryQueryTool,
  NotificationTool,
  SidePanelShowTool,
  DockControlTool,
  ModeSwitchTool,
  InfoFlowUpdateTool,
  // 🔥 新 Skills
  WebSearchTool,
  WeatherQueryTool,
  KnowledgeQATool,
  QuickTimerTool,
  TranslationTool,
  CalculatorTool,
} from './tools';
import type { ToolContext, ReActResult, ReActStep } from './tools';
import type {
  QRDetection,
  AgentDecision,
  SpatialMessage,
  DetectedDevice,
  NotificationPayload,
  SidePanelPayload,
} from '../types';

/**
 * 主动推送回调类型
 */
export type ProactivePushCallback = (notification: AgentDecision) => void;

/**
 * 侧边面板回调类型
 */
export type SidePanelCallback = (payload: SidePanelPayload) => void;

/**
 * 🔥 Dock 控制回调类型
 */
export type DockControlCallback = (payload: {
  action: string;
  app_id?: string;
  badge_count?: number;
  content_items?: Array<{ icon: string; title: string; subtitle: string }>;
}) => void;

/**
 * 视觉扫描截图回调类型 - 由 CameraView 提供截图
 */
export type CaptureFrameCallback = () => Promise<string | null>;

/**
 * ReAct 推理步骤回调类型
 */
export type ReActStepCallback = (step: ReActStep) => void;

/**
 * AR-Claw 核心 (Tool Use + ReAct 版)
 * 
 * 对齐信息流模型:
 * 感知层 (传感器+QR) → 上下文引擎 (物理+用户信息+记忆) → 决策引擎 (多信号融合) → 内容层 → 呈现层
 * 
 * Agent 特性:
 * - 上下文感知 (context-aware): 物理环境+用户信息多维感知
 * - 空间智能 (spatial-aware): QR定位+AR面板
 * - 主动式推送 (proactive): 基于日程/待办/习惯/生理的主动提醒
 * - 🔥 Tool Use (function-calling): Agent 可自主调用工具执行操作
 * - 🔥 ReAct 推理链 (thought→action→observation): Agent 能多步推理
 * - 记忆系统 (memory): 交互历史+偏好积累+知识图谱
 */
export class ARClaw {
  private contextEngine: ContextEngine;
  private decisionEngine: DecisionEngine;
  private clawRegistry: ClawRegistry;
  private spatialMessageStore: Map<string, SpatialMessage[]> = new Map();

  // 🔥 Tool 系统
  private toolRegistry: ToolRegistry;
  private toolExecutor: ToolExecutor;
  private reactEngine: ReActEngine;
  // 🧩 Skill 系统
  private skillManager: SkillManager;

  /** 主动推送定时器 */
  private proactiveTimer: ReturnType<typeof setInterval> | null = null;
  /** 主动推送回调 */
  private onProactivePush: ProactivePushCallback | null = null;
  /** 上次主动推送时间 */
  private lastProactivePushTime = 0;
  /** 主动推送间隔 (ms) - 30秒 */
  private readonly PROACTIVE_INTERVAL = 30_000;
  /** 已推送的通知 ID Set (防重复) */
  private pushedNotificationIds = new Set<string>();
  /** Agent 是否已初始化 */
  private _initialized = false;

  // 🔥 视觉扫描系统
  /** 视觉扫描定时器 */
  private firstScanTimer: ReturnType<typeof setTimeout> | null = null;
  private visionScanTimer: ReturnType<typeof setInterval> | null = null;
  /** 视觉扫描间隔 (ms) - 60秒 */
  private readonly VISION_SCAN_INTERVAL = 60_000;
  /** 截图回调 (由 CameraView 注册) */
  private captureFrameCallback: CaptureFrameCallback | null = null;
  /** 上次视觉扫描时间 */
  private lastVisionScanTime = 0;
  /** 视觉扫描是否正在进行 */
  private isVisionScanning = false;
  /** 最近一次视觉分析结果 */
  private lastVisionResult: VisionAnalysisResult | null = null;

  /** 🔥 ReAct 推理步骤回调 */
  private onReActStep: ReActStepCallback | null = null;

  /** 🔥 侧边面板回调 */
  private onSidePanel: SidePanelCallback | null = null;
  /** 🔥 Dock 控制回调 */
  private onDockControl: DockControlCallback | null = null;

  constructor() {
    this.contextEngine = new ContextEngine();
    this.decisionEngine = new DecisionEngine();
    this.clawRegistry = new ClawRegistry();

    // 🔥 初始化 Tool 系统
    this.toolRegistry = new ToolRegistry();
    this.toolExecutor = new ToolExecutor(this.toolRegistry);
    this.reactEngine = new ReActEngine(this.toolRegistry, this.toolExecutor);

    // 注册内置 Tools
    this.registerBuiltinTools();

    // 🧩 初始化 Skill 系统（会自动安装内置 Skills）
    this.skillManager = new SkillManager(this.toolRegistry);

    this.initSpatialMessageStore();
    this.startProactiveLoop();

    // 异步初始化传感器和记忆系统
    this.initializeAsync();

    console.log(`[ARClaw] 🔧 Tool 系统已初始化: ${this.toolRegistry.size} 个工具已注册 | Skill 引擎 v2 (LLM 动态知识生成)`);
  }

  /**
   * 🔥 注册所有内置 Tools
   */
  private registerBuiltinTools(): void {
    this.toolRegistry.registerAll([
      // 设备/环境
      DeviceControlTool,
      DeviceQueryTool,
      EnvironmentQueryTool,
      // 日程/记忆
      ScheduleManageTool,
      MemoryQueryTool,
      // 系统
      NotificationTool,
      SidePanelShowTool,
      DockControlTool,
      ModeSwitchTool,
      InfoFlowUpdateTool,
      // 🔥 Skills — 让 Agent 具备互联网信息获取能力
      WebSearchTool,
      WeatherQueryTool,
      KnowledgeQATool,
      QuickTimerTool,
      TranslationTool,
      CalculatorTool,
    ]);
  }

  /**
   * 🔥 获取当前 Tool 执行上下文
   */
  getToolContext(): ToolContext {
    return {
      physicalContext: this.contextEngine.getPhysicalContext(),
      userContext: this.contextEngine.getUserContext(),
      memorySystem: this.contextEngine.getMemorySystem(),
      userInfoService: this.contextEngine.getUserInfoService(),
      nearbyDevices: this.contextEngine.getPhysicalContext().nearbyDevices,
    };
  }

  /**
   * 🧩 获取已安装的 Skills 列表
   */
  getInstalledSkills() {
    return this.skillManager.getInstalledSkills();
  }

  /**
   * 🧩 安装 Skill（通过 URL 或 JSON）
   */
  async installSkill(urlOrJson: string) {
    return this.skillManager.installSkill(urlOrJson);
  }

  /**
   * 🧩 获取 SkillManager 实例
   */
  getSkillManager(): SkillManager {
    return this.skillManager;
  }

  /**
   * 🔥 通过 ReAct 推理链处理用户对话
   * 
   * 替代旧的 callAgentChatLLM，现在 Agent 可以自主调用工具
   */
  async chat(
    userInput: string,
    chatHistory?: Array<{ role: 'user' | 'agent'; text: string }>
  ): Promise<ReActResult> {
    const context = this.getToolContext();

    // 注册推理步骤回调
    if (this.onReActStep) {
      this.reactEngine.onStep(this.onReActStep);
    }

    const result = await this.reactEngine.run(userInput, context, chatHistory);

    // 处理副作用
    for (const tc of result.toolCalls) {
      if (tc.result?.sideEffect) {
        this.handleToolSideEffect(tc.result.sideEffect);
      }
    }

    // 记录到记忆系统
    this.contextEngine.getMemorySystem().recordInteraction({
      type: 'react_chat',
      targetId: 'agent_chat',
      timestamp: Date.now(),
      details: {
        input: userInput.slice(0, 200),
        toolsCalled: result.toolCalls.map(tc => tc.toolName),
        steps: result.steps.length,
        success: result.success,
      },
    });

    // 🔥 自动触发信息流模型更新（异步，不阻塞返回）
    this.autoUpdateInfoFlow(userInput, result.finalAnswer, chatHistory).catch(() => {
      // 静默失败，不影响主流程
    });

    return result;
  }

  /**
   * 🔥 自动更新信息流模型
   * 
   * 每次 Agent 对话后，异步分析对话内容并推断需要更新的信息流维度
   * 使用轻量 LLM 调用提取用户信息变化
   */
  private async autoUpdateInfoFlow(
    userInput: string,
    _agentReply: string,
    _chatHistory?: Array<{ role: 'user' | 'agent'; text: string }>
  ): Promise<void> {
    try {
      const context = this.getToolContext();
      const currentEmotion = context.userContext.emotionHint?.primary || 'neutral';
      
      // 🔥 用简单的规则 + 关键词提取来更新信息流（不额外调 LLM，节省 token）
      const updates: Array<{ dimension: string; value: string }> = [];
      const text = userInput.toLowerCase();

      // 活动检测
      const activityPatterns: Array<{ pattern: RegExp; activity: string }> = [
        { pattern: /(?:在|要|想|准备|打算)(?:打|玩)([\u4e00-\u9fff\w]+)/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:跑步|健身|游泳|瑜伽|打球|运动|锻炼)/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:吃饭|做饭|点外卖|喝咖啡|吃午饭|吃晚饭)/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:学习|看书|写代码|coding|做项目|写文档)/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:休息|睡觉|看电影|看视频|追剧|刷\w+)/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:出门|出去|上班|回家|外出|去\S{1,6})/, activity: '' },
        { pattern: /(?:在|要|想|准备)(?:开会|会议|通话|视频|直播)/, activity: '' },
      ];

      for (const { pattern } of activityPatterns) {
        const match = userInput.match(pattern);
        if (match) {
          updates.push({ dimension: 'current_activity', value: match[0] });
          break;
        }
      }

      // 情绪检测
      const emotionKeywords: Record<string, string[]> = {
        happy: ['开心', '高兴', '太好了', '哈哈', '棒', '爽', '不错', '赞'],
        sad: ['难过', '伤心', '不开心', '郁闷', '唉', '失望'],
        stressed: ['压力', '焦虑', '头疼', '烦', '累死', '忙不过来', '加班'],
        relaxed: ['放松', '舒服', '悠闲', '自在', '惬意'],
        excited: ['兴奋', '激动', '太棒', '期待', '好期待', '迫不及待'],
        curious: ['好奇', '想知道', '怎么', '为什么', '是什么'],
        angry: ['生气', '气死', '愤怒', '讨厌', '烦死'],
      };

      for (const [emotion, keywords] of Object.entries(emotionKeywords)) {
        if (keywords.some(kw => text.includes(kw))) {
          if (emotion !== currentEmotion) {
            updates.push({ dimension: 'emotion', value: emotion });
          }
          break;
        }
      }

      // 社交信息检测
      const socialPattern = /(?:和|跟|给|找|约)([^\s,，。！!?？]{1,6}?)(?:一起|聊|玩|吃|去|说|打|发)/;
      const socialMatch = userInput.match(socialPattern);
      if (socialMatch) {
        const name = socialMatch[1].trim();
        if (name.length >= 2 && name.length <= 6) {
          updates.push({ dimension: 'social', value: `${name}:` });
        }
      }

      // 偏好检测
      const prefPatterns = [
        { pattern: /喜欢(.{1,15})/, key: 'preference' },
        { pattern: /不喜欢(.{1,15})/, key: 'preference' },
        { pattern: /偏好(.{1,10})/, key: 'preference' },
        { pattern: /习惯(.{1,10})/, key: 'lifestyle' },
      ];

      for (const { pattern, key } of prefPatterns) {
        const match = userInput.match(pattern);
        if (match) {
          updates.push({ dimension: key, value: match[0] });
        }
      }

      // 意图检测（从用户输入中推断）
      if (userInput.includes('提醒') || userInput.includes('别忘了')) {
        updates.push({ dimension: 'intent', value: `用户请求提醒: ${userInput.slice(0, 50)}` });
      }

      // 如果有更新，执行 InfoFlowUpdate Tool
      if (updates.length > 0) {
        const updateStrs = updates.map(u => `${u.dimension}:${u.value}`);
        const toolResult = await this.toolExecutor.execute(
          'info_flow_update',
          {
            updates: updateStrs,
            reasoning: `从对话自动提取: "${userInput.slice(0, 50)}"`,
          },
          context
        );

        if (toolResult.success) {
          console.log(`[ARClaw] 🔄 信息流自动更新: ${toolResult.summary}`);
        }

        // 处理副作用
        if (toolResult.sideEffect) {
          this.handleToolSideEffect(toolResult.sideEffect);
        }
      }
    } catch (e) {
      console.warn('[ARClaw] 信息流自动更新失败:', e);
    }
  }

  /**
   * 🔥 处理 Tool 副作用
   */
  private handleToolSideEffect(sideEffect: any): void {
    switch (sideEffect.type) {
      case 'notification':
        if (this.onProactivePush) {
          const notification: AgentDecision = {
            type: 'show_notification',
            priority: sideEffect.payload.priority || 60,
            payload: {
              type: 'notification',
              title: sideEffect.payload.title,
              body: sideEffect.payload.body,
              icon: sideEffect.payload.icon || '🔔',
            } as NotificationPayload,
            reasoning: 'Tool 执行触发的通知',
          };
          this.onProactivePush(notification);
        }
        break;

      case 'device_control':
        console.log('[ARClaw] 🔧 设备控制副作用:', sideEffect.payload);
        // 记录设备操作到记忆
        this.contextEngine.recordInteraction(
          'device_controlled',
          sideEffect.payload.device_id,
          { action: sideEffect.payload.action, value: sideEffect.payload.value }
        );
        break;

      case 'memory_update':
        console.log('[ARClaw] 🧠 记忆更新副作用:', sideEffect.payload);
        break;

      case 'schedule_update': {
        console.log('[ARClaw] 📅 日程更新副作用:', sideEffect.payload);
        const userInfoService = this.contextEngine.getUserInfoService();
        const p = sideEffect.payload;
        switch (p.action) {
          case 'add_schedule':
            if (p.schedule) userInfoService.addSchedule(p.schedule);
            break;
          case 'remove_schedule':
            if (p.schedule_id) userInfoService.removeSchedule(p.schedule_id);
            break;
          case 'update_schedule':
            if (p.schedule_id && p.updates) userInfoService.updateSchedule(p.schedule_id, p.updates);
            break;
          case 'add_todo':
            if (p.todo) userInfoService.addTodo(p.todo);
            break;
          case 'remove_todo':
            if (p.todo_id) userInfoService.removeTodo(p.todo_id);
            break;
          case 'complete_todo':
            if (p.todo_id) userInfoService.updateTodo(p.todo_id, { completed: true });
            break;
          case 'update_todo':
            if (p.todo_id && p.updates) userInfoService.updateTodo(p.todo_id, p.updates);
            break;
        }
        if (['add_schedule', 'remove_schedule', 'update_schedule'].includes(p.action)) {
          this.onDockControl?.({action: 'sync_schedule'});
        }
        break;
      }

      case 'user_activity_update': {
        console.log('[ARClaw] 🎯 用户活动更新:', sideEffect.payload);
        const uis = this.contextEngine.getUserInfoService();
        if (sideEffect.payload.description) {
          uis.updateCurrentActivityManual(sideEffect.payload.description);
          // 同时记忆
          this.contextEngine.getMemorySystem().remember(
            'event',
            `activity_${Date.now()}`,
            { activity: sideEffect.payload.description, timestamp: Date.now() },
            0.8
          );
        }
        break;
      }

      case 'user_intent_update': {
        console.log('[ARClaw] 🎯 用户意图更新:', sideEffect.payload);
        const uis2 = this.contextEngine.getUserInfoService();
        if (sideEffect.payload.intent) {
          uis2.updateInferredIntent(sideEffect.payload.intent);
        }
        break;
      }

      case 'side_panel':
        console.log('[ARClaw] 📐 侧边面板副作用:', sideEffect.payload);
        if (this.onSidePanel && sideEffect.payload) {
          this.onSidePanel(sideEffect.payload as SidePanelPayload);
        }
        break;

      case 'dock_control':
        console.log('[ARClaw] 🔲 Dock 控制副作用:', sideEffect.payload);
        if (this.onDockControl && sideEffect.payload) {
          this.onDockControl(sideEffect.payload);
        }
        break;

      case 'mode_switch': {
        console.log('[ARClaw] 🔄 Agent 模式切换副作用:', sideEffect.payload);
        const targetMode = sideEffect.payload?.mode;
        if (targetMode === 'normal' || targetMode === 'silent' || targetMode === 'interest') {
          // 🔥 通过 EventBus 解耦，不直接 import Store
          EventBus.emit(EVENTS.AGENT_MODE_SWITCH, { mode: targetMode });
        }
        break;
      }
    }
  }

  /**
   * 🔥 注册 ReAct 推理步骤回调
   */
  onReActStepUpdate(callback: ReActStepCallback): void {
    this.onReActStep = callback;
  }

  /**
   * 🔥 获取 Tool 注册表 (供 UI 展示)
   */
  getToolRegistry(): ToolRegistry {
    return this.toolRegistry;
  }

  /**
   * 🔥 获取 Tool 执行器 (供外部直接调用工具)
   */
  getToolExecutor(): ToolExecutor {
    return this.toolExecutor;
  }

  /**
   * 🔥 获取 ReAct 引擎
   */
  getReActEngine(): ReActEngine {
    return this.reactEngine;
  }

  /**
   * 🔥 注册侧边面板回调 (由 Store 注册)
   */
  onSidePanelShow(callback: SidePanelCallback): void {
    this.onSidePanel = callback;
  }

  /**
   * 🔥 直接显示侧边面板 (供 Tool / Agent 决策调用)
   */
  showSidePanel(payload: SidePanelPayload): void {
    this.onSidePanel?.(payload);
  }

  /**
   * 🔥 注册 Dock 控制回调 (由 Store 注册)
   */
  onDockControlAction(callback: DockControlCallback): void {
    this.onDockControl = callback;
  }

  /**
   * 异步初始化 (传感器+记忆)
   */
  private async initializeAsync(): Promise<void> {
    try {
      await this.contextEngine.start();
      this._initialized = true;
      console.log('[ARClaw] ✅ Agent 完整初始化完成 (传感器+记忆已就绪)');
    } catch (e) {
      console.warn('[ARClaw] ⚠️ 异步初始化部分失败:', e);
      this._initialized = true; // 即使失败也允许基础功能工作
    }
  }

  /**
   * Agent 是否已完成异步初始化
   */
  get isInitialized(): boolean {
    return this._initialized;
  }
  onAIUpdate(callback: AIUpdateCallback): void {
    this.decisionEngine.setAIUpdateCallback(callback);
  }

  /**
   * 注册主动推送回调
   */
  onProactivePushNotification(callback: ProactivePushCallback): void {
    this.onProactivePush = callback;
  }

  /**
   * 🔥 注册视觉扫描截图回调
   * 由 CameraView 注册，Agent 每 60s 调用此回调获取摄像头截图
   */
  registerCaptureFrame(callback: CaptureFrameCallback | null): void {
    this.captureFrameCallback = callback;
    if (!callback) {
      if (this.firstScanTimer) clearTimeout(this.firstScanTimer);
      if (this.visionScanTimer) clearInterval(this.visionScanTimer);
      this.firstScanTimer = null;
      this.visionScanTimer = null;
      return;
    }
    // 注册后启动视觉扫描循环
    this.startVisionScanLoop();
  }

  /**
   * 获取最近一次视觉分析结果
   */
  getLastVisionResult(): VisionAnalysisResult | null {
    return this.lastVisionResult;
  }

  /**
   * 获取决策引擎
   */
  getDecisionEngine(): DecisionEngine {
    return this.decisionEngine;
  }

  /**
   * 获取上下文引擎
   */
  getContextEngine(): ContextEngine {
    return this.contextEngine;
  }

  /**
   * 🔥 获取 OpenClaw 注册中心
   */
  getClawRegistry(): ClawRegistry {
    return this.clawRegistry;
  }

  /**
   * 🔥 主处理流程 - 每次解码完成后调用 (多信号融合版)
   * 
   * 输入: QR码检测结果
   * 输出: Agent决策列表
   * 
   * 信息流: QR检测 + 传感器数据 + 用户信息 → 融合决策
   */
  process(
    detections: QRDetection[],
    frameWidth: number,
    frameHeight: number
  ): AgentDecision[] {
    const decisions: AgentDecision[] = [];

    // 🔥 获取完整上下文 (物理+用户)
    const physicalContext = this.contextEngine.getPhysicalContext();
    const userContext = this.contextEngine.getUserContext();

    // 1. 处理设备QR码
    const devices = this.contextEngine.processQRDetections(
      detections,
      frameWidth,
      frameHeight
    );

    if (devices.length > 0) {
      // 🔥 传入完整上下文到决策引擎
      const deviceDecisions = this.decisionEngine.decideForDevices(
        devices,
        userContext,
        physicalContext
      );
      decisions.push(...deviceDecisions);
    }

    // 2. 处理空间留言锚点
    const anchors = this.contextEngine.checkSpatialAnchors(detections, frameWidth, frameHeight);
    for (const anchor of anchors) {
      const messages = this.getSpatialMessages(anchor.anchorId);
      const decision = this.decisionEngine.decideForSpatialMessages(
        messages,
        anchor.anchorId,
        anchor.pose,
        userContext
      );
      if (decision) {
        decisions.push(decision);
      }
    }

    return decisions;
  }

  getSpatialMessages(anchorId: string): SpatialMessage[] {
    return this.spatialMessageStore.get(anchorId) || [];
  }

  addSpatialMessage(anchorId: string, message: SpatialMessage): void {
    const messages = this.spatialMessageStore.get(anchorId) || [];
    messages.push(message);
    this.spatialMessageStore.set(anchorId, messages);

    // 记录到记忆系统
    this.contextEngine.recordInteraction('spatial_message_added', anchorId, {
      messageId: message.id,
      content: message.content.slice(0, 50),
    });
  }

  likeMessage(anchorId: string, messageId: string): void {
    const messages = this.spatialMessageStore.get(anchorId);
    if (messages) {
      const msg = messages.find((m) => m.id === messageId);
      if (msg) {
        msg.likes++;
        this.contextEngine.recordInteraction('message_liked', messageId);
      }
    }
  }

  replyToMessage(
    anchorId: string,
    messageId: string,
    reply: SpatialMessage['replies'][0]
  ): void {
    const messages = this.spatialMessageStore.get(anchorId);
    if (messages) {
      const msg = messages.find((m) => m.id === messageId);
      if (msg) {
        msg.replies.push(reply);
        this.contextEngine.recordInteraction('message_replied', messageId, {
          replyContent: reply.content.slice(0, 50),
        });
      }
    }
  }

  getDetectedDevices(): DetectedDevice[] {
    return this.contextEngine.getPhysicalContext().nearbyDevices;
  }

  /**
   * 停止 Agent
   */
  async destroy(): Promise<void> {
    if (this.proactiveTimer) {
      clearInterval(this.proactiveTimer);
      this.proactiveTimer = null;
    }
    this.registerCaptureFrame(null);
    await this.contextEngine.stop();
  }

  // ---- 🔥 视觉扫描系统 (每60s) ----

  private startVisionScanLoop(): void {
    if (this.visionScanTimer) return;

    console.log('[ARClaw] 👁️ 启动视觉扫描循环 (每60s)');

    // 延迟 10s 后第一次扫描
    this.firstScanTimer = setTimeout(() => {
      this.performVisionScan();
    }, 10_000);

    this.visionScanTimer = setInterval(() => {
      this.performVisionScan();
    }, this.VISION_SCAN_INTERVAL);
  }

  /**
   * 🔥 执行一次视觉扫描
   * 
   * 流程:
   * 1. 通过回调截取摄像头画面
   * 2. 构建信息流上下文 (物理+用户)
   * 3. 调用视觉模型分析
   * 4. 存入记忆系统 (构建地理+环境记忆)
   * 5. 如果有主动建议，推送通知
   */
  private async performVisionScan(): Promise<void> {
    if (this.isVisionScanning || !this.captureFrameCallback) return;
    if (!hasApiKey(getVisionApiConfig().apiKey)) return;

    const now = Date.now();
    if (now - this.lastVisionScanTime < this.VISION_SCAN_INTERVAL * 0.8) return;

    this.isVisionScanning = true;
    this.lastVisionScanTime = now;

    console.log('[ARClaw] 👁️ 开始视觉扫描...');

    try {
      // 1. 截取摄像头画面
      const imageBase64 = await this.captureFrameCallback();
      if (!imageBase64) {
        console.warn('[ARClaw] 👁️ 截图失败');
        return;
      }

      // 2. 构建完整上下文
      const physCtx = this.contextEngine.getPhysicalContext();
      const userCtx = this.contextEngine.getUserContext();
      const memorySummary = this.contextEngine.getMemorySystem().getMemorySummary();

      const physicalDesc = this.buildPhysicalContextDesc(physCtx);
      const userDesc = this.buildUserContextDesc(userCtx);

      // 3. 调用视觉模型
      const result = await analyzeEnvironmentVision(
        imageBase64,
        physicalDesc,
        userDesc,
        memorySummary
      );

      if (!result) {
        console.warn('[ARClaw] 👁️ 视觉分析返回空');
        return;
      }

      this.lastVisionResult = result;
      console.log('[ARClaw] 👁️ 视觉分析完成:', result.sceneDescription);

      // 4. 存入记忆系统 (构建地理+环境记忆)
      this.storeVisionMemory(result, physCtx);

      // 🔥 自动更新信息流模型（环境维度）
      try {
        const visionContext = this.getToolContext();
        const visionUpdates: string[] = [];
        if (result.locationType) {
          visionUpdates.push(`knowledge:用户当前在${result.locationType}环境`);
        }
        if (result.atmosphere) {
          visionUpdates.push(`lifestyle:${result.atmosphere}`);
        }
        if (visionUpdates.length > 0) {
          this.toolExecutor.execute('info_flow_update', {
            updates: visionUpdates,
            reasoning: `视觉扫描: ${result.sceneDescription?.slice(0, 50)}`,
          }, visionContext).catch(() => {});
        }
      } catch { /* 静默 */ }

      // 5. 推送主动通知
      if (result.proactiveSuggestion) {
        const notifId = `vision_${Math.floor(now / this.VISION_SCAN_INTERVAL)}`;
        if (!this.pushedNotificationIds.has(notifId)) {
          this.pushedNotificationIds.add(notifId);
          // 60s 后允许下一次推送
          setTimeout(() => this.pushedNotificationIds.delete(notifId), this.VISION_SCAN_INTERVAL);

          const notification: AgentDecision = {
            type: 'show_notification',
            priority: 55,
            payload: {
              type: 'notification',
              title: `👁️ ${result.locationType || '环境观察'}`,
              body: result.proactiveSuggestion,
              icon: '🧠',
            } as NotificationPayload,
            reasoning: `视觉扫描: ${result.sceneDescription}`,
          };

          this.onProactivePush?.(notification);
        }
      }

      // 🔭 6. 兴趣模式：通过 LLM 动态生成知识卡片推送
      this.handleInterestModePush(result.sceneDescription || '', now).catch(e => {
        console.warn('[ARClaw] 🔭 兴趣模式推送异常:', e);
      });
    } catch (e) {
      console.error('[ARClaw] 👁️ 视觉扫描异常:', e);
    } finally {
      this.isVisionScanning = false;
    }
  }

  /**
   * 🔭 兴趣模式 v2：通过 LLM 动态生成知识卡片（支持任意物体）
   * 
   * 信息流模型: 物理信息(视觉扫描) + 用户信息(兴趣图谱) → LLM 知识引擎 → 内容层(知识卡片) → 呈现层(侧边面板)
   * 
   * 不再局限于特定物体的模板匹配，而是对视觉场景描述调 LLM 生成三层递进知识卡片。
   */
  private async handleInterestModePush(sceneDescription: string, now: number): Promise<void> {
    // 通过 _agentModeGetter 获取当前模式
    const currentMode = this._agentModeGetter?.();
    if (currentMode !== 'interest') return;

    if (!sceneDescription || sceneDescription.length < 5) return;

    // 防重复推送：同一场景 2 分钟内不重复
    const sceneKey = sceneDescription.slice(0, 30).toLowerCase().replace(/\s+/g, '_');
    const pushId = `interest_${sceneKey}_${Math.floor(now / 120_000)}`;
    if (this.pushedNotificationIds.has(pushId)) return;

    console.log(`[ARClaw] 🔭 兴趣模式: 正在为场景生成知识卡片...`);

    // 🔥 获取用户兴趣图谱（用于个性化）
    let userInterests: Record<string, any> = {};
    try {
      const userCtx = this.contextEngine.getUserContext();
      userInterests = userCtx.interests || {};
    } catch { /* ignore */ }

    // 🔥 调用 SkillManager 的 LLM 知识生成引擎
    const card = await this.skillManager.generateInterestCard(sceneDescription, userInterests);
    if (!card) {
      console.log(`[ARClaw] 🔭 兴趣模式: 场景无趣或生成失败，跳过推送`);
      return;
    }

    // 标记已推送
    this.pushedNotificationIds.add(pushId);
    setTimeout(() => this.pushedNotificationIds.delete(pushId), 120_000);

    console.log(`[ARClaw] 🔭 兴趣模式: 生成知识卡片「${card.subject}」(${card.layers.length}层)`);

    // 🔥 推送第一层（概览）作为通知气泡
    const firstLayer = card.layers[0];
    if (firstLayer) {
      const notification: AgentDecision = {
        type: 'show_notification',
        priority: 70,
        payload: {
          type: 'notification',
          title: card.title,
          body: firstLayer.content,
          icon: firstLayer.icon || '🔭',
        } as NotificationPayload,
        reasoning: `兴趣模式: 识别到「${card.subject}」`,
      };
      this.onProactivePush?.(notification);
    }

    // 🔥 推送多层知识卡片作为侧边面板
    if (card.layers.length > 1 && this.onSidePanel) {
      const items = card.layers.map(layer => ({
        icon: layer.icon || '📌',
        label: layer.title,
        value: layer.content.slice(0, 60) + (layer.content.length > 60 ? '...' : ''),
      }));

      // 稍延迟推送面板（让通知先展示）
      setTimeout(() => {
        this.onSidePanel?.({
          type: 'side_panel',
          panelId: `interest_${card.subject.slice(0, 20).replace(/\s+/g, '_')}_${now}`,
          side: 'right',
          contentType: 'info_card',
          title: card.title,
          icon: '🔭',
          content: {
            primary: firstLayer?.content || '',
            secondary: card.tags.map(t => `#${t}`).join(' '),
            items,
            tags: card.tags.map(t => ({ text: t, color: 'rgba(84,160,255,0.8)' })),
            actions: [
              { id: 'deep_dive', text: '📖 深入了解', icon: '📖' },
              { id: 'bookmark', text: '💾 收藏', icon: '💾' },
            ],
          },
          expandable: true,
          autoCloseMs: 60_000,
        });
      }, 2000);
    }
  }

  /** 🔭 Agent 模式查询回调（由 store 注入） */
  private _agentModeGetter: (() => string) | null = null;
  
  /** 注册 Agent 模式查询回调 */
  registerAgentModeGetter(getter: () => string): void {
    this._agentModeGetter = getter;
  }

  /**
   * 将视觉分析结果存入记忆系统
   */
  private storeVisionMemory(
    result: VisionAnalysisResult,
    physCtx: { location: any; timeOfDay: string; timestamp: number }
  ): void {
    const memory = this.contextEngine.getMemorySystem();
    const locKey = physCtx.location
      ? `${physCtx.location.latitude.toFixed(4)},${physCtx.location.longitude.toFixed(4)}`
      : 'unknown_location';

    // 记忆环境快照
    memory.remember('event', `vision_${locKey}_${Date.now()}`, {
      scene: result.sceneDescription,
      objects: result.objects,
      locationType: result.locationType,
      atmosphere: result.atmosphere,
      keywords: result.memoryKeywords,
      location: physCtx.location,
      timeOfDay: physCtx.timeOfDay,
      timestamp: physCtx.timestamp,
    }, 0.7);

    // 更新知识图谱 - 地点类型
    if (result.locationType && physCtx.location) {
      memory.addKnowledge({
        entityType: 'location',
        entityId: locKey,
        relation: result.locationType,
        weight: 1,
        lastInteraction: Date.now(),
      });
    }

    // 更新知识图谱 - 环境关键词
    for (const keyword of result.memoryKeywords) {
      memory.addKnowledge({
        entityType: 'location',
        entityId: `env:${keyword}`,
        relation: `seen_at_${result.locationType || 'unknown'}`,
        weight: 1,
        lastInteraction: Date.now(),
      });
    }

    // 记录交互
    this.contextEngine.recordInteraction('vision_scan', locKey, {
      scene: result.sceneDescription,
      suggestion: result.proactiveSuggestion,
    });

    console.log(`[ARClaw] 🧠 环境记忆已保存: ${result.locationType} [${result.memoryKeywords.join(', ')}]`);
  }

  /**
   * 构建物理上下文描述
   */
  private buildPhysicalContextDesc(physCtx: any): string {
    const parts: string[] = [];
    parts.push(`时间: ${new Date().toLocaleTimeString('zh-CN')}, 时段: ${physCtx.timeOfDay}`);
    if (physCtx.location) {
      parts.push(`GPS: ${physCtx.location.latitude.toFixed(4)}, ${physCtx.location.longitude.toFixed(4)}`);
      if (physCtx.location.address) parts.push(`地址: ${physCtx.location.address}`);
    }
    parts.push(`电量: ${physCtx.battery}%${physCtx.isCharging ? '(充电中)' : ''}`);
    parts.push(`运动: ${physCtx.motion.activityType}, 步数: ${physCtx.motion.stepCount}`);
    parts.push(`网络: ${physCtx.networkType}`);
    return parts.join('\n');
  }

  /**
   * 构建用户上下文描述
   */
  private buildUserContextDesc(userCtx: any): string {
    const parts: string[] = [];
    parts.push(`活动: ${userCtx.currentActivity.description}`);
    parts.push(`情绪: ${userCtx.emotionHint.primary}`);
    parts.push(`时段: ${userCtx.dailyRhythm.currentPeriod}`);

    const upcoming = (userCtx.schedule || []).filter(
      (s: any) => s.startTime > Date.now()
    ).slice(0, 2);
    if (upcoming.length > 0) {
      parts.push(`日程: ${upcoming.map((s: any) => {
        const min = Math.round((s.startTime - Date.now()) / 60000);
        return `${s.title}(${min}分钟后)`;
      }).join(', ')}`);
    }

    const urgentTodos = (userCtx.todos || []).filter(
      (t: any) => !t.completed && t.priority === 'high'
    );
    if (urgentTodos.length > 0) {
      parts.push(`紧急待办: ${urgentTodos.map((t: any) => t.title).join(', ')}`);
    }

    parts.push(`温度偏好: ${userCtx.preferences.preferredTemperature}°C`);
    return parts.join('\n');
  }

  // ---- 主动推送系统 (增强版) ----

  private startProactiveLoop(): void {
    setTimeout(() => {
      this.pushWelcomeNotification();
    }, 5000);

    this.proactiveTimer = setInterval(() => {
      this.checkAndPushProactive();
    }, this.PROACTIVE_INTERVAL);
  }

  private pushWelcomeNotification(): void {
    const notifId = 'welcome';
    if (this.pushedNotificationIds.has(notifId)) return;
    this.pushedNotificationIds.add(notifId);

    const notification: AgentDecision = {
      type: 'show_notification',
      priority: 60,
      payload: {
        type: 'notification',
        title: '🤖 AR-Claw 已就绪',
        body: '传感器/记忆/用户画像已加载，开始感知你的世界',
        icon: '🧠',
      } as NotificationPayload,
      reasoning: 'Agent 启动后的主动欢迎推送 (多信号融合版)',
    };

    this.onProactivePush?.(notification);
  }

  /**
   * 🔥 增强的主动推送 (基于完整上下文)
   * 
   * 🔥 静默模式检查: agentMode === 'silent' 时跳过所有主动推送
   */
  private async checkAndPushProactive(): Promise<void> {
    const now = Date.now();
    if (now - this.lastProactivePushTime < this.PROACTIVE_INTERVAL) return;
    this.lastProactivePushTime = now;

    // 🔥 静默模式: 跳过所有主动推送（通过 _agentModeGetter 查询，避免 import Store）
    const currentAgentMode = this._agentModeGetter?.();
    if (currentAgentMode === 'silent') {
      console.log('[ARClaw] 🔇 静默模式: 跳过主动推送');
      return;
    }

    const physCtx = this.contextEngine.getPhysicalContext();
    const userCtx = this.contextEngine.getUserContext();
    const devices = physCtx.nearbyDevices;

    // === 策略1: 设备告警 ===
    for (const device of devices) {
      const criticalAlerts = device.status.alerts.filter(a => a.level === 'critical');
      if (criticalAlerts.length > 0) {
        const notifId = `alert_${device.id}_${criticalAlerts[0].message}`;
        if (this.pushedNotificationIds.has(notifId)) continue;
        this.pushedNotificationIds.add(notifId);

        const notification: AgentDecision = {
          type: 'show_notification',
          priority: 95,
          payload: {
            type: 'notification',
            title: `⚠️ ${device.name} 告警`,
            body: criticalAlerts[0].message,
            icon: '🔴',
          } as NotificationPayload,
          reasoning: `设备 ${device.name} 有紧急告警，Agent 主动推送`,
        };
        this.onProactivePush?.(notification);
        return;
      }
    }

    // === 🔥 策略2: 日程提醒 ===
    const upcomingSchedule = userCtx.schedule.filter(
      s => !s.reminded && s.startTime > now && s.startTime - now < s.reminderMinutes * 60 * 1000
    );
    for (const item of upcomingSchedule.slice(0, 1)) {
      const notifId = `schedule_${item.id}`;
      if (this.pushedNotificationIds.has(notifId)) continue;
      this.pushedNotificationIds.add(notifId);

      const minutesLeft = Math.round((item.startTime - now) / 60000);
      const notification: AgentDecision = {
        type: 'show_notification',
        priority: 85,
        payload: {
          type: 'notification',
          title: `📅 ${item.title}`,
          body: `${minutesLeft} 分钟后开始${item.location ? ` · ${item.location}` : ''}`,
          icon: '📅',
        } as NotificationPayload,
        reasoning: `日程提醒: ${item.title}`,
      };
      this.onProactivePush?.(notification);

      // 标记已提醒
      this.contextEngine.getUserInfoService().markScheduleReminded(item.id);
      return;
    }

    // === 🔥 策略3: 久坐提醒 ===
    const sedentaryCheck = this.contextEngine.getUserInfoService().checkSedentaryReminder();
    if (sedentaryCheck.needed) {
      const notifId = `sedentary_${Math.floor(now / 3600000)}`;
      if (!this.pushedNotificationIds.has(notifId)) {
        this.pushedNotificationIds.add(notifId);
        setTimeout(() => this.pushedNotificationIds.delete(notifId), 3600000);

        const notification: AgentDecision = {
          type: 'show_notification',
          priority: 60,
          payload: {
            type: 'notification',
            title: '🧘 该活动一下了',
            body: `你已经坐了 ${sedentaryCheck.minutesSitting} 分钟，站起来活动一下吧`,
            icon: '🚶',
          } as NotificationPayload,
          reasoning: `久坐 ${sedentaryCheck.minutesSitting} 分钟提醒`,
        };
        this.onProactivePush?.(notification);
        return;
      }
    }

    // === 🔥 策略4: 电量提醒 ===
    if (physCtx.battery < 15 && !physCtx.isCharging) {
      const notifId = 'low_battery';
      if (!this.pushedNotificationIds.has(notifId)) {
        this.pushedNotificationIds.add(notifId);
        setTimeout(() => this.pushedNotificationIds.delete(notifId), 300000);

        const notification: AgentDecision = {
          type: 'show_notification',
          priority: 70,
          payload: {
            type: 'notification',
            title: '🔋 电量不足',
            body: `当前电量 ${physCtx.battery}%，建议找地方充电`,
            icon: '🔋',
          } as NotificationPayload,
          reasoning: `电量 ${physCtx.battery}% 低电量提醒`,
        };
        this.onProactivePush?.(notification);
        return;
      }
    }

    // === 策略5: AI 环境分析 ===
    if (devices.length > 0) {
      const sceneDesc = devices
        .map(d => `${d.name}(${d.type}): ${JSON.stringify(d.status.metrics)}`)
        .join('; ');

      const userContextStr = `活动:${userCtx.currentActivity.description}; 情绪:${userCtx.emotionHint.primary}; 时段:${userCtx.dailyRhythm.currentPeriod}`;

      try {
        const reasoning = await callAgentReasoning(
          `[设备] ${sceneDesc}\n[用户] ${userContextStr}\n请给出主动性建议。`
        );
        if (reasoning && reasoning.length > 5) {
          const notifId = `proactive_${now}`;
          this.pushedNotificationIds.add(notifId);

          const notification: AgentDecision = {
            type: 'show_notification',
            priority: 50,
            payload: {
              type: 'notification',
              title: '💡 Agent 洞察',
              body: reasoning,
              icon: '🧠',
            } as NotificationPayload,
            reasoning: 'Agent 多信号融合环境分析推送',
          };
          this.onProactivePush?.(notification);
        }
      } catch {
        // 静默失败
      }
    }

    // === 策略6: 空闲时基于时段的问候 ===
    if (devices.length === 0) {
      const notifId = 'idle_reminder';
      if (!this.pushedNotificationIds.has(notifId)) {
        this.pushedNotificationIds.add(notifId);
        setTimeout(() => this.pushedNotificationIds.delete(notifId), 120_000);

        const period = userCtx.dailyRhythm.currentPeriod;
        const greetings: Record<string, string> = {
          sleep: '深夜了，注意休息 🌙',
          morning: '早上好！今天也是元气满满的一天 ☀️',
          work_am: '上午工作时间，保持专注 💪',
          lunch: '午饭时间到了，别忘了吃饭 🍚',
          work_pm: '下午好，继续加油 💪',
          evening: '辛苦了，适当放松一下 🌆',
          night: '夜深了，早点休息 🌙',
        };
        const greeting = greetings[period] || '你好 👋';

        // 🔥 如果有待办事项，补充提醒
        const urgentTodos = userCtx.todos.filter(t => !t.completed && t.priority === 'high');
        const bodyExtra = urgentTodos.length > 0
          ? `\n还有 ${urgentTodos.length} 个紧急待办哦`
          : '';

        const notification: AgentDecision = {
          type: 'show_notification',
          priority: 30,
          payload: {
            type: 'notification',
            title: '🤖 Agent',
            body: greeting + bodyExtra,
            icon: '💬',
          } as NotificationPayload,
          reasoning: `Agent 空闲时基于时段(${period})和用户状态的问候`,
        };
        this.onProactivePush?.(notification);
      }
    }

    // === 策略7已移除: 不再主动询问用户 "想了解你xxx"，影响体验 ===

    // === 🔥 策略8: 侧边面板自主决策 ===
    this.checkAndPushSidePanels(now, physCtx, userCtx, devices);
  }

  // ---- 🔥 侧边面板自主决策系统 ----

  /** 已推送的侧边面板 ID Set (防重复) */
  private pushedSidePanelIds = new Set<string>();

  /**
   * 🔥 Agent 自主决策 - 主动弹出侧边面板
   * 
   * 策略:
   * - 检测到多设备时，左侧弹出「设备概览」面板
   * - 有即将到来的日程时，右侧弹出「日程摘要」面板
   * - 环境变化时（电量低/运动切换/时段变化），弹出「环境快报」面板
   * - 久坐/健康提醒时，弹出建议面板
   */
  private checkAndPushSidePanels(
    now: number,
    physCtx: ReturnType<typeof this.contextEngine.getPhysicalContext>,
    userCtx: ReturnType<typeof this.contextEngine.getUserContext>,
    devices: ReturnType<typeof this.contextEngine.getPhysicalContext>['nearbyDevices']
  ): void {
    if (!this.onSidePanel) return;

    // 🔥 静默模式: 不主动弹出侧边面板（通过 _agentModeGetter 查询，避免 import Store）
    const currentAgentMode = this._agentModeGetter?.();
    if (currentAgentMode === 'silent') return;

    // --- 8a: 多设备检测 → 左侧弹出设备概览 ---
    // 🔥 缺陷一修复: 使用固定panelId + 内容哈希去重，避免重复弹出相似内容
    if (devices.length >= 2) {
      const spId = `sp_devices_overview`; // 固定ID，同一时刻只存在一个设备概览面板
      const contentHash = devices.map(d => `${d.id}:${d.status.online}`).sort().join('|');
      const hashKey = `${spId}_${contentHash}`;

      if (!this.pushedSidePanelIds.has(hashKey)) {
        this.pushedSidePanelIds.add(hashKey);
        setTimeout(() => this.pushedSidePanelIds.delete(hashKey), 90_000);

        const items = devices.map(d => ({
          label: d.name,
          value: d.status.online ? '在线' : '离线',
          icon: this.getDeviceIcon(d.type),
          highlight: d.status.alerts.some(a => a.level === 'critical'),
        }));

        const alertCount = devices.reduce(
          (sum, d) => sum + d.status.alerts.filter(a => a.level === 'critical' || a.level === 'warning').length,
          0
        );

        this.onSidePanel({
          type: 'side_panel',
          panelId: spId,
          side: 'left',
          contentType: 'device_detail',
          title: '设备概览',
          icon: '🏠',
          content: {
            primary: `检测到 ${devices.length} 台设备`,
            secondary: alertCount > 0 ? `⚠️ ${alertCount} 个告警` : '全部正常运行',
            items,
            tags: [
              { text: `${devices.length}台`, color: '#54a0ff' },
              ...(alertCount > 0 ? [{ text: `${alertCount}告警`, color: '#ff6b6b' }] : []),
            ],
          },
          expandable: true,
          autoCloseMs: 0,
        });
      }
    }

    // --- 8b: 即将到来的日程 → 右侧弹出日程摘要 ---
    const upcoming = userCtx.schedule.filter(
      s => s.startTime > now && s.startTime - now < 60 * 60 * 1000 // 1小时内
    ).slice(0, 3);

    if (upcoming.length > 0) {
      const spId = `sp_schedule_${Math.floor(now / 300_000)}`; // 5分钟粒度
      if (!this.pushedSidePanelIds.has(spId)) {
        this.pushedSidePanelIds.add(spId);
        setTimeout(() => this.pushedSidePanelIds.delete(spId), 300_000);

        const items = upcoming.map(s => {
          const minutesLeft = Math.round((s.startTime - now) / 60000);
          return {
            label: s.title,
            value: `${minutesLeft}分钟后`,
            icon: '📌',
            highlight: minutesLeft < 10,
          };
        });

        const nearest = upcoming[0];
        const nearestMin = Math.round((nearest.startTime - now) / 60000);

        this.onSidePanel({
          type: 'side_panel',
          panelId: spId,
          side: 'right',
          contentType: 'schedule',
          title: '日程提醒',
          icon: '📅',
          content: {
            primary: `${nearest.title} - ${nearestMin}分钟后`,
            secondary: nearest.location ? `📍 ${nearest.location}` : undefined,
            items,
            tags: [
              { text: `${upcoming.length}项`, color: '#54a0ff' },
              ...(nearestMin < 15 ? [{ text: '即将开始', color: '#ffa502' }] : []),
            ],
          },
          expandable: upcoming.length > 1,
          autoCloseMs: 0,
        });
      }
    }

    // --- 8c: 环境快报 (电量+运动+时段) → 左侧 ---
    // 🔥 缺陷一修复: 使用固定ID避免与设备概览重复
    const envSpId = `sp_env_report`; // 固定ID，环境快报同时只存在一个
    const envTimeKey = `${envSpId}_${Math.floor(now / 120_000)}`; // 时间粒度去重
    if (!this.pushedSidePanelIds.has(envTimeKey)) {
      // 只在特定条件下弹出（避免无意义推送）
      const shouldShowEnv =
        physCtx.battery < 30 ||                              // 电量 < 30%
        physCtx.motion.activityType !== 'stationary' ||      // 用户在运动
        (userCtx.emotionHint.primary === 'stressed' && userCtx.emotionHint.confidence > 0.6); // 检测到压力

      if (shouldShowEnv) {
        this.pushedSidePanelIds.add(envTimeKey);
        setTimeout(() => this.pushedSidePanelIds.delete(envTimeKey), 120_000);

        const items: Array<{ label: string; value: string; icon: string; highlight: boolean }> = [
          { label: '电量', value: `${physCtx.battery}%`, icon: '🔋', highlight: physCtx.battery < 20 },
          { label: '运动', value: physCtx.motion.activityType === 'stationary' ? '静坐' : physCtx.motion.activityType === 'walking' ? '步行' : physCtx.motion.activityType, icon: '🏃', highlight: false },
          { label: '步数', value: `${physCtx.motion.stepCount}`, icon: '👣', highlight: false },
          { label: '时段', value: userCtx.dailyRhythm.currentPeriod, icon: '🕐', highlight: false },
        ];

        if (physCtx.isCharging) {
          items.push({ label: '充电', value: '充电中', icon: '⚡', highlight: false });
        }

        let progress: number | undefined;
        if (physCtx.battery < 100) {
          progress = physCtx.battery;
        }

        this.onSidePanel({
          type: 'side_panel',
          panelId: envSpId,
          side: 'left',
          contentType: 'info_card',
          title: '环境快报',
          icon: '📊',
          content: {
            primary: physCtx.battery < 20 ? `⚡ 电量仅 ${physCtx.battery}%` : `当前${physCtx.motion.activityType === 'walking' ? '步行中' : userCtx.dailyRhythm.currentPeriod}`,
            secondary: userCtx.emotionHint.primary === 'stressed' ? '检测到压力偏高，建议放松' : undefined,
            items,
            progress,
            tags: [
              ...(physCtx.battery < 20 ? [{ text: '低电量', color: '#ff6b6b' }] : []),
              ...(physCtx.motion.activityType === 'walking' ? [{ text: '运动中', color: '#2ed573' }] : []),
            ],
          },
          expandable: true,
          autoCloseMs: 30_000, // 30秒后自动关闭
        });
      }
    }

    // --- 8d: 紧急待办 → 右侧弹出建议面板 ---
    const urgentTodos = userCtx.todos.filter(t => !t.completed && t.priority === 'high');
    if (urgentTodos.length > 0) {
      const todoSpId = `sp_todo_${Math.floor(now / 300_000)}`;
      if (!this.pushedSidePanelIds.has(todoSpId)) {
        this.pushedSidePanelIds.add(todoSpId);
        setTimeout(() => this.pushedSidePanelIds.delete(todoSpId), 300_000);

        const items = urgentTodos.slice(0, 5).map(t => ({
          label: t.title,
          value: t.dueTime ? `${Math.round((t.dueTime - now) / 60000)}分钟` : '无期限',
          icon: '🔴',
          highlight: !!(t.dueTime && t.dueTime - now < 30 * 60000),
        }));

        this.onSidePanel({
          type: 'side_panel',
          panelId: todoSpId,
          side: 'right',
          contentType: 'suggestion',
          title: '紧急待办',
          icon: '📌',
          content: {
            primary: `${urgentTodos.length} 项紧急待办`,
            secondary: '建议优先处理',
            items,
            tags: [
              { text: `${urgentTodos.length}项`, color: '#ff6b6b' },
            ],
          },
          expandable: urgentTodos.length > 2,
          autoCloseMs: 0,
        });
      }
    }
  }

  /** 获取设备类型图标 */
  private getDeviceIcon(type: string): string {
    const icons: Record<string, string> = {
      air_conditioner: '❄️',
      air_purifier: '🌬️',
      robot_vacuum: '🤖',
      smart_speaker: '🔊',
      nas: '💾',
      server: '🖥️',
      ups: '🔌',
      generic: '📱',
    };
    return icons[type] || '📱';
  }


  // ---- Private ----

  private initSpatialMessageStore(): void {
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;

    this.spatialMessageStore.set('spot-001', [
      {
        id: 'msg-001',
        content: '这家肠粉 06 年就在了，老板娘还认得我妈',
        author: { name: '陈小鱼', anonymous: false },
        location: null,
        anchorQrId: 'spot-001',
        createdAt: now - 3 * DAY,
        likes: 47,
        replies: [
          {
            id: 'reply-001',
            content: '真的吗！下次带我妈也去试试',
            author: { name: '小美', anonymous: false },
            createdAt: now - 2 * DAY,
            likes: 5,
          },
        ],
        expiresAt: now + 365 * DAY,
        emotion: 'warm',
        pinned: false,
      },
      {
        id: 'msg-002',
        content: '下雨天这里有只橘猫会来躲雨 🐱',
        author: { name: '匿名', anonymous: true },
        location: null,
        anchorQrId: 'spot-001',
        createdAt: now - 7 * DAY,
        likes: 132,
        replies: [
          {
            id: 'reply-002',
            content: '我也见过！超级可爱的胖橘！',
            author: { name: '猫猫爱好者', anonymous: false },
            createdAt: now - 5 * DAY,
            likes: 23,
          },
          {
            id: 'reply-003',
            content: '哈哈哈 它叫大橘 整条巷子的人都认识它',
            author: { name: '巷子原住民', anonymous: false },
            createdAt: now - 4 * DAY,
            likes: 45,
          },
        ],
        expiresAt: now + 365 * DAY,
        emotion: 'funny',
        pinned: false,
      },
      {
        id: 'msg-003',
        content: '我爷爷以前住这里，门牌号都没变',
        author: { name: '老张', anonymous: false },
        location: null,
        anchorQrId: 'spot-001',
        createdAt: now - 60 * DAY,
        likes: 89,
        replies: [],
        expiresAt: now + 365 * DAY,
        emotion: 'nostalgic',
        pinned: false,
      },
      {
        id: 'msg-004',
        content: '2019.6.14 在这棵树下第一次牵手 💕',
        author: { name: '匿名', anonymous: true },
        location: null,
        anchorQrId: 'spot-001',
        createdAt: now - 365 * DAY,
        likes: 213,
        replies: [
          {
            id: 'reply-004',
            content: '好甜！祝福你们！',
            author: { name: '路人甲', anonymous: false },
            createdAt: now - 300 * DAY,
            likes: 12,
          },
        ],
        expiresAt: now + 365 * DAY,
        emotion: 'warm',
        pinned: true,
      },
      {
        id: 'msg-005',
        content: '加班到凌晨两点，在这里吃了碗牛肉面，人间值得',
        author: { name: '深夜打工人', anonymous: true },
        location: null,
        anchorQrId: 'spot-001',
        createdAt: now - 1 * DAY,
        likes: 28,
        replies: [],
        expiresAt: now + 30 * DAY,
        emotion: 'warm',
        pinned: false,
      },
    ]);

    this.spatialMessageStore.set('spot-002', [
      {
        id: 'msg-101',
        content: '这家手冲咖啡是我喝过最好的，老板是前星巴克烘焙师',
        author: { name: '咖啡控小王', anonymous: false },
        location: null,
        anchorQrId: 'spot-002',
        createdAt: now - 5 * DAY,
        likes: 67,
        replies: [],
        expiresAt: now + 365 * DAY,
        emotion: 'informative',
        pinned: false,
      },
      {
        id: 'msg-102',
        content: '周末下午来这里坐坐，看窗外的梧桐树发呆，治愈了一周的疲惫',
        author: { name: '匿名', anonymous: true },
        location: null,
        anchorQrId: 'spot-002',
        createdAt: now - 2 * DAY,
        likes: 45,
        replies: [],
        expiresAt: now + 30 * DAY,
        emotion: 'warm',
        pinned: false,
      },
    ]);
  }
}
