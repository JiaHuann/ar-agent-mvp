/**
 * ============================================================
 * 🔥 OpenClaw 接口预留
 * ============================================================
 *
 * AR Claw Agent 多端协作架构：
 *
 *   ┌─────────────┐     ┌─────────────┐     ┌──────────────┐
 *   │  AR Claw    │◄───►│ Phone Claw  │◄───►│ Cloud Claw   │
 *   │  (Master)   │     │ (手机端)     │     │ (云端)        │
 *   └─────────────┘     └─────────────┘     └──────────────┘
 *         │                    │                    │
 *         ▼                    ▼                    ▼
 *   AR 眼镜 UI          手机 App 能力         云端 AI 服务
 *   手势/语音交互       相机/GPS/传感器       知识库/推理/搜索
 *   空间面板渲染         本地存储/文件         长期记忆/模型
 *
 * 通信协议：
 * - AR ↔ Phone: Capacitor Bridge / WebSocket / BLE
 * - AR ↔ Cloud: HTTPS / WebSocket / gRPC
 * - Phone ↔ Cloud: HTTPS / WebSocket
 *
 * AR Claw 是主控（Master），负责：
 * 1. 编排（Orchestrate）其他 Claw 的能力
 * 2. 决策最终呈现方式
 * 3. 管理用户交互状态
 */

// ============================================================
// 🔥 Claw 类型定义
// ============================================================

/** Claw 端类型 */
export type ClawType = 'ar' | 'phone' | 'cloud';

/** Claw 连接状态 */
export type ClawConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

/** Claw 能力声明 */
export interface ClawCapability {
  /** 能力 ID */
  id: string;
  /** 能力名称 */
  name: string;
  /** 能力分类 */
  category: 'sensor' | 'compute' | 'storage' | 'network' | 'ui' | 'ai' | 'device';
  /** 能力描述 */
  description: string;
  /** 是否需要授权 */
  requiresAuth: boolean;
  /** 输入参数 schema (JSON Schema 子集) */
  inputSchema?: Record<string, unknown>;
  /** 输出参数 schema */
  outputSchema?: Record<string, unknown>;
}

/** Claw 端信息 */
export interface ClawInfo {
  /** 唯一标识 */
  id: string;
  /** Claw 类型 */
  type: ClawType;
  /** 名称 */
  name: string;
  /** 版本 */
  version: string;
  /** 能力列表 */
  capabilities: ClawCapability[];
  /** 连接状态 */
  connectionState: ClawConnectionState;
  /** 最后心跳时间 */
  lastHeartbeat: number;
  /** 元数据 (设备信息等) */
  metadata: Record<string, unknown>;
}

// ============================================================
// 🔥 Claw 通信协议
// ============================================================

/** 消息类型 */
export type ClawMessageType =
  | 'handshake'        // 握手/注册
  | 'heartbeat'        // 心跳
  | 'capability_query' // 查询能力
  | 'capability_invoke'// 调用能力
  | 'capability_result'// 能力调用结果
  | 'event'            // 事件推送
  | 'context_sync'     // 上下文同步
  | 'disconnect';      // 断开连接

/** Claw 间消息 */
export interface ClawMessage {
  /** 消息 ID */
  id: string;
  /** 消息类型 */
  type: ClawMessageType;
  /** 发送方 Claw ID */
  from: string;
  /** 接收方 Claw ID ('*' = 广播) */
  to: string;
  /** 时间戳 */
  timestamp: number;
  /** 负载 */
  payload: unknown;
  /** 关联的请求 ID (用于 request-response 模式) */
  replyTo?: string;
}

/** 能力调用请求 */
export interface CapabilityInvokePayload {
  /** 目标 Claw ID */
  targetClawId: string;
  /** 能力 ID */
  capabilityId: string;
  /** 调用参数 */
  params: Record<string, unknown>;
  /** 超时时间 (ms) */
  timeoutMs?: number;
}

/** 能力调用结果 */
export interface CapabilityResultPayload {
  /** 是否成功 */
  success: boolean;
  /** 返回数据 */
  data?: unknown;
  /** 错误信息 */
  error?: string;
  /** 耗时 (ms) */
  durationMs: number;
}

