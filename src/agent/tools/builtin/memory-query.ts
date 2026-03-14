/**
 * 记忆查询 Tool
 * 
 * Agent 通过此 Tool 查询和存储记忆
 * 包括: 用户偏好、交互历史、知识图谱、对话记录等
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const MemoryQueryTool: Tool = {
  name: 'memory_query',
  description: '查询和管理用户的记忆系统。可以检索用户偏好、交互历史、知识图谱、过往对话等，也可以存储新的记忆。',
  category: 'memory',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        description: '操作类型',
        enum: [
          'get_preferences',      // 获取用户偏好
          'get_history',          // 获取交互历史
          'get_knowledge',        // 获取知识图谱
          'get_summary',          // 获取记忆摘要
          'remember',             // 存储新记忆
          'search_memory',        // 搜索记忆
          'get_user_profile',     // 获取完整用户画像
        ],
      },
      key: {
        type: 'string',
        description: '记忆键 (remember/search_memory 时使用)',
      },
      value: {
        type: 'string',
        description: '记忆内容 (remember 时使用)',
      },
      memory_type: {
        type: 'string',
        description: '记忆类型 (remember 时使用)',
        enum: ['preference', 'knowledge', 'event', 'interaction'],
      },
      count: {
        type: 'number',
        description: '返回条数 (get_history 时使用)',
      },
    },
    required: ['action'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { action, key, value, memory_type, count } = params;
    const memory = context.memorySystem;
    const userCtx = context.userContext;

    switch (action) {
      case 'get_preferences': {
        const prefs = memory.getPreferences();
        return {
          success: true,
          data: prefs,
          summary: `用户偏好: 温度${prefs.preferredTemperature}°C, 通知频率:${prefs.notificationFrequency}, 常用设备:${prefs.frequentDevices.join(',') || '无'}`,
        };
      }

      case 'get_history': {
        const n = count || 10;
        const history = memory.getRecentInteractions(n);
        return {
          success: true,
          data: { interactions: history },
          summary: `最近 ${history.length} 条交互: ${history.slice(-3).map((h: any) => `${h.type}@${h.targetId}`).join(', ')}`,
        };
      }

      case 'get_knowledge': {
        const kg = memory.getKnowledgeGraph();
        const topDevices = memory.getTopEntities('device', 5);
        const topLocations = memory.getTopEntities('location', 5);
        return {
          success: true,
          data: { total: kg.length, topDevices, topLocations },
          summary: `知识图谱: ${kg.length} 条。常用设备: ${topDevices.map((d: any) => d.entityId).join(', ') || '无'}`,
        };
      }

      case 'get_summary': {
        const summary = memory.getMemorySummary();
        return {
          success: true,
          data: { summary },
          summary: summary || '暂无记忆',
        };
      }

      case 'remember': {
        if (!key || !value) {
          return { success: false, data: null, summary: '请提供 key 和 value' };
        }
        const type = memory_type || 'knowledge';
        memory.remember(type, key, value, 0.7);
        return {
          success: true,
          data: { key, value, type },
          summary: `✅ 已记住: [${type}] ${key} = ${value}`,
          sideEffect: {
            type: 'memory_update',
            payload: { action: 'remember', key, value, type },
          },
        };
      }

      case 'search_memory': {
        if (!key) {
          return { success: false, data: null, summary: '请提供搜索关键词' };
        }
        // 简单搜索: 遍历所有记忆，匹配 key 或 value
        const allMemories = [
          ...memory.getMemoriesByType('preference'),
          ...memory.getMemoriesByType('knowledge'),
          ...memory.getMemoriesByType('event'),
          ...memory.getMemoriesByType('interaction'),
        ];
        const keyword = key.toLowerCase();
        const matched = allMemories.filter((m: any) =>
          m.key.toLowerCase().includes(keyword) ||
          m.value.toLowerCase().includes(keyword)
        ).slice(0, 10);

        return {
          success: true,
          data: { results: matched },
          summary: matched.length > 0
            ? `找到 ${matched.length} 条相关记忆: ${matched.slice(0, 3).map((m: any) => m.key).join(', ')}`
            : `未找到与 "${key}" 相关的记忆`,
        };
      }

      case 'get_user_profile': {
        const prefs = memory.getPreferences();
        const profile = {
          activity: userCtx.currentActivity?.description,
          emotion: userCtx.emotionHint?.primary,
          rhythm: userCtx.dailyRhythm?.currentPeriod,
          preferences: {
            temperature: prefs.preferredTemperature,
            notification: prefs.notificationFrequency,
          },
          topDevices: memory.getTopEntities('device', 3).map((d: any) => d.entityId),
          topLocations: memory.getTopEntities('location', 3).map((d: any) => d.entityId),
          interactionCount: memory.getRecentInteractions(500).length,
        };
        return {
          success: true,
          data: profile,
          summary: `用户画像: ${profile.activity}, 情绪${profile.emotion}, 时段${profile.rhythm}`,
        };
      }

      default:
        return { success: false, data: null, summary: `不支持的操作: ${action}` };
    }
  },
};
