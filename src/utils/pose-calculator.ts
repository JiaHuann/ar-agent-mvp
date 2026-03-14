import type { QRDetection, QRPose, Point2D } from '../types';

/**
 * QR码姿态计算器
 * 
 * 核心思路 (来自计划书):
 * - 左边的卡片：面板朝向右边（朝向中心/眼睛），左边缘远离你 → rotateY 正值
 * - 右边的卡片：面板朝向左边（朝向中心/眼睛），右边缘远离你 → rotateY 负值
 * - 就像站在圆形房间中间，所有墙壁上的屏幕都"面向你"
 * 
 * 基于QR码四个角点的透视变形来推算朝向
 */

/** QR码默认物理尺寸 (米)，如果协议里没指定就用这个 */
const DEFAULT_QR_PHYSICAL_SIZE = 0.10; // 10cm

/** 面板缩放阈值 */
const MIN_PANEL_SCALE = 0.4;  // 最小缩放 (太远时不要缩到看不见)
const MAX_PANEL_SCALE = 1.6;  // 最大缩放 (太近时不要撑爆屏幕)

/** 面板理想宽度相对于屏幕宽度的比例 (在 1m 距离时) */
const IDEAL_PANEL_RATIO = 0.55;

/**
 * 根据QR码的四个角点计算3D姿态
 * 
 * @param qrPhysicalSize QR码物理尺寸 (米)，由协议的 size 参数提供
 */
export function calculatePose(
  detection: QRDetection,
  frameWidth: number,
  frameHeight: number,
  qrPhysicalSize: number = DEFAULT_QR_PHYSICAL_SIZE,
): QRPose {
  const { corners, center } = detection;

  // 1. 计算偏航角 (Yaw) - 基于QR码左右边的长度差异
  const yawDeg = calculateYaw(corners);

  // 2. 计算俯仰角 (Pitch) - 基于QR码上下边的长度差异
  const pitchDeg = calculatePitch(corners);

  // 3. 估算距离 - 基于QR码在画面中的像素大小和物理尺寸
  const estimatedDistance = estimateDistance(detection.size, frameWidth, qrPhysicalSize);

  // 4. 计算屏幕位置 (归一化到0-1)
  const screenPosition: Point2D = {
    x: center.x / frameWidth,
    y: center.y / frameHeight,
  };

  // 5. 计算面板旋转 - 面板应该面朝用户
  //    增大旋转幅度让 3D 感更强
  const normalizedX = (center.x / frameWidth - 0.5) * 2; // -1 to 1
  // 位置贡献: 屏幕边缘的面板旋转更大 (最大 ±50°)
  // QR朝向贡献: 物理朝向也反映在面板上 (权重 0.7)
  const panelRotationY = -normalizedX * 50 + yawDeg * 0.7;

  const normalizedY = (center.y / frameHeight - 0.5) * 2; // -1 to 1
  const panelRotationX = normalizedY * 25 + pitchDeg * 0.5;

  return {
    yawDeg,
    pitchDeg,
    estimatedDistance,
    screenPosition,
    panelRotationY,
    panelRotationX,
  };
}

/**
 * 计算面板应该使用的 CSS scale 值
 * 
 * 基于:
 * - QR码在画面中的像素大小 (代表距离远近)
 * - QR码的物理尺寸 (大的QR码意味着远处也能看到)
 * - 屏幕大小
 * 
 * 返回 [MIN_PANEL_SCALE, MAX_PANEL_SCALE] 范围内的值
 */
export function calculatePanelScale(
  qrPixelSize: number,
  frameWidth: number,
  qrPhysicalSize: number = DEFAULT_QR_PHYSICAL_SIZE,
): number {
  // QR码占画面的比例
  const qrRatio = qrPixelSize / frameWidth;
  
  // 物理尺寸修正因子: 10cm 为基准
  const sizeFactor = qrPhysicalSize / 0.10;
  
  // 在理想距离(1m)，10cm QR码大约占画面 10%
  // 按比例映射面板大小
  const idealQrRatio = 0.10 * sizeFactor;
  
  // scale = 当前大小 / 理想大小 * 基准比例
  const rawScale = (qrRatio / idealQrRatio) * IDEAL_PANEL_RATIO;

  return clamp(rawScale, MIN_PANEL_SCALE, MAX_PANEL_SCALE);
}

/**
 * 计算偏航角
 * 通过比较QR码左边和右边的长度推算水平旋转
 */
function calculateYaw(corners: Point2D[]): number {
  if (corners.length < 4) return 0;

  // corners: [topLeft, topRight, bottomRight, bottomLeft]
  const leftEdgeLength = distance(corners[0], corners[3]);
  const rightEdgeLength = distance(corners[1], corners[2]);

  // 如果右边比左边长，说明QR码右侧更近(朝右偏转)
  const ratio = rightEdgeLength / (leftEdgeLength + 0.001);
  // 增大映射系数让角度更明显
  const yaw = Math.atan2(ratio - 1, 0.6) * (180 / Math.PI);

  return clamp(yaw, -70, 70);
}

/**
 * 计算俯仰角
 * 通过比较QR码上边和下边的长度推算垂直旋转
 */
function calculatePitch(corners: Point2D[]): number {
  if (corners.length < 4) return 0;

  const topEdgeLength = distance(corners[0], corners[1]);
  const bottomEdgeLength = distance(corners[3], corners[2]);

  const ratio = bottomEdgeLength / (topEdgeLength + 0.001);
  const pitch = Math.atan2(ratio - 1, 0.6) * (180 / Math.PI);

  return clamp(pitch, -55, 55);
}

/**
 * 估算与QR码的距离
 */
function estimateDistance(
  qrPixelSize: number,
  frameWidth: number,
  qrPhysicalSize: number = DEFAULT_QR_PHYSICAL_SIZE,
): number {
  // 基于针孔相机模型的简化估算
  // 假设水平视角约 60 度
  const fovRad = (60 * Math.PI) / 180;
  const focalLengthPixels = frameWidth / (2 * Math.tan(fovRad / 2));

  const dist = (qrPhysicalSize * focalLengthPixels) / (qrPixelSize + 0.001);
  return Math.max(0.1, Math.min(10, dist)); // 限制在 0.1m - 10m
}

/**
 * 平滑姿态数据 (指数移动平均)
 */
export function smoothPose(
  current: QRPose,
  previous: QRPose | null,
  alpha: number = 0.3
): QRPose {
  if (!previous) return current;

  return {
    yawDeg: lerp(previous.yawDeg, current.yawDeg, alpha),
    pitchDeg: lerp(previous.pitchDeg, current.pitchDeg, alpha),
    estimatedDistance: lerp(previous.estimatedDistance, current.estimatedDistance, alpha),
    screenPosition: {
      x: lerp(previous.screenPosition.x, current.screenPosition.x, alpha),
      y: lerp(previous.screenPosition.y, current.screenPosition.y, alpha),
    },
    panelRotationY: lerp(previous.panelRotationY, current.panelRotationY, alpha),
    panelRotationX: lerp(previous.panelRotationX, current.panelRotationX, alpha),
  };
}

// ---- Helpers ----

function distance(a: Point2D, b: Point2D): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
