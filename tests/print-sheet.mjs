// Regenerate with node --experimental-strip-types tests/print-sheet.mjs
import { writeFileSync } from 'node:fs'
import { labels, labelURI } from '../src/utils/qr-protocol.ts'
import { printLabel } from '../src/utils/print-label.ts'

function sticker(id, x, y, width, height) {
  const label = labels.find(item => item.id === id)
  const svg = printLabel(labelURI(label), label.cm)
  const dim = Number(svg.match(/width="([.\d]+)mm"/)[1])
  if (dim > width || dim > height) throw new Error('Label exceeds cut line: ' + id)
  const code = svg.replace('<svg ', '<svg x="' + ((width-dim)/2) + '" y="' + ((height-dim)/2) + '" ')
    .replaceAll('mm"', '"')
  return `<g transform="translate(${x} ${y})">
    <rect width="${width}" height="${height}" fill="white" stroke="#a4b2b1" stroke-width=".25" stroke-dasharray="1.2 1.6"/>
    ${code}
  </g>`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="sans-serif" font-size="3.4" fill="#142e35">
  <rect width="210" height="297" fill="white"/>
  <text x="10" y="12" font-weight="bold">01　客厅空调　/　ac-001　·　100 mm</text>
  ${sticker('ac-001',10,16,134,134)}
  <g transform="translate(150 28)">
    <text font-size="7" font-weight="bold">AR-Claw</text>
    <text y="10">设备与地点标签</text>
    <text y="32">A4 纵向 · 100% 打印</text>
    <text y="39">关闭页面缩放和页眉页脚</text>
    <text y="46">沿虚线裁切，保留白边</text>
    <text y="53">尺寸指黑色码区边长</text>
    <path d="M0 70h50M0 68v4M50 68v4" stroke="#142e35" stroke-width=".35"/>
    <text y="78">用直尺核对上方线段为 50 mm</text>
    <text y="102">03　智能音箱</text>
    <text y="109">speaker-001　·　50 mm</text>
  </g>
  <text x="10" y="165" font-weight="bold">02　咖啡角落　/　spot-002　·　80 mm</text>
  ${sticker('spot-002',10,170,108,108)}
  ${sticker('speaker-001',131,152,68,66)}
  <text x="131" y="222">04　NAS 存储　/　nas-001　·　50 mm</text>
  ${sticker('nas-001',131,223,68,66)}
</svg>\n`
writeFileSync(new URL('../ar-claw-labels.svg',import.meta.url),svg)
