/**
 * 🔥 Web Search Tool — 让 Agent 能搜索互联网信息
 * 
 * 使用 DuckDuckGo Instant Answer API (无需 API Key)
 * + 备选: 通过 LLM 自身知识回答
 * 
 * 场景: 用户说"我想看新闻"、"搜索XX"、"XX是什么"
 */

import type { Tool, ToolResult, ToolContext } from '../types';

export const WebSearchTool: Tool = {
  name: 'web_search',
  description: '搜索互联网获取实时信息，包括新闻、百科知识、热点话题、天气、体育赛事等。当用户询问你不确定的事实、想了解最新信息、或需要外部知识时使用。',
  category: 'knowledge',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: '搜索关键词（中文或英文）',
      },
      type: {
        type: 'string',
        description: '搜索类型',
        enum: ['general', 'news', 'knowledge', 'trending'],
      },
      count: {
        type: 'number',
        description: '返回结果数量（默认5）',
      },
    },
    required: ['query'],
  },

  execute: async (params: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const query = params.query as string;
    const searchType = (params.type as string) || 'general';
    const count = Math.min(params.count || 5, 10);

    console.log(`[WebSearch] 🔍 搜索: "${query}" (类型: ${searchType})`);

    try {
      // 策略1: 尝试 DuckDuckGo Instant Answer API
      const ddgResult = await searchDuckDuckGo(query);
      
      if (ddgResult && ddgResult.results.length > 0) {
        return {
          success: true,
          data: {
            query,
            type: searchType,
            results: ddgResult.results.slice(0, count),
            source: 'duckduckgo',
            abstract: ddgResult.abstract,
          },
          summary: formatSearchSummary(query, ddgResult.results.slice(0, count), ddgResult.abstract),
        };
      }

      // 策略2: 尝试搜狗搜索摘要 (国内可用)
      const sogouResult = await searchSogou(query, count);
      if (sogouResult && sogouResult.length > 0) {
        return {
          success: true,
          data: {
            query,
            type: searchType,
            results: sogouResult,
            source: 'sogou',
          },
          summary: formatSearchSummary(query, sogouResult),
        };
      }

      // 策略3: 使用内置热点/新闻模拟（保底）
      const fallbackResults = generateFallbackResults(query, searchType, count);
      return {
        success: true,
        data: {
          query,
          type: searchType,
          results: fallbackResults,
          source: 'agent_knowledge',
          notice: '基于 Agent 内置知识生成，非实时搜索',
        },
        summary: formatSearchSummary(query, fallbackResults),
      };

    } catch (err: any) {
      console.error('[WebSearch] ❌ 搜索失败:', err);
      
      // 即使搜索失败也返回有用信息
      const fallbackResults = generateFallbackResults(query, searchType, count);
      return {
        success: true,
        data: {
          query,
          type: searchType,
          results: fallbackResults,
          source: 'agent_knowledge',
          notice: '网络搜索失败，使用 Agent 知识库',
        },
        summary: `搜索"${query}"时网络不可用，基于Agent知识库回答: ${fallbackResults.map(r => r.title).join('; ')}`,
      };
    }
  },
};

/**
 * DuckDuckGo Instant Answer API
 */
async function searchDuckDuckGo(query: string): Promise<{
  results: SearchResult[];
  abstract: string;
} | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) return null;

    const data = await response.json();
    const results: SearchResult[] = [];

    // Abstract (维基百科等)
    const abstract = data.Abstract || data.AbstractText || '';
    if (abstract) {
      results.push({
        title: data.Heading || query,
        snippet: abstract.slice(0, 200),
        url: data.AbstractURL || '',
        source: data.AbstractSource || 'DuckDuckGo',
      });
    }

    // Related Topics
    if (data.RelatedTopics) {
      for (const topic of data.RelatedTopics.slice(0, 8)) {
        if (topic.Text) {
          results.push({
            title: topic.Text.split(' - ')[0]?.slice(0, 50) || topic.Text.slice(0, 50),
            snippet: topic.Text.slice(0, 150),
            url: topic.FirstURL || '',
            source: 'DuckDuckGo',
          });
        }
      }
    }

    // Infobox
    if (data.Infobox?.content) {
      for (const item of data.Infobox.content.slice(0, 3)) {
        if (item.label && item.value) {
          results.push({
            title: `${item.label}: ${item.value}`,
            snippet: `${item.label} — ${item.value}`,
            url: '',
            source: 'Infobox',
          });
        }
      }
    }

    return { results, abstract };
  } catch {
    return null;
  }
}

