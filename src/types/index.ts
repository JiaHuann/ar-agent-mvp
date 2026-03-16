// ============================================================
// AR-Claw MVP - 核心类型定义
// 对应计划书中的信息流模型架构
// ============================================================

// ---- 感知层 (Perception Layer) ----

/**
 * 物理信息 (完整版)
 * 
 * 对应信息流模型: 地理位置、时钟时区、电池电量、运动状态、空间布局、附近设备
 */
export interface PhysicalContext {
  /** GPS位置 */
  location: {
    latitude: number;
    longitude: number;
    accuracy: number;
    /** 地址描述 (反向地理编码) */
    address?: string;
    /** 速度 (m/s) */
    speed?: number;
    /** 方向 (度) */
    heading?: number;
  } | null;
  /** 时间 */
  timestamp: number;
  timezone: string;
  /** 当前时段描述 */
  timeOfDay: 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'late_night';
  /** 电池电量 (0-100) */
  battery: number;
  /** 是否在充电 */
  isCharging: boolean;
  /** 运动状态 */
  motion: MotionState;
  /** 环境光照 (lux, 如有传感器) */
  ambientLight: number | null;
  /** 网络状态 */
  networkType: 'wifi' | 'cellular' | 'none' | 'unknown';
  /** 附近设备 */
  nearbyDevices: DetectedDevice[];
}

/** QR码检测结果 */
export interface QRDetection {
  /** 解码内容 */
  data: string;
  /** QR码在画面中的四个角点 (像素坐标) */
  corners: Point2D[];
  /** QR码中心点 */
  center: Point2D;
  /** QR码在画面中的大小 (像素) */
  size: number;
  /** 检测时间戳 */
  timestamp: number;
}

export interface Point2D {
  x: number;
  y: number;
}

/** 计算出的QR码3D姿态 */
export interface QRPose {
  /** QR码相对相机的朝向 (度) */
  yawDeg: number;
  /** 俯仰角 */
  pitchDeg: number;
  /** 距离估算 (基于QR码在画面中的大小) */
  estimatedDistance: number;
  /** 屏幕上的位置 (用于叠加AR面板) */
  screenPosition: Point2D;
  /** 面板应该朝向的角度 (让面板面朝用户) */
  panelRotationY: number;
  /** 面板应该的俯仰 */
  panelRotationX: number;
}

/** 检测到的设备 */
export interface DetectedDevice {
  id: string;
  type: DeviceType;
  name: string;
  /** QR码内容 */
  qrData: string;
  /** 设备状态 */
  status: DeviceStatus;
  /** 3D姿态 */
  pose: QRPose;
}

export type DeviceType =
  | 'air_conditioner'
  | 'air_purifier'
  | 'robot_vacuum'
  | 'smart_speaker'
  | 'nas'
  | 'server'
  | 'ups'
  | 'generic';

export interface DeviceStatus {
  online: boolean;
  metrics: Record<string, string | number | boolean>;
  alerts: Alert[];
  lastUpdated: number;
}

export interface Alert {
  level: 'info' | 'warning' | 'critical';
  message: string;
}

// ---- 物理信息 (扩展) ----

/** 运动状态 */
export interface MotionState {
  /** 加速度 (m/s²) */
  acceleration: { x: number; y: number; z: number };
  /** 陀螺仪角速度 (rad/s) */
  rotationRate: { alpha: number; beta: number; gamma: number };
  /** 设备朝向 (度) */
  orientation: { alpha: number; beta: number; gamma: number };
  /** 推断的运动类型 */
  activityType: 'stationary' | 'walking' | 'running' | 'driving' | 'unknown';
  /** 步数 (会话内累计) */
  stepCount: number;
}

// ---- 用户信息 (完整信息流模型) ----

/**
 * 用户上下文 - 对齐信息流模型
 * 
 * 五大信息维度:
 * 1. 当前信息 (current) - 正在进行的活动、注意力焦点
 * 2. 未来信息 (future)  - 日程、待办、意图
 * 3. 过去信息 (past)    - 交互历史、偏好积累
 * 4. 习惯信息 (habits)  - 日常节奏、消费偏好
 * 5. 生理信息 (health)  - 健康状态、生活态度
 */
export interface UserContext {
  /** 兴趣图谱 */
  interests: Record<string, number>;
  /** 交互历史 (内存中的最近记录) */
  interactionHistory: InteractionRecord[];
  /** 当前模式 */
  mode: UserMode;

  // === 当前信息 ===
  /** 当前活动 */
  currentActivity: CurrentActivity;
  /** 注意力焦点 */
  attentionFocus: AttentionFocus | null;
  /** 情绪线索 (基于交互模式推断) */
  emotionHint: EmotionHint;

