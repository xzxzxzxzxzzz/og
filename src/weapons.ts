export interface Weapon {
  name: string; category: string; capacity: number; reserve: number; interval: number
  reload: number; speed: number; damage: number; head: number; range: number
  spread: number; moveSpread: number; recoil: readonly number[]
  rise: number; automatic: boolean; drop: number; pellets?: number
}
export const weapons = {
  ridge: { name:'Ridge 47', category:'Assault rifle', capacity:30, reserve:90, interval:.106, reload:2.32, speed:4.65, damage:36, head:3.2, range:80, spread:.003, moveSpread:.032, recoil:[0,.12,-.28,.32,.53,.8,.3,-.32,-.6,-.72], rise:.023, automatic:true, drop:.005 },
  patrol: { name:'Patrol M4', category:'Assault rifle', capacity:30, reserve:90, interval:.086, reload:2.14, speed:4.82, damage:31, head:3.35, range:80, spread:.0025, moveSpread:.026, recoil:[0,-.16,.17,.38,.61,.14,-.4,-.55], rise:.018, automatic:true, drop:.0045 },
  vector: { name:'Vector A3', category:'Bullpup rifle', capacity:30, reserve:90, interval:.095, reload:2.52, speed:4.49, damage:32, head:3.3, range:83, spread:.002, moveSpread:.028, recoil:[0,.16,-.21,-.4,.65,.52,.3,-.3], rise:.019, automatic:true, drop:.0038 },
  hush: { name:'Hush 12', category:'Sidearm', capacity:12, reserve:48, interval:.212, reload:1.52, speed:5.14, damage:30, head:3.2, range:50, spread:.0036, moveSpread:.018, recoil:[.1,-.25,.16], rise:.024, automatic:false, drop:.0105 },
  marshal: { name:'Marshal .50', category:'Heavy sidearm', capacity:7, reserve:35, interval:.381, reload:1.87, speed:4.96, damage:52, head:2.45, range:63, spread:.0038, moveSpread:.037, recoil:[.1,.43,-.25], rise:.048, automatic:false, drop:.008 },
  overlook: { name:'Overlook', category:'Sniper rifle', capacity:5, reserve:20, interval:1.23, reload:2.95, speed:4.05, damage:105, head:2, range:115, spread:.022, moveSpread:.055, recoil:[.13,-.07], rise:.054, automatic:false, drop:.002 },
  dock: { name:'Dock K9', category:'Submachine gun', capacity:30, reserve:90, interval:.078, reload:2.03, speed:5.02, damage:25, head:3.5, range:56, spread:.007, moveSpread:.019, recoil:[.07,-.24,.2,.44,-.3], rise:.015, automatic:true, drop:.021 },
  breaker: { name:'Breaker 12', category:'Pump shotgun', capacity:7, reserve:28, interval:.83, reload:3.12, speed:4.78, damage:17, head:1.25, range:33, spread:.052, moveSpread:.021, recoil:[0,.13,-.17], rise:.056, automatic:false, drop:.04, pellets:8 },
  blade: { name:'Field Knife', category:'Melee', capacity:0, reserve:0, interval:.48, reload:0, speed:5.52, damage:52, head:1.65, range:2.05, spread:0, moveSpread:0, recoil:[0], rise:0, automatic:true, drop:0 },
} as const satisfies Record<string,Weapon>
export type WeaponId = keyof typeof weapons
export const weaponIds=Object.keys(weapons) as WeaponId[]
export const sidearms: readonly WeaponId[]=['hush','marshal']
export const primaryChoices=weaponIds.filter(id=>id!=='blade')
export const defusePrices={
  ridge:2600,patrol:2800,vector:3200,hush:0,marshal:700,overlook:4500,dock:1450,breaker:1750,
} as const satisfies Partial<Record<WeaponId,number>>
export type Purchasable=keyof typeof defusePrices|'armor'

export interface Magazine { rounds: number; reserve: number }
export interface Arsenal {
  id: WeaponId; ammo: Record<WeaponId,Magazine>; ready: number; reloadAt: number
  switchAt: number; last: number; chain: number
}
export function arsenal(id: WeaponId): Arsenal {
  const ammo = {} as Arsenal['ammo']
  for (const key of weaponIds) ammo[key] = { rounds: weapons[key].capacity, reserve: weapons[key].reserve }
  return { id,ammo,ready:0,reloadAt:0,switchAt:0,last:-10,chain:0 }
}
export function equip(arm: Arsenal,id: WeaponId,time: number) {
  if (arm.id === id) return
  arm.id = id; arm.reloadAt = 0; arm.switchAt = time+.28
  arm.ready = arm.switchAt; arm.chain = 0; arm.last = -10
}
export function reload(arm: Arsenal,time: number) {
  const w = weapons[arm.id], mag = arm.ammo[arm.id]
  if (arm.reloadAt || arm.switchAt > time || !mag.reserve || mag.rounds >= w.capacity) return false
  arm.reloadAt = time+w.reload
  return true
}
export function updateWeapon(arm: Arsenal,time: number) {
  if (!arm.reloadAt || time < arm.reloadAt) return
  const mag = arm.ammo[arm.id]
  const count = Math.min(weapons[arm.id].capacity-mag.rounds,mag.reserve)
  mag.rounds += count; mag.reserve -= count; arm.reloadAt = 0
}
export function trigger(arm: Arsenal,time: number) {
  if (time < arm.ready || arm.reloadAt || (arm.id !== 'blade' && arm.ammo[arm.id].rounds <= 0)) return false
  if (arm.id !== 'blade') arm.ammo[arm.id].rounds--
  const weapon = weapons[arm.id]
  const sustained=time-arm.last<=Math.max(.29,weapon.interval*1.3)
  const onSchedule=sustained && time-arm.ready<=.018
  arm.chain=sustained ? arm.chain+1 : 0
  arm.last=time
  arm.ready=(onSchedule ? arm.ready : time)+weapon.interval
  return true
}
export function damageFor(id: WeaponId,head: boolean,distance: number) {
  const w = weapons[id]
  return Math.round(w.damage*(head ? w.head : 1)*Math.max(.49,1-Math.max(0,distance-12)*w.drop))
}
