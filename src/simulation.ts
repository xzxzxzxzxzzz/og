import { targets, spawns, dispatch } from './map.ts'
import { eye, height, move, trace, walkable, type Body } from './physics.ts'
import { intersectActor, type ShotRay, type HitVolume } from './hit-volume.ts'
import { arsenal, equip, reload, trigger, updateWeapon, weapons, damageFor, type Arsenal, type WeaponId, type Weapon, defusePrices, sidearms, type Purchasable } from './weapons.ts'
import { route, navX, navY, navZ } from './navigation.ts'
import type { Command } from './network.ts'
import type { Settings } from './settings.ts'
import { Defuse, sites, type DefuseRules, type ObjectiveEvent } from './defuse.ts'
import { movement, botTuning } from './tuning.ts'

export const STEP=1/movement.tickRate
export type Team = 0 | 1
export type Mode='match'|'practice'|'defuse'
const teamNames = [['Hale','Morrow','Reed','Finch','Pike','Wren'],['Vale','Rook','Mills','Cross','Rowe','Bishop']]
const botWeapons: WeaponId[] = ['patrol','ridge','vector','dock','breaker','overlook','hush','marshal']
const routes = [[-18,16],[-18,-16],[18,16],[18,-16],[-26,1],[26,1],[-5,8],[5,-8],[0,21],[0,-21],
  [-15,-10],[15,10],[-9.1,9],[9.1,-9]] as const
const mezzanineWatch={x:dispatch.x,y:dispatch.deckY,z:-2}
const defenderPosition=[{x:-18,y:0,z:-6.8},{x:16.2,y:0,z:7.0}] as const
const buyPriority: readonly Purchasable[]=['overlook','vector','patrol','ridge','dock','breaker','armor']
type Bot = {
  path: number[]; next: number; repath: number; victim: number; seen: number
  direction: number; goal: number; target: boolean; memoryUntil: number; lastX: number; lastZ: number
  nextBurst: number; burst: number; nextStrafe: number; stuckFor: number
  coverProbe: number; coverX: number; coverZ: number; hasCover: boolean
}
export interface Fighter extends Body {
  id: number; team: Team; name: string; hp: number; kills: number; deaths: number
  yaw: number; pitch: number; visualEye: number; recoilY: number; recoilX: number
  arm: Arsenal; scope: boolean; respawn: number; shield: number; foot: number; bot?: Bot
  inspectUntil: number; fireQueuedUntil: number; gait: number; landing: number; strafe: number
  cash: number; armor: number; primary: WeaponId|null; secondary: WeaponId; spawnSide: Team; deadAt: number
}
export interface Events {
  shot(actor: Fighter,x: number,y: number,z: number,tx: number,ty: number,tz: number,impact: boolean): void
  step(actor: Fighter,landed?: boolean): void
  reload(actor: Fighter): void
  hit(actor: Fighter,victim: Fighter,head: boolean,killed: boolean): void
  objective?(kind: ObjectiveEvent): void
  equip?(actor: Fighter): void
  end(): void
}
const angle = (value: number) => Math.atan2(Math.sin(value),Math.cos(value))
const clamp = (amount: number,limit: number) => Math.min(limit,Math.max(-limit,amount))
const ease = (rate: number,dt: number) => 1-Math.exp(-rate*dt)
const makeBot = (target: boolean,seed: number): Bot => ({
  path:[], next:0, repath:0, victim:-1, seen:0, direction:seed%2 ? -1 : 1, goal:seed%routes.length, target,
  memoryUntil:0,lastX:0,lastZ:0,nextBurst:0,burst:0,nextStrafe:0,stuckFor:0,
  coverProbe:0,coverX:0,coverZ:0,hasCover:false,
})

