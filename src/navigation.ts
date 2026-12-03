import { walkable } from './physics.ts'

const gap = 1.4, columns = 42, rows = 46
const length = columns*rows
const usable = new Uint8Array(length)
const from = new Int16Array(length), queue = new Int16Array(length)
export const navX = (i: number) => ((i%columns)-(columns-1)/2)*gap
export const navZ = (i: number) => (Math.floor(i/columns)-(rows-1)/2)*gap
for (let i = 0; i < length; i++) usable[i] = Number(walkable(navX(i),navZ(i)))
function nearest(x: number,z: number) {
  const cx = Math.round(x/gap+(columns-1)/2)
  const cz = Math.round(z/gap+(rows-1)/2)
  let best = -1, distance = Infinity
  for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
    const px = cx+dx, pz = cz+dz, i = px+pz*columns
    if (px<0 || px>=columns || pz<0 || pz>=rows || !usable[i]) continue
    const next = (x-navX(i))**2+(z-navZ(i))**2
    if (next < distance) { best = i; distance = next }
  }
  return best
}
const offsets = [-1,1,-columns,columns]
const edges = new Uint8Array(length)
for (let node=0; node<length; node++) {
  if (!usable[node]) continue
  for (let side=0; side<offsets.length; side++) {
    const delta=offsets[side], next=node+delta
    if (!usable[next] || (Math.abs(delta)===1 && Math.floor(next/columns)!==Math.floor(node/columns))) continue
    if (walkable((navX(node)+navX(next))*.5,(navZ(node)+navZ(next))*.5)) edges[node]|=1<<side
  }
}
export function route(x: number,z: number,gx: number,gz: number,path: number[]) {
  path.length = 0
  const start = nearest(x,z), goal = nearest(gx,gz)
  if (start < 0 || goal < 0 || start === goal) return
  from.fill(-1); from[start] = start; queue[0] = start
  let head = 0, tail = 1
  while (head < tail && from[goal] < 0) {
    const node = queue[head++]
    for (let side=0; side<offsets.length; side++) {
      if (!(edges[node] & (1<<side))) continue
      const next=node+offsets[side]
      if (from[next]>=0) continue
      from[next] = node
      queue[tail++] = next
    }
  }
  if (from[goal] < 0) return
  for (let i = goal; i !== start; i = from[i]) path.push(i)
}
