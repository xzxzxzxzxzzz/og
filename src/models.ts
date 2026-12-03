import * as T from 'three'
import { block, compact, ellipsoid, tube } from './modeling.ts'
import type { WeaponId } from './weapons.ts'
import { canvas } from './environment.ts'

const metal=(color: number,roughness: number,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
const finish={
  anodized:metal(0x3e484b,.54,.23), steel:metal(0x888e8f,.43,.26), dark:metal(0x20272a,.72,.1),
  wood:metal(0x855234,.6), olive:metal(0x77765e,.69), brass:metal(0xb5944b,.47,.27),
  rubber:metal(0x2f3534,.92), fabric:metal(0x344849,.97), wrap:metal(0x62665a,.9),
  seam:metal(0x555c51,.86), lens:metal(0x35585c,.24,.17),
}
function wovenFabric() {
  const c=canvas(64), g=c.getContext('2d')!
  g.fillStyle='#c7c7c1'; g.fillRect(0,0,64,64)
  for(let y=0;y<64;y+=2) for(let x=0;x<64;x+=2) {
    const light=((x+y)%4===0?194:211)+(x*7+y*11)%13
    g.fillStyle='rgb('+light+','+light+','+(light-4)+')'; g.fillRect(x,y,2,1)
  }
  const texture=new T.CanvasTexture(c)
  texture.wrapS=texture.wrapT=T.RepeatWrapping; texture.repeat.set(3,3)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}
finish.fabric.map=wovenFabric()
finish.wrap.map=finish.fabric.map
const forward=new T.Vector3(0,1,0)
function limb(group: T.Group,material: T.Material,from: T.Vector3Tuple,to: T.Vector3Tuple,
  startRadius: number,endRadius: number,flatten=.88) {
  const start=new T.Vector3(...from), end=new T.Vector3(...to)
  const delta=end.clone().sub(start)
  const geometry=new T.CylinderGeometry(endRadius,startRadius,delta.length(),9)
  geometry.scale(flatten,1,1)
  const mesh=new T.Mesh(geometry,material)
  mesh.position.copy(start.add(end).multiplyScalar(.5))
  mesh.quaternion.setFromUnitVectors(forward,delta.normalize())
  group.add(mesh)
}

function glove(group: T.Group,x: number,y: number,z: number,left: boolean) {
  const sign=left?-1:1
  const palm=new T.Group()
  palm.position.set(x,y,z)
  palm.rotation.set(left?.28:-.32,sign*.18,sign*.29)
  ellipsoid(palm,finish.rubber,0,0,.012,.109,.092,.139)
  block(palm,finish.wrap,sign*.014,-.009,.092,.107,.087,.063,.013)
  const plate=block(palm,finish.seam,sign*.052,.017,-.014,.014,.056,.079,.006)
  plate.rotation.y=sign*.13
  for (let row=0;row<4;row++) {
    const cy=.032-row*.022
    limb(palm,finish.rubber,[0,cy,-.026],[-sign*.049,cy,-.054],.013,.011)
    ellipsoid(palm,finish.wrap,-sign*.047,cy,-.062,.033,.02,.04)
  }
  limb(palm,finish.rubber,[sign*.026,.028,.057],[sign*.046,.065,-.029],.022,.014)
  group.add(palm)
}

export function weaponModel(id: WeaponId) {
  const group=new T.Group(), magazine=new T.Group(), action=new T.Group(), support=new T.Group()
  group.add(magazine,action,support)
  const sidearm=id==='hush'||id==='marshal'
  let tip=-.86, muzzleY=.046
  const magHome=new T.Vector3()
  if (id==='blade') {
    tube(group,finish.rubber,0,0,-.031,.04,.2,.037)
    for(let i=0;i<6;i++) tube(group,finish.seam,0,0,-.112+i*.034,.042,.007)
    block(group,finish.steel,0,.005,-.153,.141,.03,.027,.006)
    const edge=new T.Shape()
    edge.moveTo(-.045,-.145); edge.lineTo(.044,-.145); edge.lineTo(.043,-.405)
    edge.lineTo(-.009,-.54); edge.lineTo(-.036,-.45); edge.lineTo(-.045,-.32); edge.closePath()
    const geometry=new T.ExtrudeGeometry(edge,{depth:.007,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.005,bevelThickness:.004})
    const blade=new T.Mesh(geometry,finish.steel); blade.rotation.x=Math.PI/2; group.add(blade)
    block(group,finish.anodized,.01,.007,-.31,.024,.006,.236,.002)
    tip=-.53
  } else if (sidearm) {
    const heavy=id==='marshal', w=heavy?.105:.084, d=heavy?.39:.317
    const coating=heavy?finish.steel:finish.anodized
    block(action,coating,0,.019,-.101,w,.073,d,.012)
    block(action,finish.dark,0,.055,-.098,w*.75,.016,d*.97,.005)
    block(group,finish.dark,0,-.026,-.078,w*.91,.06,d*.88,.007)
    block(group,finish.rubber,0,-.104,.008,w*.90,.177,.104,.013,-.22)
    magHome.set(0,-.174,.035); magazine.position.copy(magHome)
    block(magazine,finish.steel,0,.046,-.007,w*.62,.091,.082,.008,-.22)
    block(magazine,finish.dark,0,-.023,.005,w*.87,.024,.092,.005)
    block(group,finish.anodized,0,-.088,-.109,w*.65,.018,.13,.006)
    block(group,finish.dark,0,-.052,-.17,w*.64,.071,.019,.006)
    block(group,finish.steel,0,-.062,-.066,.025,.026,.027,.003,-.36)
    block(action,finish.dark,0,.066,-d*.79,.021,.021,.025,.004)
    for(const x of [-.026,.026]) block(action,finish.dark,x,.066,.043,.016,.024,.019,.003)
    for(let i=0;i<7;i++) block(action,heavy?finish.anodized:finish.dark,0,.022,.042-i*.0125,w+.002,.038,.003,.001)
    block(action,finish.dark,.012,.053,-.139,w*.66,.006,.077,.007)
    tube(group,finish.steel,0,.025,-.103-d/2,.026,.029)
    tube(group,finish.dark,0,.025,-.122-d/2,.016,.010)
    tip=-.132-d/2; muzzleY=.025
  } else {
    const long=id==='overlook', compactRifle=id==='vector', ridge=id==='ridge', pump=id==='breaker', smg=id==='dock'
    const furniture=ridge?finish.wood:compactRifle||long?finish.olive:finish.dark
    block(group,finish.anodized,0,.004,-.172,smg?.097:.113,pump?.10:.129,.374,.015)
    if (ridge) {
      tube(group,finish.dark,0,.046,-.192,.056,.345)
      block(group,finish.anodized,0,.053,-.192,.109,.045,.336,.017)
    }
    block(group,finish.dark,0,.074,-.178,.102,.034,.379,.007)
    const stockLength=compactRifle?.196:.255
    block(group,furniture,0,-.018,.104,.098,.133,stockLength,.015,-.10)
    block(group,finish.rubber,0,-.037,.104+stockLength/2,.101,.163,.037,.012,-.11)
    if (id==='patrol') {
      tube(group,finish.anodized,0,.023,.105,.036,.24)
      block(group,finish.dark,0,-.063,.122,.069,.07,.207,.01,-.32)
    } else block(group,furniture,0,.04,.117,.09,.043,stockLength,.008,-.03)
    const guard=compactRifle?.30:smg?.185:.26
    const foregrip=pump?action:group
    block(foregrip,furniture,0,.008,smg?-.40:-.455,smg?.091:.113,pump?.094:.113,guard,.019)
    for(let i=0;i<6;i++) {
      const z=(smg?-.475:-.565)+i*(smg?.029:.036)
      for (const x of [-.057,.057]) block(foregrip,finish.dark,x,.022,z,.004,.022,.021,.002)
      if (!ridge && !pump) block(group,finish.anodized,0,.07,z,.092,.019,.011,.003)
    }
    const barrel=long?.445:pump?.398:smg?.098:.246
    tube(group,finish.anodized,0,muzzleY,-.61-barrel*.39,long?.025:.022,barrel)
    tip=-.61-barrel*.89
    tube(group,finish.dark,0,muzzleY,tip,long?.034:.032,.082)
    tube(group,finish.steel,0,muzzleY,tip-.043,.026,.015)
    tube(group,finish.dark,0,muzzleY,tip-.053,.018,.008)
    block(group,finish.rubber,0,-.097,-.065,.072,.151,.092,.015,-.30)
    block(group,finish.anodized,0,-.093,-.187,.061,.014,.157,.004)
    block(group,finish.anodized,0,-.061,-.253,.056,.069,.015,.004)
    block(group,finish.steel,0,-.068,-.116,.019,.033,.018,.002,-.26)
    const magZ=compactRifle?.056:-.25
    magHome.set(0,-.08,magZ); magazine.position.copy(magHome)
    if (pump) {
      tube(group,finish.dark,0,-.013,-.465,.025,.485)
      block(group,finish.dark,.048,-.008,-.148,.021,.061,.107,.005)
      tube(magazine,finish.brass,0,0,0,.013,.073)
    } else block(magazine,finish.dark,0,-.056,0,smg?.051:.071,long?.103:.151,smg?.077:.104,.008,smg?-.12:-.21)
    if (!long&&!pump) block(magazine,finish.anodized,0,-.141,.025,.071,.067,.103,.009,-.4)
    if (!pump) block(magazine,finish.anodized,0,long?-.107:-.179,long?.012:.043,.078,.018,.107,.004,-.34)
    if (!pump) block(magazine,finish.brass,0,.017,-.006,.024,.009,.059,.002)
    const rack=compactRifle?-.30:-.13
    block(group,finish.dark,.059,.035,rack,.012,.053,.119,.005)
    block(action,finish.steel,.063,.032,rack,.01,.031,.081,.004)
    block(action,finish.anodized,.082,.04,rack+.009,.044,.019,.033,.004)
    if (long||compactRifle) {
      const r=long?.055:.038, l=long?.319:.158, z=long?-.21:-.24
      for(const mount of [z-.046,z+.054]) block(group,finish.dark,0,.105,mount,.078,.051,.041,.004)
      tube(group,finish.anodized,0,.16,z,r*.76,l)
      tube(group,finish.dark,0,.16,z-l/2,r,.062)
      tube(group,finish.dark,0,.16,z+l/2,r*.94,.062)
      tube(group,finish.lens,0,.16,z+l/2+.034,r*.72,.006)
      tube(group,finish.lens,0,.16,z-l/2-.032,r*.73,.006)
    } else if (!pump) {
      for(const x of [-.029,.029]) block(group,finish.anodized,x,.105,-.115,.019,.043,.051,.004)
      block(group,finish.dark,0,.101,-.614,.052,.057,.048,.004)
      block(group,finish.steel,0,.132,-.615,.016,.023,.018,.003)
    }
  }

  // Hands use separate support geometry so the wrist can follow the magazine.
  glove(group,.033,id==='blade'?-.04:-.089,id==='blade'?-.029:-.024,false)

  limb(group,finish.fabric,[.156,-.27,.38],[.058,-.139,.051],.087,.061)
  limb(group,finish.wrap,[.073,-.158,.094],[.052,-.132,.046],.064,.058)
  if (id!=='blade') {
    const front=sidearm?-.102:-.446, y=sidearm?-.081:-.064
    support.position.set(-.049,y,front)
    glove(support,0,0,0,true)
    limb(support,finish.fabric,[-.19,-.213,.408],[-.021,-.041,.071],.081,.059)
    limb(support,finish.wrap,[-.038,-.064,.105],[-.017,-.037,.058],.063,.056)
  }
  const supportHome=support.position.clone()
  const muzzle=new T.Object3D()
  muzzle.position.set(0,muzzleY,tip-.024); group.add(muzzle)
  compact(group)
  return {group,muzzle,magazine,magHome,action,support,supportHome,sidearm}
}
export type WeaponModel = ReturnType<typeof weaponModel>

const actorMaterial=new T.MeshLambertMaterial({vertexColors:true})
const cloth=[0x486472,0x87705a,0xb47a3e].map(color=>new T.MeshLambertMaterial({color}))
const armor=new T.MeshLambertMaterial({color:0x303c42}), boot=new T.MeshLambertMaterial({color:0x1f292d})
const strap=new T.MeshLambertMaterial({color:0x697474}), visor=new T.MeshLambertMaterial({color:0x263437})
const patch=[0x77c4cb,0xde9368,0xf4bd5a].map(color=>new T.MeshLambertMaterial({color}))
const skins=[0xa67d60,0xb18d6e,0x94735b].map(color=>new T.MeshLambertMaterial({color}))

function buildOperative(team: number) {
  const group=new T.Group(), upper=new T.Group(), head=new T.Group(), gun=new T.Group()
  const uniform=cloth[team]
  group.add(upper)
  upper.position.y=.82
  block(upper,uniform,0,.306,.017,.46,.45,.27,.057)
  block(upper,armor,0,.345,-.068,.434,.389,.215,.043)
  block(upper,armor,0,.382,.14,.373,.344,.117,.024)
  block(upper,boot,0,.067,.02,.446,.066,.279,.016)
  for(const x of [-.136,0,.136]) {
    block(upper,strap,x,.205,-.185,.104,.151,.055,.009)
    block(upper,armor,x,.255,-.218,.103,.042,.015,.005)
  }
  for (const x of [-.139,.139]) {
    block(upper,strap,x,.512,-.088,.062,.19,.055,.009,.37)
    ellipsoid(upper,uniform,x*1.94,.463,-.009,.181,.201,.181)
    block(upper,patch[team],x*2.51,.444,-.028,.017,.08,.067,.007)
    limb(upper,uniform,[x*1.97,.445,0],[x*1.87,.304,-.108],.078,.068)
    limb(upper,uniform,[x*1.85,.312,-.105],[x*.93,.321,-.341],.069,.049)
    ellipsoid(upper,boot,x*.82,.327,-.36,.104,.115,.127)
  }
  head.position.set(0,.714,0); upper.add(head)
  ellipsoid(head,skins[team],0,.089,0,.255,.272,.241)
  ellipsoid(head,armor,0,.172,.014,.323,.184,.292)
  block(head,visor,0,.113,-.12,.241,.069,.038,.027)
  block(head,strap,0,.151,-.133,.278,.031,.056,.011)
  block(head,boot,0,.028,-.019,.229,.099,.188,.03)
  for (const x of [-.145,.145]) ellipsoid(head,armor,x,.102,.02,.053,.091,.064)
  gun.position.set(.107,.356,-.28); upper.add(gun)
  block(gun,armor,0,0,-.111,.087,.076,.343,.01)
  block(gun,visor,0,-.051,-.137,.057,.078,.065,.009,-.2)
  tube(gun,boot,0,.019,-.318,.016,.156)
  block(gun,strap,0,.049,-.152,.05,.024,.048,.004)
  for (const [i,x] of [-.127,.127].entries()) {
    const thigh=new T.Group(), shin=new T.Group()
    thigh.name='thigh'+i; shin.name='shin'+i
    thigh.position.set(x,.819,0); shin.position.y=-.39
    group.add(thigh); thigh.add(shin)
    limb(thigh,uniform,[0,.031,0],[0,-.40,.012],.12,.098,.86)
    ellipsoid(shin,armor,0,-.02,-.039,.173,.145,.16)
    limb(shin,uniform,[0,-.01,0],[0,-.329,.018],.087,.064)
    block(shin,boot,0,-.341,-.014,.161,.126,.242,.029)
  }
  upper.name='upper'; head.name='head'; gun.name='gun'
  compact(group,actorMaterial)
  return group
}

const templates=new Map<number,T.Group>()
export function operative(team: number,target=false) {
  const key=target?2:team
  if (!templates.has(key)) templates.set(key,buildOperative(key))
  const group=templates.get(key)!.clone()
  const upper=group.getObjectByName('upper')!, head=group.getObjectByName('head')!, gun=group.getObjectByName('gun')!
  const thighs=[group.getObjectByName('thigh0')!,group.getObjectByName('thigh1')!]
  const shins=[group.getObjectByName('shin0')!,group.getObjectByName('shin1')!]
  return {group,upper,head,gun,thighs,shins}
}
