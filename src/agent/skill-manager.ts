/**
 * 🧩 Skill Manager - Skills 技能系统 v2
 * 
 * v2 核心变化：兴趣模式不再硬编码特定物体知识，
 * 而是通过 LLM 对视觉场景动态生成三层知识卡片。
 * 
 * 支持通过 URL 加载、解析和安装 Skills。
 * 每个 Skill 包含:
 * - 元数据 (名称、版本、描述)
 * - Tool 定义列表 (可注册到 ToolRegistry)
 * - 触发条件 (什么场景下激活)
 * - 知识库 (可选的领域知识)
 */

import type { Tool, ToolContext, ToolResult } from './tools/types';
import { ToolRegistry } from './tools/tool-registry';
import { getApiConfig, hasApiKey } from './api-config';

/** Skill 定义格式 */
export interface SkillDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  /** Skill 提供的 Tool 定义 */
  tools: SkillToolDefinition[];
  /** 触发条件 */
  triggers?: SkillTrigger[];
  /** 领域知识（Agent 推理时可引用） */
  knowledge?: string[];
  /** 兴趣模式下的推送模板（可选，用户可手动安装特定领域 Skill） */
  interestPushTemplates?: InterestPushTemplate[];
}

/** Skill 中的 Tool 定义 */
export interface SkillToolDefinition {
  name: string;
  description: string;
  category: string;
  parameters: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
  /** 执行类型: mock(本地模拟) | api(远程调用) | knowledge(知识查询) */
  executeType: 'mock' | 'api' | 'knowledge';
  /** 模拟返回数据 */
  mockResponse?: any;
  /** API 端点 */
  apiEndpoint?: string;
  /** 知识查询的领域 */
  knowledgeDomain?: string;
}

/** Skill 触发条件 */
export interface SkillTrigger {
  type: 'vision' | 'keyword' | 'location' | 'time' | 'interest';
  condition: string;
  priority: number;
}

/** 兴趣模式推送模板 */
export interface InterestPushTemplate {
  /** 触发场景描述（vision 分析匹配） */
  sceneMatch: string;
  /** 推送标题 */
  title: string;
  /** 推送内容层级 */
  layers: Array<{
    depth: number;
    title: string;
    content: string;
    icon?: string;
  }>;
  /** 相关标签 */
  tags: string[];
}

/** 已安装的 Skill 状态 */
export interface InstalledSkill {
  id: string;
  name: string;
  description: string;
  version: string;
  status: 'active' | 'disabled' | 'error';
  toolCount: number;
  toolNames: string[];
  triggers: SkillTrigger[];
  knowledge: string[];
  interestPushTemplates: InterestPushTemplate[];
  installedAt: number;
  sourceUrl?: string;
}

/** 🔥 LLM 动态生成的知识卡片结果 */
export interface DynamicKnowledgeCard {
  title: string;
  layers: Array<{
    depth: number;
    title: string;
    content: string;
    icon: string;
  }>;
  tags: string[];
  /** 识别到的主体对象 */
  subject: string;
}

/**
 * 🧩 SkillManager v2
 * 
 * 管理 Skills 的生命周期:
 * 1. 解析 Skill URL/JSON
 * 2. 验证 Skill 定义
 * 3. 注册 Skill Tools 到 ToolRegistry
 * 4. 管理 Skill 状态
 * 5. 🔥 兴趣模式：通过 LLM 动态生成知识卡片（不再硬编码特定物体）
 */
export class SkillManager {
  private installedSkills: Map<string, InstalledSkill> = new Map();
  private skillDefinitions: Map<string, SkillDefinition> = new Map();
  private toolRegistry: ToolRegistry;
  /** 🔥 LLM 生成缓存：避免对同一场景重复调用 */
  private _llmCache: Map<string, { card: DynamicKnowledgeCard; timestamp: number }> = new Map();
  private readonly LLM_CACHE_TTL = 300_000; // 5分钟缓存

  constructor(toolRegistry: ToolRegistry) {
    this.toolRegistry = toolRegistry;
    // v2: 不再安装硬编码内置 Skills
    // 用户可通过 Settings 手动安装特定领域 Skill
    console.log('[SkillManager] 🧩 v2 初始化完成（通用知识生成引擎）');
  }

  /**
   * 获取所有已安装 Skills
   */
  getInstalledSkills(): InstalledSkill[] {
    return Array.from(this.installedSkills.values());
  }

