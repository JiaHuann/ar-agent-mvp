/**
 * API 配置管理模块
 * 
 * 集中管理所有 LLM API 配置，支持 localStorage 持久化。
 * 普通文本 API 和视觉 API 独立配置。
 * 
 * 默认使用 DashScope coding 端点 + qwen3.5-plus 模型
 */

const STORAGE_KEY = 'ar-agent-api-config';

/** 单个 API 端点配置 */
export interface ApiEndpointConfig {
  /** API 基础 URL */
  baseUrl: string;
  /** API Token/Key */
  apiKey: string;
  /** 模型名称 */
  model: string;
  /** 最大 token 数 */
  maxTokens: number;
  /** 温度 */
  temperature: number;
}

/** 完整 API 配置 */
export interface ApiConfig {
  /** 普通文本 API (Agent推理、设备建议、场景推理等) */
  text: ApiEndpointConfig;
  /** 视觉 API (环境视觉理解) */
  vision: ApiEndpointConfig;
}

/** 默认配置 — DashScope coding 端点 */
const DEFAULT_CONFIG: ApiConfig = {
  text: {
    baseUrl: 'https://coding.dashscope.aliyuncs.com/v1',
    apiKey: 'sk-sp-83f27affc0c84443ab41032dc0487a78',
    model: 'qwen3.5-plus',
    maxTokens: 1024,
    temperature: 0.3,
  },
  vision: {
    baseUrl: 'https://coding.dashscope.aliyuncs.com/v1',
    apiKey: 'sk-sp-83f27affc0c84443ab41032dc0487a78',
    model: 'qwen3.5-plus',
    maxTokens: 1024,
    temperature: 0.7,
  },
};

/** 当前运行时配置（内存缓存） */
let currentConfig: ApiConfig | null = null;

/**
 * 从 localStorage 加载配置，如无则用默认值
 */
function loadConfig(): ApiConfig {
  if (currentConfig) return currentConfig;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<ApiConfig>;
      // 合并默认值，防止字段缺失
      currentConfig = {
        text: { ...DEFAULT_CONFIG.text, ...parsed.text },
        vision: { ...DEFAULT_CONFIG.vision, ...parsed.vision },
      };
    } else {
      currentConfig = { ...DEFAULT_CONFIG, text: { ...DEFAULT_CONFIG.text }, vision: { ...DEFAULT_CONFIG.vision } };
    }
  } catch {
    currentConfig = { ...DEFAULT_CONFIG, text: { ...DEFAULT_CONFIG.text }, vision: { ...DEFAULT_CONFIG.vision } };
  }

  return currentConfig;
}

/**
 * 保存配置到 localStorage
 */
function saveConfig(config: ApiConfig): void {
  currentConfig = config;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('[ApiConfig] localStorage 写入失败:', e);
  }
}

// ============================================================
// 公共 API
// ============================================================

/** 获取当前完整配置 */
export function getApiConfig(): ApiConfig {
  return loadConfig();
}

/** 获取文本 API 配置 */
export function getTextApiConfig(): ApiEndpointConfig {
  return loadConfig().text;
}

/** 获取视觉 API 配置 */
export function getVisionApiConfig(): ApiEndpointConfig {
  return loadConfig().vision;
}

/** 更新文本 API 配置（部分更新） */
export function updateTextApiConfig(patch: Partial<ApiEndpointConfig>): void {
  const config = loadConfig();
  config.text = { ...config.text, ...patch };
  saveConfig(config);
  console.log('[ApiConfig] 文本 API 配置已更新:', config.text);
}

/** 更新视觉 API 配置（部分更新） */
export function updateVisionApiConfig(patch: Partial<ApiEndpointConfig>): void {
  const config = loadConfig();
  config.vision = { ...config.vision, ...patch };
  saveConfig(config);
  console.log('[ApiConfig] 视觉 API 配置已更新:', config.vision);
}

/** 重置为默认配置 */
export function resetApiConfig(): void {
  currentConfig = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
  console.log('[ApiConfig] 已重置为默认配置');
}

/** 获取默认配置（只读） */
export function getDefaultApiConfig(): ApiConfig {
  return {
    text: { ...DEFAULT_CONFIG.text },
    vision: { ...DEFAULT_CONFIG.vision },
  };
}
