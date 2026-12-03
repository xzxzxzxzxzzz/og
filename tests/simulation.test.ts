import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, STEP, type Events } from '../src/simulation.ts'
import { arsenal, equip, reload, trigger, updateWeapon, damageFor } from '../src/weapons.ts'
import { blankCommand } from '../src/network.ts'
import { move, trace } from '../src/physics.ts'
import { intersectActor } from '../src/hit-volume.ts'
import { navX, navZ, route } from '../src/navigation.ts'
import type { Settings } from '../src/settings.ts'

const settings={primary:'ridge',secondary:'hush',duration:1,bots:7,difficulty:1} as Settings
const noop=()=>{}
const events: Events={shot:noop,hit:noop,step:noop,reload:noop,end:noop}
const body=(x: number,z: number)=>({ x,y:0,z,vx:0,vy:0,vz:0,grounded:true,crouched:false })
const nearly=(a: number,b: number,error=.02)=>assert.ok(Math.abs(a-b)<error,`${a} != ${b}`)

test('fixed-step movement stops at walls and slides along free axes',()=>{
  const p=body(29,25)
  for(let i=0;i<120;i++) move(p,1,-.45,4.6,false,false,STEP)
  assert.ok(p.x<=29.51)
  assert.ok(p.z<24)
  assert.equal(p.y,0)
})

test('jump lands and stair steps reach the mezzanine',()=>{
  const p=body(5,27)
  move(p,0,0,4.6,true,false,STEP)
  let peak=0
  for(let i=0;i<120;i++) { move(p,0,0,4.6,false,false,STEP); peak=Math.max(p.y,peak) }
  assert.ok(peak>.85 && peak<1.1)
  assert.equal(p.y,0)
  const stair=body(20,10.4)
  for(let i=0;i<240;i++) move(stair,0,-1,3.5,false,false,STEP)
  nearly(stair.y,2.23)
})

test('movement integration is consistent at supported simulation step sizes',()=>{
  const p=body(1,30), q=body(1,30)
  for(let i=0;i<30;i++) move(p,1,0,4.6,false,false,1/60)
  for(let i=0;i<60;i++) move(q,1,0,4.6,false,false,1/120)
  nearly(p.x,q.x,.025)
})

test('magazine capacity, reserve, firing interval, reload cancellation and damage falloff',()=>{
  const a=arsenal('ridge')
  assert.equal(trigger(a,0),true)
  assert.equal(trigger(a,.01),false)
  assert.equal(a.ammo.ridge.rounds,29)
  assert.equal(reload(a,.2),true)
  assert.equal(trigger(a,.8),false)
  equip(a,'hush',1)
  assert.equal(a.reloadAt,0)
  assert.equal(trigger(a,1.1),false)
  equip(a,'ridge',2)
  assert.equal(reload(a,2.4),true)
  updateWeapon(a,5)
  assert.deepEqual(a.ammo.ridge,{rounds:30,reserve:89})
  assert.ok(damageFor('ridge',true,10)>100)
  assert.ok(damageFor('ridge',false,75)<damageFor('ridge',false,12))
})

test('world ray blocks shots through cover and floors',()=>{
  assert.ok(trace(0,1,4,0,0,-1,30)<4)
  nearly(trace(4,3,27,0,-1,0,10),3)
  assert.equal(trace(0,1.62,27,0,0,-1,1),1)
})

test('practice headshots register, score and respawn stationary targets',()=>{
  let headshot=false
  const m=new Match('practice',settings,{...events,hit(_f,_v,head,dead){headshot=head&&dead}},()=>.5)
  const target=m.fighters[1], command=blankCommand()
  command.yaw=Math.atan2(-target.x,m.player.z-target.z)
  command.pressFire=true
  m.step(command)
  assert.equal(headshot,true)
  assert.equal(m.scores[0],1)
  assert.equal(target.hp,0)
  for(let i=0;i<200;i++) m.step(blankCommand())
  assert.equal(target.hp,100)
  assert.equal(target.x,-4)
  assert.equal(m.player.hp,100)
})

test('walls occlude fighters and teammates block damage',()=>{
  const command={...blankCommand(),pressFire:true}
  const blocked=new Match('practice',settings,events,()=>.5)
  Object.assign(blocked.player,{x:-22,z:24})
  Object.assign(blocked.fighters[1],{x:-22,z:17})
  blocked.step(command)
  assert.equal(blocked.fighters[1].hp,100)
  const shared=new Match('match',settings,events,()=>.5)
  Object.assign(shared.fighters[2],{x:0,z:27})
  Object.assign(shared.fighters[1],{x:0,z:26})
  shared.step(command)
  assert.equal(shared.fighters[1].hp,100)
  assert.equal(shared.fighters[2].hp,100)
})

