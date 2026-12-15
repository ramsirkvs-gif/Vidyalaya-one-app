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
 status.remove();
 host.append(el('p',data.dateLabel+' · Annual Panel Inspection'));
 for(const member of data.panel){
  const section=el('section');
  section.append(el('h2',member.title+' '+member.name),el('p',member.role+' · '+member.school),
   el('p',member.mode+(member.participation?' · '+member.participation:'')));
  const visits=(data.slots[member.name]||[]).flatMap((slot,index)=>slot?[{...slot,index}]:[]);
  if(!visits.length)section.append(el('p','No classroom observations assigned yet.'));
  else{
   const list=el('ul');
   for(const {index,teacher,designation,lesson} of visits){
    list.append(el('li','P'+(index+1)+' · '+data.periods[index]+' · '+[teacher,designation,lesson].filter(Boolean).join(' · ')));
   }
   section.append(list);
  }
  host.append(section);
 }
}
load().catch(error=>{status.textContent=error.message;});
