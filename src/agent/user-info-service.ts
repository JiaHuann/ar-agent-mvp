/**
 * 用户信息服务 (User Info Service)
 * 
 * 管理用户信息的五大维度:
 * 1. 当前信息 - 活动推断、注意力追踪、情绪推断
 * 2. 未来信息 - 日程、待办、意图
 * 3. 过去信息 - 交互历史、偏好 (委托 MemorySystem)
 * 4. 习惯信息 - 日常节奏
 * 5. 生理信息 - 健康档案
 * 
 * 对应信息流模型: 用户信息层
 */

import type {
  CurrentActivity,
  AttentionFocus,
  EmotionHint,
  ScheduleItem,
  TodoItem,
  DailyRhythm,
  HealthProfile,
  MotionState,
  SocialPattern,
  ConsumptionPreference,
  EventRetrospectionEntry,
} from '../types';
import type { MemorySystem } from './memory-system';

export class UserInfoService {
  private memorySystem: MemorySystem;

  // === 当前信息 ===
  private currentActivity: CurrentActivity = {
    type: 'idle',
    startedAt: Date.now(),
    description: '空闲',
    confidence: 0.5,
  };
  private attentionFocus: AttentionFocus | null = null;
  private emotionHint: EmotionHint = {
    primary: 'neutral',
    confidence: 0.3,
    source: 'time_based',
  };

  // === 未来信息 ===
  private schedule: ScheduleItem[] = [];
  private todos: TodoItem[] = [];
  private inferredIntent: string | null = null;

  // === 习惯信息 ===
  private dailyRhythm: DailyRhythm = {
    wakeUpHour: 7,
    sleepHour: 23,
    workHours: { start: 9, end: 18 },
    lunchBreak: { start: 12, end: 13 },
    currentPeriod: 'morning',
  };

  // === 🔥 社交模式 (通过对话积累) ===
  private socialPatterns: SocialPattern = {
    sociability: 'unknown',
    frequentContacts: [],
    preferences: [],
  };

  // === 🔥 消费偏好 (通过对话积累) ===
  private consumptionPreferences: ConsumptionPreference = {
    style: 'unknown',
    brandPreferences: [],
    categoryInterests: [],
    priceSensitivity: 3,
  };

  // === 🔥 事件回顾 (通过对话积累) ===
  private eventRetrospection: EventRetrospectionEntry[] = [];

  // === 生理信息 ===
  private healthProfile: HealthProfile = {
    hasData: false,
    sedentaryReminderMinutes: 45,
    waterReminderEnabled: true,
    lifestyleTags: [],
    medicalNotes: [],
    sleepPreference: 'unknown',
    exercisePreference: [],
    dietaryNotes: [],
  };

  /** 上次活动/久坐检测时间 */
  private lastActivityChangeTime = Date.now();
  private lastSedentaryReminder = 0;

  constructor(memorySystem: MemorySystem) {
    this.memorySystem = memorySystem;
    this.loadLocalSchedule();
    this.initMockTodos();
    this.loadPersistedData();
  }

  // ============================================================
  // 当前信息
  // ============================================================

  /**
   * 基于运动传感器数据更新当前活动
   */
  updateActivityFromMotion(motion: MotionState): void {
    const prevType = this.currentActivity.type;
    let newType: CurrentActivity['type'] = 'idle';
    let description = '空闲';
    let confidence = 0.5;

    switch (motion.activityType) {
      case 'stationary':
        newType = 'idle';
        description = '静止中';
        confidence = 0.8;
        break;
      case 'walking':
        newType = 'commuting';
        description = '步行中';
        confidence = 0.7;
        break;
      case 'running':
        newType = 'exercising';
        description = '跑步中';
        confidence = 0.8;
        break;
      case 'driving':
        newType = 'commuting';
        description = '乘车中';
        confidence = 0.6;
        break;
    }

    // 结合时间段修正活动类型
    const period = this.dailyRhythm.currentPeriod;

    if (newType === 'idle') {
      if (period === 'work_am' || period === 'work_pm') {
        newType = 'working';
        description = '工作中';
        confidence = 0.6;
      } else if (period === 'evening') {
        newType = 'relaxing';
        description = '休息中';
        confidence = 0.5;
      }
    }

    if (newType !== prevType) {
      this.lastActivityChangeTime = Date.now();
    }

    this.currentActivity = {
      type: newType,
      startedAt: newType !== prevType ? Date.now() : this.currentActivity.startedAt,
      description,
      confidence,
    };
  }

