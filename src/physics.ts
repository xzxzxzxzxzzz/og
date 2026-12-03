import { boxes, type Box } from './map.ts'
import { movement } from './tuning.ts'

const size = 5
const board = new Map<number, Box[]>()
const cell = (x: number,z: number) => x+z*256
for (const box of boxes) {
  if (!box.solid) continue
  for (let z = Math.floor((box.z-box.d/2)/size); z <= Math.floor((box.z+box.d/2)/size); z++) {
    for (let x = Math.floor((box.x-box.w/2)/size); x <= Math.floor((box.x+box.w/2)/size); x++) {
      const key = cell(x,z)
      let row = board.get(key)
      if (!row) board.set(key,row = [])
      row.push(box)
    }
  }
}
export interface Body {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number; grounded: boolean; crouched: boolean
}
export const height = (body: Body) => body.crouched ? movement.crouchHeight : movement.standingHeight
export const eye = (body: Body) => body.crouched ? movement.crouchEye : movement.standingEye
const { radius,stepHeight }=movement
function overlaps(b: Box,x: number,z: number,r: number) {
  const dx = Math.max(0,Math.abs(x-b.x)-b.w/2)
  const dz = Math.max(0,Math.abs(z-b.z)-b.d/2)
  return dx*dx+dz*dz < r*r
}
function surface(x: number,y: number,z: number,h: number,step: number,r: number=radius) {
  let ground = 0
  for (let cz = Math.floor((z-r)/size); cz <= Math.floor((z+r)/size); cz++) {
    for (let cx = Math.floor((x-r)/size); cx <= Math.floor((x+r)/size); cx++) {
      const row = board.get(cell(cx,cz))
      if (!row) continue
      for (const b of row) {
        const top = b.y+b.h/2
        if (top <= .001 || b.y-b.h/2 >= y+h || !overlaps(b,x,z,r)) continue
        if (top > y+step+.001) return Infinity
        ground = Math.max(ground,top)
      }
    }
  }
  return ground
}
export function walkable(x: number,z: number) {
  return Math.abs(x)<29.45 && Math.abs(z)<32.45 && surface(x,0,z,movement.standingHeight,0,.37) === 0
}
export function move(body: Body, x: number, z: number, speed: number, jump: boolean, crouch: boolean, dt: number) {
  if (crouch || surface(body.x,body.y,body.z,movement.standingHeight,0) !== Infinity) body.crouched = crouch
  const reversing=x*body.vx+z*body.vz<0
  const traction=body.grounded
    ? (!x&&!z ? movement.braking : reversing ? movement.reverseTraction : movement.acceleration)
    : movement.airAcceleration
  const blend = 1-Math.exp(-dt*traction)
  body.vx += (x*speed-body.vx)*blend
  body.vz += (z*speed-body.vz)*blend
  const h = height(body)
  const step = body.grounded ? stepHeight : 0
  const nextX = body.x+body.vx*dt
  const floorX = surface(nextX,body.y,body.z,h,step)
  if (floorX === Infinity || surface(nextX,Math.max(body.y,floorX),body.z,h,0) === Infinity) body.vx = 0
  else { body.x = nextX; body.y = Math.max(body.y,floorX) }
  const nextZ = body.z+body.vz*dt
  const floorZ = surface(body.x,body.y,nextZ,h,step)
  if (floorZ === Infinity || surface(body.x,Math.max(body.y,floorZ),nextZ,h,0) === Infinity) body.vz = 0
  else { body.z = nextZ; body.y = Math.max(body.y,floorZ) }
  if (jump && body.grounded && !body.crouched) body.vy=movement.jumpVelocity
  body.vy-=movement.gravity*dt
  const nextY = Math.max(0,body.y+body.vy*dt)
  const floor = surface(body.x,nextY,body.z,h,body.vy <= 0 ? body.y-nextY+.002 : 0)
  body.grounded = (floor !== Infinity && nextY <= floor) || (floor === Infinity && body.vy <= 0)
  if (floor !== Infinity) body.y = Math.max(floor,nextY)
  if (body.grounded || floor === Infinity) body.vy = 0
}

export function rayBox(ox: number,oy: number,oz: number,dx: number,dy: number,dz: number,
  x: number,y: number,z: number,w: number,h: number,d: number,limit: number) {
  let near = 0
  let far = limit
  if (dx) {
    const a = (x-w/2-ox)/dx, b = (x+w/2-ox)/dx
    near = Math.max(near,Math.min(a,b)); far = Math.min(far,Math.max(a,b))
  } else if (Math.abs(x-ox)>w/2) return Infinity
  if (dy) {
    const a = (y-h/2-oy)/dy, b = (y+h/2-oy)/dy
    near = Math.max(near,Math.min(a,b)); far = Math.min(far,Math.max(a,b))
  } else if (Math.abs(y-oy)>h/2) return Infinity
  if (dz) {
    const a = (z-d/2-oz)/dz, b = (z+d/2-oz)/dz
    near = Math.max(near,Math.min(a,b)); far = Math.min(far,Math.max(a,b))
  } else if (Math.abs(z-oz)>d/2) return Infinity
  return near <= far ? near : Infinity
}
export function trace(ox: number,oy: number,oz: number,dx: number,dy: number,dz: number,limit: number) {
  let best = limit
  if (dy < 0) best = Math.min(best,-oy/dy)
  let cx = Math.floor(ox/size), cz = Math.floor(oz/size)
  const sx = Math.sign(dx), sz = Math.sign(dz)
  const dxStep = dx ? size/Math.abs(dx) : Infinity
  const dzStep = dz ? size/Math.abs(dz) : Infinity
  let tx = dx ? ((cx+(sx>0 ? 1 : 0))*size-ox)/dx : Infinity
  let tz = dz ? ((cz+(sz>0 ? 1 : 0))*size-oz)/dz : Infinity
  for (let i = 0; i < 96; i++) {
    const row = board.get(cell(cx,cz))
    if (row) for (const b of row) {
      best = Math.min(best,rayBox(ox,oy,oz,dx,dy,dz,b.x,b.y,b.z,b.w,b.h,b.d,best))
    }
    if (Math.min(tx,tz) >= best) break
    if (tx < tz) { cx += sx; tx += dxStep }
    else { cz += sz; tz += dzStep }
  }
  return best
}
