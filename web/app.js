'use strict'
const $=id=>document.getElementById(id)
const shapes={
 map:'M2 5L9 2l6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-10 10 0 20 10-10 0-20',
 route:'M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 5h10a3.5 3.5 0 0 1 0 7H6a3.5 3.5 0 0 0 0 7h10',
 cup:'M6 3h12v5q0 7-6 7T6 8zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-4 0h8',
 book:'M12 6Q7 2 2 5V20Q7 17 12 21Q17 17 22 20V5Q17 2 12 6V21',
 settings:'M10 2h4l.6 2.5 2 .9 2.5-1.1 2.5 3.9-2 1.9v3.8l2 1.9-2.5 3.9-2.5-1.1-2 .9L14 22h-4l-.6-2.5-2-.9-2.5 1.1-2.5-3.9 2-1.9v-3.8l-2-1.9 2.5-3.9 2.5 1.1 2-.9ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 x:'M6 6l12 12M6 18 18 6',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',shrink:'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
 volume:'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3ZM16 10l5 5m0-5-5 5',
 mic:'M8 6a4 4 0 1 1 8 0v5a4 4 0 1 1-8 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
 stop:'M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2',
 play:'M6 3l14 9-14 9z',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5M4 14a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
 send:'M3 4l18 8-18 8 3-8zM6 12h15',arrow:'M5 19 19 5M6 5h13v13',right:'M9 5l7 7-7 7',phone:'M1 15Q3 4 21 11L23 15 20 18 16 16 16 13Q12 12 8 13L8 16 4 18Z'
}
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+shapes[name]+'"/></svg>'
const label=(el,name,txt='')=>{el.innerHTML=icon(name);if(txt)el.append(txt)}
document.querySelectorAll('[data-icon]').forEach(el=>label(el,el.dataset.icon,el.textContent))
const add=(p,tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;p.append(e);return e}
const btn=(p,t,fn,c='')=>{const e=add(p,'button',c,t);e.onclick=fn;return e}
const link=(p,t,url)=>{const e=add(p,'a','',t+' ↗');e.target='_blank';e.rel='noreferrer';e.href=url;return e}
const video=document.querySelector('.video'), dialog=document.querySelector('dialog')
let timeout
function toast(s){clearTimeout(timeout);$('toast').hidden=false;$('toast').textContent=s;timeout=setTimeout(()=>$('toast').hidden=true,3700)}
async function request(path,data){
 const wav=data instanceof ArrayBuffer
 const res=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':wav?'audio/wav':'application/json'},body:wav?data:JSON.stringify(data)})
 if(!res.ok)throw Error('HTTP '+res.status)
 return path==='/api/speak'?res.arrayBuffer():res.json()
}
const sceneNames={wushan:'五山校区',town:'大学城校区',international:'广州国际校区'}
let scenes,info,history=[],current,serial=0,stage='在线',auto=false,sound=true,subs=true,speed=1
let ac,player,started,track,segments=[],volume,stream,micNode,micCtx,continuous=true,conversation=0,monitor
let face=null,lipTrack=null
const frames=[[],[],[]]
let pose=0,nextPose=0,frame=0,last=0
async function preload(){
 const queue=[]
 for(let i=0;i<144;i++)for(let m=0;m<(i<48?3:1);m++)queue.push([m,i])
 async function worker(){
  while(queue.length){
   const [m,i]=queue.shift(),image=new Image()
   image.src='frames/'+m+'-'+i+'.webp'
   try{await image.decode();frames[m][i]=image}catch{}
  }
 }
 await Promise.all(Array.from({length:5},worker))
}
function animate(now){
 requestAnimationFrame(animate)
 let jaw=0,control=[0,0,0],lip=null
 if(player){
  const t=(ac.currentTime-started)*speechRate
  const f=Math.max(0,t*50-.5),i=Math.floor(f),k=f-i
  if(track[i])control=track[i].map((a,j)=>a*(1-k)+(track[i+1]?.[j]||0)*k)
  if(control[0]>.08)jaw=control[1]>.4?5:control[1]<-.32?6:Math.min(4,Math.ceil(control[0]*3.95))
  if(roam?.active && actor.renderer?.bank && lipTrack?.length){
   const pos=Math.min(lipTrack.length-1,Math.max(0,t*60)),a=Math.floor(pos),w=pos-a
   lip=lipTrack[a].map((x,j)=>x+((lipTrack[a+1]?.[j]??x)-x)*w)
   control[0]=lip[0]*1.7
   control[1]=Math.min(1.18,Math.max(-1.18,-lip[3]-.55*lip[2]))
  }
  const seg=segments.find(e=>t<=e.until)
  if(seg?.mood&&actor.mood!==seg.mood)actor.mood=seg.mood
  if(subs&&seg&&$('caption').textContent!==seg.text)$('caption').textContent=seg.text
 }
 if(!face){
  const n=actor.frames
  actor.frame(now,control,lip)
  if(roam?.active&&actor.frames!==n)roam.portrait($('face'),control[0])
  return
 }
 if(now-last<37)return
 last=now
 const img=frames[pose][frame]||frames[0][0]
 if(!img)return
 face.drawImage(img,0,0,512,512,0,0,512,512)
 if(jaw)face.drawImage(img,512+(jaw-1)%2*256,Math.floor((jaw-1)/2)*170,256,170,128,174,256,170)
 if(roam?.active)roam.portrait(face.canvas,control[0])
 frame=(frame+1)%(pose?48:144)
 if(frame===0){pose=nextPose;nextPose=0}
}
requestAnimationFrame(animate)
actor.start()
function motion(m){if(!pose&&(frame<8||frame>136||Math.abs(frame-72)<5)){frame=0;pose=m}else nextPose=m}
function status(s){
 stage=s;$('status').textContent=s
 if(roam?.active)$('rState').textContent=s
 const active=!!player||auto||roam?.active||s==='思考中'||s==='准备中'||s==='识别中'
 const tip=active?'打断回答':'结束通话'
 $('interrupt').title=tip;$('interrupt').setAttribute('aria-label',tip)
 label($('interrupt'),active?'stop':'phone')
}
function unlock(){
 if(!ac){ac=new AudioContext();volume=ac.createGain();volume.connect(ac.destination)}
 if(ac.state==='suspended')ac.resume()
 volume.gain.value=sound?1:0
}
function cancel(){
 serial++;voiceAbort?.abort();document.querySelector('.wait')?.remove()
 if(player){player.onended=null;player.stop();player.disconnect();player=null}
 $('caption').textContent=''
 status('在线')
}
function done(){
 player=null;$('caption').textContent='';status('在线')
 if(roam?.active)roam.ended()
 if(auto&&walk){
  const n=serial,id=walk.ids[walk.index]
  if(!walk.heard.includes(id))walk.heard.push(id)
  walk.offset=0
  setTimeout(()=>{if(serial===n&&auto)goToStop(walk.index+1)},650)
  return
 }
 resumeMic()
}
let voiceAbort,speechRate=1
async function voiceChunk(text,signal){
 const r=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal})
 if(!r.ok)throw Error('Voice unavailable')
 const data=await r.arrayBuffer()
 const len=new DataView(data).getUint32(0,true)
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,len)))
 return {buffer:await ac.decodeAudioData(data.slice(4+len)),meta}
}
async function speak(card){
 const n=serial
 const baseRate=speed
 const script=(card.generated||card.local||card.evidence||card.retrieval==='revisit')?card.text.match(/[^。？！；]+[。？！；]?/gu)||[card.text]:[card.text]
 if((card.generated||card.retrieval==='revisit')&&script[0].length>27){
  const cut=script[0].slice(7,23).indexOf('，')
  if(cut>=0)script.splice(0,1,script[0].slice(0,8+cut),script[0].slice(8+cut))
 }
 status('准备中')
 voiceAbort=new AbortController()
 const signal=voiceAbort.signal
 const load=i=>voiceChunk(script[i],signal).catch(error=>({error}))
 let pending=load(0)
 async function next(i){
  const {buffer,meta,error}=await pending
  if(n!==serial)return
  if(error){
   toast('语音暂时不可用，回答已显示在对话记录中');holdTrip();done();return
  }
  if(i+1<script.length)pending=load(i+1)
  track=meta.frames;lipTrack=meta.face8;segments=meta.segments.map(seg=>({...seg,mood:moodFor(card,seg.text)}))
  const emotional=moodFor(card,script[i])
  const rate=Math.min(1.38,Math.max(.8,baseRate*tones[emotional].rate))
  player=ac.createBufferSource();speechRate=rate;player.buffer=tempo(ac,buffer,rate)
  player.connect(volume)
  player.onended=()=>{
   if(n!==serial)return
   if(i+1===script.length){done();return}
   player=null;next(i+1)
  }
  const offset=auto&&walk&&i===0&&walk.offset<buffer.duration?walk.offset/rate:0
  started=ac.currentTime-offset;player.start(0,offset)
  measure.firstSound(player.buffer)
  actor.cue(emotional)
  motion(['think','focus','gentle'].includes(emotional)?2:1);status('讲解中')
 }
 await next(0)
}
function scroll(){const h=$('history');h.scrollTop=h.scrollHeight}
function message(text,card){
 if(roam?.active&&card)roam.reply(text)
 const h=$('history'),row=add(h,'div','turn'+(card?'':' mine'))
 history.push({role:card?'assistant':'user',content:text,local:!!card?.local})
 if(card){const im=add(row,'img');im.src='xiaohua.png';im.alt='小华'}
 const body=add(row,'div')
 add(body,'div','bubble',text)
 if(card){
  current=card
  const point=pointOf(card.id)
  const sc=points[point]
  if(!card.local){
   if(card.url)lastTopic=card
   if(point)placeId=point
   if(card.url){visited.add(card.id);if(point)visited.add(point)}
   document.querySelectorAll('.place').forEach(b=>b.classList.toggle('active',b.dataset.scene===card.scene))
   campus(sc,point)
  }
  if(sc){
   const photo=btn(body,'',()=>showScene(sc),'photo')
   const im=imageFor(photo,sc);im.onload=scroll
   add(photo,'span','',sc.caption+'  ↗')
  }
  const meta=add(body,'div','meta')
  if(card.id!=='itinerary'){
   const replay=btn(meta,'',()=>{reset();speak(card)})
   label(replay,'volume','听讲解')
  }
  const sources=new Map((card.sources||[card]).filter(c=>c.url).map(c=>[c.url,c.title]))
  for(const [url,title] of sources)link(meta,title,url)
  if(sc?.panorama)btn(meta,'360° 全景',()=>panorama.show(point))
  if(sc&&point!=='i_subjects')btn(meta,'3D 带路',()=>openRoam(sc.campus,point))
  if(card.generated)add(meta,'span','','本地 AI 讲解')
  if(card.retrieval==='revisit')add(meta,'span','','补充讲解')
  if(card.suggestions?.length)ideas(card.suggestions)
 }
 scroll()
}
function ideas(list){
 $('ideas').replaceChildren()
 for(const q of list)btn($('ideas'),q,()=>ask(q))
}
function reset(){
 unlock();$('ended').hidden=true;pauseMic();holdTrip();cancel()
}
function askById(id,walking=false){
 const entry=info.catalog.find(e=>e.id===id)
 if(entry)ask(entry.q,id,walking)
}
async function ask(q,id,walking=false,voice=false){
 q=q.trim();if(!q)return
 if(!walking)reset()
 else cancel()
 const n=serial
 if(voice||walking)measure.attach()
 else if(!id)measure.ongoing=null
 const prev=history.filter(i=>!i.local).slice(-10)
 if(!walking){
  message(q)
  if(!id&&(roam?.active?roam.handle(q):command(q)))return
 }
 const tone=id?'':feeling(q)
 if(!id&&lastTopic&&/^(我|刚才|我刚才|刚刚|刚刚我|有点|不好意思|能)?(没听懂|听不懂)/.test(q)){
  q='换个说法'
 }
 if(respondToFeeling(q,tone))return
 status('思考中');motion(2)
 const wait=add($('history'),'div','wait','小华正在查阅校园资料')
 for(let j=0;j<3;j++)add(wait,'i')
 scroll()
 try{
  const card=await request('/api/chat',{text:q,history:prev,id,voice})
  if(n!==serial)return
  if(tone)card.tone=tone
  wait.remove()
  if(!walking||!walk.offset||current.id!==id)message(card.text,card)
  else{current=card;placeId=pointOf(id)||placeId;campus(points[pointOf(id)],pointOf(id))}
  speak(card)
 }catch{
  if(n===serial){wait.remove();holdTrip();done();toast('连接失败，请确认启动窗口仍在运行')}
 }
}
function open(title){
 dialog.className=''
 $('title').textContent=title
 $('content').replaceChildren()
 dialog.showModal();dialog.scrollTop=0;return $('content')
}
let scenic=false
function flip(on){
 video.classList.toggle('show-scene',on)
 $('campus').hidden=!on||panorama.active
 $('where').hidden=!on
 $('scene').textContent=on?'看学姐':'看实景'
}
function campus(sc,point){
 if(roam?.active)return
 if(panorama.active){
  if(sc?.panorama){panorama.show(point);return}
  if(!sc)return
  panorama.close()
 }
 const im=$('campus')
 im.onload=im.onerror=null
 $('scene').hidden=true;flip(false)
 if(!sc){im.removeAttribute('src');return}
 im.onload=()=>{if(im.src!==sc.image||panorama.active)return;$('where').textContent=sc.caption;$('scene').hidden=false;flip(auto||scenic)}
 im.onerror=()=>{$('scene').hidden=true;flip(false)}
 im.src=sc.image
}
$('scene').onclick=()=>{scenic=!video.classList.contains('show-scene');flip(scenic)}
function showScene(sc){
 const p=open(sc.caption),im=add(p,'img')
 im.src=sc.image;im.alt=sc.caption
 link(p,'图片来源 · '+sc.credit,sc.url)
}
function selectOption(p,title,options,selected,action){
 const row=add(p,'label','switch',title)
 const el=add(row,'select')
 for(const [key,name] of options){const opt=add(el,'option','',name);opt.value=key;opt.selected=key===selected}
 el.onchange=()=>action(el.value)
}
function settings(){
 const p=open('通话设置')
 selectOption(p,'讲解语速',[.85,1,1.15,1.3].map(x=>[x,x+' ×']),speed,v=>{speed=+v;toast('下次播报生效')})
 selectOption(p,'画面字幕',[[true,'显示'],[false,'隐藏']],subs,v=>{subs=v==='true';$('caption').textContent=''})
 selectOption(p,'语音模式',[[false,'单次提问'],[true,'连续对话']],continuous,v=>{continuous=v==='true';if(!continuous&&stream)closeMic()})
 add(p,'p','','连续对话可直接说话打断小华，停顿半秒后发送。点击麦克风退出，按 Esc 打断。外放回声较强时建议使用耳机。')
 add(p,'p','',actor.mode+(actor.renderer?' · '+actor.fps+' FPS':'')+'。'+(info.local.model?'本机模型 '+info.local.model+'。':'')+(info.local.semantic?'BGE 语义检索已启用。':'')+'语音和问答在本机处理，关闭服务后丢弃会话。')
 add(p,'p','','当前已缓存 '+info.photos.length+' 张学校公开照片，未缓存的实景需联网查看。三维全景为示意。小华为虚构的 AI 形象，本项目为非官方课程作品。')
 add(p,'p','','录音方式为'+(micNode?.port?' AudioWorklet':micNode?'兼容模式':'未开启')+'。已开启时可说“继续导览”“下一站”“开始寻宝”。')
 for(const sc of Object.values(points))link(add(p,'p'),sc.caption+' · '+sc.credit,sc.url)
}
function catalog(){
 const p=open('导览手册')
 for(const s of ['intro',...Object.keys(sceneNames)]){
  add(p,'h3','',sceneNames[s]||'走进华工')
  for(const e of info.catalog.filter(v=>v.scene===s)){
   const b=btn(p,e.q,()=>{dialog.close();askById(e.id)},'item')
   b.insertAdjacentHTML('beforeend',icon('right'))
  }
 }
}
function stop(){
 if(roam?.active){roam.pause();return}
 const active=player||auto||!['在线','聆听中'].includes(stage)
 holdTrip();cancel()
 if(active)resumeMic()
 else{closeMic();$('ended').hidden=false}
}
function save(){
 const log=history.map(i=>(i.role==='assistant'?'小华':'我')+'：'+i.content).join('\n\n')
 download('遇见华工-对话记录.txt','\ufeff'+log)
}
function clearChat(){
 const p=open('清空本次对话？')
 add(p,'p','','清空后将无法恢复。你也可以先保存对话记录。')
 btn(p,'确认清空',()=>{
  closeMic();reset();walk=null;tripBar();practice.quit();panorama.close()
  history=[];visited.clear();lastTopic=null;placeId='wushan';scenic=false;measure.entries=[];measure.ongoing=null
  $('history').replaceChildren();welcome();dialog.close()
 },'item')
}
function welcome(){message(info.hello.text,info.hello);if(subs)$('caption').textContent='你好呀，我是华工的虚拟导游小华。'}


