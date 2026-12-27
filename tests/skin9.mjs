import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from '../web/walk/three.js'
import {GLTFLoader} from '../web/walk/gltfloader.js'
import {student} from '../web/walk/student.js'
// Reuse the shipping rig and pose solver with no browser, GL or network.
globalThis.fetch=()=>{throw Error('unexpected network request')}
globalThis.Image=class {addEventListener(){}}
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>({
 createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData:noop,
 createRadialGradient:()=>({addColorStop:noop}),fillRect:noop,drawImage:noop
})})}
const b=fs.readFileSync(new URL('../web/walk/xiaohua.glb',import.meta.url))
const model=(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
const scene=new T.Scene(),g=student(scene,model)
const meshes=[]
model.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m)})
const count=meshes.reduce((s,m)=>s+m.geometry.attributes.position.count,0)
console.log('Meshes / bones / vertices',meshes.length,Object.keys(g.bones).length,count)
assert.equal(meshes.length,25);assert.equal(Object.keys(g.bones).length,54)
const a=new T.Vector3()
for(const m of meshes){
 const {skinWeight:w,skinIndex:j,position:p}=m.geometry.attributes
 for(const i of m.geometry.index.array)assert(i<p.count)
 for(let i=0;i<w.count;i++){
  let sum=0
  for(let k=0;k<4;k++){
   assert(j.array[4*i+k]<54)
   sum+=w.array[4*i+k]
  }
  assert(Math.abs(sum-1)<.0001)
 }
}
const rest=Object.fromEntries(Object.entries(g.bones).map(([name,b])=>[name,b.quaternion.clone()]))
const movement=name=>rest[name].angleTo(g.bones[name].quaternion)
let jaw=0,hair=0,arm=0,samples=0
for(let i=0;i<360;i++){
 const t=i/30,walking=i>=240
 g.portrait({width:512},i<240?.5+.5*Math.cos(t*14):0)
 g.pose(t,1/30,walking,!walking,walking?.046:0,0,.32*Math.sin(t*3),.46*Math.cos(t*2),false)
 scene.updateMatrixWorld(true)
 if(i%10)continue
 jaw=Math.max(jaw,movement('Jaw'))
 hair=Math.max(hair,movement('Hair'))
 arm=Math.max(arm,movement('UpperArmL'))
 for(const m of meshes){
  m.skeleton.update()
  const p=m.geometry.attributes.position
  for(let k=0;k<p.count;k++){
   m.getVertexPosition(k,a)
   assert(Math.abs(a.x)<1.3 && Math.abs(a.z)<1.3 && a.y>-.25 && a.y<1.95,m.name+' '+a.toArray())
   samples++
  }
 }
}
console.log({samples,jaw,hair,arm})
assert(jaw>.005&&arm>.05&&hair>.001)