  /**
   * 更新注意力焦点
   */
  updateAttentionFocus(targetType: AttentionFocus['targetType'], targetId: string): void {
    if (
      this.attentionFocus &&
      this.attentionFocus.targetType === targetType &&
      this.attentionFocus.targetId === targetId
    ) {
      // 更新停留时长
      this.attentionFocus.duration = Date.now() - this.attentionFocus.since;
    } else {
      this.attentionFocus = {
        targetType,
        targetId,
        since: Date.now(),
        duration: 0,
      };
    }
  }

  /**
   * 清除注意力焦点
   */
  clearAttentionFocus(): void {
    this.attentionFocus = null;
  }

  /**
   * 基于交互模式推断情绪
   */
  updateEmotionFromInteractions(): void {
    const recentInteractions = this.memorySystem.getInteractionsSince(1); // 最近1小时
    const hour = new Date().getHours();

    let primary: EmotionHint['primary'] = 'neutral';
    let confidence = 0.3;
    let source: EmotionHint['source'] = 'time_based';

    // 基于交互频率推断
    if (recentInteractions.length > 20) {
      primary = 'stressed';
      confidence = 0.5;
      source = 'interaction_pattern';
    } else if (recentInteractions.length > 10) {
      primary = 'curious';
      confidence = 0.4;
      source = 'interaction_pattern';
    } else if (recentInteractions.length < 2) {
      primary = 'relaxed';
      confidence = 0.4;
      source = 'interaction_pattern';
    }

    // 基于时间修正
    if (hour >= 22 || hour < 6) {
      if (primary === 'neutral') primary = 'relaxed';
      confidence = Math.max(confidence, 0.4);
      source = 'time_based';
    } else if (hour >= 8 && hour < 10) {
      if (primary === 'neutral') primary = 'curious';
    }

    this.emotionHint = { primary, confidence, source };
  }

  getCurrentActivity(): CurrentActivity {
    return { ...this.currentActivity };
  }

  getAttentionFocus(): AttentionFocus | null {
    return this.attentionFocus ? { ...this.attentionFocus } : null;
  }

  getEmotionHint(): EmotionHint {
    return { ...this.emotionHint };
  }

  // ============================================================
  // 未来信息
  // ============================================================

  getSchedule(): ScheduleItem[] {
    return [...this.schedule];
  }

  getTodos(): TodoItem[] {
    return [...this.todos];
  }

  getInferredIntent(): string | null {
    return this.inferredIntent;
  }

  // ============================================================
  // 🔥 Agent 自主决策管理接口 (缺陷二修复)
  // ============================================================

  /**
   * 🔥 添加日程 (Agent 可通过 Tool 调用)
   */
  addSchedule(item: ScheduleItem): void {
    // 避免重复
    if (this.schedule.find(s => s.id === item.id)) return;
    this.schedule.push(item);
    this.persistScheduleAndTodos();
  }

  /**
   * 🔥 删除日程
   */
  removeSchedule(scheduleId: string): boolean {
    const idx = this.schedule.findIndex(s => s.id === scheduleId);
    if (idx === -1) return false;
    this.schedule.splice(idx, 1);
    this.persistScheduleAndTodos();
    return true;
  }

  /**
   * 🔥 更新日程
   */
  updateSchedule(scheduleId: string, updates: Partial<ScheduleItem>): boolean {
    const item = this.schedule.find(s => s.id === scheduleId);
    if (!item) return false;
    Object.assign(item, updates);
    this.persistScheduleAndTodos();
    return true;
  }

  /**
   * 🔥 添加待办 (Agent 可通过 Tool 调用)
   */
  addTodo(item: TodoItem): void {
    if (this.todos.find(t => t.id === item.id)) return;
    this.todos.push(item);
    this.persistScheduleAndTodos();
  }

  /**
   * 🔥 删除待办
   */
  removeTodo(todoId: string): boolean {
    const idx = this.todos.findIndex(t => t.id === todoId);
    if (idx === -1) return false;
    this.todos.splice(idx, 1);
    this.persistScheduleAndTodos();
    return true;
  }

