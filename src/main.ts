import './styles.css'
import { Sound } from './audio.ts'
import { Controls } from './input.ts'
import { View } from './render.ts'
import { load, resetHud, save } from './settings.ts'
import { Match, STEP, type Fighter, type Mode } from './simulation.ts'
import { byId, host, panel, UI } from './ui.ts'
import { weaponIds, defusePrices, type WeaponId, type Purchasable } from './weapons.ts'
import { trace } from './physics.ts'
import { PlaySurface } from './play-surface.ts'

const settings=load()
const audio=new Sound(settings)
let view: View | undefined
let match: Match|null=null
let playing=false
let page: 'home'|'pause'|'loadout'|'settings'|'score'|'result'|'editor'|'shop'='home'
let accumulator=0,last=0,lastRender=0,deadline=0,rafGap=1/60,lastHud=0,pendingFrame=0
let baselineFrames=0, baselineGap=Infinity, observedRefresh=60
const ui=new UI(settings,key=>{
  view?.invalidate()
  if (key==='gyro') void activateGyro()
  if (key==='master') audio.setAmbient(playing)
  frameSoon()
})
function slot(slot: 1|2) {
  if (match?.defuse) return slot===1 ? match.player.primary : match.player.secondary
  return slot===1 ? settings.primary : settings.secondary
}
const control=new Controls(host,settings,()=>{
  const first=slot(1)
  const slots: WeaponId[]=first ? [first,slot(2)!,'blade'] : [slot(2)!,'blade']
  const current=slots.indexOf(match?.player.arm.id ?? slots[0])
  return slots[(current+1)%slots.length]
},slot,kind=>{
  if (kind==='score') score()
  else if (kind==='buy') shop()
  else match?.nextSpectator()
})

const surface=new PlaySurface(host,()=>pause())

