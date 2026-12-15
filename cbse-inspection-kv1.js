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
 const visits=data.panel.flatMap(member=>(data.slots[member.name]||[])
  .flatMap((slot,index)=>slot?[{...slot,index,member}]:[]))
  .sort((a,b)=>a.index-b.index||a.teacher.localeCompare(b.teacher));
 if(!visits.length)schedule.append(el('p','No classroom observations assigned yet.'));
 else{
  const scroll=el('div',undefined,'inspection-chart-scroll');
  scroll.tabIndex=0;
  scroll.setAttribute('aria-label','Teacher inspection chart');
  const table=el('table',undefined,'inspection-panel-overview inspection-teacher-chart');
  table.createCaption().textContent='Teacher inspection chart';
  const headers=table.createTHead().insertRow();
  for(const title of ['Teacher being observed','Observer','Mode','Google Meet','Observation form']){
   const cell=el('th',title);cell.scope='col';headers.append(cell);
  }
  const body=table.createTBody();
  for(const {index,teacher,designation,lesson,formKey,member} of visits){
   const row=body.insertRow(),teacherCell=el('th',teacher),virtual=member.mode==='Virtual';
   teacherCell.scope='row';
   if(designation)teacherCell.append(el('small',designation));
   teacherCell.append(el('small','P'+(index+1)+' · '+data.periods[index]+' · '+lesson));
   row.append(teacherCell);
   const observer=row.insertCell();observer.append(el('strong',member.title+' '+member.name),el('small',member.role+' · '+member.school));
   row.insertCell().textContent=virtual?'Virtual':'In person';
   const strip=row.insertCell();strip.setAttribute('aria-live','polite');
   if(virtual)meetSlots.push({strip,observer:member.name,index,meet:null});
   else strip.textContent='—';
   const forms=row.insertCell();
   if(formKey){
    const link=el('a','Fill observation form','inspection-form-link');
    link.href='cbse-inspection-observation-form.html#'+location.hash.slice(1)+':'+formKey;
    forms.append(link);
   }else forms.append(el('small','Use the assigned observer’s link'));
  }
  scroll.append(table);schedule.append(scroll);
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
