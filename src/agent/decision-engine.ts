import { getTextApiConfig, hasApiKey } from './api-config';
import type {
  AgentDecision,
  DetectedDevice,
  SpatialMessage,
  DevicePanelPayload,
  SpatialMessagePayload,
  AgentSuggestion,
  QRPose,
  UserContext,
  PhysicalContext,
} from '../types';
import {
  generateDeviceSuggestionsAI,
  analyzeSpatialMessagesAI,
  agentReasoning,
} from './ai-service';
import type { AISpatialSummary } from './ai-service';

/**
 * AI 更新回调类型
 */
export type AIUpdateCallback = (reason: string) => void;

/**
 * Agent 决策引擎 (多信号融合版)
 * 
 * 对齐信息流模型:
 * 物理信息 + 用户信息 → 决策引擎 → 内容层 → 呈现层
 * 
 * 改进:
 * - 设备决策真正使用 userContext 和 physicalContext
 * - LLM prompt 注入完整的环境+用户上下文
 * - 基于日程/待办/习惯进行主动推送
 * - 基于用户偏好调整优先级
 */
export class DecisionEngine {
  /** 视野内最大面板数 */
  private maxVisiblePanels = 5;

  /** AI 建议缓存 */
  private aiSuggestionsCache: Map<string, {
    suggestions: AgentSuggestion[];
    timestamp: number;
    metricsHash: string;
  }> = new Map();

  /** AI 空间留言分析缓存 */
  private aiSpatialCache: Map<string, {
    summary: AISpatialSummary;
    timestamp: number;
  }> = new Map();

  /** 正在请求中的设备 ID Set */
  private pendingDeviceRequests: Set<string> = new Set();
  /** 正在请求中的锚点 ID Set */
  private pendingSpatialRequests: Set<string> = new Set();

  /** 🔥 场景推理请求节流时间戳 (sourceKey → lastRequestTime) */
  private sceneReasoningLastRequest: Map<string, number> = new Map();
  /** 场景推理最小请求间隔 (30秒) */
  private readonly SCENE_REASONING_THROTTLE = 30_000;

  /** 缓存有效期 (ms) */
  private readonly CACHE_TTL = 60_000;

  /** Agent 推理缓存 - 按来源分开存储，避免多设备来回覆盖闪烁 */
  private reasoningMap: Map<string, { text: string; timestamp: number }> = new Map();
  /** 推理过期时间 60秒 */
  private readonly REASONING_TTL = 60_000;

  /** AI 更新回调 */
  private onAIUpdate: AIUpdateCallback | null = null;

  setAIUpdateCallback(callback: AIUpdateCallback): void {
    this.onAIUpdate = callback;
  }

  /** 获取所有活跃推理（自动清理过期的） */
  getAllReasonings(): Array<{ sourceId: string; text: string; timestamp: number }> {
    const now = Date.now();
    const result: Array<{ sourceId: string; text: string; timestamp: number }> = [];
    for (const [sourceId, entry] of this.reasoningMap) {
      if (now - entry.timestamp > this.REASONING_TTL) {
        this.reasoningMap.delete(sourceId);
      } else {
        result.push({ sourceId, text: entry.text, timestamp: entry.timestamp });
      }
    }
    return result;
  }

  /** 兼容旧代码：获取最新一条推理 */
  getLastReasoning(): string {
    const all = this.getAllReasonings();
    if (all.length === 0) return '';
    return all.sort((a, b) => b.timestamp - a.timestamp)[0].text;
  }

  getDeviceSuggestionsCache(): Map<string, { suggestions: AgentSuggestion[]; timestamp: number }> {
    return this.aiSuggestionsCache;
  }

  getSpatialCache(): Map<string, { summary: AISpatialSummary; timestamp: number }> {
    return this.aiSpatialCache;
  }

