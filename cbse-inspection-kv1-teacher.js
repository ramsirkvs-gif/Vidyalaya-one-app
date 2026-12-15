import {el} from './cbse-ui.js';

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
  const {assignments}=await request({meetOperation:'read'});
  status.textContent=assignments.length?'Paste your Google Meet link for the observation below.':'You have no matched virtual observations. If you were assigned one, check your registered name with the Principal.';
  for(const assignment of assignments){
   const editor=el('form'),label=el('label','Google Meet link'),input=el('input'),save=el('button','Save Meet link'),message=el('p');
   input.type='url';input.required=true;input.value=assignment.url;input.placeholder='https://meet.google.com/abc-defg-hij';
   message.setAttribute('role','status');label.append(input);
   editor.append(el('h2',assignment.observerLabel+' · Virtual'),el('p','P'+assignment.period+' · '+assignment.time+' · '+assignment.lesson),label,save,message);
   editor.onsubmit=async event=>{
    event.preventDefault();
    if(!pin.value){message.textContent='Enter your personal PIN above.';pin.focus();return;}
    save.disabled=true;
    try{
     await request({meetOperation:'save',slotKey:assignment.key,observer:assignment.observer,meetURL:input.value});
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
