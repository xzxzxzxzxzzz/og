interface ActionTouch {
  button: HTMLButtonElement
  x: number
  y: number
}

/** Keep browser gestures off the match surface while leaving menus zoomable. */
export class PlaySurface {
  private active=false
  private actionTouches=new Map<number,ActionTouch>()
  private lastAction?: { button: HTMLButtonElement; time: number }

  constructor(private host: HTMLElement,interrupted: ()=>void) {
    const cancel=(event: Event)=>{
      if (this.active && event.cancelable) event.preventDefault()
    }
    for (const type of ['touchstart','touchmove','touchend','gesturestart','gesturechange','gestureend']) {
      host.addEventListener(type,cancel,{capture:true,passive:false})
    }
    // WebKit can deliver proprietary gesture events to the document itself.
    for (const type of ['gesturestart','gesturechange','gestureend']) {
      document.addEventListener(type,cancel,{capture:true,passive:false})
    }
    for (const type of ['dblclick','contextmenu','selectstart','dragstart']) host.addEventListener(type,cancel,true)
    host.addEventListener('pointerdown',this.down,true)
    host.addEventListener('pointerup',this.up,true)
    host.addEventListener('pointercancel',e=>this.actionTouches.delete(e.pointerId),true)
    host.addEventListener('click',this.deduplicate,true)

    addEventListener('blur',interrupted)
    addEventListener('pagehide',interrupted)
    document.addEventListener('visibilitychange',()=>{ if (document.hidden) interrupted() })
    const portrait=matchMedia('(orientation: portrait)')
    const pauseInPortrait=(matches: boolean)=>{
      if (this.active && matches && (navigator.maxTouchPoints>0 || host.classList.contains('touch'))) interrupted()
    }
    portrait.addEventListener('change',event=>pauseInPortrait(event.matches))
    addEventListener('resize',()=>pauseInPortrait(portrait.matches))
  }

  setActive(active: boolean) {
    this.active=active
    this.host.classList.toggle('playing',active)
    document.documentElement.classList.toggle('match-active',active)
    this.actionTouches.clear()
  }

  private down=(event: PointerEvent)=>{
    if (!this.active || event.pointerType!=='touch' || !(event.target instanceof Element)) return
    const button=event.target.closest<HTMLButtonElement>('button[data-action]')
    if (button && !button.disabled) this.actionTouches.set(event.pointerId,{button,x:event.clientX,y:event.clientY})
  }

  private up=(event: PointerEvent)=>{
    const tap=this.actionTouches.get(event.pointerId)
    if (!tap) return
    this.actionTouches.delete(event.pointerId)
    if (!this.active || tap.button.disabled || Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>15) return
    const released=document.elementFromPoint(event.clientX,event.clientY)
    if (!released || !tap.button.contains(released)) return
    this.lastAction={button:tap.button,time:performance.now()}
    tap.button.click()
  }

  private deduplicate=(event: MouseEvent)=>{
    const recent=this.lastAction
    if (event.isTrusted && event.detail && recent && event.target instanceof Node &&
        recent.button.contains(event.target) && performance.now()-recent.time<390) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
}
