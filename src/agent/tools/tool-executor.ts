/**
 * Tool 执行引擎
 * 
 * 负责：
 * 1. 解析 LLM 返回的 Tool Call
 * 2. 校验参数
 * 3. 执行 Tool
 * 4. 返回 Observation
 */

import type { Tool, ToolContext, ToolResult, ToolCall } from './types';
import { ToolRegistry } from './tool-registry';

export class ToolExecutor {
  private registry: ToolRegistry;
  private executionLog: ToolCall[] = [];
  private readonly MAX_LOG_SIZE = 100;

  constructor(registry: ToolRegistry) {
    this.registry = registry;
  }

  /**
   * 🔥 执行一个 Tool Call
   * 
   * @param toolName Tool 名称
   * @param args 参数 (已解析的对象)
   * @param context 执行上下文
   * @returns Tool 执行结果
   */
  async execute(
    toolName: string,
    args: Record<string, any>,
    context: ToolContext
  ): Promise<ToolResult> {
    const tool = this.registry.get(toolName);

    if (!tool) {
      const result: ToolResult = {
        success: false,
        data: null,
        summary: `工具 "${toolName}" 不存在。可用工具: ${this.registry.getAll().map(t => t.name).join(', ')}`,
      };
      this.logExecution(toolName, args, result);
      return result;
    }

    // 校验必填参数
    const validationError = this.validateParams(tool, args);
    if (validationError) {
      const result: ToolResult = {
        success: false,
        data: null,
        summary: validationError,
      };
      this.logExecution(toolName, args, result);
      return result;
    }

    // 执行
    console.log(`[ToolExecutor] 🔧 执行 Tool: ${toolName}`, args);
    const startTime = Date.now();

    try {
      const result = await tool.execute(args, context);
      const elapsed = Date.now() - startTime;
      console.log(`[ToolExecutor] ✅ ${toolName} 完成 (${elapsed}ms): ${result.summary}`);
      this.logExecution(toolName, args, result);
      return result;
    } catch (err: any) {
      const elapsed = Date.now() - startTime;
      console.error(`[ToolExecutor] ❌ ${toolName} 失败 (${elapsed}ms):`, err);
      const result: ToolResult = {
        success: false,
        data: null,
        summary: `工具执行失败: ${err?.message || '未知错误'}`,
      };
      this.logExecution(toolName, args, result);
      return result;
    }
  }

  /**
   * 🔥 从 LLM 的 tool_calls 响应中解析并执行
   */
  async executeFromLLMResponse(
    toolCalls: Array<{ id: string; function: { name: string; arguments: string } }>,
    context: ToolContext
  ): Promise<Array<{ toolCallId: string; result: ToolResult }>> {
    const results: Array<{ toolCallId: string; result: ToolResult }> = [];

    for (const call of toolCalls) {
      let args: Record<string, any>;
      try {
        args = JSON.parse(call.function.arguments);
      } catch {
        results.push({
          toolCallId: call.id,
          result: {
            success: false,
            data: null,
            summary: `参数解析失败: ${call.function.arguments}`,
          },
        });
        continue;
      }

      const result = await this.execute(call.function.name, args, context);
      results.push({ toolCallId: call.id, result });
    }

    return results;
  }

  /**
   * 获取执行日志
   */
  getExecutionLog(): ToolCall[] {
    return [...this.executionLog];
  }

  /**
   * 获取最近 N 条执行记录
   */
  getRecentExecutions(count: number = 10): ToolCall[] {
    return this.executionLog.slice(-count);
  }

  // ---- Private ----

  private validateParams(tool: Tool, args: Record<string, any>): string | null {
    for (const requiredParam of tool.parameters.required) {
      if (args[requiredParam] === undefined || args[requiredParam] === null) {
        return `缺少必填参数: ${requiredParam} (${tool.parameters.properties[requiredParam]?.description || ''})`;
      }
    }
    return null;
  }

  private logExecution(toolName: string, args: Record<string, any>, result: ToolResult): void {
    this.executionLog.push({
      toolName,
      arguments: args,
      result,
      timestamp: Date.now(),
    });

    if (this.executionLog.length > this.MAX_LOG_SIZE) {
      this.executionLog = this.executionLog.slice(-this.MAX_LOG_SIZE);
    }
  }
}