  /**
   * 通过 URL 安装 Skill
   */
  async installSkill(urlOrJson: string): Promise<{ success: boolean; name?: string; toolCount?: number; error?: string }> {
    try {
      let definition: SkillDefinition;

      // 尝试解析为 JSON
      if (urlOrJson.trim().startsWith('{')) {
        definition = JSON.parse(urlOrJson) as SkillDefinition;
      } else {
        // 作为 URL 获取
        try {
          const response = await fetch(urlOrJson);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          definition = await response.json();
        } catch (fetchErr: any) {
          return { success: false, error: `获取 Skill 失败: ${fetchErr.message}` };
        }
      }

      // 验证
      if (!definition.id || !definition.name || !definition.tools) {
        return { success: false, error: 'Skill 定义格式不正确（需要 id, name, tools）' };
      }

      // 检查是否已安装
      if (this.installedSkills.has(definition.id)) {
        // 更新
        this.uninstallSkill(definition.id);
      }

      // 注册 Tools
      const registeredTools: string[] = [];
      for (const toolDef of definition.tools) {
        const tool = this.createToolFromDefinition(toolDef, definition);
        this.toolRegistry.register(tool);
        registeredTools.push(tool.name);
      }

      // 保存
      const installed: InstalledSkill = {
        id: definition.id,
        name: definition.name,
        description: definition.description,
        version: definition.version,
        status: 'active',
        toolCount: registeredTools.length,
        toolNames: registeredTools,
        triggers: definition.triggers || [],
        knowledge: definition.knowledge || [],
        interestPushTemplates: definition.interestPushTemplates || [],
        installedAt: Date.now(),
        sourceUrl: urlOrJson.startsWith('{') ? undefined : urlOrJson,
      };
      this.installedSkills.set(definition.id, installed);
      this.skillDefinitions.set(definition.id, definition);

      console.log(`[SkillManager] 🧩 已安装 Skill: ${definition.name} v${definition.version} (${registeredTools.length} Tools)`);
      return { success: true, name: definition.name, toolCount: registeredTools.length };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  }

  /**
   * 卸载 Skill
   */
  uninstallSkill(skillId: string): boolean {
    const installed = this.installedSkills.get(skillId);
    if (!installed) return false;

    // 移除注册的 Tools
    for (const toolName of installed.toolNames) {
      this.toolRegistry.unregister(toolName);
    }

    this.installedSkills.delete(skillId);
    this.skillDefinitions.delete(skillId);
    console.log(`[SkillManager] 🧩 已卸载 Skill: ${installed.name}`);
    return true;
  }

  /**
   * 获取所有兴趣模式推送模板（来自已安装的 Skill）
   */
  getAllInterestPushTemplates(): InterestPushTemplate[] {
    const templates: InterestPushTemplate[] = [];
    for (const skill of this.installedSkills.values()) {
      templates.push(...skill.interestPushTemplates);
    }
    return templates;
  }

  /**
   * 🔥 v2: 通过 LLM 动态生成知识卡片
   * 
   * 不再硬编码特定物体，而是对视觉场景描述调用 LLM 生成三层知识卡片。
   * 支持任意物体：起重机、汽车、飞机、桥梁、植物、动物、建筑……
   * 
   * @param sceneDescription 视觉分析返回的场景描述
   * @param userInterests 用户兴趣图谱（可选，用于个性化）
   * @returns 动态生成的知识卡片，null 表示场景无趣或生成失败
   */
  async generateInterestCard(
    sceneDescription: string,
    userInterests?: Record<string, any>,
  ): Promise<DynamicKnowledgeCard | null> {
    if (!sceneDescription || sceneDescription.length < 5) return null;

    // 🔥 缓存检查：用场景描述前30字符做 key
    const cacheKey = sceneDescription.slice(0, 30).toLowerCase().replace(/\s+/g, '_');
    const cached = this._llmCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.LLM_CACHE_TTL) {
      console.log(`[SkillManager] 🔭 命中缓存: ${cacheKey}`);
      return cached.card;
    }

    // 🔥 先检查已安装 Skill 的模板是否匹配（优先使用精确模板）
    const templateMatch = this.matchInstalledTemplates(sceneDescription);
    if (templateMatch) {
      const card: DynamicKnowledgeCard = {
        title: templateMatch.title,
        layers: templateMatch.layers.map(l => ({ ...l, icon: l.icon || '📌' })),
        tags: templateMatch.tags,
        subject: templateMatch.sceneMatch.split(',')[0],
      };
      this._llmCache.set(cacheKey, { card, timestamp: Date.now() });
      return card;
    }

    // 🔥 调用 LLM 动态生成
    try {
      const cfg = getApiConfig().text;
      if (!hasApiKey(cfg.apiKey)) return null;
      const interestsHint = userInterests && Object.keys(userInterests).length > 0
        ? `\n用户兴趣偏好: ${Object.entries(userInterests).slice(0, 5).map(([k, v]) => `${k}(${v})`).join(', ')}`
        : '';

      const prompt = `你是一个 AR 眼镜的知识推送引擎。用户正在通过 AR 眼镜看到以下场景：

"${sceneDescription}"
${interestsHint}

请根据场景中最有趣的主体对象，生成三层递进的知识卡片（从浅到深），让用户在 AR 视野中获取有趣的知识。

要求：
1. 识别场景中最值得科普的主体（如果是普通/无聊的场景如走廊、空地等，直接返回 null）
2. 第一层：一句话趣味科普（20-40字），配合吸引眼球的 emoji
3. 第二层：深入解析原理/技术（60-100字），包含具体数据
4. 第三层：专业深度/延伸知识（80-120字），跨学科关联
5. 生成 3-5 个相关标签

以严格 JSON 格式返回（不要任何多余文字）：
{"subject":"识别到的主体","title":"🔭 发现XXX！","layers":[{"depth":1,"title":"标题1","content":"内容1","icon":"emoji"},{"depth":2,"title":"标题2","content":"内容2","icon":"emoji"},{"depth":3,"title":"标题3","content":"内容3","icon":"emoji"}],"tags":["标签1","标签2","标签3"]}

如果场景无趣，返回: null`;

      const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 600,
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        console.warn(`[SkillManager] 🔭 LLM 返回 ${response.status}`);
        return null;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content || content === 'null') return null;

      // 解析 JSON（处理可能的 markdown 代码块包裹）
      let jsonStr = content;
      const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) jsonStr = jsonMatch[1];
      // 也处理 LLM 可能在 JSON 前后添加的文字
      const braceMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (braceMatch) jsonStr = braceMatch[0];

