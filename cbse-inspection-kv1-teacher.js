import {el} from './cbse-ui.js';
import {inspectionMeetLink,inspectionCentralMeet} from './cbse-inspection-meet-links.js';
import {renderInspectionChart} from './cbse-inspection-chart.js';
import {inspectionTeacherFields} from './cbse-inspection-proforma-model.js';

export function mountTeacherInspection(host){
 const form=el('form'),status=el('p'),slots=el('div'),drafts=new Set();
 window.addEventListener('beforeunload',event=>{if(drafts.size){event.preventDefault();event.returnValue='';}});
 status.setAttribute('role','status');
 const nameLabel=el('label','Registered staff name'),staffName=el('input');
 staffName.required=true;staffName.maxLength=150;staffName.autocomplete='off';nameLabel.append(staffName);
 const pinLabel=el('label','Personal PIN'),pin=el('input');
 pin.type='password';pin.required=true;pin.inputMode='numeric';pin.maxLength=12;pin.autocomplete='off';pinLabel.append(pin);
 const submit=el('button','Show my inspection chart');
 form.append(nameLabel,pinLabel,submit);
 host.append(el('p','Enter your registered staff name and PIN to save basic lesson details for your inspection.'),form,status,slots);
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
  if(drafts.size){status.textContent='Save your lesson details before opening another inspection chart.';return;}
  const signedInName=staffName.value.trim();
  submit.disabled=true;slots.replaceChildren();status.textContent='Opening your inspection chart…';
  try{
   const {assignments,chart,portraits,teacherDetails=[]}=await request({meetOperation:'read'});
   status.textContent=assignments.length?'':'No observations match your registered staff name.';
   const central=inspectionCentralMeet(chart.centralMeet);
   if(central)slots.append(central);
   slots.append(renderInspectionChart(chart,{
    portraits,
    form:(cell,{member,index})=>{
     const assignment=assignments.find(item=>item.observer===member.name&&item.period===index+1);
     const details=teacherDetails.find(item=>item.key===assignment?.key);
     if(!details)return;
     const editor=el('details'),message=el('p'),fields=new Map();
     message.setAttribute('role','status');
     editor.append(el('summary','Fill basic lesson details'));
     let revision=details.revision;
     const save=el('button','Save lesson details');save.type='button';save.disabled=true;
     for(const [key,title] of Object.entries(inspectionTeacherFields(details.kind))){
      const label=el('label',title),input=el('input');
      input.maxLength=2500;input.value=details.values[key]??(key==='m0_2_0'?assignment.lesson+' · P'+assignment.period:'');
      input.oninput=()=>{drafts.add(editor);save.disabled=false;message.textContent='Unsaved lesson details.';};
      fields.set(key,input);label.append(input);editor.append(label);
     }
     const confirm=el('label','Personal PIN to save'),savePin=el('input');
     savePin.type='password';savePin.inputMode='numeric';savePin.autocomplete='off';savePin.maxLength=12;
     confirm.append(savePin);editor.append(confirm,save,message);
     save.onclick=async()=>{
      if(!savePin.value){message.textContent='Enter your PIN to save.';savePin.focus();return;}
      save.disabled=true;
      const inputs=[...fields.values(),savePin];
      inputs.forEach(input=>{input.disabled=true;});
      try{
       const result=await request({meetOperation:'save-details',staffName:signedInName,pin:savePin.value,slotKey:details.key,
        expectedRevision:revision,values:Object.fromEntries([...fields].map(([key,input])=>[key,input.value]))});
       revision=result.revision;drafts.delete(editor);message.textContent='Lesson details saved for the observer.';
      }catch(error){message.textContent=error.message;save.disabled=false;}
      finally{savePin.value='';inputs.forEach(input=>{input.disabled=false;});}
     };
     cell.append(editor);
    },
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
 staffName.oninput=()=>{if(!drafts.size)slots.replaceChildren();};
}

const legacy=document.getElementById('inspection-teacher-signin');
if(legacy){
 const host=legacy.closest('main');
 const heading=host.querySelector('h1');
 host.replaceChildren(heading);
 mountTeacherInspection(host);
}
