import type { ToolDefinition, ToolResult, ToolContext } from '../types';

export const SidePanelShowTool: ToolDefinition = {
  name: 'side_panel_show',
  description: '在用户视野左/右侧弹出透视面板卡片，展示额外信息、建议、设备详情、日程摘要等。面板以3D透视效果从侧边滑入。',
  parameters: {
    type: 'object',
    properties: {
      side: { type: 'string', enum: ['left', 'right'], description: '左/右侧' },
      title: { type: 'string', description: '面板标题(≤10字)' },
      icon: { type: 'string', description: '面板图标emoji' },
      content_type: { type: 'string', enum: ['info_card','device_detail','schedule','memory','suggestion','custom'], description: '内容类型' },
      primary_text: { type: 'string', description: '主要内容文本' },
      secondary_text: { type: 'string', description: '次要说明文本' },
      items: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'string' }, icon: { type: 'string' }, highlight: { type: 'boolean' } }, required: ['label','value'] }, description: '键值对数据列表' },
      tags: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, color: { type: 'string' } }, required: ['text','color'] }, description: '标签列表' },
      progress: { type: 'number', description: '进度条(0-100)' },
      auto_close_seconds: { type: 'number', description: '自动关闭秒数(0=不自动关闭)' },
    },
    required: ['side', 'title', 'icon', 'content_type', 'primary_text'],
  },

  execute: async (args: Record<string, any>, _context: ToolContext): Promise<ToolResult> => {
    const panelId = `sp_${args.side}_${Date.now()}`;
    const payload = {
      type: 'side_panel' as const,
      panelId,
      side: args.side as 'left' | 'right',
      contentType: args.content_type || 'info_card',
      title: args.title,
      icon: args.icon || '📋',
      content: {
        primary: args.primary_text,
        secondary: args.secondary_text,
        items: args.items,
        tags: args.tags,
        progress: args.progress,
        actions: [],
      },
      expandable: !!((args.items && args.items.length > 0) || args.secondary_text || (args.tags && args.tags.length > 0)),
      autoCloseMs: (args.auto_close_seconds || 0) * 1000,
    };

    return {
      success: true,
      data: { panelId, side: args.side, title: args.title },
      summary: `已在${args.side === 'left' ? '左' : '右'}侧弹出面板「${args.title}」`,
      sideEffect: { type: 'side_panel', payload },
    };
  },
};
