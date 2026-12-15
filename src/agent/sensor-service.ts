/**
 * 传感器服务 (Sensor Service)
 * 
 * 负责采集物理信息:
 * - GPS 位置 (Capacitor Geolocation)
 * - 电池电量 (Capacitor Device)
 * - 运动状态 (Capacitor Motion / DeviceMotion API)
 * - 网络状态 (Navigator API)
 * 
 * 对应信息流模型: 物理信息层
 */

import { Geolocation } from '@capacitor/geolocation';
import { Device } from '@capacitor/device';
import { Motion } from '@capacitor/motion';
import type { MotionState } from '../types';
import type { Angles } from '../utils/orientation';

// Sensor snapshots and all overlays share the same native orientation subscription.
const observers = new Set<(angles: Angles) => void>();
let detach: (() => void) | undefined;
let epoch = 0;

function publish({alpha, beta, gamma}: {alpha: number | null; beta: number | null; gamma: number | null}) {
  if (alpha == null || beta == null || gamma == null || ![alpha, beta, gamma].every(Number.isFinite)) return;
  observers.forEach(fn => fn({alpha, beta, gamma}));
}

export function observeOrientation(fn: (angles: Angles) => void) {
  observers.add(fn);
  if (observers.size === 1) {
    const token = ++epoch;
    Motion.addListener('orientation', event => {
      if (token === epoch) publish(event);
    }).then(handle => {
      if (token !== epoch) void handle.remove();
      else detach = () => { void handle.remove(); };
    }).catch(() => {
      if (token !== epoch || typeof window === 'undefined') return;
      window.addEventListener('deviceorientation', publish);
      detach = () => window.removeEventListener('deviceorientation', publish);
    });
  }
  return () => {
    if (!observers.delete(fn) || observers.size) return;
    epoch++;
    detach?.();
    detach = undefined;
  };
}

export interface SensorData {
  location: {
    latitude: number;
    longitude: number;
    accuracy: number;
    speed: number | undefined;
    heading: number | undefined;
  } | null;
  battery: number;
  isCharging: boolean;
  motion: MotionState;
  networkType: 'wifi' | 'cellular' | 'none' | 'unknown';
  ambientLight: number | null;
}

/**
 * 传感器服务
 * 统一管理所有硬件传感器的数据采集
 */
export class SensorService {
  private currentMotion: MotionState = {
    acceleration: { x: 0, y: 0, z: 0 },
    rotationRate: { alpha: 0, beta: 0, gamma: 0 },
    orientation: { alpha: 0, beta: 0, gamma: 0 },
    activityType: 'unknown',
    stepCount: 0,
  };

  private motionListenerHandle: any = null;
  private stopOrientation?: () => void;
  private stopFallback?: () => void;
  private lastLocation: SensorData['location'] = null;
  private locationWatchId: string | null = null;

  /** 步数检测相关 */
  private lastAccelMagnitude = 0;
  private stepThreshold = 12; // m/s² 步数检测阈值
  private lastStepTime = 0;

  /** 活动类型推断的历史加速度 */
  private accelHistory: number[] = [];
  private readonly ACCEL_HISTORY_SIZE = 30;

  /**
   * 启动所有传感器
   */
  async start(): Promise<void> {
    console.log('[Sensor] 🚀 启动传感器服务');
    await Promise.allSettled([
      this.startLocationTracking(),
      this.startMotionTracking(),
    ]);
  }

  /**
   * 停止所有传感器
   */
  async stop(): Promise<void> {
    console.log('[Sensor] 🛑 停止传感器服务');
    await this.stopLocationTracking();
    this.stopMotionTracking();
  }

  /**
   * 获取当前传感器快照
   */
  async getSensorSnapshot(): Promise<SensorData> {
    // 电池信息
    let battery = 100;
    let isCharging = false;
    try {
      const batteryInfo = await Device.getBatteryInfo();
      battery = Math.round((batteryInfo.batteryLevel ?? 1) * 100);
      isCharging = batteryInfo.isCharging ?? false;
    } catch (e) {
      console.warn('[Sensor] 电池信息获取失败:', e);
    }

    // 网络状态
    const networkType = this.getNetworkType();

    return {
      location: this.lastLocation,
      battery,
      isCharging,
      motion: { ...this.currentMotion },
      networkType,
      ambientLight: null, // 需要原生插件支持
    };
  }

  // ---- GPS 位置 ----