  /**
   * 🔥 更新待办 (如标记完成)
   */
  updateTodo(todoId: string, updates: Partial<TodoItem>): boolean {
    const item = this.todos.find(t => t.id === todoId);
    if (!item) return false;
    Object.assign(item, updates);
    this.persistScheduleAndTodos();
    return true;
  }

  /**
   * 🔥 手动更新当前活动描述 (缺陷三：Agent 识别到用户说要做什么后调用)
   */
  updateCurrentActivityManual(description: string, type?: CurrentActivity['type']): void {
    this.currentActivity = {
      type: type || this.currentActivity.type,
      startedAt: Date.now(),
      description,
      confidence: 0.9,
    };
  }

  /**
   * 🔥 更新用户推断意图
   */
  updateInferredIntent(intent: string): void {
    this.inferredIntent = intent;
  }

  /**
   * 获取即将到来的日程 (未来 N 分钟内)
   */
  getUpcomingSchedule(withinMinutes: number = 30): ScheduleItem[] {
    const now = Date.now();
    const cutoff = now + withinMinutes * 60 * 1000;
    return this.schedule.filter(
      item => item.startTime > now && item.startTime <= cutoff && !item.reminded
    );
  }

  /**
   * 获取未完成的高优先级待办
   */
  getUrgentTodos(): TodoItem[] {
    const now = Date.now();
    return this.todos.filter(
      t => !t.completed && (t.priority === 'high' || (t.dueTime && t.dueTime < now + 3600000))
    );
  }

  /**
   * 标记日程已提醒
   */
  markScheduleReminded(scheduleId: string): void {
    const item = this.schedule.find(s => s.id === scheduleId);
    if (item) item.reminded = true;
  }

  /**
   * 推断用户意图 (基于上下文)
   */
  inferIntent(
    activity: CurrentActivity,
    focus: AttentionFocus | null,
    nearbyDeviceTypes: string[]
  ): string | null {
    // 基于当前活动 + 关注目标推断意图
    if (activity.type === 'commuting') {
      return '用户正在移动中，可能需要导航或交通信息';
    }

    if (focus && focus.targetType === 'device') {
      return `用户正在关注设备 ${focus.targetId}，可能想查看/操控该设备`;
    }

    if (focus && focus.targetType === 'spatial' && focus.duration > 5000) {
      return '用户对空间留言感兴趣，可能想阅读或发表留言';
    }

    if (nearbyDeviceTypes.includes('server') || nearbyDeviceTypes.includes('nas')) {
      return '用户在服务器/NAS 旁边，可能在做运维工作';
    }

    if (activity.type === 'idle' && !focus) {
      const upcoming = this.getUpcomingSchedule(15);
      if (upcoming.length > 0) {
        return `用户有即将开始的日程: ${upcoming[0].title}`;
      }
    }

    this.inferredIntent = null;
    return null;
  }

  // ============================================================
  // 习惯信息
  // ============================================================

  getDailyRhythm(): DailyRhythm {
    this.updateCurrentPeriod();
    return { ...this.dailyRhythm };
  }

  /**
   * 检查是否需要久坐提醒
   */
  checkSedentaryReminder(): { needed: boolean; minutesSitting: number } {
    if (!this.healthProfile.sedentaryReminderMinutes) {
      return { needed: false, minutesSitting: 0 };
    }

    const now = Date.now();
    const minutesSitting = (now - this.lastActivityChangeTime) / 60000;
    const needed =
      this.currentActivity.type === 'idle' &&
      minutesSitting >= this.healthProfile.sedentaryReminderMinutes &&
      now - this.lastSedentaryReminder > this.healthProfile.sedentaryReminderMinutes * 60000;

    if (needed) {
      this.lastSedentaryReminder = now;
    }

    return { needed, minutesSitting: Math.round(minutesSitting) };
  }

  // ============================================================
  // 生理信息
  // ============================================================

  getHealthProfile(): HealthProfile {
    return { ...this.healthProfile };
  }

  updateHealthProfile(updates: Partial<HealthProfile>): void {
    Object.assign(this.healthProfile, updates);
    this.healthProfile.hasData = true;
    this.persistData();
  }

  // ============================================================
  // 🔥 社交模式 (通过 Agent 对话自然积累)
  // ============================================================

  getSocialPatterns(): SocialPattern {
    return { ...this.socialPatterns, frequentContacts: [...this.socialPatterns.frequentContacts] };
  }

