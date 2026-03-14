/**
 * 环境感知 Tool
 * 
 * Agent 通过此 Tool 查询物理环境信息
 * GPS位置、电量、运动状态、天气、网络等
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const EnvironmentQueryTool: Tool = {
  name: 'environment_query',
  description: '查询当前物理环境信息，包括GPS位置、电量、运动状态、网络类型、时间时段等。',
  category: 'environment',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: '查询类型',
        enum: ['location', 'battery', 'motion', 'network', 'time', 'all'],
      },
    },
    required: ['query'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { query } = params;
    const phys = context.physicalContext;

    switch (query) {
      case 'location':
        if (!phys.location) {
          return { success: true, data: { location: null }, summary: 'GPS 位置未获取到' };
        }
        return {
          success: true,
          data: {
            latitude: phys.location.latitude,
            longitude: phys.location.longitude,
            accuracy: phys.location.accuracy,
            address: phys.location.address || '未知',
          },
          summary: `当前位置: ${phys.location.latitude.toFixed(4)}, ${phys.location.longitude.toFixed(4)}${phys.location.address ? ' (' + phys.location.address + ')' : ''}`,
        };

      case 'battery':
        return {
          success: true,
          data: { battery: phys.battery, isCharging: phys.isCharging },
          summary: `电量 ${phys.battery}%${phys.isCharging ? '(充电中)' : ''}`,
        };

      case 'motion':
        return {
          success: true,
          data: {
            activityType: phys.motion.activityType,
            stepCount: phys.motion.stepCount,
          },
          summary: `运动状态: ${phys.motion.activityType}, 步数: ${phys.motion.stepCount}`,
        };

      case 'network':
        return {
          success: true,
          data: { networkType: phys.networkType },
          summary: `网络: ${phys.networkType}`,
        };

      case 'time':
        const now = new Date();
        return {
          success: true,
          data: {
            time: now.toLocaleTimeString('zh-CN'),
            date: now.toLocaleDateString('zh-CN'),
            timeOfDay: phys.timeOfDay,
            timezone: phys.timezone,
          },
          summary: `${now.toLocaleDateString('zh-CN')} ${now.toLocaleTimeString('zh-CN')}, 时段: ${phys.timeOfDay}`,
        };

      case 'all':
        return {
          success: true,
          data: {
            location: phys.location ? {
              lat: phys.location.latitude.toFixed(4),
              lng: phys.location.longitude.toFixed(4),
              address: phys.location.address,
            } : null,
            battery: phys.battery,
            isCharging: phys.isCharging,
            motion: phys.motion.activityType,
            stepCount: phys.motion.stepCount,
            network: phys.networkType,
            time: new Date().toLocaleTimeString('zh-CN'),
            timeOfDay: phys.timeOfDay,
          },
          summary: `环境总览: ${phys.timeOfDay}, 电量${phys.battery}%, ${phys.motion.activityType}, ${phys.networkType}`,
        };

      default:
        return { success: false, data: null, summary: `不支持的查询: ${query}` };
    }
  },
};
