import { targets, spawns } from './map.ts'
import { eye, height, move, rayBox, trace, type Body } from './physics.ts'
import { arsenal, equip, reload, trigger, updateWeapon, weapons, damageFor, type Arsenal, type WeaponId } from './weapons.ts'
import { route, navX, navZ } from './navigation.ts'
import type { Command } from './network.ts'
import type { Settings } from './settings.ts'

export const STEP = 1/120
export type Team = 0 | 1
export type Mode = 'match' | 'practice'
const teamNames = [['Hale','Morrow','Reed','Finch','Pike','Wren'],['Vale','Rook','Mills','Cross','Rowe','Bishop']]
const botWeapons: WeaponId[] = ['patrol','ridge','vector','hush','marshal','overlook']
const routes = [[-18,16],[-18,-16],[18,16],[18,-16],[-26,1],[26,1],[-5,8],[5,-8],[0,21],[0,-21]]
type Bot = { path: number[]; next: number; repath: number; victim: number; seen: number; direction: number; goal: number; target: boolean }
export interface Fighter extends Body {
  id: number; team: Team; name: string; hp: number; kills: number; deaths: number
  yaw: number; pitch: number; visualEye: number; recoilY: number; recoilX: number
  arm: Arsenal; scope: boolean; respawn: number; shield: number; foot: number; bot?: Bot
}
export interface Events {
  shot(actor: Fighter,x: number,y: number,z: number,tx: number,ty: number,tz: number,impact: boolean): void
  step(actor: Fighter): void
  reload(actor: Fighter): void
  hit(actor: Fighter,victim: Fighter,head: boolean,killed: boolean): void
  end(): void
}
const angle = (value: number) => Math.atan2(Math.sin(value),Math.cos(value))
const clamp = (amount: number,limit: number) => Math.min(limit,Math.max(-limit,amount))
const ease = (rate: number,dt: number) => 1-Math.exp(-rate*dt)
const makeBot = (target: boolean,seed: number): Bot => ({
  path:[], next:0, repath:0, victim:-1, seen:0, direction:seed%2 ? -1 : 1, goal:seed%routes.length, target,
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
          clearance = Math.min(clearance,((x-other.x)**2+(z-other.z)**2)*(other.team===f.team ? 4 : 1))
        }
        if (clearance>best) { best=clearance; index=i }
      }
    }
    const spot = f.bot?.target ? targets[f.id-1] : spawns[f.team][index%spawns[f.team].length]
    f.x=spot[0]; f.z=spot[1]; f.y=0; f.hp=100; f.yaw=f.team*Math.PI; f.pitch=0
    f.vx=0; f.vy=0; f.vz=0; f.foot=0; f.recoilX=0; f.recoilY=0
    f.grounded=true; f.crouched=false; f.scope=false; f.visualEye=1.62
    f.arm=arsenal(f.bot ? f.arm.id : this.settings.primary)
    f.shield=f.deaths && !f.bot?.target ? this.time+1.2 : 0
    if (f.bot) { f.bot.path.length=0; f.bot.repath=0; f.bot.next=0; f.bot.victim=-1 }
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
    f.yaw = angle(f.yaw+cmd.yaw); f.pitch = clamp(f.pitch+cmd.pitch,1.48)
    if (cmd.weapon) {
      if (cmd.weapon !== f.arm.id) f.scope=false
      equip(f.arm,cmd.weapon,this.time)
    }
    if (cmd.scope && f.arm.id==='overlook') f.scope = !f.scope
    if (cmd.reload) this.startReload(f)
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
    this.walk(f,cmd.moveX*c-cmd.moveZ*s,-cmd.moveX*s-cmd.moveZ*c,cmd.jump,cmd.crouch,dt)
    if (cmd.pressFire || (cmd.fire && weapons[f.arm.id].automatic)) this.fire(f)
  }
  private walk(f: Fighter,mx: number,mz: number,jump: boolean,crouch: boolean,dt: number) {
    const speed = weapons[f.arm.id].speed*(crouch ? .57 : f.scope ? .62 : 1)
    move(f,mx,mz,speed,jump,crouch,dt)
    f.visualEye += (eye(f)-f.visualEye)*ease(18,dt)
    if (f.grounded) f.foot += Math.hypot(f.vx,f.vz)*dt
    if (f.foot>(crouch ? 2.65 : 2.2)) { f.foot=0; this.events.step(f) }
  }
  private startReload(f: Fighter) {
    if (reload(f.arm,this.time)) { f.scope=false; this.events.reload(f) }
  }
  private canSee(f: Fighter,other: Fighter) {
    const x=other.x-f.x,z=other.z-f.z,y=other.y+eye(other)-f.y-eye(f)
    const distance=Math.hypot(x,y,z)
    return distance>.001 && distance<43 && trace(f.x,f.y+eye(f),f.z,x/distance,y/distance,z/distance,distance)>=distance-.02
  }
  private advanceBot(f: Fighter,bot: Bot,dt: number) {
    if (bot.target) return
    const skill = this.settings.difficulty
    if (this.time >= bot.next) {
      bot.next=this.time+.13+this.random()*.1
      let nearest=Infinity, victim=-1
      for (const other of this.fighters) {
        if (other.team===f.team || other.hp<=0) continue
        const distance=(other.x-f.x)**2+(other.z-f.z)**2
        if (distance<nearest && this.canSee(f,other)) { nearest=distance; victim=other.id }
      }
      if (victim!==bot.victim) { bot.victim=victim; bot.seen=this.time }
    }
    const enemy=this.fighters[bot.victim]
    let mx=0,mz=0,crouch=false
    if (enemy?.hp>0) {
      const dx=enemy.x-f.x,dz=enemy.z-f.z
      const distance=Math.max(.1,Math.hypot(dx,dz))
      const aim=Math.atan2(-dx,-dz)
      const vertical=Math.atan2(enemy.y+height(enemy)*(.69+.09*skill)-f.y-eye(f),distance)
      const sway=Math.sin(this.time*5.7+f.id*2)*(.054-.018*skill)
      const error=angle(aim+sway-f.yaw)
      f.yaw=angle(f.yaw+error*ease(7+skill*4,dt))
      f.pitch+=(vertical+sway*.65-f.pitch)*ease(8+skill*4,dt)
      const strafe=bot.direction*Math.sin(this.time*2.7+f.id)*.56
      const advance= f.arm.reloadAt || distance<6 ? -.55 : distance>16 ? .61 : .09
      mx=(dx*advance-dz*strafe)/distance; mz=(dz*advance+dx*strafe)/distance
      crouch=distance>13 && Math.sin(this.time+f.id)>.32
      if (this.time>bot.seen+.72-skill*.19 && Math.abs(error)<.095 && this.time>=f.arm.ready) {
        if (this.canSee(f,enemy)) this.fire(f,true)
      }
    } else {
      const [gx,gz]=routes[bot.goal]
      if ((!bot.path.length && Math.hypot(gx-f.x,gz-f.z)<2.4) || this.time>bot.repath+4) {
        bot.goal=(bot.goal+1+Math.floor(this.random()*4))%routes.length
        bot.repath=0
      }
      if (this.time>=bot.repath) {
        route(f.x,f.z,...routes[bot.goal] as [number,number],bot.path)
        bot.repath=this.time+2.2+this.random()
      }
      let node=bot.path.at(-1)
      if (node!==undefined && Math.hypot(navX(node)-f.x,navZ(node)-f.z)<.38) {
        bot.path.pop(); node=bot.path.at(-1)
      }
      if (node!==undefined) {
        const dx=navX(node)-f.x,dz=navZ(node)-f.z,distance=Math.max(.1,Math.hypot(dx,dz))
        mx=dx/distance; mz=dz/distance
        f.yaw=angle(f.yaw+angle(Math.atan2(-mx,-mz)-f.yaw)*ease(9,dt))
      }
      f.pitch*=Math.exp(-dt*6)
      if (f.arm.ammo[f.arm.id].rounds<weapons[f.arm.id].capacity*.35) this.startReload(f)
    }
    this.walk(f,mx,mz,false,crouch,dt)
  }
  private fire(f: Fighter,bot = false) {
    const a=f.arm,w=weapons[a.id]
    if (!trigger(a,this.time)) {
      if (a.ammo[a.id].rounds===0 && a.id!=='blade') this.startReload(f)
      return
    }
    f.shield=0
    const groundedSpread=f.grounded ? 0 : .055
    const movement=Math.min(1.2,Math.hypot(f.vx,f.vz)/w.speed)
    const spread=a.id==='blade' ? .032 : ((f.scope ? .0007 : w.spread)*(f.crouched ? .55 : 1)+
      movement*w.moveSpread+groundedSpread+Math.min(a.chain,12)*.00065+(bot ? .039-.013*this.settings.difficulty : 0))
    const yaw=f.yaw+f.recoilX+(this.random()-.5)*2*spread
    const pitch=f.pitch+f.recoilY+(this.random()-.5)*2*spread
    const dx=-Math.sin(yaw)*Math.cos(pitch), dy=Math.sin(pitch), dz=-Math.cos(yaw)*Math.cos(pitch)
    const y=f.y+f.visualEye
    const wall=trace(f.x,y,f.z,dx,dy,dz,w.range)
    let distance=wall, victim: Fighter | undefined, head=false
    for (const other of this.fighters) {
      if (other===f || other.hp<=0) continue
      const h=height(other)
      const top=rayBox(f.x,y,f.z,dx,dy,dz,other.x,other.y+h-.136,other.z,.38,.272,.38,distance)
      const body=rayBox(f.x,y,f.z,dx,dy,dz,other.x,other.y+(h-.275)/2,other.z,.67,h-.275,.49,distance)
      if (Math.min(top,body)<distance) {
        distance=Math.min(top,body); victim=other; head=top<body
      }
    }
    f.recoilY+=w.rise*(1+Math.min(a.chain,9)*.11)*(f.crouched ? .85 : 1)*(bot ? .6 : 1)
    f.recoilX+=w.recoil[a.chain%w.recoil.length]*w.rise*.92
    this.events.shot(f,f.x,y,f.z,f.x+dx*distance,y+dy*distance,f.z+dz*distance,distance<w.range)
    if (!victim || victim.team===f.team || victim.shield>this.time) return
    victim.hp=Math.max(0,victim.hp-damageFor(a.id,head,distance))
    if (!victim.hp) {
      victim.deaths++; f.kills++; this.scores[f.team]++
      victim.respawn=this.time+(victim.bot?.target ? 1.5 : 3)
    }
    this.events.hit(f,victim,head,!victim.hp)
  }
}