  updateSocialPatterns(updates: Partial<SocialPattern>): void {
    Object.assign(this.socialPatterns, updates);
    this.persistData();
  }

  /** 记录用户提到的联系人 */
  mentionContact(name: string, relation: string): void {
    const existing = this.socialPatterns.frequentContacts.find(c => c.name === name);
    if (existing) {
      existing.lastMentioned = Date.now();
      if (relation) existing.relation = relation;
    } else {
      this.socialPatterns.frequentContacts.push({ name, relation, lastMentioned: Date.now() });
    }
    // 只保留最近 20 个
    if (this.socialPatterns.frequentContacts.length > 20) {
      this.socialPatterns.frequentContacts.sort((a, b) => b.lastMentioned - a.lastMentioned);
      this.socialPatterns.frequentContacts = this.socialPatterns.frequentContacts.slice(0, 20);
    }
    this.persistData();
  }

  // ============================================================
  // 🔥 消费偏好 (通过 Agent 对话自然积累)
  // ============================================================

  getConsumptionPreferences(): ConsumptionPreference {
    return { ...this.consumptionPreferences };
  }

  updateConsumptionPreferences(updates: Partial<ConsumptionPreference>): void {
    Object.assign(this.consumptionPreferences, updates);
    this.persistData();
  }

  /** 记录品牌偏好 */
  addBrandPreference(brand: string): void {
    if (!this.consumptionPreferences.brandPreferences.includes(brand)) {
      this.consumptionPreferences.brandPreferences.push(brand);
      this.persistData();
    }
  }

  /** 记录品类兴趣 */
  addCategoryInterest(category: string): void {
    if (!this.consumptionPreferences.categoryInterests.includes(category)) {
      this.consumptionPreferences.categoryInterests.push(category);
      this.persistData();
    }
  }

  // ============================================================
  // 🔥 事件回顾 (通过 Agent 对话自然积累)
  // ============================================================

  getEventRetrospection(): EventRetrospectionEntry[] {
    return [...this.eventRetrospection];
  }

  /** 记录一个重要事件 (Agent 从对话中提取) */
  addEventRetrospection(entry: Omit<EventRetrospectionEntry, 'id' | 'recordedAt'>): void {
    this.eventRetrospection.push({
      ...entry,
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      recordedAt: Date.now(),
    });
    // 最多保留 50 条
    if (this.eventRetrospection.length > 50) {
      this.eventRetrospection.sort((a, b) => b.importance - a.importance);
      this.eventRetrospection = this.eventRetrospection.slice(0, 50);
    }
    this.persistData();
  }

  // ============================================================
  // 获取完整快照 (用于注入 Agent 决策)
  // ============================================================

  /**
   * 获取用户信息摘要 (用于 LLM prompt)
   */
  getUserInfoSummary(): string {
    const parts: string[] = [];

    // 当前信息
    parts.push(`活动: ${this.currentActivity.description}`);
    if (this.attentionFocus) {
      parts.push(`关注: ${this.attentionFocus.targetType} ${this.attentionFocus.targetId} (${Math.round(this.attentionFocus.duration / 1000)}s)`);
    }
    parts.push(`情绪: ${this.emotionHint.primary}`);

    // 未来信息
    const upcoming = this.getUpcomingSchedule(60);
    if (upcoming.length > 0) {
      parts.push(`日程: ${upcoming.map(s => s.title).join(', ')}`);
    }
    const urgentTodos = this.getUrgentTodos();
    if (urgentTodos.length > 0) {
      parts.push(`紧急待办: ${urgentTodos.map(t => t.title).join(', ')}`);
    }

    // 习惯
    this.updateCurrentPeriod();
    parts.push(`时段: ${this.dailyRhythm.currentPeriod}`);

    // 🔥 社交模式
    if (this.socialPatterns.sociability !== 'unknown') {
      parts.push(`社交: ${this.socialPatterns.sociability}`);
    }
    if (this.socialPatterns.frequentContacts.length > 0) {
      const recentContacts = this.socialPatterns.frequentContacts.slice(0, 3).map(c => c.name);
      parts.push(`常联系: ${recentContacts.join(', ')}`);
    }

    // 🔥 消费偏好
    if (this.consumptionPreferences.categoryInterests.length > 0) {
      parts.push(`兴趣: ${this.consumptionPreferences.categoryInterests.slice(0, 3).join(', ')}`);
    }

    // 🔥 健康
    if (this.healthProfile.medicalNotes.length > 0) {
      parts.push(`健康备注: ${this.healthProfile.medicalNotes.slice(0, 2).join(', ')}`);
    }

    return parts.join('; ');
  }

