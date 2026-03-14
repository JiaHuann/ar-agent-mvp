/**
 * 🔥 Dock 控制 Tool
 * 
 * Agent 通过此 Tool 全权控制底部 Dock 栏:
 * - 显示/隐藏 Dock
 * - 打开/关闭某个 App
 * - 更新 badge 数量（如新消息数）
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const DockControlTool: Tool = {
  name: 'dock_control',
  description: '控制底部应用 Dock 栏。可以显示/隐藏 Dock、打开/关闭某个 App 面板、更新 badge、以及**动态更新 App 卡片内容**。Dock 包含: social(社交/消息)、schedule(日程/计划/活动)、mode(Agent模式切换)、me(个人中心/状态)。当用户告诉你新信息时，**必须**调用 update_content 更新相关 App 的内容。注意：切换Agent模式请使用 mode_switch Tool。',
  category: 'system',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        description: '要执行的 Dock 操作',
        enum: [
          'show',           // 显示 Dock
          'hide',           // 隐藏 Dock
          'open_app',       // 打开某个 App 卡片
          'close_app',      // 关闭当前打开的 App 卡片
          'update_badge',   // 更新某个 App 的 badge 数量
          'update_content', // 🔥 动态更新 App 卡片内容
        ],
      },
      app_id: {
        type: 'string',
        description: 'App ID (social/schedule/mode/me)，open_app、update_badge、update_content 时必填',
        enum: ['social', 'schedule', 'mode', 'me'],
      },
      badge_count: {
        type: 'number',
        description: 'badge 数量（update_badge 时必填），0 表示清除 badge',
      },
      content_items: {
        type: 'array',
        description: 'update_content 时必填：App 卡片的新内容列表（3-5项），每项有 icon、title、subtitle',
        items: {
          type: 'object',
          properties: {
            icon: { type: 'string', description: '图标emoji' },
            title: { type: 'string', description: '标题(≤15字)' },
            subtitle: { type: 'string', description: '副标题说明(≤30字)' },
          },
          required: ['icon', 'title', 'subtitle'],
        },
      },
    },
    required: ['action'],
  },

  async execute(params: Record<string, any>, _context: ToolContext): Promise<ToolResult> {
    const { action, app_id, badge_count, content_items } = params;

    switch (action) {
      case 'show':
        return {
          success: true,
          data: { action: 'show' },
          summary: '已显示 Dock 栏',
          sideEffect: { type: 'dock_control' as any, payload: { action: 'show' } },
        };

      case 'hide':
        return {
          success: true,
          data: { action: 'hide' },
          summary: '已隐藏 Dock 栏',
          sideEffect: { type: 'dock_control' as any, payload: { action: 'hide' } },
        };

      case 'open_app':
        if (!app_id) {
          return { success: false, data: null, summary: '缺少 app_id 参数。可选值: social, schedule, me' };
        }
        return {
          success: true,
          data: { action: 'open_app', app_id },
          summary: `已打开 Dock 应用「${getAppName(app_id)}」`,
          sideEffect: { type: 'dock_control' as any, payload: { action: 'open_app', app_id } },
        };

      case 'close_app':
        return {
          success: true,
          data: { action: 'close_app' },
          summary: '已关闭当前 Dock 应用卡片',
          sideEffect: { type: 'dock_control' as any, payload: { action: 'close_app' } },
        };

      case 'update_badge':
        if (!app_id) {
          return { success: false, data: null, summary: '缺少 app_id 参数' };
        }
        return {
          success: true,
          data: { action: 'update_badge', app_id, badge_count: badge_count ?? 0 },
          summary: `已更新「${getAppName(app_id)}」badge 为 ${badge_count ?? 0}`,
          sideEffect: {
            type: 'dock_control' as any,
            payload: { action: 'update_badge', app_id, badge_count: badge_count ?? 0 },
          },
        };

      case 'update_content':
        if (!app_id) {
          return { success: false, data: null, summary: '缺少 app_id 参数' };
        }
        if (!content_items || !Array.isArray(content_items) || content_items.length === 0) {
          return { success: false, data: null, summary: '缺少 content_items 参数（至少1项）' };
        }
        return {
          success: true,
          data: { action: 'update_content', app_id, content_items },
          summary: `已更新「${getAppName(app_id)}」卡片内容（${content_items.length}项）`,
          sideEffect: {
            type: 'dock_control' as any,
            payload: { action: 'update_content', app_id, content_items },
          },
        };

      default:
        return { success: false, data: null, summary: `不支持的操作: ${action}` };
    }
  },
};

function getAppName(appId: string): string {
  const names: Record<string, string> = { social: '社交', schedule: '日程', mode: '模式', me: '我' };
  return names[appId] || appId;
}