  // === 未来信息 ===
  /** 今日日程 */
  schedule: ScheduleItem[];
  /** 待办事项 */
  todos: TodoItem[];
  /** 用户意图 (Agent 推断) */
  inferredIntent: string | null;

  // === 过去信息 ===
  /** 偏好积累 (持久化到 SQLite) */
  preferences: UserPreferences;
  /** 知识图谱 (设备使用频率、地点访问频率等) */
  knowledgeGraph: KnowledgeGraphEntry[];
  /** 🔥 事件回顾 (过去发生的重要事件) */
  eventRetrospection: EventRetrospectionEntry[];

  // === 习惯信息 ===
  /** 日常节奏 */
  dailyRhythm: DailyRhythm;
  /** 🔥 社交模式 (Agent 通过对话积累) */
  socialPatterns: SocialPattern;
  /** 🔥 消费偏好 (Agent 通过对话积累) */
  consumptionPreferences: ConsumptionPreference;

  // === 生理信息 ===
  /** 健康档案 (可选，用户自填) */
  healthProfile: HealthProfile;
}

/** 当前活动 */
export interface CurrentActivity {
  type: 'idle' | 'working' | 'commuting' | 'exercising' | 'relaxing' | 'shopping' | 'socializing';
  /** 活动开始时间 */
  startedAt: number;
  /** 活动描述 */
  description: string;
  /** 置信度 0-1 */
  confidence: number;
}

/** 注意力焦点 */
export interface AttentionFocus {
  /** 聚焦目标类型 */
  targetType: 'device' | 'spatial' | 'notification' | 'none';
  /** 目标 ID */
  targetId: string;
  /** 聚焦开始时间 */
  since: number;
  /** 停留时长 (ms) */
  duration: number;
}

/** 情绪线索 */
export interface EmotionHint {
  /** 主要情绪 */
  primary: 'neutral' | 'curious' | 'stressed' | 'relaxed' | 'frustrated' | 'happy';
  /** 置信度 0-1 */
  confidence: number;
  /** 推断来源 */
  source: 'interaction_pattern' | 'time_based' | 'motion_based' | 'manual';
}

/** 日程项 */
export interface ScheduleItem {
  id: string;
  title: string;
  /** 开始时间 (timestamp) */
  startTime: number;
  /** 结束时间 */
  endTime: number;
  /** 地点 (可选) */
  location?: string;
  /** 提醒时间 (提前 N 分钟) */
  reminderMinutes: number;
  /** 是否已提醒 */
  reminded: boolean;
}

/** 待办项 */
export interface TodoItem {
  id: string;
  title: string;
  /** 优先级 */
  priority: 'high' | 'medium' | 'low';
  /** 截止时间 */
  dueTime: number | null;
  /** 是否完成 */
  completed: boolean;
  /** 关联设备 ID (可选) */
  relatedDeviceId?: string;
}

/** 用户偏好 (持久化) */
export interface UserPreferences {
  /** 温度偏好 */
  preferredTemperature: number;
  /** 偏好的通知频率 */
  notificationFrequency: 'high' | 'normal' | 'low' | 'silent';
  /** 偏好的面板展示模式 */
  panelDisplayMode: 'auto' | 'compact' | 'detailed';
  /** 常用设备 ID (按频率排序) */
  frequentDevices: string[];
  /** 常访问地点 */
  frequentLocations: string[];
  /** 自定义偏好键值对 */
  custom: Record<string, string | number | boolean>;
}

/** 知识图谱条目 */
export interface KnowledgeGraphEntry {
  /** 实体类型 */
  entityType: 'device' | 'location' | 'person' | 'action';
  /** 实体 ID */
  entityId: string;
  /** 关系 */
  relation: string;
  /** 权重 (交互频率) */
  weight: number;
  /** 最后交互时间 */
  lastInteraction: number;
}

/** 日常节奏 */
export interface DailyRhythm {
  /** 通常起床时间 (小时, 0-23) */
  wakeUpHour: number;
  /** 通常睡觉时间 */
  sleepHour: number;
  /** 工作时间段 */
  workHours: { start: number; end: number };
  /** 午休时间段 */
  lunchBreak: { start: number; end: number };
  /** 当前时间段类型 */
  currentPeriod: 'morning' | 'work_am' | 'lunch' | 'work_pm' | 'evening' | 'night' | 'sleep';
}

/** 健康档案 */
export interface HealthProfile {
  /** 是否有填写 */
  hasData: boolean;
  /** 久坐提醒间隔 (分钟，0 = 关闭) */
  sedentaryReminderMinutes: number;
  /** 用水提醒 */
  waterReminderEnabled: boolean;
  /** 生活态度标签 */
  lifestyleTags: string[];
  /** 🔥 医疗信息 (Agent 对话积累，如过敏、慢性病等) */
  medicalNotes: string[];
  /** 🔥 睡眠偏好 (如喜欢早睡、夜猫子等) */
  sleepPreference: 'early_bird' | 'night_owl' | 'normal' | 'unknown';
  /** 🔥 运动偏好 */
  exercisePreference: string[];
  /** 🔥 饮食偏好/禁忌 */
  dietaryNotes: string[];
}

