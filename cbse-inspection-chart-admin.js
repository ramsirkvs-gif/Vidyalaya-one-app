import {el} from './cbse-ui.js';
import {renderInspectionChart,inspectionWelcome} from './cbse-inspection-chart.js';
import {inspectionCentralMeet,inspectionRehearsal} from './cbse-inspection-meet-links.js';

const button=(text,fn)=>{
 const node=el('button',text);node.type='button';node.onclick=fn;return node;
};

export function inspectionChartAdmin(panel,request){
 const details=el('details',undefined,'inspection-meet-setup'),body=el('div'),status=el('p');
 details.open=true;
 status.setAttribute('role','status');
 const reload=button('Reload saved chart',load);
 details.append(el('summary','Teacher inspection chart · edit Meet links and view forms'),reload,status,body);
 details.ontoggle=()=>{if(details.open&&!body.children.length)void load();};
 void load();
 const upload=el('details'),label=el('label','Observer'),select=el('select'),input=el('input');
 for(const member of panel){const option=el('option',member.title+' '+member.name);option.value=member.name;select.append(option);}
 label.append(select);
 const file=el('label','Portrait');input.type='file';input.accept='image/jpeg,image/png,image/webp';file.append(input);
 upload.append(el('summary','Set observer portraits'),label,file,button('Save observer photo',async event=>{
  if(!input.files[0]){status.textContent='Choose a photo first.';return;}
  const control=event.currentTarget,observer=select.value;control.disabled=true;
  try{
   const image=await createImageBitmap(input.files[0]);
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160;
   const size=Math.min(image.width,image.height);
   canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,160,160);
   image.close();
   await request({operation:'save-observer-photo',observer,photoData:canvas.toDataURL('image/jpeg',.74)});
   input.value='';await load();status.textContent='Observer photo saved.';
  }catch(error){status.textContent=error.message;}
  finally{control.disabled=false;}
 }));
 details.append(upload);
 async function load(){
  if(reload.disabled)return;
  reload.disabled=true;status.textContent='Loading saved chart…';
  try{
   const data=await request({operation:'chart'});
   const central=el('div',undefined,'inspection-meet-editor'),label=el('label','Central Google Meet · morning assembly and post-inspection meeting'),url=el('input');
   url.type='url';url.value=data.centralMeet||'';label.append(url);
   const meeting=el('div'),rehearsal=el('div'),centralStatus=el('small');
   centralStatus.setAttribute('role','status');
   const saveCentral=button('Save central Meet link',async()=>{
    saveCentral.disabled=url.disabled=true;
    try{
     const result=await request({operation:'save-central-meet',meetURL:url.value.trim()});
     data.centralMeet=url.value=result.url;showStatus();centralStatus.textContent='Saved.';
    }catch(error){centralStatus.textContent=error.message;}
    finally{saveCentral.disabled=url.disabled=false;}
   });
   function showStatus(){
    const centralLinks=inspectionCentralMeet(data.centralMeet);
    meeting.replaceChildren(...(centralLinks?[centralLinks]:[]));
    rehearsal.replaceChildren(inspectionRehearsal(data).box);
   }
   central.append(label,saveCentral,centralStatus);showStatus();
   body.replaceChildren(inspectionWelcome(data.panel,data.portraits),central,meeting,rehearsal,renderInspectionChart(data,{
    portraits:data.portraits,
    meet:(cell,{teacher,member,meet,formKey})=>{
     const input=el('input');input.type='url';input.value=meet||'';input.placeholder='Google Meet URL';input.setAttribute('aria-label','Meet link for '+teacher);
     const message=el('small');message.setAttribute('role','status');
     const save=button('Save Meet link',async()=>{
      save.disabled=input.disabled=true;
      try{
       const result=await request({operation:'save-meet',slotKey:formKey,observer:member.name,meetURL:input.value.trim()});
       const slot=data.slots[member.name].find(item=>item?.formKey===formKey);
       if(slot)slot.meet=result.url;
       showStatus();
       message.textContent=result.url?'Saved':'Removed';
      }catch(error){message.textContent=error.message;}
      finally{save.disabled=input.disabled=false;}
     });
     cell.append(input,save,message);
    },
    form:(cell,{formKey,member})=>{
     const link=el('a','View observation form','inspection-form-link');
     link.href='cbse-inspection-observation-form.html?'+new URLSearchParams({observer:member.name,slot:formKey});
     link.target='_blank';link.rel='noopener';
     const mock=el('a','Practice form','inspection-form-link');
     mock.href=link.href+'&mock=1';mock.target='_blank';mock.rel='noopener';
     cell.append(link,mock);
    }
   }));
   status.textContent='';
  }catch(error){status.textContent=error.message;}
  finally{reload.disabled=false;}
 }
 return details;
}
