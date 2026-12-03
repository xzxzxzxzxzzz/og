import { height, rayBox, type Body } from './physics.ts'

export interface ShotRay { x: number; y: number; z: number; dx: number; dy: number; dz: number }
export interface HitVolume { distance: number; head: boolean }

function rayEllipsoid(x: number,y: number,z: number,dx: number,dy: number,dz: number,limit: number) {
  const a=dx*dx+dy*dy+dz*dz
  const b=x*dx+y*dy+z*dz
  const c=x*x+y*y+z*z-1
  if (c<=0) return 0
  const discriminant=b*b-a*c
  if (discriminant<0 || b>=0) return Infinity
  const t=(-b-Math.sqrt(discriminant))/a
  return t<=limit ? t : Infinity
}

/** Intersect the visible head and yaw-aligned upper and lower body within the unobstructed ray. */
export function intersectActor(ray: ShotRay,actor: Body & { yaw: number },limit: number,result: HitVolume) {
  result.distance=Infinity; result.head=false
  const offsetX=ray.x-actor.x,offsetZ=ray.z-actor.z
  const horizontal=ray.dx*ray.dx+ray.dz*ray.dz
  const near=horizontal ? Math.max(0,Math.min(limit,-(offsetX*ray.dx+offsetZ*ray.dz)/horizontal)) : 0
  if ((offsetX+near*ray.dx)**2+(offsetZ+near*ray.dz)**2>.49) return
  const s=Math.sin(actor.yaw), c=Math.cos(actor.yaw)
  const x=offsetX*c-offsetZ*s, z=offsetX*s+offsetZ*c, y=ray.y-actor.y
  const dx=ray.dx*c-ray.dz*s, dz=ray.dx*s+ray.dz*c
  const h=height(actor), shoulder=h-.26, waist=actor.crouched?.46:.85
  const head=rayEllipsoid(x/.161,(y-h+.137)/.138,z/.145,dx/.161,ray.dy/.138,dz/.145,limit)
  const chest=rayBox(x,y,z,dx,ray.dy,dz,0,(shoulder+waist)*.5,-.022,.54,shoulder-waist,.39,limit)
  const legs=rayBox(x,y,z,dx,ray.dy,dz,0,waist*.48,.006,.389,waist,.31,Math.min(limit,chest))
  result.distance=Math.min(head,chest,legs)
  result.head=head<chest&&head<legs
}
