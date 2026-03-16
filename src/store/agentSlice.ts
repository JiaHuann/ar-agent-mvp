/**
 * 🗂️ Agent Slice - Agent 对话 & 推送状态
 * 
 * 包含:
 * - agentMessage: 底部推送消息
 * - agentChatHistory: 对话历史
 * - agentReasonings: 推理文本
 * - agentChatExpanded: 对话面板展开状态
 * - _silentPushBuffer: 静默推送缓冲
 */

export interface AgentSliceState {
  agentMessage: { text: string; timestamp: number } | null;
  agentChatHistory: Array<{ role: 'agent' | 'user'; text: string; timestamp: number }>;
  agentReasonings: Array<{ sourceId: string; text: string; timestamp: number }>;
  agentReasoning: string | null;
  agentChatExpanded: boolean;
  _silentPushBuffer: Array<{ text: string; hint: string; timestamp: number }>;
}

export interface AgentSliceActions {
  sendMessageToAgent: (text: string) => void;
  dismissAgentMessage: () => void;
  setAgentChatExpanded: (expanded: boolean) => void;
  forceOpenAgentChat: () => void;
  drainSilentPushBuffer: () => void;
}

export type AgentSlice = AgentSliceState & AgentSliceActions;

export const AGENT_SLICE_DEFAULTS: AgentSliceState = {
  agentMessage: null,
  agentChatHistory: [],
  agentReasonings: [],
  agentReasoning: null,
  agentChatExpanded: false,
  _silentPushBuffer: [],
};