  /**
   * 🔥 对检测到的设备进行决策 (多信号融合)
   * 
   * 改进: userContext 和 physicalContext 真正参与决策
   */
  decideForDevices(
    devices: DetectedDevice[],
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): AgentDecision[] {
    const decisions: AgentDecision[] = [];

    for (const device of devices) {
      // 🔥 新增: 基于用户偏好和上下文计算优先级
      const priority = this.calculateContextAwarePriority(device, userContext, physicalContext);

      // 先用缓存的 AI 建议 / fallback 建议
      const suggestions = this.getSuggestionsForDevice(device, userContext);

      // 🔥 新增: 异步 AI 建议注入完整上下文
      this.triggerContextAwareAISuggestions(device, userContext, physicalContext);

      // 查找该设备专属的推理文本
      const deviceReasoning = this.reasoningMap.get(device.id)?.text
        || this.getLastReasoning()
        || `检测到${device.name}，距离约${device.pose.estimatedDistance.toFixed(1)}m`;

      decisions.push({
        type: 'show_device_panel',
        priority,
        payload: {
          type: 'device_panel',
          device,
          suggestions,
        } as DevicePanelPayload,
        reasoning: deviceReasoning,
      });
    }

    // 🔥 场景推理注入完整上下文
    if (devices.length > 0) {
      this.triggerContextAwareSceneReasoning(devices, userContext, physicalContext);
    }

    // ⚠️ 注意: proactive 通知不在这里产生！
    // 通知由 ARClaw.checkAndPushProactive() 定时推送，避免每帧重复创建
    // generateProactiveDecisions 已移除，防止60fps下每帧都创建通知面板

    return decisions
      .sort((a, b) => b.priority - a.priority)
      .slice(0, this.maxVisiblePanels);
  }

  /**
   * 🔥 对空间留言进行决策 (融合用户信息)
   */
  decideForSpatialMessages(
    messages: SpatialMessage[],
    anchorId: string,
    pose: QRPose,
    userContext: UserContext
  ): AgentDecision | null {
    if (messages.length === 0) return null;

    const filteredMessages = this.filterAndSortMessages(messages, userContext);

    // 异步 AI 分析
    this.triggerAISpatialAnalysis(anchorId, messages);

    const cached = this.aiSpatialCache.get(anchorId);
    const aiComment = cached?.summary?.comment || '';

    // 🔥 基于用户情绪调整推荐策略
    let priorityBoost = 0;
    if (userContext.emotionHint.primary === 'curious') {
      priorityBoost += 10;
    } else if (userContext.emotionHint.primary === 'stressed') {
      // 压力大时降低非紧急内容的优先级
      priorityBoost -= 10;
    }

    return {
      type: 'show_spatial_messages',
      priority: 80 + priorityBoost,
      payload: {
        type: 'spatial_messages',
        pose,
        messages: filteredMessages.slice(0, 10),
        anchorQrId: anchorId,
        totalCount: messages.length,
        aiSummary: cached?.summary || undefined,
      } as SpatialMessagePayload & { aiSummary?: AISpatialSummary },
      reasoning: aiComment || `发现 ${messages.length} 条空间留言`,
    };
  }

  // ============================================================
  // 🔥 多信号融合的优先级计算
  // ============================================================

