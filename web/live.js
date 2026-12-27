'use strict'
// A compact per-identity neural renderer. Every live pose comes from ten controls,
// a nonlinear layer, 64 spatial bases, and a learned three-dimensional RGB volume.
class NeuralFace {
 constructor(canvas,data){
  const [version,r,d,size]=new Uint32Array(data,0,4)
  if(version!==2||size!==512||r!==72||d!==6)throw Error('Invalid actor format')
  let offset=16
  const read=n=>{const view=new Float32Array(data,offset,n);offset+=4*n;return view}
  this.norm=read(10);this.fc=read(960);this.bias=read(96);this.out=read(53*96);this.shift=read(53)
  this.controls=new Float32Array(64)
  this.hidden=new Float32Array(96)
  const basis=new Uint16Array(data,offset,r*r*8*64)
  offset+=basis.byteLength
  const radiance=new Uint8Array(data,offset)
  if(radiance.length!==d*size*size*3)throw Error('Incomplete actor')
  const g=this.g=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false})
  if(!g||!g.getExtension('EXT_color_buffer_float'))throw Error('No float rendering')
  const array=g.TEXTURE_2D_ARRAY,vol=g.TEXTURE_3D
  function texture(n,target,filter){
   g.activeTexture(g.TEXTURE0+n)
   const t=g.createTexture()
   g.bindTexture(target,t)
   for(const key of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(target,key,filter)
   for(const key of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(target,key,g.CLAMP_TO_EDGE)
   return t
  }
  texture(0,array,g.NEAREST)
  g.texImage3D(array,0,g.RGBA16F,2*r,r,64,0,g.RGBA,g.HALF_FLOAT,basis)
  texture(1,vol,g.LINEAR)
  g.texImage3D(vol,0,g.RGB8,size,size,d,0,g.RGB,g.UNSIGNED_BYTE,radiance)
  this.fbo=g.createFramebuffer()
  g.bindFramebuffer(g.FRAMEBUFFER,this.fbo)
  for(let j=0;j<2;j++){
   const layer=texture(2+j,g.TEXTURE_2D,g.LINEAR)
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,r,r,0,g.RGBA,g.HALF_FLOAT,null)
   g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0+j,g.TEXTURE_2D,layer,0)
  }
  g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1])
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer not ready')
  function shader(type,src){
   const s=g.createShader(type)
   g.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src)
   g.compileShader(s)
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
   return s
  }
  function program(frag){
   const p=g.createProgram()
   g.attachShader(p,shader(g.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'))
   g.attachShader(p,shader(g.FRAGMENT_SHADER,frag))
   g.linkProgram(p)
   if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p))
   g.useProgram(p)
   return p
  }
  this.field=program(`
   uniform highp sampler2DArray bases;
   uniform float coeff[64];
   layout(location=0) out vec4 x;
   layout(location=1) out vec4 y;
   void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    x=vec4(0.);y=vec4(0.);
    for(int j=0;j<64;j++){
     x+=texelFetch(bases,ivec3(p,j),0)*coeff[j];
     y+=texelFetch(bases,ivec3(p+ivec2(72,0),j),0)*coeff[j];
    }
   }`)
  this.coef=g.getUniformLocation(this.field,'coeff[0]')
  g.uniform1i(g.getUniformLocation(this.field,'bases'),0)
  this.final=program(`
   uniform highp sampler3D volume;
   uniform sampler2D axis,color;
   uniform float mouth;
   uniform highp sampler2DArray lips;
   uniform float pose8[32];
   uniform float enabled8;
   out vec4 pixel;
   void main(){
    vec2 p=vec2(gl_FragCoord.x,512.-gl_FragCoord.y)/512.;
    vec4 xyzr=texture(axis,p);
    float depth=tanh(xyzr.z+(mouth-.4)*1.5)*.5+.5;
    vec3 c=texture(volume,vec3(p+xyzr.xy*(10./512.),depth)).rgb;
    c+=.24*vec3(xyzr.w,texture(color,p).xy);
    vec2 uv=(p*512.-vec2(176.,192.))/vec2(160.,128.);
    vec2 edge=min(uv,1.-uv);
    float mask=enabled8*smoothstep(.01,.20,min(edge.x,edge.y));
    if(mask>0.){
     vec3 rgb=texture(lips,vec3(uv,0.)).rgb;
     for(int i=0;i<32;i++){
      rgb+=(texture(lips,vec3(uv,float(i+1))).rgb-vec3(128./255.))*(pose8[i]/127.);
     }
     c=mix(c,clamp(rgb,0.,1.),mask);
    }
    pixel=vec4(c,1.);
   }`)
  for(const [i,name] of ['volume','axis','color'].entries())g.uniform1i(g.getUniformLocation(this.final,name),i+1)
  this.lips=texture(4,array,g.LINEAR)
  g.texImage3D(array,0,g.RGB8,1,1,1,0,g.RGB,g.UNSIGNED_BYTE,null)
  g.uniform1i(g.getUniformLocation(this.final,'lips'),4)
  this.pose8=g.getUniformLocation(this.final,'pose8[0]')
  this.enabled8=g.getUniformLocation(this.final,'enabled8')
  this.weights=new Float32Array(32)
  this.jaw=g.getUniformLocation(this.final,'mouth')
  this.render(new Float32Array(10))
  if(g.getError()!==g.NO_ERROR)throw Error('WebGL initialization failed')
 }
 install8(data){
  const [version,n,w,h]=new Uint32Array(data,0,4)
  if(version!==8||w!==160||h!==128||!n||data.byteLength!==16+156*n+33*w*h*3)throw Error('Invalid V8 face')
  const g=this.g
  g.activeTexture(g.TEXTURE4)
  g.bindTexture(g.TEXTURE_2D_ARRAY,this.lips)
  g.texImage3D(g.TEXTURE_2D_ARRAY,0,g.RGB8,w,h,33,0,g.RGB,g.UNSIGNED_BYTE,new Uint8Array(data,16+156*n))
  if(g.getError()!==g.NO_ERROR)throw Error('V8 texture unavailable')
  this.bank=new Float32Array(data,16,n*39)
 }
 render(v,lip){
  const g=this.g,h=this.hidden,z=this.controls
  for(let i=0;i<10;i++)z[i]=v[i]/this.norm[i]
  z[10]=1
  for(let i=0;i<96;i++){
   let val=this.bias[i]
   for(let j=0;j<10;j++)val+=this.fc[i*10+j]*z[j]
   h[i]=val/(1+Math.exp(-val))
  }
  for(let i=0;i<53;i++){
   let val=this.shift[i]
   for(let j=0;j<96;j++)val+=this.out[i*96+j]*h[j]
   z[i+11]=Math.tanh(val)
  }
  g.useProgram(this.field)
  g.bindFramebuffer(g.FRAMEBUFFER,this.fbo)
  g.viewport(0,0,72,72)
  g.uniform1fv(this.coef,z)
  g.drawArrays(g.TRIANGLES,0,3)
  g.useProgram(this.final)
  g.bindFramebuffer(g.FRAMEBUFFER,null)
  g.viewport(0,0,512,512)
  g.uniform1f(this.jaw,z[5])
  const active=!!(this.bank&&lip)
  g.uniform1f(this.enabled8,active?1:0)
  if(active){
   const b=this.bank,w=this.weights
   w.fill(0)
   for(let i=0;i<b.length;i+=39){
    let r=0
    for(let j=0;j<7;j++)r+=(b[i+j]-lip[j])**2
    const k=Math.exp(-2.3*r)+.23*Math.exp(-14*r)+.3
    for(let j=0;j<32;j++)w[j]+=k*b[i+7+j]
   }
   g.uniform1fv(this.pose8,w)
  }
  g.drawArrays(g.TRIANGLES,0,3)
 }
}


