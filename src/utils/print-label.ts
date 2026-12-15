import QRCode from 'qrcode'

/** Dimensions are expressed in millimetres at print scale, including the quiet zone. */
export function printLabel(uri: string, cm: number) {
  const {modules} = QRCode.create(uri, {errorCorrectionLevel:'M'})
  const size = modules.size + 8
  const mm = (cm * 10 * size / modules.size).toFixed(3) + 'mm'
  let path = ''
  for (let y=0; y<modules.size; y++) {
    for (let x=0; x<modules.size; x++) {
      if (modules.get(y,x)) path += 'M' + (x+4) + ' ' + (y+4) + 'h1v1h-1z'
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${mm}" height="${mm}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${path}"/></svg>`
}