function expand(){
 const large=video.classList.toggle('large')
 label($('expand'),large?'shrink':'expand')
 $('expand').title=large?'恢复画面':'放大画面';$('expand').setAttribute('aria-label',$('expand').title)
}
let roam=null
async function openRoam(site,photo,depart=false){
 if(roam?.active)return
 $('roam').disabled=true
 try{
  if(!roam)roam=(await import('./walk/tour.js')).controller()
  await roam.open(site,photo,depart)
 }catch(e){
  console.error(e)
  if(roam?.active)roam.close()
  toast('三维场景未能启动，请使用开启硬件加速的浏览器。仍可使用校园地图和全景。')
 }finally{$('roam').disabled=false}
}
async function boot(){
 ;[points,info]=await Promise.all([request('/landmarks.json'),request('/api/start')])
 for(const id of info.photos)if(points[id])points[id].image=new URL('/photos/'+id+'.jpg',location.href).href
 scenes=Object.fromEntries(Object.keys(sceneNames).map(id=>[id,points[id]]))
 for(const [id,sc] of Object.entries(scenes)){
  const b=btn($('places'),'',()=>askById(id),'place')
  b.dataset.scene=id
  imageFor(b,sc)
  b.insertAdjacentHTML('beforeend',icon('arrow'));add(b,'span','',sceneNames[id])
 }
 welcome()
 setupExplore()
 $('roam').onclick=()=>openRoam(points[placeId]?.campus||'wushan')
 const initial=new URLSearchParams(location.search).get('walk')
 if(Object.hasOwn(sceneNames,initial)||initial==='highlights')openRoam(initial)
 $('sound').onclick=()=>{
  sound=!sound;unlock();label($('sound'),sound?'volume':'mute')
  $('sound').title=sound?'关闭声音':'开启声音';$('sound').setAttribute('aria-label',$('sound').title)
  toast(sound?'已开启声音':'已静音')
 }
 $('change').onclick=()=>ideas(info.catalog.filter(c=>!$('ideas').textContent.includes(c.q)).sort(()=>Math.random()-.5).slice(0,3).map(e=>e.q))
 $('catalog').onclick=catalog;$('settings').onclick=settings;$('close').onclick=()=>dialog.close()
 $('clear').onclick=clearChat;$('export').onclick=save;$('expand').onclick=expand
 $('mic').onclick=microphone;$('interrupt').onclick=stop
 $('ended').querySelector('button').onclick=()=>{reset();speak(info.hello)}
 document.querySelector('form').onsubmit=e=>{e.preventDefault();const q=$('question').value;$('question').value='';ask(q)}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open){if(roam?.active)roam.escape();else if(video.classList.contains('large'))expand();else if(player||auto||!['在线','聆听中'].includes(stage))stop();else if(panorama.active)panorama.close();else if(stream)closeMic()}})
 window.addEventListener('pagehide',closeMic)
 let resizeTimer
 window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(scroll,90)})
 status('在线')
}
boot().catch(err=>{console.error(err);toast('请通过 Start.bat 启动本地服务并刷新页面')})






async function engineStatus(){
 if(!info)return setTimeout(engineStatus,500)
 try{
  const s=await request('/api/state')
  info.local=s
  $('engine').textContent=s.model?'本地 AI':s.loading||!s.ready?'模型加载中':s.semantic?'本地检索':'本地导览'
  $('engine').title=[s.model,s.semantic?'BGE 中文检索':'',actor.mode].filter(Boolean).join(' · ')
  if(!s.ready||actor.mode==='正在载入')setTimeout(engineStatus,1400)
 }catch{$('engine').textContent='服务未连接'}
}
engineStatus()