// Independent gaze, respiratory cycle, blink and listening gestures. The jaw
// follows the synthesis clock even if the browser skipped a visual frame.
const actor={
 renderer:null,frames:0,fps:0,mode:'正在载入',last:0,
 pose:new Float32Array(10),blinkAt:1.7,lookAt:0,nodAt:0,mood:'happy',speakingAt:-8,
 targetX:0,targetY:0,seed:Math.random()*6,
 lookX:0,lookY:0,focusAt:-10,thinking:0,attentive:0,
 async start(){
  const canvas=$('face')
  try{
   const data=await fetch('/actor.bin',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Actor unavailable');return r.arrayBuffer()})
   this.renderer=new NeuralFace(canvas,data)
   this.mode='实时神经渲染'
   fetch('/face8.bin').then(r=>r.arrayBuffer()).then(data=>{
    if(!this.renderer)return
    this.renderer.install8(data)
    this.mode='实时神经渲染 · V8'
   }).catch(e=>console.warn('V8 unavailable',e))
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.fallback()},{once:true})
   const move=e=>{
    const b=canvas.getBoundingClientRect()
    this.lookX=Math.min(1,Math.max(-1,(e.clientX-b.left)/b.width*2-1))
    this.lookY=Math.min(1,Math.max(-1,(e.clientY-b.top)/b.height*2-1))
    this.focusAt=performance.now()/1000
   }
   canvas.addEventListener('pointermove',move)
   this.countAt=performance.now()
   this.counter=0
  }catch(err){console.warn(err.message);this.fallback()}
 },
 fallback(){
  if(this.mode==='兼容动画')return
  this.renderer=null
  this.mode='兼容动画'
  const canvas=$('face'),copy=canvas.cloneNode()
  canvas.replaceWith(copy)
  face=copy.getContext('2d',{alpha:false})
  preload()
 },
 cue(emotion){
  this.mood=emotion
  this.speakingAt=performance.now()/1000
  this.nodAt=this.speakingAt+.15
 },
 frame(now,control,lip){
  if(now-this.last<(lip?14:29)||!this.renderer||!$('ended').hidden)return
  const t=now/1000,dt=Math.min(.12,(now-this.last)/1000)
  this.last=now
  const {sin,cos,exp,random,min,max,PI}=Math
  const v=this.pose
  if(t-this.blinkAt>.22)this.blinkAt=t+(random()<.095?.21:2.4+random()*3.5)
  if(t>=this.lookAt){
   this.lookAt=t+1.1+random()*2.9
   this.targetX=(random()-.5)*.95
   this.targetY=(random()-.5)*.76
  }
  const blink=t-this.blinkAt
  const pointing=exp(-2*max(0,t-this.focusAt-.24))
  const listen=stage==='聆听中',thinking=['思考中','识别中','准备中'].includes(stage)
  this.thinking+=(+thinking-this.thinking)*(1-exp(-dt*4))
  this.attentive+=(+listen-this.attentive)*(1-exp(-dt*5))
  const ponder=this.thinking,attend=this.attentive
  const speaking=!!player
  const elapsed=t-this.speakingAt
  if((listen||speaking)&&t>this.nodAt+3.9+sin(t*1.8)*.72)this.nodAt=t
  const nod=t-this.nodAt,bend=nod<0||nod>1?0:sin(nod*PI)**2*sin(nod*5.2)
  const mood=speaking?this.mood:'idle'
  const energy=control[0],pulse=sin(t*1.76+this.seed)
  const style=tones[mood]||tones.explain
  const angular=.72+style.nod*.3
  const scenic=speaking&&video.classList.contains('show-scene')&&elapsed<2.6
  const ease=(i,to,speed=6)=>{v[i]+=(to-v[i])*(1-exp(-dt*speed))}
  ease(0,.58*pulse+sin(t*.79)*.64+3.8*bend*style.nod+attend*1.35-2.4*ponder+energy*.72)
  ease(1,angular*(sin(t*.81)*2.3+1.2*sin(t*1.46))+2.3*ponder+this.lookX*pointing*1.2-(scenic?3.1:0))
  ease(2,1.35*sin(t*.67+2)+.52*sin(t*1.8)+1.85*attend-1.9*ponder+style.tilt)
  v[3]=(blink>0&&blink<.22)?Math.sin(PI*Math.pow(blink/.22,.78))**1.7:0
  ease(4,min(.5,max(-.35,control[2]*.7+(speaking?style.smile:.045)-.14*ponder+.045*pulse)),13)
  v[5]=max(0,min(1.34,energy))
  v[6]=max(-1.18,min(1.18,control[1]))
  ease(7,min(1.5,max(-1.5,-.08*v[1]+this.targetX+this.lookX*pointing+ponder*.8-(scenic?.92:0))),13)
  ease(8,min(.98,max(-.98,this.targetY+this.lookY*pointing*.61-ponder*.47)),14)
  ease(9,.22*pulse+.54*attend+.26*energy+.3*ponder+style.brow)
  // The animated mesh already turns and nods. Keep its portrait projection aligned.
  if(roam?.active&&this.renderer.bank&&(lip||!player)){
   const aligned=v.slice()
   aligned[0]=aligned[1]=aligned[2]=0
   this.renderer.render(aligned,lip||[0,.27,0,0,0,.52,0])
  }else this.renderer.render(v)
  this.frames++;this.counter++
  if(now-this.countAt>=1000){
   this.fps=Math.round(1000*this.counter/(now-this.countAt));this.countAt=now;this.counter=0
  }
 }
}