/** 上下文同步负载 */
export interface ContextSyncPayload {
  /** 同步的上下文类型 */
  contextType: 'physical' | 'user' | 'memory' | 'full';
  /** 上下文数据 (部分更新) */
  data: Record<string, unknown>;
  /** 是否差分更新 */
  isDelta: boolean;
}

// ============================================================
// 🔥 Claw 接口 (各端实现)
// ============================================================

/**
 * Claw 通信传输层接口
 * 
 * 不同 Claw 端需要实现此接口来提供通信能力：
 * - Phone Claw: 通过 Capacitor Bridge / WebSocket
 * - Cloud Claw: 通过 HTTPS / WebSocket
 */
export interface ClawTransport {
  /** 连接到目标 Claw */
  connect(targetId: string, config: Record<string, unknown>): Promise<void>;
  /** 断开连接 */
  disconnect(targetId: string): Promise<void>;
  /** 发送消息 */
  send(message: ClawMessage): Promise<void>;
  /** 注册消息接收回调 */
  onMessage(callback: (message: ClawMessage) => void): void;
  /** 获取连接状态 */
  getConnectionState(targetId: string): ClawConnectionState;
}

/**
 * Claw 能力提供者接口
 * 
 * 每个 Claw 端需要实现此接口来暴露自己的能力
 */
export interface ClawCapabilityProvider {
  /** 获取此 Claw 的信息 */
  getInfo(): ClawInfo;
  /** 列出所有能力 */
  listCapabilities(): ClawCapability[];
  /** 调用一个能力 */
  invokeCapability(
    capabilityId: string,
    params: Record<string, unknown>
  ): Promise<CapabilityResultPayload>;
}

// ============================================================
// 🔥 Claw 注册中心 (AR Claw Master 管理)
// ============================================================

/**
 * ClawRegistry - AR Claw 主控的多端管理中心
 * 
 * 职责：
 * 1. 注册/注销远端 Claw
 * 2. 管理连接状态和心跳
 * 3. 路由能力调用到正确的 Claw
 * 4. 上下文同步
 */
export class ClawRegistry {
  /** 已注册的 Claw 端 */
  private claws: Map<string, ClawInfo> = new Map();
  /** 传输层实例 */
  private transports: Map<string, ClawTransport> = new Map();
  /** 能力路由表: capabilityId → clawId */
  private capabilityRoutes: Map<string, string> = new Map();
  /** 事件监听器 */
  private eventListeners: Map<string, Array<(data: unknown) => void>> = new Map();
  /** 心跳检测定时器 */
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  /** 心跳超时时间 (ms) */
  private static HEARTBEAT_TIMEOUT = 30000;
  /** 心跳检测间隔 (ms) */
  private static HEARTBEAT_CHECK_INTERVAL = 10000;

  constructor() {
    // 注册 AR Claw 自身 (Master)
    this.registerLocal();
  }

  /**
   * 注册本地 AR Claw (自身)
   */
  private registerLocal(): void {
    const arClawInfo: ClawInfo = {
      id: 'ar-claw-master',
      type: 'ar',
      name: 'AR Claw (Master)',
      version: '1.0.0',
      capabilities: [
        {
          id: 'ar.ui.panel',
          name: '空间面板渲染',
          category: 'ui',
          description: '在 AR 视野中渲染空间信息面板',
          requiresAuth: false,
        },
        {
          id: 'ar.ui.notification',
          name: '通知推送',
          category: 'ui',
          description: '在 AR 视野中推送通知',
          requiresAuth: false,
        },
        {
          id: 'ar.interaction.gesture',
          name: '手势交互',
          category: 'device',
          description: '接收和处理用户手势/按键输入',
          requiresAuth: false,
        },
        {
          id: 'ar.agent.reasoning',
          name: 'Agent 推理',
          category: 'ai',
          description: 'AR Claw 内置的 Agent ReAct 推理能力',
          requiresAuth: false,
        },
        {
          id: 'ar.context.physical',
          name: '物理上下文',
          category: 'sensor',
          description: '物理环境上下文（位置、时间、电量等）',
          requiresAuth: false,
        },
        {
          id: 'ar.context.user',
          name: '用户上下文',
          category: 'compute',
          description: '用户信息上下文（活动、意图、偏好等）',
          requiresAuth: false,
        },
      ],
      connectionState: 'connected',
      lastHeartbeat: Date.now(),
      metadata: { role: 'master' },
    };

    this.claws.set(arClawInfo.id, arClawInfo);
    // 注册自身能力到路由表
    for (const cap of arClawInfo.capabilities) {
      this.capabilityRoutes.set(cap.id, arClawInfo.id);
    }
  }

