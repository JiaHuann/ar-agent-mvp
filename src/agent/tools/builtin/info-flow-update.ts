/**
 * 信息流模型更新 Tool (InfoFlow Update)
 * 
 * 🔥 核心特性：每次 Agent 推理/交互后自动调用
 * 让大模型自主推断哪些信息流维度需要更新，使系统更人性化、更懂用户
 * 
 * 信息流模型五大维度：
 * 1. 当前信息 - 活动、注意力、情绪
 * 2. 未来信息 - 日程、待办、意图
 * 3. 过去信息 - 偏好、知识图谱
 * 4. 习惯信息 - 日常节奏、社交模式、消费偏好
 * 5. 生理信息 - 健康档案
 */

import type { Tool, ToolContext, ToolResult } from '../types';

export const InfoFlowUpdateTool: Tool = {
  name: 'info_flow_update',
  description: `分析当前对话/交互上下文，推断并更新用户的信息流模型。每次与用户交互后应调用此工具，自动判断需要更新哪些维度。

可更新的维度：
- current_activity: 用户当前活动（如"在打游戏"、"在做饭"、"在工作"）
- emotion: 用户情绪状态（happy/sad/stressed/relaxed/curious/neutral/excited/angry）
- intent: 用户推断意图（如"想要放松"、"准备出门"）
- social: 社交信息（提到的联系人、关系）
- preference: 用户偏好（喜好、习惯、品牌偏好等）
- health: 健康相关（运动偏好、饮食、睡眠等）
- knowledge: 知识图谱（用户提到的事实、地点、事件等）
- consumption: 消费偏好（品类兴趣、价格敏感度等）
- lifestyle: 生活方式标签

可以一次更新多个维度。只更新从对话中能推断出来的内容，不要凭空捏造。`,
  category: 'system',
  parameters: {
    type: 'object',
    properties: {
      updates: {
        type: 'array',
        description: '需要更新的信息流维度列表，每项包含 dimension(维度名) 和 value(更新值)',
        items: { type: 'string' },
      },
      reasoning: {
        type: 'string',
        description: '简要说明为什么要更新这些维度（基于什么对话/交互上下文）',
      },
    },
    required: ['updates', 'reasoning'],
  },

  async execute(params: Record<string, any>, context: ToolContext): Promise<ToolResult> {
    const { updates, reasoning } = params;
    const userInfoService = context.userInfoService;
    const memorySystem = context.memorySystem;

    if (!updates || !Array.isArray(updates) || updates.length === 0) {
      return {
        success: false,
        data: null,
        summary: '未提供需要更新的维度',
      };
    }

    const results: string[] = [];
    const sideEffects: any[] = [];

    for (const update of updates) {
      // 支持两种格式：字符串 "dimension:value" 或对象 {dimension, value}
      let dimension: string;
      let value: string;

      if (typeof update === 'string') {
        const [dim, ...rest] = update.split(':');
        dimension = dim.trim();
        value = rest.join(':').trim();
      } else if (typeof update === 'object' && update.dimension) {
        dimension = update.dimension;
        value = update.value || '';
      } else {
        continue;
      }

      if (!dimension || !value) continue;

      try {
        switch (dimension) {
          case 'current_activity': {
            userInfoService.updateCurrentActivityManual(value);
            results.push(`活动 → ${value}`);
            sideEffects.push({
              type: 'user_activity_update',
              payload: { description: value },
            });
            break;
          }

          case 'emotion': {
            const validEmotions = ['happy', 'sad', 'stressed', 'relaxed', 'curious', 'neutral', 'excited', 'angry'];
            const emotion = validEmotions.includes(value) ? value : 'neutral';
            // 通过记忆系统记录情绪变化
            memorySystem.remember('event', `emotion_${Date.now()}`, {
              emotion,
              reasoning,
              timestamp: Date.now(),
            }, 0.7);
            results.push(`情绪 → ${emotion}`);
            break;
          }

          case 'intent': {
            userInfoService.updateInferredIntent(value);
            results.push(`意图 → ${value}`);
            sideEffects.push({
              type: 'user_intent_update',
              payload: { intent: value },
            });
            break;
          }

          case 'social': {
            // 格式: "name:relation" 如 "小明:同事"
            const [contactName, relation] = value.split(':').map(s => s.trim());
            if (contactName) {
              userInfoService.mentionContact(contactName, relation || '');
              results.push(`社交 → 记录联系人 ${contactName}`);
            }
            break;
          }

          case 'preference': {
            // 存入记忆系统
            memorySystem.remember('preference', `pref_${Date.now()}`, {
              preference: value,
              reasoning,
              timestamp: Date.now(),
            }, 0.8);
            memorySystem.addKnowledge({
              entityType: 'person',
              entityId: `user_preference`,
              relation: value,
              weight: 1,
              lastInteraction: Date.now(),
            });
            results.push(`偏好 → ${value}`);
            break;
          }

          case 'health': {
            // 更新健康档案的生活方式标签或备注
            const currentProfile = userInfoService.getHealthProfile();
            const notes = currentProfile.medicalNotes || [];
            if (!notes.includes(value)) {
              notes.push(value);
              userInfoService.updateHealthProfile({ medicalNotes: notes.slice(-10) });
            }
            results.push(`健康 → ${value}`);
            break;
          }

          case 'knowledge': {
            // 更新知识图谱
            memorySystem.addKnowledge({
              entityType: 'fact',
              entityId: `fact_${Date.now()}`,
              relation: value,
              weight: 1,
              lastInteraction: Date.now(),
            });
            memorySystem.remember('knowledge', `knowledge_${Date.now()}`, {
              fact: value,
              reasoning,
              timestamp: Date.now(),
            }, 0.75);
            results.push(`知识 → ${value}`);
            break;
          }

          case 'consumption': {
            // 消费偏好
            userInfoService.addCategoryInterest(value);
            results.push(`消费兴趣 → ${value}`);
            break;
          }

          case 'lifestyle': {
            // 生活方式标签
            const hp = userInfoService.getHealthProfile();
            const tags = hp.lifestyleTags || [];
            if (!tags.includes(value)) {
              tags.push(value);
              userInfoService.updateHealthProfile({ lifestyleTags: tags.slice(-15) });
            }
            results.push(`生活方式 → ${value}`);
            break;
          }

          default:
            results.push(`未知维度 ${dimension}，已跳过`);
        }
      } catch (e) {
        results.push(`${dimension} 更新失败: ${(e as Error).message}`);
      }
    }

    // 记录本次信息流更新到记忆
    memorySystem.remember('event', `infoflow_update_${Date.now()}`, {
      updates: results,
      reasoning,
      timestamp: Date.now(),
    }, 0.6);

    return {
      success: true,
      data: { updatedDimensions: results, reasoning },
      summary: `信息流模型已更新 ${results.length} 个维度: ${results.join('; ')}`,
      sideEffect: sideEffects.length > 0 ? sideEffects[0] : undefined,
    };
  },
};
