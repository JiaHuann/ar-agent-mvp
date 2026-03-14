/**
 * 设备控制 Tool
 * 
 * Agent 通过此 Tool 控制附近的智能设备
 * 如: 调节空调温度、启动扫地机器人、重启服务器等
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const DeviceControlTool: Tool = {
  name: 'device_control',
  description: '控制附近的智能设备。可以调节空调温度、启动/停止扫地机器人、重启服务器、调节音响音量等。使用前请确认设备在附近。',
  category: 'device_control',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      device_id: {
        type: 'string',
        description: '要控制的设备ID，如 ac-001, purifier-001, vacuum-001, speaker-001, nas-001, server-001',
      },
      action: {
        type: 'string',
        description: '要执行的操作',
        enum: [
          'set_temperature',     // 空调: 设置温度
          'set_mode',            // 空调/净化器: 切换模式
          'power_on',            // 开机
          'power_off',           // 关机
          'start_clean',         // 扫地机: 开始清扫
          'return_dock',         // 扫地机: 回充
          'set_volume',          // 音响: 设置音量
          'restart',             // 服务器/NAS: 重启
          'check_status',        // 查看状态
          'set_fan_speed',       // 净化器: 设置风速
        ],
      },
      value: {
        type: 'string',
        description: '操作参数值，如温度"22"，音量"60"，模式"制冷"/"制热"/"自动"，风速"低"/"中"/"高"/"自动"',
      },
    },
    required: ['device_id', 'action'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { device_id, action, value } = params;

    // 检查设备是否在附近
    const device = context.nearbyDevices.find((d: any) => d.id === device_id);
    
    // 即使不在附近也可以通过远程控制（但优先提示）
    const deviceInfo = device || getKnownDevice(device_id);
    if (!deviceInfo) {
      return {
        success: false,
        data: null,
        summary: `未找到设备 ${device_id}。附近设备: ${context.nearbyDevices.map((d: any) => `${d.name}(${d.id})`).join(', ') || '无'}`,
      };
    }

    // 模拟执行设备控制 (MVP阶段)
    const result = simulateDeviceAction(deviceInfo, action, value);

    return {
      success: true,
      data: {
        device_id,
        device_name: deviceInfo.name || device_id,
        action,
        value,
        result: result.message,
        newState: result.newState,
      },
      summary: result.message,
      sideEffect: {
        type: 'device_control',
        payload: { device_id, action, value, result: result.message },
      },
    };
  },
};

function getKnownDevice(id: string): any {
  const knownDevices: Record<string, any> = {
    'ac-001': { id: 'ac-001', name: '客厅空调', type: 'air_conditioner' },
    'purifier-001': { id: 'purifier-001', name: '空气净化器', type: 'air_purifier' },
    'vacuum-001': { id: 'vacuum-001', name: '扫地机器人', type: 'robot_vacuum' },
    'speaker-001': { id: 'speaker-001', name: '智能音箱', type: 'smart_speaker' },
    'nas-001': { id: 'nas-001', name: 'NAS 存储', type: 'nas' },
    'server-001': { id: 'server-001', name: 'K8s 服务器', type: 'server' },
  };
  return knownDevices[id] || null;
}

function simulateDeviceAction(device: any, action: string, value?: string): { message: string; newState: any } {
  const name = device.name || device.id;

  switch (action) {
    case 'set_temperature':
      return { message: `✅ ${name} 已设置温度为 ${value}°C`, newState: { temperature: Number(value) } };
    case 'set_mode':
      return { message: `✅ ${name} 已切换到${value}模式`, newState: { mode: value } };
    case 'power_on':
      return { message: `✅ ${name} 已开机`, newState: { power: true } };
    case 'power_off':
      return { message: `✅ ${name} 已关机`, newState: { power: false } };
    case 'start_clean':
      return { message: `✅ ${name} 开始清扫`, newState: { status: '清扫中' } };
    case 'return_dock':
      return { message: `✅ ${name} 正在回充`, newState: { status: '回充中' } };
    case 'set_volume':
      return { message: `✅ ${name} 音量已设置为 ${value}`, newState: { volume: Number(value) } };
    case 'restart':
      return { message: `⚠️ ${name} 正在重启，预计 2 分钟后恢复`, newState: { status: 'restarting' } };
    case 'check_status':
      return { message: `📊 ${name} 当前状态: 在线, ${JSON.stringify(device.status?.metrics || {})}`, newState: {} };
    case 'set_fan_speed':
      return { message: `✅ ${name} 风速已设置为 ${value}`, newState: { fanSpeed: value } };
    default:
      return { message: `⚠️ 不支持的操作: ${action}`, newState: {} };
  }
}
