/**
 * 通知 Tool
 * 
 * Agent 通过此 Tool 主动向用户推送通知/提醒
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const NotificationTool: Tool = {
  name: 'send_notification',
  description: '向用户推送通知消息。用于主动提醒用户注意事项、建议、或任务结果。',
  category: 'system',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: '通知标题',
      },
      body: {
        type: 'string',
        description: '通知内容',
      },
      priority: {
        type: 'string',
        description: '优先级',
        enum: ['high', 'normal', 'low'],
      },
      icon: {
        type: 'string',
        description: '通知图标 (emoji)',
      },
    },
    required: ['title', 'body'],
  },

  async execute(params: Record<string, any>, _context: ToolContext): Promise<ToolResult> {
    const { title, body, priority, icon } = params;

    return {
      success: true,
      data: { title, body, priority: priority || 'normal', icon: icon || '🔔' },
      summary: `📢 已推送通知: ${title} - ${body}`,
      sideEffect: {
        type: 'notification',
        payload: {
          type: 'notification',
          title: `${icon || '🔔'} ${title}`,
          body,
          icon: icon || '🔔',
          priority: priority === 'high' ? 90 : priority === 'low' ? 30 : 60,
        },
      },
    };
  },
};
