import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boxes, signs, type Surface } from './map.ts'
import type { WeaponId } from './weapons.ts'

const palette: Record<Surface,string> = {
  asphalt:'#747873',concrete:'#a6a799',brick:'#927964',plaster:'#a7a892',steel:'#626969',
  rust:'#8c5443',wood:'#947952',dark:'#373c3d',glass:'#607575',stripe:'#b9a464',blue:'#426776',roof:'#6c7471',
}
export function canvas(w: number,h = w) {
  const c = document.createElement('canvas'); c.width=w; c.height=h
  return c
}
function materialTexture(surface: Surface,dimension: number) {
  const c=canvas(dimension), g=c.getContext('2d')!
  const d=dimension/128
  g.scale(d,d)
  g.fillStyle=palette[surface]; g.fillRect(0,0,128,128)
  let seed=723
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  if (surface==='brick') {
    for (let y=0; y<8; y++) for (let x=-1; x<4; x++) {
      const px=x*32+(y%2)*16
      g.fillStyle=rnd()>.5?'#fff1c614':'#32251527'; g.fillRect(px,y*16,32,16)
      g.fillStyle='#d2c1a866'; g.fillRect(px,y*16,32,1); g.fillRect(px,y*16,1,16)
    }
  }
  if (surface==='wood') {
    for (let y=0; y<128; y+=21.3) {
      g.fillStyle='#342819b0'; g.fillRect(0,y,128,1.2)
      for (let i=0; i<20; i++) {
        g.fillStyle=rnd()>.5?'#e6bb7638':'#3f2b1a34'
        g.fillRect(rnd()*128,y+rnd()*21,18+rnd()*65,.4+rnd())
      }
    }
  }
  if (surface==='concrete' || surface==='plaster' || surface==='glass' || surface==='roof') {
    g.fillStyle='#292e2d3f'; g.fillRect(0,0,128,1); g.fillRect(0,0,1,128)
    if (surface==='glass') {
      g.fillStyle='#252f2e99'; g.fillRect(63,0,3,128)
      g.fillStyle='#afc2bc46'; g.fillRect(0,13,128,11)
    }
    for(let i=0;i<30;i++) {
      g.fillStyle='#45483a10'; g.fillRect(rnd()*128,rnd()*128,.5+rnd()*3,5+rnd()*42)
    }
  }
  for (let i=0;i<5600;i++) {
    g.fillStyle=rnd()>.49?'#fffaf017':'#26232021'
    g.fillRect(rnd()*128,rnd()*128,rnd()*2+.3,rnd()*2+.25)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping; map.colorSpace=T.SRGBColorSpace
  map.anisotropy=dimension>128 ? 4 : 1
  return map
}
export function createMap(scene: T.Scene) {
  const materials = new Map<Surface,T.MeshLambertMaterial>()
  const batches = new Map<string,{ material: Surface; geometry: T.BufferGeometry[] }>()
  for (const b of boxes) {
    const key=b.material+' '+Math.floor(b.x/15)+' '+Math.floor(b.z/15)
    let batch=batches.get(key)
    if (!batch) batches.set(key,batch={material:b.material,geometry:[]})
    const geom=new T.BoxGeometry(b.w,b.h,b.d)
    const uv=geom.attributes.uv
    const world=geom.attributes.position
    const normal=geom.attributes.normal
    const tint=new Float32Array(world.count*3)
    for (let i=0;i<uv.count;i++) {
      const px=world.getX(i)+b.x, py=world.getY(i)+b.y, pz=world.getZ(i)+b.z
      const isTop=!!normal.getY(i)
      const repeat=b.material==='asphalt'?4:b.material==='brick'?2.65:2.05
      uv.setXY(i,(normal.getX(i)?pz:px)/repeat,(isTop ? -pz : py)/repeat)
      const shading=isTop ? 1 : .89+Math.min(1,Math.max(0,py)/2)*.11
      tint.set([shading,shading,shading],i*3)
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
    g.fillStyle=s.dark?'#233238':'#d4d0af'; g.fillRect(0,0,512,86)
    g.strokeStyle=s.dark?'#899d99':'#625a44'; g.lineWidth=2; g.strokeRect(6,6,500,74)
    g.font='bold 33px monospace'; g.textAlign='center'; g.textBaseline='middle'
    g.fillStyle=s.dark?'#d7d9bc':'#303630'; g.fillText(s.text,256,44)
    const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace
    const mesh=new T.Mesh(new T.PlaneGeometry(s.width,s.width*86/512),new T.MeshBasicMaterial({map}))
    mesh.position.set(s.x,s.y,s.z); mesh.rotation.y=s.yaw; scene.add(mesh)
  }
  let last=-1
  return (quality: number) => {
    if (quality===last) return
    last=quality
    for (const [key,m] of materials) {
      m.map?.dispose()
      m.map=quality ? materialTexture(key,quality===2 ? 256 : 128) : null
      m.color.set(quality ? '#ffffff' : palette[key])
      m.needsUpdate=true
    }
  }
}

const color = {
  metal:new T.MeshStandardMaterial({color:0x30383b,roughness:.71}),
  black:new T.MeshStandardMaterial({color:0x171d20,roughness:.83}),
  wood:new T.MeshStandardMaterial({color:0x75472c,roughness:.73}),
  tan:new T.MeshStandardMaterial({color:0x777461,roughness:.87}),
  steel:new T.MeshStandardMaterial({color:0x82898a,roughness:.45}),
  glove:new T.MeshStandardMaterial({color:0x424741,roughness:1}),
  sleeve:new T.MeshStandardMaterial({color:0x2f413d,roughness:.95}),
}
function part(g: T.Group,m: T.Material,x: number,y: number,z: number,w: number,h: number,d: number,rx=0) {
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m)
  mesh.position.set(x,y,z); mesh.rotation.x=rx; g.add(mesh); return mesh
}
function tube(g: T.Group,m: T.Material,x: number,y: number,z: number,r: number,len: number) {
  const mesh=new T.Mesh(new T.CylinderGeometry(r,r,len,9),m)
  mesh.position.set(x,y,z); mesh.rotation.x=Math.PI/2; g.add(mesh); return mesh
}
export function weaponModel(id: WeaponId, hands = true) {
  const group=new T.Group()
  const pistol=id==='hush'||id==='marshal', blade=id==='blade'
  const magazine=new T.Group(); group.add(magazine)
  let tip=-.85
  if (blade) {
    part(group,color.black,0,0,-.04,.075,.075,.19)
    part(group,color.steel,0,.004,-.153,.13,.028,.03)
    const edge=new T.Shape()
    edge.moveTo(-.042,-.155); edge.lineTo(.05,-.155); edge.lineTo(.039,-.41)
    edge.lineTo(-.003,-.495); edge.lineTo(-.033,-.385); edge.closePath()
    const m=new T.Mesh(new T.ExtrudeGeometry(edge,{depth:.018,bevelEnabled:false}),color.steel)
    m.rotation.x=Math.PI/2; group.add(m); tip=-.48
  } else if (pistol) {
    const heavy=id==='marshal', w=heavy?.103:.082, d=heavy?.39:.31
    part(group,heavy?color.steel:color.black,0,.025,-.11,w,.076,d)
    part(group,color.metal,0,-.025,-.08,w*.92,.055,d*.84)
    part(group,color.black,0,-.102,.005,w,.185,.102,-.23)
    part(magazine,color.steel,0,-.188,.031,w*.88,.024,.087)
    part(group,color.metal,0,-.077,-.119,w*.75,.023,.128)
    part(group,color.black,0,.072,-.246,.019,.027,.021)
    part(group,color.black,0,.07,.015,.065,.017,.02)
    for(let i=0;i<5;i++) part(group,color.metal,0,.025,-.015-i*.014,w+.004,.045,.004)
    tube(group,color.black,0,.018,-.113-d/2,.029,.023)
    tip=-.13-d/2
  } else {
    const finish=id==='ridge'?color.wood:id==='vector'||id==='overlook'?color.tan:color.black
    part(group,color.metal,0,.011,-.17,.116,.145,.39)
    part(group,finish,0,-.017,.102,.104,.13,.235,-.1)
    part(group,color.black,0,-.032,.23,.117,.16,.04)
    const handguardLength=id==='vector'?.3:.25
    part(group,finish,0,.01,-.465,.111,.117,handguardLength)
    const len=id==='overlook'?.45:.23
    tube(group,color.metal,0,.039,-.62-len*.38,.024,len)
    tip=-.62-len*.88
    tube(group,color.black,0,.039,tip,.039,.084)
    part(group,color.black,0,-.097,-.057,.074,.155,.082,-.33)
    const magazineZ=id==='vector'?.072:-.252
    part(magazine,color.black,0,-.132,magazineZ,.069,id==='overlook'?.084:.166,.116,-.17)
    part(magazine,color.metal,0,-.204,magazineZ+.014,.074,.031,.108,-.17)
    for(let i=0;i<7;i++) part(group,color.metal,0,.057,-.373-i*.031,.118,.027,.008)
    if (id==='overlook'||id==='vector') {
      part(group,color.black,0,.102,-.185,.083,.055,.147)
      tube(group,color.black,0,.165,-.185,id==='overlook'?.058:.043,id==='overlook'?.31:.15)
      tube(group,color.steel,0,.165,id==='overlook'?-.34:-.26,.043,.014)
    } else {
      part(group,color.black,0,.108,-.115,.083,.041,.037)
      part(group,color.metal,0,.107,-.626,.033,.076,.035)
    }
  }
  const muzzle=new T.Object3D(); muzzle.position.set(0,pistol?.026:.039,tip-.044); group.add(muzzle)
  if (hands) {
    part(group,color.glove,.019,-.081,-.03,.114,.108,.133,-.28)
    const right=part(group,color.sleeve,.076,-.183,.121,.125,.141,.34,.47); right.rotation.y=.16
    const support=part(group,color.sleeve,-.099,-.165,pistol?-.007:-.237,.116,.132,pistol?.29:.52,.31)
    support.rotation.y=-.37
    part(group,color.glove,-.036,-.068,pistol?-.119:-.449,.112,.092,.13,-.18)
  }
  return {group,muzzle,magazine}
}

export function operative(team: number,target = false) {
  const group=new T.Group()
  const uniform=new T.MeshLambertMaterial({color:target ? 0xc1894a : team ? 0x786353 : 0x4c6567})
  const vest=new T.MeshLambertMaterial({color:0x333b39})
  const skin=new T.MeshLambertMaterial({color:0x9f876d})
  const boot=new T.MeshLambertMaterial({color:0x232b2c})
  part(group,uniform,0,1.07,0,.48,.53,.29)
  part(group,vest,0,1.12,-.04,.478,.42,.291)
  for (const x of [-.138,0,.138]) part(group,uniform,x,1.025,-.194,.111,.15,.04)
  part(group,skin,0,1.635,0,.277,.263,.25)
  part(group,vest,0,1.73,.012,.344,.163,.306)
  part(group,vest,0,1.615,-.127,.255,.074,.025)
  for (const x of [-.3,.3]) {
    part(group,uniform,x,1.218,-.055,.17,.224,.2,-.55)
    part(group,uniform,x*.76,1.138,-.2,.146,.145,.26,-.25)
  }
  const legs=[-.135,.135].map(x=>{
    const leg=new T.Group(); leg.position.set(x,.84,0); group.add(leg)
    part(leg,uniform,0,-.31,0,.208,.64,.215)
    part(leg,boot,0,-.713,-.045,.213,.25,.306)
    return leg
  })
  const gun=weaponModel('patrol',false).group
  gun.position.set(.13,1.21,-.23); gun.scale.setScalar(.76); group.add(gun)
  return {group,legs}
}

export function compact(group: T.Group) {
  const batches=new Map<T.Material,T.BufferGeometry[]>()
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue
    child.updateMatrix()
    const material=child.material as T.Material
    let batch=batches.get(material)
    if (!batch) batches.set(material,batch=[])
    batch.push(child.geometry.applyMatrix4(child.matrix))
    child.removeFromParent()
  }
  for (const [material,batch] of batches) {
    const compatible=batch.some(geometry=>!geometry.index) ? batch.map(geometry=>geometry.index ? geometry.toNonIndexed() : geometry) : batch
    group.add(new T.Mesh(mergeGeometries(compatible),material))
    for (const geometry of new Set([...compatible,...batch])) geometry.dispose()
  }
  for (const child of group.children) if (child instanceof T.Group) compact(child)
}
