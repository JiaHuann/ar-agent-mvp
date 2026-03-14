/**
 * 日程/待办/活动管理 Tool
 * 
 * 🔥 Agent 通过此 Tool 自主管理用户的日程、待办和当前活动
 * 支持完整的 CRUD 操作，不再依赖 hardcode 数据
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const ScheduleManageTool: Tool = {
  name: 'schedule_manage',
  description: '管理用户的日程安排、待办事项和当前活动状态。支持查询、添加、删除、修改日程和待办，也可以更新用户当前活动描述（如"用户说要打LOL"→更新活动为"打LOL"）。',
  category: 'schedule',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        description: '操作类型',
        enum: [
          'query_schedule',      // 查看日程
          'query_todos',         // 查看待办
          'query_upcoming',      // 查看即将到来的日程
          'add_schedule',        // 🔥 添加日程
          'remove_schedule',     // 🔥 删除日程
          'update_schedule',     // 🔥 更新日程
          'add_todo',            // 添加待办
          'remove_todo',         // 🔥 删除待办
          'complete_todo',       // 完成待办
          'update_todo',         // 🔥 更新待办
          'query_urgent',        // 查看紧急待办
          'update_activity',     // 🔥 更新当前活动描述
          'update_intent',       // 🔥 更新推断意图
        ],
      },
      title: {
        type: 'string',
        description: '日程/待办标题',
      },
      priority: {
        type: 'string',
        description: '优先级',
        enum: ['high', 'medium', 'low'],
      },
      todo_id: {
        type: 'string',
        description: '待办ID',
      },
      schedule_id: {
        type: 'string',
        description: '日程ID',
      },
      related_device_id: {
        type: 'string',
        description: '关联设备ID (可选)',
      },
      start_time: {
        type: 'string',
        description: '开始时间，格式 HH:MM 或时间戳',
      },
      end_time: {
        type: 'string',
        description: '结束时间，格式 HH:MM 或时间戳',
      },
      location: {
        type: 'string',
        description: '地点',
      },
      description: {
        type: 'string',
        description: '活动描述 (update_activity/update_intent 时使用)',
      },
    },
    required: ['action'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { action, title, priority, todo_id, schedule_id, related_device_id, start_time, end_time, location, description } = params;
    const userCtx = context.userContext;

    switch (action) {
      case 'query_schedule': {
        const schedules = userCtx.schedule || [];
        if (schedules.length === 0) {
          return { success: true, data: { schedule: [] }, summary: '今天没有日程安排' };
        }
        const scheduleList = schedules.map((s: any) => ({
          id: s.id,
          title: s.title,
          time: `${new Date(s.startTime).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} - ${new Date(s.endTime).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
          location: s.location || '未设置',
          reminded: s.reminded,
        }));
        return {
          success: true,
          data: { schedule: scheduleList },
          summary: `今日 ${schedules.length} 个日程: ${schedules.map((s: any) => s.title).join(', ')}`,
        };
      }

      case 'query_upcoming': {
        const now = Date.now();
        const upcoming = (userCtx.schedule || []).filter(
          (s: any) => s.startTime > now && s.startTime - now < 2 * 3600 * 1000
        );
        if (upcoming.length === 0) {
          return { success: true, data: { upcoming: [] }, summary: '未来 2 小时内没有日程' };
        }
        return {
          success: true,
          data: { upcoming },
          summary: `即将开始: ${upcoming.map((s: any) => {
            const min = Math.round((s.startTime - now) / 60000);
            return `${s.title}(${min}分钟后)`;
          }).join(', ')}`,
        };
      }

      case 'query_todos': {
        const todos = userCtx.todos || [];
        const pendingTodos = todos.filter((t: any) => !t.completed);
        return {
          success: true,
          data: { todos: pendingTodos },
          summary: pendingTodos.length > 0
            ? `${pendingTodos.length} 个待办: ${pendingTodos.map((t: any) => `[${t.priority}] ${t.title}`).join(', ')}`
            : '没有待办事项',
        };
      }

      case 'query_urgent': {
        const urgentTodos = (userCtx.todos || []).filter(
          (t: any) => !t.completed && t.priority === 'high'
        );
        return {
          success: true,
          data: { urgentTodos },
          summary: urgentTodos.length > 0
            ? `${urgentTodos.length} 个紧急待办: ${urgentTodos.map((t: any) => t.title).join(', ')}`
            : '没有紧急待办',
        };
      }

      // ====== 🔥 新增: 日程 CRUD ======

      case 'add_schedule': {
        if (!title) {
          return { success: false, data: null, summary: '请提供日程标题' };
        }
        const now = Date.now();
        const HOUR = 3600 * 1000;
        const scheduleItem = {
          id: `sch-${Date.now()}`,
          title,
          startTime: parseTimeString(start_time) || (now + HOUR),
          endTime: parseTimeString(end_time) || (now + 2 * HOUR),
          location: location || '',
          reminderMinutes: 10,
          reminded: false,
        };
        return {
          success: true,
          data: { schedule: scheduleItem },
          summary: `✅ 已添加日程: ${title}${location ? ` @ ${location}` : ''}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'add_schedule', schedule: scheduleItem },
          },
        };
      }

      case 'remove_schedule': {
        if (!schedule_id) {
          return { success: false, data: null, summary: '请提供日程ID' };
        }
        const sch = (userCtx.schedule || []).find((s: any) => s.id === schedule_id);
        return {
          success: true,
          data: { removedSchedule: sch || { id: schedule_id } },
          summary: sch ? `✅ 已删除日程: ${sch.title}` : `✅ 已删除日程 ${schedule_id}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'remove_schedule', schedule_id },
          },
        };
      }

      case 'update_schedule': {
        if (!schedule_id) {
          return { success: false, data: null, summary: '请提供日程ID' };
        }
        const updates: Record<string, any> = {};
        if (title) updates.title = title;
        if (location) updates.location = location;
        if (start_time) updates.startTime = parseTimeString(start_time);
        if (end_time) updates.endTime = parseTimeString(end_time);

        return {
          success: true,
          data: { schedule_id, updates },
          summary: `✅ 已更新日程 ${schedule_id}: ${Object.keys(updates).join(', ')}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'update_schedule', schedule_id, updates },
          },
        };
      }

      case 'add_todo': {
        if (!title) {
          return { success: false, data: null, summary: '请提供待办标题' };
        }
        const newTodo = {
          id: `todo-${Date.now()}`,
          title,
          priority: priority || 'medium',
          dueTime: null,
          completed: false,
          relatedDeviceId: related_device_id || undefined,
        };
        return {
          success: true,
          data: { todo: newTodo },
          summary: `✅ 已添加待办: [${newTodo.priority}] ${title}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'add_todo', todo: newTodo },
          },
        };
      }

      case 'remove_todo': {
        if (!todo_id) {
          return { success: false, data: null, summary: '请提供待办ID' };
        }
        const todoToRemove = (userCtx.todos || []).find((t: any) => t.id === todo_id);
        return {
          success: true,
          data: { removedTodo: todoToRemove || { id: todo_id } },
          summary: todoToRemove ? `✅ 已删除待办: ${todoToRemove.title}` : `✅ 已删除待办 ${todo_id}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'remove_todo', todo_id },
          },
        };
      }

      case 'complete_todo': {
        if (!todo_id) {
          return { success: false, data: null, summary: '请提供待办ID' };
        }
        const todo = (userCtx.todos || []).find((t: any) => t.id === todo_id);
        if (!todo) {
          return { success: false, data: null, summary: `未找到待办 ${todo_id}` };
        }
        return {
          success: true,
          data: { completedTodo: todo },
          summary: `✅ 待办已完成: ${todo.title}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'complete_todo', todo_id },
          },
        };
      }

      case 'update_todo': {
        if (!todo_id) {
          return { success: false, data: null, summary: '请提供待办ID' };
        }
        const todoUpdates: Record<string, any> = {};
        if (title) todoUpdates.title = title;
        if (priority) todoUpdates.priority = priority;
        if (related_device_id) todoUpdates.relatedDeviceId = related_device_id;

        return {
          success: true,
          data: { todo_id, updates: todoUpdates },
          summary: `✅ 已更新待办 ${todo_id}`,
          sideEffect: {
            type: 'schedule_update',
            payload: { action: 'update_todo', todo_id, updates: todoUpdates },
          },
        };
      }

      // ====== 🔥 新增: 活动和意图更新 (缺陷三修复) ======

      case 'update_activity': {
        if (!description) {
          return { success: false, data: null, summary: '请提供活动描述' };
        }
        return {
          success: true,
          data: { activity: description },
          summary: `✅ 已更新用户活动: ${description}`,
          sideEffect: {
            type: 'user_activity_update',
            payload: { description },
          },
        };
      }

      case 'update_intent': {
        if (!description) {
          return { success: false, data: null, summary: '请提供意图描述' };
        }
        return {
          success: true,
          data: { intent: description },
          summary: `✅ 已更新推断意图: ${description}`,
          sideEffect: {
            type: 'user_intent_update',
            payload: { intent: description },
          },
        };
      }

      default:
        return { success: false, data: null, summary: `不支持的操作: ${action}` };
    }
  },
};

/**
 * 解析时间字符串为时间戳
 * 支持 "HH:MM" 格式 (当天) 或 数字时间戳
 */
function parseTimeString(timeStr?: string): number | null {
  if (!timeStr) return null;
  
  // 数字时间戳
  const num = Number(timeStr);
  if (!isNaN(num) && num > 1000000000) return num;

  // HH:MM 格式
  const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (match) {
    const today = new Date();
    today.setHours(parseInt(match[1]), parseInt(match[2]), 0, 0);
    return today.getTime();
  }

  return null;
}
