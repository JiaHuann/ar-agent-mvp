/**
 * 📚 Knowledge QA Tool — 百科知识问答
 * 
 * 使用维基百科 API 获取知识摘要
 * 
 * 场景: "XX是什么"、"告诉我关于XX的知识"、"解释一下XX"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const KnowledgeQATool: Tool = {
  name: 'knowledge_qa',
  description: '查询百科知识、概念解释、人物介绍、专业术语等。使用维基百科等知识库获取准确信息。',
  category: 'knowledge',
  parameters: {
    type: 'object',
    properties: {
      topic: {
        type: 'string',
        description: '要查询的主题/概念/名词',
      },
      language: {
        type: 'string',
        description: '语言偏好',
        enum: ['zh', 'en'],
      },
    },
    required: ['topic'],
  },

  execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const topic = params.topic as string;
    const language = (params.language as string) || 'zh';

    console.log(`[KnowledgeQA] 📚 查询知识: "${topic}" (${language})`);

    try {
      // 先查中文维基，失败再查英文维基
      let result = await searchWikipedia(topic, language);
      
      if (!result && language === 'zh') {
        result = await searchWikipedia(topic, 'en');
      }

      if (result) {
        return {
          success: true,
          data: {
            topic,
            title: result.title,
            summary: result.summary,
            url: result.url,
            categories: result.categories,
          },
          summary: `📚 ${result.title}\n${result.summary}`,
        };
      }

      // 保底
      return {
        success: true,
        data: {
          topic,
          notice: '未在百科中找到精确匹配',
        },
        summary: `未找到"${topic}"的百科资料。这可能是一个较新或较专业的话题，建议使用 web_search 工具搜索更多信息。`,
      };
    } catch (err: any) {
      console.error('[KnowledgeQA] ❌ 查询失败:', err);
      return {
        success: false,
        data: { topic, error: err.message },
        summary: `查询"${topic}"知识时出错: ${err.message}`,
      };
    }
  },
};

/**
 * 维基百科 API 搜索
 */
async function searchWikipedia(
  query: string,
  lang: string
): Promise<WikiResult | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const domain = lang === 'zh' ? 'zh.wikipedia.org' : 'en.wikipedia.org';
    
    // Step 1: 搜索最匹配的页面
    const searchUrl = `https://${domain}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`;
    const searchResp = await fetch(searchUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!searchResp.ok) return null;
    const searchData = await searchResp.json();
    
    const firstResult = searchData.query?.search?.[0];
    if (!firstResult) return null;

    const pageTitle = firstResult.title;

    // Step 2: 获取页面摘要
    const controller2 = new AbortController();
    const timeoutId2 = setTimeout(() => controller2.abort(), 8000);

    const summaryUrl = `https://${domain}/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`;
    const summaryResp = await fetch(summaryUrl, { signal: controller2.signal });
    clearTimeout(timeoutId2);

    if (!summaryResp.ok) return null;
    const summaryData = await summaryResp.json();

    return {
      title: summaryData.title || pageTitle,
      summary: (summaryData.extract || firstResult.snippet?.replace(/<[^>]+>/g, '') || '').slice(0, 500),
      url: summaryData.content_urls?.desktop?.page || `https://${domain}/wiki/${encodeURIComponent(pageTitle)}`,
      categories: [],
    };
  } catch (err) {
    console.error('[KnowledgeQA] Wikipedia API 失败:', err);
    return null;
  }
}

interface WikiResult {
  title: string;
  summary: string;
  url: string;
  categories: string[];
}
