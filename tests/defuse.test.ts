import test from 'node:test'
import assert from 'node:assert/strict'
import { Defuse, sites } from '../src/defuse.ts'
import { defuseDefaults } from '../src/tuning.ts'
import { Match, STEP, type Events } from '../src/simulation.ts'
import { move, type Body } from '../src/physics.ts'
import { route, navX, navY, navZ } from '../src/navigation.ts'
import { blankCommand } from '../src/network.ts'
import type { Settings } from '../src/settings.ts'

const settings={primary:'ridge',secondary:'hush',duration:1,bots:7,difficulty:1} as Settings
const shortRules={...defuseDefaults,freeze:.1,plant:.5,disarm:.5,intermission:.1}
const events: Events={shot(){},hit(){},step(){},reload(){},end(){}}
const attack={id:0,team:0 as const,hp:100,x:sites[0].x,y:0,z:sites[0].z}
const defend={id:1,team:1 as const,hp:100,x:sites[0].x,y:0,z:sites[0].z}

test('planting requires a live carrier, a site and uninterrupted hold time',()=>{
  const round=new Defuse(shortRules)
  round.begin(0,[attack,defend])
  assert.equal(round.prompt(attack),undefined)
  round.advance(.1)
  assert.equal(round.prompt({...attack,x:0,z:0}),undefined)
  assert.equal(round.prompt(defend),undefined)
  assert.equal(round.hold(attack,true,.3,.4),undefined)
  round.hold(attack,false,.1,.5)
  assert.equal(round.progress,0)
  assert.equal(round.hold(attack,true,.5,1),'charge-planted')
  assert.equal(round.site?.id,'A')
  assert.equal(round.deadline,41)
})

test('planted round continues after the attackers die and ends on a defuse or detonation',()=>{
  const round=new Defuse(shortRules)
  round.begin(0,[attack,defend])
  round.advance(.1)
  round.hold(attack,true,.5,1)
  round.resolve([0,1],3)
  assert.equal(round.phase,'planted')
  assert.equal(round.hold(defend,true,.5,4),'charge-defused')
  assert.deepEqual(round.result,{winner:1,reason:'defused'})
  round.begin(5,[attack,defend])
  round.advance(6)
  round.hold(attack,true,.5,7)
  assert.equal(round.hold(defend,true,.5,47),undefined)
  round.resolve([0,1],47)
  assert.deepEqual(round.result,{winner:0,reason:'detonated'})
})

test('the charge passes to a nearby attacker and death releases an active disarm',()=>{
  const round=new Defuse(shortRules)
  const teammate={...attack,id:2}
  const otherDefender={...defend,id:3}
  round.begin(0,[attack,defend,teammate,otherDefender])
  round.advance(.1)
  round.drop(attack)
  assert.equal(round.pickUp(defend),false)
  assert.equal(round.pickUp(teammate),true)
  assert.equal(round.carrier,2)
  assert.equal(round.hold(teammate,true,.5,1),'charge-planted')
  round.hold(defend,true,.2,1.2)
  assert.equal(round.interacting,1)
  round.drop(defend)
  assert.equal(round.progress,0)
  assert.equal(round.hold(otherDefender,true,.5,1.7),'charge-defused')
})

test('a freeze prevents movement, equipment costs cash and a win scores one round',()=>{
  const m=new Match('defuse',settings,events,()=>.5,shortRules)
  assert.equal(m.fighters.length,10)
  assert.equal(m.fighters.filter(actor=>actor.team===0).length,5)
  assert.equal(m.player.arm.id,'hush')
  assert.equal(m.purchase(m.player,'ridge'),false)
  assert.equal(m.purchase(m.player,'armor'),true)
  assert.equal(m.player.cash,150)
  assert.equal(m.purchase(m.player,'armor'),false)
  const start=m.player.z
  for (let i=0;i<5;i++) m.step({...blankCommand(),moveZ:1,pressFire:true})
  assert.equal(m.player.z,start)
  assert.equal(m.player.arm.ammo.hush.rounds,12)
  for (const bot of m.fighters) if (bot.team===1) bot.hp=0
  for(let i=0;i<12;i++) m.step(blankCommand())
  assert.equal(m.scores[0],1)
  assert.equal(m.player.cash,3400)
  for(let i=0;i<12;i++) m.step(blankCommand())
  assert.equal(m.defuse?.round,2)
  assert.equal(m.scores[0],1)
})