function frameSoon() { if (!pendingFrame) pendingFrame=requestAnimationFrame(frame) }
function suspend() {
  playing=false; surface.setActive(false); control.active=false; control.clear()
  if (document.pointerLockElement) document.exitPointerLock?.()
  audio.setAmbient(false)
}
function resume() {
  if (!match || match.ended) return
  ui.close(); page='home'; playing=true; surface.setActive(true); control.active=true; accumulator=0; last=0; lastRender=0; deadline=0
  audio.unlock(); audio.setAmbient(true); frameSoon()
}
function pause() { if (!match || !playing) return; suspend(); page='pause'; ui.pause() }
function shop() {
  if (!playing || !match?.canBuy() || page==='shop') return
  control.active=false; surface.setActive(false); control.clear()
  page='shop'
  if (document.pointerLockElement) document.exitPointerLock?.()
  ui.shop(match)
}
function closeShop() {
  if (page!=='shop') return
  page='home'; ui.close()
  if (playing) { surface.setActive(true); control.active=true }
}
function score() { if (!match || !playing) return; suspend(); page='score'; ui.scoreboard(match) }
function panned(f: Fighter,channel: 'gun'|'steps',key: string) {
  const local=match?.player
  if (!local || !f.id) { audio.play(key,channel,f.id ? .5 : .93); return }
  const dx=f.x-local.x,dz=f.z-local.z, distance=Math.hypot(dx,dz)
  if (distance>52) return
  const pan=Math.max(-1,Math.min(1,(dx*Math.cos(local.yaw)-dz*Math.sin(local.yaw))/Math.max(1,distance)))
  const dy=f.y-local.y, travel=Math.hypot(dx,dy,dz)
  const blocked=travel>.3 && trace(local.x,local.y+local.visualEye,local.z,dx/travel,dy/travel,dz/travel,travel)<travel-.09
  const volume=(blocked?.54:1)*(channel==='steps'&&f.crouched?.61:1)/(1+distance*(channel==='steps'?.37:.124))
  audio.play(key,channel,volume,pan,blocked)
}
function start(mode: Mode) {
  if (!view) return
  suspend(); view.reset()
  match=new Match(mode,settings,{
    shot(f,x,y,z,tx,ty,tz,impact) {
      view?.shot(f,x,y,z,tx,ty,tz,match?.time ?? 0,impact)
      panned(f,'gun',f.arm.id)
      if (!f.id && impact && f.arm.id!=='blade') audio.play('impact','gun',.17)
    },
    step(f,landed) {
      const indoor=Math.abs(f.x)>11 && Math.abs(f.x)<25 && Math.abs(f.z)<20
      const key=landed ? 'land' : f.y>1.7&&indoor ? 'metal-step' : indoor ? 'concrete-step' : 'step'
      panned(f,'steps',key)
    },
    reload(f) { panned(f,'gun','reload') },
    equip(f) { panned(f,'gun','equip') },
    objective(kind) { audio.play(kind==='round-start'?'start':kind==='round-end'?'end':kind,'ui') },
    hit(f,v,head,killed) { ui.damage(f,v,head,killed,match!.time); if (!f.id && (head || killed)) audio.play(head ? 'head' : 'confirm','ui') },
    end() { suspend(); page='result'; ui.scoreboard(match!,true); audio.play('end','ui') },
  })
  ui.setMatch(match); ui.update(match,0); resume(); audio.play('start','ui')
  if (settings.gyro) void activateGyro()
}
function exit() {
  suspend(); match=null; page='home'; ui.setMatch(null); ui.close(); view?.reset(); frameSoon()
}
async function activateGyro() {
  if (await control.gyro()) return
  settings.gyro=false; save(settings)
  const box=panel.querySelector<HTMLInputElement>('[data-setting=gyro]')
  if (box) box.checked=false
  const message=byId('panel-message')
  if (message) message.textContent='Motion aiming is unavailable or permission was declined.'
}
function fullscreen() {
  const api=host as HTMLElement & {webkitRequestFullscreen?:()=>void}
  const message=byId('panel-message')
  const fallback=()=>{ if (message) message.textContent='Add Harborline to your Home Screen for a standalone window.' }
  try {
    if (host.requestFullscreen && document.fullscreenEnabled) void host.requestFullscreen().catch(fallback)
    else if (api.webkitRequestFullscreen) api.webkitRequestFullscreen()
    else fallback()
  } catch { fallback() }
}
host.addEventListener('click',e=>{
  if (!(e.target instanceof Element)) return
  const button=e.target.closest<HTMLElement>('[data-action]')
  if (!button) return
  const id=button.dataset.action!
  button.blur()
  audio.unlock(); audio.play('click','ui',.36)
  switch(id) {
    case 'defuse': case 'match': case 'practice': start(id); break
    case 'buy': shop(); break
    case 'shop-close': closeShop(); break
    case 'spectate': match?.nextSpectator(); break
    case 'pause': pause(); break
    case 'inspect': control.inspect(); break
    case 'score': score(); break
    case 'resume': resume(); break
    case 'exit': exit(); break
    case 'restart': start(match?.mode ?? 'match'); break
    case 'fullscreen': fullscreen(); break
    case 'settings': page='settings'; ui.settingsPanel(); break
    case 'loadout': page='loadout'; ui.loadout(); break
    case 'back':
      if (match) { page='pause'; ui.pause() } else { page='home'; ui.close() }
      break
    case 'edit-hud': ui.close(); page='editor'; ui.editHud(true,!!match); break
    case 'done-hud': ui.editHud(false,!!match); page='settings'; ui.settingsPanel('Controls'); if (match) ui.update(match,view?.fps ?? 0); break
    case 'reset-hud': resetHud(settings); save(settings); ui.editHud(true,!!match); break
    default:
      if (id==='tab-Controls' || id==='tab-Graphics' || id==='tab-Audio' || id==='tab-Gameplay') {
        ui.settingsPanel(id.slice(4) as 'Controls'|'Graphics'|'Audio'|'Gameplay')
      } else if (id.startsWith('purchase-')) {
        const item=id.slice('purchase-'.length)
        if (page==='shop' && match && (item==='armor'||Object.hasOwn(defusePrices,item))) {
          if (match.purchase(match.player,item as Purchasable)) audio.play('equip','gun')
          ui.shop(match)
        }
      } else if (id.startsWith('weapon-')) {
        const [,slot,weapon]=id.split('-')
        if ((slot==='primary'||slot==='secondary') && weaponIds.includes(weapon as WeaponId)) {
          settings[slot]=weapon as WeaponId; save(settings); ui.apply(); ui.loadout()
        }
      }
  }
})
function frame(now: number) {
  pendingFrame=0
  const elapsed=last ? (now-last)/1000 : 0
  last=now
  if (elapsed>0 && elapsed<.06) {
    rafGap+=(elapsed-rafGap)*.075
    if (!match && baselineFrames<14) {
      baselineGap=Math.min(baselineGap,elapsed)
      observedRefresh=1/baselineGap; baselineFrames++
    } else if (playing && rafGap<1/observedRefresh*.91) observedRefresh=1/rafGap
  }
  if (playing && match) {
    const simulated=Math.min(elapsed,.12)
    if (elapsed>simulated) match.advanceClock(elapsed-simulated)
    accumulator+=simulated
    while (accumulator>=STEP && playing) {
      match.step(control.sample(),STEP); accumulator-=STEP
    }
    if (page==='shop' && !match.canBuy()) closeShop()
    const period=settings.fps ? 1000/settings.fps : 0
    // Align the next cap to refresh boundaries and skip missed deadlines.
    if (!period || now+Math.min(2.2,rafGap*410)>=deadline) {
      if (!deadline || deadline<now-period) deadline=now
      deadline+=period
      const sensitivity=match.player.scope ? settings.scopeSensitivity : 1
      view?.render(match,lastRender ? (now-lastRender)/1000 : 0,observedRefresh,
        control.queuedYaw*sensitivity,control.queuedPitch*sensitivity)
      lastRender=now
    }
    if (now-lastHud>32) {
      ui.update(match,view?.fps??0,settings.diagnostics ? view?.statistics(match) : undefined)
      lastHud=now
    }
    if (playing) frameSoon()
    else ui.update(match,view?.fps ?? 0)
  } else if (!match) {
    view?.render(null,0,60)
    if (baselineFrames<14) {
      if (elapsed>=.06) baselineFrames++
      frameSoon()
    }
  } else view?.render(match,0,60)
}
try {
  view=new View(host,settings)
  frameSoon()
  new ResizeObserver(()=>{view?.invalidate(); frameSoon()}).observe(host)
  view.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault(); pause()})
  view.renderer.domElement.addEventListener('webglcontextrestored',()=>{view?.invalidate(); frameSoon()})
} catch (error) {
  console.error('Harborline could not initialize WebGL',error)
  const note=document.createElement('p')
  note.textContent='Harborline requires WebGL 2. Open the game in a current Safari or Chromium browser with hardware acceleration.'
  note.className='utility'
  byId('home').querySelector('.menu-buttons')?.prepend(note)
}
document.addEventListener('pointerlockchange',()=>{
  if (playing && page!=='shop' && !document.pointerLockElement) pause()
})
document.addEventListener('visibilitychange',()=>{if (!document.hidden) frameSoon()})
document.addEventListener('keydown',e=>{
  if (e.key!=='Escape') return
  if (page==='shop') { closeShop(); return }
  if (playing) { pause(); return }
  if (page==='pause' || page==='score') resume()
})
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load',()=>{
    void navigator.serviceWorker.register(new URL('./sw.js',document.baseURI)).catch(()=>{})
  })
}
