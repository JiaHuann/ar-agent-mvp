/**
 * Tool 注册中心
 * 
 * 管理所有可用的 Tools，提供给 ReAct 引擎和 LLM 使用
 */

import type { Tool, OpenAIFunctionDef, ToolCategory } from './types';

export class ToolRegistry {
  private tools: Map<string, Tool> = new Map();

  /**
   * 注册一个 Tool
   */
  register(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      console.warn(`[ToolRegistry] ⚠️ Tool "${tool.name}" 已存在，将覆盖`);
    }
    this.tools.set(tool.name, tool);
    console.log(`[ToolRegistry] ✅ 注册 Tool: ${tool.name} (${tool.category})`);
  }

  /**
   * 批量注册
   */
  registerAll(tools: Tool[]): void {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  /**
   * 🔥 注销一个 Tool
   */
  unregister(name: string): boolean {
    if (this.tools.has(name)) {
      this.tools.delete(name);
      console.log(`[ToolRegistry] 🗑️ 注销 Tool: ${name}`);
      return true;
    }
    return false;
  }

  /**
   * 获取 Tool
   */
  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  /**
   * 获取所有 Tools
   */
  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  /**
   * 按类别获取 Tools
   */
  getByCategory(category: ToolCategory): Tool[] {
    return this.getAll().filter(t => t.category === category);
  }

  /**
   * 🔥 转换为 OpenAI Function Calling 格式
   * 直接传给 LLM API 的 tools 参数
   */
  toOpenAIFunctions(): OpenAIFunctionDef[] {
    return this.getAll().map(tool => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
  }

  /**
   * 获取 Tools 的文本描述 (用于非 Function Calling 模式的 prompt)
   */
  toPromptDescription(): string {
    const tools = this.getAll();
    if (tools.length === 0) return '没有可用工具。';

    return tools.map(tool => {
      const params = Object.entries(tool.parameters.properties)
        .map(([name, schema]) => {
          const required = tool.parameters.required.includes(name) ? '(必填)' : '(可选)';
          return `    - ${name}: ${schema.description} ${required}`;
        })
        .join('\n');

      return `- ${tool.name}: ${tool.description}\n  参数:\n${params}`;
    }).join('\n\n');
  }

  /**
   * Tool 数量
   */
  get size(): number {
    return this.tools.size;
  }
}
