import {el} from './cbse-ui.js';
import {renderInspectionChart,inspectionWelcome} from './cbse-inspection-chart.js';
import {inspectionCentralMeet} from './cbse-inspection-meet-links.js';

const button=(text,fn)=>{
 const node=el('button',text);node.type='button';node.onclick=fn;return node;
};

export function inspectionChartAdmin(panel,request){
 const details=el('details',undefined,'inspection-meet-setup'),body=el('div'),status=el('p');
 details.open=true;
 status.setAttribute('role','status');
 const reload=button('Reload saved chart',load);
 const upload=el('section',undefined,'inspection-meet-editor');
 const label=el('label','Panel member'),select=el('select'),input=el('input'),photoStatus=el('p');
 photoStatus.setAttribute('role','status');
 const prompt=el('option','Choose a panel member');prompt.value='';select.append(prompt);
 for(const member of panel){const option=el('option',member.title+' '+member.name);option.value=member.name;select.append(option);}
 label.append(select);
 const file=el('label','Photo');input.type='file';input.accept='image/jpeg,image/png,image/webp';file.append(input);
 upload.append(el('strong','Upload inspection panel photos'),label,file,button('Save photo',async event=>{
  const observer=select.value,photo=input.files[0];
  if(!observer||!photo){photoStatus.textContent='Choose a panel member and a photo.';return;}
  const control=event.currentTarget;
  control.disabled=select.disabled=input.disabled=true;
  photoStatus.textContent='Saving photo…';
  try{
   const image=await createImageBitmap(photo);
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160;
   const size=Math.min(image.width,image.height);
   canvas.getContext('2d').drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,160,160);
   image.close();
   await request({operation:'save-observer-photo',observer,photoData:canvas.toDataURL('image/jpeg',.74)});
   photoStatus.textContent='Photo saved for '+observer+'. It will appear on the shared inspection page.';
   input.value='';select.value='';await load();
  }catch(error){photoStatus.textContent=error.message;}
  finally{control.disabled=select.disabled=input.disabled=false;}
 }),photoStatus);
 details.append(el('summary','Teacher inspection chart · edit Meet links and view forms'),upload,reload,status,body);
 details.ontoggle=()=>{if(details.open&&!body.children.length)void load();};
 void load();
 async function load(){
  if(reload.disabled)return;
  reload.disabled=true;status.textContent='Loading saved chart…';
  try{
   const data=await request({operation:'chart'});
   const central=el('div',undefined,'inspection-meet-editor'),label=el('label','Central Google Meet · morning assembly and post-inspection meeting'),url=el('input');
   url.type='url';url.value=data.centralMeet||'';label.append(url);
   const meeting=el('div'),centralStatus=el('small');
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
   }
   central.append(label,saveCentral,centralStatus);showStatus();
   body.replaceChildren(inspectionWelcome(data.panel,data.portraits),central,meeting,renderInspectionChart(data,{
    fullChartDownload:true,
    portraits:data.portraits,
    meet:(cell,{teacher,member,meet,formKey})=>{
     let savedURL=meet||'';
     const input=el('input');input.inputMode='url';input.value=savedURL;input.placeholder='Google Meet link or code';input.setAttribute('aria-label','Meet link for '+teacher);
     const message=el('small');message.setAttribute('role','status');
     message.textContent=savedURL?'Saved':'';
     input.oninput=()=>{message.textContent=savedURL&&input.value.trim()===savedURL?'Saved':'';};
     const save=button('Save Meet link',async()=>{
      save.disabled=input.disabled=true;
      try{
       const result=await request({operation:'save-meet',slotKey:formKey,observer:member.name,meetURL:input.value.trim(),previousMeetURL:savedURL});
       savedURL=input.value=result.url;
       message.textContent=result.url?'Saved':'Removed';
      }catch(error){message.textContent=error.message;}
      finally{save.disabled=input.disabled=false;}
     });
     cell.append(input,save,message);
    },
    form:(cell,{formKey,member})=>{
     const link=el('a','Open observation form','inspection-form-link inspection-form-primary');
     link.href='cbse-inspection-observation-form.html?'+new URLSearchParams({observer:member.name,slot:formKey});
     link.target='_blank';link.rel='noopener';
     cell.append(link);
    }
   }));
   status.textContent='';
  }catch(error){status.textContent=error.message;}
  finally{reload.disabled=false;}
 }
 return details;
}
