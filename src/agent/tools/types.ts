/**
 * Tool 系统 - 类型定义
 * 
 * 让 AR-Claw Agent 能"做事"的核心基础设施
 * 对齐主流 Agent 框架 (OpenAI Function Calling / LangChain Tools)
 */

/**
 * Tool 定义接口 - 每个 Tool 必须实现
 */
export interface Tool {
  /** Tool 唯一标识 */
  name: string;
  /** Tool 描述 (用于 LLM 选择 Tool) */
  description: string;
  /** 参数 JSON Schema (用于 LLM 生成参数) */
  parameters: ToolParameterSchema;
  /** 执行函数 */
  execute: (params: Record<string, any>, context: ToolContext) => Promise<ToolResult>;
  /** Tool 类别 (用于分组展示) */
  category: ToolCategory;
  /** 是否需要用户确认后才执行 (危险操作) */
  requiresConfirmation?: boolean;
}

/**
 * Tool 参数 Schema (简化版 JSON Schema)
 */
export interface ToolParameterSchema {
  type: 'object';
  properties: Record<string, {
    type: 'string' | 'number' | 'boolean' | 'array';
    description: string;
    enum?: string[];
    items?: { type: string };
    default?: any;
  }>;
  required: string[];
}

/**
 * Tool 执行上下文 - 提供 Agent 的感知数据
 */
export interface ToolContext {
  /** 物理上下文 */
  physicalContext: any;
  /** 用户上下文 */
  userContext: any;
  /** 记忆系统引用 */
  memorySystem: any;
  /** 用户信息服务 */
  userInfoService: any;
  /** 附近设备列表 */
  nearbyDevices: any[];
}

/**
 * Tool 执行结果
 */
export interface ToolResult {
  /** 是否执行成功 */
  success: boolean;
  /** 返回数据 (LLM 可读) */
  data: any;
  /** 人类可读的摘要 */
  summary: string;
  /** 如果有 UI 副作用 (如弹出面板/通知) */
  sideEffect?: ToolSideEffect;
}

/**
 * Tool 副作用 - 触发 UI 变化
 */
export interface ToolSideEffect {
  type: 'notification' | 'panel_update' | 'device_control' | 'memory_update' | 'schedule_update' | 'mode_switch' | 'side_panel' | 'user_activity_update' | 'user_intent_update';
  payload: any;
}

/**
 * Tool 调用记录 (用于 ReAct Observation)
 */
export interface ToolCall {
  /** Tool 名称 */
  toolName: string;
  /** 调用参数 */
  arguments: Record<string, any>;
  /** 执行结果 */
  result?: ToolResult;
  /** 调用时间 */
  timestamp: number;
}

/**
 * ReAct 推理步骤
 */
export interface ReActStep {
  /** 步骤类型 */
  type: 'thought' | 'action' | 'observation' | 'final_answer';
  /** 内容 */
  content: string;
  /** 如果是 action，关联的 Tool 调用 */
  toolCall?: ToolCall;
  /** 时间戳 */
  timestamp: number;
}

/**
 * ReAct 推理链完整结果
 */
export interface ReActResult {
  /** 推理步骤链 */
  steps: ReActStep[];
  /** 最终回答 */
  finalAnswer: string;
  /** 所有 Tool 调用 */
  toolCalls: ToolCall[];
  /** 总耗时 (ms) */
  totalTime: number;
  /** 是否成功完成 */
  success: boolean;
}

/**
 * Tool 类别
 */
export type ToolCategory =
  | 'device_control'   // 设备控制
  | 'environment'      // 环境感知
  | 'schedule'         // 日程/待办
  | 'memory'           // 记忆查询
  | 'spatial'          // 空间留言
  | 'system'           // 系统工具
  | 'knowledge';       // 知识查询

/**
 * OpenAI Function Calling 格式 - 用于传给 LLM
 */
export interface OpenAIFunctionDef {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: ToolParameterSchema;
  };
}

/**
 * LLM Tool Call 响应格式
 */
export interface LLMToolCallResponse {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string; // JSON string
  };
}
