import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import QRCode from 'qrcode'
import { PNG } from 'pngjs'
import { generateDeviceQR, generateSpatialQR } from '../src/utils/qr-protocol.ts'

// Exercise the production worker including its bundled decoder and message boundary.
const folder = new URL('../dist/assets/',import.meta.url)
const worker = readdirSync(folder).find(name => /^qr-worker-.*\.js$/.test(name))
assert.ok(worker, 'Run npm run build before running the worker tests')
const code = readFileSync(new URL(worker,folder),'utf8')
const ac = generateDeviceQR('ac-001','air_conditioner','客厅空调')
const spot = generateSpatialQR('spot-001','巷口大树','南京老城区的银杏树下')

function decode(width,height,markers,invert = false) {
  const data = new Uint8ClampedArray(width*height*4)
  const bg = invert ? 0 : 255
  data.fill(bg)
  for (let i=3; i<data.length; i+=4) data[i]=255
  for (const [value,cx,cy,step] of markers) {
    const {modules} = QRCode.create(value,{errorCorrectionLevel:'M'})
    const size=modules.size*step
    for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
      if (!modules.get(Math.floor(y/step),Math.floor(x/step))) continue
      const idx = ((cy+y-Math.floor(size/2))*width+cx+x-Math.floor(size/2))*4
      data.fill(255-bg,idx,idx+3)
    }
  }
  return decodeFrame(data,width,height)
}

function decodeFrame(data,width,height) {
  let response
  const self = {postMessage: msg => {response = msg}}
  runInNewContext(code,{self,Uint8ClampedArray})
  self.onmessage({data:{type:'decode', id:1, data, width, height}})
  assert.equal(response.id,1)
  assert.equal(response.type,'result')
  return response.codes
}

for (const [width,height] of [[960,540],[540,960]]) {
  test('decode two markers and return full-frame coordinates at ' + width + ' × ' + height, () => {
    const markers = width > height ? [[ac,275,255,3],[spot,638,255,3]] : [[ac,255,275,3],[spot,255,638,3]]
    const result = decode(width,height,markers)
    assert.equal(result.length,2)
    for (const [value,cx,cy] of markers) {
      const {location:l} = result.find(item => item.data === value)
      assert.ok(Math.abs((l.topLeftCorner.x+l.bottomRightCorner.x)/2-cx)<3)
      assert.ok(Math.abs((l.topLeftCorner.y+l.bottomRightCorner.y)/2-cy)<3)
    }
  })
}

test('inverted QR and blank input', () => {
  assert.equal(decode(400,400,[[ac,200,200,5]],true)[0].data,ac)
  assert.equal(decode(320,240,[]).length,0)
})

// Replay the pixels published in the README, including perspective, HUD and
// antialiasing. Do not rely on pre-supplied detections or test-only crop boxes.
for (const [scene,expected] of Object.entries({
  wall:['device/ac-001'], angle:['device/ac-001'], ac:['device/ac-001'],
  dual:['device/nas-001','device/speaker-001'], messages:['spatial/spot-002'],
  schedule:[],
})) {
  test('decode Android capture / ' + scene, () => {
    const file = new URL('../ar-claw-' + scene + '.png',import.meta.url)
    const {width,height,data} = PNG.sync.read(readFileSync(file))
    const codes = decodeFrame(new Uint8ClampedArray(data),width,height)
    const actual = Array.from(codes, c => c.data).sort()
    assert.deepEqual(actual, expected.map(key => 'ar-agent://' + key))
  })
}
