import * as T from './three.js'
import {GLTFLoader} from './gltfloader.js'

// Retain the compressed transfer once, but create fresh geometry, bones and textures
// per scene. A stale campus request must never attach a disposed skin.
let bytes
export async function loadStudent(){
 if(!bytes)bytes=fetch('/walk/xiaohua.glb').then(r=>{
  if(!r.ok)throw Error('Missing guide rig')
  return r.arrayBuffer()
 }).catch(e=>{bytes=null;throw e})
 return (await new GLTFLoader().parseAsync(await bytes,'')).scene
}
const {sin,cos,PI,atan2,acos,sqrt}=Math
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const twoPI=2*PI

// Different weaves at the same real-world scale. Mipmaps preserve the yarn
// contrast in a close-up without producing moiré when the guide steps away.
function fabric(kind){
 const size=256,c=document.createElement('canvas');c.width=c.height=size
 const g=c.getContext('2d'),pixels=g.createImageData(size,size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const a=x*twoPI/8,b=y*twoPI/8
  const fleck=sin(x*23.51+y*6.11)*sin(x*19+y*14.16)*.07
  const knitted=.84+.1*cos(a*.5)+.12*sin(2*b-1.8*cos(a*.5))+.062*sin(a*2)
  const twill=.85+.095*cos(2*a+b)+.045*cos(b*4.)
  const plain=.92+.07*cos(2*a)*cos(2*b)
  const rib=.82+.155*cos(a)+.048*sin(b*2)
  const v=255*Math.min(1,fleck+({knitted,twill,plain,rib})[kind])
  const i=4*(x+y*size)
  pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255
 }
 g.putImageData(pixels,0,0)
 const texture=new T.CanvasTexture(c)
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=8
 return texture
}

// Use the original bind coordinates: contact shading must move with the cloth.
function tintInBindPose(mat,code){
 mat.customProgramCacheKey=()=>mat.name
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 bindPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nbindPos=position;')
  shader.fragmentShader='varying vec3 bindPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n'+code)
 }
}
function footShade(parent){
 const c=document.createElement('canvas');c.width=c.height=96
 const g=c.getContext('2d'),grad=g.createRadialGradient(48,48,0,48,48,48)
 grad.addColorStop(0,'#162022ab');grad.addColorStop(.54,'#1c231f48');grad.addColorStop(1,'#20221400')
 g.fillStyle=grad;g.fillRect(0,0,96,96)
 const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false})
 const m=new T.Mesh(new T.PlaneGeometry(.34,.55),mat)
 m.rotation.x=-PI/2;parent.add(m);return m
}

// Project the *current* joints into the direction of the sun. Keeping the mask
// local avoids redrawing thousands of trees into the static shadow atlas per pose.
function movingShade(root,bones){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=192
 const ctx=canvas.getContext('2d')
 const map=new T.CanvasTexture(canvas)
 map.generateMipmaps=false;map.minFilter=T.LinearFilter
 const geo=new T.PlaneGeometry(4,4).rotateX(-PI/2)
 const shade=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,opacity:.39,depthWrite:false}))
 root.add(shade)
 const worldToLocal=new T.Matrix4(),v=new T.Vector3()
 return (slope,enabled)=>{
  shade.visible=enabled
  if(!enabled)return
  shade.rotation.x=-Math.atan(slope)
  shade.position.y=.006
  root.updateMatrixWorld(true)
  worldToLocal.copy(root.matrixWorld).invert()
  const a=root.rotation.y,dx=(cos(a)+sin(a)*.83)/1.62,dz=(sin(a)-cos(a)*.83)/1.62
  const point=(bone,lift=0)=>{
   v.setFromMatrixPosition(bones[bone].matrixWorld).applyMatrix4(worldToLocal)
   const y=(v.y+lift-slope*v.z)/(1+slope*dz)
   return [96+48*(v.x+y*dx),96+48*(v.z+y*dz)]
  }
  ctx.clearRect(0,0,192,192)
  ctx.strokeStyle='#142020';ctx.lineCap='round';ctx.lineJoin='round'
  ctx.filter='blur(1.4px)'
  function limb(width,...list){
   ctx.lineWidth=width*48;ctx.beginPath();ctx.moveTo(...list[0])
   for(const p of list.slice(1))ctx.lineTo(...p)
   ctx.stroke()
  }
  limb(.293,point('Pelvis'),point('Chest'),point('Chest',.15))
  limb(.174,point('Neck'),point('Head',.12))
  for(const s of ['R','L']){
   limb(.135,point('Thigh'+s),point('Shin'+s),point('Foot'+s))
   limb(.095,point('Foot'+s),point('Toe'+s))
   limb(.091,point('Chest',.15),point('UpperArm'+s),point('Forearm'+s),point('Hand'+s),point('Middle'+s))
  }
  map.needsUpdate=true
 }
}

