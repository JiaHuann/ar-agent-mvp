/**
 * useSpatialHover - 基于设备传感器的空间悬停 Hook
 *
 * 原理：
 * 1. 面板弹出时，记录当前设备朝向作为"锚点朝向"
 * 2. 每帧读取当前朝向，计算与锚点的差值 (Δα, Δβ)
 * 3. 将差值转换为面板的 CSS transform 偏移
 * 4. 效果：用户转头时，面板好像"悬停在空间中"
 *
 * 传感器数据来源：
 * - Android: Capacitor Motion 插件 (orientation 事件)
 * - Fallback: Web DeviceOrientationEvent
 */

import { useEffect, useRef, useCallback } from 'react';
import { Motion } from '@capacitor/motion';

/** 设备朝向快照 */
export interface OrientationSnapshot {
  alpha: number; // 水平旋转 (0-360°, 指南针方向)
  beta: number;  // 前后倾斜 (-180~180°)
  gamma: number; // 左右倾斜 (-90~90°)
}

/** 面板的空间锚点 */
export interface SpatialAnchor {
  /** 锚点朝向（面板弹出时的设备朝向） */
  orientation: OrientationSnapshot;
  /** 锚点屏幕位置（面板弹出时的屏幕坐标，0-100%） */
  screenX: number;
  screenY: number;
}

/** 计算出的面板偏移 */
export interface PanelOffset {
  x: number; // 像素偏移
  y: number;
}

/** 悬停灵敏度配置 */
export interface HoverConfig {
  /** 每度偏转对应的像素偏移（默认 10） */
  sensitivityPx: number;
  /** EMA 平滑系数 0-1（越小越平滑，默认 0.25） */
  smoothingAlpha: number;
  /** 最大偏移限制（像素，默认 120） */
  maxOffsetPx: number;
}

const DEFAULT_CONFIG: HoverConfig = {
  sensitivityPx: 10,
  smoothingAlpha: 0.25,
  maxOffsetPx: 120,
};

/**
 * useSpatialHover
 *
 * 返回：
 * - currentOrientation: 当前设备朝向（实时）
 * - lockAnchor(screenX, screenY): 锚定当前朝向为面板锚点
 * - getOffset(anchor): 根据锚点计算当前偏移
 * - isSupported: 传感器是否可用
 */
export function useSpatialHover(config: Partial<HoverConfig> = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...config };

  // 当前朝向（实时更新）
  const orientationRef = useRef<OrientationSnapshot>({ alpha: 0, beta: 0, gamma: 0 });
  // EMA 平滑后的朝向
  const smoothedRef = useRef<OrientationSnapshot>({ alpha: 0, beta: 0, gamma: 0 });
  const isSupportedRef = useRef(false);
  const listenerHandleRef = useRef<any>(null);
  const webListenerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null);

  useEffect(() => {
    let mounted = true;

    const startCapacitorMotion = async () => {
      try {
        listenerHandleRef.current = await Motion.addListener('orientation', (event) => {
          if (!mounted) return;
          const raw = {
            alpha: event.alpha ?? 0,
            beta: event.beta ?? 0,
            gamma: event.gamma ?? 0,
          };
          orientationRef.current = raw;
          isSupportedRef.current = true;

          // EMA 平滑（处理 alpha 的 0/360 环绕问题）
          const prev = smoothedRef.current;
          smoothedRef.current = {
            alpha: smoothAngle(prev.alpha, raw.alpha, cfg.smoothingAlpha),
            beta: prev.beta + cfg.smoothingAlpha * (raw.beta - prev.beta),
            gamma: prev.gamma + cfg.smoothingAlpha * (raw.gamma - prev.gamma),
          };
        });
        console.log('[SpatialHover] ✅ Capacitor Motion 传感器已启动');
      } catch (e) {
        console.warn('[SpatialHover] Capacitor Motion 失败，降级到 Web API:', e);
        startWebFallback();
      }
    };

    const startWebFallback = () => {
      if (typeof window === 'undefined') return;
      const handler = (event: DeviceOrientationEvent) => {
        if (!mounted) return;
        const raw = {
          alpha: event.alpha ?? 0,
          beta: event.beta ?? 0,
          gamma: event.gamma ?? 0,
        };
        orientationRef.current = raw;
        isSupportedRef.current = true;

        const prev = smoothedRef.current;
        smoothedRef.current = {
          alpha: smoothAngle(prev.alpha, raw.alpha, cfg.smoothingAlpha),
          beta: prev.beta + cfg.smoothingAlpha * (raw.beta - prev.beta),
          gamma: prev.gamma + cfg.smoothingAlpha * (raw.gamma - prev.gamma),
        };
      };
      webListenerRef.current = handler;
      window.addEventListener('deviceorientation', handler);
      console.log('[SpatialHover] ✅ Web DeviceOrientation 降级已启动');
    };

    startCapacitorMotion();

    return () => {
      mounted = false;
      if (listenerHandleRef.current) {
        listenerHandleRef.current.remove();
        listenerHandleRef.current = null;
      }
      if (webListenerRef.current) {
        window.removeEventListener('deviceorientation', webListenerRef.current);
        webListenerRef.current = null;
      }
    };
  }, []);

  /**
   * 锁定当前朝向为面板锚点
   * 在面板弹出时调用
   */
  const lockAnchor = useCallback((screenX = 50, screenY = 50): SpatialAnchor => {
    const current = smoothedRef.current;
    const anchor: SpatialAnchor = {
      orientation: { ...current },
      screenX,
      screenY,
    };
    console.log(`[SpatialHover] 🔒 锚点锁定: α=${current.alpha.toFixed(1)}° β=${current.beta.toFixed(1)}° γ=${current.gamma.toFixed(1)}°`);
    return anchor;
  }, []);

  /**
   * 根据锚点计算当前面板偏移（像素）
   * 每帧调用
   */
  const getOffset = useCallback((anchor: SpatialAnchor): PanelOffset => {
    const current = smoothedRef.current;

    // 计算角度差（处理 alpha 环绕）
    const deltaAlpha = angleDiff(current.alpha, anchor.orientation.alpha);
    const deltaBeta = current.beta - anchor.orientation.beta;

    // 转头补偿：向右转头 → 面板向左移（负方向）
    // 俯仰补偿：向下低头 → 面板向上移（负方向）
    let offsetX = -deltaAlpha * cfg.sensitivityPx;
    let offsetY = -deltaBeta * cfg.sensitivityPx;

    // 限制最大偏移
    offsetX = Math.max(-cfg.maxOffsetPx, Math.min(cfg.maxOffsetPx, offsetX));
    offsetY = Math.max(-cfg.maxOffsetPx, Math.min(cfg.maxOffsetPx, offsetY));

    return { x: offsetX, y: offsetY };
  }, [cfg.sensitivityPx, cfg.maxOffsetPx]);

  return {
    lockAnchor,
    getOffset,
    isSupported: isSupportedRef.current,
    getCurrentOrientation: () => ({ ...smoothedRef.current }),
  };
}

// ---- 工具函数 ----

/** EMA 平滑角度（处理 0/360 环绕） */
function smoothAngle(prev: number, current: number, alpha: number): number {
  let diff = current - prev;
  // 处理环绕：如果差值超过 180°，走另一侧更短的路
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  let result = prev + alpha * diff;
  // 归一化到 0-360
  if (result < 0) result += 360;
  if (result >= 360) result -= 360;
  return result;
}

/** 计算两个角度之间的有符号差值（-180 ~ 180） */
function angleDiff(current: number, anchor: number): number {
  let diff = current - anchor;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}
