import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { createMap } from './art.ts'
import { canvas, addSky, projectQuayShadows, sunPosition } from './environment.ts'
import { operative, weaponModel } from './models.ts'
import { poseWeapon } from './viewmodel.ts'
import { weaponIds, type WeaponId } from './weapons.ts'
import type { Fighter, Match, Team } from './simulation.ts'
import type { Settings } from './settings.ts'
import { sites, type Site } from './defuse.ts'

const sky = 0xbccdd2
const vec = new T.Vector3()
function shadowTexture() {
  const c=canvas(64), g=c.getContext('2d')!
  const gradient=g.createRadialGradient(32,32,2,32,32,31)
  gradient.addColorStop(0,'#000b'); gradient.addColorStop(.58,'#0005'); gradient.addColorStop(1,'#0000')
  g.fillStyle=gradient; g.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
}
function muzzleTexture() {
  const c=canvas(64), g=c.getContext('2d')!
  const glow=g.createRadialGradient(32,32,1,32,32,31)
  glow.addColorStop(0,'#fff9e3'); glow.addColorStop(.28,'#ffe3a4e0')
  glow.addColorStop(.63,'#ed852959'); glow.addColorStop(1,'#ed852900')
  g.fillStyle=glow; g.fillRect(0,0,64,64)
  g.fillStyle='#ffe9b9eb'
  g.beginPath()
  for (let i=0;i<16;i++) {
    const a=i*Math.PI/8, radius=i%2 ? 4 : 16+i%3*4
    g.lineTo(32+Math.cos(a)*radius,32+Math.sin(a)*radius)
  }
  g.closePath(); g.fill()
  const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace
  return map
}
function siteMarker(site: Site) {
  const c=canvas(128), g=c.getContext('2d')!
  g.strokeStyle='#d8be78'; g.lineWidth=2
  g.setLineDash([10,5]); g.strokeRect(6,6,116,116); g.setLineDash([])
  g.fillStyle='#e0bc72'; g.font='bold 31px sans-serif'; g.textAlign='center'
  g.fillText(site.id,64,74)
  const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(site.radius*1.4,site.radius*1.4),
    new T.MeshBasicMaterial({map,transparent:true,opacity:.8,depthWrite:false}))
  mesh.rotation.x=-Math.PI/2; mesh.position.set(site.x,.05,site.z)
  mesh.visible=false; mesh.renderOrder=2
  return mesh
}
const effectCount=32
export class View {
  readonly renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(70,1,.025,145)
  private models = new Map<WeaponId,ReturnType<typeof weaponModel>>()
  private actors: ReturnType<typeof operative>[] = []
  private shadows: T.Mesh[] = []
  private readonly markers=sites.map(siteMarker)
  private readonly charge=new T.Mesh(new T.BoxGeometry(.19,.106,.14),
    new T.MeshLambertMaterial({color:0x958262,emissive:0x4d3d22,emissiveIntensity:.38}))
  private renderedTeam: Team=0
  private shadowMaterial = new T.MeshBasicMaterial({ transparent:true, depthWrite:false, opacity:.62 })
  private staticShadows: ReturnType<typeof projectQuayShadows>
  private horizon: ReturnType<typeof addSky>
  private flash = new T.Sprite(new T.SpriteMaterial({map:muzzleTexture(),transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  private selectedModel: WeaponId|null=null
  private renderAspect=16/9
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
  private frameMs=0
  private dirty=true
  fps=0
  constructor(host: HTMLElement,private settings: Settings) {
    this.renderer = new T.WebGLRenderer({ powerPreference:'high-performance', antialias:false, alpha:false })
    this.renderer.setClearColor(sky)
    this.renderer.outputColorSpace=T.SRGBColorSpace
    this.renderer.domElement.className='world'
    this.renderer.domElement.setAttribute('aria-label','Harborline 3D view')
    host.prepend(this.renderer.domElement)
    this.scene.background=new T.Color(sky); this.scene.fog=new T.Fog(sky,25,97)
    this.horizon=addSky(this.scene)
    this.scene.add(...this.markers,this.charge)
    this.charge.visible=false
    this.scene.add(new T.HemisphereLight(0xf0f5ff,0x868473,2.1))
    const sun=new T.DirectionalLight(0xffe1ae,2.56); sun.position.copy(sunPosition); this.scene.add(sun)
    this.camera.rotation.order='YXZ'; this.scene.add(this.camera)
    this.patchTextures=createMap(this.scene)
    this.shadowMaterial.map=shadowTexture()
    const shadowGeo=new T.PlaneGeometry(1,1)
    this.staticShadows=projectQuayShadows()
    this.scene.add(this.staticShadows)
    for (const id of weaponIds) {
      const model=weaponModel(id)
      model.group.visible=false
      this.models.set(id,model); this.camera.add(model.group)
    }
    for(let i=0;i<12;i++) {
      const actor=operative(i%2===0?1:0)
      this.actors.push(actor); this.scene.add(actor.group)
      const shadow=new T.Mesh(shadowGeo,this.shadowMaterial)
      shadow.rotation.x=-Math.PI/2; this.shadows.push(shadow); this.scene.add(shadow)
    }
    for(let i=0;i<5;i++) {
      const target=operative(1,true)
      this.actors.push(target); this.scene.add(target.group)
    }
    this.flash.visible=false; this.camera.add(this.flash)
    this.sparks.count=0; this.trails.count=0
    this.sparks.frustumCulled=false; this.trails.frustumCulled=false
    this.sparks.instanceMatrix.setUsage(T.DynamicDrawUsage); this.trails.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.scene.add(this.sparks,this.trails)
    new ResizeObserver(()=>{ this.sizeDirty=true; this.dirty=true }).observe(host)
  }
  invalidate() { this.dirty=true }
  statistics(match: Match) {
    const frame=this.frameMs ? this.frameMs.toFixed(1)+' ms' : '— ms'
    const bots=match.fighters.reduce((count,f)=>count+Number(!!f.bot&&!f.bot.target&&f.hp>0),0)
    const { calls,triangles }=this.renderer.info.render
    const { width,height }=this.renderer.domElement
    return frame+' · '+width+'×'+height+' · '+calls+' draws · '+triangles.toLocaleString()+' tris · '+bots+' bots'
  }
  private useTeam(team: Team) {
    if (this.renderedTeam===team) return
    this.renderedTeam=team
    for (let i=0;i<12;i++) {
      this.scene.remove(this.actors[i].group)
      this.actors[i]=operative(i%2===0 ? 1-team : team)
      this.scene.add(this.actors[i].group)
    }
  }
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
    this.frameMs=this.frameSpan*1000/this.frames
    if (this.settings.dynamic) {
      const target=Math.min(this.settings.fps || 240,raf)
      if (this.fps<target*.84 || this.renderCost>900/target) this.scale=Math.max(.52,this.scale-.085)
      else if (this.fps>target*.965 && this.renderCost<570/target) this.scale=Math.min(1,this.scale+.035)
    } else this.scale=1
    this.frames=0; this.frameSpan=0
  }
  render(match: Match | null,gap: number,raf: number,lookX=0,lookY=0) {
    if (!match && !this.dirty) return
    this.dirty=false
    this.performance(gap,raf,!!match)
    if (this.settings.scale!==this.previousBase) { this.previousBase=this.settings.scale; this.scale=1 }
    if (!this.settings.dynamic) this.scale=1
    const r=this.renderer
    if (this.sizeDirty) { this.width=r.domElement.parentElement!.clientWidth; this.height=r.domElement.parentElement!.clientHeight }
    const width=this.width,height=this.height
    if (!width || !height) return
    const requested=Math.min(2,devicePixelRatio)*this.settings.scale
    const pixelBudget=(this.settings.fps===0 || this.settings.fps>60) ? 1_760_000 : 2_880_000
    const limited=this.settings.dynamic ? Math.min(requested,Math.sqrt(pixelBudget/(width*height))) : requested
    const ratio=limited*this.scale
    const changed=this.sizeDirty || Math.abs(this.ratio-ratio)>.015
    if (changed) {
      this.sizeDirty=false; this.ratio=ratio
      r.setPixelRatio(ratio); r.setSize(width,height,false)
      this.renderAspect=this.camera.aspect=width/height; this.camera.updateProjectionMatrix()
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
    this.staticShadows.material.opacity=this.settings.shadows===2 ? .95 : .76
    this.shadowMaterial.opacity=this.settings.shadows===2?.82:.53
    this.flash.visible=false
    if (this.selectedModel) this.models.get(this.selectedModel)!.group.visible=false
    this.selectedModel=null
    const f=match?.viewActor
    if (match) this.useTeam(match.player.team)
    for (const marker of this.markers) marker.visible=!!match?.defuse
    const charge=match?.defuse?.charge
    this.charge.visible=!!charge
    if (charge) this.charge.position.set(charge.x,charge.y+.06,charge.z)
    if (f!==match?.player) { lookX=0; lookY=0 }
    if (match && f) {
      const time=match.time
      if (f.hp>0) {
        this.camera.position.set(f.x,f.y+f.visualEye,f.z)
        this.camera.rotation.set(Math.max(-1.48,Math.min(1.48,f.pitch+lookY))+f.recoilY,
          f.yaw+f.recoilX+lookX,0)
        const model=this.models.get(f.arm.id)!
        this.selectedModel=f.arm.id
        const since=poseWeapon(model,f,time,this.settings.fov,this.renderAspect)
        this.flash.visible=this.settings.effects>0 && since<.045 && f.arm.id!=='blade' && !f.scope
        if (this.flash.visible) {
          model.muzzle.getWorldPosition(vec)
          this.flash.position.copy(this.camera.worldToLocal(vec))
          const size=.18*(1-since*10)
          this.flash.scale.set(size,size,1)
          this.flash.material.rotation=f.arm.chain*2.43
          this.flash.material.opacity=.94-since*8
        }
      } else {
        this.camera.position.set(f.x,f.y+.36,f.z)
        this.camera.rotation.set(-.19,f.yaw,.22)
      }
      this.setFov(f.scope && f.hp>0 ? 29 : this.settings.fov)
    } else {
      this.camera.position.set(8.9,5.18,28.75)
      this.camera.lookAt(-2.5,2.15,-3.7)
      this.setFov(55)
    }
    this.horizon.position.copy(this.camera.position)
    const practice=match?.mode==='practice'
    for(let i=0;i<this.actors.length;i++) {
      const actor=i<12 ? !practice && match?.fighters[i+1] : practice && match?.fighters[i-11]
      const model=this.actors[i]
      const fallen=actor && actor.hp<=0 ? (match?.time??0)-actor.deadAt : -1
      model.group.visible=!!actor && actor!==f && (actor.hp>0 || (!practice && fallen>=0 && fallen<.57))
      if (!actor || !model.group.visible) continue
      const level=(1.62-actor.visualEye)/.58
      const walk=Math.min(1,Math.hypot(actor.vx,actor.vz)/4.4)
      const gait=actor.gait*2.85
      const bob=Math.abs(Math.sin(gait))*walk
      model.group.position.set(actor.x,actor.y,actor.z)
      model.group.rotation.set(fallen>=0 ? Math.min(1.49,fallen*5.3) : 0,actor.yaw,0,'YXZ')
      model.upper.position.y=.82-level*.602+bob*.025
      model.upper.rotation.x=-.055-walk*.085-level*.12
      model.upper.rotation.z=actor.strafe*.012
      model.head.rotation.x=-actor.pitch*.62
      model.gun.position.z=-.28+Math.exp(-((match?.time ?? 0)-actor.arm.last)*21)*.051
      model.gun.rotation.x=actor.arm.reloadAt ? -.5 : actor.arm.switchAt>(match?.time??0) ? -.35 : actor.pitch*.63
      model.gun.rotation.z=actor.arm.reloadAt ? .24 : 0
      for (let leg=0;leg<2;leg++) {
        const step=Math.sin(gait+leg*Math.PI)*walk
        model.thighs[leg].position.y=.819-level*.246
        model.thighs[leg].rotation.x=step*.56-level*.87+(actor.grounded?0:leg===0 ? -.33 : -.19)
        model.shins[leg].rotation.x=.12+Math.max(0,-step)*.68+level*1.12
      }
    }
    for(let i=0;i<this.shadows.length;i++) {
      const actor=match?.fighters[i+1], shadow=this.shadows[i]
      shadow.visible=!!actor && actor.hp>0 && actor!==f && this.settings.shadows>0
      if (actor && shadow.visible) {
        shadow.position.set(actor.x,actor.y+.047,actor.z)
        shadow.scale.setScalar(this.settings.shadows===2?1.28:1.03)
      }
    }
    this.renderEffects(match?.time ?? Infinity)
    const start=performance.now()
    if (this.settings.antialias && this.composer) {
      r.info.autoReset=false; r.info.reset(); this.composer.render(); r.info.autoReset=true
    }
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