  /**
   * 基于设备状态 + 用户上下文 + 物理环境计算优先级
   */
  private calculateContextAwarePriority(
    device: DetectedDevice,
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): number {
    let priority = 50;

    // -- 设备告警 --
    if (device.status.alerts.length > 0) {
      const maxLevel = device.status.alerts.reduce((max, a) => {
        const levels: Record<string, number> = { info: 1, warning: 2, critical: 3 };
        return Math.max(max, levels[a.level] || 0);
      }, 0);
      priority += maxLevel * 15;
    }

    // -- 距离 --
    if (device.pose.estimatedDistance < 1) {
      priority += 20;
    } else if (device.pose.estimatedDistance < 2) {
      priority += 10;
    }

    // 🔥 -- 用户偏好: 常用设备优先 --
    if (userContext.preferences.frequentDevices.includes(device.id)) {
      priority += 10;
    }

    // 🔥 -- 关联待办: 有相关待办的设备优先 --
    const relatedTodo = userContext.todos.find(
      t => t.relatedDeviceId === device.id && !t.completed
    );
    if (relatedTodo) {
      priority += relatedTodo.priority === 'high' ? 20 : 10;
    }

    // 🔥 -- 注意力: 用户正在关注的设备优先 --
    if (userContext.attentionFocus?.targetId === device.id) {
      const focusDuration = userContext.attentionFocus.duration;
      if (focusDuration > 3000) priority += 15;
      else if (focusDuration > 1000) priority += 5;
    }

    // 🔥 -- 时间段: 工作时间服务器/NAS 优先，非工作时间家电优先 --
    const period = userContext.dailyRhythm.currentPeriod;
    if (['work_am', 'work_pm'].includes(period)) {
      if (device.type === 'server' || device.type === 'nas') {
        priority += 10;
      }
    } else {
      if (['air_conditioner', 'air_purifier', 'robot_vacuum', 'smart_speaker'].includes(device.type)) {
        priority += 5;
      }
    }

    // 🔥 -- 电量低时降低非紧急面板优先级 --
    if (physicalContext.battery < 20 && device.status.alerts.every(a => a.level !== 'critical')) {
      priority -= 10;
    }

    // 🔥 -- 用户情绪: 压力大时紧急告警更优先 --
    if (userContext.emotionHint.primary === 'stressed') {
      if (device.status.alerts.some(a => a.level === 'critical')) {
        priority += 10;
      }
    }

    return Math.min(100, Math.max(0, priority));
  }

  // ============================================================
  // 🔥 上下文感知的 AI 调用
  // ============================================================

  /**
   * 🔥 注入完整上下文的设备建议
   */
  private triggerContextAwareAISuggestions(
    device: DetectedDevice,
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): void {
    if (!hasApiKey(getTextApiConfig().apiKey)) return;
    const metricsHash = JSON.stringify(device.status.metrics);
    const cached = this.aiSuggestionsCache.get(device.id);

    // 🔥 缺陷四增强: metricsHash 相同或缓存未过期，都不重新请求
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return; // 缓存未过期
    }
    if (cached && cached.metricsHash === metricsHash) {
      return; // 指标没变
    }

    if (this.pendingDeviceRequests.has(device.id)) return;
    this.pendingDeviceRequests.add(device.id);

    console.log(`[Agent] 🤖 请求上下文感知 AI 分析: ${device.name}`);