/** 🔥 社交模式 (通过 Agent 对话自然积累) */
export interface SocialPattern {
  /** 社交活跃度: 内向/适中/外向 */
  sociability: 'introvert' | 'moderate' | 'extrovert' | 'unknown';
  /** 常联系的人 (Agent 从对话中提取) */
  frequentContacts: Array<{ name: string; relation: string; lastMentioned: number }>;
  /** 社交偏好 (如：喜欢小团体/大聚会/独处) */
  preferences: string[];
}

/** 🔥 消费偏好 (通过 Agent 对话自然积累) */
export interface ConsumptionPreference {
  /** 消费风格 */
  style: 'frugal' | 'moderate' | 'generous' | 'unknown';
  /** 品牌偏好 (Agent 从对话中提取) */
  brandPreferences: string[];
  /** 品类偏好 (如：数码/户外/美食) */
  categoryInterests: string[];
  /** 价格敏感度 1-5 */
  priceSensitivity: number;
}

/** 🔥 事件回顾 (过去发生的重要事件，Agent 从对话中提取) */
export interface EventRetrospectionEntry {
  /** 事件 ID */
  id: string;
  /** 事件描述 */
  description: string;
  /** 事件类型 */
  category: 'work' | 'personal' | 'health' | 'travel' | 'social' | 'achievement' | 'other';
  /** 发生时间 (用户提及的时间) */
  occurredAt: number;
  /** 记录时间 */
  recordedAt: number;
  /** 情感色彩 */
  sentiment: 'positive' | 'negative' | 'neutral';
  /** 重要性 0-1 */
  importance: number;
}

export type UserMode = 'explore' | 'home' | 'work' | 'commute';

export interface InteractionRecord {
  type: string;
  targetId: string;
  timestamp: number;
  /** 交互详情 (可选) */
  details?: Record<string, unknown>;
  /** 交互时长 (ms, 可选) */
  duration?: number;
}

// ---- 记忆系统 ----

/** 记忆条目 (SQLite 持久化) */
export interface MemoryEntry {
  id: string;
  /** 记忆类型 */
  type: 'interaction' | 'preference' | 'knowledge' | 'event';
  /** 关键字 */
  key: string;
  /** 内容 (JSON) */
  value: string;
  /** 创建时间 */
  createdAt: number;
  /** 更新时间 */
  updatedAt: number;
  /** 访问次数 (用于 LRU / 重要性排序) */
  accessCount: number;
  /** 权重 (0-1, 越高越重要) */
  importance: number;
}

// ---- 内容层 (Content Layer) ----

/** 空间留言 */
export interface SpatialMessage {
  id: string;
  /** 留言内容 */
  content: string;
  /** 作者 */
  author: {
    name: string;
    avatar?: string;
    anonymous: boolean;
  };
  /** 绑定位置 */
  location: {
    latitude: number;
    longitude: number;
  } | null;
  /** 绑定的QR码ID (MVP中用QR码代替GPS定位) */
  anchorQrId: string;
  /** 时间 */
  createdAt: number;
  /** 互动数据 */
  likes: number;
  replies: SpatialReply[];
  /** 过期时间 */
  expiresAt: number;
  /** 情感标签 */
  emotion: 'warm' | 'funny' | 'nostalgic' | 'informative' | 'neutral';
  /** 是否置顶 */
  pinned: boolean;
}

export interface SpatialReply {
  id: string;
  content: string;
  author: {
    name: string;
    anonymous: boolean;
  };
  createdAt: number;
  likes: number;
}

// ---- Agent 决策引擎 ----

/** Agent决策结果 */
export interface AgentDecision {
  /** 决策类型 */
  type: 'show_device_panel' | 'show_spatial_messages' | 'show_notification' | 'show_side_panel' | 'dismiss';
  /** 优先级 */
  priority: number;
  /** 要展示的内容 */
  payload: DevicePanelPayload | SpatialMessagePayload | NotificationPayload | SidePanelPayload;
  /** 决策理由 (调试用) */
  reasoning: string;
}

export interface DevicePanelPayload {
  type: 'device_panel';
  device: DetectedDevice;
  suggestions: AgentSuggestion[];
}

export interface SpatialMessagePayload {
  type: 'spatial_messages';
  messages: SpatialMessage[];
  anchorQrId: string;
  totalCount: number;
  /** AI 分析摘要 (由 LLM 异步生成) */
  aiSummary?: {
    atmosphere: string;
    recommendedIds: string[];
    comment: string;
  };
}

