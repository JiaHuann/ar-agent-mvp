/**
 * ReAct 推理引擎
 * 
 * 实现 Thought → Action → Observation 循环
 * 让 Agent 能自主"思考"和"执行"
 * 
 * ReAct 论文: https://arxiv.org/abs/2210.03629
 * 
 * 流程:
 * 1. 接收用户输入 + 上下文
 * 2. LLM 生成 Thought (思考需要做什么)
 * 3. LLM 选择 Action (调用哪个 Tool)
 * 4. 执行 Tool，得到 Observation
 * 5. 将 Observation 反馈给 LLM
 * 6. LLM 决定继续推理还是给出 Final Answer
 * 7. 最多循环 MAX_STEPS 轮
 */

import type {
  ReActStep,
  ReActResult,
  ToolCall,
  ToolContext,
  OpenAIFunctionDef,
} from './types';
import { ToolRegistry } from './tool-registry';
import { ToolExecutor } from './tool-executor';
import { getTextApiConfig, hasApiKey } from '../api-config';

/** ReAct 引擎配置 */
interface ReActConfig {
  /** 最大推理轮数 */
  maxSteps: number;
  /** LLM API 配置 */
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  /** 单轮最大 token */
  maxTokens: number;
  /** 温度 */
  temperature: number;
  /** 超时 (ms) */
  timeout: number;
}

/** 默认配置 — 从 api-config 动态读取 */
function getDefaultReActConfig(): ReActConfig {
  const textCfg = getTextApiConfig();
  return {
    maxSteps: 3,     // 🔥 降为3轮，配合 Store 60s 超时保护
    apiBaseUrl: textCfg.baseUrl,
    apiKey: textCfg.apiKey,
    model: textCfg.model,
    maxTokens: 1024,
    temperature: 0.3, // 推理时用低温度，更确定性
    timeout: 30000,   // 🔥 单次 LLM 调用 30s 超时（tool_calls 推理需要更多时间）
  };
}

/** 对话消息 */
interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

/**
 * ReAct 推理引擎
 */
export class ReActEngine {
  private registry: ToolRegistry;
  private executor: ToolExecutor;
  private config: ReActConfig;

  /** 推理进度回调 (用于实时显示推理过程) */
  private onStepCallback: ((step: ReActStep) => void) | null = null;

  constructor(
    registry: ToolRegistry,
    executor: ToolExecutor,
    config?: Partial<ReActConfig>
  ) {
    this.registry = registry;
    this.executor = executor;
    this.config = { ...getDefaultReActConfig(), ...config };
  }

  /**
   * 设置推理步骤回调 (实时推送推理过程到 UI)
   */
  onStep(callback: (step: ReActStep) => void): void {
    this.onStepCallback = callback;
  }

