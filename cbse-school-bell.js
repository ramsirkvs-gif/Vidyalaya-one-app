const recordingsInfo={subah:'subah.mp3',massPT:'mass PT.mp3'};
const toneNames={custom_mp3:'Recording',electric_bell:'Electric bell',marching_drum:'Marching drum',assembly_gong:'Assembly gong',period_chime:'Period ghanta',brass_ghanta:'Brass ghanta',none:'Announcement'};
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

// Recover short timer delays without replaying a long backlog after sleep.
const catchUpWindowMs=120000;

export function dueBells(schedule,now,started,withPB2,played){
 return schedule.flatMap((event,id)=>{
  const stamp=bellTime(now,event.time);
  return (!event.pb2||withPB2)&&!played.has(id)&&stamp>=started&&now-stamp>=0&&now-stamp<catchUpWindowMs?[id]:[];
 });
}

export function chooseBellVoices(voices,localOnly=false){
 const available=localOnly?voices.filter(voice=>voice.localService):voices;
 const lang=voice=>voice.lang.replaceAll('_','-').toLowerCase();
 const name=voice=>voice.name.toLowerCase();
 return {
  english:available.find(voice=>lang(voice)==='en-in'&&/neerja|heera|priya|female/.test(name(voice)))||
   available.find(voice=>lang(voice)==='en-in')||
   available.find(voice=>lang(voice).startsWith('en')&&name(voice).includes('india')),
  hindi:available.find(voice=>lang(voice)==='hi-in')||
   available.find(voice=>name(voice).includes('hindi'))||
   available.find(voice=>lang(voice).startsWith('hi'))
 };
}

function makePeriodGhanta(context){
 const duration=1.7,rate=context.sampleRate,buffer=context.createBuffer(1,Math.ceil(rate*duration),rate);
 const samples=buffer.getChannelData(0);
 const partials=[
  [190,.25,.60,0], [378,.46,.48,.2], [381,.16,.55,1.6], [449,.24,.43,.9],
  [565,.13,.36,1.4], [755,.21,.27,.5], [1013,.12,.21,2.1], [1480,.10,.15,.4], [1907,.07,.09,1.1]
 ];
 let peak=0,noise=0,seed=73;
 for(let i=0;i<samples.length;i++){
  const time=i/rate;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const nextNoise=seed/2147483648-1;
  let value=(nextNoise-noise)*.22*Math.exp(-time/.014);
  noise=nextNoise;
  for(const [frequency,level,decay,phase] of partials){
   value+=level*Math.exp(-time/decay)*Math.sin(2*Math.PI*frequency*time+phase);
  }
  const fade=Math.min(1,time/.004,(duration-time)/.18);
  samples[i]=value*fade;
  peak=Math.max(peak,Math.abs(samples[i]));
 }
 if(peak)for(let i=0;i<samples.length;i++)samples[i]*=.68/peak;
 return buffer;
}

function makeMechanicalBell(context,type){
 const drum=type==='marching_drum';
 const rate=context.sampleRate;
 const duration=drum?1.92:.36;
 const loop=context.createBuffer(1,Math.round(rate*duration),rate);
 const samples=loop.getChannelData(0);
 const hits=drum?[
  [0,1],[.24,.37],[.48,.78],[.72,.43],[.96,.90],[1.20,.37],
  [1.44,.77],[1.56,.31],[1.68,.52],[1.80,.30]
 ]:[[0,1],[.089,.72],[.18,.92],[.272,.74]];
 let seed=713,previousNoise=0,peak=0;
 for(let i=0;i<samples.length;i++){
  const time=i/rate;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const noise=seed/2147483648-1,crack=noise-previousNoise;
  previousNoise=noise;
  let value=0;
  for(const [offset,level] of hits){
   // Wrap the tails across the loop boundary to preserve resonance.
   const age=(time-offset+duration)%duration;
   const attack=Math.min(1,age/.002);
   if(drum){
    const body=Math.sin(2*Math.PI*(76*age+1.4*(1-Math.exp(-age/.022))));
    const skin=Math.sin(2*Math.PI*143*age)+.45*Math.sin(2*Math.PI*223*age);
    value+=level*attack*(.91*body*Math.exp(-age/.09)+.26*skin*Math.exp(-age/.067)+.21*crack*Math.exp(-age/.039));
   }else{
    const metal=Math.sin(2*Math.PI*612*age)+.55*Math.sin(2*Math.PI*1151*age)+
     .27*Math.sin(2*Math.PI*1683*age)+.16*Math.sin(2*Math.PI*2419*age);
    value+=level*attack*(.69*metal*Math.exp(-age/.13)+.18*crack*Math.exp(-age/.012));
   }
  }
  samples[i]=value;
  peak=Math.max(peak,Math.abs(value));
 }
 if(peak)for(let i=0;i<samples.length;i++)samples[i]*=(drum ? .63 : .44)/peak;
 return loop;
}

