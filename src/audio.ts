import { weaponIds } from './weapons.ts'
import type { Settings } from './settings.ts'

export class Sound {
  private context?: AudioContext
  private ambient?: GainNode
  private voices=0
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
    // Short layers share the same generated noise pass, with distinct envelopes per weapon.
    const pitch=[139,170,156,223,99,80,208,68,0]
    const weight=[.73,.52,.57,.27,.78,.91,.38,.84,0]
    for(const [i,id] of weaponIds.entries()) {
      const heavy=weight[i]
      synth(id,id==='blade'?.27:.39+heavy*.09,(t,n,l)=>{
        if (id==='blade') return (n-l)*Math.sin(Math.PI*t/.27)**5*.23
        const crack=(n-l)*Math.exp(-t*(88+i*5))*(id==='hush'?.46:.77)
        const thump=Math.sin(6.283*(pitch[i]*t-79*t*t))*Math.exp(-t*(32-heavy*16))*heavy
        const echo=t>.044 ? l*Math.exp(-(t-.044)*(18-heavy*7))*heavy*.37 : 0
        const action=t>.053 ? (n*.21+Math.sin(t*(1750+i*246))*.12)*Math.exp(-(t-.053)*67) : 0
        return Math.tanh((crack+thump+echo+action)*1.22)
      })
    }
    for (const [key,frequency,grain] of [['step',72,.23],['concrete-step',105,.34],['metal-step',169,.43],['land',61,.25]] as const) {
      synth(key,.22,(t,n,l)=>(l*.71+Math.sin(t*Math.PI*2*frequency)*.37+n*grain)*Math.exp(-t*27)*.53)
    }
    synth('reload',.9,(t,n,l)=>{
      const e=(start: number,decay: number)=>t>=start ? Math.exp(-(t-start)*decay) : 0
      return (l*.5+n*.19+Math.sin(t*2780)*.16)*(e(.027,65)+e(.158,53)+e(.53,79)+e(.775,86))
    })
    synth('impact',.17,(t,n,l)=>(l*.68+n*.39)*Math.exp(-t*42))
    synth('head',.18,(t,n)=>Math.sin(t*7510)*.24*Math.exp(-t*32)+n*.16*Math.exp(-t*90))
    synth('confirm',.21,(t,n)=>Math.sin(t*3710)*.24*Math.exp(-t*27)+n*.11*Math.exp(-t*65))
    synth('charge-planted',.44,(t)=>Math.sin(t*1697)*Math.exp(-(t%.138)*17)*.21)
    synth('charge-defused',.33,(t)=>Math.sin(t*1232)*Math.exp(-t*8)*.24)
    synth('equip',.18,(t,n,l)=>(l*.29+n*.13+Math.sin(t*2860)*.06)*Math.exp(-t*23))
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
  play(key: string,channel: 'gun'|'steps'|'ui',level=1,pan=0,obstructed=false) {
    const audio=this.context, buffer=this.buffers.get(key)
    if (!audio || !buffer || audio.state!=='running') return
    const volume=this.settings.master*this.settings[channel]*level
    if (volume<.006 || this.voices>=24) return
    const source=audio.createBufferSource(), gain=audio.createGain()
    source.buffer=buffer
    source.playbackRate.value=channel==='steps' ? .90+Math.random()*.20 : key==='reload' ? 1.01 : .98+Math.random()*.04
    gain.gain.value=volume; source.connect(gain)
    let output: AudioNode=gain
    if (obstructed) {
      const filter=audio.createBiquadFilter()
      filter.type='lowpass'; filter.frequency.value=1250
      output=output.connect(filter)
    }
    if (typeof audio.createStereoPanner==='function' && pan) {
      const stereo=audio.createStereoPanner()
      stereo.pan.value=pan; output=output.connect(stereo)
    }
    output.connect(audio.destination)
    this.voices++
    source.onended=()=>{ this.voices--; source.disconnect(); gain.disconnect(); output.disconnect() }
    source.start()
  }
}
