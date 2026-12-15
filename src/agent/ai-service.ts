/**
 * AI 服务模块
 * 
 * 接入 DashScope OpenAI 兼容 API
 * 让 Agent 的决策由真实 LLM 驱动
 * 
 * 🔥 普通文本 API 和视觉 API 独立配置，均从 api-config 读取
 */

import { getTextApiConfig, getVisionApiConfig, hasApiKey } from './api-config';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface AIResponse {
  content: string;
  success: boolean;
  error?: string;
}

/**
 * 调用 LLM 的通用方法（使用文本 API 配置）
 */
async function callLLM(messages: ChatMessage[]): Promise<AIResponse> {
  const cfg = getTextApiConfig();
  if (!hasApiKey(cfg.apiKey)) {
    return { content: '', success: false, error: '请先在设置中填写文本 API Token' };
  }
  try {
    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        max_tokens: cfg.maxTokens,
        temperature: cfg.temperature,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[AI Service] API error:', response.status, errorText);
      return { content: '', success: false, error: `API ${response.status}: ${errorText}` };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    return { content, success: true };
  } catch (err) {
    console.error('[AI Service] Network error:', err);
    return { content: '', success: false, error: String(err) };
  }
}

// ============================================================
// 设备建议 AI
// ============================================================

export interface AIDeviceSuggestion {
  text: string;
  icon: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * 根据设备状态 + 用户上下文，让 AI 生成智能建议
 * 
 * 🔥 改进: 注入用户上下文，让建议更个性化
 */
export async function generateDeviceSuggestionsAI(
  deviceType: string,
  deviceName: string,
  metrics: Record<string, string | number | boolean>,
  alerts: Array<{ level: string; message: string }>,
  userContextDesc?: string
): Promise<AIDeviceSuggestion[]> {
  const systemPrompt = `你是一个上下文感知的 AR 智能助手 Agent。用户通过 AR 眼镜/手机看到了一个设备，你需要结合设备实时状态和用户当前上下文，给出个性化、主动式的操作建议。

规则：
1. 每条建议不超过 30 字
2. 最多给出 3 条建议
3. 优先提醒异常/告警
4. 建议要具体可操作，结合用户上下文（日程、习惯、偏好）
5. 如果用户有相关待办，主动提醒
6. 根据时间段给出合理建议（如晚上建议调低空调温度）
7. 用一个 emoji 图标表示每条建议的类别
8. 返回 JSON 数组格式：[{"text": "建议内容", "icon": "emoji", "priority": "high|medium|low"}]
9. 只返回 JSON，不要任何解释文字`;

  let userPrompt = `设备类型: ${deviceType}
设备名称: ${deviceName}
实时数据: ${JSON.stringify(metrics)}
当前告警: ${alerts.length > 0 ? JSON.stringify(alerts) : '无'}`;

  if (userContextDesc) {
    userPrompt += `\n\n用户上下文:\n${userContextDesc}`;
  }

  userPrompt += '\n\n请基于设备数据和用户上下文生成个性化建议。';

  const result = await callLLM([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);

  if (!result.success) {
    console.warn('[AI] 设备建议生成失败，使用回退逻辑:', result.error);
    return [];
  }

  try {
    // 从返回内容中提取 JSON
    const jsonStr = extractJSON(result.content);
    const suggestions = JSON.parse(jsonStr) as AIDeviceSuggestion[];
    return suggestions.slice(0, 3);
  } catch (e) {
    console.warn('[AI] 解析设备建议失败:', result.content);
    return [];
  }
}

// ============================================================
// 空间留言 AI 分析
// ============================================================

export interface AISpatialSummary {
  /** 这个地方的氛围总结 */
  atmosphere: string;
  /** 推荐阅读的留言 ID */
  recommendedIds: string[];
  /** AI 一句话点评 */
  comment: string;
}

/**
 * 对某个锚点的留言进行 AI 分析和总结
 */
export async function analyzeSpatialMessagesAI(
  anchorName: string,
  messages: Array<{
    id: string;
    content: string;
    author: string;
    likes: number;
    emotion: string;
    createdAt: number;
  }>
): Promise<AISpatialSummary | null> {
  if (messages.length === 0) return null;

  const systemPrompt = `你是一个空间留言 AR 助手。用户通过手机/AR眼镜看到了一个地点的留言墙。你需要分析这些留言，给出氛围总结和推荐。

规则：
1. "atmosphere" 用一句话描述这个地方的氛围/情感（不超过 20 字）
2. "recommendedIds" 挑选 1-3 条最值得阅读的留言 ID
3. "comment" 用一句话幽默或温暖地点评这个地方（不超过 30 字）
4. 返回 JSON 格式：{"atmosphere": "...", "recommendedIds": ["id1"], "comment": "..."}
5. 只返回 JSON，不要任何解释文字`;

  const messagesText = messages.map((m) =>
    `[${m.id}] "${m.content}" —${m.author} (❤️${m.likes}, ${m.emotion})`
  ).join('\n');

  const userPrompt = `地点: ${anchorName}
留言列表:
${messagesText}

请分析这些留言。`;

  const result = await callLLM([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);

  if (!result.success) {
    console.warn('[AI] 空间留言分析失败:', result.error);
    return null;
  }

  try {
    const jsonStr = extractJSON(result.content);
    return JSON.parse(jsonStr) as AISpatialSummary;
  } catch (e) {
    console.warn('[AI] 解析空间留言分析失败:', result.content);
    return null;
  }
}

// ============================================================
// Agent reasoning - 对整体场景做推理
// ============================================================

/**
 * Agent 场景推理：基于完整上下文（设备+物理+用户信息）生成推理
 * 
 * 🔥 改进: 接收多信号融合的场景描述
 */
export async function agentReasoning(
  sceneDescription: string
): Promise<string> {
  const systemPrompt = `你是一个上下文感知的 AR 空间智能 Agent。你能同时感知：
1. 物理环境（设备状态、位置、时间、电量、运动状态）
2. 用户信息（当前活动、日程、待办、情绪、偏好、习惯）

基于这些多维信号，用一句话（不超过 50 字）给出你的综合判断和主动建议。
- 如果用户有紧急事项，优先提醒
- 如果设备有异常，结合用户当前状态给出建议
- 如果用户似乎空闲，可以给一个贴心提示
只返回一句话，不要其他内容。`;

  const result = await callLLM([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: sceneDescription },
  ]);

  if (!result.success) {
    return '';
  }

  return result.content.trim();
}

// ============================================================
// 🔥 视觉模型 - 环境视觉理解 (独立视觉 API 配置)
// ============================================================

export interface VisionAnalysisResult {
  /** 环境描述 */
  sceneDescription: string;
  /** 识别到的物体/标志 */
  objects: string[];
  /** 推断的地点类型 */
  locationType: string;
  /** 环境氛围 */
  atmosphere: string;
  /** 主动推送建议（结合用户上下文） */
  proactiveSuggestion: string;
  /** 记忆关键词（用于构建地理/环境记忆） */
  memoryKeywords: string[];
}

/**
 * 🔥 视觉模型分析：拍摄环境照片 + 信息流上下文 → 主动推送
 * 
 * 使用 qwen-vl-plus 多模态模型，输入：
 * 1. 摄像头截图 (base64)
 * 2. 物理上下文 (位置、时间、电量等)
 * 3. 用户上下文 (活动、日程、情绪等)
 * 
 * 输出：
 * - 环境描述 + 物体识别 + 地点推断
 * - 结合用户上下文的主动建议
 * - 记忆关键词（构建地理+环境记忆）
 */
export async function analyzeEnvironmentVision(
  imageBase64: string,
  physicalContextDesc: string,
  userContextDesc: string,
  memorySummary: string
): Promise<VisionAnalysisResult | null> {
  const vCfg = getVisionApiConfig();
  if (!hasApiKey(vCfg.apiKey)) return null;

  const systemPrompt = `你是一个 AR 空间智能 Agent 的视觉感知模块。你能通过摄像头"看到"用户当前的环境，同时掌握完整的用户上下文信息和历史记忆。

你的任务是：
1. 分析摄像头画面中的环境（场景、物体、标志、文字等）
2. 结合用户的物理上下文（位置、时间、运动状态）和用户上下文（活动、日程、情绪、偏好）
3. 生成**主动式、个性化**的推送建议（就像一个贴心的私人助理观察到周围环境后主动提醒你）
4. 提取记忆关键词，帮助构建地理+环境记忆

规则：
- sceneDescription: 用 1-2 句话描述你看到的环境（不超过 60 字）
- objects: 识别到的关键物体/标志/文字（数组，最多 5 个）
- locationType: 推断的地点类型（如 "办公室"、"咖啡店"、"街道"、"家中"、"商场"等）
- atmosphere: 环境氛围一个词（如 "安静"、"繁忙"、"温馨"、"专业"）
- proactiveSuggestion: 结合用户上下文的**主动建议**（不超过 50 字，要有用、贴心、有洞察力）
  - 如果看到附近有餐厅且接近午饭时间 → 建议吃饭
  - 如果在办公区且用户有紧急待办 → 提醒待办
  - 如果户外天气不好 → 提醒带伞/注意安全
  - 如果看到特殊物体/场景 → 关联用户兴趣或记忆
- memoryKeywords: 值得记忆的关键词（如地点名称、特征物等，最多 3 个）

返回 JSON 格式：
{
  "sceneDescription": "...",
  "objects": ["...", "..."],
  "locationType": "...",
  "atmosphere": "...",
  "proactiveSuggestion": "...",
  "memoryKeywords": ["...", "..."]
}
只返回 JSON，不要任何解释文字。`;

  const userPrompt = `[物理上下文]
${physicalContextDesc}

[用户上下文]
${userContextDesc}

[历史记忆]
${memorySummary || '暂无历史记忆'}

请分析摄像头画面，结合上下文给出主动建议。`;

  try {
    const response = await fetch(`${vCfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${vCfg.apiKey}`,
      },
      body: JSON.stringify({
        model: vCfg.model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
              { type: 'text', text: userPrompt },
            ],
          },
        ],
        max_tokens: vCfg.maxTokens,
        temperature: vCfg.temperature,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[AI Vision] API error:', response.status, errorText);
      return null;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    const jsonStr = extractJSON(content);
    return JSON.parse(jsonStr) as VisionAnalysisResult;
  } catch (err) {
    console.error('[AI Vision] 视觉分析失败:', err);
    return null;
  }
}

// ============================================================
// 工具函数
// ============================================================

/**
 * 从可能包含 markdown 代码块的文本中提取 JSON
 */
function extractJSON(text: string): string {
  // 尝试直接解析
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return trimmed;
  }

  // 尝试从 markdown 代码块中提取
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  // 尝试找到第一个 JSON 结构
  const jsonMatch = trimmed.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
  if (jsonMatch) {
    return jsonMatch[1];
  }

  return trimmed;
}
