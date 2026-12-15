import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet,inspectionRehearsal} from './cbse-inspection-meet-links.js';
import {renderInspectionChart} from './cbse-inspection-chart.js';

export function mountTeacherInspection(host){
 const form=el('form'),status=el('p'),slots=el('div');
 status.setAttribute('role','status');
 const nameLabel=el('label','Registered staff name'),staffName=el('input');
 staffName.required=true;staffName.maxLength=150;staffName.autocomplete='off';nameLabel.append(staffName);
 const pinLabel=el('label','Personal PIN'),pin=el('input');
 pin.type='password';pin.required=true;pin.inputMode='numeric';pin.maxLength=12;pin.autocomplete='off';pinLabel.append(pin);
 const submit=el('button','Show my inspection chart');
 form.append(nameLabel,pinLabel,submit);
 host.append(el('p','Enter your staff name and PIN to see your assignments, Meet links and the rehearsal check.'),form,status,slots);
 async function request(values){
  const response=await fetch('/api/staff-access',{
   method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'pin-submit',operation:'inspection-meet',staffName:staffName.value.trim(),pin:pin.value,...values})
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'The inspection request could not be completed.');
  return result;
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  submit.disabled=true;slots.replaceChildren();status.textContent='Opening your inspection chart…';
  try{
   const {assignments,chart,portraits}=await request({meetOperation:'read'});
   status.textContent=assignments.length?'':'No observations match your registered staff name.';
   const central=inspectionCentralMeet(chart.centralMeet);
   if(central)slots.append(central);
   const rehearsal=inspectionRehearsal(chart);
   slots.append(rehearsal.box,renderInspectionChart(chart,{
    portraits,
    form:cell=>cell.append(el('small','Completed by the observer')),
    meet:(cell,{member,index,meet})=>{
     const assignment=assignments.find(item=>item.observer===member.name&&item.period===index+1);
     if(!assignment)return;
     const joinArea=el('div'),label=el('label','Google Meet link'),input=el('input'),save=el('button','Save Meet link'),message=el('small');
     message.setAttribute('role','status');
     input.type='url';input.value=meet||'';input.placeholder='https://meet.google.com/abc-defg-hij';label.append(input);
     save.type='button';
     const join=inspectionMeetLink(meet);if(join)joinArea.append(join);
     save.onclick=async()=>{
      if(!pin.value){message.textContent='Enter your PIN above to save.';pin.focus();return;}
      save.disabled=true;
      try{
       const {url}=await request({meetOperation:'save',slotKey:assignment.key,observer:assignment.observer,meetURL:input.value});
       const link=inspectionMeetLink(url);joinArea.replaceChildren(...(link?[link]:[]));
       chart.slots[member.name][index].meet=url;rehearsal.update(chart);
       message.textContent='Saved.';
      }catch(error){message.textContent=error.message;}
      finally{save.disabled=false;pin.value='';}
     };
     cell.append(joinArea,label,save,message);
    }
   }));
  }catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;pin.value='';}
 };
 staffName.oninput=()=>slots.replaceChildren();
}

const legacy=document.getElementById('inspection-teacher-signin');
if(legacy){
 const host=legacy.closest('main');
 const heading=host.querySelector('h1');
 host.replaceChildren(heading);
 mountTeacherInspection(host);
}
