const recordingsInfo={subah:'subah.mp3',massPT:'mass PT.mp3'};
const toneNames={custom_mp3:'Recording',electric_bell:'Electric bell',marching_drum:'Marching drum',assembly_gong:'Assembly gong',period_chime:'Period chime',brass_ghanta:'Brass ghanta',none:'Announcement'};
const style=`
.school-bell{font:16px/1.55 system-ui,sans-serif;color:#173646;background:#f7fbfa;padding:20px;border:1px solid #c6ded9;border-radius:14px}
.school-bell h2,.school-bell h3{margin:0 0 .45rem}
.school-bell .bell-controls{display:flex;align-items:end;flex-wrap:wrap;gap:10px;margin:12px 0}
.school-bell label{display:grid;gap:4px;font-weight:650}
.school-bell button,.school-bell select,.school-bell input{font:inherit;max-width:100%}
.school-bell button,.school-bell select{padding:8px 12px;border:1px solid #b5d6d1;border-radius:8px;background:#fff;color:#163f43}
.school-bell button:disabled,.school-bell select:disabled{opacity:.55}
.school-bell a.bell-download,.school-bell button[data-arm]{background:#145d50;color:white;font-weight:750}
.school-bell a.bell-download{display:inline-block;padding:9px 14px;border-radius:8px;text-decoration:none}
.school-bell [role=status]{font-weight:700;min-height:1.5em}
.school-bell .bell-time{font-size:clamp(1.3rem,4vw,2.3rem);font-weight:800;font-variant-numeric:tabular-nums}
.school-bell .bell-table{overflow:auto;max-height:55vh}
.school-bell table{width:100%;border-collapse:collapse;min-width:480px;background:white}
.school-bell th,.school-bell td{padding:8px;text-align:left;border-bottom:1px solid #d8e8e5;vertical-align:top}
.school-bell th{position:sticky;top:0;background:#145d50;color:white}
.school-bell th:first-child,.school-bell td:first-child{white-space:nowrap}
.school-bell tr[data-pb2=true]{background:#fff5dd}
.school-bell small{display:block}
`;

const localDay=now=>[now.getFullYear(),now.getMonth(),now.getDate()].join('-');
const timeText=now=>new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now);
const bellTime=(now,time)=>{
 const [hours,minutes]=time.split(':').map(Number);
 return new Date(now.getFullYear(),now.getMonth(),now.getDate(),hours,minutes).getTime();
};

export function dueBells(schedule,now,started,withPB2,played){
 return schedule.flatMap((event,id)=>{
  const stamp=bellTime(now,event.time);
  return (!event.pb2||withPB2)&&!played.has(id)&&stamp>=started&&now-stamp>=0&&now-stamp<15000?[id]:[];
 });
}

function audioFileURL(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
  reader.readAsDataURL(file);
 });
}

export function offlineBellHTML(source,schedule,announcements,recordings){
 const data=JSON.stringify({schedule,announcements,recordings}).replaceAll('<','\\u003c');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>School Bell System · Offline</title><main id="school-bell"></main><script type="module">\n'+source.replaceAll('</script','<\\/script')+'\nrenderSchoolBell(document.getElementById("school-bell"),{...'+data+',offline:true});\n</script></html>';
}

