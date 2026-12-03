import { weapons, weaponIds, type WeaponId } from './weapons.ts'
import type { Settings } from './settings.ts'

export class Sound {
  private context?: AudioContext
  private ambient?: GainNode
  private buffers = new Map<string,AudioBuffer>()
  constructor(private settings: Settings) {}
  unlock() {
    try {
      if (!this.context) this.make()
      void this.context?.resume().catch(()=>{})
    } catch { /* An unsupported or restricted audio session leaves gameplay available. */ }
  }
  private make() {
    type SafariWindow = Window & { webkitAudioContext?: typeof AudioContext }
    const Ctx=window.AudioContext ?? (window as SafariWindow).webkitAudioContext
    if (!Ctx) return
    const audio=this.context=new Ctx()
    const rate=audio.sampleRate
    const synth=(key: string,length: number,shape: (t: number,noise: number,low: number)=>number) => {
      const buffer=audio.createBuffer(1,Math.ceil(rate*length),rate), data=buffer.getChannelData(0)
      let low=0
      for(let i=0;i<data.length;i++) {
        const noise=Math.random()*2-1
        low+=(noise-low)*.13
        data[i]=Math.max(-1,Math.min(1,shape(i/rate,noise,low)))
      }
      this.buffers.set(key,buffer)
      return buffer
    }
    for(const [i,id] of weaponIds.entries()) {
      const heavy=weapons[id].damage/55
      synth(id,id==='blade'?.24:.38,(t,n,l)=>{
        if (id==='blade') return (n-l)*Math.sin(Math.PI*t/.24)**4*.29
        const crack=n*Math.exp(-t*(78+i*6))*.79
        const thump=Math.sin(6.283*((148-i*10)*t-68*t*t))*Math.exp(-t*(26-heavy*5))*.61
        const tail=l*Math.exp(-t*(12-heavy))*heavy*.53
        return crack+thump+tail
      })
    }
    synth('step',.22,(t,n,l)=>(l*.9+Math.sin(t*490)*.22+n*.13)*Math.exp(-t*23)*.64)
    synth('reload',.6,(t,n,l)=>{
      const e=(start: number,decay: number)=>t>=start ? Math.exp(-(t-start)*decay) : 0
      return (l*.5+n*.19+Math.sin(t*2780)*.13)*(e(.015,65)+e(.185,53)+e(.41,79))
    })
    synth('impact',.12,(t,n,l)=>(l*.8+n*.3)*Math.exp(-t*44))
    synth('head',.17,(t,n)=>Math.sin(t*8100)*.25*Math.exp(-t*39)+n*.2*Math.exp(-t*90))
    synth('click',.1,(t)=>Math.sin(t*2700)*Math.exp(-t*41)*.32)
    for(const [key,a,b] of [['start',330,492],['end',392,294]] as const) {
      synth(key,.67,(t)=>Math.sin(t*6.283*(t<.2?a:b))*Math.exp(-(t% .2)*13)*Math.exp(-t*2)*.38)
    }
    const loop=synth('room',4,(t,_n,l)=>(l+Math.sin(t*Math.PI*48)*.14)*.05*(.65+.35*Math.cos(t*Math.PI/2)))
    const source=audio.createBufferSource(); source.buffer=loop; source.loop=true
    const gain=this.ambient=audio.createGain(); gain.gain.value=0
    source.connect(gain).connect(audio.destination); source.start()
  }
  setAmbient(active: boolean) {
    if (this.context && this.ambient) {
      this.ambient.gain.setTargetAtTime(active ? this.settings.master*.26 : 0,this.context.currentTime,.06)
    }
  }
  play(key: string,channel: 'gun'|'steps'|'ui',level=1,pan=0) {
    const audio=this.context, buffer=this.buffers.get(key)
    if (!audio || !buffer || audio.state!=='running') return
    const volume=this.settings.master*this.settings[channel]*level
    if (volume<.006) return
    const source=audio.createBufferSource(), gain=audio.createGain()
    source.buffer=buffer; source.playbackRate.value=key==='step' ? .88+Math.random()*.24 : 1
    gain.gain.value=volume; source.connect(gain)
    if (typeof audio.createStereoPanner==='function' && pan) {
      const stereo=audio.createStereoPanner()
      stereo.pan.value=pan; gain.connect(stereo).connect(audio.destination)
    } else gain.connect(audio.destination)
    source.start()
  }
}
