/**
 * 🔥 EventBus - 事件总线
 * 
 * 解耦 Agent ↔ Store 的直接依赖。
 * Agent 和 Store 都通过事件总线通信，而非互相 import。
 * 
 * 核心事件:
 * - agent:push          → Agent 主动推送通知
 * - agent:side-panel    → Agent 弹出侧边面板
 * - agent:dock-control  → Agent 控制 Dock
 * - agent:mode-switch   → Agent 模式切换
 * - agent:ai-update     → AI 回调触发面板刷新
 * - agent:react-step    → ReAct 推理步骤更新
 * - store:mode-query    → Store 向 Agent 提供当前模式
 * - store:capture-frame → Store 注册截图回调
 */

type EventHandler = (...args: any[]) => void;

class EventBusClass {
  private handlers: Map<string, Set<EventHandler>> = new Map();

  /**
   * 监听事件
   */
  on(event: string, handler: EventHandler): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);

    // 返回取消监听函数
    return () => {
      this.handlers.get(event)?.delete(handler);
    };
  }

  /**
   * 仅监听一次
   */
  once(event: string, handler: EventHandler): () => void {
    const wrapper: EventHandler = (...args) => {
      handler(...args);
      this.handlers.get(event)?.delete(wrapper);
    };
    return this.on(event, wrapper);
  }

  /**
   * 触发事件
   */
  emit(event: string, ...args: any[]): void {
    const handlers = this.handlers.get(event);
    if (!handlers || handlers.size === 0) return;

    for (const handler of handlers) {
      try {
        handler(...args);
      } catch (e) {
        console.error(`[EventBus] 事件处理异常 [${event}]:`, e);
      }
    }
  }

  /**
   * 移除事件的所有监听
   */
  off(event: string): void {
    this.handlers.delete(event);
  }

  /**
   * 清除所有事件监听
   */
  clear(): void {
    this.handlers.clear();
  }

  /**
   * 调试：获取所有注册的事件名及其监听数量
   */
  getRegisteredEvents(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [event, handlers] of this.handlers) {
      result[event] = handlers.size;
    }
    return result;
  }
}

// 全局单例
export const EventBus = new EventBusClass();

// 🔥 事件名常量（类型安全）
export const EVENTS = {
  // Agent → Store
  AGENT_PUSH: 'agent:push',
  AGENT_SIDE_PANEL: 'agent:side-panel',
  AGENT_DOCK_CONTROL: 'agent:dock-control',
  AGENT_MODE_SWITCH: 'agent:mode-switch',
  AGENT_AI_UPDATE: 'agent:ai-update',
  AGENT_REACT_STEP: 'agent:react-step',

  // Store → Agent
  STORE_MODE_QUERY: 'store:mode-query',
  STORE_CAPTURE_FRAME: 'store:capture-frame',

  // System
  TIMER_FIRE: 'system:timer-fire',
} as const;
