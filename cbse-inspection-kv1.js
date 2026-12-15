import {el} from './cbse-ui.js';

const host=document.getElementById('inspection-panel'),status=host.querySelector('[role=status]');
async function load(){
 const shareToken=location.hash.slice(1);
 if(!shareToken)throw Error('Open the full inspection link shared by the Principal.');
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'inspection-share-read',shareToken})
 });
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'The inspection schedule could not be loaded.');
 status.hidden=true;
 host.querySelector('[data-panel-schedule]')?.remove();
 const schedule=el('div');schedule.dataset.panelSchedule='';
 const refresh=el('button','Refresh schedule');
 refresh.type='button';refresh.onclick=()=>{refresh.disabled=true;load().catch(showError).finally(()=>{refresh.disabled=false;});};
 schedule.append(el('p',data.dateLabel+' · Annual Panel Inspection'),refresh);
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
   for(const {index,teacher,designation,lesson,meet} of visits){
    const visit=el('li','P'+(index+1)+' · '+data.periods[index]+' · '+[teacher,designation,lesson].filter(Boolean).join(' · '));
    if(member.mode==='Virtual'){
     if(meet&&/^https:\/\/meet\.google\.com\//.test(meet)){
      const join=el('a','Join Google Meet','inspection-meet-strip');
      join.href=meet;join.target='_blank';join.rel='noopener noreferrer';visit.append(join);
     }else visit.append(el('small','Waiting for the teacher’s Meet link.'));
    }
    list.append(visit);
   }
   section.append(list);
  }
  schedule.append(section);
 }
 host.append(schedule);
}
function showError(error){status.hidden=false;status.textContent=error.message;}
load().catch(showError);
