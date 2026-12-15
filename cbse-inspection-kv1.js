import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet} from './cbse-inspection-meet-links.js';
import {renderInspectionChart,inspectionWelcome,inspectionPhotoStrip} from './cbse-inspection-chart.js';

const host=document.getElementById('inspection-panel'),status=host.querySelector('[role=status]');
const refreshInterval=2000;
const portraitRefreshInterval=60000;
const chartFilters={};
let timer,loading=false,scheduleKey='',meetSlots=[],portraits={},portraitToken='',portraitRequestAt=0,latestSchedule;
async function load(shareToken,operation){
 if(!shareToken)throw Error('Open the full inspection link shared by the Principal.');
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'inspection-share-read',shareToken,operation})
 });
 const data=await response.json();
 if(!response.ok){
  const error=Error(data.error||'The inspection schedule could not be loaded.');
  error.status=response.status;
  throw error;
 }
 return data;
}

function render(data){
 const key=JSON.stringify(data,(field,value)=>field==='meet'?undefined:value);
 const existing=host.querySelector('[data-panel-schedule]');
 if(key===scheduleKey&&existing){refreshMeetLinks(data);return;}
 scheduleKey=key;
 meetSlots=[];

 const focusedControl=existing?.contains(document.activeElement)?document.activeElement.name:'';
 existing?.remove();
 const schedule=el('div');schedule.dataset.panelSchedule='';
 if(data.published===false){
  const explanation='The observers are updating teacher assignments. The schedule will appear when it is published.';
  const notice=el('section',undefined,'inspection-update-notice');
  notice.setAttribute('role','status');
  notice.append(el('h2','Under updation'),el('p',explanation));
  const popup=el('dialog',undefined,'inspection-update-popup');
  const heading=el('h2','Under updation');heading.id='inspection-update-title';
  popup.setAttribute('aria-labelledby',heading.id);
  const dismiss=el('button','OK');dismiss.type='button';dismiss.onclick=()=>popup.close();
  popup.append(heading,el('p',explanation),dismiss);
  schedule.append(notice,popup);host.append(schedule);
  popup.showModal();
  return;
 }
 schedule.append(inspectionWelcome(data.panel,portraits));
 const central=inspectionCentralMeet(data.centralMeet);
 if(central)schedule.append(central);
 const resources=el('div',undefined,'inspection-resource-links');
 for(const [title,folder,style] of [
  ['Lesson plans · 16 December 2026','1kurYeqhafnSJ4PBwL3v6nMoKwOxy9aZD','inspection-lesson-plans'],
  ['Self-assessment by teachers','1I8KARQ5DDegCCFvlRaIigYNaV-Xe_NNj?usp=sharing','inspection-self-assessment']
 ]){
  const link=el('a',undefined,'inspection-session-link '+style);
  link.href='https://drive.google.com/drive/folders/'+folder;
  link.target='_blank';link.rel='noopener noreferrer';
  link.append(el('strong',title),el('span','Open Google Drive','inspection-session-action'));
  resources.append(link);
 }
 schedule.append(resources);
 schedule.append(renderInspectionChart(data,{
  portraits,filters:chartFilters,
  meet:(strip,{member,index})=>{
   strip.setAttribute('aria-live','polite');
   meetSlots.push({strip,observer:member.name,index,meet:null});
  },
  form:(cell,{member,index,teacher})=>{
   const page='cbse-inspection-observation-form.html',token=location.hash.slice(1);
   const params={observer:member.name,period:String(index+1)};
   const fill=el('a','Open observation form','inspection-form-link inspection-form-primary');
   fill.href=page+'?'+new URLSearchParams(params)+'#'+token;
   fill.setAttribute('aria-label','Open observation form for '+teacher);
   cell.append(fill);
  }
 }));
 host.append(schedule);
 if(focusedControl==='inspectionTeacherSearch'||focusedControl==='inspectionObserverFilter'){
  schedule.querySelector('[name="'+focusedControl+'"]')?.focus({preventScroll:true});
 }
 refreshMeetLinks(data);
}

function refreshMeetLinks(data){
 for(const slot of meetSlots){
  const url=data.slots[slot.observer]?.[slot.index]?.meet||'';
  if(slot.meet===url)continue;
  slot.meet=url;
  const join=inspectionMeetLink(url);
  slot.strip.replaceChildren();
  if(join)slot.strip.append(join);
  else slot.strip.append(el('small','Waiting for a Meet link.'));
 }
}

async function refresh(){
 clearTimeout(timer);
 if(loading||document.hidden)return;
 const shareToken=location.hash.slice(1);
 if(!shareToken){
  host.querySelector('[data-panel-schedule]')?.remove();
  status.hidden=false;status.textContent='Open the full inspection link shared by the Principal.';
  return;
 }
 loading=true;
 let retry=true;
 try{
  const data=await load(shareToken);
  if(shareToken!==location.hash.slice(1))return;
  if(portraitToken!==shareToken){portraitToken=shareToken;portraits={};portraitRequestAt=0;scheduleKey='';chartFilters.query=chartFilters.observer='';}
  latestSchedule=data;render(data);
  if(data.published!==false&&Date.now()-portraitRequestAt>=portraitRefreshInterval){
   portraitRequestAt=Date.now();
   void load(shareToken,'photos').then(result=>{
    if(shareToken!==location.hash.slice(1)||latestSchedule?.published===false||result.published===false||JSON.stringify(portraits)===JSON.stringify(result.portraits))return;
    portraits=result.portraits||{};
    for(const strip of host.querySelectorAll('[data-observer-portrait]')){
     const member=latestSchedule.panel.find(person=>person.name===strip.dataset.observerPortrait);
     if(!member)continue;
     const photo=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name]).strip.firstElementChild;
     strip.firstElementChild.replaceWith(photo);
    }
   }).catch(()=>{
    if(shareToken===portraitToken)portraitRequestAt=Date.now()-portraitRefreshInterval+15000;
   });
  }
  status.hidden=true;
 }catch(error){
  if(shareToken!==location.hash.slice(1))return;
  status.hidden=false;
  retry=error.status!==404;
  if(!retry)host.querySelector('[data-panel-schedule]')?.remove();
  status.textContent=host.querySelector('[data-panel-schedule]')?'Schedule updates are temporarily unavailable. Retrying automatically.':error.message;
 }finally{
  loading=false;
  if(shareToken!==location.hash.slice(1))void refresh();
  else if(retry&&!document.hidden)timer=setTimeout(refresh,refreshInterval);
 }
}
if(new URLSearchParams(location.search).get('view')==='teacher'){
 status.remove();
 import('./cbse-inspection-kv1-teacher.js').then(({mountTeacherInspection})=>mountTeacherInspection(host));
}else{
 if(typeof BroadcastChannel==='function'){
  const updates=new BroadcastChannel('kv1-inspection-meet-updates');
  updates.onmessage=()=>void refresh();
 }
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener('hashchange',refresh);
 void refresh();
}