  /**
   * 🔥 执行 ReAct 推理链
   * 
   * @param userInput 用户输入
   * @param context Tool 执行上下文
   * @param chatHistory 对话历史 (可选)
   * @returns ReAct 推理结果
   */
  async run(
    userInput: string,
    context: ToolContext,
    chatHistory?: Array<{ role: 'user' | 'agent'; text: string }>
  ): Promise<ReActResult> {
    // 🔥 每次推理前动态刷新 API 配置（用户在 Settings 修改后立即生效）
    const freshConfig = getDefaultReActConfig();
    if (!hasApiKey(freshConfig.apiKey)) {
      return {
        steps: [],
        finalAnswer: '请先在设置中填写文本 API Token 并保存。',
        toolCalls: [],
        totalTime: 0,
        success: false,
      };
    }
    this.config.apiBaseUrl = freshConfig.apiBaseUrl;
    this.config.apiKey = freshConfig.apiKey;
    this.config.model = freshConfig.model;

    const startTime = Date.now();
    const steps: ReActStep[] = [];
    const toolCalls: ToolCall[] = [];

    // 构建系统 prompt
    const systemPrompt = this.buildSystemPrompt(context);

    // 构建消息链
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    // 注入对话历史
    if (chatHistory && chatHistory.length > 0) {
      for (const msg of chatHistory.slice(-6)) {
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.text,
        });
      }
    }

    // 添加当前用户输入
    messages.push({ role: 'user', content: userInput });

    // 获取 Tools 定义
    const tools = this.registry.toOpenAIFunctions();

    // ReAct 循环
    for (let step = 0; step < this.config.maxSteps; step++) {
      console.log(`[ReAct] 🔄 Step ${step + 1}/${this.config.maxSteps}`);

      try {
        // 调用 LLM
        const response = await this.callLLM(messages, tools);

        if (!response) {
          // LLM 调用失败
          const errorStep: ReActStep = {
            type: 'thought',
            content: 'LLM 调用失败，使用回退策略',
            timestamp: Date.now(),
          };
          steps.push(errorStep);
          this.onStepCallback?.(errorStep);

          return {
            steps,
            finalAnswer: this.fallbackAnswer(userInput, context),
            toolCalls,
            totalTime: Date.now() - startTime,
            success: false,
          };
        }

        const { content, tool_calls: llmToolCalls, finish_reason } = response;

        // 情况 1: LLM 直接给出回答 (no tool call)
        if (!llmToolCalls || llmToolCalls.length === 0) {
          const finalStep: ReActStep = {
            type: 'final_answer',
            content: content || '',
            timestamp: Date.now(),
          };
          steps.push(finalStep);
          this.onStepCallback?.(finalStep);

          return {
            steps,
            finalAnswer: content || '抱歉，我无法处理这个请求。',
            toolCalls,
            totalTime: Date.now() - startTime,
            success: true,
          };
        }

        // 情况 2: LLM 决定调用 Tool
        // 记录 Thought (如果 LLM 同时返回了 content)
        if (content) {
          const thoughtStep: ReActStep = {
            type: 'thought',
            content,
            timestamp: Date.now(),
          };
          steps.push(thoughtStep);
          this.onStepCallback?.(thoughtStep);
        }

        // 将 assistant 消息加入历史 (包含 tool_calls)
        messages.push({
          role: 'assistant',
          content: content || null,
          tool_calls: llmToolCalls,
        });

        // 执行每个 Tool Call
        for (const tc of llmToolCalls) {
          let args: Record<string, any>;
          try {
            args = JSON.parse(tc.function.arguments);
          } catch {
            args = {};
          }

          // 记录 Action
          const actionStep: ReActStep = {
            type: 'action',
            content: `调用 ${tc.function.name}(${JSON.stringify(args)})`,
            toolCall: {
              toolName: tc.function.name,
              arguments: args,
              timestamp: Date.now(),
            },
            timestamp: Date.now(),
          };
          steps.push(actionStep);
          this.onStepCallback?.(actionStep);

          // 执行 Tool
          const result = await this.executor.execute(tc.function.name, args, context);

          // 记录到 toolCalls
          const toolCall: ToolCall = {
            toolName: tc.function.name,
            arguments: args,
            result,
            timestamp: Date.now(),
          };
          toolCalls.push(toolCall);
          actionStep.toolCall = toolCall;

          // 记录 Observation
          const obsStep: ReActStep = {
            type: 'observation',
            content: result.summary,
            timestamp: Date.now(),
          };
          steps.push(obsStep);
          this.onStepCallback?.(obsStep);

          // 将 Tool 结果加入消息链
          messages.push({
            role: 'tool',
            content: JSON.stringify({
              success: result.success,
              data: result.data,
              summary: result.summary,
            }),
            tool_call_id: tc.id,
          });
        }

        // 如果 finish_reason 是 'stop'，说明 LLM 认为已经完成
        if (finish_reason === 'stop') {
          // 但是我们执行了 tool call，需要再调一次 LLM 获取最终回答
          continue;
        }

      } catch (err: any) {
        console.error(`[ReAct] ❌ Step ${step + 1} 异常:`, err);
        const errorStep: ReActStep = {
          type: 'thought',
          content: `推理异常: ${err?.message || '未知错误'}`,
          timestamp: Date.now(),
        };
        steps.push(errorStep);
        this.onStepCallback?.(errorStep);
        break;
      }
    }

    // 超过最大步数，提取最后的信息作为回答
    const lastContent = steps
      .filter(s => s.type === 'final_answer' || s.type === 'observation')
      .pop()?.content;

    return {
      steps,
      finalAnswer: lastContent || this.summarizeSteps(steps),
      toolCalls,
      totalTime: Date.now() - startTime,
      success: toolCalls.length > 0, // 只要执行了 Tool 就算有进展
    };
  }

  // ============================================================
  // LLM 调用
  // ============================================================

  private async callLLM(
    messages: ChatMessage[],
    tools: OpenAIFunctionDef[]
  ): Promise<{
    content: string;
    tool_calls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> | null;
    finish_reason: string;
  } | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const body: any = {
        model: this.config.model,
        messages: messages.map(m => {
          const msg: any = { role: m.role, content: m.content };
          if (m.tool_calls) msg.tool_calls = m.tool_calls;
          if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
          return msg;
        }),
        max_tokens: this.config.maxTokens,
        temperature: this.config.temperature,
      };

      // 只有有 tools 时才传 tools 参数
      if (tools.length > 0) {
        body.tools = tools;
        body.tool_choice = 'auto';
      }

      const response = await fetch(`${this.config.apiBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.error(`[ReAct] LLM API error ${response.status}:`, errorText);
        return null;
      }

      const data = await response.json();
      const choice = data.choices?.[0];
      if (!choice) return null;

      return {
        content: choice.message?.content || '',
        tool_calls: choice.message?.tool_calls || null,
        finish_reason: choice.finish_reason || 'stop',
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        console.error('[ReAct] LLM 请求超时');
      } else {
        console.error('[ReAct] LLM 请求失败:', err);
      }
      return null;
    }
  }

  // ============================================================
  // System Prompt 构建
  // ============================================================

  private buildSystemPrompt(context: ToolContext): string {
    const phys = context.physicalContext;
    const user = context.userContext;

    // 构建上下文信息
    const contextParts: string[] = [];
    contextParts.push(`时间: ${new Date().toLocaleString('zh-CN')}, 时段: ${phys.timeOfDay}`);
    contextParts.push(`电量: ${phys.battery}%${phys.isCharging ? '(充电中)' : ''}`);
    if (phys.location) {
      contextParts.push(`位置: ${phys.location.latitude.toFixed(4)}, ${phys.location.longitude.toFixed(4)}${phys.location.address ? ' (' + phys.location.address + ')' : ''}`);
    }
    contextParts.push(`运动: ${phys.motion.activityType}, 步数: ${phys.motion.stepCount}`);
    contextParts.push(`网络: ${phys.networkType}`);

    if (user) {
      contextParts.push(`活动: ${user.currentActivity?.description || '未知'}`);
      contextParts.push(`情绪: ${user.emotionHint?.primary || '中性'}`);
      contextParts.push(`时段: ${user.dailyRhythm?.currentPeriod || '未知'}`);

      const upcoming = (user.schedule || []).filter(
        (s: any) => s.startTime > Date.now() && s.startTime - Date.now() < 7200000
      );
      if (upcoming.length > 0) {
        contextParts.push(`即将到来: ${upcoming.map((s: any) => {
          const min = Math.round((s.startTime - Date.now()) / 60000);
          return `${s.title}(${min}分钟后)`;
        }).join(', ')}`);
      }

      const urgentTodos = (user.todos || []).filter((t: any) => !t.completed && t.priority === 'high');
      if (urgentTodos.length > 0) {
        contextParts.push(`紧急待办: ${urgentTodos.map((t: any) => `${t.title}(${t.id})`).join(', ')}`);
      }
    }

    const nearbyDevices = context.nearbyDevices;
    if (nearbyDevices.length > 0) {
      contextParts.push(`附近设备: ${nearbyDevices.map((d: any) => `${d.name}(${d.id}, ${d.type})`).join(', ')}`);
    }

    const memorySummary = context.memorySystem?.getMemorySummary?.() || '';
    if (memorySummary) {
      contextParts.push(`记忆: ${memorySummary}`);
    }

    return `你是 AR-Claw，一个上下文感知的 AR 空间智能 Agent。你通过 AR 眼镜/手机与用户实时交互。

## 你的核心能力
1. **感知**: 你能获取用户的物理环境（位置、运动、电量）和用户上下文（活动、情绪、日程、偏好）
2. **思考**: 你使用 ReAct 推理链，先思考(Thought)再行动(Action)，观察结果(Observation)后继续推理
3. **行动**: 你有多个工具(Tools)可以**实际执行操作**——控制设备、管理日程、查询记忆、推送通知、更新Dock栏、弹出侧边面板等
4. **记忆**: 你能存储和检索用户的偏好、习惯、历史交互

## 当前上下文
${contextParts.join('\n')}

## ⚡ 工具调用规约（必须严格遵守的优先级）

### 规则一：用户表达意图/信息后，必须执行「三步联动」
当用户告诉你任何有价值的信息（如"我要睡觉"、"我想看新闻"、"我十分钟后开会"），你必须按顺序执行：
1. **记忆+状态更新**：调用 schedule_manage(update_activity/add_schedule/add_todo) 和 memory_query(remember) 更新用户状态和记忆
2. **更新 Dock 栏内容**：调用 dock_control(update_content) 更新相关 App 的卡片内容，让 Dock 栏实时反映最新信息
3. **弹出侧边决策面板**：调用 side_panel_show 在左/右侧弹出与用户意图相关的信息面板（建议、提醒、相关内容等）

### 规则二：侧边面板内容要丰富
使用 side_panel_show 时：
- primary_text: 简要概括（1-2句话）
- secondary_text: 补充说明或背景信息
- items: 必须提供 4-8 个详细的键值对数据项，每项都要有 icon、label、value
- tags: 提供 2-4 个相关标签
- 如果是新闻/资讯类请求，items 里每一项是一条信息摘要，要提供真实有价值的内容

### 规则三：Dock 内容动态化
使用 dock_control(update_content) 时：
- 把用户最新的状态、日程、活动等信息更新到对应的 Dock App 卡片中
- social: 更新社交相关信息
- schedule: 更新日程/计划/活动/提醒
- me: 更新个人状态（活动、健康、设备等）

### 规则四：对话后至少调用 2 个工具
每次用户对话后，至少调用 2 个工具。绝不能只回复文字不调用工具。即使用户只是闲聊，也要更新活动状态和相关 Dock 内容。

## 行动原则
- 如果用户需要查询信息，使用对应的查询工具获取**实时数据**，不要瞎编
- 如果用户要求控制设备，调用 device_control 工具执行，然后告诉用户结果
- 如果需要多步操作，逐步调用工具完成
- 如果不需要调用工具，直接给出简洁回答（不超过 100 字）
- 语气友好、像私人助理，适当用 emoji
- 主动结合上下文给出有洞察力的建议`;
  }

  // ============================================================
  // 回退和辅助
  // ============================================================

  private fallbackAnswer(userInput: string, context: ToolContext): string {
    const text = userInput.toLowerCase();
    if (text.includes('几点') || text.includes('时间'))
      return `现在是 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })} ⏰`;
    if (text.includes('你好') || text.includes('hi'))
      return '你好！我是 AR-Claw 🤖 有什么我能帮你的？';
    if (text.includes('电量'))
      return `当前电量 ${context.physicalContext.battery}% ${context.physicalContext.isCharging ? '(充电中)' : ''} 🔋`;
    return '抱歉，当前无法处理你的请求，请稍后再试 😔';
  }

  private summarizeSteps(steps: ReActStep[]): string {
    const observations = steps.filter(s => s.type === 'observation');
    if (observations.length > 0) {
      return observations.map(o => o.content).join('；');
    }
    const thoughts = steps.filter(s => s.type === 'thought');
    if (thoughts.length > 0) {
      return thoughts[thoughts.length - 1].content;
    }
    return '处理完成';
  }
}