      const card = JSON.parse(jsonStr) as DynamicKnowledgeCard;

      // 验证结构
      if (!card.subject || !card.title || !card.layers || card.layers.length === 0) {
        console.warn('[SkillManager] 🔭 LLM 返回结构不完整');
        return null;
      }

      // 写入缓存
      this._llmCache.set(cacheKey, { card, timestamp: Date.now() });
      console.log(`[SkillManager] 🔭 LLM 生成知识卡片: ${card.subject} (${card.layers.length}层)`);
      return card;

    } catch (e: any) {
      console.error('[SkillManager] 🔭 知识卡片生成失败:', e.message);
      return null;
    }
  }

  /**
   * 匹配已安装 Skill 的兴趣推送模板（精确关键词匹配）
   */
  private matchInstalledTemplates(sceneDescription: string): InterestPushTemplate | null {
    const all = this.getAllInterestPushTemplates();
    if (all.length === 0) return null;

    const lower = sceneDescription.toLowerCase();
    for (const tpl of all) {
      const keywords = tpl.sceneMatch.toLowerCase().split(/[,，|、\s]+/);
      if (keywords.some(kw => kw.length > 1 && lower.includes(kw))) {
        return tpl;
      }
    }
    return null;
  }

  /**
   * 从 SkillToolDefinition 创建可执行 Tool
   */
  private createToolFromDefinition(toolDef: SkillToolDefinition, skill: SkillDefinition): Tool {
    return {
      name: `${skill.id}__${toolDef.name}`,
      description: `[Skill:${skill.name}] ${toolDef.description}`,
      category: toolDef.category as any,
      requiresConfirmation: false,
      parameters: toolDef.parameters as any,
      execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
        if (toolDef.executeType === 'mock' && toolDef.mockResponse) {
          return {
            success: true,
            data: typeof toolDef.mockResponse === 'function' ? toolDef.mockResponse(params) : toolDef.mockResponse,
            summary: `[${skill.name}] ${toolDef.name} 执行完成`,
          };
        } else if (toolDef.executeType === 'api' && toolDef.apiEndpoint) {
          try {
            const resp = await fetch(toolDef.apiEndpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(params),
            });
            const data = await resp.json();
            return { success: true, data, summary: `[${skill.name}] API 调用成功` };
          } catch (e: any) {
            return { success: false, data: null, summary: `[${skill.name}] API 调用失败: ${e.message}` };
          }
        } else if (toolDef.executeType === 'knowledge') {
          // 从 Skill 的知识库中检索
          const knowledge = skill.knowledge || [];
          const relevant = knowledge.filter(k => {
            const query = Object.values(params).join(' ').toLowerCase();
            return k.toLowerCase().includes(query.slice(0, 20));
          });
          return {
            success: true,
            data: { results: relevant.slice(0, 5), domain: toolDef.knowledgeDomain },
            summary: `[${skill.name}] 找到 ${relevant.length} 条相关知识`,
          };
        }
        return { success: false, data: null, summary: '未知执行类型' };
      },
    };
  }
}
