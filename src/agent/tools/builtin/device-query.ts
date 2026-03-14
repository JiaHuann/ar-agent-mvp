/**
 * 设备查询 Tool
 * 
 * Agent 通过此 Tool 查询设备的详细状态和历史数据
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const DeviceQueryTool: Tool = {
  name: 'device_query',
  description: '查询附近智能设备的详细状态，包括实时数据指标、告警信息、历史交互记录等。',
  category: 'device_control',
  parameters: {
    type: 'object',
    properties: {
      device_id: {
        type: 'string',
        description: '要查询的设备ID。留空则查询所有附近设备',
      },
      query_type: {
        type: 'string',
        description: '查询类型',
        enum: ['status', 'alerts', 'metrics', 'all_nearby'],
      },
    },
    required: ['query_type'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { device_id, query_type } = params;

    if (query_type === 'all_nearby') {
      const devices = context.nearbyDevices;
      if (devices.length === 0) {
        return {
          success: true,
          data: { devices: [] },
          summary: '当前附近没有检测到任何设备',
        };
      }

      const deviceSummaries = devices.map((d: any) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        online: d.status?.online ?? true,
        metrics: d.status?.metrics || {},
        alerts: d.status?.alerts || [],
        distance: d.pose?.estimatedDistance?.toFixed(1) + 'm' || '未知',
      }));

      return {
        success: true,
        data: { devices: deviceSummaries },
        summary: `附近检测到 ${devices.length} 个设备: ${devices.map((d: any) => d.name).join(', ')}`,
      };
    }

    // 查询指定设备
    const device = context.nearbyDevices.find((d: any) => d.id === device_id);
    if (!device) {
      return {
        success: false,
        data: null,
        summary: `设备 ${device_id} 未在附近检测到。附近设备: ${context.nearbyDevices.map((d: any) => `${d.name}(${d.id})`).join(', ') || '无'}`,
      };
    }

    switch (query_type) {
      case 'status':
        return {
          success: true,
          data: {
            id: device.id,
            name: device.name,
            type: device.type,
            online: device.status?.online,
            metrics: device.status?.metrics,
          },
          summary: `${device.name}: ${device.status?.online ? '在线' : '离线'}, 指标: ${JSON.stringify(device.status?.metrics || {})}`,
        };

      case 'alerts':
        const alerts = device.status?.alerts || [];
        return {
          success: true,
          data: { alerts },
          summary: alerts.length > 0
            ? `${device.name} 有 ${alerts.length} 条告警: ${alerts.map((a: any) => `[${a.level}] ${a.message}`).join('; ')}`
            : `${device.name} 无告警`,
        };

      case 'metrics':
        return {
          success: true,
          data: { metrics: device.status?.metrics || {} },
          summary: `${device.name} 实时数据: ${Object.entries(device.status?.metrics || {}).map(([k, v]) => `${k}=${v}`).join(', ')}`,
        };

      default:
        return {
          success: false,
          data: null,
          summary: `不支持的查询类型: ${query_type}`,
        };
    }
  },
};
