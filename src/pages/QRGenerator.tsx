import { printLabel } from '../utils/print-label'
import { labels, labelURI } from '../utils/qr-protocol'
import './QRGenerator.css'

export function QRGenerator() {
  return (
    <div className="qr-generator">
      <div className="qr-gen-header">
        <h1>设备与地点标签</h1>
        <p className="qr-gen-subtitle">用电脑浏览器下载 SVG，按原尺寸打印。保留白边，将标签贴在对应设备或地点标牌的平整表面。</p>
      </div>
      {(['device','spatial'] as const).map(type => (
        <section className="qr-grid-section" key={type}>
          <h3>{type === 'device' ? '设备状态' : '地点留言'}</h3>
          <div className="qr-grid">
            {labels.filter(label => label.type === type).map(label => (
              <Label key={label.id} label={label} />
            ))}
          </div>
        </section>
      ))}
      <div className="usage-guide">
        <h3>怎么贴</h3>
        <ol>
          <li>空调标签贴在面板的平整处，避开显示屏、出风口和活动部件。地点标签可贴在桌牌正面。</li>
          <li>标注尺寸指黑色码区的边长。每侧另有四格白边，打印时关闭「适应页面」。</li>
          <li>横屏打开 AR 扫描，保证四角完整入镜。移动手机，查看标记旁的卡片。</li>
        </ol>
      </div>
    </div>
  )
}

function Label({label}: {label: typeof labels[number]}) {
  const uri = labelURI(label)
  const svg = printLabel(uri, label.cm)
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  return (
    <div className="qr-grid-item">
      <div className="qr-item-header">
        <span className="qr-item-icon">{label.icon}</span>
        <div className="qr-item-info">
          <span className="qr-item-name">{label.name}</span>
          <span className="qr-item-id">{label.id}</span>
        </div>
      </div>
      <img className="qr-item-canvas" src={src} alt={label.name + '标签'} />
      <a className="qr-download" href={src} download={label.id + '.svg'}>下载 SVG · 码区 {label.cm} cm</a>
      <span className="qr-item-protocol">{uri}</span>
    </div>
  )
}