  // ============================================================
  // Private
  // ============================================================

  private updateCurrentPeriod(): void {
    const hour = new Date().getHours();
    const r = this.dailyRhythm;

    if (hour < r.wakeUpHour) {
      r.currentPeriod = 'sleep';
    } else if (hour < r.workHours.start) {
      r.currentPeriod = 'morning';
    } else if (hour < r.lunchBreak.start) {
      r.currentPeriod = 'work_am';
    } else if (hour < r.lunchBreak.end) {
      r.currentPeriod = 'lunch';
    } else if (hour < r.workHours.end) {
      r.currentPeriod = 'work_pm';
    } else if (hour < r.sleepHour) {
      r.currentPeriod = 'evening';
    } else {
      r.currentPeriod = 'night';
    }
  }

  /**
   * 只读取本地日程，示例数据不落盘
   */
  private loadLocalSchedule(): void {
    try {
      const stored = localStorage.getItem('ar_agent_schedule');
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (!Array.isArray(parsed)) return;
        this.schedule = parsed.filter(item => typeof item?.title === 'string'
          && Number.isFinite(item.startTime) && Number.isFinite(item.endTime));
        console.log(`[UserInfo] 📅 从存储加载 ${this.schedule.length} 个日程`);
        return;
      }
    } catch (e) { /* 静默失败 */ }

    // 无存储数据时初始化为空（用户通过 Agent 对话自行添加）
    this.schedule = [];
  }

  /**
   * 初始化待办 - 优先从 localStorage 加载
   */
  private initMockTodos(): void {
    try {
      const stored = localStorage.getItem('ar_agent_todos');
      if (stored) {
        this.todos = JSON.parse(stored);
        console.log(`[UserInfo] 📝 从存储加载 ${this.todos.length} 个待办`);
        return;
      }
    } catch (e) { /* 静默失败 */ }

    // 无存储数据时初始化为空（用户通过 Agent 对话自行添加）
    this.todos = [];
    this.persistScheduleAndTodos();
  }

  private loadPersistedData(): void {
    try {
      const rhythmStr = localStorage.getItem('ar_agent_daily_rhythm');
      if (rhythmStr) {
        Object.assign(this.dailyRhythm, JSON.parse(rhythmStr));
      }
      const healthStr = localStorage.getItem('ar_agent_health_profile');
      if (healthStr) {
        Object.assign(this.healthProfile, JSON.parse(healthStr));
      }
      // 🔥 加载社交模式
      const socialStr = localStorage.getItem('ar_agent_social_patterns');
      if (socialStr) {
        Object.assign(this.socialPatterns, JSON.parse(socialStr));
      }
      // 🔥 加载消费偏好
      const consumStr = localStorage.getItem('ar_agent_consumption_prefs');
      if (consumStr) {
        Object.assign(this.consumptionPreferences, JSON.parse(consumStr));
      }
      // 🔥 加载事件回顾
      const eventsStr = localStorage.getItem('ar_agent_event_retrospection');
      if (eventsStr) {
        this.eventRetrospection = JSON.parse(eventsStr);
      }
    } catch (e) {
      // 静默失败
    }
  }

  private persistData(): void {
    try {
      localStorage.setItem('ar_agent_daily_rhythm', JSON.stringify(this.dailyRhythm));
      localStorage.setItem('ar_agent_health_profile', JSON.stringify(this.healthProfile));
      localStorage.setItem('ar_agent_social_patterns', JSON.stringify(this.socialPatterns));
      localStorage.setItem('ar_agent_consumption_prefs', JSON.stringify(this.consumptionPreferences));
      localStorage.setItem('ar_agent_event_retrospection', JSON.stringify(this.eventRetrospection));
    } catch (e) {
      // 静默失败
    }
  }

  /**
   * 🔥 持久化日程和待办到 localStorage
   */
  private persistScheduleAndTodos(): void {
    try {
      localStorage.setItem('ar_agent_schedule', JSON.stringify(this.schedule));
      localStorage.setItem('ar_agent_todos', JSON.stringify(this.todos));
    } catch (e) {
      // 静默失败
    }
  }
}
