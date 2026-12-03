import { targets, spawns } from './map.ts'
import { eye, height, move, trace, walkable, type Body } from './physics.ts'
import { intersectActor, type ShotRay, type HitVolume } from './hit-volume.ts'
import { arsenal, equip, reload, trigger, updateWeapon, weapons, damageFor, type Arsenal, type WeaponId } from './weapons.ts'
import { route, navX, navZ } from './navigation.ts'
import type { Command } from './network.ts'
import type { Settings } from './settings.ts'

export const STEP = 1/120
export type Team = 0 | 1
export type Mode = 'match' | 'practice'
const teamNames = [['Hale','Morrow','Reed','Finch','Pike','Wren'],['Vale','Rook','Mills','Cross','Rowe','Bishop']]
const botWeapons: WeaponId[] = ['patrol','ridge','vector','hush','marshal','overlook']
const routes = [[-18,16],[-18,-16],[18,16],[18,-16],[-26,1],[26,1],[-5,8],[5,-8],[0,21],[0,-21],
  [-15,-10],[15,10],[-9.1,9],[9.1,-9]] as const
type Bot = {
  path: number[]; next: number; repath: number; victim: number; seen: number
  direction: number; goal: number; target: boolean; memoryUntil: number; lastX: number; lastZ: number
  nextBurst: number; burst: number; nextStrafe: number; stuckFor: number
}
export interface Fighter extends Body {
  id: number; team: Team; name: string; hp: number; kills: number; deaths: number
  yaw: number; pitch: number; visualEye: number; recoilY: number; recoilX: number
  arm: Arsenal; scope: boolean; respawn: number; shield: number; foot: number; bot?: Bot
  inspectUntil: number; fireQueuedUntil: number; gait: number; landing: number; strafe: number
}
export interface Events {
  shot(actor: Fighter,x: number,y: number,z: number,tx: number,ty: number,tz: number,impact: boolean): void
  step(actor: Fighter,landed?: boolean): void
  reload(actor: Fighter): void
  hit(actor: Fighter,victim: Fighter,head: boolean,killed: boolean): void
  end(): void
}
const angle = (value: number) => Math.atan2(Math.sin(value),Math.cos(value))
const clamp = (amount: number,limit: number) => Math.min(limit,Math.max(-limit,amount))
const ease = (rate: number,dt: number) => 1-Math.exp(-rate*dt)
const makeBot = (target: boolean,seed: number): Bot => ({
  path:[], next:0, repath:0, victim:-1, seen:0, direction:seed%2 ? -1 : 1, goal:seed%routes.length, target,
  memoryUntil:0,lastX:0,lastZ:0,nextBurst:0,burst:0,nextStrafe:0,stuckFor:0,
})