// WSOLA: change the duration of the decoded voice without changing its pitch.
// Align overlapping windows around their planned positions to avoid drift.
function tempo(ctx,buffer,ratio){
 if(ratio===1)return buffer
 const sr=buffer.sampleRate,x=buffer.getChannelData(0)
 const H=Math.round(sr*.022),W=Math.round(sr*.010),R=Math.round(sr*.006)
 const output=ctx.createBuffer(1,Math.round(x.length/ratio),sr)
 const y=output.getChannelData(0)
 y.set(x.subarray(0,Math.min(H+W,y.length)))
 for(let i=H;i<y.length;i+=H){
  const ideal=Math.round(i*ratio)
  let best=ideal,score=-Infinity
  for(let q=-R;q<=R;q+=3){
   const k=ideal+q
   if(k<0||k+W>=x.length||i+W>=y.length)continue
   let xy=0,xx=1e-7
   for(let j=0;j<W;j+=6){xy+=y[i+j]*x[k+j];xx+=x[k+j]**2}
   const s=xy/Math.sqrt(xx)-.0004*Math.abs(q/R)
   if(s>score){score=s;best=k}
  }
  for(let j=0;j<H+W&&i+j<y.length;j++){
   const mix=Math.min(1,j/W)
   y[i+j]=y[i+j]*(1-mix)+mix*(x[best+j]||0)
  }
 }
 return output
}
