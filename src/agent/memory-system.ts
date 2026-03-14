/**
 * 记忆系统 (Memory System)
 * 
 * 使用 SQLite 持久化存储:
 * - 交互历史 (interaction)
 * - 用户偏好 (preference)
 * - 知识图谱 (knowledge)
 * - 事件记录 (event)
 * 
 * 对应信息流模型: 记忆系统
 */

import type {
  MemoryEntry,
  InteractionRecord,
  UserPreferences,
  KnowledgeGraphEntry,
} from '../types';

/**
 * 记忆系统
 * 
 * MVP 阶段使用 localStorage + 内存缓存实现
 * 后续可升级为 @capacitor-community/sqlite 原生 SQLite
 */
export class MemorySystem {
  private memoryCache: Map<string, MemoryEntry> = new Map();
  private interactionLog: InteractionRecord[] = [];
  private knowledgeGraph: KnowledgeGraphEntry[] = [];
  private preferences: UserPreferences;
  private initialized = false;

  private readonly STORAGE_KEY_MEMORIES = 'ar_agent_memories';
  private readonly STORAGE_KEY_INTERACTIONS = 'ar_agent_interactions';
  private readonly STORAGE_KEY_KNOWLEDGE = 'ar_agent_knowledge';
  private readonly STORAGE_KEY_PREFERENCES = 'ar_agent_preferences';
  private readonly MAX_INTERACTIONS = 500;
  private readonly MAX_KNOWLEDGE_ENTRIES = 200;

  constructor() {
    this.preferences = this.getDefaultPreferences();
  }

  /**
   * 初始化记忆系统
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    console.log('[Memory] 🧠 初始化记忆系统');

    try {
      // 从 localStorage 恢复数据
      this.loadFromStorage();
      this.initialized = true;
      console.log(
        `[Memory] ✅ 记忆已恢复: ${this.memoryCache.size} 条记忆, ` +
        `${this.interactionLog.length} 条交互, ` +
        `${this.knowledgeGraph.length} 条知识`
      );
    } catch (e) {
      console.error('[Memory] 初始化失败:', e);
      this.initialized = true; // 即使失败也标记为已初始化，使用默认空数据
    }
  }

  /**
   * 关闭并持久化
   */
  async shutdown(): Promise<void> {
    console.log('[Memory] 💾 持久化记忆...');
    this.saveToStorage();
  }

  // ============================================================
  // 交互记录
  // ============================================================

  /**
   * 记录一次交互
   */
  recordInteraction(record: InteractionRecord): void {
    this.interactionLog.push(record);

    // 维护最大条数
    if (this.interactionLog.length > this.MAX_INTERACTIONS) {
      this.interactionLog = this.interactionLog.slice(-this.MAX_INTERACTIONS);
    }

    // 更新知识图谱权重
    this.updateKnowledgeFromInteraction(record);

    // 定期持久化 (每 10 条)
    if (this.interactionLog.length % 10 === 0) {
      this.saveToStorage();
    }
  }

  /**
   * 获取最近 N 条交互记录
   */
  getRecentInteractions(count: number = 20): InteractionRecord[] {
    return this.interactionLog.slice(-count);
  }

  /**
   * 获取指定目标的交互频率
   */
  getInteractionFrequency(targetId: string): number {
    return this.interactionLog.filter(r => r.targetId === targetId).length;
  }

  /**
   * 获取最近 N 小时内的交互记录
   */
  getInteractionsSince(hoursAgo: number): InteractionRecord[] {
    const since = Date.now() - hoursAgo * 3600 * 1000;
    return this.interactionLog.filter(r => r.timestamp >= since);
  }

  // ============================================================
  // 知识图谱
  // ============================================================

  /**
   * 获取知识图谱
   */
  getKnowledgeGraph(): KnowledgeGraphEntry[] {
    return [...this.knowledgeGraph];
  }

