import { hudIds, preset, save, type HudId, type Settings } from './settings.ts'
import { weaponIds, weapons } from './weapons.ts'
import type { Fighter, Match } from './simulation.ts'

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const host=byId('game')
export const home=byId('home')
export const hud=byId('hud')
export const panel=byId('panel')
export const editor=byId('hud-editor')
const touch=byId('touch-controls')
const feed=byId('feed')
const status=byId('status')
const text = (target: HTMLElement,value: string) => { if (target.textContent!==value) target.textContent=value }
const timer=byId('timer'), hs=byId('harbor-score'), cs=byId('customs-score')
const hp=byId('health'), rounds=byId('rounds'), reserve=byId('reserve'), name=byId('weapon-name'), fps=byId('fps')
const healthFill=host.querySelector<HTMLElement>('.health-track i')!
const reloadFill=host.querySelector<HTMLElement>('.reload-track i')!
const scope=byId('scope-mask'), crosshair=byId('crosshair'), hit=byId('hit'), harm=byId('harm')
const available = matchMedia('(pointer: coarse)').matches
if (available || navigator.maxTouchPoints>0) {
  host.classList.add('touch'); byId('control-hint').textContent='TOUCH CONTROLS · LANDSCAPE'
}
const items = Object.fromEntries(hudIds.map(id=>[id,touch.querySelector<HTMLButtonElement>('[data-control="'+id+'"]')!])) as Record<HudId,HTMLButtonElement>
const action=(id: string,label: string,style = 'utility')=>'<button class="'+style+'" data-action="'+id+'">'+label+'</button>'
const tabNames=['Controls','Graphics','Audio','Gameplay'] as const
type Tab = typeof tabNames[number]
type Field = { key: keyof Settings; label: string; values?: [number|string,string][]; min?: number; max?: number; step?: number }
const fields: Record<Tab,Field[]> = {
  Controls:[
    {key:'horizontal',label:'Horizontal sensitivity',min:.2,max:3,step:.05},
    {key:'vertical',label:'Vertical sensitivity',min:.2,max:3,step:.05},
    {key:'buttonSize',label:'Button size',min:.55,max:1.5,step:.05},
    {key:'opacity',label:'Touch button opacity',min:.2,max:1,step:.05},
    {key:'joystickSize',label:'Joystick size',min:.55,max:1.5,step:.05},
    {key:'gyro',label:'Gyroscope'},
    {key:'gyroSensitivity',label:'Gyroscope sensitivity',min:.2,max:3,step:.05},
    {key:'crossSize',label:'Crosshair size',min:3,max:18,step:1},
    {key:'crossColor',label:'Crosshair colour'},
    {key:'crossOpacity',label:'Crosshair opacity',min:.15,max:1,step:.05},
  ],
  Graphics:[
    {key:'preset',label:'Graphics preset',values:[['Low','Low'],['Medium','Medium'],['High','High'],['Custom','Custom']]},
    {key:'fps',label:'Frame rate limit',values:[[30,'30 FPS'],[60,'60 FPS'],[120,'120 FPS'],[0,'Uncapped']]},
    {key:'scale',label:'Render resolution scale',min:.5,max:1.25,step:.05},
    {key:'dynamic',label:'Dynamic resolution'},
    {key:'shadows',label:'Contact shadows',values:[[0,'Off'],[1,'Low'],[2,'High']]},
    {key:'textures',label:'Texture quality',values:[[0,'Flat'],[1,'Medium'],[2,'High']]},
    {key:'antialias',label:'Anti-aliasing (FXAA)'},
    {key:'effects',label:'Effects',values:[[0,'Off'],[1,'Low'],[2,'High']]},
    {key:'fpsCounter',label:'FPS counter'},
  ],
  Audio:[
    {key:'master',label:'Master volume',min:0,max:1,step:.05},{key:'gun',label:'Gunshots',min:0,max:1,step:.05},
    {key:'steps',label:'Footsteps',min:0,max:1,step:.05},{key:'ui',label:'Interface',min:0,max:1,step:.05},
  ],
  Gameplay:[
    {key:'difficulty',label:'Bot difficulty',values:[[0,'Recruit'],[1,'Regular'],[2,'Veteran']]},
    {key:'bots',label:'Bot count',values:[[0,'0'],[1,'1'],[3,'3'],[5,'5'],[7,'7'],[9,'9'],[11,'11']]},
    {key:'duration',label:'Match duration',values:[[1,'1 minute'],[3,'3 minutes'],[5,'5 minutes'],[8,'8 minutes'],[12,'12 minutes']]},
    {key:'fov',label:'Vertical field of view',min:55,max:90,step:1},
  ],
}
export class UI {
  private feedLines: {element: HTMLLIElement; expires: number}[]=[]
  private tab: Tab='Controls'
  private headUntil=0
  private hitUntil=0
  private harmUntil=0
  private selected: HudId='move'
  private drag: {id: HudId; pointer: number}|null=null
  private resize: ResizeObserver
  private range=byId<HTMLInputElement>('edit-size')
  constructor(readonly settings: Settings,private changed: (key?: keyof Settings)=>void) {
    this.resize=new ResizeObserver(()=>this.layout())
    this.resize.observe(host)
    this.apply()
    panel.addEventListener('input',this.setting)
    panel.addEventListener('change',this.setting)
    touch.addEventListener('pointerdown',e=>{
      if (editor.hidden || !(e.target instanceof Element)) return
      const el=e.target.closest<HTMLButtonElement>('[data-control]')
      if (!el) return
      this.selected=el.dataset.control as HudId
      this.selectControl()
      this.drag={id:this.selected,pointer:e.pointerId}
      el.setPointerCapture(e.pointerId)
      e.preventDefault()
    })
    touch.addEventListener('pointermove',e=>{
      if (!this.drag || this.drag.pointer!==e.pointerId) return
      const p=this.settings.positions[this.drag.id], limits=this.limits(this.drag.id)
      const rect=host.getBoundingClientRect()
      p.x=Math.max(limits[0],Math.min(100-limits[0],(e.clientX-rect.left)/rect.width*100))
      p.y=Math.max(limits[1],Math.min(100-limits[1],(e.clientY-rect.top)/rect.height*100))
      this.layout()
    })
    const stop=(e: PointerEvent)=>{
      if (this.drag?.pointer===e.pointerId) { this.drag=null; save(this.settings) }
    }
    touch.addEventListener('pointerup',stop); touch.addEventListener('pointercancel',stop); touch.addEventListener('lostpointercapture',stop)
    this.range.addEventListener('input',()=>{
      this.settings.positions[this.selected].scale=Number(this.range.value); this.apply(); save(this.settings)
    })
  }
  private limits(id: HudId) {
    const size=this.size(id)
    return [Math.min(30,(size*.5+4)/host.clientWidth*100),Math.min(30,(size*.5+4)/host.clientHeight*100)]
  }
  private size(id: HudId) {
    const unit=Math.min(host.clientHeight,host.clientWidth)
    const base=Math.max(32,Math.min(79,unit*.107))
    const multiplier=id==='move' ? 1.86*this.settings.joystickSize : (id==='fire' ? 1.29 : 1)*this.settings.buttonSize
    return base*multiplier*this.settings.positions[id].scale
  }
  private layout() {
    if (!host.clientWidth || !host.clientHeight) return
    const computed=getComputedStyle(document.documentElement)
    const left=Math.max(4,parseFloat(computed.getPropertyValue('--safe-left')) || 4)/host.clientWidth*100
    const right=Math.max(4,parseFloat(computed.getPropertyValue('--safe-right')) || 4)/host.clientWidth*100
    for (const id of hudIds) {
      const p=this.settings.positions[id], el=items[id], size=this.size(id), [mx,my]=this.limits(id)
      el.style.left=Math.max(mx+left,Math.min(100-mx-right,p.x))+'%'
      el.style.top=Math.max(my,Math.min(100-my,p.y))+'%'
      el.style.width=size+'px'; el.style.height=size+'px'
      el.style.opacity=editor.hidden ? String(this.settings.opacity) : '1'
    }
  }
  apply() {
    crosshair.style.setProperty('--reticle',(this.settings.crossSize*2+5)+'px')
    crosshair.style.setProperty('--reticle-color',this.settings.crossColor)
    crosshair.style.setProperty('--reticle-opacity',String(this.settings.crossOpacity))
    fps.hidden=!this.settings.fpsCounter
    text(byId('home-weapon'),weapons[this.settings.primary].name+' / '+weapons[this.settings.secondary].name)
    this.layout()
  }
  setMatch(match: Match|null) {
    home.hidden=!!match; hud.hidden=!match; touch.hidden=!match
    items.scope.hidden=match?.player.arm.id!=='overlook'
    this.feedLines.length=0; feed.replaceChildren()
    this.hitUntil=0; this.harmUntil=0; this.headUntil=0
  }
  update(match: Match,fpsValue: number) {
    const f=match.player, w=weapons[f.arm.id], mag=f.arm.ammo[f.arm.id], t=match.time
    text(hs,String(match.scores[0])); text(cs,String(match.scores[1]))
    const remaining=Math.max(0,Math.ceil(match.duration-t))
    text(timer,match.mode==='practice' ? '—' : String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0'))
    text(byId('match-mode'),match.mode==='practice' ? 'RANGE' : 'TDM')
    text(fps,fpsValue ? fpsValue+' FPS' : '— FPS')
    text(hp,String(f.hp)); healthFill.style.transform='scaleX('+f.hp/100+')'
    text(name,w.name.toUpperCase()); text(rounds,f.arm.id==='blade' ? '—' : String(mag.rounds))
    text(reserve,f.arm.id==='blade' ? '' : ' / '+mag.reserve)
    reloadFill.style.transform='scaleX('+(f.arm.reloadAt ? Math.max(0,1-(f.arm.reloadAt-t)/w.reload) : 0)+')'
    scope.hidden=!f.scope || f.hp<=0; crosshair.hidden=!scope.hidden || f.hp<=0
    items.scope.hidden=f.arm.id!=='overlook'
    hit.style.opacity=t<this.hitUntil ? String(Math.min(1,(this.hitUntil-t)*8)) : '0'
    hit.style.color=t<this.headUntil ? '#efb775' : '#f2f0e6'
    harm.style.opacity=t<this.harmUntil ? String(Math.min(.64,(this.harmUntil-t)*2)) : '0'
    text(status,f.hp<=0 ? 'RESPAWN IN '+Math.max(1,Math.ceil(f.respawn-t)) : f.arm.reloadAt ? 'RELOADING' : t<this.headUntil ? 'HEADSHOT' : '')
    while (this.feedLines.length && (this.feedLines[0].expires<t || this.feedLines.length>5)) this.feedLines.shift()!.element.remove()
  }
  damage(f: Fighter,v: Fighter,head: boolean,killed: boolean,t: number) {
    if (!f.id) { this.hitUntil=t+.19; if (head) this.headUntil=t+.68 }
    if (!v.id) this.harmUntil=t+.38
    if (!killed) return
    const li=document.createElement('li'), attacker=document.createElement('span'), victim=document.createElement('span'), label=document.createElement('b')
    attacker.textContent=f.name; attacker.className=f.team ? 'customs':'harbor'
    victim.textContent=v.name; victim.className=v.team ? 'customs':'harbor'
    label.textContent=head ? '  ◇ HEAD  ' : '  ›  '
    li.append(attacker,label,victim); feed.append(li); this.feedLines.push({element:li,expires:t+5})
  }
  close() { panel.hidden=true; panel.replaceChildren() }
  private show(title: string,body: string,narrow=false,back='back') {
    panel.innerHTML='<div class="card'+(narrow?' narrow':'')+'" role="dialog" aria-label="'+title+'"><header><h2>'+title+
      '</h2>'+action(back,'Back')+'</header>'+body+'</div>'
    panel.hidden=false
    panel.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll:true})
  }
  pause() {
    this.show('Paused','<div class="stack">'+action('resume','Resume','utility primary')+action('settings','Settings')+
      action('restart','Restart match')+action('fullscreen','Fullscreen')+action('exit','Exit match')+'</div><p id="panel-message"></p>',true,'resume')
  }
  loadout() {
    const list=(ids: typeof weaponIds,key:'primary'|'secondary')=>ids.map(id=>
      '<button class="loadout-item" data-action="weapon-'+key+'-'+id+'" aria-pressed="'+(id===this.settings[key])+'"><strong>'+
      weapons[id].name+'</strong><small>'+weapons[id].category+' · '+weapons[id].capacity+' RDS</small></button>').join('')
    this.show('Loadout','<p>PRIMARY</p><div class="loadout-list">'+list(weaponIds.slice(0,6),'primary')+
      '</div><p>SIDEARM</p><div class="loadout-list">'+list(['hush','marshal'],'secondary')+'</div><p>Field Knife is always carried.</p>')
  }
  scoreboard(match: Match,ended=false) {
    const title=ended ? match.scores[0]===match.scores[1] ? 'Draw' : match.scores[0]>match.scores[1] ? 'Victory' : 'Defeat' : 'Scoreboard'
    let rows=''
    for (const team of [0,1]) {
      rows+='<tr class="'+(team?'customs':'harbor')+'"><td><strong>'+(team?'Customs':'Harbor')+'</strong></td><td colspan="2">'+match.scores[team]+'</td></tr>'
      const ranking=match.fighters.filter(f=>f.team===team).sort((a,b)=>b.kills-a.kills || a.deaths-b.deaths)
      for (const f of ranking) rows+='<tr><td>'+f.name+'</td><td>'+f.kills+'</td><td>'+f.deaths+'</td></tr>'
    }
    this.show(title,'<table class="table"><thead><tr><th>Operative</th><th>K</th><th>D</th></tr></thead><tbody>'+rows+
      '</tbody></table>'+(ended?'<div class="stack" style="margin-top:12px">'+action('restart','Play again','utility primary')+action('exit','Main menu')+'</div>':''),false,ended?'exit':'resume')
  }
  settingsPanel(tab = this.tab) {
    this.tab=tab
    const tabs=tabNames.map(t=>'<button class="utility" data-action="tab-'+t+'" aria-pressed="'+(t===tab)+'">'+t+'</button>').join('')
    const rows=fields[tab].map(({key,label,values,min,max,step})=>{
      const value=this.settings[key]
      const control=values ? '<select data-setting="'+key+'">'+values.map(([v,caption])=>
        '<option value="'+v+'"'+(v===value?' selected':'')+'>'+caption+'</option>').join('')+'</select>' :
        typeof value==='boolean' ? '<input data-setting="'+key+'" type="checkbox"'+(value?' checked':'')+'>' :
        key==='crossColor' ? '<input data-setting="'+key+'" type="color" value="'+(/^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#f3f1db')+'">' :
        '<input data-setting="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output>'+value+'</output>'
      return '<label class="setting"><span>'+label+'</span>'+control+'</label>'
    }).join('')
    this.show('Settings','<nav class="tabs" aria-label="Settings categories">'+tabs+'</nav>'+
      (tab==='Controls' ? action('edit-hud','Edit HUD layout') : '')+'<div class="config">'+rows+'</div>'+
      (tab==='Gameplay' ? '<p>Bot count and match duration apply at the next match start.</p>' : '')+'<p id="panel-message" role="status"></p>')
  }
  editHud(active: boolean,hasMatch: boolean) {
    editor.hidden=!active
    touch.hidden=!active&&!hasMatch
    if (active) items.scope.hidden=false
    host.classList.toggle('editing',active)
    if (active) this.selectControl()
    this.layout()
  }
  private selectControl() {
    for (const id of hudIds) items[id].classList.toggle('selected',id===this.selected)
    this.range.value=String(this.settings.positions[this.selected].scale)
    this.range.setAttribute('aria-label',this.selected+' button size')
  }
  private setting=(e: Event)=>{
    const el=e.target
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.dataset.setting) return
    if (e.type==='change' && el instanceof HTMLInputElement && el.type==='range') return
    if (e.type==='input' && !(el instanceof HTMLInputElement && el.type==='range')) return
    const key=el.dataset.setting as keyof Settings
    const initial=this.settings[key]
    const value=typeof initial==='boolean' && el instanceof HTMLInputElement ? el.checked :
      typeof initial==='number' ? Number(el.value) : el.value
    Object.assign(this.settings,{[key]:value})
    if (key==='preset' && value!=='Custom') { preset(this.settings,String(value)); this.settingsPanel() }
    if (key==='scale'||key==='shadows'||key==='textures'||key==='effects'||key==='antialias') {
      this.settings.preset='Custom'
      const select=panel.querySelector<HTMLSelectElement>('[data-setting=preset]')
      if (select) select.value='Custom'
    }
    if (el.nextElementSibling instanceof HTMLOutputElement) el.nextElementSibling.value=String(value)
    this.apply(); save(this.settings); this.changed(key)
  }
}