export function renderSchoolBell(host,{schedule,announcements,recordings={},offline=false}){
 const root=document.createElement('section');
 root.className='school-bell';
 const make=(tag,text,where=root)=>{
  const element=document.createElement(tag);
  if(text)element.textContent=text;
  where.append(element);
  return element;
 };
 const css=make('style',style);
 const audio=new Audio();
 audio.preload='auto';
 const nodes=new Set(),played=new Set(),queue=[];
 const loaded={...recordings};
 let audioContext,controller,wakeLock,releaseLock,starting=false,exporting=false;
 let day='',started=0,withPB2=false,draining=false;
 make('h2','School Bell System'+(offline?' · Offline':''));
 if(!offline){
  const ready=make('a','Download offline Chromebook copy');
  ready.className='bell-download';
  ready.href='School-Bell-System-Offline.html';
  ready.download='School-Bell-System-Offline.html';
 }
 const clock=make('div');clock.className='bell-time';
 const system=make('small');
 make('p','Automatic bells use this device’s system date, time and time zone. Keep Chrome open and the Chromebook awake while connected to the announcement system.');
 const modeControls=make('div');modeControls.className='bell-controls';
 const label=make('label','Bell mode',modeControls),mode=make('select','',label);
 for(const [value,text] of [['regular','Regular bells'],['pb2','Regular bells + PB-2 bells']]){
  const option=make('option',text,mode);option.value=value;
 }
 const start=make('button','Enable automatic bells for today',modeControls);
 const stop=make('button','Stop bells',modeControls);
 const test=make('button','Test speaker',modeControls);
 start.dataset.arm='true';
 for(const button of [start,stop,test])button.type='button';
 const status=make('p','Automatic bells are off.');status.setAttribute('role','status');
 const next=make('p');
 const fileInputs=[];
 const fileControls=make('div');fileControls.className='bell-controls';fileControls.hidden=offline;
 if(!offline){
  for(const [key,name] of Object.entries(recordingsInfo)){
   const field=make('label',name,fileControls),input=make('input','',field);
   input.type='file';input.accept='.mp3,audio/mpeg';
   fileInputs.push(input);
   input.onchange=async()=>{
    if(!input.files[0])return;
    try{
     loaded[key]=await audioFileURL(input.files[0]);
     status.textContent=name+' is ready.';
    }catch(error){status.textContent=error.message;}
    refreshControls();
   };
  }
  const download=make('button','Download copy with selected recordings',fileControls);
  download.type='button';
  fileInputs.push(download);
  download.onclick=async()=>{
   if(exporting||controller)return;
   if(Object.keys(recordingsInfo).some(key=>!loaded[key])){
    status.textContent='Choose both MP3 files before exporting the complete offline copy.';
    return;
   }
   exporting=true;refreshControls();
   try{
    const response=await fetch(import.meta.url);
    if(!response.ok)throw Error('Could not prepare the offline copy. Try again.');
    const source=await response.text();
    const url=URL.createObjectURL(new Blob([offlineBellHTML(source,schedule,announcements,loaded)],{type:'text/html'}));
    const link=document.createElement('a');
    link.href=url;link.download='School-Bell-System-Offline.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    status.textContent='Offline copy prepared with both recordings and spoken announcements.';
   }catch(error){status.textContent=error.message;}
   finally{exporting=false;refreshControls();}
  };
 }
 const scheduleHeading=make('h3');
 const tableBox=make('div');tableBox.className='bell-table';
 const table=make('table','',tableBox),thead=make('thead','',table),head=make('tr','',thead),tbody=make('tbody','',table);
 for(const title of ['Time','Sound','Announcement'])make('th',title,head).scope='col';
 host.append(root);

 function drawSchedule(){
  const rows=schedule.filter(event=>mode.value==='pb2'||!event.pb2);
  scheduleHeading.textContent='Schedule · '+rows.length+' events';
  tbody.replaceChildren();
  for(const event of rows){
   const row=make('tr','',tbody);row.dataset.pb2=String(event.pb2);
   make('td',event.time,row);
   const sound=make('td',event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone],row);
   if(event.pb2)make('small','PB-2',sound);
   make('td',event.announcement||'—',row);
  }
  updateClock();
 }
 function refreshControls(){
  start.disabled=!!controller||starting||exporting;
  stop.disabled=!controller&&!starting;
  mode.disabled=!!controller||starting;
  test.disabled=!!controller||starting||exporting;
  for(const input of fileInputs)input.disabled=!!controller||starting||exporting;
 }
 function sleep(ms,signal){
  return new Promise(resolve=>{
   if(signal.aborted){resolve();return;}
   const finish=()=>{clearTimeout(timer);signal.removeEventListener('abort',finish);resolve();};
   const timer=setTimeout(finish,ms);
   signal.addEventListener('abort',finish,{once:true});
  });
 }
 async function openAudio(){
  audioContext||=new AudioContext();
  await audioContext.resume();
  if(audioContext.state!=='running')throw Error('Chrome did not enable speaker playback. Try Test speaker.');
 }
 function tone(frequency,seconds,type='sine',volume=.12){
  const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),at=audioContext.currentTime;
  oscillator.type=type;oscillator.frequency.value=frequency;
  gain.gain.setValueAtTime(.001,at);
  gain.gain.exponentialRampToValueAtTime(volume,at+.018);
  gain.gain.exponentialRampToValueAtTime(.001,at+seconds);
  oscillator.connect(gain).connect(audioContext.destination);
  nodes.add(oscillator);
  oscillator.onended=()=>{nodes.delete(oscillator);oscillator.disconnect();gain.disconnect();};
  oscillator.start(at);oscillator.stop(at+seconds);
 }
 async function playTone(event,signal){
  const toneType=event.bellTone;
  if(toneType==='none')return;
  const settings={
   electric_bell:[780,.23,'square',.055,280],
   marching_drum:[92,.16,'triangle',.17,350],
   assembly_gong:[262,1.15,'sine',.2,1250],
   brass_ghanta:[390,1.1,'triangle',.14,1200],
   period_chime:[660,.32,'sine',.16,450]
  }[toneType];
  if(!settings)return;
  const [freq,length,type,volume,interval]=settings;
  const long=event.bellCount.startsWith('long_');
  const count=long?Math.ceil(Number(event.bellCount.slice(5))*1000/interval):Number(event.bellCount);
  const until=performance.now()+(long?Number(event.bellCount.slice(5))*1000:count*interval);
  for(let i=0;i<count&&!signal.aborted;i++){
   const remaining=until-performance.now();
   if(remaining<=0)break;
   tone(toneType==='marching_drum'&&i%4===0?70:freq,Math.max(.02,Math.min(length,remaining/1000)),type,volume);
   await sleep(Math.min(interval,remaining),signal);
  }
 }
 function playClip(url,limit,signal){
  return new Promise((resolve,reject)=>{
   if(signal.aborted){resolve();return;}
   const finish=error=>{
    clearTimeout(timer);
    audio.onended=audio.onerror=null;
    signal.removeEventListener('abort',cancel);
    audio.pause();
    if(error)reject(error);else resolve();
   };
   const cancel=()=>finish();
   const timer=setTimeout(cancel,limit);
   audio.onended=cancel;
   audio.onerror=()=>finish(Error('An audio clip could not be played.'));
   signal.addEventListener('abort',cancel,{once:true});
   audio.src=url;
   audio.play().catch(()=>{if(!signal.aborted)finish(Error('Chrome blocked the audio. Stop and enable bells again from the page.'));});
  });
 }
 async function drain(signal){
  if(draining)return;
  draining=true;
  try{
   while(queue.length&&!signal.aborted){
    const id=queue.shift(),event=schedule[id];
    status.textContent='Playing '+event.time+' · '+(event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone]);
    try{
     if(event.recording)await playClip(loaded[event.recording],Number(event.bellCount.slice(5))*1000,signal);
     else await playTone(event,signal);
     if(announcements[id]&&!signal.aborted)await playClip(announcements[id],90000,signal);
     if(!signal.aborted)status.textContent='Automatic bells enabled · last event '+event.time+'.';
    }catch(error){if(!signal.aborted)status.textContent=error.message;}
   }
  }finally{draining=false;}
 }
 function updateClock(){
  const now=new Date();
  clock.textContent=timeText(now);
  system.textContent=now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+Intl.DateTimeFormat().resolvedOptions().timeZone;
  if(controller&&day!==localDay(now)){stopAll('The day ended. Enable today’s bells when ready.');}
  if(controller){
   const due=dueBells(schedule,now,started,withPB2,played);
   for(const id of due){played.add(id);queue.push(id);}
   if(queue.length)void drain(controller.signal);
  }
  const upcoming=schedule.find(event=>(mode.value==='pb2'||!event.pb2)&&bellTime(now,event.time)>now);
  next.textContent=upcoming?'Next scheduled time today · '+upcoming.time:'No more scheduled times today.';
 }
 function stopAll(message='Automatic bells are off.'){
  starting=false;
  controller?.abort();controller=null;
  queue.length=0;
  audio.pause();
  for(const node of nodes){try{node.stop();}catch{}}
  releaseLock?.();releaseLock=null;
  if(wakeLock){void wakeLock.release().catch(()=>{});wakeLock=null;}
  status.textContent=message;
  refreshControls();
 }
 async function arm(){
  if(controller||starting||draining)return;
  const missing=Object.entries(recordingsInfo).find(([key])=>!loaded[key]);
  if(missing){status.textContent='Choose '+missing[1]+' before enabling automatic bells.';return;}
  starting=true;refreshControls();
  try{
   await openAudio();
   if(!starting||!root.isConnected)return;
   if(navigator.locks?.request){
    const available=await new Promise((resolve,reject)=>{
     navigator.locks.request('vidyalaya-school-bell',{ifAvailable:true},lock=>{
      if(!lock){resolve(false);return;}
      return new Promise(release=>{releaseLock=release;resolve(true);});
     }).catch(reject);
    });
    if(!available)throw Error('The bell is already enabled in another tab on this Chromebook.');
   }
   if(!starting||!root.isConnected){releaseLock?.();releaseLock=null;return;}
   controller=new AbortController();
   played.clear();day=localDay(new Date());started=Date.now();withPB2=mode.value==='pb2';
   status.textContent='Automatic bells enabled for today.';
   const armed=controller;
   navigator.wakeLock?.request('screen').then(lock=>{
    if(controller===armed)wakeLock=lock;
    else void lock.release().catch(()=>{});
   }).catch(()=>{});
   updateClock();
  }catch(error){stopAll(error.message);}
  finally{starting=false;refreshControls();}
 }
 start.onclick=arm;
 stop.onclick=()=>stopAll();
 test.onclick=async()=>{
  try{await openAudio();tone(660,.55);status.textContent='Speaker test played.';}
  catch(error){status.textContent=error.message;}
 };
 mode.onchange=drawSchedule;
 drawSchedule();
 refreshControls();
 const timer=setInterval(updateClock,500);
 return ()=>{
  clearInterval(timer);
  stopAll();
  if(audioContext)void audioContext.close().catch(()=>{});
  css.remove();root.remove();
 };
}
