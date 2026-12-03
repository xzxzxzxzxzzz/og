import type { WeaponId } from './weapons.ts'

/** A transport can sequence these commands and replay them at named simulation ticks. */
export interface Command {
  moveX: number; moveZ: number; yaw: number; pitch: number
  fire: boolean; pressFire: boolean; jump: boolean; crouch: boolean
  reload: boolean; scope: boolean; inspect?: boolean; interact?: boolean; scopeTouch?: 'hold'|'release'|'cancel'; weapon: WeaponId | null
}
export interface ActorState {
  id: number; x: number; y: number; z: number; yaw: number; pitch: number
  hp: number; weapon: WeaponId
}
export interface SequencedInput { tick: number; sequence: number; command: Command }
export interface MatchSnapshot { tick: number; scores: readonly [number,number]; actors: readonly ActorState[] }
export interface MatchTransport {
  input(command: SequencedInput): void
  subscribe(listener: (snapshot: MatchSnapshot) => void): () => void
}
export function blankCommand(): Command {
  return {moveX:0,moveZ:0,yaw:0,pitch:0,fire:false,pressFire:false,jump:false,crouch:false,reload:false,scope:false,inspect:false,weapon:null}
}