  async startLocationTracking(request = false): Promise<void> {
    if (this.locationWatchId) return;
    try {
      // Never compete with first-run camera permission. Existing location grants still work.
      const permission = request ? await Geolocation.requestPermissions() : await Geolocation.checkPermissions();
      if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
        console.warn('[Sensor] GPS 权限被拒绝');
        return;
      }

      // 先获取一次当前位置
      try {
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 5000,
        });
        this.updateLocation(pos);
      } catch (e) {
        console.warn('[Sensor] 初始位置获取失败:', e);
      }

      // 持续监听位置变化
      this.locationWatchId = await Geolocation.watchPosition(
        {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 30000,
        },
        (position, err) => {
          if (err) {
            console.warn('[Sensor] GPS 监听错误:', err);
            return;
          }
          if (position) {
            this.updateLocation(position);
          }
        }
      );
    } catch (e) {
      console.warn('[Sensor] GPS 启动失败:', e);
    }
  }

  private updateLocation(position: any): void {
    this.lastLocation = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      speed: position.coords.speed ?? undefined,
      heading: position.coords.heading ?? undefined,
    };
  }

  private async stopLocationTracking(): Promise<void> {
    if (this.locationWatchId) {
      await Geolocation.clearWatch({ id: this.locationWatchId });
      this.locationWatchId = null;
    }
  }

  // ---- 运动传感器 ----

  private async startMotionTracking(): Promise<void> {
    this.stopOrientation = observeOrientation(value => { this.currentMotion.orientation = value; });
    try {
      // 加速度计
      this.motionListenerHandle = await Motion.addListener('accel', (event) => {
        const accel = event.acceleration || event.accelerationIncludingGravity;
        if (accel) {
          this.currentMotion.acceleration = {
            x: accel.x ?? 0,
            y: accel.y ?? 0,
            z: accel.z ?? 0,
          };

          // 步数检测
          const magnitude = Math.sqrt(
            (accel.x ?? 0) ** 2 + (accel.y ?? 0) ** 2 + (accel.z ?? 0) ** 2
          );
          this.detectStep(magnitude);

          // 活动类型推断
          this.accelHistory.push(magnitude);
          if (this.accelHistory.length > this.ACCEL_HISTORY_SIZE) {
            this.accelHistory.shift();
          }
          this.inferActivityType();
        }

        if (event.rotationRate) {
          this.currentMotion.rotationRate = {
            alpha: event.rotationRate.alpha ?? 0,
            beta: event.rotationRate.beta ?? 0,
            gamma: event.rotationRate.gamma ?? 0,
          };
        }
      });

    } catch (e) {
      console.warn('[Sensor] Motion 传感器启动失败:', e);
      // Fallback: 使用 Web API
      this.startWebMotionFallback();
    }
  }

  private startWebMotionFallback(): void {
    if (typeof window !== 'undefined') {
      const handle = (event: DeviceMotionEvent) => {
        const accel = event.acceleration || event.accelerationIncludingGravity;
        if (accel) {
          this.currentMotion.acceleration = {
            x: accel.x ?? 0,
            y: accel.y ?? 0,
            z: accel.z ?? 0,
          };
        }
      };
      window.addEventListener('devicemotion', handle);
      this.stopFallback = () => window.removeEventListener('devicemotion', handle);
    }
  }

  private stopMotionTracking(): void {
    if (this.motionListenerHandle) {
      this.motionListenerHandle.remove();
      this.motionListenerHandle = null;
    }
    this.stopOrientation?.();
    this.stopFallback?.();
  }

  // ---- 步数检测 ----

  private detectStep(magnitude: number): void {
    const now = Date.now();
    // 简单的峰值检测
    if (
      magnitude > this.stepThreshold &&
      this.lastAccelMagnitude <= this.stepThreshold &&
      now - this.lastStepTime > 300 // 防抖: 最少 300ms 一步
    ) {
      this.currentMotion.stepCount++;
      this.lastStepTime = now;
    }
    this.lastAccelMagnitude = magnitude;
  }

  // ---- 活动类型推断 ----

  private inferActivityType(): void {
    if (this.accelHistory.length < 10) {
      this.currentMotion.activityType = 'unknown';
      return;
    }

    // 计算加速度的标准差
    const mean = this.accelHistory.reduce((s, v) => s + v, 0) / this.accelHistory.length;
    const variance = this.accelHistory.reduce((s, v) => s + (v - mean) ** 2, 0) / this.accelHistory.length;
    const stdDev = Math.sqrt(variance);

    // 基于标准差推断活动类型
    if (stdDev < 0.5) {
      this.currentMotion.activityType = 'stationary';
    } else if (stdDev < 2) {
      this.currentMotion.activityType = 'walking';
    } else if (stdDev < 5) {
      this.currentMotion.activityType = 'running';
    } else {
      this.currentMotion.activityType = 'driving';
    }
  }

  // ---- 网络状态 ----

  private getNetworkType(): 'wifi' | 'cellular' | 'none' | 'unknown' {
    if (typeof navigator === 'undefined') return 'unknown';

    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (connection) {
      const type = connection.type || connection.effectiveType;
      if (type === 'wifi') return 'wifi';
      if (['cellular', '4g', '3g', '2g'].includes(type)) return 'cellular';
      if (type === 'none') return 'none';
    }

    return navigator.onLine ? 'unknown' : 'none';
  }
}
