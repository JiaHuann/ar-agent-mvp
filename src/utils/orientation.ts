/** DeviceOrientation uses intrinsic Z-X'-Y'' rotations, in degrees.
 * Quaternions are [w, x, y, z]. The rear camera looks along local -Z.
 */
export type Rotation = readonly [number, number, number, number]
export type Angles = { alpha: number; beta: number; gamma: number }

function multiply([a,b,c,d]: Rotation, [w,x,y,z]: Rotation): Rotation {
  return [
    a*w - b*x - c*y - d*z, a*x + b*w + c*z - d*y,
    a*y - b*z + c*w + d*x, a*z + b*y - c*x + d*w,
  ]
}

const rad = Math.PI / 180
const cos = (angle: number) => Math.cos(angle * rad / 2)
const sin = (angle: number) => Math.sin(angle * rad / 2)

export function screenRotation({alpha, beta, gamma}: Angles, screenAngle: number): Rotation {
  const z: Rotation = [cos(alpha), 0, 0, sin(alpha)]
  const x: Rotation = [cos(beta), sin(beta), 0, 0]
  const y: Rotation = [cos(gamma), 0, sin(gamma), 0]
  const screen: Rotation = [cos(screenAngle), 0, 0, -sin(screenAngle)]
  return multiply(multiply(z, multiply(x, y)), screen)
}

/** Choose the nearer quaternion hemisphere before interpolation (359° → 0°). */
export function smoothRotation(a: Rotation, b: Rotation, gain: number): Rotation {
  const sign = a.reduce((dot, v, i) => dot + v * b[i], 0) < 0 ? -1 : 1
  const q = a.map((v,i) => v + gain * (sign * b[i] - v))
  const n = Math.hypot(...q)
  return [q[0]/n, q[1]/n, q[2]/n, q[3]/n]
}

const limit = (v: number, max: number) => Math.max(-max, Math.min(max, v))

/** Express the original viewing direction and up axis in the new screen frame.
 * Bound the apparent travel to keep controls usable even for large turns.
 */
export function hoverTransform(anchor: Rotation, current: Rotation, width: number, height: number) {
  const [a,b,c,d] = current
  const [w,x,y,z] = multiply([a,-b,-c,-d], anchor)
  const forwardX = -2 * (x*z + w*y)
  const forwardY = -2 * (y*z - w*x)
  const depth = 1 - 2 * (x*x + y*y)
  const upX = 2 * (x*y - w*z)
  const upY = 1 - 2 * (x*x + z*z)
  const focal = width / (2 * Math.tan(30 * rad))
  const scale = focal / Math.max(depth, 0.3)
  return {
    x: limit(forwardX * scale, Math.min(96, width * 0.10)),
    y: limit(-forwardY * scale, Math.min(72, height * 0.14)),
    roll: limit(Math.atan2(upX, upY) / rad, 14),
  }
}
