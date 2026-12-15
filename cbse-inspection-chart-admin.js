import {el} from './cbse-ui.js';
import {renderInspectionChart} from './cbse-inspection-chart.js';

const button=(text,fn)=>{
 const node=el('button',text);node.type='button';node.onclick=fn;return node;
};

export function inspectionChartAdmin(panel,request){
 const details=el('details',undefined,'inspection-meet-setup'),body=el('div'),status=el('p');
 status.setAttribute('role','status');
 const reload=button('Reload saved chart',load);
 details.append(el('summary','Teacher inspection chart · edit Meet links and view forms'),reload,status,body);
 details.ontoggle=()=>{if(details.open&&!body.children.length)void load();};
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
   body.replaceChildren(renderInspectionChart(data,{
    portraits:data.portraits,
    meet:(cell,{teacher,member,meet,formKey})=>{
     const input=el('input');input.type='url';input.value=meet||'';input.placeholder='Google Meet URL';input.setAttribute('aria-label','Meet link for '+teacher);
     const message=el('small');message.setAttribute('role','status');
     const save=button('Save Meet link',async()=>{
      save.disabled=input.disabled=true;
      try{
       await request({operation:'save-meet',slotKey:formKey,observer:member.name,meetURL:input.value.trim()});
       message.textContent=input.value.trim()?'Saved':'Removed';
      }catch(error){message.textContent=error.message;}
      finally{save.disabled=input.disabled=false;}
     });
     cell.append(input,save,message);
    },
    form:(cell,{formKey,member})=>{
     const link=el('a','View observation form','inspection-form-link');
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