export interface NotificationPayload {
  type: 'notification';
  title: string;
  body: string;
  icon: string;
}

export interface AgentSuggestion {
  id: string;
  text: string;
  icon: string;
  action: () => void;
}

// ---- 🔥 侧边透视面板 (Side Panel) ----

/** 侧边面板位置 */
export type SidePanelSide = 'left' | 'right';

/** 侧边面板内容类型 */
export type SidePanelContentType =
  | 'info_card'      // 信息卡片 (天气/新闻/摘要等)
  | 'device_detail'  // 设备详情
  | 'schedule'       // 日程面板
  | 'memory'         // 记忆/知识面板
  | 'suggestion'     // Agent 建议面板
  | 'custom';        // 自定义内容

/** 侧边面板 Payload (由 Agent 决策生成) */
export interface SidePanelPayload {
  type: 'side_panel';
  /** 面板唯一 ID */
  panelId: string;
  /** 左侧或右侧 */
  side: SidePanelSide;
  /** 内容类型 */
  contentType: SidePanelContentType;
  /** 面板标题 */
  title: string;
  /** 面板图标 */
  icon: string;
  /** 面板内容 (结构化数据) */
  content: SidePanelContent;
  /** 是否可展开 */
  expandable: boolean;
  /** 自动关闭时间 (ms, 0=不自动关闭) */
  autoCloseMs: number;
}

/** 侧边面板内容 */
export interface SidePanelContent {
  /** 主要文本 */
  primary: string;
  /** 次要文本 (可选) */
  secondary?: string;
  /** 键值对数据 (可选) */
  items?: Array<{
    label: string;
    value: string;
    icon?: string;
    highlight?: boolean;
  }>;
  /** 操作按钮 (可选) */
  actions?: Array<{
    id: string;
    text: string;
    icon: string;
  }>;
  /** 进度条 (可选, 0-100) */
  progress?: number;
  /** 标签列表 (可选) */
  tags?: Array<{
    text: string;
    color: string;
  }>;
}

/** 侧边面板运行时状态 (Store 用) */
export interface SidePanel {
  id: string;
  /** 左/右 */
  side: SidePanelSide;
  /** 内容类型 */
  contentType: SidePanelContentType;
  /** 面板数据 */
  payload: SidePanelPayload;
  /** 是否展开 */
  expanded: boolean;
  /** 是否被选中 (panel_select 模式下) */
  selected: boolean;
  /** 动画状态 */
  animationState: 'entering' | 'idle' | 'exiting' | 'hidden';
  /** 创建时间 */
  createdAt: number;
  /** 自动关闭定时器 ID */
  autoCloseTimer?: ReturnType<typeof setTimeout>;
  /** 🔥 空间悬停锚点（弹出时记录的设备朝向） */
  spatialAnchor?: {
    orientation: { alpha: number; beta: number; gamma: number };
    screenX: number;
    screenY: number;
  };
}

// ---- AR 呈现层 ----

/** AR面板状态 */
export interface ARPanel {
  id: string;
  /** 面板类型 */
  type: 'device' | 'spatial_message' | 'notification' | 'side_panel';
  /** 是否展开 */
  expanded: boolean;
  /** 面板在屏幕上的位置 */
  position: Point2D;
  /** 面板旋转 (3D透视效果) */
  rotation: {
    x: number;
    y: number;
    z: number;
  };
  /** 面板缩放 (基于距离) */
  scale: number;
  /** 面板数据 */
  data: AgentDecision;
  /** 动画状态 */
  animationState: 'entering' | 'idle' | 'exiting' | 'hidden';
  /** 🔥 空间悬停锚点（弹出时记录的设备朝向） */
  spatialAnchor?: {
    orientation: { alpha: number; beta: number; gamma: number };
    screenX: number;
    screenY: number;
  };
}

// ---- QR码协议 ----

/**
 * QR码内容协议
 * 格式: ar-agent://<type>/<id>?<params>
 * 
 * 设备: ar-agent://device/<device_id>?type=air_conditioner&name=客厅空调
 * 空间留言: ar-agent://spatial/<anchor_id>?name=巷口大树
 */
export interface QRProtocol {
  type: 'device' | 'spatial' | 'unknown';
  id: string;
  params: Record<string, string>;
  raw: string;
}

// ---- Store ----

export interface AppState {
  /** 是否正在扫描 */
  isScanning: boolean;
  /** 当前检测到的QR码 */
  detectedQRs: QRDetection[];
  /** 当前活跃的AR面板 */
  activePanels: ARPanel[];
  /** 物理上下文 */
  physicalContext: PhysicalContext;
  /** 用户上下文 */
  userContext: UserContext;
  /** 空间留言数据库 (MVP本地存储) */
  spatialMessages: SpatialMessage[];
  /** 设备模拟数据 */
  mockDevices: Record<string, DeviceStatus>;
}
