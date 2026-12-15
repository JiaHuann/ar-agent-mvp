import type {
  PhysicalContext,
  UserContext,
  QRDetection,
  DetectedDevice,
  DeviceStatus,
  QRPose,
} from '../types';
import { parseQRProtocol, getPhysicalSize } from '../utils/qr-protocol';
import { calculatePose, smoothPose } from '../utils/pose-calculator';
import { SensorService } from './sensor-service';
import { UserInfoService } from './user-info-service';
import { MemorySystem } from './memory-system';

/**
 * 上下文引擎 (感知层)
 * 
 * 对齐信息流模型:
 * 物理信息 (传感器) + 用户信息 (五大维度) → 融合上下文 → 决策引擎
 * 
 * 改进:
 * - 真实传感器数据 (GPS, 电池, 运动)
 * - 完整用户上下文 (当前/未来/过去/习惯/生理)
 * - 记忆系统集成
 */
export class ContextEngine {
  private physicalContext: PhysicalContext;
  private sensorService: SensorService;
  private userInfoService: UserInfoService;
  private memorySystem: MemorySystem;

  private mockDeviceStore: Record<string, DeviceStatus> = {};
  private previousPoses = new Map<string, QRPose>();

  /** 传感器数据刷新定时器 */
  private sensorRefreshTimer: ReturnType<typeof setInterval> | null = null;
  /** 传感器刷新间隔 (ms) */
  private readonly SENSOR_REFRESH_INTERVAL = 5000;