  /**
   * 注册一个远端 Claw
   */
  registerRemoteClaw(info: ClawInfo, transport: ClawTransport): void {
    this.claws.set(info.id, info);
    this.transports.set(info.id, transport);

    // 注册能力到路由表
    for (const cap of info.capabilities) {
      this.capabilityRoutes.set(cap.id, info.id);
    }

    console.log(`[ClawRegistry] ✅ 注册远端 Claw: ${info.name} (${info.type}), ${info.capabilities.length} 个能力`);
    this.emit('claw_registered', info);

    // 启动心跳检测
    this.startHeartbeatCheck();
  }

  /**
   * 注销一个 Claw
   */
  async unregisterClaw(clawId: string): Promise<void> {
    const claw = this.claws.get(clawId);
    if (!claw) return;

    // 移除能力路由
    for (const cap of claw.capabilities) {
      if (this.capabilityRoutes.get(cap.id) === clawId) {
        this.capabilityRoutes.delete(cap.id);
      }
    }

    // 断开传输
    const transport = this.transports.get(clawId);
    if (transport) {
      await transport.disconnect(clawId).catch(() => {});
      this.transports.delete(clawId);
    }

    this.claws.delete(clawId);
    console.log(`[ClawRegistry] 🔌 注销 Claw: ${claw.name}`);
    this.emit('claw_unregistered', claw);
  }

  /**
   * 获取所有已注册的 Claw
   */
  getAllClaws(): ClawInfo[] {
    return Array.from(this.claws.values());
  }

  /**
   * 按类型获取 Claw
   */
  getClawsByType(type: ClawType): ClawInfo[] {
    return this.getAllClaws().filter(c => c.type === type);
  }

  /**
   * 获取指定 Claw
   */
  getClaw(id: string): ClawInfo | undefined {
    return this.claws.get(id);
  }

  /**
   * 查找拥有某能力的 Claw
   */
  findClawByCapability(capabilityId: string): ClawInfo | undefined {
    const clawId = this.capabilityRoutes.get(capabilityId);
    return clawId ? this.claws.get(clawId) : undefined;
  }

