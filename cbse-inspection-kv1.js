import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet,inspectionRehearsal} from './cbse-inspection-meet-links.js';
import {renderInspectionChart,inspectionWelcome} from './cbse-inspection-chart.js';

const host=document.getElementById('inspection-panel'),status=host.querySelector('[role=status]');
const refreshInterval=3000;
let timer,loading=false,scheduleKey='',meetSlots=[],portraits={},portraitToken='',portraitRequestAt=0,latestSchedule,rehearsal;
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

 existing?.remove();
 const schedule=el('div');schedule.dataset.panelSchedule='';
 schedule.append(el('p',data.dateLabel+' · Annual Panel Inspection'),inspectionWelcome(data.panel,portraits));
 const teacher=el('a','Teacher access · personal PIN');teacher.href='cbse-inspection-kv1.html?view=teacher';schedule.append(teacher);
 const central=inspectionCentralMeet(data.centralMeet);
 if(central)schedule.append(central);
 rehearsal=inspectionRehearsal(data);schedule.append(rehearsal.box);
 schedule.append(renderInspectionChart(data,{
  portraits,
  meet:(strip,{member,index})=>{
   strip.setAttribute('aria-live','polite');
   meetSlots.push({strip,observer:member.name,index,meet:null});
  },
  form:(cell,{formKey})=>{
   if(!formKey){cell.append(el('small','Use the assigned observer’s link'));return;}
   const link=el('a','Fill observation form','inspection-form-link');
   link.href='cbse-inspection-observation-form.html#'+location.hash.slice(1)+':'+formKey;
   const practice=el('a','Practice form','inspection-form-link');
   practice.href='cbse-inspection-observation-form.html?mock=1#'+location.hash.slice(1)+':'+formKey;
   cell.append(link,practice);
  }
 }));
 host.append(schedule);
 refreshMeetLinks(data);
}

function refreshMeetLinks(data){
 rehearsal?.update(data);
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
  if(portraitToken!==shareToken){portraitToken=shareToken;portraits={};portraitRequestAt=0;scheduleKey='';}
  latestSchedule=data;render(data);
  if(Date.now()-portraitRequestAt>=15000){
   portraitRequestAt=Date.now();
   void load(shareToken,'photos').then(result=>{
    if(shareToken!==location.hash.slice(1)||JSON.stringify(portraits)===JSON.stringify(result.portraits))return;
    portraits=result.portraits||{};scheduleKey='';
    const current=host.querySelector('[data-panel-schedule]');
    if(current)render(latestSchedule);
   }).catch(()=>{});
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
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener('hashchange',refresh);
 void refresh();
}