// The live UV projection, jaw return and neck share one local-space shade.
// Do not apply the baked portrait shadow a second time at the mesh boundary.
const skinField=`
 vec3 p=atRest;
 float x=abs(p.x);
 vec3 cheek=.25*(texture2D(map,vec2(213.,205.)/512.).rgb+
                  texture2D(map,vec2(301.,205.)/512.).rgb+
                  texture2D(map,vec2(214.,214.)/512.).rgb+
                  texture2D(map,vec2(300.,214.)/512.).rgb);
 vec3 base=mix(vec3(.569,.361,.229),cheek,.39);
 float back=1.-smoothstep(-.025,.042,p.z);
 float throat=1.-smoothstep(1.412,1.487,p.y-.34*x);
 float collar=1.-smoothstep(1.382,1.409,p.y-.18*x);
 float tendon=exp(-abs(x-.022-.35*(p.y-1.421))*230.);
 float chin=exp(-pow(abs(p.y-1.441-.37*x)/.039,2.));
 float roll=1.-smoothstep(.006,.080,p.z);
 float side=smoothstep(.015,.055,x);
 float underJaw=exp(-pow(abs(p.y-1.425-.49*x)/.025,2.))*(1.-smoothstep(.022,.071,p.z));
 float tone=1.-.082*roll-.042*side-.085*chin-.074*throat-.125*underJaw;
 tone+=.082*smoothstep(.01,.068,p.z)*(1.-smoothstep(1.506,1.549,p.y));
 tone-=.07*back*smoothstep(1.41,1.50,p.y);
 tone-=throat*(.14*collar+.037*tendon+.08*back+.045*p.x/.044);
 float grain=sin(p.x*1781.+p.y*925.)*sin(p.y*2113.-p.z*621.);
 vec3 skinTone=base*(tone+.009*grain);
`
export function student(scene,model){
 const root=new T.Group()
 root.name='Xiaohua'
 root.add(model);scene.add(root)
 const bones={},pre={},post={}
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const ctx=canvas.getContext('2d',{alpha:false})
 const identity=new T.CanvasTexture(canvas)
 identity.flipY=false;identity.colorSpace=T.SRGBColorSpace;identity.anisotropy=4
 identity.generateMipmaps=false;identity.minFilter=T.LinearFilter
 let frames=0
 const portrait=new Image()
 portrait.onload=()=>{if(!frames){ctx.drawImage(portrait,0,0,512,512);identity.needsUpdate=true}}
 portrait.src='/xiaohua.png'
 const swatches={Linen:'knitted',Rib:'rib',Oxford:'plain',Indigo:'twill'}
 const fringe=new T.Texture(portrait)
 fringe.flipY=false;fringe.colorSpace=T.SRGBColorSpace;fringe.anisotropy=6
 portrait.addEventListener('load',()=>{fringe.needsUpdate=true})
 model.updateMatrixWorld(true)
 model.traverse(obj=>{
  if(obj.isBone){
   bones[obj.name]=obj
   // The authored rest axes vary from bone to bone. Conjugate each offset
   // into the parent frame before applying it. Never rotate the garment meshes.
   post[obj.name]=obj.getWorldQuaternion(new T.Quaternion())
   pre[obj.name]=obj.parent.getWorldQuaternion(new T.Quaternion()).invert()
  }
  if(!obj.isSkinnedMesh)return
  obj.frustumCulled=false
  obj.receiveShadow=true
  const m=obj.material
  m.side=T.DoubleSide
  if(m.name==='Portrait'){
   // The original live neural portrait already includes its studio lighting.
   // Its projection follows the estimated depth mesh and the weighted jaw.
   obj.material=new T.MeshBasicMaterial({map:identity,side:T.DoubleSide})
   obj.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 atRest;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\natRest=position;')
    shader.fragmentShader='varying vec3 atRest;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     ${skinField}
     float sideFade=(1.-smoothstep(.038,.067,p.z))*smoothstep(.024,.053,x);
     float lowerEdge=1.-smoothstep(1.432,1.458,p.y-.21*x);
     float outside=1.-smoothstep(.014,.050,p.z);
     float fade=max(max(sideFade,lowerEdge),outside)*(1.-smoothstep(1.532,1.554,p.y));
     diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.01,.996,.994),skinTone,fade);
    `)
   }
   m.map?.dispose()
   m.dispose()
  }else if(m.name==='Parting'){
   m.map=fringe;m.roughness=.55
   m.color.setRGB(.84,.82,.82)
  }else if(swatches[m.name]){
   m.map=fabric(swatches[m.name])
   m.bumpMap=m.map;m.bumpScale=m.name==='Oxford'?.00011:.00034
   m.roughness=.89
   if(m.name==='Oxford')m.color.set('#a3bde2')
   if(m.name==='Linen')m.color.set('#f4eee2')
   tintInBindPose(m,`
    vec3 p=bindPos;
    float cuff=.18*exp(-abs(p.y-.864)*138.);
    float opening=abs(abs(p.x)-.49*(p.y-1.24));
    float neckline=.28*exp(-opening*111.)*smoothstep(1.21,1.27,p.y);
    float joint=.40*exp(-abs(abs(p.x)-.154)*61.)*smoothstep(1.09,1.26,p.y);
    float strap=.46*exp(-abs(p.x+(p.y-1.216)*.697)*76.);
    float collar=.27*exp(-length((p.xy-vec2(0.,1.398))*vec2(19.,22.)));
    float hairShadow=exp(-pow(abs(p.x-.106+.16*(p.y-1.34))*42.,2.))*smoothstep(1.217,1.302,p.y)*smoothstep(.02,.09,p.z);
    float lapel=exp(-abs(abs(p.x)-.048)*54.)*exp(-abs(p.y-1.343)*32.)*smoothstep(.055,.1,p.z);
    diffuseColor.rgb*=1.-.32*hairShadow-.3*lapel;
    float seam=abs(p.x)-.166-.08*(1.34-p.y);
    float press=smoothstep(1.23,1.34,p.y)*exp(-abs(seam)*92.);
    float arm=smoothstep(.15,.209,abs(p.x))*smoothstep(1.13,1.29,p.y);
    float crease=p.y-1.29-.70*(abs(p.x)-.177)-.24*p.z;
    diffuseColor.rgb*=1.-.24*press-.075*arm*exp(-abs(crease+.015)*58.);
    float hem=.36*exp(-abs(p.y-.879)*48.)*step(p.y,.88);
    float underHair=.52*smoothstep(1.19,1.431,p.y)*(1.-smoothstep(-.09,.01,p.z))*(1.-smoothstep(.08,.15,abs(p.x)));
    diffuseColor.rgb*=max(.32,1.-hem-cuff-joint-underHair-collar-smoothstep(.035,.073,p.z)*(strap+neckline));
   `)
  }else if(m.name==='Neck'||m.name==='Skin'){
   // Sample the same linearised portrait as the face. The head is already lit.
   const skin=new T.MeshBasicMaterial({map:identity,side:T.DoubleSide})
   skin.name=m.name
   obj.material=skin
   skin.customProgramCacheKey=()=>skin.name+'-v10'
   skin.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 atRest;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\natRest=position;')
    shader.fragmentShader='varying vec3 atRest;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     ${skinField}
     vec3 neck=skinTone;
     vec2 ear=vec2((x-.071)/.0106,(p.y-1.527)/.0228);
     float rad=length(ear);
     float bowl=exp(-dot(ear,ear)*4.6);
     float helix=exp(-abs(rad-.78)*12.);
     vec3 blush=base*vec3(1.015,.906,.88);
     vec3 lobe=blush*(.82+.18*helix-.40*bowl-.25*smoothstep(.15,1.,ear.y)-.14*back);
     float rim=smoothstep(.63,.96,rad)*smoothstep(.018,.025,p.z);
     lobe*=1.-.15*rim-.18*smoothstep(.55,.95,ear.x);
     float concha=length(vec2((x-.072)/.006,(p.y-1.529)/.013));
     lobe*=1.-.20*exp(-abs(concha-.86)*5.)+.08*exp(-abs(concha-1.16)*8.);
     float nearEar=smoothstep(.061,.071,x)*smoothstep(1.500,1.513,p.y);
     vec3 jaw=skinTone;
     vec3 shade=mix(jaw,lobe,nearEar);
     diffuseColor.rgb=${skin.name==='Neck'?'neck':'shade'};
    `)
   }
   m.dispose()
  }else if(m.name==='Hands'){
   m.roughness=.82
   tintInBindPose(m,`
    float cuff=smoothstep(.79,.827,bindPos.y)*(1.-smoothstep(.84,.87,bindPos.y));
    diffuseColor.rgb*=1.-.29*cuff;
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.03,.89,.87),1.-smoothstep(.676,.768,bindPos.y));
   `)
  }else if(['Hair','Chestnut','Shine'].includes(m.name)){
   m.color.set(m.name==='Hair'?'#342627':m.name==='Chestnut'?'#42302c':'#553d33')
   m.roughness=.56
   m.metalness=0
   m.customProgramCacheKey=()=>m.name+'-locks9'
   m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 strandPos; varying vec2 strandUV;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstrandPos=position;strandUV=uv;')
    shader.fragmentShader='varying vec3 strandPos; varying vec2 strandUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 p=strandPos;
     float phase=p.x*2170.+p.z*1125.+7.*sin(p.y*28.+p.x*9.);
     float gloss=.5+.5*sin(41.*p.y+21.*p.x+11.*p.z);
     if(strandUV.x>8.){
      float u=mod(strandUV.x,2.);
      float id=floor(.5*strandUV.x);
      float v=strandUV.y;
      phase=69.*u+id*2.17+1.8*sin(v*10.+id);
      gloss=.5+.5*cos(v*18.+id*.36+1.8*u);
      float band=19.*u+id*3.+sin(v*11.+id);
      float tone=.84+.17*sin(id*2.4)+.3*sin(3.14*u)+.18*sin(band)+.1*cos(1.71*band);
      float spark=pow(max(0.,sin(band*2.7)),6.)*.29;
      tone+=spark*(1.-smoothstep(1.,4.,fwidth(band)));
      diffuseColor.rgb=vec3(.042,.026,.022)*tone;
      diffuseColor.rgb*=1.-.33*smoothstep(.68,1.,abs(2.*u-1.));
      if(id>=16.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.125,.072),.62*smoothstep(.53,1.,v));
     }
     float fibre=.23*sin(phase)+.16*cos(phase*1.67);
     float keep=1.-smoothstep(1.,5.,fwidth(phase));
     diffuseColor.rgb*=.9+keep*fibre+.48*gloss*gloss*gloss;
    `)
   }
  }
 })
 const euler=new T.Euler(),q=new T.Quaternion()
 function turn(name,x=0,y=0,z=0){
  q.setFromEuler(euler.set(x,y,z,'YXZ'))
  bones[name].quaternion.copy(pre[name]).multiply(q).multiply(post[name])
 }
 const pelvis=bones.Pelvis,origin=pelvis.position.clone()
 const pelvisQ=new T.Quaternion(),legQ=new T.Quaternion(),rel=new T.Quaternion()
 const ankleQ=new T.Quaternion(),pivot=new T.Vector3()
 function localTurn(name,rotation){
  bones[name].quaternion.copy(pre[name]).multiply(rotation).multiply(post[name])
 }
 const contact=[footShade(root),footShade(root)]
 const shadow=movingShade(root,bones)
 let amount=0,words=0,stride=0,utterance=0,jaw=0,rise=0,breath=0
 let hairLag=0,hairSpeed=0,tipLag=0,tipSpeed=0
 return {root,bones,
  portrait(source,v){
   if(!source||!source.width)return
   ctx.drawImage(source,0,0,512,512)
   identity.needsUpdate=true;frames++
   jaw=clamp(v)
  },
  pose(t,dt,moving,talking,travel,slope,turning,look,close){
   const ease=(prev,next,k)=>prev+(next-prev)*(1-Math.exp(-dt*k))
   const pace=moving?clamp(travel/Math.max(.001,dt*1.4)):0
   amount=ease(amount,pace,10)
   words=ease(words,talking&&!moving?1:0,6)
   utterance=talking?utterance+dt:0
   rise=ease(rise,clamp(slope,-1.15,1.15),10)
   breath=ease(breath,jaw,13)
   // While planted, the local foot retreats by the same distance as the root
   // advances. Cap the cadence when the visitor fast-forwards the route.
   const stance=.575,cycleLength=1.312-.155*Math.abs(rise)
   if(moving)stride=(stride+Math.min(travel/cycleLength,dt*1.42))%1
   const phi=twoPI*stride
   const swing=cos(phi-.14)*amount
   const bob=amount*(.018*cos(phi*2-.54)+.021)
   const idle=1-amount
   const tilt=idle*(sin(t*1.1)*.009-.019)+amount*sin(phi-.16)*.034
   const lift=-.007-.012*amount-bob-.018*Math.abs(rise)
   pelvis.position.copy(origin)
   pelvis.position.y+=lift
   pelvis.position.x+=.012*idle*sin(t*.9)-.024*amount*sin(phi-.26)
   pelvisQ.setFromEuler(euler.set(0,.096*swing,tilt,'YXZ'))
   localTurn('Pelvis',pelvisQ)
   turn('Spine',.017+amount*.043+.005*sin(3*t)+rise*.072,-.108*swing,-tilt*.76)
   turn('Chest',-.026+.011*sin(t*2.3),-.085*swing+idle*.036*sin(t*1.54),-.013*swing)
   turn('Neck',.016*sin(t*1.7)-.021*amount,.04*sin(t*1.6)+turning*.25,0)
   const nod=words*(.044*sin(4.8*t)+.013*sin(8*t))+.012*sin(t*2.7)
   turn('Head',-.033+nod+.013*amount*sin(4*PI*stride),idle*(clamp(look,-.48,.48)*.7+.062*sin(t*1.18))+turning*.31,.027*sin(t*1.35))
   turn('Jaw',.067*breath)
   // Damped response down the chain. Small substeps keep the springs stable
   // when loading a new district or returning to a background tab.
   const target=turning*.46-.053*swing+.027*sin(t*2.3)
   const substeps=Math.max(1,Math.ceil(dt*100)),h=dt/substeps
   for(let j=0;j<substeps;j++){
    hairSpeed+=((target-hairLag)*167-16*hairSpeed)*h
    hairLag+=hairSpeed*h
    tipSpeed+=((hairLag-tipLag)*100-12*tipSpeed)*h
    tipLag+=tipSpeed*h
   }
   turn('Hair',.025+.038*amount*sin(2*phi)-.32*nod,-hairLag,.045*swing+hairLag*.24)
   turn('Ends',.027*amount*sin(2*phi-1.47),-tipLag*.7,tipLag-.052*swing)
   const cycle=(utterance+.55)%8.2
   const show=words*(smooth(cycle/.9)-smooth((cycle-2.1)/1.06))*(.93+.07*sin(3.48*t))
   const indicate=words*(smooth((cycle-4)/.87)-smooth((cycle-5.3)/1.18))
   for(let i=0;i<2;i++){
    const side=i?'L':'R',s=i?1:-1
    // Solve the thigh/shin lengths against a foot target, including a
    // planted phase, a toe-off arc and a smooth swing before heel contact.
    const phase=(stride+i*.5)%1,swingPhase=clamp((phase-stance)/(1-stance))
    const step=smooth(swingPhase),arch=sin(PI*swingPhase)
    const heel=-.16*(1-smooth(phase/.105))-.16*smooth((swingPhase-.65)/.35)
    const push=.52*smooth((phase-.375)/.235)*(1-smooth((phase-.623)/.26))
    const roll=amount*(heel+push)-Math.atan(.16*rise)
    const dz=amount*(cycleLength*(.26-phase)+cycleLength*step+.034*push)+s*.046*idle
    const dx=s*(.093-.032*amount+.011*arch*amount)
    const pivotStep=clamp(Math.abs(turning)*1.7)*(1-amount)*Math.max(0,s*sin(13*t))
    const clearance=amount*(.073+.058*Math.abs(rise))*arch+.046*pivotStep
    const ankle=.082+.16*rise*dz+clearance+Math.max(0,.143*sin(push),-.059*sin(heel))*amount
    pivot.set(s*.091,0,0).applyQuaternion(pelvisQ).add(pelvis.position)
    const down=pivot.y-ankle,sideways=dx-pivot.x,forward=dz-pivot.z
    const abduction=atan2(sideways,down)
    const a=.4191,b=.3921,d=clamp(Math.hypot(forward,down,sideways),.46,a+b-.0001)
    const knee=acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
    const thigh=atan2(forward,Math.hypot(down,sideways))+acos(clamp((d*d+a*a-b*b)/(2*d*a),-1,1))
    const hip=.0215-thigh,shin=knee-.0444
    // Remove the moving pelvis frame before solving the planted leg. Reapply
    // only the desired toe-out and heel-to-toe roll in the ankle frame.
    legQ.setFromEuler(euler.set(hip,0,abduction,'ZXY'))
    localTurn('Thigh'+side,rel.copy(pelvisQ).invert().multiply(legQ))
    turn('Shin'+side,shin)
    legQ.multiply(q.setFromEuler(euler.set(shin,0,0)))
    ankleQ.setFromEuler(euler.set(roll,.065*s,0,'YXZ'))
    localTurn('Foot'+side,legQ.invert().multiply(ankleQ))
    turn('Toe'+side,-push*amount*.85)
    contact[i].position.set(dx,.005+.16*rise*dz,dz+.062)
    contact[i].material.opacity=.87-clamp(clearance*8)
    const present=i?show:indicate
    const beat=words*sin(4.17*t+i)*.053
    const arm=-s*cos(phi-.31)*amount
    turn('Lock'+side,-.032+.028*cos(2*phi-.4)*amount+.035*sin(2.6*t+i)-.07*present,
      -.64*hairLag+.015*sin(t*2+i),s*(.013+.023*amount*sin(phi-.6))+.2*tipLag)
    turn('Clavicle'+side,-.035*present,.031*swing,s*.052*present)
    turn('UpperArm'+side,.052+.299*arm-.292*present+.018*idle*sin(t*2.1+i),
       -.088*s*present,s*(.016+.43*present+.014*amount+.024*idle*sin(1.93*t)))
    turn('Forearm'+side,-.158-.119*amount-1.055*present+.081*arm+beat,.35*s*present,s*.07*present)
    turn('Hand'+side,.034+.17*present+.10*present*sin(t*3.7)+.045*arm,
       s*(.09+.48*present+.068*arm),s*(.033+.21*present+.047*words*sin(4.6*t)))
    for(const [j,digit] of ['Index','Middle','Ring','Little'].entries()){
     const curl=(.14+.058*j)*(1-.83*present)+.045*amount+.02*sin(3*t+j*.45)
     const fan=(1.43-j)*(.008+.031*present)
     turn(digit+side,-fan,0,-s*curl)
     turn(digit+'Mid'+side,0,0,-s*curl*1.27)
     turn(digit+'Tip'+side,0,0,-s*curl*.73)
    }
    turn('Thumb'+side,-.079*present,.067*s,-.053*s)
    turn('ThumbTip'+side,.047*idle,0,-.14*s*(1-.84*present))
   }
   shadow(slope*.16,close)
  }
 }
}