  /**
   * 获取某个实体的知识
   */
  getEntityKnowledge(entityId: string): KnowledgeGraphEntry | undefined {
    return this.knowledgeGraph.find(e => e.entityId === entityId);
  }

  /**
   * 获取按权重排序的 Top N 实体
   */
  getTopEntities(entityType: string, count: number = 5): KnowledgeGraphEntry[] {
    return this.knowledgeGraph
      .filter(e => e.entityType === entityType)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, count);
  }

  /**
   * 手动添加知识条目
   */
  addKnowledge(entry: KnowledgeGraphEntry): void {
    const existing = this.knowledgeGraph.find(
      e => e.entityType === entry.entityType && e.entityId === entry.entityId
    );
    if (existing) {
      existing.weight = Math.max(existing.weight, entry.weight);
      existing.lastInteraction = entry.lastInteraction;
      if (entry.relation) existing.relation = entry.relation;
    } else {
      this.knowledgeGraph.push(entry);
    }

    // 限制大小
    if (this.knowledgeGraph.length > this.MAX_KNOWLEDGE_ENTRIES) {
      this.knowledgeGraph.sort((a, b) => b.weight - a.weight);
      this.knowledgeGraph = this.knowledgeGraph.slice(0, this.MAX_KNOWLEDGE_ENTRIES);
    }
  }

  // ============================================================
  // 用户偏好
  // ============================================================

  /**
   * 获取用户偏好
   */
  getPreferences(): UserPreferences {
    return { ...this.preferences };
  }

  /**
   * 更新偏好
   */
  updatePreference<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ): void {
    this.preferences[key] = value;
    this.saveToStorage();
  }

  /**
   * 批量更新偏好
   */
  updatePreferences(updates: Partial<UserPreferences>): void {
    Object.assign(this.preferences, updates);
    this.saveToStorage();
  }

  // ============================================================
  // 通用记忆 CRUD
  // ============================================================

  /**
   * 存储一条记忆
   */
  remember(type: MemoryEntry['type'], key: string, value: any, importance: number = 0.5): void {
    const now = Date.now();
    const existing = this.memoryCache.get(`${type}:${key}`);

    const entry: MemoryEntry = {
      id: existing?.id || `${type}_${now}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      key,
      value: JSON.stringify(value),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      accessCount: (existing?.accessCount || 0) + 1,
      importance,
    };

    this.memoryCache.set(`${type}:${key}`, entry);
  }

  /**
   * 回忆一条记忆
   */
  recall<T = any>(type: MemoryEntry['type'], key: string): T | null {
    const entry = this.memoryCache.get(`${type}:${key}`);
    if (!entry) return null;

    // 更新访问计数
    entry.accessCount++;
    entry.updatedAt = Date.now();

    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  }

  /**
   * 获取某类型的所有记忆
   */
  getMemoriesByType(type: MemoryEntry['type']): MemoryEntry[] {
    return Array.from(this.memoryCache.values())
      .filter(e => e.type === type)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * 遗忘一条记忆
   */
  forget(type: MemoryEntry['type'], key: string): void {
    this.memoryCache.delete(`${type}:${key}`);
  }

  /**
   * 获取记忆摘要 (用于 LLM prompt)
   */
  getMemorySummary(): string {
    const recentInteractions = this.getRecentInteractions(5);
    const topDevices = this.getTopEntities('device', 3);
    const topLocations = this.getTopEntities('location', 3);

    const parts: string[] = [];

    if (topDevices.length > 0) {
      parts.push(`常用设备: ${topDevices.map(d => `${d.entityId}(使用${d.weight}次)`).join(', ')}`);
    }

    if (topLocations.length > 0) {
      parts.push(`常访地点: ${topLocations.map(l => `${l.entityId}(${l.weight}次)`).join(', ')}`);
    }

    if (recentInteractions.length > 0) {
      const lastAction = recentInteractions[recentInteractions.length - 1];
      const minutesAgo = Math.round((Date.now() - lastAction.timestamp) / 60000);
      parts.push(`上次操作: ${minutesAgo}分钟前 ${lastAction.type} ${lastAction.targetId}`);
    }

    parts.push(`温度偏好: ${this.preferences.preferredTemperature}°C`);
    parts.push(`通知偏好: ${this.preferences.notificationFrequency}`);

    return parts.join('; ');
  }

  // ============================================================
  // 持久化 (localStorage)
  // ============================================================

  private loadFromStorage(): void {
    try {
      // 记忆
      const memoriesStr = localStorage.getItem(this.STORAGE_KEY_MEMORIES);
      if (memoriesStr) {
        const entries: MemoryEntry[] = JSON.parse(memoriesStr);
        for (const entry of entries) {
          this.memoryCache.set(`${entry.type}:${entry.key}`, entry);
        }
      }

      // 交互历史
      const interactionsStr = localStorage.getItem(this.STORAGE_KEY_INTERACTIONS);
      if (interactionsStr) {
        this.interactionLog = JSON.parse(interactionsStr);
      }

      // 知识图谱
      const knowledgeStr = localStorage.getItem(this.STORAGE_KEY_KNOWLEDGE);
      if (knowledgeStr) {
        this.knowledgeGraph = JSON.parse(knowledgeStr);
      }

      // 偏好
      const prefsStr = localStorage.getItem(this.STORAGE_KEY_PREFERENCES);
      if (prefsStr) {
        this.preferences = { ...this.getDefaultPreferences(), ...JSON.parse(prefsStr) };
      }
    } catch (e) {
      console.warn('[Memory] 从 storage 加载失败:', e);
    }
  }

  private saveToStorage(): void {
    try {
      // 记忆
      const memories = Array.from(this.memoryCache.values());
      localStorage.setItem(this.STORAGE_KEY_MEMORIES, JSON.stringify(memories));

      // 交互历史
      localStorage.setItem(
        this.STORAGE_KEY_INTERACTIONS,
        JSON.stringify(this.interactionLog.slice(-this.MAX_INTERACTIONS))
      );

      // 知识图谱
      localStorage.setItem(
        this.STORAGE_KEY_KNOWLEDGE,
        JSON.stringify(this.knowledgeGraph)
      );

      // 偏好
      localStorage.setItem(
        this.STORAGE_KEY_PREFERENCES,
        JSON.stringify(this.preferences)
      );
    } catch (e) {
      console.warn('[Memory] 持久化到 storage 失败:', e);
    }
  }

  // ---- 私有方法 ----

  /**
   * 从交互记录更新知识图谱
   */
  private updateKnowledgeFromInteraction(record: InteractionRecord): void {
    const entityType = this.inferEntityType(record);
    const existing = this.knowledgeGraph.find(
      e => e.entityType === entityType && e.entityId === record.targetId
    );

    if (existing) {
      existing.weight += 1;
      existing.lastInteraction = record.timestamp;
    } else {
      this.knowledgeGraph.push({
        entityType,
        entityId: record.targetId,
        relation: record.type,
        weight: 1,
        lastInteraction: record.timestamp,
      });
    }

    // 更新常用设备列表
    if (entityType === 'device') {
      const topDevices = this.getTopEntities('device', 10);
      this.preferences.frequentDevices = topDevices.map(d => d.entityId);
    }
  }

  private inferEntityType(record: InteractionRecord): 'device' | 'location' | 'person' | 'action' {
    if (record.type.includes('device') || record.type.includes('panel')) return 'device';
    if (record.type.includes('spatial') || record.type.includes('location')) return 'location';
    if (record.type.includes('message') || record.type.includes('reply')) return 'person';
    return 'action';
  }

  private getDefaultPreferences(): UserPreferences {
    return {
      preferredTemperature: 24,
      notificationFrequency: 'normal',
      panelDisplayMode: 'auto',
      frequentDevices: [],
      frequentLocations: [],
      custom: {},
    };
  }
}
