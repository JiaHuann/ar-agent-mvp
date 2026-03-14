/**
 * 🌐 Translation Tool — 翻译
 * 
 * 使用 LLM 自身能力进行翻译（无需外部 API）
 * Agent 在 ReAct 中调用此 Tool，将文本交给自己翻译
 * 
 * 场景: "翻译XX"、"这句英文什么意思"、"用日语怎么说"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const TranslationTool: Tool = {
  name: 'translation',
  description: '翻译文本，支持中英日韩法德西等语言互译。自动检测源语言。',
  category: 'knowledge',
  parameters: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: '要翻译的文本',
      },
      target_language: {
        type: 'string',
        description: '目标语言',
        enum: ['zh', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'auto'],
      },
    },
    required: ['text'],
  },

  execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const text = params.text as string;
    const targetLang = (params.target_language as string) || 'auto';

    console.log(`[Translation] 🌐 翻译: "${text.slice(0, 50)}" → ${targetLang}`);

    // 检测源语言
    const sourceLang = detectLanguage(text);
    
    // 自动选择目标语言
    const actualTarget = targetLang === 'auto' 
      ? (sourceLang === 'zh' ? 'en' : 'zh')
      : targetLang;

    const langNames: Record<string, string> = {
      zh: '中文', en: '英文', ja: '日文', ko: '韩文',
      fr: '法文', de: '德文', es: '西班牙文',
    };

    // 翻译结果会由 LLM 在 ReAct 链的后续步骤中生成
    // 这个 Tool 主要是告诉 LLM "你现在的任务是翻译"
    return {
      success: true,
      data: {
        originalText: text,
        sourceLanguage: sourceLang,
        targetLanguage: actualTarget,
        instruction: `请将以下文本从${langNames[sourceLang] || sourceLang}翻译为${langNames[actualTarget] || actualTarget}: "${text}"`,
      },
      summary: `请将"${text.slice(0, 50)}${text.length > 50 ? '...' : ''}"从${langNames[sourceLang] || sourceLang}翻译为${langNames[actualTarget] || actualTarget}`,
    };
  },
};

/**
 * 简单语言检测
 */
function detectLanguage(text: string): string {
  // 中文字符
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  // 日文假名
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(text)) return 'ja';
  // 韩文
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  // 默认英文
  return 'en';
}
