import {el} from './cbse-ui.js';

export function inspectionMeetLink(url,label='Join Google Meet'){
 if(!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(?:\?[a-zA-Z0-9&%=_-]{1,200})?$/.test(url||''))return null;
 const link=el('a',label,'inspection-meet-strip');
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';
 return link;
}

export function inspectionCentralMeet(url){
 const morning=inspectionMeetLink(url,'Join morning assembly');
 if(!morning)return null;
 const section=el('section',undefined,'inspection-central-meet');
 section.append(el('h2','Central Google Meet'),morning,inspectionMeetLink(url,'Join post-inspection meeting'),
  el('small','Both sessions use the same meeting link.'));
 return section;
}

export function inspectionMeetSetup(request){
 const details=el('details',undefined,'inspection-meet-setup'),list=el('div'),status=el('p');
 details.append(el('summary','Set up Google Meet links'),el('p','Use the central link for both sessions. Classroom Meet links are available for teachers assigned to a virtual observer.'));
 status.setAttribute('role','status');
 const reload=el('button','Load saved assignments');reload.type='button';
 details.append(reload,status,list);
 let loading=false;
 function editor(title,description,initial,fields){
  const row=el('div',undefined,'inspection-meet-editor'),label=el('label',title),input=el('input');
  const save=el('button','Save link'),message=el('small'),joinArea=el('div');
  save.type='button';input.type='url';input.value=initial;input.placeholder='https://meet.google.com/abc-defg-hij';
  label.append(input);message.setAttribute('role','status');
  function showJoin(url){
   const join=inspectionMeetLink(url);
   joinArea.replaceChildren(...(join?[join]:[]));
  }
  showJoin(initial);
  row.append(el('p',description),label,save,joinArea,message);
  save.onclick=async()=>{
   save.disabled=input.disabled=true;
   try{
    const result=await request({...fields,meetURL:input.value.trim()});
    input.value=result.url;
    showJoin(result.url);
    message.textContent=result.url?'Saved. Participants can join from their inspection page.':'Link removed.';
   }catch(error){message.textContent=error.message;}
   finally{save.disabled=input.disabled=false;}
  };
  return row;
 }
 async function load(){
  if(loading)return;
  loading=true;reload.disabled=true;status.textContent='Loading saved assignments…';
  try{
   const data=await request({operation:'read'});
   const central=editor('Central Google Meet link','Morning assembly and post-inspection meeting',data.centralMeet,{operation:'save-central-meet'});
   const classroom=el('h4','Virtual classroom observation links');
   const assignments=(data.meetAssignments||[]).sort((a,b)=>a.period-b.period||a.teacher.localeCompare(b.teacher));
   list.replaceChildren(central,classroom,...assignments.map(slot=>editor(
    'Google Meet link for '+slot.teacher,'P'+slot.period+' · '+slot.time+' · '+[slot.teacher,slot.lesson,slot.observerLabel].join(' · '),
    slot.url,{operation:'save-meet',slotKey:slot.key,observer:slot.observer}
   )));
   status.textContent=assignments.length?'':'Save assignments for a virtual observer to add classroom Meet links.';
  }catch(error){status.textContent=error.message;}
  finally{loading=false;reload.disabled=false;}
 }
 reload.onclick=load;
 details.ontoggle=()=>{if(details.open&&!list.children.length)void load();};
 return details;
}
