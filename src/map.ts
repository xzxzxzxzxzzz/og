export interface Box {
  x: number; y: number; z: number
  w: number; h: number; d: number
  material: Surface; solid: boolean
}
export type Surface = 'asphalt' | 'pavers' | 'concrete' | 'brick' | 'plaster' | 'steel' | 'rust' | 'wood' | 'dark' | 'glass' | 'stripe' | 'blue' | 'roof'
export const dispatch={x:20,stairFoot:9,tread:.5,steps:12,deckY:2.23,deckNorth:-5,deckSouth:3}
export const boxes: Box[] = []
const box = (x: number,y: number,z: number,w: number,h: number,d: number,material: Surface,solid = true) =>
  boxes.push({ x,y,z,w,h,d,material,solid })
const wx = (x: number,z0: number,z1: number,h = 4.5,m: Surface = 'brick') => box(x,h/2,(z0+z1)/2,.38,h,z1-z0,m)
const wz = (z: number,x0: number,x1: number,h = 4.5,m: Surface = 'brick') => box((x0+x1)/2,h/2,z,x1-x0,h,.38,m)
const ledge = (x: number,y: number,z: number,w: number,h: number,d: number,m: Surface) => box(x,y,z,w,h,d,m,false)
export const signs: { text: string; x: number; y: number; z: number; yaw: number; width: number; dark?: boolean }[] = []
const sign = (text: string,x: number,y: number,z: number,yaw: number,width: number,dark = false) => signs.push({text,x,y,z,yaw,width,dark})
const crate = (x: number,z: number,w = 2.1,d = 1.75,h = 1.35) => {
  box(x,h/2,z,w,h,d,'wood')
  for (const face of [-1,1]) {
    ledge(x,h-.06,z+face*d/2,w+.042,.16,.06,'wood')
    ledge(x,.13,z+face*d/2,w+.042,.18,.06,'dark')
    for (const corner of [-1,1]) ledge(x+corner*(w/2-.12),h-.22,z+face*(d/2+.032),.13,.12,.032,'steel')
  }
  for (const end of [-1,1]) {
    ledge(x+end*(w/2-.12),h/2,z,.21,h+.04,d+.05,'dark')
    ledge(x,h/2,z+end*d/2,w+.03,.12,.065,'wood')
  }
}
const container = (x: number,z: number,w: number,d: number,m: Surface) => {
  box(x,1.4,z,w,2.8,d,m)
  for (const edge of [.09,2.73]) {
    ledge(x,edge,z,w+.14,.15,d+.11,m)
    for (const side of [-1,1]) ledge(x+side*(w/2-.055),edge,z+d/2+.047,.16,.16,.135,'steel')
  }
  sign(m==='blue'?'NQCU  4821':'NQCU  7163',x,2.4,z+d/2+.064,0,1.7,true)
  for (let rib = -d/2+.15; rib < d/2; rib += .38) {
    for (const side of [-1,1]) ledge(x+side*w/2,1.4,z+rib,.085,2.55,.06,m)
  }
  for (const side of [-1,1]) {
    ledge(x+side*(w/2-.07),1.4,z+d/2,.13,2.8,.12,'dark')
    ledge(x+side*w*.24,1.4,z+d/2+.055,.045,2.4,.045,'dark')
  }
}

