import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { boxes } from './map.ts'
import { canvas, compact, createMap, operative, weaponModel } from './art.ts'
import { weapons, weaponIds, type WeaponId } from './weapons.ts'
import type { Fighter, Match } from './simulation.ts'
import type { Settings } from './settings.ts'

const sky = 0xb0bfc2
const vec = new T.Vector3()
function shadowTexture() {
  const c=canvas(64), g=c.getContext('2d')!
  const gradient=g.createRadialGradient(32,32,2,32,32,31)
  gradient.addColorStop(0,'#000b'); gradient.addColorStop(.58,'#0005'); gradient.addColorStop(1,'#0000')
  g.fillStyle=gradient; g.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
}
const effectCount=32
export class View {
  readonly renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(70,1,.025,145)
  private models = new Map<WeaponId,ReturnType<typeof weaponModel>>()
  private actors: ReturnType<typeof operative>[] = []
  private shadows: T.Mesh[] = []
  private shadowMaterial = new T.MeshBasicMaterial({ transparent:true, depthWrite:false, opacity:.62 })
  private staticShadows: T.InstancedMesh
  private flash = new T.Mesh(new T.IcosahedronGeometry(.105,0),new T.MeshBasicMaterial({color:0xffd092,transparent:true,opacity:.82,depthWrite:false}))
  private sparks = new T.InstancedMesh(new T.IcosahedronGeometry(.048,0),new T.MeshBasicMaterial({color:0xd7ad72}),effectCount)
  private trails = new T.InstancedMesh(new T.BoxGeometry(.008,.008,1),new T.MeshBasicMaterial({color:0xf7c788}),effectCount)
  private effects = Array.from({length: effectCount},()=>({ expires:0, x:0,y:0,z:0,tx:0,ty:0,tz:0,impact:false,tracer:false }))
  private cursor=0
  private dummy=new T.Object3D()
  private tail=new T.Vector3()
  private patchTextures: (quality: number)=>void
  private composer?: EffectComposer
  private fxaa?: ShaderPass
  private sizeDirty=true
  private width=0
  private height=0
  private ratio=0
  private scale=1
  private previousBase=0
  private frames=0
  private frameSpan=0
  private renderCost=0
  private dirty=true
  fps=0
  constructor(host: HTMLElement,private settings: Settings) {
    this.renderer = new T.WebGLRenderer({ powerPreference:'high-performance', antialias:false, alpha:false })
    this.renderer.setClearColor(sky)
    this.renderer.outputColorSpace=T.SRGBColorSpace
    this.renderer.domElement.className='world'
    this.renderer.domElement.setAttribute('aria-label','Harborline 3D view')
    host.prepend(this.renderer.domElement)
    this.scene.background=new T.Color(sky); this.scene.fog=new T.FogExp2(sky,.013)
    this.scene.add(new T.HemisphereLight(0xdce7eb,0x746f5d,2.0))
    const sun=new T.DirectionalLight(0xffe2bb,2.15); sun.position.set(-28,42,22); this.scene.add(sun)
    this.camera.rotation.order='YXZ'; this.scene.add(this.camera)
    this.patchTextures=createMap(this.scene)
    this.shadowMaterial.map=shadowTexture()
    const groundShadow=new T.MeshBasicMaterial({map:this.shadowMaterial.map,transparent:true,depthWrite:false,opacity:.5})
    const shadowGeo=new T.PlaneGeometry(1,1)
    const footprints=boxes.filter(b=>b.solid && b.w>=1 && b.d>=1 && b.y-b.h/2<.03)
    const batched=this.staticShadows=new T.InstancedMesh(shadowGeo,groundShadow,footprints.length)
    for(let i=0;i<footprints.length;i++) {
      const box=footprints[i]
      this.dummy.position.set(box.x+.36,.023,box.z-.28)
      this.dummy.rotation.set(-Math.PI/2,0,0)
      this.dummy.scale.set(box.w+2.2,box.d+2.2,1); this.dummy.updateMatrix(); batched.setMatrixAt(i,this.dummy.matrix)
    }
    this.scene.add(batched)
    for (const id of weaponIds) {
      const model=weaponModel(id); compact(model.group)
      this.models.set(id,model); this.camera.add(model.group)
    }
    for(let i=0;i<13;i++) {
      const model=operative(i===0||i%2===0?0:1,i>0)
      compact(model.group)
      this.actors.push(model); this.scene.add(model.group)
      const shadow=new T.Mesh(shadowGeo,this.shadowMaterial)
      shadow.rotation.x=-Math.PI/2; this.shadows.push(shadow); this.scene.add(shadow)
    }
    // Additional palette for active bots, kept separate from target models.
    for(let i=1;i<13;i++) {
      const model=operative(i%2===0?0:1)
      compact(model.group); this.actors.push(model); this.scene.add(model.group)
    }
    this.flash.visible=false; this.camera.add(this.flash)
    this.sparks.count=0; this.trails.count=0
    this.sparks.frustumCulled=false; this.trails.frustumCulled=false
    this.sparks.instanceMatrix.setUsage(T.DynamicDrawUsage); this.trails.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.scene.add(this.sparks,this.trails)
    new ResizeObserver(()=>{ this.sizeDirty=true; this.dirty=true }).observe(host)
  }
  invalidate() { this.dirty=true }
  reset() { for (const e of this.effects) e.expires=0; this.dirty=true }
  shot(actor: Fighter,x: number,y: number,z: number,tx: number,ty: number,tz: number,time: number,impact: boolean) {
    if (!this.settings.effects || actor.arm.id==='blade') return
    const e=this.effects[this.cursor++%effectCount]
    const gap=Math.hypot(tx-x,ty-y,tz-z)
    const offset=gap>1 ? .9/gap : 0
    Object.assign(e,{expires:time+.14,x:x+(tx-x)*offset,y:y-.11+(ty-y)*offset,z:z+(tz-z)*offset,tx,ty,tz,impact,
      tracer:this.settings.effects===2 || actor.arm.chain%3===0})
  }
  private performance(gap: number,raf: number,active: boolean) {
    if (!active || gap<=0 || gap>.25) { this.frames=0; this.frameSpan=0; return }
    this.frames++; this.frameSpan+=gap
    if (this.frameSpan<.7) return
    this.fps=Math.round(this.frames/this.frameSpan)
    if (this.settings.dynamic) {
      const target=Math.min(this.settings.fps || 240,raf)
      if (this.fps<target*.84 || this.renderCost>900/target) this.scale=Math.max(.52,this.scale-.085)
      else if (this.fps>target*.965 && this.renderCost<570/target) this.scale=Math.min(1,this.scale+.035)
    } else this.scale=1
    this.frames=0; this.frameSpan=0
  }
  render(match: Match | null,gap: number,raf: number) {
    if (!match && !this.dirty) return
    this.dirty=false
    this.performance(gap,raf,!!match)
    if (this.settings.scale!==this.previousBase) { this.previousBase=this.settings.scale; this.scale=1 }
    if (!this.settings.dynamic) this.scale=1
    const r=this.renderer
    if (this.sizeDirty) { this.width=r.domElement.parentElement!.clientWidth; this.height=r.domElement.parentElement!.clientHeight }
    const width=this.width,height=this.height
    if (!width || !height) return
    const ratio=Math.min(2,devicePixelRatio)*this.settings.scale*this.scale
    const changed=this.sizeDirty || Math.abs(this.ratio-ratio)>.015
    if (changed) {
      this.sizeDirty=false; this.ratio=ratio
      r.setPixelRatio(ratio); r.setSize(width,height,false)
      this.camera.aspect=width/height; this.camera.updateProjectionMatrix()
    }
    const createAA=this.settings.antialias && !this.composer
    if (createAA) {
      this.composer=new EffectComposer(r,new T.WebGLRenderTarget(1,1))
      this.composer.addPass(new RenderPass(this.scene,this.camera))
      this.fxaa=new ShaderPass(FXAAShader); this.composer.addPass(this.fxaa)
      this.composer.addPass(new OutputPass())
    }
    if (this.composer && this.fxaa && this.settings.antialias) {
      if (changed || createAA || this.composer.renderTarget1.width!==width*ratio) {
        this.composer.setPixelRatio(ratio); this.composer.setSize(width,height)
      }
      this.fxaa.uniforms.resolution.value.set(1/(width*ratio),1/(height*ratio))
    }
    this.patchTextures(this.settings.textures)
    this.staticShadows.visible=this.settings.shadows>0
    this.shadowMaterial.opacity=this.settings.shadows===2?.82:.53
    this.flash.visible=false
    for (const model of this.models.values()) model.group.visible=false
    const f=match?.player
    if (match && f) {
      const time=match.time
      const motion=Math.min(1,Math.hypot(f.vx,f.vz)/4.6)
      const stride=motion*(f.grounded?1:0)
      const bob=Math.sin(time*12+f.x*.08)
      if (f.hp>0) {
        this.camera.position.set(f.x,f.y+f.visualEye+Math.abs(bob)*stride*.015,f.z)
        this.camera.rotation.set(f.pitch+f.recoilY,f.yaw+f.recoilX,-.006*Math.sin(time*6)*stride)
        const model=this.models.get(f.arm.id)!
        const since=time-f.arm.last
        const swing=f.arm.id==='blade' ? Math.max(0,1-since/.33) : 0
        const equip=Math.max(0,f.arm.switchAt-time)/.28
        const progress=f.arm.reloadAt ? 1-(f.arm.reloadAt-time)/weapons[f.arm.id].reload : 0
        const reload=Math.sin(progress*Math.PI)
        const kick=Math.exp(-since*17)*.069
        const drop=Math.max(0,1-Math.abs(progress-.46)*3.8)
        model.magazine.position.set(-drop*.035,-drop*.23,drop*.075)
        model.magazine.rotation.x=-drop*.37
        model.magazine.visible=drop<.89
        model.group.position.set(.203+bob*.023*stride, -.237, -.37)
        model.group.position.y=-.237-Math.abs(bob)*.017*stride-reload*.155-equip*.15
        model.group.position.z+=kick+reload*.08-swing*.15
        model.group.rotation.set(-.005-kick*1.27-reload*.49-equip*.54,-.042+swing*.88,.018+bob*.026*stride+reload*.32)
        model.group.visible=!f.scope
        this.flash.visible=this.settings.effects>0 && since<.04 && f.arm.id!=='blade' && !f.scope
        if (this.flash.visible) {
          model.muzzle.getWorldPosition(vec)
          this.flash.position.copy(this.camera.worldToLocal(vec))
          this.flash.scale.set(1,.8,1.55)
        }
      } else {
        this.camera.position.set(f.x,f.y+.36,f.z)
        this.camera.rotation.set(-.19,f.yaw,.22)
      }
      this.setFov(f.scope && f.hp>0 ? 29 : this.settings.fov)
    } else {
      this.camera.position.set(8.5,3.15,26.8)
      this.camera.lookAt(0.8,1.92,-10)
      this.setFov(61)
    }
    for(let i=0;i<this.actors.length;i++) {
      const id=i>12 ? i-12 : i, actor=match?.fighters[id]
      const model=this.actors[i]
      const visible=!!actor && id>0 && actor.hp>0 && ((i>12) === (match?.mode==='match'))
      model.group.visible=visible
      if (!visible || !actor) continue
      model.group.position.set(actor.x,actor.y,actor.z)
      model.group.rotation.y=actor.yaw
      model.group.scale.y=actor.crouched?.66:1
      const walk=Math.sin((match?.time ?? 0)*13+id)*Math.min(.67,Math.hypot(actor.vx,actor.vz)*.14)
      model.legs[0].rotation.x=walk; model.legs[1].rotation.x=-walk
    }
    for(let i=0;i<this.shadows.length;i++) {
      const actor=match?.fighters[i], shadow=this.shadows[i]
      shadow.visible=!!actor && actor.hp>0 && i>0 && this.settings.shadows>0
      if (actor && shadow.visible) {
        shadow.position.set(actor.x,actor.y+.034,actor.z)
        shadow.scale.setScalar(this.settings.shadows===2?1.65:1.12)
      }
    }
    this.renderEffects(match?.time ?? Infinity)
    const start=performance.now()
    if (this.settings.antialias && this.composer) this.composer.render()
    else r.render(this.scene,this.camera)
    this.renderCost=this.renderCost*.93+(performance.now()-start)*.07
  }
  private setFov(requested: number) {
    if (requested===this.camera.fov) return
    this.camera.fov=requested; this.camera.updateProjectionMatrix()
  }
  private renderEffects(time: number) {
    let sparks=0,trails=0
    for (const e of this.effects) {
      if (e.expires<=time || !this.settings.effects) continue
      const remaining=e.expires-time
      if (e.impact) {
        this.dummy.position.set(e.tx,e.ty+.04,e.tz); this.dummy.rotation.set(0,0,0)
        this.dummy.scale.setScalar(.45+remaining*6); this.dummy.updateMatrix()
        this.sparks.setMatrixAt(sparks++,this.dummy.matrix)
      }
      if (e.tracer && remaining>.092) {
        this.dummy.position.set((e.x+e.tx)*.5,(e.y+e.ty)*.5,(e.z+e.tz)*.5)
        this.tail.set(e.tx,e.ty,e.tz); this.dummy.lookAt(this.tail)
        this.dummy.scale.set(1,1,Math.hypot(e.tx-e.x,e.ty-e.y,e.tz-e.z))
        this.dummy.updateMatrix(); this.trails.setMatrixAt(trails++,this.dummy.matrix)
      }
    }
    this.sparks.count=sparks; this.trails.count=trails
    if (sparks) this.sparks.instanceMatrix.needsUpdate=true
    if (trails) this.trails.instanceMatrix.needsUpdate=true
  }
}
