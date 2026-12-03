export interface Box {
  x: number; y: number; z: number
  w: number; h: number; d: number
  material: Surface; solid: boolean
}
export type Surface = 'asphalt' | 'concrete' | 'brick' | 'plaster' | 'steel' | 'rust' | 'wood' | 'dark' | 'glass' | 'stripe' | 'blue' | 'roof'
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
  for (const end of [-1,1]) {
    ledge(x+end*(w/2-.12),h/2,z,.21,h+.04,d+.05,'dark')
    ledge(x,h/2,z+end*d/2,w+.03,.12,.065,'wood')
  }
}
const container = (x: number,z: number,w: number,d: number,m: Surface) => {
  box(x,1.4,z,w,2.8,d,m)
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
    for (const z of [-16,-4,4,16]) ledge(edge+(edge < x ? -.21 : .21),4.0,z,.065,.95,2.4,'glass')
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
  ledge(x,0,0,13.7,.035,39.6,'concrete')
  for (const z of [-15,-5,5,15]) {
    ledge(x,5.12,z,13.9,.27,.17,'steel')
    ledge(x,4.95,z,2.4,.075,.3,'glass')
  }
  wz(-3,left,x-2,2.95,'brick')
  wz(3,x+2,right,2.95,'brick')
  crate(x-4,-13,2.35,2.2,1.65)
  crate(x+3,13,2.5,2.0,1.4)
}

// Dispatch mezzanine. Stair treads are individually walkable.
box(20,2.05,-1,6,.36,8,'concrete')
for (let step = 0; step < 12; step++) {
  const top = (step+1)*2.23/12
  box(20,top/2,9-(step+.5)*.5,2.35,top,.51,'concrete')
  ledge(20,top+.006,9-step*.5-.045,2.28,.014,.05,'stripe')
}
box(17.05,2.73,-1,.13,1,8,'steel')
box(22.94,2.73,-1,.13,1,8,'steel')
box(20,2.73,-4.94,6,1,.12,'steel')
crate(-3,-3,2.7,2.4,1.85)
crate(3,3,2.7,2.4,1.85)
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
}
for (const z of [-21,0,21]) {
  for (const x of [-8.6,8.6]) {
    ledge(x,.012,z,.49,.024,1.04,'dark')
    for (let rib=-.43;rib<.49;rib+=.11) ledge(x,.029,z+rib,.44,.012,.028,'steel')
  }
}
sign('GATE  03',0,2.9,32.77,Math.PI,5.7)
sign('NORTH QUAY',0,2.9,-32.77,0,5.7)
sign('LOADING  /  KEEP CLEAR',-10.77,2.0,-13.4,Math.PI/2,4.2)
sign('CUSTOMS DISPATCH',10.77,2.0,13.5,-Math.PI/2,4.2,true)
for (let i = 0; i < 7; i++) {
  const x = -42 + i*14
  ledge(x,2,-42,12,14+(i%3)*3,7,i%2 ? 'brick' : 'roof')
  ledge(x,3,42,12,12+(i%3)*3,7,i%2 ? 'roof' : 'brick')
}
for (const x of [-34,34]) {
  for (const z of [-19,17]) {
    ledge(x,7.5,z,.27,15,.28,'steel')
    ledge(x,14.6,z,.3,.25,9,'steel')
    ledge(x,11.4,z+4,.09,6,.09,'dark')
  }
}
export const spawns = [
  [[0,28],[-6,29],[6,29],[-15,27],[15,27],[-23,29],[23,29]],
  [[0,-28],[-6,-29],[6,-29],[-15,-27],[15,-27],[-23,-29],[23,-29]],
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
  for (let j=0;j<4;j++) ledge(x+8+j*3,7+j*.09,z+3,2.1,.35,1.5,'roof')
}
