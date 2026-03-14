/**
 * 🔥 Agent 模式切换 Tool
 * 
 * 用户通过对话告诉 Agent 切换运行模式:
 * - normal: Agent 模式（主动推送通知、决策面板）
 * - silent: 静默模式（暂停所有主动推送，不弹出侧边面板）
 * - interest: 兴趣模式（基于用户兴趣主动推送知识卡片，适合探索和学习场景）
 * 
 * 使用场景:
 * - 用户说"我要专注"/"静默模式"/"别打扰我" → 切换到 silent
 * - 用户说"恢复推送"/"切回Agent模式"/"打开通知" → 切换到 normal
 * - 用户说"兴趣模式"/"探索模式"/"帮我涨知识"/"我想了解周围的事物" → 切换到 interest
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const ModeSwitchTool: Tool = {
  name: 'mode_switch',
  description: '切换 Agent 运行模式。normal=Agent模式(主动推送通知和决策面板)，silent=静默模式(暂停所有主动推送和侧边面板弹出)，interest=兴趣模式(基于用户兴趣和所见事物主动推送知识卡片，适合探索学习场景)。当用户说"专注"、"别打扰"、"静默"、"安静"时切换到 silent；当用户说"恢复推送"、"打开通知"、"Agent模式"时切换到 normal；当用户说"兴趣模式"、"探索模式"、"帮我涨知识"、"学习模式"时切换到 interest。',
  category: 'system',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      mode: {
        type: 'string',
        description: '目标模式: normal(Agent模式，主动推送) 或 silent(静默模式，暂停推送) 或 interest(兴趣模式，基于兴趣推送知识卡片)',
        enum: ['normal', 'silent', 'interest'],
      },
    },
    required: ['mode'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { mode } = params;

    if (mode !== 'normal' && mode !== 'silent' && mode !== 'interest') {
      return {
        success: false,
        data: null,
        summary: `不支持的模式: ${mode}，请使用 normal、silent 或 interest`,
      };
    }

    // 记忆用户的模式偏好
    try {
      context.memorySystem.remember('preference', `agent_mode_${Date.now()}`, {
        mode,
        reason: mode === 'silent' ? '用户希望专注/静默' 
          : mode === 'interest' ? '用户开启兴趣探索模式'
          : '用户恢复Agent主动推送',
        timestamp: Date.now(),
      }, 0.7);
    } catch { /* ignore */ }

    const summaryMap: Record<string, string> = {
      silent: '已切换到静默模式 🔇 所有主动推送和侧边面板弹出已暂停',
      normal: '已切换到 Agent 模式 🤖 恢复主动推送和智能决策',
      interest: '已切换到兴趣模式 🔭 将基于你的兴趣和所见事物主动推送知识卡片',
    };

    return {
      success: true,
      data: { mode, switched: true },
      summary: summaryMap[mode],
      sideEffect: {
        type: 'mode_switch' as any,
        payload: { mode },
      },
    };
  },
};
