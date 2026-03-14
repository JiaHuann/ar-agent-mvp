/**
 * ⏰ Quick Timer Tool — 快速计时器/闹钟
 * 
 * 场景: "帮我定个5分钟的闹钟"、"倒计时3分钟"、"提醒我30分钟后喝水"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const QuickTimerTool: Tool = {
  name: 'quick_timer',
  description: '设置快速倒计时/提醒。到时间后会通过推送通知提醒用户。支持分钟和秒。',
  category: 'system',
  parameters: {
    type: 'object',
    properties: {
      minutes: {
        type: 'number',
        description: '倒计时分钟数（可以是小数，如 0.5 表示 30 秒）',
      },
      message: {
        type: 'string',
        description: '到时提醒的消息内容（如"该喝水了"、"泡面好了"）',
      },
      icon: {
        type: 'string',
        description: '提醒的 emoji 图标',
      },
    },
    required: ['minutes', 'message'],
  },

  execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const minutes = params.minutes as number;
    const message = params.message as string;
    const icon = (params.icon as string) || '⏰';
    
    if (minutes <= 0 || minutes > 1440) {
      return {
        success: false,
        data: { error: '时间范围应在 0~1440 分钟之间' },
        summary: '时间设置无效，请设置 0~1440 分钟之间的倒计时',
      };
    }

    const ms = Math.round(minutes * 60 * 1000);
    const timerId = `timer_${Date.now()}`;

    console.log(`[QuickTimer] ⏰ 设置倒计时: ${minutes}分钟 — "${message}"`);

    // 设置延迟通知
    setTimeout(() => {
      // 通过 Store 推送通知
      try {
        // 直接使用全局事件系统通知
        const event = new CustomEvent('agent-timer-fire', {
          detail: { timerId, message, icon, minutes },
        });
        window.dispatchEvent(event);
      } catch (e) {
        console.log(`[QuickTimer] ⏰ 到时了！${message}`);
      }
    }, ms);

    const timeDesc = minutes >= 1 
      ? `${Math.floor(minutes)}分钟${minutes % 1 > 0 ? Math.round((minutes % 1) * 60) + '秒' : ''}`
      : `${Math.round(minutes * 60)}秒`;

    return {
      success: true,
      data: {
        timerId,
        minutes,
        message,
        fireAt: Date.now() + ms,
        fireAtStr: new Date(Date.now() + ms).toLocaleTimeString('zh-CN', { hour12: false }),
      },
      summary: `${icon} 已设置 ${timeDesc} 倒计时，将在 ${new Date(Date.now() + ms).toLocaleTimeString('zh-CN', { hour12: false })} 提醒你: "${message}"`,
      sideEffect: {
        type: 'notification',
        payload: {
          title: `${icon} 计时器已设置`,
          body: `${timeDesc}后提醒: ${message}`,
          priority: 'normal',
          icon: icon,
        },
      },
    };
  },
};
