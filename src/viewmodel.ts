import type { WeaponModel } from './models.ts'
import type { Fighter } from './simulation.ts'
import { weapons } from './weapons.ts'

const clamp=(v: number)=>Math.max(0,Math.min(1,v))
function smooth(from: number,to: number,v: number) {
  const t=clamp((v-from)/(to-from))
  return t*t*(3-2*t)
}

export function poseWeapon(model: WeaponModel,f: Fighter,time: number,fov: number,aspect: number) {
  const id=f.arm.id, since=time-f.arm.last, weapon=weapons[id]
  const speed=Math.min(1,Math.hypot(f.vx,f.vz)/weapon.speed)
  const walk=f.grounded ? speed : speed*.12
  const sway=Math.sin(f.gait*2.85), rise=Math.cos(f.gait*5.7)
  // Underdamped viewmodel recovery is cosmetic and leaves the shot ray unchanged.
  const decay=id==='overlook'?12:model.sidearm?24:19
  const recoil=Math.exp(-since*decay)*Math.cos(since*25)*(model.sidearm?.037:.049)
  const swing=id==='blade'?Math.sin(clamp(since/.34)*Math.PI)*Math.exp(-since*1.4):0
  const draw=1-smooth(0,.31,.31-Math.max(0,f.arm.switchAt-time))
  const progress=f.arm.reloadAt ? clamp(1-(f.arm.reloadAt-time)/weapon.reload) : 0
  const expose=smooth(.01,.23,progress)-smooth(.70,.99,progress)
  const strip=smooth(.14,.41,progress)-smooth(.44,.73,progress)
  const rack=smooth(.72,.80,progress)-smooth(.82,.96,progress)
  const inspect=f.inspectUntil>time ? 1-(f.inspectUntil-time)/1.75 : 0
  const roll=smooth(0,.24,inspect)-smooth(.71,1,inspect)
  const lean=Math.max(-1,Math.min(1,f.strafe/weapon.speed))
  const projection=Math.tan(fov*Math.PI/360)/Math.tan(68*Math.PI/360)
  const x=(model.sidearm?.129:.184)+Math.max(0,Math.min(.047,(aspect-1.34)*.072))
  model.group.scale.set(projection,projection,1)
  model.group.position.set(projection*(x+sway*walk*.013+lean*.014-roll*.112-expose*.024),
    projection*(-.215+rise*.013*walk-expose*.073-draw*.122-swing*.036+roll*.078),-.395+recoil+draw*.08-swing*.125+roll*.035)
  model.group.rotation.set(.012-recoil*1.25-expose*.32-draw*.56+roll*.09+.037*f.landing,
    -.085+lean*.025+swing*.93-roll*.72-expose*.26,.025+sway*walk*.028+expose*.48+roll*.76)
  model.magazine.position.copy(model.magHome)
  model.magazine.position.x-=strip*.053
  model.magazine.position.y-=strip*.197
  model.magazine.position.z+=strip*.048
  model.magazine.rotation.set(-strip*.41,strip*.28,strip*-.27)
  model.magazine.visible=id==='breaker' ? strip>.23&&strip<.89 : strip<.92
  const pump=id==='breaker' ? smooth(.055,.16,since)-smooth(.20,.38,since) : 0
  model.action.position.z=recoil*(model.sidearm?1.4:.48)+.069*rack+.125*pump
  model.support.position.copy(model.supportHome)
  model.support.position.x+=expose*.024-strip*.053+rack*.047
  model.support.position.y-=strip*.235+expose*.036-rack*.065
  model.support.position.z+=(model.magHome.z-model.supportHome.z)*expose+.045*strip+rack*.045+.125*pump
  model.support.rotation.set(.26*strip-expose*.18,rack*.39,-expose*.30-strip*.27)
  model.group.visible=!f.scope
  return since
}