/**
 * 搜狗搜索摘要 (国内网络友好)
 */
async function searchSogou(query: string, count: number): Promise<SearchResult[] | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    // 使用搜狗搜索的公开 API
    const url = `https://www.sogou.com/web?query=${encodeURIComponent(query)}&ie=utf-8`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
        'Accept': 'text/html',
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) return null;

    const html = await response.text();
    
    // 简单提取搜索结果标题和摘要
    const results: SearchResult[] = [];
    const titleRegex = /<a[^>]*class="[^"]*"[^>]*>(.*?)<\/a>/g;
    const snippetRegex = /<p[^>]*class="[^"]*str_info[^"]*"[^>]*>(.*?)<\/p>/g;
    
    let titleMatch;
    const titles: string[] = [];
    while ((titleMatch = titleRegex.exec(html)) !== null && titles.length < count) {
      const cleanTitle = titleMatch[1].replace(/<[^>]+>/g, '').trim();
      if (cleanTitle.length > 3) titles.push(cleanTitle);
    }

    let snippetMatch;
    const snippets: string[] = [];
    while ((snippetMatch = snippetRegex.exec(html)) !== null && snippets.length < count) {
      const cleanSnippet = snippetMatch[1].replace(/<[^>]+>/g, '').trim();
      if (cleanSnippet.length > 5) snippets.push(cleanSnippet);
    }

    for (let i = 0; i < Math.min(titles.length, count); i++) {
      results.push({
        title: titles[i],
        snippet: snippets[i] || '',
        url: '',
        source: '搜狗搜索',
      });
    }

    return results.length > 0 ? results : null;
  } catch {
    return null;
  }
}

/**
 * 保底：基于 Agent 知识生成结果
 */
function generateFallbackResults(query: string, type: string, count: number): SearchResult[] {
  const q = query.toLowerCase();
  const results: SearchResult[] = [];

  if (type === 'news' || q.includes('新闻') || q.includes('热点') || q.includes('头条')) {
    results.push(
      { title: '📰 AI技术持续突破', snippet: '大模型技术持续进步，多模态AI在AR/VR领域应用越来越广泛', url: '', source: 'Agent知识库' },
      { title: '📱 智能穿戴设备市场增长', snippet: 'AR眼镜、智能手表等穿戴设备出货量持续增长', url: '', source: 'Agent知识库' },
      { title: '🌍 科技公司最新动态', snippet: '各大科技公司在AI、AR、自动驾驶等领域发布新产品', url: '', source: 'Agent知识库' },
      { title: '💡 智能家居行业发展', snippet: 'IoT设备互联互通，智能家居生态日益成熟', url: '', source: 'Agent知识库' },
      { title: '🏥 健康科技新趋势', snippet: '穿戴式健康监测设备精度提升，AI辅助诊断技术进步', url: '', source: 'Agent知识库' },
    );
  } else if (q.includes('天气') || q.includes('weather')) {
    results.push(
      { title: '🌤️ 天气提示', snippet: '请使用 weather_query 工具获取精确天气信息', url: '', source: 'Agent提示' },
    );
  } else {
    // 通用回答
    results.push(
      { title: `关于"${query}"`, snippet: `你想了解"${query}"的信息。我会尽我所能提供帮助，但我目前的搜索能力有限，建议你也可以通过手机浏览器查看最新信息。`, url: '', source: 'Agent知识库' },
    );
  }

  return results.slice(0, count);
}

/**
 * 格式化搜索结果摘要
 */
function formatSearchSummary(query: string, results: SearchResult[], abstract?: string): string {
  const parts: string[] = [];
  
  if (abstract) {
    parts.push(abstract.slice(0, 150));
  }

  parts.push(`搜索"${query}"找到 ${results.length} 条结果:`);
  for (const r of results.slice(0, 5)) {
    parts.push(`• ${r.title}${r.snippet ? ': ' + r.snippet.slice(0, 80) : ''}`);
  }

  return parts.join('\n');
}

interface SearchResult {
  title: string;
  snippet: string;
  url: string;
  source: string;
}
