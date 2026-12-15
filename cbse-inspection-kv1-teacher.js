import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet} from './cbse-inspection-meet-links.js';

const form=document.getElementById('inspection-teacher-signin'),status=document.getElementById('inspection-teacher-status'),slots=document.getElementById('inspection-teacher-slots');
const pin=form.elements.pin;
async function request(values){
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'pin-submit',operation:'inspection-meet',staffName:form.elements.staffName.value.trim(),pin:pin.value,...values})
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'The inspection request could not be completed.');
 return result;
}
form.onsubmit=async event=>{
 event.preventDefault();
 const submit=form.querySelector('button');
 submit.disabled=true;slots.replaceChildren();status.textContent='Checking your assignments…';
 try{
  const {assignments,centralMeet}=await request({meetOperation:'read'});
  const central=inspectionCentralMeet(centralMeet);
  if(central)slots.append(central);
  status.textContent=assignments.length?'Your saved observations are below.':'No observations match your registered staff name.';
  for(const assignment of assignments){
   const heading=el('h2',assignment.observerLabel+' · '+(assignment.virtual?'Virtual':'In person'));
   const details=el('p','P'+assignment.period+' · '+assignment.time+' · '+assignment.lesson);
   const join=inspectionMeetLink(assignment.url);
   if(!assignment.virtual){
    const section=el('section');section.append(heading,details);
    if(join)section.append(join);
    slots.append(section);continue;
   }
   const editor=el('form'),label=el('label','Google Meet link'),input=el('input'),save=el('button','Save Meet link'),message=el('p');
   input.type='url';input.required=true;input.value=assignment.url;input.placeholder='https://meet.google.com/abc-defg-hij';
   message.setAttribute('role','status');label.append(input);
   const joinArea=el('div');if(join)joinArea.append(join);
   editor.append(heading,details,joinArea,label,save,message);
   editor.onsubmit=async event=>{
    event.preventDefault();
    if(!pin.value){message.textContent='Enter your personal PIN above.';pin.focus();return;}
    save.disabled=true;
    try{
     const result=await request({meetOperation:'save',slotKey:assignment.key,observer:assignment.observer,meetURL:input.value});
     const link=inspectionMeetLink(result.url);if(link)joinArea.replaceChildren(link);
     message.textContent='Saved. Your observer can open this link from the panel schedule.';
    }catch(error){message.textContent=error.message;}
    finally{save.disabled=false;pin.value='';}
   };
   slots.append(editor);
  }
 }catch(error){status.textContent=error.message;}
 finally{submit.disabled=false;pin.value='';}
};
form.elements.staffName.oninput=()=>slots.replaceChildren();