function audioFileURL(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('Could not read '+file.name+'.'));
  reader.readAsDataURL(file);
 });
}

function bellRecordingStore(mode,operation){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('This browser cannot save recordings on this device.'));return;}
  const request=indexedDB.open('vidyalaya-school-bell',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('recordings');
  request.onerror=()=>reject(Error('Could not open the saved recordings.'));
  request.onblocked=()=>reject(Error('Close other School Bell System tabs and try again.'));
  request.onsuccess=()=>{
   const db=request.result,transaction=db.transaction('recordings',mode);
   const result=operation(transaction.objectStore('recordings'));
   transaction.oncomplete=()=>{db.close();resolve(result.result);};
   transaction.onabort=()=>{db.close();reject(Error('The recording could not be saved or loaded on this device.'));};
  };
 });
}

async function readOperatorSchedule(){
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'school-bell-read'}),signal:AbortSignal.timeout(15000)
 });
 if(!response.ok)throw Error('The saved bell schedule is unavailable.');
 const result=await response.json();
 if(!result.ok)throw Error('The saved bell schedule is unavailable.');
 return result;
}

export function operatorBellHTML(source,schedule,announcements,recordings){
 const data=JSON.stringify({schedule,announcements,recordings}).replaceAll('<','\\u003c');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>School Bell System | Vidyalaya One</title><meta property="og:title" content="School Bell System | Vidyalaya One"><main id="school-bell"><p role="status">Loading the saved bell schedule…</p></main><script type="module">\n'+source.replaceAll('</script','<\\/script')+`
const host=document.getElementById('school-bell');
try {
 const savedSchedule=await readOperatorSchedule();
 host.replaceChildren();
 renderSchoolBell(host,{...${data},offline:true,operator:true,savedSchedule,scheduleRequest:readOperatorSchedule});
} catch {
 host.firstElementChild.textContent='The saved bell schedule could not load. Check your connection and retry.';
 const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>location.reload();host.append(retry);
}
</script></html>`;
}

export function offlineBellHTML(source,schedule,announcements,recordings,savedSchedule=null){
 const data=JSON.stringify({schedule,announcements,recordings}).replaceAll('<','\\u003c');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>School Bell System · Offline</title><main id="school-bell"></main><script type="module">\n'+source.replaceAll('</script','<\\/script')+'\nrenderSchoolBell(document.getElementById("school-bell"),{...'+data+',offline:true,recordingOverrides:/* saved-bell-recordings */{},savedSchedule:/* saved-bell-times */'+JSON.stringify(savedSchedule)+'});\n</script></html>';
}

export function renderSchoolBell(host,{schedule,announcements,recordings={},recordingOverrides={},offline=false,operator=false,savedSchedule,scheduleRequest}){
 const root=document.createElement('section');
 root.className='school-bell';
 const make=(tag,text,where=root)=>{
  const element=document.createElement(tag);
  if(text)element.textContent=text;
  where.append(element);
  return element;
 };
 const css=make('style',style);
 const nodes=new Set(),played=new Set(),queue=[];
 const loaded={...recordings,...recordingOverrides};
 const mechanicalBells=new Map();
 let audioContext,periodGhanta,controller,manual,wakeLock,releaseLock,starting=false,exporting=false,savingTimes=false,loadingRecordings=!offline;
 let day='',started=0,draining=false;
 let saved=savedSchedule||{revision:0,times:{}};
 const pendingTimes=new Map();
 const setStatus=message=>{status.textContent=message;};
 const currentSchedule=()=>schedule.map((event,id)=>({...event,id,time:saved.times?.[mode.value]?.[id]||event.time}))
  .filter(event=>mode.value==='pb2'||!event.pb2).sort((a,b)=>a.time.localeCompare(b.time)||a.id-b.id);
 make('h2','School Bell System'+(offline&&!operator?' · Offline':''));
 const clock=make('div');clock.className='bell-time';
 const system=make('small');
 make('p','Automatic bells use this device’s system date, time and time zone. Keep Chrome open and the Chromebook awake while connected to the announcement system.');
 const modeControls=make('div');modeControls.className='bell-controls';
 const label=make('label','Bell mode',modeControls),mode=make('select','',label);
 for(const [value,text] of [['regular','Regular bells'],['pb2','Regular bells + PB-2 bells']]){
  const option=make('option',text,mode);option.value=value;
 }
 const voiceLabel=make('label','Announcement voice',modeControls),voiceMode=make('select','',voiceLabel);
 for(const [value,text] of [['recorded','Female PA announcements (offline)'],['browser','Device voices if available']]){
  make('option',text,voiceMode).value=value;
 }
 voiceMode.value='recorded';
 const voiceInfo=make('small');
 const speech=globalThis.speechSynthesis;
 function showVoices(){
  const voices=chooseBellVoices(speech?.getVoices()||[],offline);
  voiceInfo.textContent=voiceMode.value==='recorded'?'Uses the included female Hindi and Indian English announcements, including offline.':
   'English: '+(voices.english?.name||'bundled audio fallback')+' · Hindi: '+(voices.hindi?.name||'bundled audio fallback');
 }
 voiceMode.onchange=showVoices;
 speech?.addEventListener('voiceschanged',showVoices);
 showVoices();
 const start=make('button',offline?'Resume automatic bells':'Start automatic bells',modeControls);
 const unlock=make('button','Allow sound in Chrome',modeControls);
 unlock.hidden=true;
 const stop=make('button','Stop bells',modeControls);
 const test=make('button','Test speaker',modeControls);
 start.dataset.arm='true';
 for(const button of [start,stop,test,unlock])button.type='button';
 const status=make('p',offline?'Starting automatic bells…':'Automatic bells are off.');status.setAttribute('role','status');
 const scheduleActions=make('div');scheduleActions.className='bell-controls';
 const saveTimes=offline?null:make('button','Save ring times',scheduleActions);
 const discard=offline?null:make('button','Discard time edits',scheduleActions);
 const ready=offline&&!operator?null:make('button','Download updated Chromebook copy',scheduleActions);
 if(ready){
  const setup=make('section');
  root.insertBefore(setup,clock);
  make('h3','Chromebook setup',setup);
  if(!operator){
   const links=make('p','',setup);
   make('a','Open or share the Chromebook bell page',links).href='school-bell.html';
  }
  ready.dataset.arm='true';
  setup.append(ready);
  const steps=make('ol','',setup);
  make('li','Download the file on the Chromebook and open it from Downloads in Chrome.',steps);
  make('li','Connect the school speakers and click Test speaker.',steps);
  make('li','Choose the bell mode and keep the Chromebook awake. Automatic bells start on opening. If Chrome asks to allow sound, click the button shown.',steps);
  make('p',operator?'The download includes both modes, the latest saved ring times and the bundled audio.':'Both modes and all audio are included. Save any ring-time edits here first, then download a fresh copy.',setup);
 }
 for(const control of [saveTimes,discard,ready].filter(Boolean))control.type='button';
 if(saveTimes)saveTimes.onclick=async()=>{
  if(saveTimes.disabled)return;
  const selectedMode=mode.value,times={...saved.times?.[selectedMode]};
  for(const [id,time] of pendingTimes)times[id]=time;
  savingTimes=true;refreshControls();
  try{
   saved=await scheduleRequest({operation:'save',mode:selectedMode,times,expectedRevision:saved.revision});
   pendingTimes.clear();
   root.dataset.portalDirty='false';
   drawSchedule();
   setStatus('Ring times saved. Download a fresh copy on each Chromebook.');
  }catch(error){setStatus(error.message);}
  finally{savingTimes=false;refreshControls();}
 };
 if(discard)discard.onclick=()=>{
  pendingTimes.clear();root.dataset.portalDirty='false';
  drawSchedule();refreshControls();setStatus('Unsaved time edits discarded.');
 };
 if(ready)ready.onclick=async()=>{
  if(ready.disabled)return;
  exporting=true;refreshControls();
  try{
   const [response,current]=await Promise.all([
    fetch('School-Bell-System-Offline.html',{cache:'no-cache'}),
    scheduleRequest({operation:'read'})
   ]);
   if(!response.ok)throw Error('Could not download the offline bell file. Try again.');
   let template=await response.text();
   for(const [marker,value] of [['/* saved-bell-times */null',current],['/* saved-bell-recordings */{}',loaded]]){
    const index=template.lastIndexOf(marker);
    if(index<0)throw Error('The offline copy is updating. Reload and try again.');
    const safe=JSON.stringify(value).replaceAll('<','\\u003c');
    template=template.slice(0,index)+safe+template.slice(index+marker.length);
   }
   downloadHTML(template);
   saved=current;drawSchedule();
   setStatus('Downloaded both modes with the saved ring times and recordings.');
  }catch(error){setStatus(error.message);}
  finally{exporting=false;refreshControls();}
 };
 function downloadHTML(html){
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'})),link=document.createElement('a');
  link.href=url;link.download='School-Bell-System-Offline.html';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
 const next=make('p');
 const fileInputs=[];
 let restoreVoice;
 if(!offline){
  const recordingsPanel=make('details');
  make('summary','Optional · replace the included MP3s',recordingsPanel);
  const fileControls=make('div','',recordingsPanel);fileControls.className='bell-controls';
  const savedLabels=new Map();
  make('p','Uploaded MP3s are saved in this Chrome profile on this device.',fileControls);
  for(const [key,name] of Object.entries(recordingsInfo)){
   const field=make('label',name,fileControls),input=make('input','',field);
   const savedLabel=make('small','Checking saved recording…',field);
   savedLabels.set(key,savedLabel);
   input.type='file';input.accept='.mp3,audio/mpeg';
   fileInputs.push(input);
   input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    loadingRecordings=true;refreshControls();
    try{
     const url=await audioFileURL(file);
     await bellRecordingStore('readwrite',store=>store.put({name:file.name,file},key));
     loaded[key]=url;
     savedLabel.textContent='Saved on this device · '+file.name;
     status.textContent=name+' saved. It will be ready the next time you open the bell system.';
     navigator.storage?.persist?.().catch(()=>{});
    }catch(error){status.textContent=error.message;}
    finally{
     input.value='';loadingRecordings=false;refreshControls();
    }
   };
  }
  const voicePanel=make('details');
  make('summary','Use your own announcement recordings',voicePanel);
  make('p','Upload a recording of the full announcement shown below. Saved recordings stay in this Chrome profile and are included when you download an offline copy.',voicePanel);
  const announcementPicker=make('select','',make('label','Announcement',voicePanel));
  announcementPicker.setAttribute('aria-label','Choose announcement');
  const announcementEvents=schedule.flatMap((event,id)=>event.announcement?[{...event,id}]:[]);
  for(const event of announcementEvents){
   const title=event.announcement.split('|')[0].trim();
   make('option',event.time+' · '+(event.pb2?'PB-2 · ':'')+title,announcementPicker).value=String(event.id);
  }
  const preview=make('p','',voicePanel);
  const voiceInput=make('input','',make('label','Upload announcement audio',voicePanel));
  voiceInput.type='file';voiceInput.accept='audio/*,.mp3,.wav,.m4a,.ogg,.webm';
  restoreVoice=make('button','Restore included recording',voicePanel);
  restoreVoice.type='button';
  const voiceStatus=make('small','',voicePanel);
  fileInputs.push(announcementPicker,voiceInput);
  const customNames=new Map();
  const voiceKey=id=>'announcement:'+id;
  function showSelectedAnnouncement(){
   const event=schedule[Number(announcementPicker.value)];
   const name=customNames.get(announcementPicker.value);
   preview.textContent=event.announcement;
   voiceStatus.textContent=name?'Saved on this device · '+name:'Using included recording.';
   restoreVoice.hidden=!name;
  }
  announcementPicker.onchange=showSelectedAnnouncement;
  showSelectedAnnouncement();
  voiceInput.onchange=async()=>{
   const file=voiceInput.files[0];
   if(!file)return;
   const id=announcementPicker.value,key=voiceKey(id);
   loadingRecordings=true;refreshControls();showSelectedAnnouncement();
   try{
    const url=await audioFileURL(file);
    prepareAudio();
    await decodeClip(url);
    await bellRecordingStore('readwrite',store=>store.put({name:file.name,file},key));
    loaded[key]=url;customNames.set(id,file.name);
    setStatus('Announcement saved. Download a fresh Chromebook copy to use it offline.');
   }catch(error){setStatus(error.message);}
   finally{
    voiceInput.value='';loadingRecordings=false;refreshControls();showSelectedAnnouncement();
   }
  };
  restoreVoice.onclick=async()=>{
   const id=announcementPicker.value,key=voiceKey(id);
   loadingRecordings=true;refreshControls();showSelectedAnnouncement();
   try{
    await bellRecordingStore('readwrite',store=>store.delete(key));
    delete loaded[key];customNames.delete(id);
    setStatus('Included announcement restored.');
   }catch(error){setStatus(error.message);}
   finally{loadingRecordings=false;refreshControls();showSelectedAnnouncement();}
  };
  const customReads=announcementEvents.map(async({id})=>{
   try{
    const key=voiceKey(id),entry=await bellRecordingStore('readonly',store=>store.get(key));
    if(entry?.file){loaded[key]=await audioFileURL(entry.file);customNames.set(String(id),entry.name);}
   }catch{}
  });
  Promise.all([...customReads,...Object.keys(recordingsInfo).map(async key=>{
   const label=savedLabels.get(key);
   try{
    const entry=await bellRecordingStore('readonly',store=>store.get(key));
    if(entry?.file){loaded[key]=await audioFileURL(entry.file);label.textContent='Saved on this device · '+entry.name;}
    else label.textContent='Choose an MP3 to save it on this device.';
   }catch{label.textContent='Saved recording unavailable in this browser.';}
  })]).finally(()=>{loadingRecordings=false;refreshControls();showSelectedAnnouncement();});
 }
 const scheduleHeading=make('h3'),timeInputs=[],ringButtons=[];
 const tableBox=make('div');tableBox.className='bell-table';
 const table=make('table','',tableBox),thead=make('thead','',table),head=make('tr','',thead),tbody=make('tbody','',table);
 for(const title of ['Time','Sound','Announcement','Manual ring'])make('th',title,head).scope='col';
 host.append(root);

 function drawSchedule(){
  const rows=currentSchedule();
  timeInputs.length=ringButtons.length=0;
  scheduleHeading.textContent='Schedule · '+rows.length+' events';
  tbody.replaceChildren();
  for(const event of rows){
   const row=make('tr','',tbody);row.dataset.pb2=String(event.pb2);
   const timeCell=make('td',offline?event.time:'',row);
   if(!offline){
    const time=make('input','',timeCell);
    time.type='time';time.required=true;time.value=event.time;
    time.setAttribute('aria-label','Ring time '+event.time+' · '+(event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone]));
    time.oninput=()=>{
     if(time.value===event.time)pendingTimes.delete(event.id);
     else pendingTimes.set(event.id,time.value);
     root.dataset.portalDirty=String(pendingTimes.size>0);
     refreshControls();
    };
    timeInputs.push(time);
   }
   const sound=make('td',event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone],row);
   if(event.bellTone==='period_chime')make('small',event.bellCount+(event.bellCount==='1'?' strike':' strikes'),sound);
   if(event.pb2)make('small','PB-2',sound);
   make('td',event.announcement||'—',row);
   const ring=make('button','Ring now',make('td','',row));
   ring.type='button';
   ring.setAttribute('aria-label','Ring now · '+event.time+' · '+(event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone]));
   ring.onclick=()=>ringManually(event);
   ringButtons.push(ring);
  }
  updateClock();
 }
 function refreshControls(){
  const busy=draining||!!manual||starting||exporting||savingTimes||loadingRecordings,dirty=pendingTimes.size>0;
  start.hidden=!!controller||starting;
  start.disabled=busy||dirty;
  unlock.hidden=!controller||audioContext?.state==='running';
  stop.disabled=!controller&&!manual&&!starting;
  mode.disabled=busy||dirty;
  test.disabled=busy;
  voiceMode.disabled=busy;
  if(saveTimes)saveTimes.disabled=busy||!dirty||[...pendingTimes.values()].some(time=>!time);
  if(discard)discard.disabled=busy||!dirty;
  if(ready)ready.disabled=busy||dirty;
  for(const input of fileInputs)input.disabled=busy||dirty;
  if(restoreVoice)restoreVoice.disabled=busy||dirty;
  for(const input of timeInputs)input.disabled=busy;
  for(const ring of ringButtons)ring.disabled=busy||dirty;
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
  prepareAudio();
  await audioContext.resume();
  if(audioContext.state!=='running')throw Error('Chrome did not enable speaker playback. Try Test speaker.');
 }
 function tone(frequency,seconds,type='sine',volume=.12,at=audioContext.currentTime){
  const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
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
  if(toneType==='period_chime'){
   if(signal.aborted)return;
   periodGhanta||=makePeriodGhanta(audioContext);
   const strikes=Number(event.bellCount),gap=periodGhanta.duration+.25,first=audioContext.currentTime+.03;
   for(let i=0;i<strikes;i++){
    const strike=audioContext.createBufferSource();
    strike.buffer=periodGhanta;
    strike.connect(audioContext.destination);
    nodes.add(strike);
    strike.onended=()=>{nodes.delete(strike);strike.disconnect();};
    strike.start(first+i*gap);
   }
   await sleep((.03+(strikes-1)*gap+periodGhanta.duration+.2)*1000,signal);
   return;
  }
  if(toneType==='electric_bell'||toneType==='marching_drum'){
   if(signal.aborted)return;
   if(!mechanicalBells.has(toneType))mechanicalBells.set(toneType,makeMechanicalBell(audioContext,toneType));
   const buffer=mechanicalBells.get(toneType),source=audioContext.createBufferSource(),gain=audioContext.createGain();
   const seconds=event.bellCount.startsWith('long_')?Number(event.bellCount.slice(5)):Number(event.bellCount)*buffer.duration;
   const start=audioContext.currentTime+.02,end=start+seconds;
   source.buffer=buffer;
   source.loop=true;
   source.connect(gain).connect(audioContext.destination);
   gain.gain.setValueAtTime(0,start);
   gain.gain.linearRampToValueAtTime(1,start+.025);
   gain.gain.setValueAtTime(1,end-.09);
   gain.gain.linearRampToValueAtTime(0,end);
   nodes.add(source);
   source.onended=()=>{nodes.delete(source);source.disconnect();gain.disconnect();};
   source.start(start);source.stop(end);
   await sleep((seconds+.02)*1000,signal);
   return;
  }
  const settings={
   assembly_gong:[262,1.15,'sine',.2,1250],
   brass_ghanta:[390,1.1,'triangle',.14,1200]
  }[toneType];
  if(!settings)return;
  const [freq,length,type,volume,interval]=settings;
  const long=event.bellCount.startsWith('long_');
  const count=long?Math.ceil(Number(event.bellCount.slice(5))*1000/interval):Number(event.bellCount);
  const until=performance.now()+(long?Number(event.bellCount.slice(5))*1000:count*interval);
  for(let i=0;i<count&&!signal.aborted;i++){
   const remaining=until-performance.now();
   if(remaining<=0)break;
   tone(freq,Math.max(.02,Math.min(length,remaining/1000)),type,volume);
   await sleep(Math.min(interval,remaining),signal);
  }
 }
 async function decodeClip(url){
  try{
   const encoded=url.slice(url.indexOf(',')+1);
   const bytes=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
   return await audioContext.decodeAudioData(bytes.buffer);
  }catch{throw Error('The saved audio clip could not be decoded.');}
 }
 async function playClip(url,limit,signal){
  if(signal.aborted)return;
  const buffer=await decodeClip(url);
  if(signal.aborted)return;
  await new Promise(resolve=>{
   const source=audioContext.createBufferSource();
   source.buffer=buffer;
   source.connect(audioContext.destination);
   nodes.add(source);
   const cancel=()=>source.stop();
   source.onended=()=>{
    signal.removeEventListener('abort',cancel);
    nodes.delete(source);
    source.disconnect();
    resolve();
   };
   source.start(0,0,Math.min(buffer.duration,limit/1000));
   signal.addEventListener('abort',cancel,{once:true});
  });
 }
 function speakSegment(text,language,voice,signal){
  return new Promise(resolve=>{
   if(signal.aborted){resolve(false);return;}
   const utterance=new SpeechSynthesisUtterance(text);
   utterance.lang=language;utterance.voice=voice;
   const indianEnglish=language==='en-IN';
   utterance.rate=indianEnglish ? .82 : .88;
   utterance.pitch=indianEnglish ? .90 : .96;
   utterance.volume=1;
   const finish=played=>{
    clearTimeout(timer);signal.removeEventListener('abort',cancel);
    utterance.onend=utterance.onerror=null;
    resolve(played);
   };
   const cancel=()=>{finish(false);speech.cancel();};
   const timer=setTimeout(cancel,90000);
   signal.addEventListener('abort',cancel,{once:true});
   utterance.onend=()=>finish(true);
   utterance.onerror=()=>finish(false);
   try{speech.speak(utterance);}catch{finish(false);}
  });
 }
 async function playBrowserAnnouncement(text,signal){
  if(!speech||typeof SpeechSynthesisUtterance!=='function')return false;
  const voices=chooseBellVoices(speech.getVoices(),offline);
  const segments=text.split('|').map(part=>part.trim()).filter(Boolean).map(part=>{
   const hindi=/[\u0900-\u097f]/u.test(part);
   return {part,language:hindi?'hi-IN':'en-IN',voice:hindi?voices.hindi:voices.english};
  });
  if(!segments.length||segments.some(segment=>!segment.voice))return false;
  for(const [index,{part,language,voice}] of segments.entries()){
   if(index>0)await sleep(450,signal);
   if(!await speakSegment(part,language,voice,signal))return false;
  }
  return true;
 }
 async function playEvent(event,signal){
  const sound=event.recording?recordingsInfo[event.recording]:toneNames[event.bellTone];
  setStatus('Playing '+event.time+' · '+sound);
  if(event.recording){
   if(!loaded[event.recording])throw Error('Choose '+sound+' before ringing it.');
   await playClip(loaded[event.recording],Number(event.bellCount.slice(5))*1000,signal);
  }else await playTone(event,signal);
  if(!event.announcement||signal.aborted)return;
  const custom=loaded['announcement:'+event.id];
  if(custom){await playClip(custom,90000,signal);return;}
  const spoken=voiceMode.value==='browser'&&await playBrowserAnnouncement(event.announcement,signal);
  if(!spoken&&announcements[event.id]&&!signal.aborted)await playClip(announcements[event.id],90000,signal);
 }
 async function ringManually(event){
  if(manual||starting||draining||pendingTimes.size)return;
  const attempt=new AbortController();
  manual=attempt;refreshControls();
  try{
   await openAudio();
   if(!attempt.signal.aborted)await playEvent(event,attempt.signal);
   if(!attempt.signal.aborted)setStatus('Manual bell completed.');
  }catch(error){if(!attempt.signal.aborted)setStatus(error.message);}
  finally{if(manual===attempt){manual=null;refreshControls();}}
 }
 async function drain(signal){
  if(draining||manual)return;
  draining=true;refreshControls();
  try{
   while(queue.length&&!signal.aborted&&audioContext.state==='running'){
    const event=queue.shift();
    try{
     await playEvent(event,signal);
     if(!signal.aborted)setStatus('Automatic bells enabled · last event '+event.time+'.');
     if(queue.length)await sleep(250,signal);
    }catch(error){if(!signal.aborted)setStatus('Could not play the '+event.time+' event. '+error.message);}
   }
  }finally{draining=false;refreshControls();}
 }
 function updateClock(){
  const now=new Date();
  clock.textContent=timeText(now);
  system.textContent=now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+Intl.DateTimeFormat().resolvedOptions().timeZone;
  if(controller){
   if(day!==localDay(now)){day=localDay(now);played.clear();}
   if(audioContext?.state==='running'){
    const activeSchedule=currentSchedule();
    const playedPositions=new Set(activeSchedule.flatMap((event,index)=>played.has(event.id)?[index]:[]));
    for(const index of dueBells(activeSchedule,now,started,true,playedPositions)){
     const event=activeSchedule[index];
     played.add(event.id);queue.push(event);
    }
    if(queue.length)void drain(controller.signal);
   }
  }
  const upcoming=currentSchedule().find(event=>bellTime(now,event.time)>now);
  next.textContent=upcoming?'Next scheduled time today · '+upcoming.time:'No more scheduled times today.';
 }
 function stopAll(message='Automatic bells are off.'){
  starting=false;
  controller?.abort();controller=null;
  manual?.abort();manual=null;
  queue.length=0;
  for(const node of nodes){try{node.stop();}catch{}}
  releaseLock?.();releaseLock=null;
  if(wakeLock){void wakeLock.release().catch(()=>{});wakeLock=null;}
  status.textContent=message;
  refreshControls();
 }
 let requestingWakeLock=false;
 function requestWakeLock(){
  if(!controller||document.hidden||wakeLock&&!wakeLock.released||requestingWakeLock||!navigator.wakeLock)return;
  const armed=controller;
  requestingWakeLock=true;
  navigator.wakeLock.request('screen').then(lock=>{
   if(controller===armed)wakeLock=lock;
   else void lock.release().catch(()=>{});
  }).catch(()=>{}).finally(()=>{requestingWakeLock=false;});
 }
 function showAudioStatus(){
  if(!controller)return;
  status.textContent=audioContext?.state==='running'?
   'Automatic bells are on.':'Automatic bells are on. Allow sound if Chrome is blocking playback.';
  refreshControls();
 }
 function prepareAudio(){
  if(audioContext)return;
  audioContext=new AudioContext();
  audioContext.onstatechange=()=>{showAudioStatus();updateClock();};
 }
 function requestAudio(){
  prepareAudio();
  void audioContext.resume().then(showAudioStatus).catch(showAudioStatus);
 }
 async function arm(autoStart=false){
  if(controller||manual||starting||draining||pendingTimes.size)return;
  const missing=Object.entries(recordingsInfo).find(([key])=>!loaded[key]);
  if(missing){status.textContent='Choose '+missing[1]+' before enabling automatic bells.';return;}
  starting=true;refreshControls();
  try{
   if(!autoStart)await openAudio();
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
   const today=localDay(new Date());
   if(day!==today)played.clear();
   day=today;started=Date.now();
   if(autoStart)requestAudio();
   showAudioStatus();
   requestWakeLock();
   updateClock();
  }catch(error){stopAll(error.message);}
  finally{starting=false;refreshControls();}
 }
 start.onclick=()=>void arm();
 unlock.onclick=requestAudio;
 document.addEventListener('visibilitychange',requestWakeLock);
 stop.onclick=()=>stopAll();
 test.onclick=async()=>{
  try{await openAudio();tone(660,.55);refreshControls();status.textContent='Speaker test played.';}
  catch(error){status.textContent=error.message;}
 };
 mode.onchange=()=>{drawSchedule();refreshControls();};
 drawSchedule();
 refreshControls();
 const timer=setInterval(updateClock,500);
 if(offline)void arm(true);
 return ()=>{
  clearInterval(timer);
  document.removeEventListener('visibilitychange',requestWakeLock);
  speech?.removeEventListener('voiceschanged',showVoices);
  stopAll();
  if(audioContext){audioContext.onstatechange=null;void audioContext.close().catch(()=>{});}
  css.remove();root.remove();
 };
}