test('navigation reaches a different building through walkable cells',()=>{
  const path: number[]=[]
  route(-18,15,18,-15,path)
  assert.ok(path.length>=20)
  nearly(navX(path[0]),18,1)
  nearly(navZ(path[0]),-15,1)
})

test('bots traverse, fire, score and run a full timed match',()=>{
  let shots=0, finish=0
  let state=1209
  const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const m=new Match('match',settings,{...events,shot(f){if(f.bot) shots++},end(){finish++}},rng)
  const x=m.fighters[1].x,z=m.fighters[1].z
  const idle=blankCommand()
  for(let i=0;i<1200;i++) m.step(idle)
  assert.ok(Math.hypot(x-m.fighters[1].x,z-m.fighters[1].z)>1.5)
  for(let i=0;i<6200;i++) m.step(idle)
  assert.ok(shots>30,`Only ${shots} bot shots`)
  assert.ok(m.scores[0]+m.scores[1]>1)
  assert.equal(m.ended,true)
  assert.equal(finish,1)
})

test('knife attacks respect reach and body hit damage',()=>{
  const m=new Match('practice',settings,events,()=>.5)
  const victim=m.fighters[1]
  Object.assign(victim,{x:0,z:25.5})
  m.step({...blankCommand(),weapon:'blade',pitch:-.28})
  for(let i=0;i<62;i++) m.step(blankCommand())
  m.step({...blankCommand(),pressFire:true})
  assert.equal(victim.hp,100)
  victim.z=26.6
  for(let i=0;i<61;i++) m.step(blankCommand())
  m.step({...blankCommand(),pressFire:true})
  assert.equal(victim.hp,48)
})

test('semi-automatic pistols require a new fire press',()=>{
  const m=new Match('practice',{...settings,primary:'hush'},events,()=>.5)
  m.step({...blankCommand(),fire:true,pressFire:true})
  for(let i=0;i<180;i++) m.step({...blankCommand(),fire:true})
  assert.equal(m.player.arm.ammo.hush.rounds,11)
  m.step({...blankCommand(),fire:true,pressFire:true})
  assert.equal(m.player.arm.ammo.hush.rounds,10)
})

test('hit volumes follow yaw and exclude corners around the head',()=>{
  const actor={...body(0,0),yaw:0}
  const hit={distance:Infinity,head:false}
  const straight={x:.148,y:1.732,z:4,dx:0,dy:0,dz:-1}
  intersectActor(straight,actor,10,hit)
  assert.equal(hit.distance,Infinity)
  intersectActor({...straight,x:0,y:1.62},actor,10,hit)
  assert.ok(hit.head)
  intersectActor({...straight,x:.24,y:1.14},actor,10,hit)
  assert.ok(Number.isFinite(hit.distance))
  assert.equal(hit.head,false)
  actor.yaw=Math.PI/2
  intersectActor({...straight,x:.24,y:1.14},actor,10,hit)
  assert.equal(hit.distance,Infinity)
})

test('inspection is cosmetic and cancels immediately when firing or switching',()=>{
  const m=new Match('practice',settings,events,()=>.5)
  m.step({...blankCommand(),inspect:true})
  assert.ok(m.player.inspectUntil>m.time)
  assert.equal(m.player.arm.ammo.ridge.rounds,30)
  m.step({...blankCommand(),pressFire:true})
  assert.equal(m.player.inspectUntil,0)
  assert.equal(m.player.arm.ammo.ridge.rounds,29)
  m.step({...blankCommand(),inspect:true})
  assert.ok(m.player.inspectUntil>m.time)
  m.step({...blankCommand(),weapon:'hush'})
  assert.equal(m.player.inspectUntil,0)
})

test('a sidearm tap shortly before recovery is held until the next legal shot',()=>{
  const m=new Match('practice',{...settings,primary:'hush'},events,()=>.5)
  m.step({...blankCommand(),pressFire:true})
  for (let i=0;i<19;i++) m.step(blankCommand())
  m.step({...blankCommand(),pressFire:true})
  assert.equal(m.player.arm.ammo.hush.rounds,11)
  for (let i=0;i<40;i++) m.step(blankCommand())
  assert.equal(m.player.arm.ammo.hush.rounds,10)
})
