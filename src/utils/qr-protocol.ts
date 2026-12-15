import type { QRProtocol, DeviceType } from '../types';

/**
 * QR码内容协议解析器
 * 
 * 协议格式: ar-agent://<type>/<id>?<params>
 * 
 * 示例:
 * - 设备: ar-agent://device/ac-001?type=air_conditioner&name=客厅空调
 * - 空间留言: ar-agent://spatial/spot-001?name=巷口大树&desc=南京老城区的银杏树
 */
export function parseQRProtocol(raw: string): QRProtocol {
  const prefix = 'ar-agent://';

  if (!raw.startsWith(prefix)) {
    return { type: 'unknown', id: '', params: { data: raw }, raw };
  }

  const content = raw.slice(prefix.length);
  const [pathPart, queryPart] = content.split('?');
  const [type, id] = pathPart.split('/');

  const params: Record<string, string> = {};
  if (queryPart) {
    const searchParams = new URLSearchParams(queryPart);
    searchParams.forEach((value, key) => {
      params[key] = value;
    });
  }

  if ((type === 'device' || type === 'spatial') && id?.trim() && pathPart === type + '/' + id && !Object.prototype.hasOwnProperty.call(Object.prototype, id)) {
    return { type, id: id || '', params, raw };
  }

  return { type: 'unknown', id: id || '', params, raw };
}

/**
 * 从QR协议中提取物理尺寸 (米)
 * 如果协议中没有 size 参数，返回默认 0.10 (10cm)
 */
export function getPhysicalSize(protocol: QRProtocol): number {
  const sizeStr = protocol.params.size;
  if (sizeStr) {
    const parsed = Number(sizeStr);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed / 100; // size 参数单位是 cm，转换为 m
    }
  }
  return 0.10; // 默认 10cm
}

/**
 * 生成设备QR码内容
 * @param sizeCm QR码物理尺寸 (cm)，默认 10
 */
export function generateDeviceQR(
  deviceId: string,
  deviceType: DeviceType,
  name: string,
  sizeCm: number = 10,
  extraParams?: Record<string, string>
): string {
  const params = new URLSearchParams({
    type: deviceType,
    name,
    size: String(sizeCm),
    ...extraParams,
  });
  return `ar-agent://device/${deviceId}?${params.toString()}`;
}

/**
 * 生成空间留言锚点QR码内容
 * @param sizeCm QR码物理尺寸 (cm)，默认 10
 */
export function generateSpatialQR(
  anchorId: string,
  name: string,
  description?: string,
  sizeCm: number = 10
): string {
  const params = new URLSearchParams({ name, size: String(sizeCm) });
  if (description) params.set('desc', description);
  return `ar-agent://spatial/${anchorId}?${params.toString()}`;
}

/**
 * 判断是否是AR-Claw协议的QR码
 */
export function isARAgentQR(data: string): boolean {
  return data.startsWith('ar-agent://');
}
