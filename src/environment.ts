import * as T from 'three'
import { boxes } from './map.ts'

export function canvas(w: number, h=w) {
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c
}

export const sunPosition=new T.Vector3(-1.05,1,.55)

export function addSky(scene: T.Scene) {
  const sky=new T.Mesh(new T.SphereGeometry(112,24,12),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false,
    vertexShader:`
      varying vec3 direction;
      void main() {
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 direction;
      void main() {
        vec3 ray=normalize(direction);
        vec3 horizon=vec3(.50,.60,.65);
        vec3 zenith=vec3(.072,.244,.462);
        float height=smoothstep(-.09,.88,ray.y);
        float glow=pow(max(0.,dot(ray,normalize(vec3(-1.05,1.,.55)))),10.);
        gl_FragColor=vec4(mix(horizon,zenith,height)+vec3(.15,.095,.049)*glow,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.frustumCulled=false
  sky.renderOrder=10
  scene.add(sky)
  return sky
}

// One static mask replaces all projected world shadow draws and shadow-map passes.
export function projectQuayShadows() {
  const width=64, depth=70, c=canvas(768), g=c.getContext('2d')!
  g.scale(c.width/width,c.height/depth); g.translate(width/2,depth/2)
  for (const box of boxes) {
    if (!box.solid || box.h<.29) continue
    const x=box.x-box.w/2, z=box.z-box.d/2, w=box.w, d=box.d
    const high=box.y+box.h/2, low=Math.max(0,box.y-box.h/2)
    const a=-sunPosition.x*low,b=-sunPosition.z*low
    const dx=-sunPosition.x*high,dz=-sunPosition.z*high
    g.fillStyle=low>1 ? 'rgba(19,35,44,.31)' : 'rgba(19,35,44,.27)'
    g.beginPath()
    g.moveTo(x+a,z+b); g.lineTo(x+dx,z+dz); g.lineTo(x+w+dx,z+dz)
    g.lineTo(x+w+dx,z+d+dz); g.lineTo(x+w+a,z+d+b); g.lineTo(x+a,z+d+b)
    g.closePath(); g.fill()
  }
  for (const x of [-18,18]) {
    g.fillStyle='rgba(21,37,45,.22)'
    g.fillRect(x-7,-20,14,40)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const shadow=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,opacity:.9,polygonOffset:true,polygonOffsetFactor:-1,
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.039
  shadow.renderOrder=1
  return shadow
}
