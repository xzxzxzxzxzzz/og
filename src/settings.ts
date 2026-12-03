import type { WeaponId } from './weapons.ts'
import { primaryChoices } from './weapons.ts'

export const hudIds = ['move','fire','jump','crouch','reload','switch','scope','interact','fireAlt'] as const
export type HudId = typeof hudIds[number]
export interface HudPosition { x: number; y: number; scale: number }
const positions: Record<HudId,HudPosition> = {
  move:{x:12,y:78,scale:1},fire:{x:91,y:53,scale:1},jump:{x:92,y:73,scale:1},
  crouch:{x:83,y:79,scale:1},reload:{x:74,y:82,scale:1},switch:{x:66,y:88,scale:1},scope:{x:87,y:33,scale:1},interact:{x:71,y:60,scale:1},fireAlt:{x:25,y:51,scale:.85},
}
const defaults = {
  horizontal:1, vertical:.8, scopeSensitivity:.48, fireAim:0, leftFire:false, scopeMode:'Toggle', gyro:false, gyroSensitivity:1,
  buttonSize:1, joystickSize:1, opacity:.66, crossSize:7, crossDynamic:true, crossColor:'#f3f1db', crossOpacity:.9,
  preset:'Medium', fps:120, scale:.85, dynamic:true, shadows:1, textures:1, antialias:false, effects:1, fpsCounter:true, diagnostics:false,
  master:.65, gun:.72, steps:.53, ui:.6, difficulty:1, bots:7, duration:5, fov:72, team:0, botReaction:1,botAccuracy:1,
  rangeDistance:9,rangeMoving:false,rangeUnlimited:false,
  primary:'ridge' as WeaponId, secondary:'hush' as WeaponId, positions,
}
export type Settings = typeof defaults
const key = 'harborline.settings.v1'
const ranges: Partial<Record<keyof Settings,readonly [number,number]>> = {
  horizontal:[.2,3],vertical:[.2,3],scopeSensitivity:[.2,1.25],fireAim:[0,1.5],gyroSensitivity:[.2,3],buttonSize:[.55,1.5],joystickSize:[.55,1.5],
  opacity:[.2,1],crossSize:[3,18],crossOpacity:[.15,1],scale:[.5,1.25],master:[0,1],
  gun:[0,1],steps:[0,1],ui:[0,1],fov:[55,90],botAccuracy:[.5,2],botReaction:[.5,2],
}
const choices: Partial<Record<keyof Settings,readonly (number|string)[]>> = {
  scopeMode:['Toggle','Hold','Release'],preset:['Low','Medium','High','Custom'],fps:[0,30,60,120],
  shadows:[0,1,2],textures:[0,1,2],effects:[0,1,2],difficulty:[0,1,2],
  bots:[0,1,3,5,7,9,11],duration:[1,3,5,8,12],team:[0,1],rangeDistance:[9,14,18],
}
export function load(): Settings {
  const result = structuredClone(defaults)
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!value || typeof value !== 'object') return result
    for (const k of Object.keys(defaults) as (keyof Settings)[]) {
      if (k === 'positions' || typeof defaults[k] !== typeof value[k]) continue
      if (k === 'primary' && !primaryChoices.includes(value[k])) continue
      if (k === 'secondary' && !['hush','marshal'].includes(value[k])) continue
      const range=ranges[k], allowed=choices[k]
      if (allowed && !allowed.includes(value[k])) continue
      if (k==='crossColor' && !/^#[0-9a-f]{6}$/i.test(value[k])) continue
      const candidate=range ? Math.max(range[0],Math.min(range[1],value[k])) : value[k]
      Object.assign(result,{[k]:candidate})
    }
    for (const id of hudIds) {
      const p = value.positions?.[id]
      if (p && [p.x,p.y,p.scale].every(Number.isFinite)) {
        result.positions[id] = { x:Math.max(4,Math.min(96,p.x)), y:Math.max(6,Math.min(94,p.y)), scale:Math.max(.65,Math.min(1.45,p.scale)) }
      }
    }
  } catch { /* Storage can be unavailable in private browsers. */ }
  return result
}
export function save(settings: Settings) {
  try { localStorage.setItem(key,JSON.stringify(settings)) } catch { /* Settings remain in memory. */ }
}
export function resetHud(settings: Settings) { settings.positions = structuredClone(positions) }
export function preset(settings: Settings,name: string) {
  const low = name === 'Low', high = name === 'High'
  Object.assign(settings,{
    preset:name, scale:low ? .65 : high ? 1 : .85,
    textures:low ? 0 : high ? 2 : 1,
    shadows:low ? 0 : high ? 2 : 1,
    antialias:high,effects:low ? 0 : high ? 2 : 1,
  })
}
