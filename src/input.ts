import { blankCommand, type Command } from './network.ts'
import type { HudId, Settings } from './settings.ts'
import type { WeaponId } from './weapons.ts'

type Held = { type: 'move'|'aim'|'fire'|'crouch'; x: number; y: number }
const keyCodes = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Space','KeyC','ControlLeft','KeyR','KeyI','Digit1','Digit2','Digit3','KeyQ','Tab','ShiftLeft'])

export class Controls {
  active=false
  private keys=new Set<string>()
  private pointers=new Map<number,Held>()
  private lookX=0
  private lookY=0
  private stickX=0
  private stickY=0
  private pending=blankCommand()
  private command=blankCommand()
  private gyroHeading?: number
  private gyroTilt?: number
  private gyroAttached=false
  private movePointer: number|undefined
  private aimPointer: number|undefined
  private firePointer=false
  private crouchPointer=false
  private knob: HTMLElement
  constructor(private host: HTMLElement,private settings: Settings,
    private cycle: ()=>WeaponId,private board: ()=>void) {
    this.knob=host.querySelector('.stick-knob')!
    host.addEventListener('pointerdown',this.down)
    host.addEventListener('pointermove',this.move)
    host.addEventListener('pointerup',this.up)
    host.addEventListener('pointercancel',this.up)
    host.addEventListener('lostpointercapture',this.up)
    host.addEventListener('contextmenu',e=>{if (this.active) e.preventDefault()})
    document.addEventListener('mousemove',this.mouse)
    addEventListener('keydown',this.keyDown)
    addEventListener('keyup',e=>this.keys.delete(e.code))
    addEventListener('blur',()=>this.clear())
  }
  clear() {
    this.keys.clear()
    for (const id of this.pointers.keys()) if (this.host.hasPointerCapture(id)) this.host.releasePointerCapture(id)
    this.pointers.clear(); this.movePointer=undefined; this.aimPointer=undefined
    this.stickX=0; this.stickY=0; this.lookX=0; this.lookY=0; this.firePointer=false; this.crouchPointer=false
    this.pending=blankCommand(); this.gyroHeading=undefined; this.gyroTilt=undefined
    this.drawStick(0,0)
  }
  get queuedYaw() { return this.lookX }
  get queuedPitch() { return this.lookY }
  inspect() { if (this.active) this.pending.inspect=true }
  sample(): Command {
    const c=this.command,p=this.pending
    const x=this.stickX+this.keyboard('KeyD','KeyA'), z=-this.stickY+this.keyboard('KeyW','KeyS')
    const length=Math.max(1,Math.hypot(x,z))
    c.moveX=x/length; c.moveZ=z/length
    c.yaw=this.lookX; c.pitch=this.lookY
    c.fire=this.firePointer; c.pressFire=p.pressFire
    c.jump=p.jump; c.crouch=this.crouchPointer||this.keys.has('KeyC')||this.keys.has('ControlLeft')
    c.reload=p.reload; c.scope=p.scope; c.weapon=p.weapon; c.inspect=p.inspect
    this.lookX=0; this.lookY=0; p.pressFire=false; p.jump=false; p.reload=false; p.scope=false; p.weapon=null; p.inspect=false
    return c
  }
  private keyboard(pos: string,neg: string) { return Number(this.keys.has(pos)||this.keys.has(pos==='KeyD'?'ArrowRight':'ArrowUp'))-
    Number(this.keys.has(neg)||this.keys.has(neg==='KeyA'?'ArrowLeft':'ArrowDown')) }
  private aim(dx: number,dy: number) {
    this.lookX-=dx*.00345*this.settings.horizontal
    this.lookY-=dy*.00345*this.settings.vertical
  }
  private drawStick(x: number,y: number) { this.knob.style.transform='translate('+x+'px,'+y+'px)' }
  private down=(e: PointerEvent)=>{
    if (!this.active || e.button>2 || !(e.target instanceof Element)) return
    const action=e.target.closest<HTMLElement>('[data-action]')
    if (action || e.target.closest('.overlay')) return
    const touch=e.pointerType!=='mouse'
    if (touch) this.host.classList.add('touch')
    const control=e.target.closest<HTMLElement>('[data-control]')?.dataset.control as HudId|undefined
    const w=this.host.clientWidth
    let type: Held['type']|undefined
    if (control==='move' || (touch && !control && e.clientX<w*.42 && this.movePointer===undefined)) {
      if (this.movePointer!==undefined) return
      this.movePointer=e.pointerId; type='move'
    }
    else if (control==='fire' || (!touch && e.button===0)) { this.pending.pressFire=true; this.firePointer=true; type='fire' }
    else if (control==='crouch') { this.crouchPointer=true; type='crouch' }
    else if (control==='jump') this.pending.jump=true
    else if (control==='reload') this.pending.reload=true
    else if (control==='scope' || e.button===2) this.pending.scope=true
    else if (control==='switch') this.pending.weapon=this.cycle()
    else if (this.aimPointer===undefined) { this.aimPointer=e.pointerId; type='aim' }
    else return
    e.preventDefault()
    if (type) {
      this.pointers.set(e.pointerId,{type,x:e.clientX,y:e.clientY})
      this.host.setPointerCapture(e.pointerId)
    }
    if (!touch && e.button===0 && !document.pointerLockElement && !control) {
      try { const lock=this.host.requestPointerLock?.(); if (lock) void Promise.resolve(lock).catch(()=>{}) } catch { /* Drag aiming remains available. */ }
    }
  }
  private move=(e: PointerEvent)=>{
    const held=this.pointers.get(e.pointerId)
    if (!this.active || !held || document.pointerLockElement===this.host) return
    if (held.type==='aim' || (held.type==='fire' && e.pointerType==='mouse')) {
      this.aim(e.clientX-held.x,e.clientY-held.y); held.x=e.clientX; held.y=e.clientY
    } else if (held.type==='move') {
      const range=42*this.settings.joystickSize*this.settings.positions.move.scale
      const x=e.clientX-held.x,y=e.clientY-held.y,len=Math.hypot(x,y)
      const amount=Math.min(1,Math.max(0,(len/range-.065)/.935))
      const gain=amount/Math.max(.01,len)
      this.stickX=x*gain; this.stickY=y*gain
      this.drawStick(this.stickX*range*.64,this.stickY*range*.64)
    }
  }
  private up=(e: PointerEvent)=>{
    const held=this.pointers.get(e.pointerId)
    if (!held) return
    this.pointers.delete(e.pointerId)
    if (held.type==='move') { this.movePointer=undefined; this.stickX=0; this.stickY=0; this.drawStick(0,0) }
    if (held.type==='aim') this.aimPointer=undefined
    if (held.type==='fire') this.firePointer=[...this.pointers.values()].some(p=>p.type==='fire')
    if (held.type==='crouch') this.crouchPointer=[...this.pointers.values()].some(p=>p.type==='crouch')
  }
  private mouse=(e: MouseEvent)=>{
    if (this.active && document.pointerLockElement===this.host) this.aim(e.movementX,e.movementY)
  }
  private keyDown=(e: KeyboardEvent)=>{
    if (!this.active || !keyCodes.has(e.code) || (e.target instanceof HTMLElement && e.target.matches('input,select'))) return
    e.preventDefault()
    this.keys.add(e.code)
    if (e.repeat) return
    switch(e.code) {
      case 'Tab': this.board(); break
      case 'Space': this.pending.jump=true; break
      case 'KeyR': this.pending.reload=true; break
      case 'KeyI': this.inspect(); break
      case 'Digit1': this.pending.weapon=this.settings.primary; break
      case 'Digit2': this.pending.weapon=this.settings.secondary; break
      case 'Digit3': this.pending.weapon='blade'; break
      case 'KeyQ': this.pending.weapon=this.cycle(); break
      case 'ShiftLeft': this.pending.scope=true; break
    }
  }
  async gyro() {
    if (!this.settings.gyro) { this.gyroHeading=undefined; this.gyroTilt=undefined; return true }
    const sensor=window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {requestPermission?:()=>Promise<string>}
    if (!sensor) return false
    try {
      if (sensor.requestPermission && !this.gyroAttached && await sensor.requestPermission()!=='granted') return false
      if (!this.gyroAttached) {
        this.gyroAttached=true
        addEventListener('deviceorientation',e=>{
          if (!this.active || !this.settings.gyro || e.alpha===null || e.gamma===null || e.beta===null) return
          const orientation=screen.orientation?.angle ?? (window as Window & {orientation?:number}).orientation ?? 0
          const tilt=Math.abs(orientation)===90 ? e.gamma*Math.sign(orientation) : e.beta
          if (this.gyroHeading!==undefined && this.gyroTilt!==undefined) {
            const yaw=((e.alpha-this.gyroHeading+540)%360)-180, pitch=tilt-this.gyroTilt
            if (Math.abs(yaw)<30 && Math.abs(pitch)<30) {
              this.lookX+=yaw*.01745*this.settings.gyroSensitivity
              this.lookY-=pitch*.01745*this.settings.gyroSensitivity
            }
          }
          this.gyroHeading=e.alpha; this.gyroTilt=tilt
        })
      }
      return true
    } catch { return false }
  }
}
