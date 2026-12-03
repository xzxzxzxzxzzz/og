import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boxes, signs, type Surface } from './map.ts'
import { canvas } from './environment.ts'
import { block,compact,tube } from './modeling.ts'

const palette: Record<Surface,string> = {
  asphalt:'#757b78',pavers:'#9a9f98',concrete:'#b8b9af',brick:'#a08271',plaster:'#c3bda1',steel:'#69777c',
  rust:'#a76044',wood:'#9d8056',dark:'#3a474d',glass:'#64878d',stripe:'#c7a958',blue:'#4b7787',roof:'#67777c',
}
function materialTexture(surface: Surface,dimension: number) {
  const c=canvas(dimension), g=c.getContext('2d')!
  const d=dimension/128
  g.scale(d,d)
  g.fillStyle=palette[surface]; g.fillRect(0,0,128,128)
  let seed=723
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  if (surface==='brick') {
    g.fillStyle='#72695f'; g.fillRect(0,0,128,128)
    for (let y=0;y<8;y++) for (let x=-1;x<4;x++) {
      const px=x*32+(y%2)*16, shade=(rnd()-.5)*19
      g.fillStyle='rgb('+(153+shade)+','+(120+shade)+','+(103+shade)+')'
      g.fillRect(px+.7,y*16+1.1,31,14.8)
      g.fillStyle='#e3baa158'; g.fillRect(px+.7,y*16+1.1,31,.75)
      g.fillStyle='#472f273f'; g.fillRect(px+.7,y*16+14.6,31,1.15)
      for (let detail=0;detail<13;detail++) {
        g.fillStyle=rnd()>.5?'#fad5bc11':'#301d1a16'
        g.fillRect(px+1+rnd()*29,y*16+2+rnd()*11,2+rnd()*2,.6+rnd()*.7)
      }
    }
  }
  if (surface==='pavers') {
    g.fillStyle='#686e69'; g.fillRect(0,0,128,128)
    for (let row=0;row<8;row++) for (let col=-1;col<8;col++) {
      const tone=138+rnd()*35, x=col*16+(row%2)*8, y=row*16
      g.fillStyle='rgb('+tone+','+(tone+4)+','+(tone-1)+')'
      g.fillRect(x+.58,y+.54,15,15)
      g.fillStyle='#dae0d362'; g.fillRect(x+.58,y+.54,15,.52)
    }
  }
  if (surface==='wood') {
    for (let y=0;y<128;y+=128/6) {
      const tone=g.createLinearGradient(0,y,0,y+128/6)
      tone.addColorStop(0,'#2b231087'); tone.addColorStop(.12,'#422e1735')
      tone.addColorStop(.76,'#edce832a'); tone.addColorStop(1,'#38260f60')
      g.fillStyle=tone; g.fillRect(0,y,128,128/6)
      for (let i=0;i<35;i++) {
        g.fillStyle=rnd()>.66?'#f8d08243':'#4c341b29'
        g.fillRect(rnd()*128,y+rnd()*21,6+rnd()*70,.21+rnd()*.61)
      }
    }
  }
  if (surface==='concrete'||surface==='plaster'||surface==='roof') {
    const damp=g.createLinearGradient(0,0,0,128)
    damp.addColorStop(0,'#383e3548'); damp.addColorStop(.18,'#4e514227')
    damp.addColorStop(.76,'#d6d4a911'); damp.addColorStop(1,'#4f55492b')
    g.fillStyle=damp; g.fillRect(0,0,128,128)
    if (surface!=='plaster') {
      g.fillStyle='#343c3854'; g.fillRect(0,0,128,1); g.fillRect(0,0,1,128)
      g.fillStyle='#ffffd54d'; g.fillRect(1,1,126,.75)
      for (const x of [9,119]) for (const y of [10,117]) {
        g.fillStyle='#45473e66'; g.fillRect(x,y,1.7,1.6)
      }
    }
    for(let i=0;i<85;i++) {
      g.fillStyle=rnd()>.45?'#45483a12':'#f7ebcf17'
      g.fillRect(rnd()*128,rnd()*128,.45+rnd()*2.4,1+rnd()*29)
    }
  }
  if (surface==='glass') {
    const sheen=g.createLinearGradient(0,0,85,128)
    sheen.addColorStop(0,'#9bb9bd'); sheen.addColorStop(.34,'#7698a2')
    sheen.addColorStop(.36,'#607d86'); sheen.addColorStop(.7,'#566e75'); sheen.addColorStop(1,'#426672')
    g.fillStyle=sheen; g.fillRect(0,0,128,128)
    g.fillStyle='#a7c5c833'; g.fillRect(0,13,128,4)
    g.fillStyle='#2d4e5844'; g.fillRect(0,92,128,36)
  }
  if (surface==='blue'||surface==='rust'||surface==='steel') {
    for(let i=0;i<84;i++) {
      g.fillStyle=rnd()>.46?'#e8d0b02d':'#292a2653'
      g.fillRect(rnd()*128,rnd()*128,.18+rnd()*1.7,.4+rnd()*17)
    }
    g.fillStyle='#211d1b32'; g.fillRect(0,2,128,.7)
    for(let i=0;i<21;i++) {
      g.fillStyle='#52392a47'; g.fillRect(rnd()*128,rnd()*10,1+rnd()*5,.35+rnd()*1.3)
    }
  }
  if (surface==='asphalt') {
    for (let i=0;i<13;i++) {
      const x=rnd()*128,y=rnd()*128,r=4+rnd()*19
      const stain=g.createRadialGradient(x,y,0,x,y,r)
      stain.addColorStop(0,i%2?'#3d4a4a25':'#c1b69830'); stain.addColorStop(1,'#757b7800')
      g.fillStyle=stain; g.fillRect(x-r,y-r,r*2,r*2)
    }
  }
  for (let i=0;i<6600;i++) {
    g.fillStyle=rnd()>.52?'#fffaf01d':'#26232023'
    g.fillRect(rnd()*128,rnd()*128,rnd()*1.33+.22,rnd()*1.1+.19)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping; map.colorSpace=T.SRGBColorSpace
  map.anisotropy=dimension>128 ? 4 : 1
  return map
}
function addQuayFixtures(scene: T.Scene) {
  const iron=new T.MeshLambertMaterial({color:0x576368})
  const conduit=new T.MeshLambertMaterial({color:0x8a9491})
  const dark=new T.MeshLambertMaterial({color:0x333f40})
  const armature=new T.MeshLambertMaterial({color:0x969578})
  const glass=new T.MeshLambertMaterial({color:0xb9c5b4})
  const baked=new T.MeshLambertMaterial({vertexColors:true})
  for (const [house,light] of [[-18,-.4],[18,.55]] as const) {
    const group=new T.Group()
    for (const z of [-13,-4,4,13]) {
      // Raised service trusses, conduit and inward-facing utility lights.
      block(group,iron,house,5.12,z,13.3,.128,.095)
      for (const dx of [-5.6,-3,0,3,5.6]) block(group,iron,house+dx,5.0,z,.228,.118,.258)
      block(group,dark,house+light,4.86,z,1.50,.128,.217,.018)
      block(group,glass,house+light,4.784,z,1.31,.032,.167,.006)
      for (const side of [-1,1]) {
        const wall=house+side*6.72
        block(group,conduit,wall,4.03,z,.074,2.0,.077,.012)
        block(group,armature,wall+side*-.029,3.17,z,.112,.19,.211,.016)
        block(group,dark,wall+side*-.093,3.17,z,.048,.072,.084,.006)
      }
    }
    for (const z of [-16,-5,5,16]) {
      const x=house+(house<0?7:-7)
      const face=house<0?1:-1
      tube(group,conduit,x+face*.304,4.44,z,.048,2.79)
      for (const end of [-1,1]) tube(group,dark,x+face*.304,4.44,z+end*1.05,.063,.076)
      block(group,iron,x+face*.26,4.39,z+.77,.183,.049,.117)
    }
    compact(group,baked)
    scene.add(group)
  }
}
export function createMap(scene: T.Scene) {
  const materials = new Map<Surface,T.MeshLambertMaterial>()
  const batches = new Map<string,{ material: Surface; geometry: T.BufferGeometry[] }>()
  for (const b of boxes) {
    const key=b.material+' '+Math.floor(b.x/19)+' '+Math.floor(b.z/19)
    let batch=batches.get(key)
    if (!batch) batches.set(key,batch={material:b.material,geometry:[]})
    const geom=new T.BoxGeometry(b.w,b.h,b.d)
    const uv=geom.attributes.uv
    const world=geom.attributes.position
    const normal=geom.attributes.normal
    const tint=new Float32Array(world.count*3)
    for (let i=0;i<uv.count;i++) {
      const px=world.getX(i)+b.x, py=world.getY(i)+b.y, pz=world.getZ(i)+b.z
      const ny=normal.getY(i)
      const repeat=b.material==='asphalt'?4:b.material==='brick'?2.65:b.material==='pavers'?2.8:2.05
      uv.setXY(i,(normal.getX(i)?pz:px)/repeat,(ny ? -pz : py)/repeat)
      const interior=Math.abs(b.x)>11.05 && Math.abs(b.x)<24.95 && Math.abs(b.z)<19.8
      const shading=ny<0 ? .62 : interior ? .72+Math.min(1,Math.max(0,py)/5)*.19 : .82+Math.min(1,Math.max(0,py)/2.8)*.18
      tint.set([shading,shading,Math.min(1,shading+.027)],i*3)
    }
    geom.setAttribute('color',new T.BufferAttribute(tint,3))
    geom.translate(b.x,b.y,b.z); batch.geometry.push(geom)
  }
  for (const batch of batches.values()) {
    let m=materials.get(batch.material)
    if (!m) {
      m=new T.MeshLambertMaterial({color:palette[batch.material],vertexColors:true})
      materials.set(batch.material,m)
    }
    scene.add(new T.Mesh(mergeGeometries(batch.geometry),m))
    for (const geom of batch.geometry) geom.dispose()
  }
  for (const s of signs) {
    const c=canvas(512,86), g=c.getContext('2d')!
    g.fillStyle=s.dark?'#263d47':'#d7d3b8'; g.fillRect(0,0,512,86)
    g.fillStyle=s.dark?'#b48b4c':'#4a6464'; g.fillRect(0,0,512,6)
    g.strokeStyle=s.dark?'#bec9b853':'#49473761'; g.lineWidth=2; g.strokeRect(7,10,498,69)
    for (const x of [19,493]) for (const y of [21,68]) {
      g.fillStyle=s.dark?'#81908f':'#807c69'; g.fillRect(x-2,y-2,4,4)
    }
    g.font='bold 33px monospace'; g.textAlign='center'; g.textBaseline='middle'
    g.fillStyle=s.dark?'#e1e4d3':'#25353a'; g.fillText(s.text,256,46,452)
    const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace
    const mesh=new T.Mesh(new T.PlaneGeometry(s.width,s.width*86/512),new T.MeshBasicMaterial({map}))
    mesh.position.set(s.x,s.y,s.z); mesh.rotation.y=s.yaw; scene.add(mesh)
  }
  addQuayFixtures(scene)
  let last=-1
  return (quality: number) => {
    if (quality===last) return
    last=quality
    for (const [key,m] of materials) {
      m.map?.dispose()
      m.map=quality ? materialTexture(key,quality===2 ? 512 : 256) : null
      m.color.set(quality ? '#ffffff' : palette[key])
      m.needsUpdate=true
    }
  }
}