  /**
   * 🔥 调用远端能力
   *
   * AR Claw Master 编排调用远端 Claw 的能力
   */
  async invokeCapability(
    capabilityId: string,
    params: Record<string, unknown>,
    timeoutMs = 10000
  ): Promise<CapabilityResultPayload> {
    const clawId = this.capabilityRoutes.get(capabilityId);
    if (!clawId) {
      return {
        success: false,
        error: `能力 "${capabilityId}" 未注册到任何 Claw`,
        durationMs: 0,
      };
    }

    const start = Date.now();

    // 本地能力 (AR Claw 自身)
    if (clawId === 'ar-claw-master') {
      return {
        success: true,
        data: { message: 'AR Claw 本地能力，直接在 Agent 内部调用' },
        durationMs: Date.now() - start,
      };
    }

    // 远端能力调用
    const transport = this.transports.get(clawId);
    if (!transport) {
      return {
        success: false,
        error: `Claw "${clawId}" 无可用传输层`,
        durationMs: Date.now() - start,
      };
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const message: ClawMessage = {
      id: msgId,
      type: 'capability_invoke',
      from: 'ar-claw-master',
      to: clawId,
      timestamp: Date.now(),
      payload: {
        targetClawId: clawId,
        capabilityId,
        params,
        timeoutMs,
      } as CapabilityInvokePayload,
    };

    try {
      // 发送并等待结果 (TODO: 实现 request-response 模式)
      await transport.send(message);
      return {
        success: true,
        data: { message: '已发送调用请求 (异步模式)' },
        durationMs: Date.now() - start,
      };
    } catch (err) {
      return {
        success: false,
        error: `调用失败: ${err instanceof Error ? err.message : String(err)}`,
        durationMs: Date.now() - start,
      };
    }
  }

  /**
   * 同步上下文到远端 Claw
   */
  async syncContext(
    targetClawId: string,
    contextType: ContextSyncPayload['contextType'],
    data: Record<string, unknown>,
    isDelta = true
  ): Promise<void> {
    const transport = this.transports.get(targetClawId);
    if (!transport) return;

    const message: ClawMessage = {
      id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'context_sync',
      from: 'ar-claw-master',
      to: targetClawId,
      timestamp: Date.now(),
      payload: { contextType, data, isDelta } as ContextSyncPayload,
    };

    await transport.send(message).catch((err) => {
      console.warn(`[ClawRegistry] 上下文同步失败 → ${targetClawId}:`, err);
    });
  }

  /**
   * 广播上下文到所有远端 Claw
   */
  async broadcastContext(
    contextType: ContextSyncPayload['contextType'],
    data: Record<string, unknown>,
    isDelta = true
  ): Promise<void> {
    const remoteClaws = this.getAllClaws().filter(c => c.id !== 'ar-claw-master');
    await Promise.allSettled(
      remoteClaws.map(c => this.syncContext(c.id, contextType, data, isDelta))
    );
  }

  /**
   * 获取所有可用能力 (聚合所有 Claw)
   */
  getAllCapabilities(): Array<ClawCapability & { clawId: string; clawType: ClawType }> {
    const result: Array<ClawCapability & { clawId: string; clawType: ClawType }> = [];
    for (const claw of this.claws.values()) {
      for (const cap of claw.capabilities) {
        result.push({ ...cap, clawId: claw.id, clawType: claw.type });
      }
    }
    return result;
  }

  /**
   * 获取 Registry 状态摘要 (用于 Debug 页面)
   */
  getStatusSummary(): {
    totalClaws: number;
    connectedClaws: number;
    totalCapabilities: number;
    claws: Array<{ id: string; type: ClawType; name: string; state: ClawConnectionState; capabilities: number }>;
  } {
    const claws = this.getAllClaws();
    return {
      totalClaws: claws.length,
      connectedClaws: claws.filter(c => c.connectionState === 'connected').length,
      totalCapabilities: this.capabilityRoutes.size,
      claws: claws.map(c => ({
        id: c.id,
        type: c.type,
        name: c.name,
        state: c.connectionState,
        capabilities: c.capabilities.length,
      })),
    };
  }

  // ============================================================
  // 事件系统
  // ============================================================

  on(event: string, listener: (data: unknown) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  off(event: string, listener: (data: unknown) => void): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const idx = listeners.indexOf(listener);
      if (idx >= 0) listeners.splice(idx, 1);
    }
  }

  private emit(event: string, data: unknown): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try { listener(data); } catch (e) { console.warn('[ClawRegistry] 事件回调错误:', e); }
      }
    }
  }

  // ============================================================
  // 心跳管理
  // ============================================================

  private startHeartbeatCheck(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const now = Date.now();
      for (const claw of this.claws.values()) {
        if (claw.id === 'ar-claw-master') continue;
        if (now - claw.lastHeartbeat > ClawRegistry.HEARTBEAT_TIMEOUT) {
          if (claw.connectionState === 'connected') {
            claw.connectionState = 'error';
            console.warn(`[ClawRegistry] ⚠️ Claw "${claw.name}" 心跳超时`);
            this.emit('claw_timeout', claw);
          }
        }
      }
    }, ClawRegistry.HEARTBEAT_CHECK_INTERVAL);
  }

  /**
   * 更新心跳
   */
  updateHeartbeat(clawId: string): void {
    const claw = this.claws.get(clawId);
    if (claw) {
      claw.lastHeartbeat = Date.now();
      if (claw.connectionState === 'error') {
        claw.connectionState = 'connected';
      }
    }
  }

  /**
   * 销毁
   */
  destroy(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.transports.clear();
    this.claws.clear();
    this.capabilityRoutes.clear();
    this.eventListeners.clear();
  }
}