box(0,-.26,0,64,.5,70,'asphalt',false)
for (const side of [-1,1]) {
  ledge(side*9.88,.006,0,1.79,.05,39.65,'pavers')
  ledge(side*8.96,.018,0,.135,.059,39.65,'concrete')
  ledge(side*24.12,.009,0,1.59,.052,53,'pavers')
  wx(side*30,-33,33,4.2,'concrete')
  wz(side*33,-30,30,4.2,'concrete')
  ledge(side*30,4.2,0,.51,.15,66,'dark')
  ledge(0,4.2,side*33,60,.15,.54,'dark')
  for (let z = -29; z < 33; z += 7) ledge(side*29.82,2.1,z,.45,4.2,.45,'concrete')
  ledge(side*25,-.005,0,.09,.02,57,'stripe')
  for (let z = -29; z < 32; z += 4) ledge(side*9.75,0,z,.1,.02,1.5,'stripe')
  wz(side*25,-9,-4,1.25,'concrete')
  wz(side*25,4,9,1.25,'concrete')
  crate(side*13,side*24,2.7,2.2,1.7)
  crate(-side*23,side*26)
  container(side*5,side*17,3.05,7.2,side === 1 ? 'blue' : 'rust')
}
for (const [x,m,label] of [[-18,'brick','01   /   BONDED WAREHOUSE'],[18,'plaster','02   /   CUSTOMS DISPATCH']] as const) {
  const left = x-7, right = x+7
  for (const edge of [left,right]) {
    wx(edge,-20,-11,5.3,m); wx(edge,-7,7,5.3,m); wx(edge,11,20,5.3,m)
    for (const z of [-9,9]) {
      box(edge,4.1,z,.39,2.4,4,m)
      ledge(edge,3.02,z,.62,.17,4.15,'dark')
    }
    ledge(edge,5.3,0,.64,.18,40.5,'concrete')
    const face=edge < x ? -1 : 1
    for (const z of [-16,-4,4,16]) {
      ledge(edge+face*.213,4,z,.095,1.02,2.61,'dark')
      ledge(edge+face*.278,4,z,.062,.85,2.43,'glass')
      for (const sash of [-.61,0,.61]) ledge(edge+face*.315,4,z+sash,.045,.86,.047,'steel')
      ledge(edge+face*.269,3.52,z,.23,.13,2.69,'concrete')
    }
    for (const z of [-15.5,0,15.5]) {
      const span=z===0?13.8:8.8
      ledge(edge+face*.205,.33,z,.08,.64,span,'concrete')
      ledge(edge+face*.232,2.82,z,.06,.08,span,'steel')
    }
    for (const z of [-18.9,18.9]) {
      ledge(edge+face*.27,2.67,z,.20,4.96,.11,'steel')
      for (const clip of [.6,1.75,3.12,4.49]) ledge(edge+face*.27,clip,z,.22,.08,.28,'dark')
    }
    for (const z of [-9,9]) {
      for (const jamb of [-2.03,2.03]) {
        ledge(edge,1.49,z+jamb,.56,2.98,.13,'steel')
        ledge(edge+face*.322,.47,z+jamb,.08,.83,.2,'stripe')
      }
      ledge(edge+face*.27,2.96,z,.16,.12,3.85,'steel')
    }
    for (const z of [-19.7,-12,-6.7,0,6.7,12,19.7]) ledge(edge,2.65,z,.56,5.3,.27,'concrete')
  }
  for (const end of [-1,1]) {
    const z = end*20
    wz(z,left,x-3,5.3,m); wz(z,x+3,right,5.3,m)
    box(x,4.3,z,6,2, .4,m)
    ledge(x,3.15,z,6.45,.17,.64,'dark')
    ledge(x,5.35,z,14.55,.19,.55,'concrete')
    sign(label,x,4.35,z+end*.26,end === 1 ? 0 : Math.PI,5.75,true)
  }
  box(x,5.45,0,14.6,.25,40.6,'roof')
  for (const r of [-14,-7,0,7,14]) {
    ledge(x,5.66,r,13.8,.19,.53,'roof')
    ledge(x,5.77,r,13.2,.12,.24,'glass')
  }
  for (const z of [-11,11]) {
    ledge(x+3,5.86,z,1.38,.67,1.72,'steel')
    ledge(x+3,6.23,z,1.51,.12,1.83,'roof')
    for (let vane=0;vane<4;vane++) ledge(x+3,5.69+vane*.12,z+Math.sign(z)*.87,1.21,.036,.077,'dark')
  }
  for (const end of [-1,1]) {
    ledge(x+end*5,3.32,end*20.25,1.83,.51,.19,'dark')
    for (let vane=0;vane<5;vane++) ledge(x+end*5,3.15+vane*.089,end*20.37,1.67,.03,.07,'steel')
  }
  ledge(x,0,0,13.7,.035,39.6,'concrete')
  for (const z of [-15,-5,5,15]) {
    ledge(x,5.12,z,13.9,.27,.17,'steel')
    ledge(x,4.95,z,2.4,.075,.3,'glass')
    for (const xOffset of [-5,5]) ledge(x+xOffset,4.8,z,.13,.62,.13,'steel')
  }
  wz(-3,left,x-2,2.95,'brick')
  wz(3,x+(x>0 ? 3.5 : 2),right,2.95,'brick')
  crate(x-4,-13,2.35,2.2,1.65)
  crate(x+3,13,2.5,2.0,1.4)
}

