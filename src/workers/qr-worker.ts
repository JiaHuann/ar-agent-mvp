/**
 * QR 解码 Web Worker - 多码版本
 * 
 * 支持在一帧图像中检测多个 QR 码
 * 策略: 循环调用 jsQR，每次发现一个码后将其区域涂白，再次扫描
 * 最多检测 MAX_CODES 个码
 * 
 * 通信协议:
 * 主线程 → Worker: { type: 'decode', data: Uint8ClampedArray, width, height, id }
 * Worker → 主线程: { type: 'result', id, codes: [{data, location}] }
 */
import jsQR from 'jsqr';

/** 单帧最多检测的 QR 码数量 */
const MAX_CODES = 8;

/** 遮盖已检测到的 QR 码区域（涂白+灰随机噪声），以便下次扫描能发现其他码 */
function maskRegion(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  location: {
    topLeftCorner: { x: number; y: number };
    topRightCorner: { x: number; y: number };
    bottomRightCorner: { x: number; y: number };
    bottomLeftCorner: { x: number; y: number };
  }
) {
  const corners = [
    location.topLeftCorner,
    location.topRightCorner,
    location.bottomRightCorner,
    location.bottomLeftCorner,
  ];

  const xs = corners.map(c => c.x);
  const ys = corners.map(c => c.y);

  // 🔥 加大 padding 到 80%，确保 quiet zone 和 finder pattern 都被彻底覆盖
  const qrWidth = Math.max(...xs) - Math.min(...xs);
  const qrHeight = Math.max(...ys) - Math.min(...ys);
  const padding = Math.max(40, Math.ceil(Math.max(qrWidth, qrHeight) * 0.8));

  const minX = Math.max(0, Math.floor(Math.min(...xs)) - padding);
  const maxX = Math.min(width - 1, Math.ceil(Math.max(...xs)) + padding);
  const minY = Math.max(0, Math.floor(Math.min(...ys)) - padding);
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...ys)) + padding);

  // 🔥 用白色彻底覆盖区域（白色比灰色更不可能被误识别为 QR 码）
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 255;     // R - 纯白
      data[idx + 1] = 255; // G
      data[idx + 2] = 255; // B
    }
  }
}

// Worker 收到消息
self.onmessage = (event: MessageEvent) => {
  const { type, data, width, height, id } = event.data;

  if (type === 'decode') {
    const codes: Array<{
      data: string;
      location: {
        topLeftCorner: { x: number; y: number };
        topRightCorner: { x: number; y: number };
        bottomRightCorner: { x: number; y: number };
        bottomLeftCorner: { x: number; y: number };
      };
    }> = [];

    const mutableData = new Uint8ClampedArray(data);
    let consecutiveSkips = 0;
    let consecutiveFails = 0;

    // 🔥 多留足够多的尝试次数：最多尝试 MAX_CODES * 3 次
    // 因为 mask 后可能出现 jsQR 误检测边缘像素的情况
    for (let attempt = 0; attempt < MAX_CODES * 3; attempt++) {
      if (codes.length >= MAX_CODES || consecutiveSkips >= 3 || consecutiveFails >= 2) break;

      const code = jsQR(mutableData, width, height, {
        inversionAttempts: 'dontInvert',
      });
      if (!code) {
        consecutiveFails++;
        // 🔥 第一次 null 后尝试 invertAttempts，可能有反色二维码
        if (consecutiveFails === 1) {
          const code2 = jsQR(mutableData, width, height, {
            inversionAttempts: 'attemptBoth',
          });
          if (code2) {
            // 找到了反色码，但走正常流程判断
            consecutiveFails = 0;
          } else {
            break;
          }
        } else {
          break;
        }
        continue;
      }
      consecutiveFails = 0;

      // 基于中心点距离去重（比网格量化更可靠）
      const cx = (code.location.topLeftCorner.x + code.location.topRightCorner.x +
                  code.location.bottomLeftCorner.x + code.location.bottomRightCorner.x) / 4;
      const cy = (code.location.topLeftCorner.y + code.location.topRightCorner.y +
                  code.location.bottomLeftCorner.y + code.location.bottomRightCorner.y) / 4;

      let isDuplicate = false;
      for (const ex of codes) {
        const el = ex.location;
        const ecx = (el.topLeftCorner.x + el.topRightCorner.x + el.bottomLeftCorner.x + el.bottomRightCorner.x) / 4;
        const ecy = (el.topLeftCorner.y + el.topRightCorner.y + el.bottomLeftCorner.y + el.bottomRightCorner.y) / 4;
        const dist = Math.sqrt((cx - ecx) ** 2 + (cy - ecy) ** 2);
        const qrSize = Math.max(
          Math.abs(el.topRightCorner.x - el.topLeftCorner.x),
          Math.abs(el.bottomLeftCorner.y - el.topLeftCorner.y)
        );
        // 🔥 同数据的码：距离很近才判重复；不同数据的码：永远不重复
        if (ex.data === code.data && dist < Math.max(qrSize * 0.6, 15)) {
          isDuplicate = true;
          break;
        }
      }

      // 先 mask 再判断：确保无论是否重复都遮盖掉
      maskRegion(mutableData, width, height, code.location);

      if (isDuplicate) { consecutiveSkips++; continue; }
      consecutiveSkips = 0;

      codes.push({
        data: code.data,
        location: {
          topLeftCorner: { x: code.location.topLeftCorner.x, y: code.location.topLeftCorner.y },
          topRightCorner: { x: code.location.topRightCorner.x, y: code.location.topRightCorner.y },
          bottomRightCorner: { x: code.location.bottomRightCorner.x, y: code.location.bottomRightCorner.y },
          bottomLeftCorner: { x: code.location.bottomLeftCorner.x, y: code.location.bottomLeftCorner.y },
        },
      });
    }

    (self as any).postMessage({
      type: 'result',
      id,
      codes,
    });
  }
};
