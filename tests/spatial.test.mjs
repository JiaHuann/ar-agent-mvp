import test from 'node:test'
import assert from 'node:assert/strict'
import { screenRotation, smoothRotation, hoverTransform } from '../src/utils/orientation.ts'
import { HOLD_MS, MarkerTracker, coverProjection, measureMarker, markerKey } from '../src/utils/marker-tracker.ts'
import { getPhysicalSize, parseQRProtocol } from '../src/utils/qr-protocol.ts'
import { reconcilePanels } from '../src/store/panelScene.ts'
import { todayRows, exampleDay, scheduleLookup } from '../src/store/schedule.ts'

const rotate = (alpha = 0, beta = 0, gamma = 0, angle = 0) => screenRotation({alpha,beta,gamma},angle)
const offset = (current, reference = rotate()) => hoverTransform(reference, current, 960, 540)
const close = (n, expected = 0) => assert.ok(Math.abs(n-expected) < 1e-6, n + ' ≠ ' + expected)

test('three independent rotation axes and the landscape screen frame', () => {
  const roll = offset(rotate(5))
  close(roll.roll, 5)
  close(roll.x)
  close(roll.y)
  const pitch = offset(rotate(0,4)), yaw = offset(rotate(0,0,4))
  assert.ok(pitch.y > 0 && yaw.x > 0)
  close(pitch.x)
  close(yaw.y)
  const landscape = offset(rotate(0,4,0,90), rotate(0,0,0,90))
  close(landscape.y)
  close(landscape.x,pitch.y)
})

test('smoothing crosses north via the short path and large turns stay bounded', () => {
  const mid = smoothRotation(rotate(359), rotate(1), 0.5)
  close(Math.hypot(...mid), 1)
  close(offset(mid).roll)
  const {x,y,roll} = offset(rotate(80,75,60))
  assert.ok(Math.abs(x) <= 96 && Math.abs(y) <= 72 && Math.abs(roll) <= 14)
})

const marker = (type, x = 0, timestamp = 0) => measureMarker({
  data: 'ar-agent://' + type + '/1?size=12',
  location: {
    topLeftCorner: {x,y:0}, topRightCorner: {x:x+30,y:0},
    bottomLeftCorner: {x,y:30}, bottomRightCorner: {x:x+30,y:30},
  },
}, 2, 2, timestamp)

test('QR protocol filters invalid identities and converts centimetres to metres', () => {
  for (const raw of ['https://example.com', 'ar-agent://device/', 'ar-agent://spatial/a/b', 'ar-agent://device/__proto__']) {
    assert.equal(markerKey(raw),null)
  }
  close(getPhysicalSize(parseQRProtocol(marker('device').data)), 0.12)
  close(getPhysicalSize(parseQRProtocol('ar-agent://device/ac?size=Infinity')),0.1)
})

test('pose uses edge length, then applies the same centered cover crop as the camera', () => {
  const m = marker('device', 10)
  assert.equal(m.size,60)
  assert.deepEqual(m.center,{x:50,y:30})
  const project = coverProjection(1600,900,1000,900)
  assert.deepEqual(project({x:800,y:450}),{x:500,y:450})
  assert.deepEqual(project({x:0,y:0}),{x:-300,y:0})
})

test('identity survives motion, separates types, keeps the largest duplicate and expires without refresh', () => {
  const tracker = new MarkerTracker()
  const ac = marker('device'), spot = marker('spatial')
  assert.deepEqual(tracker.update([ac,{...ac,size:25},spot],0),[ac,spot])
  const moved = marker('device',200,50)
  assert.deepEqual(tracker.update([moved],50),[moved,spot])
  assert.deepEqual(tracker.update([],HOLD_MS-1),[moved,spot])
  assert.deepEqual(tracker.update([],HOLD_MS),[moved])
  assert.deepEqual(tracker.update([],HOLD_MS+50),[])
})

test('reordering markers does not switch focus or reopen dismissed cards', () => {
  let id = 0
  const pose = {screenPosition:{x:0.2,y:0.4},panelRotationX:0,panelRotationY:0}
  const scene = {
    previous:[], width:960, focus:null, dismissed:new Set(), nextId:()=>String(++id),
    detections:[marker('device'),marker('spatial')],
    decisions:[
      {payload:{type:'device_panel',device:{id:'1',pose}}},
      {payload:{type:'spatial_messages',anchorQrId:'1',pose}},
    ],
  }
  const {panels} = reconcilePanels(scene)
  assert.deepEqual(panels[0].position,{x:20,y:40})
  const focused = {...panels[0], expanded:true}
  const next = {...scene,previous:[focused,panels[1]],focus:focused.id,decisions:scene.decisions.toReversed()}
  const reordered = reconcilePanels(next)
  assert.equal(reordered.added,undefined)
  assert.equal(reordered.panels[1].id,focused.id)
  assert.equal(reordered.panels[1].expanded,true)
  assert.deepEqual(reconcilePanels({...next,decisions:[],detections:[]}).panels,[focused])
  assert.equal(reconcilePanels({...next,dismissed:new Set(['spatial/1'])}).panels.length,1)
})

test('local agenda uses a half-open calendar day, sorts by time, and supports offline lookup', () => {
  const date = new Date(2026, 6, 10, 15)
  const meeting = (h,title) => {
    const startTime = new Date(date).setHours(h,0,0,0)
    return {title,startTime,endTime:startTime+30*60000,location:'实验室'}
  }
  const rows = todayRows([meeting(24,'明天'),meeting(10,'评审'),meeting(-1,'昨天'),meeting(0,'交接')],date)
  assert.deepEqual(rows.map(r=>r.icon),['00:00','10:00'])
  assert.equal(rows[1].subtitle,'实验室 · 30 分钟')
  assert.equal(scheduleLookup(exampleDay[1]).answer,'14:30 开始 · 实验室 · 45 分钟')
})