    // 🔥 构建包含用户上下文的 prompt
    generateDeviceSuggestionsAI(
      device.type,
      device.name,
      device.status.metrics,
      device.status.alerts,
      this.buildUserContextForPrompt(userContext, physicalContext)
    ).then((aiSuggestions) => {
      if (aiSuggestions.length > 0) {
        const agentSuggestions: AgentSuggestion[] = aiSuggestions.map((s, i) => ({
          id: `ai-${device.id}-${i}`,
          text: s.text,
          icon: s.icon,
          action: () => console.log(`[AI Action] ${s.text}`),
        }));

        this.aiSuggestionsCache.set(device.id, {
          suggestions: agentSuggestions,
          timestamp: Date.now(),
          metricsHash,
        });

        this.onAIUpdate?.(`AI 设备建议已更新: ${device.name}`);
      }
    }).catch((err) => {
      console.error('[Agent] AI 设备建议失败:', err);
    }).finally(() => {
      this.pendingDeviceRequests.delete(device.id);
    });
  }

  /**
   * 🔥 注入完整上下文的场景推理
   */
  private triggerContextAwareSceneReasoning(
    devices: DetectedDevice[],
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): void {
    if (!hasApiKey(getTextApiConfig().apiKey)) return;
    // 🔥 缺陷四修复: 同一设备组合 30 秒内不重复请求，避免推理文字不停变化
    const sourceKey = devices.map(d => d.id).sort().join('+');
    const now = Date.now();
    const lastRequest = this.sceneReasoningLastRequest.get(sourceKey) || 0;
    if (now - lastRequest < this.SCENE_REASONING_THROTTLE) return;
    this.sceneReasoningLastRequest.set(sourceKey, now);

    const sceneDesc = devices
      .map((d) => `${d.name}(${d.type}): ${JSON.stringify(d.status.metrics)}`)
      .join('; ');

    // 🔥 融合完整上下文
    const contextDesc = this.buildFullContextDescription(
      sceneDesc,
      userContext,
      physicalContext
    );

    agentReasoning(contextDesc).then((reasoning) => {
      if (reasoning) {
        // 🔥 按设备组合作为 key，不再覆盖单条
        const sourceKey = devices.map(d => d.id).sort().join('+');
        this.reasoningMap.set(sourceKey, { text: reasoning, timestamp: Date.now() });
        this.onAIUpdate?.(`场景推理更新: ${reasoning}`);
      }
    }).catch(() => {
      // 静默失败
    });
  }

  /**
   * 异步调用 AI 分析空间留言
   */
  private triggerAISpatialAnalysis(anchorId: string, messages: SpatialMessage[]): void {
    if (!hasApiKey(getTextApiConfig().apiKey)) return;
    const cached = this.aiSpatialCache.get(anchorId);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) return;
    if (this.pendingSpatialRequests.has(anchorId)) return;
    this.pendingSpatialRequests.add(anchorId);

    const messagesForAI = messages.slice(0, 10).map((m) => ({
      id: m.id,
      content: m.content,
      author: m.author.name,
      likes: m.likes,
      emotion: m.emotion,
      createdAt: m.createdAt,
    }));

    analyzeSpatialMessagesAI(anchorId, messagesForAI)
      .then((summary) => {
        if (summary) {
          this.aiSpatialCache.set(anchorId, { summary, timestamp: Date.now() });
          this.onAIUpdate?.(`AI 空间留言分析完成: ${anchorId}`);
        }
      })
      .catch((err) => {
        console.error('[Agent] AI 空间留言分析失败:', err);
      })
      .finally(() => {
        this.pendingSpatialRequests.delete(anchorId);
      });
  }

  // ============================================================
  // 🔥 上下文描述构建 (for LLM prompt)
  // ============================================================

  /**
   * 构建用户上下文描述 (注入设备建议 prompt)
   */
  private buildUserContextForPrompt(
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): string {
    const parts: string[] = [];

    // 物理环境
    parts.push(`时间: ${new Date().toLocaleTimeString('zh-CN')}, 时段: ${physicalContext.timeOfDay}`);
    parts.push(`电量: ${physicalContext.battery}%${physicalContext.isCharging ? '(充电中)' : ''}`);
    if (physicalContext.location) {
      parts.push(`位置: ${physicalContext.location.latitude.toFixed(4)},${physicalContext.location.longitude.toFixed(4)}`);
    }
    parts.push(`运动: ${physicalContext.motion.activityType}, 步数: ${physicalContext.motion.stepCount}`);

    // 用户状态
    parts.push(`活动: ${userContext.currentActivity.description}`);
    parts.push(`情绪: ${userContext.emotionHint.primary}`);
    parts.push(`温度偏好: ${userContext.preferences.preferredTemperature}°C`);

    // 日程
    const upcoming = userContext.schedule.filter(s => s.startTime > Date.now()).slice(0, 2);
    if (upcoming.length > 0) {
      parts.push(`接下来的日程: ${upcoming.map(s => {
        const minutesLeft = Math.round((s.startTime - Date.now()) / 60000);
        return `${s.title}(${minutesLeft}分钟后)`;
      }).join(', ')}`);
    }

    // 待办
    const urgentTodos = userContext.todos.filter(t => !t.completed && t.priority === 'high');
    if (urgentTodos.length > 0) {
      parts.push(`紧急待办: ${urgentTodos.map(t => t.title).join(', ')}`);
    }

    return parts.join('\n');
  }

  /**
   * 构建完整场景描述 (for 场景推理 prompt)
   */
  private buildFullContextDescription(
    sceneDesc: string,
    userContext: UserContext,
    physicalContext: PhysicalContext
  ): string {
    const userContextStr = this.buildUserContextForPrompt(userContext, physicalContext);
    return `[设备环境] ${sceneDesc}\n[用户上下文]\n${userContextStr}`;
  }

  // ============================================================
  // 同步路径
  // ============================================================

  /**
   * 🔥 获取设备建议 (考虑用户上下文)
   */
  private getSuggestionsForDevice(
    device: DetectedDevice,
    userContext: UserContext
  ): AgentSuggestion[] {
    const cached = this.aiSuggestionsCache.get(device.id);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL * 2) {
      return cached.suggestions;
    }

    return this.generateContextAwareFallback(device, userContext);
  }

  /**
   * 🔥 上下文感知的 fallback 建议
   */
  private generateContextAwareFallback(
    device: DetectedDevice,
    userContext: UserContext
  ): AgentSuggestion[] {
    const suggestions: AgentSuggestion[] = [];
    const metrics = device.status.metrics;

    // 基础规则建议
    switch (device.type) {
      case 'air_conditioner': {
        const temp = metrics.temperature as number;
        const preferredTemp = userContext.preferences.preferredTemperature;
        if (Math.abs(temp - preferredTemp) > 2) {
          suggestions.push({
            id: 'ac-adjust',
            text: `室温 ${temp}°C，您偏好 ${preferredTemp}°C，建议调整`,
            icon: temp > preferredTemp ? '❄️' : '🔥',
            action: () => console.log('调整温度'),
          });
        }
        break;
      }
      case 'air_purifier': {
        const filterLife = metrics.filterLife as number;
        if (filterLife < 30) {
          suggestions.push({
            id: 'purifier-filter',
            text: `滤芯寿命仅剩 ${filterLife}%，建议更换`,
            icon: '⚠️',
            action: () => console.log('订购滤芯'),
          });
        }
        break;
      }
      case 'server':
      case 'nas': {
        const cpu = metrics.cpu as number;
        if (cpu > 80) {
          suggestions.push({
            id: 'server-cpu',
            text: `CPU ${cpu}% 高负载`,
            icon: '🔥',
            action: () => console.log('查看进程'),
          });
        }
        break;
      }
    }

    // 🔥 关联待办建议
    const relatedTodo = userContext.todos.find(
      t => t.relatedDeviceId === device.id && !t.completed
    );
    if (relatedTodo) {
      suggestions.push({
        id: `todo-${relatedTodo.id}`,
        text: `📌 ${relatedTodo.title}`,
        icon: relatedTodo.priority === 'high' ? '🔴' : '🟡',
        action: () => console.log(`完成待办: ${relatedTodo.title}`),
      });
    }

    if (suggestions.length > 0) {
      suggestions.push({
        id: 'ai-loading',
        text: 'AI 分析中...',
        icon: '🤖',
        action: () => {},
      });
    }

    return suggestions;
  }

  private filterAndSortMessages(
    messages: SpatialMessage[],
    _userContext: UserContext
  ): SpatialMessage[] {
    const now = Date.now();

    let recommendedIds: string[] = [];
    for (const [, cached] of this.aiSpatialCache) {
      if (cached.summary?.recommendedIds) {
        recommendedIds = cached.summary.recommendedIds;
        break;
      }
    }

    return messages
      .filter((m) => m.expiresAt > now)
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;

        const aRecommended = recommendedIds.includes(a.id);
        const bRecommended = recommendedIds.includes(b.id);
        if (aRecommended && !bRecommended) return -1;
        if (!aRecommended && bRecommended) return 1;

        const scoreA = this.calculateMessageScore(a, now);
        const scoreB = this.calculateMessageScore(b, now);
        return scoreB - scoreA;
      });
  }

  private calculateMessageScore(message: SpatialMessage, now: number): number {
    const ageHours = (now - message.createdAt) / (1000 * 60 * 60);
    const baseScore = message.likes * 2 + message.replies.length * 3;
    const decayFactor = Math.exp(-ageHours / 168);
    return baseScore * decayFactor;
  }
}