test('spectating selects alive teammates and sides reverse at the scheduled half',()=>{
  const m=new Match('defuse',settings,events,()=>.5,{...shortRules,half:1,wins:3})
  const start=m.player.z
  m.player.hp=0
  const initial=m.viewActor
  assert.ok(initial.hp>0 && initial.team===m.player.team && initial!==m.player)
  m.nextSpectator()
  assert.notEqual(m.viewActor.id,initial.id)
  for (const bot of m.fighters) if (bot.team===1) bot.hp=0
  for(let i=0;i<35;i++) m.step(blankCommand())
  assert.equal(m.defuse?.round,2)
  assert.equal(m.defuse?.attackers,1)
  assert.ok(m.player.z*start<0)
  assert.equal(m.player.hp,100)
  assert.equal(m.player.cash,800)
})

test('a route can physically take a ground operative to and from the mezzanine',()=>{
  const actor: Body={x:19.9,y:0,z:10.8,vx:0,vy:0,vz:0,grounded:true,crouched:false}
  const path:number[]=[]
  const follow=(x:number,z:number,y:number)=>{
    route(actor.x,actor.z,x,z,path,actor.y,y)
    assert.ok(path.length>0)
    for (let t=0;t<3200 && path.length;t++) {
      const node=path.at(-1)!
      const dx=navX(node)-actor.x,dz=navZ(node)-actor.z,distance=Math.hypot(dx,dz)
      if (distance<.22 && Math.abs(actor.y-navY(node))<.21) path.pop()
      else move(actor,dx/Math.max(.1,distance),dz/Math.max(.1,distance),3.48,false,false,STEP)
    }
    assert.equal(path.length,0)
  }
  follow(20,-2,2.23)
  assert.ok(Math.abs(actor.y-2.23)<.025)
  follow(19.9,10.8,0)
  assert.equal(actor.y,0)
})

test('practice can move targets at the chosen depth and leave the magazine full',()=>{
  const m=new Match('practice',{...settings,rangeMoving:true,rangeUnlimited:true,rangeDistance:14},events,()=>.5)
  assert.equal(m.fighters[1].z,14)
  for(let i=0;i<72;i++) m.step({...blankCommand(),fire:true})
  assert.equal(m.player.arm.ammo.ridge.rounds,30)
  assert.notEqual(m.fighters[1].x,-4)
})

test('a bot uses both the path planner and objective hold to plant on North Quay',()=>{
  const m=new Match('defuse',settings,events,()=>.5,{...shortRules,regulation:70})
  const bot=m.fighters.find(f=>f.bot&&f.team===0)!
  m.defuse!.carrier=bot.id
  for (const other of m.fighters) if (other.bot&&other!==bot) {
    other.bot.target=true
    other.x=other.team===0 ? -28 : 27
    other.z=other.team===0 ? 30 : -30
  }
  for(let i=0;i<7700 && m.defuse!.phase!=='planted';i++) m.step(blankCommand())
  assert.equal(m.defuse!.phase,'planted')
  assert.equal(m.defuse!.site?.id,'B')
})

test('touch scope hold, cancellation and release-to-shoot preserve alternate fire semantics',()=>{
  const m=new Match('practice',{...settings,primary:'overlook',scopeMode:'Release'},events,()=>.5)
  m.step({...blankCommand(),scopeTouch:'hold'})
  assert.equal(m.player.scope,true)
  m.step({...blankCommand(),scopeTouch:'cancel'})
  assert.equal(m.player.scope,false)
  assert.equal(m.player.arm.ammo.overlook.rounds,5)
  m.step({...blankCommand(),scopeTouch:'hold'})
  m.step({...blankCommand(),scopeTouch:'release'})
  assert.equal(m.player.scope,false)
  assert.equal(m.player.arm.ammo.overlook.rounds,4)
})

test('elapsed deadlines are preserved when physics catch-up is capped',()=>{
  const m=new Match('defuse',settings,events,()=>.5,shortRules)
  const p=m.player.z
  m.advanceClock(.5)
  m.step(blankCommand())
  assert.equal(m.defuse?.phase,'live')
  assert.equal(m.tick,1)
  assert.equal(m.player.z,p)
  assert.ok(m.time>.5)
})