// ============================================================
// 🔥 预定义的 Phone Claw 能力 (接口预留)
// ============================================================

/**
 * Phone Claw 预期能力列表
 * 
 * 未来 Phone Claw 接入时应声明这些能力
 */
export const PHONE_CLAW_EXPECTED_CAPABILITIES: ClawCapability[] = [
  {
    id: 'phone.camera.capture',
    name: '拍照',
    category: 'sensor',
    description: '通过手机摄像头拍照',
    requiresAuth: true,
  },
  {
    id: 'phone.gps.location',
    name: '精确定位',
    category: 'sensor',
    description: '获取手机 GPS 精确位置',
    requiresAuth: true,
  },
  {
    id: 'phone.sensor.motion',
    name: '运动传感器',
    category: 'sensor',
    description: '加速度计、陀螺仪、计步器',
    requiresAuth: true,
  },
  {
    id: 'phone.storage.read',
    name: '本地存储读取',
    category: 'storage',
    description: '读取手机本地文件/数据库',
    requiresAuth: true,
  },
  {
    id: 'phone.storage.write',
    name: '本地存储写入',
    category: 'storage',
    description: '写入手机本地文件/数据库',
    requiresAuth: true,
  },
  {
    id: 'phone.notification.system',
    name: '系统通知',
    category: 'ui',
    description: '发送手机系统通知',
    requiresAuth: true,
  },
  {
    id: 'phone.app.launch',
    name: '启动应用',
    category: 'device',
    description: '启动手机上的其他应用',
    requiresAuth: true,
  },
  {
    id: 'phone.network.request',
    name: '网络请求',
    category: 'network',
    description: '通过手机网络发送 HTTP 请求',
    requiresAuth: false,
  },
];

// ============================================================
// 🔥 预定义的 Cloud Claw 能力 (接口预留)
// ============================================================

/**
 * Cloud OpenClaw 预期能力列表
 * 
 * 未来 Cloud Claw 接入时应声明这些能力
 */
export const CLOUD_CLAW_EXPECTED_CAPABILITIES: ClawCapability[] = [
  {
    id: 'cloud.ai.reasoning',
    name: '深度推理',
    category: 'ai',
    description: '云端大模型深度推理（支持 o1/o3 级推理）',
    requiresAuth: true,
  },
  {
    id: 'cloud.ai.vision',
    name: '视觉理解',
    category: 'ai',
    description: '云端多模态视觉分析（图片/视频理解）',
    requiresAuth: true,
  },
  {
    id: 'cloud.ai.speech',
    name: '语音服务',
    category: 'ai',
    description: 'ASR/TTS 语音识别和合成',
    requiresAuth: true,
  },
  {
    id: 'cloud.knowledge.search',
    name: '知识搜索',
    category: 'ai',
    description: '知识库向量检索和语义搜索',
    requiresAuth: true,
  },
  {
    id: 'cloud.knowledge.graph',
    name: '知识图谱',
    category: 'ai',
    description: '云端知识图谱查询和推理',
    requiresAuth: true,
  },
  {
    id: 'cloud.memory.longterm',
    name: '长期记忆',
    category: 'storage',
    description: '云端持久化长期记忆存储和检索',
    requiresAuth: true,
  },
  {
    id: 'cloud.web.search',
    name: '实时搜索',
    category: 'network',
    description: '云端互联网实时搜索',
    requiresAuth: true,
  },
  {
    id: 'cloud.web.browse',
    name: '网页浏览',
    category: 'network',
    description: '云端网页抓取和解析',
    requiresAuth: true,
  },
  {
    id: 'cloud.compute.heavy',
    name: '重计算',
    category: 'compute',
    description: '云端高性能计算任务（数据分析、模型推理等）',
    requiresAuth: true,
  },
];
