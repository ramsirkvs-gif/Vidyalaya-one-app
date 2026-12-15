import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet} from './cbse-inspection-meet-links.js';

const host=document.getElementById('inspection-panel'),status=host.querySelector('[role=status]');
const refreshInterval=3000;
let timer,loading=false,scheduleKey='',meetSlots=[];
async function load(shareToken){
 if(!shareToken)throw Error('Open the full inspection link shared by the Principal.');
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'inspection-share-read',shareToken})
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
 schedule.append(el('p',data.dateLabel+' · Annual Panel Inspection'));
 const central=inspectionCentralMeet(data.centralMeet);
 if(central)schedule.append(central);
 const overview=el('table',undefined,'inspection-panel-overview'),head=overview.createTHead().insertRow();
 for(const title of ['Observer','Mode']){const cell=el('th',title);cell.scope='col';head.append(cell);}
 const body=overview.createTBody();
 for(const member of data.panel){
  const row=body.insertRow();
  row.insertCell().textContent=member.title+' '+member.name;
  row.insertCell().textContent=member.mode==='Virtual'?'Virtual':'In person';
 }
 schedule.append(overview);
 for(const member of data.panel){
  const section=el('section');
  section.append(el('h2',member.title+' '+member.name),el('p',member.role+' · '+member.school),
   el('p',(member.mode==='Virtual'?'Virtual':'In person')+(member.participation?' · '+member.participation:'')));
  const visits=(data.slots[member.name]||[]).flatMap((slot,index)=>slot?[{...slot,index}]:[]);
  if(!visits.length)section.append(el('p','No classroom observations assigned yet.'));
  else{
   const list=el('ul');
   for(const {index,teacher,designation,lesson,formKey} of visits){
    const visit=el('li','P'+(index+1)+' · '+data.periods[index]+' · '+[teacher,designation,lesson].filter(Boolean).join(' · '));
    const strip=el('div');
    strip.setAttribute('aria-live','polite');
    visit.append(strip);
    if(formKey){
     const form=el('a','Fill classroom observation form','inspection-form-link');
     form.href='cbse-inspection-observation-form.html#'+location.hash.slice(1)+':'+formKey;
     visit.append(form);
    }
    meetSlots.push({strip,observer:member.name,index,virtual:member.mode==='Virtual',meet:null});
    list.append(visit);
   }
   section.append(list);
  }
  schedule.append(section);
 }
 host.append(schedule);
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
  else if(slot.virtual)slot.strip.append(el('small','Waiting for a Meet link.'));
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
  render(data);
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
document.addEventListener('visibilitychange',refresh);
window.addEventListener('hashchange',refresh);
void refresh();