export class Match {
  readonly fighters: Fighter[] = []
  readonly scores: [number,number] = [0,0]
  readonly player: Fighter
  readonly duration: number
  time = 0
  tick = 0
  ended = false
  readonly mode: Mode
  readonly settings: Settings
  private readonly ray: ShotRay={x:0,y:0,z:0,dx:0,dy:0,dz:0}
  private readonly hitVolume: HitVolume={distance:Infinity,head:false}
  private readonly events: Events
  private readonly random: () => number
  constructor(mode: Mode, settings: Settings, events: Events, random = Math.random) {
    this.mode=mode; this.settings=settings; this.events=events; this.random=random
    this.duration = mode === 'practice' ? Infinity : settings.duration*60
    this.player = this.add(0,'You',settings.primary)
    if (mode === 'practice') {
      for (let i = 0; i < targets.length; i++) this.add(1,'Target '+(i+1),'blade',makeBot(true,i))
    } else {
      for (let i = 0; i < settings.bots; i++) {
        const team = (i%2 === 0 ? 1 : 0) as Team
        this.add(team,teamNames[team][Math.floor(i/2)],botWeapons[(i+team)%botWeapons.length],makeBot(false,i))
      }
    }
  }
  private add(team: Team,name: string,id: WeaponId,bot?: Bot) {
    const f: Fighter = {
      id:this.fighters.length,team,name,hp:100,kills:0,deaths:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,
      grounded:true,crouched:false,yaw:0,pitch:0,visualEye:1.62,arm:arsenal(id),scope:false,
      recoilY:0,recoilX:0,respawn:0,shield:0,foot:0,bot,
      inspectUntil:0,fireQueuedUntil:0,gait:0,landing:0,strafe:0,
    }
    this.fighters.push(f)
    this.spawn(f)
    return f
  }
  private spawn(f: Fighter) {
    let index = this.fighters.filter(p=>p.team===f.team).indexOf(f)
    if (f.deaths) {
      let best = -Infinity
      for (let i=0; i<spawns[f.team].length; i++) {
        const [x,z] = spawns[f.team][i]
        let clearance = 1e6
        for (const other of this.fighters) if (other !== f && other.hp>0) {
          const dx=other.x-x, dz=other.z-z, distance=Math.max(.01,Math.hypot(dx,dz))
          let cost=distance
          if (other.team===f.team) cost*=3
          else if (distance<40 && trace(x,1.55,z,dx/distance,0,dz/distance,distance)>distance-.045) cost*=.45
          clearance=Math.min(clearance,cost)
        }
        if (clearance>best) { best=clearance; index=i }
      }
    }
    const spot = f.bot?.target ? targets[f.id-1] : spawns[f.team][index%spawns[f.team].length]
    f.x=spot[0]; f.z=spot[1]; f.y=0; f.hp=100; f.yaw=f.team*Math.PI; f.pitch=0
    f.vx=0; f.vy=0; f.vz=0; f.foot=0; f.recoilX=0; f.recoilY=0
    f.inspectUntil=0; f.fireQueuedUntil=0; f.gait=0; f.landing=0; f.strafe=0
    f.grounded=true; f.crouched=false; f.scope=false; f.visualEye=1.62
    f.arm=arsenal(f.bot ? f.arm.id : this.settings.primary)
    f.shield=f.deaths && !f.bot?.target ? this.time+1.2 : 0
    if (f.bot) {
      f.bot.path.length=0; f.bot.repath=this.time+f.id*.028; f.bot.next=this.time+f.id*.021
      f.bot.victim=-1; f.bot.memoryUntil=0; f.bot.burst=0; f.bot.nextBurst=0; f.bot.stuckFor=0
    }
  }
  step(cmd: Command,dt = STEP) {
    if (this.ended) return
    this.time += dt; this.tick++
    if (this.time >= this.duration) {
      this.ended = true; this.events.end()
      return
    }
    for (const f of this.fighters) {
      if (f.hp <= 0) {
        if (f.respawn <= this.time) this.spawn(f)
        continue
      }
      updateWeapon(f.arm,this.time)
      f.recoilY *= Math.exp(-dt*8.2)
      f.recoilX *= Math.exp(-dt*7.5)
      if (f.bot) this.advanceBot(f,f.bot,dt)
      else this.advancePlayer(f,cmd,dt)
    }
  }
  private advancePlayer(f: Fighter,cmd: Command,dt: number) {
    const aim=f.scope ? this.settings.scopeSensitivity ?? .48 : 1
    f.yaw=angle(f.yaw+cmd.yaw*aim); f.pitch=clamp(f.pitch+cmd.pitch*aim,1.48)
    if (cmd.weapon) {
      if (cmd.weapon !== f.arm.id) { f.scope=false; f.inspectUntil=0; f.fireQueuedUntil=0 }
      equip(f.arm,cmd.weapon,this.time)
    }
    if (cmd.scope && f.arm.id==='overlook' && !f.arm.reloadAt) { f.scope=!f.scope; f.inspectUntil=0 }
    if (cmd.reload) this.startReload(f)
    if (cmd.inspect && !f.scope && !f.arm.reloadAt && f.arm.switchAt<=this.time) f.inspectUntil=this.time+1.75
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
    this.walk(f,cmd.moveX*c-cmd.moveZ*s,-cmd.moveX*s-cmd.moveZ*c,cmd.jump,cmd.crouch,dt)
    if (cmd.pressFire) f.fireQueuedUntil=this.time+.094
    if (f.fireQueuedUntil>=this.time || (cmd.fire && weapons[f.arm.id].automatic)) {
      f.inspectUntil=0
      if (this.fire(f)) f.fireQueuedUntil=0
    }
  }
  private walk(f: Fighter,mx: number,mz: number,jump: boolean,crouch: boolean,dt: number) {
    const speed = weapons[f.arm.id].speed*(crouch ? .57 : f.scope ? .62 : 1)
    const wasAirborne=!f.grounded, falling=f.vy
    move(f,mx,mz,speed,jump,crouch,dt)
    f.visualEye+=(eye(f)-f.visualEye)*ease(23,dt)
    f.landing*=Math.exp(-dt*17)
    f.strafe=f.vx*Math.cos(f.yaw)-f.vz*Math.sin(f.yaw)
    if (wasAirborne && f.grounded && falling<-2.2) {
      f.landing=Math.min(.85,-falling*.135); this.events.step(f,true)
    }
    if (f.grounded) {
      const distance=Math.hypot(f.vx,f.vz)*dt
      f.foot+=distance; f.gait+=distance
    }
    if (f.foot>(crouch ? 1.84 : 1.29)) { f.foot=0; this.events.step(f) }
  }
  private startReload(f: Fighter) {
    if (reload(f.arm,this.time)) { f.scope=false; f.inspectUntil=0; this.events.reload(f) }
  }
  private canSee(f: Fighter,other: Fighter) {
    const x=other.x-f.x,z=other.z-f.z,y=other.y+eye(other)-f.y-eye(f)
    const distance=Math.hypot(x,y,z)
    return distance>.001 && distance<43 && trace(f.x,f.y+eye(f),f.z,x/distance,y/distance,z/distance,distance)>=distance-.02
  }
  private advanceBot(f: Fighter,bot: Bot,dt: number) {
    if (bot.target) return
    const skill = this.settings.difficulty
    if (this.time>=bot.next) {
      bot.next=this.time+.135+this.random()*.075
      const forwardX=-Math.sin(f.yaw), forwardZ=-Math.cos(f.yaw)
      let nearest=Infinity, victim=-1
      for (const other of this.fighters) {
        if (other.team===f.team || other.hp<=0) continue
        const dx=other.x-f.x,dz=other.z-f.z, distance=dx*dx+dz*dz
        if (distance>36 && dx*forwardX+dz*forwardZ<Math.sqrt(distance)*.09 && bot.victim!==other.id) continue
        const priority=bot.victim===other.id ? distance*.79 : distance
        if (priority<nearest && this.canSee(f,other)) { nearest=priority; victim=other.id }
      }
      if (victim!==bot.victim) {
        bot.victim=victim; bot.seen=this.time; bot.repath=0; bot.burst=0
      }
      if (victim>=0) {
        const other=this.fighters[victim]
        bot.lastX=other.x; bot.lastZ=other.z; bot.memoryUntil=this.time+2.7
      }
    }
    const enemy=this.fighters[bot.victim]
    let mx=0,mz=0,crouch=false
    if (enemy?.hp>0) {
      const dx=enemy.x-f.x,dz=enemy.z-f.z
      const distance=Math.max(.1,Math.hypot(dx,dz))
      const aim=Math.atan2(-dx,-dz)
      const vertical=Math.atan2(enemy.y+height(enemy)*(.66+.092*skill)-f.y-eye(f),distance)
      const sway=Math.sin(this.time*5.7+f.id*2)*(.051-.018*skill)
      const error=angle(aim+sway-f.yaw)
      f.yaw=angle(f.yaw+error*ease(8+skill*4,dt))
      f.pitch+=(vertical+sway*.6-f.pitch)*ease(8+skill*4,dt)
      if (this.time>=bot.nextStrafe) {
        bot.nextStrafe=this.time+.43+this.random()*.86
        if (this.random()>.32) bot.direction*=-1
        if (!walkable(f.x+bot.direction*-dz/distance,f.z+bot.direction*dx/distance)) bot.direction*=-1
      }
      const reloading=!!f.arm.reloadAt
      const firing=this.time>bot.seen+.63-skill*.155 && this.time>=bot.nextBurst && Math.abs(error)<.087
      const strafe=bot.direction*(reloading ? .63 : firing ? .19 : .57)
      const advance=reloading || distance<5 ? -.49 : distance>17 ? .57 : 0
      mx=(dx*advance-dz*strafe)/distance; mz=(dz*advance+dx*strafe)/distance
      crouch=!reloading&&distance>12&&firing&&bot.burst>=1
      if (!reloading && firing && this.time>=f.arm.ready && this.canSee(f,enemy) && this.fire(f,true)) {
        bot.burst++
        const automatic=weapons[f.arm.id].automatic
        if (!automatic || bot.burst>=2+skill) {
          bot.burst=0; bot.nextBurst=this.time+(automatic ? .18+this.random()*.25 : .14)
        }
      }
    } else {
      let gx:number=routes[bot.goal][0], gz:number=routes[bot.goal][1]
      const following=bot.memoryUntil>this.time && Math.hypot(bot.lastX-f.x,bot.lastZ-f.z)>2
      if (following) { gx=bot.lastX; gz=bot.lastZ }
      else if (Math.hypot(gx-f.x,gz-f.z)<2.25 || bot.stuckFor>.76) {
        bot.goal=(bot.goal+1+Math.floor(this.random()*5))%routes.length
        gx=routes[bot.goal][0]; gz=routes[bot.goal][1]
        bot.repath=0; bot.stuckFor=0
      }
      if (this.time>=bot.repath) {
        route(f.x,f.z,gx,gz,bot.path)
        bot.repath=this.time+(following ? .54 : 1.45)+this.random()*.45
      }
      let node=bot.path.at(-1)
      if (node!==undefined && Math.hypot(navX(node)-f.x,navZ(node)-f.z)<.38) {
        bot.path.pop(); node=bot.path.at(-1)
      }
      if (node!==undefined) {
        const dx=navX(node)-f.x,dz=navZ(node)-f.z,distance=Math.max(.1,Math.hypot(dx,dz))
        mx=dx/distance; mz=dz/distance
      } else if (walkable(gx,gz)) {
        const dx=gx-f.x,dz=gz-f.z,distance=Math.max(.4,Math.hypot(dx,dz))
        mx=dx/distance; mz=dz/distance
      }
      if (mx || mz) f.yaw=angle(f.yaw+angle(Math.atan2(-mx,-mz)-f.yaw)*ease(9.2,dt))
      f.pitch*=Math.exp(-dt*6)
      if (f.arm.ammo[f.arm.id].rounds<weapons[f.arm.id].capacity*.32) this.startReload(f)
    }
    for (const other of this.fighters) {
      if (other===f || other.team!==f.team || other.hp<=0) continue
      const x=f.x-other.x,z=f.z-other.z,distance=x*x+z*z
      if (distance>.01 && distance<1.3) { mx+=x*.55; mz+=z*.55 }
    }
    const intent=Math.max(1,Math.hypot(mx,mz))
    this.walk(f,mx/intent,mz/intent,false,crouch,dt)
    bot.stuckFor=Math.hypot(f.vx,f.vz)<.26 && (mx||mz) ? bot.stuckFor+dt : 0
    if (bot.stuckFor>.76 && enemy?.hp) {
      bot.direction*=-1; bot.stuckFor=0; bot.nextStrafe=this.time+.36
    }
  }
  private fire(f: Fighter,bot = false) {
    const a=f.arm,w=weapons[a.id]
    if (!trigger(a,this.time)) {
      if (a.ammo[a.id].rounds===0 && a.id!=='blade') this.startReload(f)
      return false
    }
    f.shield=0
    const groundedSpread=f.grounded ? 0 : .055
    const movement=Math.min(1.2,Math.hypot(f.vx,f.vz)/w.speed)
    const spread=a.id==='blade' ? .032 : ((f.scope ? .0007 : w.spread)*(f.crouched ? .55 : 1)+
      movement**1.16*w.moveSpread+groundedSpread+Math.min(a.chain,12)*.00078+(bot ? .039-.013*this.settings.difficulty : 0))
    const yaw=f.yaw+f.recoilX+(this.random()-.5)*2*spread
    const pitch=f.pitch+f.recoilY+(this.random()-.5)*2*spread
    const dx=-Math.sin(yaw)*Math.cos(pitch), dy=Math.sin(pitch), dz=-Math.cos(yaw)*Math.cos(pitch)
    const y=f.y+f.visualEye
    const wall=trace(f.x,y,f.z,dx,dy,dz,w.range)
    let distance=wall, victim: Fighter | undefined, head=false
    const ray=this.ray
    ray.x=f.x; ray.y=y; ray.z=f.z; ray.dx=dx; ray.dy=dy; ray.dz=dz
    for (const other of this.fighters) {
      if (other===f || other.hp<=0) continue
      intersectActor(ray,other,distance,this.hitVolume)
      if (this.hitVolume.distance<distance) {
        distance=this.hitVolume.distance; victim=other; head=this.hitVolume.head
      }
    }
    f.recoilY+=w.rise*(1+Math.min(a.chain,9)*.11)*(f.crouched ? .85 : 1)*(bot ? .6 : 1)
    f.recoilX+=w.recoil[a.chain%w.recoil.length]*w.rise*.92
    this.events.shot(f,f.x,y,f.z,f.x+dx*distance,y+dy*distance,f.z+dz*distance,distance<w.range)
    if (!victim || victim.team===f.team || victim.shield>this.time) return true
    if (victim.bot && !victim.bot.target) {
      victim.bot.lastX=f.x; victim.bot.lastZ=f.z; victim.bot.memoryUntil=this.time+2.5; victim.bot.repath=0
    }
    victim.hp=Math.max(0,victim.hp-damageFor(a.id,head,distance))
    if (!victim.hp) {
      victim.deaths++; f.kills++; this.scores[f.team]++
      victim.respawn=this.time+(victim.bot?.target ? 1.5 : 3)
    }
    this.events.hit(f,victim,head,!victim.hp)
    return true
  }
}
