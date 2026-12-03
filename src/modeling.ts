import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function block(group: T.Group,material: T.Material,x: number,y: number,z: number,
  width: number,height: number,depth: number,radius=0,tilt=0) {
  const geometry=radius ? new RoundedBoxGeometry(width,height,depth,1,radius) : new T.BoxGeometry(width,height,depth)
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z); mesh.rotation.x=tilt; group.add(mesh)
  return mesh
}

export function ellipsoid(group: T.Group,material: T.Material,x: number,y: number,z: number,
  width: number,height: number,depth: number) {
  const geometry=new T.SphereGeometry(1,9,6)
  geometry.scale(width/2,height/2,depth/2)
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z); group.add(mesh)
  return mesh
}

export function tube(group: T.Group,material: T.Material,x: number,y: number,z: number,
  radius: number,length: number,backRadius=radius) {
  const mesh=new T.Mesh(new T.CylinderGeometry(backRadius,radius,length,10),material)
  mesh.rotation.x=Math.PI/2; mesh.position.set(x,y,z); group.add(mesh)
  return mesh
}

export function compact(group: T.Group,bake?: T.MeshLambertMaterial) {
  const batches=new Map<T.Material,T.BufferGeometry[]>()
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue
    child.updateMatrix()
    const material=child.material as T.MeshLambertMaterial
    const geometry: T.BufferGeometry=child.geometry.applyMatrix4(child.matrix)
    if (bake) {
      const colors=new Float32Array(geometry.attributes.position.count*3)
      for (let i=0;i<colors.length;i+=3) {
        colors[i]=material.color.r; colors[i+1]=material.color.g; colors[i+2]=material.color.b
      }
      geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    }
    const key=bake ?? material
    let batch=batches.get(key)
    if (!batch) batches.set(key,batch=[])
    batch.push(geometry)
    child.removeFromParent()
  }
  for (const [material,batch] of batches) {
    const compatible=batch.some(geometry=>!geometry.index) ? batch.map(geometry=>geometry.index ? geometry.toNonIndexed() : geometry) : batch
    group.add(new T.Mesh(mergeGeometries(compatible),material))
    for (const geometry of new Set([...compatible,...batch])) geometry.dispose()
  }
  for (const child of group.children) if (child instanceof T.Group) compact(child,bake)
}