// The route graph and colliders use the same stair dimensions.
box(dispatch.x,dispatch.deckY-.18,-1,6,.36,8,'concrete')
for (let step=0;step<dispatch.steps;step++) {
  const top=(step+1)*dispatch.deckY/dispatch.steps
  box(dispatch.x,top/2,dispatch.stairFoot-(step+.5)*dispatch.tread,2.35,top,dispatch.tread+.01,'concrete')
  ledge(dispatch.x,top+.006,dispatch.stairFoot-step*dispatch.tread-.045,2.28,.014,.05,'stripe')
}
for (const x of [17.05,22.94]) {
  box(x,3.14,-1,.12,.13,8,'steel')
  box(x,2.38,-1,.12,.11,8,'steel')
  for (let z=-4.85;z<3;z+=.65) box(x,2.74,z,.105,.74,.09,'steel')
}
box(20,3.14,-4.94,6,.13,.12,'steel')
box(20,2.38,-4.94,6,.11,.12,'steel')
for (let x=17.3;x<23;x+=.65) box(x,2.74,-4.94,.09,.74,.105,'steel')
crate(-3,-3,2.7,2.4,1.85)
crate(3,3,2.7,2.4,1.85)
crate(-7.3,-20.9,2.2,1.45,1.52)
crate(7.3,20.9,2.2,1.45,1.52)
box(8.4,.48,-11.9,1.6,.96,1.15,'concrete')
box(-8.4,.48,11.9,1.6,.96,1.15,'concrete')
crate(5,-8,2.5,2,1.2)
crate(-5,8,2.5,2,1.2)
box(0,.55,0,2.1,1.1,2.2,'concrete')
ledge(0,1.11,0,1.9,.026,2,'dark')
// Loading canopies, drain grates and bay markings provide consistent landmarks.
for (const side of [-1,1]) {
  const x=side*18, z=side*20.95
  box(x,3.25,z,8.6,.22,2.9,'steel')
  for (const edge of [-1,1]) {
    box(x+edge*4.15,1.6,z+side*1.3,.2,3.2,.2,'steel')
    ledge(x+edge*4.15,.29,z+side*1.3,.24,.27,.24,'stripe')
    ledge(x+edge*3.6,.018,side*23,.14,.018,2.75,'stripe')
  }
  ledge(x,.018,side*24.35,7.2,.018,.12,'stripe')
  for (const exit of [-3.1,3.1]) ledge(x+exit,.023,side*20.48,.07,.012,.83,'stripe')
}
for (const z of [-21,0,21]) {
  for (const x of [-8.6,8.6]) {
    ledge(x,.012,z,.49,.024,1.04,'dark')
    for (let rib=-.43;rib<.49;rib+=.11) ledge(x,.029,z+rib,.44,.012,.028,'steel')
  }
}
sign('GATE  03',0,2.9,32.77,Math.PI,5.7)
sign('NORTH QUAY',0,2.9,-32.77,0,5.7)
sign('01  WAREHOUSE',-10.73,3.55,9,Math.PI/2,2.24,true)
sign('02  DISPATCH',10.73,3.55,-9,-Math.PI/2,2.24,true)
sign('SERVICE / MEZZANINE',20,3.88,3.11,0,3.55,true)
sign('LOADING  /  KEEP CLEAR',-10.77,2.0,-13.4,Math.PI/2,4.2)
sign('CUSTOMS DISPATCH',10.77,2.0,13.5,-Math.PI/2,4.2,true)
for (let i = 0; i < 7; i++) {
  const x = -42 + i*14
  ledge(x,2,-42,12,14+(i%3)*3,7,i%2 ? 'brick' : 'roof')
  ledge(x,3,42,12,12+(i%3)*3,7,i%2 ? 'roof' : 'brick')
  for (const side of [-1,1]) {
    ledge(x,8+(i%3)*1.5,side*42,12.4,.24,7.5,'dark')
    for (let j=-2;j<=2;j++) ledge(x+j*2.02,5.8,side*38.44,1.51,1.85,.12,'glass')
  }
}
for (const x of [-34,34]) {
  for (const z of [-19,17]) {
    ledge(x,7.5,z,.27,15,.28,'steel')
    ledge(x,14.6,z,.3,.25,9,'steel')
    ledge(x,11.4,z+4,.09,6,.09,'dark')
  }
}
export const spawns = [
  [[0,28],[-6,29],[6,29],[-16,26.1],[16,26.1],[-23,29],[23,29]],
  [[0,-28],[-6,-29],[6,-29],[-16,-26.1],[16,-26.1],[-23,-29],[23,-29]],
] as const
export const targets = [[-4,19],[5,12],[-6,5],[2,-5],[7,-13]] as const
// Port structures beyond the playable boundary.
for (const side of [-1,1]) {
  const z=side*43, x=-side*18
  ledge(x,7.6,z,.53,18,.53,'rust')
  ledge(x+11,7.6,z,.53,18,.53,'rust')
  ledge(x+2.2,16.5,z,23,.62,.67,'steel')
  ledge(x+12.1,14.5,z,.13,4,.13,'dark')
  ledge(x+12.1,12.46,z,.83,.3,.71,'rust')
  ledge(x+4.37,16.78,z,15.5,.19,.12,'dark')
  ledge(x+9.1,16.0,z,.64,.86,.84,'blue')
  ledge(x+9.85,13.7,z,.068,4.51,.066,'dark')
  for (let j=0;j<4;j++) {
    ledge(x+8+j*3,7+j*.09,z+3,2.1,.35,1.5,'roof')
    ledge(x+8+j*3,7.55+j*.11,z+3,.18,1.02,.18,'steel')
  }
}