  constructor() {
    this.memorySystem = new MemorySystem();
    this.sensorService = new SensorService();
    this.userInfoService = new UserInfoService(this.memorySystem);

    this.physicalContext = {
      location: null,
      timestamp: Date.now(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      timeOfDay: this.calculateTimeOfDay(),
      battery: 100,
      isCharging: false,
      motion: {
        acceleration: { x: 0, y: 0, z: 0 },
        rotationRate: { alpha: 0, beta: 0, gamma: 0 },
        orientation: { alpha: 0, beta: 0, gamma: 0 },
        activityType: 'unknown',
        stepCount: 0,
      },
      ambientLight: null,
      networkType: 'unknown',
      nearbyDevices: [],
    };

    this.initMockDevices();
  }

  /**
   * 启动上下文引擎 (异步初始化传感器 + 记忆)
   */
  async start(): Promise<void> {
    console.log('[ContextEngine] 🚀 启动上下文引擎');

    // 初始化记忆系统
    await this.memorySystem.initialize();

    // 启动传感器
    await this.sensorService.start();

    // 定时刷新传感器数据到 PhysicalContext
    this.sensorRefreshTimer = setInterval(async () => {
      await this.refreshSensorData();
    }, this.SENSOR_REFRESH_INTERVAL);

    // 立即刷新一次
    await this.refreshSensorData();

    console.log('[ContextEngine] ✅ 上下文引擎就绪');
  }

  /**
   * 停止上下文引擎
   */
  async stop(): Promise<void> {
    if (this.sensorRefreshTimer) {
      clearInterval(this.sensorRefreshTimer);
      this.sensorRefreshTimer = null;
    }
    await this.sensorService.stop();
    await this.memorySystem.shutdown();
  }

  /**
   * 从传感器刷新物理上下文
   */
  private async refreshSensorData(): Promise<void> {
    try {
      const sensorData = await this.sensorService.getSensorSnapshot();

      this.physicalContext.location = sensorData.location;
      this.physicalContext.battery = sensorData.battery;
      this.physicalContext.isCharging = sensorData.isCharging;
      this.physicalContext.motion = sensorData.motion;
      this.physicalContext.networkType = sensorData.networkType;
      this.physicalContext.ambientLight = sensorData.ambientLight;
      this.physicalContext.timeOfDay = this.calculateTimeOfDay();
      this.physicalContext.timestamp = Date.now();

      // 用运动数据更新用户活动
      this.userInfoService.updateActivityFromMotion(sensorData.motion);
      // 更新情绪推断
      this.userInfoService.updateEmotionFromInteractions();
    } catch (e) {
      console.warn('[ContextEngine] 传感器刷新失败:', e);
    }
  }

  /**
   * 处理QR码检测结果，更新上下文
   */
  processQRDetections(
    detections: QRDetection[],
    frameWidth: number,
    frameHeight: number
  ): DetectedDevice[] {
    // Expiry is owned by MarkerTracker. Do not hold a second set of ghost devices here.
    const devices: DetectedDevice[] = [];
    const visible = new Set<string>();
    for (const detection of detections) {
      const {type, id, params} = parseQRProtocol(detection.data);
      if (type !== 'device' || visible.has(id)) continue;
      visible.add(id);
      const key = 'device/' + id;
      const firstSeen = !this.previousPoses.has(key);
      const device: DetectedDevice = {
        id, type: (params.type as DetectedDevice['type']) || 'generic',
        name: params.name || '设备 ' + id,
        qrData: detection.data, status: this.getDeviceStatus(id),
        pose: this.trackPose(key, detection, frameWidth, frameHeight),
      };
      devices.push(device);
      if (firstSeen) {
        this.memorySystem.recordInteraction({
          type: 'device_detected', targetId: id, timestamp: Date.now(),
          details: {deviceType: device.type, deviceName: device.name},
        });
        this.userInfoService.updateAttentionFocus('device', id);
      }
    }
    this.prunePoses('device/', visible);
    if (!devices.length && this.physicalContext.nearbyDevices.length) this.userInfoService.clearAttentionFocus();
    this.physicalContext.nearbyDevices = devices;
    this.physicalContext.timestamp = Date.now();
    return devices;
  }

  private trackPose(key: string, detection: QRDetection, width: number, height: number) {
    const size = getPhysicalSize(parseQRProtocol(detection.data));
    const raw = calculatePose(detection, width, height, size);
    const pose = smoothPose(raw, this.previousPoses.get(key) ?? null, 0.4);
    this.previousPoses.set(key, pose);
    return pose;
  }

  private prunePoses(prefix: string, visible: Set<string>) {
    for (const key of this.previousPoses.keys()) {
      if (key.startsWith(prefix) && !visible.has(key.slice(prefix.length))) this.previousPoses.delete(key);
    }
  }

  /**
   * 检查是否有空间留言锚点
   */
  checkSpatialAnchors(
    detections: QRDetection[],
    frameWidth: number,
    frameHeight: number
  ): Array<{
    anchorId: string;
    name: string;
    description: string;
    pose: QRPose;
    frameWidth: number;
    frameHeight: number;
  }> {
    const anchors: Array<{
      anchorId: string;
      name: string;
      description: string;
      pose: QRPose;
      frameWidth: number;
      frameHeight: number;
    }> = [];

    const visible = new Set<string>();
    for (const detection of detections) {
      const {type, id, params} = parseQRProtocol(detection.data);
      if (type !== 'spatial' || visible.has(id)) continue;
      visible.add(id);
      const key = 'spatial/' + id;
      const firstSeen = !this.previousPoses.has(key);
      anchors.push({
        anchorId: id, name: params.name || '未知地点', description: params.desc || '',
        pose: this.trackPose(key, detection, frameWidth, frameHeight), frameWidth, frameHeight,
      });
      if (firstSeen) {
        this.memorySystem.recordInteraction({
          type: 'spatial_detected', targetId: id, timestamp: Date.now(), details: {anchorName: params.name},
        });
        this.userInfoService.updateAttentionFocus('spatial', id);
      }
    }
    this.prunePoses('spatial/', visible);
    return anchors;
  }

  async requestLocation() {
    await this.sensorService.startLocationTracking(true);
    await this.refreshSensorData();
    return this.physicalContext.location !== null;
  }

  getPhysicalContext(): PhysicalContext {
    return { ...this.physicalContext };
  }

  /**
   * 获取完整用户上下文 (对齐信息流模型五大维度)
   */
  getUserContext(): UserContext {
    const prefs = this.memorySystem.getPreferences();
    const rhythm = this.userInfoService.getDailyRhythm();

    return {
      interests: this.buildInterestGraph(),
      interactionHistory: this.memorySystem.getRecentInteractions(20),
      mode: this.inferUserMode(),

      // 当前信息
      currentActivity: this.userInfoService.getCurrentActivity(),
      attentionFocus: this.userInfoService.getAttentionFocus(),
      emotionHint: this.userInfoService.getEmotionHint(),

      // 未来信息
      schedule: this.userInfoService.getSchedule(),
      todos: this.userInfoService.getTodos(),
      inferredIntent: this.userInfoService.getInferredIntent(),

      // 过去信息
      preferences: prefs,
      knowledgeGraph: this.memorySystem.getKnowledgeGraph(),
      eventRetrospection: this.userInfoService.getEventRetrospection(),

      // 习惯信息
      dailyRhythm: rhythm,
      socialPatterns: this.userInfoService.getSocialPatterns(),
      consumptionPreferences: this.userInfoService.getConsumptionPreferences(),

      // 生理信息
      healthProfile: this.userInfoService.getHealthProfile(),
    };
  }

  /**
   * 获取记忆系统
   */
  getMemorySystem(): MemorySystem {
    return this.memorySystem;
  }

  /**
   * 获取用户信息服务
   */
  getUserInfoService(): UserInfoService {
    return this.userInfoService;
  }

  /**
   * 🔥 动态添加/更新设备状态 (Agent 通过 Tool 管理)
   */
  updateDeviceStatus(deviceId: string, status: DeviceStatus): void {
    this.mockDeviceStore[deviceId] = status;
    this.persistDeviceStore();
  }

  /**
   * 🔥 移除设备
   */
  removeDevice(deviceId: string): boolean {
    if (Object.prototype.hasOwnProperty.call(this.mockDeviceStore, deviceId)) {
      delete this.mockDeviceStore[deviceId];
      this.persistDeviceStore();
      return true;
    }
    return false;
  }

  /**
   * 🔥 获取所有已注册设备 ID 列表
   */
  getRegisteredDeviceIds(): string[] {
    return Object.keys(this.mockDeviceStore);
  }

  updateUserMode(_mode: UserContext['mode']): void {
    // mode 由推断决定，这里仅做 override
  }

  recordInteraction(type: string, targetId: string, details?: Record<string, unknown>): void {
    this.memorySystem.recordInteraction({
      type,
      targetId,
      timestamp: Date.now(),
      details,
    });
  }

  // ---- Private ----

  /**
   * 推断用户模式 (基于物理上下文 + 运动状态)
   */
  private inferUserMode(): UserContext['mode'] {
    const motion = this.physicalContext.motion;
    const rhythm = this.userInfoService.getDailyRhythm();

    if (motion.activityType === 'walking' || motion.activityType === 'driving') {
      return 'commute';
    }

    if (rhythm.currentPeriod === 'work_am' || rhythm.currentPeriod === 'work_pm') {
      return 'work';
    }

    if (rhythm.currentPeriod === 'evening' || rhythm.currentPeriod === 'night') {
      return 'home';
    }

    return 'explore';
  }

  /**
   * 构建兴趣图谱 (基于交互频率)
   */
  private buildInterestGraph(): Record<string, number> {
    const interests: Record<string, number> = {};
    const topDevices = this.memorySystem.getTopEntities('device', 10);
    for (const d of topDevices) {
      interests[`device:${d.entityId}`] = d.weight;
    }
    const topLocations = this.memorySystem.getTopEntities('location', 10);
    for (const l of topLocations) {
      interests[`location:${l.entityId}`] = l.weight;
    }
    return interests;
  }

  private calculateTimeOfDay(): PhysicalContext['timeOfDay'] {
    const hour = new Date().getHours();
    if (hour < 6) return 'late_night';
    if (hour < 7) return 'dawn';
    if (hour < 11) return 'morning';
    if (hour < 13) return 'noon';
    if (hour < 17) return 'afternoon';
    if (hour < 20) return 'evening';
    return 'night';
  }

  private getDeviceStatus(deviceId: string): DeviceStatus {
    if (Object.prototype.hasOwnProperty.call(this.mockDeviceStore, deviceId)) {
      return this.mockDeviceStore[deviceId];
    }
    return {
      online: true,
      metrics: {},
      alerts: [],
      lastUpdated: Date.now(),
    };
  }

  /**
   * 初始化设备数据 - 优先从 localStorage 加载，无数据时用种子数据
   */
  private initMockDevices(): void {
    try {
      const stored = localStorage.getItem('ar_agent_device_store');
      if (stored) {
        this.mockDeviceStore = JSON.parse(stored);
        console.log(`[ContextEngine] 🏠 从存储加载 ${Object.keys(this.mockDeviceStore).length} 个设备`);
        return;
      }
    } catch (e) { /* 静默失败 */ }

    // 种子数据 (首次使用)
    this.mockDeviceStore = {
      'ac-001': {
        online: true,
        metrics: {
          mode: '制冷',
          temperature: 26,
          targetTemp: 24,
          power: 680,
          filterLife: 72,
          humidity: 45,
        },
        alerts: [],
        lastUpdated: Date.now(),
      },
      'purifier-001': {
        online: true,
        metrics: {
          pm25: 35,
          filterLife: 23,
          fanSpeed: '自动',
          mode: '睡眠',
        },
        alerts: [
          { level: 'warning', message: '滤芯剩余 23%，建议本周更换' },
        ],
        lastUpdated: Date.now(),
      },
      'vacuum-001': {
        online: true,
        metrics: {
          battery: 100,
          status: '已充满',
          lastClean: '今天 14:00',
          dustBin: 85,
          area: '68㎡',
        },
        alerts: [
          { level: 'info', message: '尘盒 85% 满' },
        ],
        lastUpdated: Date.now(),
      },
      'speaker-001': {
        online: true,
        metrics: {
          status: '待机中',
          todayCommands: 12,
          lastCommand: '关闭卧室灯',
          volume: 40,
        },
        alerts: [],
        lastUpdated: Date.now(),
      },
      'nas-001': {
        online: true,
        metrics: {
          cpu: 12,
          memory: 64,
          disk: 78,
          uploadSpeed: '45 MB/s',
          downloadSpeed: '2 MB/s',
          raidStatus: '正常',
        },
        alerts: [],
        lastUpdated: Date.now(),
      },
      'server-001': {
        online: true,
        metrics: {
          cpu: 87,
          memory: 91,
          pods: '23/30',
          restarts: 3,
          status: 'OOMKilled: prometheus-0',
        },
        alerts: [
          { level: 'critical', message: 'prometheus-0 因内存超限被 OOMKilled' },
          { level: 'warning', message: 'CPU 使用率 87%' },
        ],
        lastUpdated: Date.now(),
      },
    };
    this.persistDeviceStore();
  }

  /**
   * 🔥 持久化设备数据到 localStorage
   */
  private persistDeviceStore(): void {
    try {
      localStorage.setItem('ar_agent_device_store', JSON.stringify(this.mockDeviceStore));
    } catch (e) {
      // 静默失败
    }
  }
}
