import {el} from './cbse-ui.js';

const button=(label,action)=>{
 const node=el('button',label);
 node.type='button';node.onclick=action;
 return node;
};

export function inspectionFormAdmin(panel,request){
 const details=el('details',undefined,'inspection-meet-setup'),links=el('div'),results=el('div'),message=el('p');
 message.setAttribute('role','status');
 details.append(el('summary','Observation forms · observer links and signed PDFs'),
  el('p','Everyone can open the same shared inspection page. Give each observer their own PIN to unlock their assigned forms. Generating a new PIN replaces the previous one.'),links);
 for(const member of panel){
  const row=el('div',undefined,'inspection-meet-editor'),label=el('label',member.title+' '+member.name),url=el('input');
  url.readOnly=true;url.hidden=true;url.setAttribute('aria-label','Observation link for '+member.name);
  label.append(url);row.append(label);
  const pinLabel=el('label','Observer PIN'),pin=el('input');
  pin.readOnly=true;pinLabel.hidden=true;pinLabel.append(pin);row.append(pinLabel);
  const create=button('Create observer link and PIN',async()=>{
   create.disabled=true;
   try{
    const result=await request({operation:'observer-form-link',observer:member.name});
    url.value=new URL('cbse-inspection-kv1.html#'+result.shareToken,location.href).href;
    pin.value=result.pin;pinLabel.hidden=false;
    url.hidden=false;url.focus();url.select();
    message.textContent='Share this PIN privately with '+member.title+' '+member.name+'.';
   }catch(error){message.textContent=error.message;}
   finally{create.disabled=false;}
  });
  row.append(create);links.append(row);
 }
 const load=button('Check saved forms and signed PDFs',async()=>{
  load.disabled=true;
  try{
   const {forms}=await request({operation:'list-forms'});
   const list=el('ul');
   for(const slot of forms){
    const row=el('li',slot.teacher+' · '+slot.observerLabel+' · P'+slot.period+' · '+(slot.saved?'Form saved':'Awaiting form'));
    if(slot.signed){
     const download=button('Download signed PDF',async()=>{
      download.disabled=true;
      try{
       const result=await request({operation:'download-signed-form',observer:slot.observer,slotKey:slot.key});
       const bytes=Uint8Array.from(atob(result.pdf),character=>character.charCodeAt(0));
       const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),link=el('a');
       link.href=url;link.download=slot.teacher.replace(/[^a-zA-Z0-9 -]/g,'')+'-signed-observation.pdf';link.click();
       setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch(error){message.textContent=error.message;}
      finally{download.disabled=false;}
     });
     row.append(' ',download);
    }
    list.append(row);
   }
   results.replaceChildren(forms.length?list:el('p','No saved classroom assignments.'));
  }catch(error){message.textContent=error.message;}
  finally{load.disabled=false;}
 });
 details.append(load,message,results);
 return details;
}
