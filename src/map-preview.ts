import { boxes, spawns } from './map.ts'
import { sites } from './defuse.ts'

/** Draw the route plan from North Quay's actual ground-level collision geometry. */
export function drawMapPreview(canvas: HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')
  if (!ctx) return
  const w=canvas.width,h=canvas.height, scale=(h-20)/68
  const ox=w/2,oz=h/2
  ctx.fillStyle='#17252b'; ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#2b3f46'; ctx.lineWidth=1
  for (let u=-32;u<=32;u+=4) {
    ctx.beginPath(); ctx.moveTo(ox+u*scale,10); ctx.lineTo(ox+u*scale,h-10); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(ox-32*scale,oz+u*scale); ctx.lineTo(ox+32*scale,oz+u*scale); ctx.stroke()
  }
  ctx.fillStyle='#334349'
  for (const x of [-18,18]) ctx.fillRect(ox+(x-7)*scale,oz-20*scale,14*scale,40*scale)
  for (const b of boxes) {
    if (!b.solid || b.y-b.h/2>.19) continue
    ctx.fillStyle=b.h>2.7 ? '#84999a' : '#a7b1a0'
    ctx.fillRect(ox+(b.x-b.w/2)*scale,oz+(b.z-b.d/2)*scale,Math.max(1,b.w*scale),Math.max(1,b.d*scale))
  }
  for (const [team,sites] of spawns.entries()) {
    const [x,z]=sites[0]
    ctx.fillStyle=team===0?'#74bac4':'#d18a6f'
    ctx.beginPath(); ctx.arc(ox+x*scale,oz+z*scale,4.6,0,Math.PI*2); ctx.fill()
  }
  ctx.fillStyle='#afc2bf'; ctx.font='700 9px sans-serif'; ctx.textAlign='center'
  ctx.fillText('01',ox-18*scale,oz)
  ctx.fillText('02',ox+18*scale,oz)
  for (const site of sites) {
    const x=ox+site.x*scale, z=oz+site.z*scale
    ctx.fillStyle='#bd9a67'; ctx.fillRect(x-4,z-4,8,8)
    ctx.fillStyle='#18282d'; ctx.fillText(site.id,x,z+3)
  }
}