export class Match {
  readonly fighters: Fighter[] = []
  readonly scores: [number,number] = [0,0]
  readonly player: Fighter
  readonly defuse?: Defuse
  spectator=0
  private scoredRound=0
  private readonly alive: [number,number]=[0,0]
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
  constructor(mode: Mode, settings: Settings, events: Events, random=Math.random, rules?: DefuseRules) {
    this.mode=mode; this.settings=settings; this.events=events; this.random=random
    this.duration=mode==='match' ? settings.duration*60 : Infinity
    this.defuse=mode==='defuse' ? new Defuse(rules) : undefined
    this.player=this.add(mode!=='practice'&&settings.team===1 ? 1 : 0,'You',settings.primary)
    if (mode === 'practice') {
      for (let i = 0; i < targets.length; i++) this.add(1,'Target '+(i+1),'blade',makeBot(true,i))
    } else {
      const bots=this.defuse ? 9 : settings.bots
      for (let i=0;i<bots;i++) {
        const team=(i%2===0 ? 1-this.player.team : this.player.team) as Team
        this.add(team,teamNames[team][Math.floor(i/2)],botWeapons[(i+team)%botWeapons.length],makeBot(false,i))
      }
      if (this.defuse) this.beginRound()
    }
  }
  private add(team: Team,name: string,id: WeaponId,bot?: Bot) {
    const f: Fighter = {
      id:this.fighters.length,team,name,hp:100,kills:0,deaths:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,
      grounded:true,crouched:false,yaw:0,pitch:0,visualEye:1.62,arm:arsenal(id),scope:false,
      recoilY:0,recoilX:0,respawn:0,shield:0,foot:0,bot,
      inspectUntil:0,fireQueuedUntil:0,gait:0,landing:0,strafe:0,
      cash:0,armor:0,primary:this.defuse?null:id,secondary:this.defuse?'hush':this.settings.secondary,spawnSide:team,deadAt:-10,
    }
    this.fighters.push(f)
    this.spawn(f)
    return f
  }
  private beginRound() {
    const state=this.defuse!
    state.begin(this.time,this.fighters)
    const pistol=state.round===1||state.round===1+state.rules.half
    for (const actor of this.fighters) {
      if (pistol) actor.cash=state.rules.startingCash
      if (pistol||!actor.hp) { actor.primary=null; actor.secondary='hush'; actor.armor=0 }
      this.spawn(actor)
    }
    for (const bot of this.fighters) {
      if (!bot.bot) continue
      const choice=buyPriority.find(item=>this.canBuyItem(bot,item))
      if (choice) this.purchase(bot,choice)
    }
    this.spectator=0
  }
  canBuy(actor=this.player) {
    const state=this.defuse
    return !!state && actor.hp>0 && state.isBuyOpen(this.time) &&
      Math.abs(actor.z-(actor.spawnSide===0 ? 28 : -28))<5.2
  }
  canBuyItem(actor: Fighter,item: Purchasable) {
    if (!this.canBuy(actor)) return false
    if (item==='armor') return actor.armor<100 && actor.cash>=this.defuse!.rules.armorCost
    if (!Object.hasOwn(defusePrices,item) || actor.cash<defusePrices[item]) return false
    if (item==='ridge' && actor.team!==this.defuse!.attackers) return false
    if ((item==='patrol'||item==='vector') && actor.team===this.defuse!.attackers) return false
    return item!==actor.primary && item!==actor.secondary
  }
  purchase(actor: Fighter,item: Purchasable) {
    if (!this.canBuyItem(actor,item)) return false
    if (item==='armor') {
      actor.cash-=this.defuse!.rules.armorCost; actor.armor=100
    } else {
      actor.cash-=defusePrices[item]
      if (sidearms.includes(item)) actor.secondary=item
      else actor.primary=item
      actor.arm.ammo[item].rounds=weapons[item].capacity
      actor.arm.ammo[item].reserve=weapons[item].reserve
      equip(actor.arm,item,this.time)
    }
    return true
  }
  get viewActor(): Fighter {
    if (!this.defuse || this.player.hp>0) return this.player
    const selected=this.fighters[this.spectator]
    if (selected?.hp>0 && selected.team===this.player.team) return selected
    for (const actor of this.fighters) if (actor.team===this.player.team && actor.hp>0) return actor
    return this.player
  }
  nextSpectator() {
    if (!this.defuse || this.player.hp>0) return
    for (let i=1;i<=this.fighters.length;i++) {
      const next=this.fighters[(this.viewActor.id+i)%this.fighters.length]
      if (next.team===this.player.team && next.hp>0) { this.spectator=next.id; break }
    }
  }
  private spawn(f: Fighter) {
    let index = this.fighters.filter(p=>p.team===f.team).indexOf(f)
    f.spawnSide=this.defuse ? (f.team===this.defuse.attackers?0:1) : f.team
    if (f.deaths && !this.defuse && !f.bot?.target) {
      let best = -Infinity
      for (let i=0; i<spawns[f.spawnSide].length; i++) {
        const [x,z] = spawns[f.spawnSide][i]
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
    const spot = f.bot?.target ? targets[f.id-1] : spawns[f.spawnSide][index%spawns[f.spawnSide].length]
    f.x=spot[0]; f.z=spot[1]; f.y=0; f.hp=100; f.yaw=f.spawnSide*Math.PI; f.pitch=0
    if (f.bot?.target && f.id===1) f.z=28-(this.settings.rangeDistance??9)
    f.vx=0; f.vy=0; f.vz=0; f.foot=0; f.recoilX=0; f.recoilY=0
    f.inspectUntil=0; f.fireQueuedUntil=0; f.gait=0; f.landing=0; f.strafe=0
    f.grounded=true; f.crouched=false; f.scope=false; f.visualEye=1.62
    f.arm=arsenal(this.defuse ? f.primary??f.secondary : f.bot ? f.arm.id : this.settings.primary)
    f.shield=f.deaths&&!f.bot?.target&&!this.defuse ? this.time+1.2 : 0
    if (f.bot) {
      f.bot.path.length=0; f.bot.repath=this.time+f.id*.028; f.bot.next=this.time+f.id*.021
      f.bot.victim=-1; f.bot.memoryUntil=0; f.bot.burst=0; f.bot.nextBurst=0; f.bot.stuckFor=0; f.bot.coverProbe=0; f.bot.hasCover=false
    }
  }
  // Keep deadlines on elapsed match time when the frame driver limits physics catch-up.
  advanceClock(seconds: number) { if (!this.ended && seconds>0) this.time+=seconds }
  step(cmd: Command,dt = STEP) {
    if (this.ended) return
    this.time += dt; this.tick++
    if (this.time >= this.duration) {
      this.ended = true; this.events.end()
      return
    }
    const objective=this.defuse
    const started=objective?.advance(this.time)
    if (started) this.events.objective?.(started)
    if (objective?.phase==='result') {
      if (this.time>=objective.deadline) {
        if (objective.matchOver(this.scores)) { this.ended=true; this.events.end() }
        else this.beginRound()
      }
      return
    }
    for (const f of this.fighters) {
      if (objective?.result) break
      if (f.hp<=0) {
        if (!objective && f.respawn<=this.time) this.spawn(f)
        continue
      }
      updateWeapon(f.arm,this.time)
      f.recoilY*=Math.exp(-dt*movement.recoilRecovery.vertical)
      f.recoilX*=Math.exp(-dt*movement.recoilRecovery.horizontal)
      if (f.bot) {
        if (objective?.phase!=='freeze') this.advanceBot(f,f.bot,dt)
      } else this.advancePlayer(f,cmd,dt)
    }
    if (objective) {
      this.alive.fill(0)
      for (const actor of this.fighters) {
        if (actor.hp>0) { this.alive[actor.team]++; objective.pickUp(actor) }
      }
      objective.resolve(this.alive,this.time)
      if (objective.result && this.scoredRound!==objective.round) {
        this.scoredRound=objective.round
        const winner=objective.result.winner
        this.scores[winner]++
        const payouts=objective.payouts(winner)
        for (const actor of this.fighters) actor.cash=Math.min(objective.rules.maxCash,actor.cash+payouts[actor.team])
        this.events.objective?.('round-end')
      }
    }
  }
  private holdObjective(actor: Fighter,held: boolean,dt: number) {
    const objective=this.defuse
    if (!objective) return false
    const action=held&&objective.prompt(actor)
    const sound=objective.hold(actor,held,dt,this.time)
    if (sound) this.events.objective?.(sound)
    if (action && (objective.interacting===actor.id||sound)) {
      actor.vx=0; actor.vz=0; actor.scope=false; actor.inspectUntil=0
      return true
    }
    return false
  }
  private advancePlayer(f: Fighter,cmd: Command,dt: number) {
    const aim=f.scope ? this.settings.scopeSensitivity ?? .48 : 1
    f.yaw=angle(f.yaw+cmd.yaw*aim); f.pitch=clamp(f.pitch+cmd.pitch*aim,1.48)
    if (cmd.weapon && (!this.defuse||cmd.weapon===f.primary||cmd.weapon===f.secondary||cmd.weapon==='blade')) {
      if (cmd.weapon !== f.arm.id) { f.scope=false; f.inspectUntil=0; f.fireQueuedUntil=0 }
      if (cmd.weapon!==f.arm.id) this.events.equip?.(f)
      equip(f.arm,cmd.weapon,this.time)
    }
    if (f.arm.id==='overlook' && !f.arm.reloadAt) {
      if (cmd.scope) { f.scope=!f.scope; f.inspectUntil=0 }
      if (cmd.scopeTouch==='hold') { f.scope=true; f.inspectUntil=0 }
      if (cmd.scopeTouch==='release'||cmd.scopeTouch==='cancel') {
        if (f.scope&&cmd.scopeTouch==='release'&&this.settings.scopeMode==='Release'&&this.defuse?.phase!=='freeze') {
          this.fire(f)
        }
        f.scope=false
      }
    }
    if (this.holdObjective(f,!!cmd.interact,dt)) return
    if (cmd.reload) this.startReload(f)
    if (cmd.inspect && !f.scope && !f.arm.reloadAt && f.arm.switchAt<=this.time) f.inspectUntil=this.time+1.75
    if (this.defuse?.phase==='freeze') return
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
    this.walk(f,cmd.moveX*c-cmd.moveZ*s,-cmd.moveX*s-cmd.moveZ*c,cmd.jump,cmd.crouch,dt)
    if (cmd.pressFire) f.fireQueuedUntil=this.time+.094
    if (f.fireQueuedUntil>=this.time || (cmd.fire && weapons[f.arm.id].automatic)) {
      f.inspectUntil=0
      if (this.fire(f)) f.fireQueuedUntil=0
    }
  }
  private walk(f: Fighter,mx: number,mz: number,jump: boolean,crouch: boolean,dt: number) {
    const speed = weapons[f.arm.id].speed*(crouch ? movement.crouchSpeed : f.scope ? movement.scopedSpeed : 1)
    const wasAirborne=!f.grounded, falling=f.vy
    move(f,mx,mz,speed,jump,crouch,dt)
    f.visualEye+=(eye(f)-f.visualEye)*ease(movement.eyeResponse,dt)
    f.landing*=Math.exp(-dt*17)
    f.strafe=f.vx*Math.cos(f.yaw)-f.vz*Math.sin(f.yaw)
    if (wasAirborne && f.grounded && falling<-2.2) {
      f.landing=Math.min(.85,-falling*.135); this.events.step(f,true)
    }
    if (f.grounded) {
      const distance=Math.hypot(f.vx,f.vz)*dt
      f.foot+=distance; f.gait+=distance
    }
    if (f.foot>(crouch ? 1.84 : 1.29)) {
      f.foot=0; this.events.step(f)
      if (!crouch) this.heard(f,6.7)
    }
  }
  private startReload(f: Fighter) {
    if (reload(f.arm,this.time)) { f.scope=false; f.inspectUntil=0; this.events.reload(f) }
  }
  private canSee(f: Fighter,other: Fighter) {
    const x=other.x-f.x,z=other.z-f.z,y=other.y+eye(other)-f.y-eye(f)
    const distance=Math.hypot(x,y,z)
    return distance>.001 && distance<botTuning.visionRange && trace(f.x,f.y+eye(f),f.z,x/distance,y/distance,z/distance,distance)>=distance-.02
  }
  private advanceBot(f: Fighter,bot: Bot,dt: number) {
    if (bot.target) {
      if (this.settings.rangeMoving) {
        const home=targets[f.id-1][0], steer=Math.max(-1,Math.min(1,(home+1.45*Math.sin(this.time*1.25+f.id)-f.x)*1.7))
        move(f,steer,0,2.6,false,false,dt)
        f.gait+=Math.abs(f.vx)*dt
      }
      return
    }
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
        bot.victim=victim; bot.seen=this.time; bot.repath=0; bot.burst=0; bot.hasCover=false
      }
      if (victim>=0) {
        const other=this.fighters[victim]
        bot.lastX=other.x; bot.lastZ=other.z; bot.memoryUntil=this.time+botTuning.memory
      }
    }
    const enemy=this.fighters[bot.victim]
    const objective=this.defuse
    const urgency=objective?.phase==='planted' && objective.deadline-this.time<12
    const enemyNear=enemy?.hp>0&&Math.hypot(enemy.x-f.x,enemy.z-f.z)<11
    if (this.holdObjective(f,!!objective&&(!enemyNear||!!urgency),dt)) return
    let mx=0,mz=0,crouch=false
    if (enemy?.hp>0) {
      const dx=enemy.x-f.x,dz=enemy.z-f.z
      const distance=Math.max(.1,Math.hypot(dx,dz))
      const aim=Math.atan2(-dx,-dz)
      const vertical=Math.atan2(enemy.y+height(enemy)*(.66+.092*skill)-f.y-eye(f),distance)
      const sway=Math.sin(this.time*5.7+f.id*2)*(.051-.018*skill)
      const error=angle(aim+sway-f.yaw)
      f.yaw=angle(f.yaw+error*ease(botTuning.turnRate[skill]??12,dt))
      f.pitch+=(vertical+sway*.6-f.pitch)*ease(botTuning.turnRate[skill]??12,dt)
      if (this.time>=bot.nextStrafe) {
        bot.nextStrafe=this.time+.43+this.random()*.86
        if (this.random()>.32) bot.direction*=-1
        if (!walkable(f.x+bot.direction*-dz/distance,f.z+bot.direction*dx/distance)) bot.direction*=-1
      }
      const reloading=!!f.arm.reloadAt
      const firing=this.time>bot.seen+(botTuning.reaction[skill]??.475)*(this.settings.botReaction??1) && this.time>=bot.nextBurst && Math.abs(error)<.087
      const strafe=bot.direction*(reloading ? .63 : firing ? .19 : .57)
      const advance=reloading || distance<5 ? -.49 : distance>17 ? .57 : 0
      mx=(dx*advance-dz*strafe)/distance; mz=(dz*advance+dx*strafe)/distance
      if (reloading && f.y<.23) {
        if (this.time>=bot.coverProbe) this.findCover(f,enemy,bot)
        if (bot.hasCover) {
          const cx=bot.coverX-f.x,cz=bot.coverZ-f.z,step=Math.hypot(cx,cz)
          mx=step>.32 ? cx/step : 0; mz=step>.32 ? cz/step : 0
        }
      }
      crouch=!reloading&&distance>12&&firing&&bot.burst>=1
      if (!reloading && firing && this.time>=f.arm.ready && this.canSee(f,enemy) && this.fire(f,true)) {
        bot.burst++
        const automatic=weapons[f.arm.id].automatic
        if (!automatic || bot.burst>=2+skill) {
          bot.burst=0; bot.nextBurst=this.time+(automatic ? .18+this.random()*.25 : .14)
        }
      }
    } else {
      const position=this.objectivePosition(f)
      let gx:number=position?.x??routes[bot.goal][0], gz:number=position?.z??routes[bot.goal][1]
      const goalY=position&&'y' in position ? position.y : 0
      const following=!position && bot.memoryUntil>this.time && Math.hypot(bot.lastX-f.x,bot.lastZ-f.z)>2
      if (following) { gx=bot.lastX; gz=bot.lastZ }
      else if (!position && (Math.hypot(gx-f.x,gz-f.z)<2.25 || bot.stuckFor>.76)) {
        bot.goal=(bot.goal+1+Math.floor(this.random()*5))%routes.length
        gx=routes[bot.goal][0]; gz=routes[bot.goal][1]
        bot.repath=0; bot.stuckFor=0
      }
      if (this.time>=bot.repath) {
        route(f.x,f.z,gx,gz,bot.path,f.y,goalY)
        bot.repath=this.time+(following||objective ? .72 : 1.45)+this.random()*.31
      }
      let node=bot.path.at(-1)
      if (node!==undefined && Math.hypot(navX(node)-f.x,navZ(node)-f.z)<(navY(node)>0?.25:.38)) {
        bot.path.pop(); node=bot.path.at(-1)
      }
      if (node!==undefined) {
        const dx=navX(node)-f.x,dz=navZ(node)-f.z,distance=Math.max(.1,Math.hypot(dx,dz))
        mx=dx/distance; mz=dz/distance
      } else if (Math.abs(goalY-f.y)<.22 && Math.hypot(gx-f.x,gz-f.z)>.48 && (goalY>.1||walkable(gx,gz))) {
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
  private findCover(f: Fighter,enemy: Fighter,bot: Bot) {
    bot.coverProbe=this.time+.57; bot.hasCover=false
    const toward=Math.atan2(enemy.z-f.z,enemy.x-f.x)
    let nearest=Infinity
    for (let i=0;i<7;i++) {
      const angle=toward+(i-3)*.46+Math.PI
      const dx=Math.cos(angle),dz=Math.sin(angle)
      const travel=2.3+i%2*.78
      const x=f.x+dx*travel,z=f.z+dz*travel
      if (travel>=nearest||!walkable(x,z)||trace(f.x,.69,f.z,dx,0,dz,travel)<travel-.07) continue
      const ex=x-enemy.x,ey=1.30-enemy.y-enemy.visualEye,ez=z-enemy.z
      const distance=Math.hypot(ex,ey,ez)
      if (distance<.35||trace(enemy.x,enemy.y+enemy.visualEye,enemy.z,ex/distance,ey/distance,ez/distance,distance)>distance-.33) continue
      nearest=travel; bot.hasCover=true; bot.coverX=x; bot.coverZ=z
    }
  }
  private objectivePosition(f: Fighter) {
    const state=this.defuse
    if (!state) return
    if (state.phase==='planted') {
      if (f.team!==state.attackers) return state.charge??undefined
      return defenderPosition[state.site?.id==='B'?1:0]
    }
    if (f.team===state.attackers) {
      if (state.charge) return state.charge
      return sites[(state.round+Number(f.id%3===0&&f.id!==state.carrier))%sites.length]
    }
    if (f.id%4===1) return mezzanineWatch
    return defenderPosition[f.id%2]
  }
  private fire(f: Fighter,bot=false) {
    const a=f.arm,w:Weapon=weapons[a.id]
    if (!trigger(a,this.time)) {
      if (a.ammo[a.id].rounds===0 && a.id!=='blade') this.startReload(f)
      return false
    }
    f.shield=0
    if (this.mode==='practice'&&this.settings.rangeUnlimited) a.ammo[a.id].rounds=w.capacity
    const groundedSpread=f.grounded ? 0 : .055
    const moving=Math.min(1.2,Math.hypot(f.vx,f.vz)/w.speed)
    const botSpread=bot ? (botTuning.baseSpread[this.settings.difficulty]??.026)*(this.settings.botAccuracy??1) : 0
    const spread=a.id==='blade' ? .032 : ((f.scope ? .0007 : w.spread)*(f.crouched ? .55 : 1)+
      moving**1.16*w.moveSpread+groundedSpread+Math.min(a.chain,12)*.00078+botSpread)
    for (let pellet=0;pellet<(w.pellets??1);pellet++) {
      const yaw=f.yaw+f.recoilX+(this.random()-.5)*2*spread
      const pitch=f.pitch+f.recoilY+(this.random()-.5)*2*spread
      const dx=-Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch),dz=-Math.cos(yaw)*Math.cos(pitch)
      this.shotRay(f,dx,dy,dz,w.range,pellet===0)
    }
    f.recoilY+=w.rise*(1+Math.min(a.chain,9)*.11)*(f.crouched ? .85 : 1)*(bot ? .6 : 1)
    f.recoilX+=w.recoil[a.chain%w.recoil.length]*w.rise*.92
    if (a.id!=='blade') this.heard(f,a.id==='hush'?12:botTuning.hearingRange)
    return true
  }
  private heard(f: Fighter,radius: number) {
    for (const other of this.fighters) {
      const brain=other.bot
      if (other.team===f.team||!other.hp||!brain||brain.target||brain.victim>=0) continue
      const distance=(other.x-f.x)**2+(other.z-f.z)**2
      if (distance>radius**2) continue
      if (brain.memoryUntil<this.time||(brain.lastX-f.x)**2+(brain.lastZ-f.z)**2>16) brain.repath=0
      brain.lastX=f.x; brain.lastZ=f.z; brain.memoryUntil=this.time+1.9
    }
  }
  private shotRay(f: Fighter,dx: number,dy: number,dz: number,range: number,first: boolean) {
    const y=f.y+f.visualEye, wall=trace(f.x,y,f.z,dx,dy,dz,range)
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
    if (first) this.events.shot(f,f.x,y,f.z,f.x+dx*distance,y+dy*distance,f.z+dz*distance,distance<range)
    if (!victim || victim.team===f.team || victim.shield>this.time) return
    if (victim.bot && !victim.bot.target) {
      victim.bot.lastX=f.x; victim.bot.lastZ=f.z; victim.bot.memoryUntil=this.time+2.5; victim.bot.repath=0
    }
    const damage=damageFor(f.arm.id,head,distance)
    const absorbed=this.defuse&&!head ? Math.min(victim.armor,Math.floor(damage*this.defuse.rules.armorReduction)) : 0
    victim.armor-=absorbed
    victim.hp=Math.max(0,victim.hp-(damage-absorbed))
    if (!victim.hp) {
      victim.deaths++; victim.deadAt=this.time; f.kills++
      if (this.defuse) {
        this.defuse.drop(victim)
        f.cash=Math.min(this.defuse.rules.maxCash,f.cash+this.defuse.rules.eliminationCash)
      } else this.scores[f.team]++
      victim.respawn=this.time+(victim.bot?.target ? 1.5 : 3)
    }
    this.events.hit(f,victim,head,!victim.hp)
  }
}
