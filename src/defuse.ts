import { defuseDefaults } from './tuning.ts'

export type Side=0|1
export type RoundPhase='freeze'|'live'|'planted'|'result'
export type RoundReason='eliminated'|'time'|'detonated'|'defused'
export type ObjectiveEvent='round-start'|'charge-planted'|'charge-defused'|'round-end'
export interface Site { id: 'A'|'B'; x: number; z: number; radius: number; label: string }
export const sites: readonly Site[]=[
  {id:'A',x:-17.5,z:-9.7,radius:3.55,label:'Warehouse'},
  {id:'B',x:15.3,z:8.6,radius:3.35,label:'Dispatch'},
]
interface Operative { id: number; team: Side; hp: number; x: number; y: number; z: number }
export type DefuseRules={ [K in keyof typeof defuseDefaults]: K extends 'lossCash' ? readonly number[] : number }
export interface RoundResult { winner: Side; reason: RoundReason }

export class Defuse {
  round=0
  phase: RoundPhase='freeze'
  attackers: Side=0
  deadline=0
  buyDeadline=0
  carrier: number|null=null
  charge: {x:number;y:number;z:number}|null=null
  site: Site|null=null
  result: RoundResult|null=null
  interacting: number|null=null
  progress=0
  readonly losses: [number,number]=[0,0]
  readonly rules: DefuseRules
  constructor(rules: DefuseRules=defuseDefaults) { this.rules=rules }
  begin(time: number,actors: readonly Operative[]) {
    this.round++
    this.attackers=(Math.floor((this.round-1)/this.rules.half)%2) as Side
    if (this.round===1 || this.round===1+this.rules.half) this.losses.fill(0)
    this.phase='freeze'; this.deadline=time+this.rules.freeze; this.buyDeadline=time+this.rules.buyWindow
    this.carrier=actors.find(f=>f.team===this.attackers)?.id ?? null
    this.charge=null; this.site=null; this.result=null; this.interacting=null; this.progress=0
  }
  isBuyOpen(time: number) {
    return (this.phase==='freeze'||this.phase==='live') && time<this.buyDeadline
  }
  advance(time: number): ObjectiveEvent | undefined {
    if (this.phase==='freeze' && time>=this.deadline) {
      this.phase='live'; this.deadline=time+this.rules.regulation
      return 'round-start'
    }
  }
  pickUp(actor: Operative) {
    if (this.phase!=='live'||!this.charge||this.carrier!==null||!actor.hp||actor.team!==this.attackers) return false
    if (Math.hypot(actor.x-this.charge.x,actor.y-this.charge.y,actor.z-this.charge.z)>.86) return false
    this.charge=null; this.carrier=actor.id
    return true
  }
  drop(actor: Operative) {
    this.release(actor.id)
    if (this.phase!=='live'||this.carrier!==actor.id) return
    this.carrier=null; this.charge={x:actor.x,y:actor.y,z:actor.z}
    this.interacting=null; this.progress=0
  }
  private release(id: number) {
    if (this.interacting===id) { this.interacting=null; this.progress=0 }
  }
  siteAt(x: number,y: number,z: number) {
    return y<.38 ? sites.find(site=>(site.x-x)**2+(site.z-z)**2<site.radius**2) : undefined
  }
  prompt(actor: Operative): 'Plant'|'Defuse'|undefined {
    if (!actor.hp) return
    if (this.phase==='live' && this.carrier===actor.id && this.siteAt(actor.x,actor.y,actor.z)) return 'Plant'
    if (this.phase==='planted' && actor.team!==this.attackers && this.charge &&
        Math.hypot(actor.x-this.charge.x,actor.y-this.charge.y,actor.z-this.charge.z)<1.33) return 'Defuse'
  }
  hold(actor: Operative,held: boolean,dt: number,time: number): ObjectiveEvent | undefined {
    const kind=held && time<this.deadline ? this.prompt(actor) : undefined
    if (!kind) {
      this.release(actor.id)
      return
    }
    if (this.interacting!==null && this.interacting!==actor.id) return
    this.interacting=actor.id
    this.progress+=dt/(kind==='Plant' ? this.rules.plant : this.rules.disarm)
    if (this.progress<1) return
    this.interacting=null; this.progress=0
    if (kind==='Defuse') {
      this.win(actor.team,'defused',time)
      return 'charge-defused'
    }
    this.site=this.siteAt(actor.x,actor.y,actor.z)!
    this.charge={x:actor.x,y:actor.y,z:actor.z}
    this.carrier=null; this.phase='planted'; this.deadline=time+this.rules.fuse
    return 'charge-planted'
  }
  resolve(alive: readonly [number,number],time: number) {
    const defenders=(1-this.attackers) as Side
    if (this.phase==='planted') {
      if (time>=this.deadline) this.win(this.attackers,'detonated',time)
      else if (!alive[defenders]) this.win(this.attackers,'eliminated',time)
    } else if (this.phase==='live') {
      if (!alive[defenders]) this.win(this.attackers,'eliminated',time)
      else if (!alive[this.attackers]) this.win(defenders,'eliminated',time)
      else if (time>=this.deadline) this.win(defenders,'time',time)
    }
  }
  private win(winner: Side,reason: RoundReason,time: number) {
    this.result={winner,reason}; this.phase='result'; this.deadline=time+this.rules.intermission
    this.interacting=null; this.progress=0
  }
  payouts(winner: Side): [number,number] {
    const loser=(1-winner) as Side
    const pistol=this.round===1 || this.round===1+this.rules.half
    this.losses[winner]=Math.max(0,this.losses[winner]-1)
    const count=Math.max(pistol?2:1,this.losses[loser]+1)
    this.losses[loser]=Math.min(count,this.rules.lossCash.length)
    const result:[number,number]=[0,0]
    result[winner]=this.rules.winCash; result[loser]=this.rules.lossCash[this.losses[loser]-1]
    return result
  }
  matchOver(scores: readonly [number,number]) {
    return Math.max(...scores)>=this.rules.wins||this.round>=this.rules.half*2
  }
}
