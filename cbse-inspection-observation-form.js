import {el} from './cbse-ui.js';
import {classroomPages,inspectionTeacherFields} from './cbse-inspection-proforma-model.js';
import {miscProformae} from './cbse-inspection-misc-proforma.js';

const host=document.getElementById('inspection-form'),tools=host.querySelector('.proforma-tools'),status=document.getElementById('proforma-status');
const [shareToken,slotKey]=location.hash.slice(1).split(':');
const query=new URLSearchParams(location.search),preview=query.has('observer')&&query.has('slot');
const copy=!preview&&query.get('copy')==='1',mock=!copy&&query.get('mock')==='1',readOnly=preview||copy;
let observerPIN='',activeSlotKey=slotKey;
async function request(operation,values={}){
 let payload={action:'inspection-form',shareToken,slotKey:activeSlotKey,pin:observerPIN,observer:query.get('observer'),period:Number(query.get('period')),operation,...values};
 const headers={'Content-Type':'application/json'};
 if(copy){
  if(operation!=='read')throw Error('This copy is for printing.');
  payload={action:'inspection-share-read',operation:'blank-form',shareToken,observer:query.get('observer'),period:Number(query.get('period'))};
 }else if(preview){
  if(operation!=='read')throw Error('Principal preview is read-only.');
  const {auth}=await import('./firebase-client.js');
  await auth.authStateReady();
  if(!auth.currentUser)throw Error('Sign in to the Principal Chamber to view this form.');
  headers.Authorization='Bearer '+await auth.currentUser.getIdToken();
  payload={action:'inspection-observation',inspection:'itanagar',operation:'form-preview',observer:query.get('observer'),slotKey:query.get('slot')};
 }
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',headers,body:JSON.stringify(payload)
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'The observation could not be saved.');
 return result;
}
const button=(label,action)=>{
 const control=el('button',label);control.type='button';control.onclick=action;return control;
};
async function openForm(){
 const data=await request('read'),{slot}=data;
 if(mock){data.values={};data.revision=0;}
 let revision=data.revision,headerRevision=data.headerRevision||0,dirty=false,headerDirty=false,saving=false,uploading=false;
 activeSlotKey=slot.key||activeSlotKey;
 const fields=new Map(),values={...data.values},teacherFields=inspectionTeacherFields(slot.kind),pageSaves=[];
 const back=el('a',preview?'Back to Principal inspection planner':'Back to inspection schedule');
 back.href=preview?'./?open=inspection-kv1#principal-chamber':'cbse-inspection-kv1.html#'+shareToken;
 tools.append(back,el('h2',slot.teacher+' · '+slot.observerLabel),el('p','P'+slot.period+' · '+slot.time+' · '+slot.lesson));
 const controls=el('div',undefined,'proforma-actions'),upload=el('input'),uploadLabel=el('label','Signed PDF (up to 2 MB)'),uploaded=el('p');
 upload.type='file';upload.accept='application/pdf,.pdf';uploadLabel.append(upload);
 uploaded.textContent=data.signed?'Signed PDF submitted.':'';
 const saveHeader=button('Save lesson details',async()=>{
  if(saving||!headerDirty)return;
  saving=true;status.textContent='Saving lesson details…';sync();
  try{
   const header=Object.fromEntries(Object.entries(values).filter(([key])=>Object.hasOwn(teacherFields,key)));
   const result=await request('save-header',{values:header,expectedRevision:headerRevision});
   headerRevision=result.revision;headerDirty=false;status.textContent='Lesson details saved.';
  }catch(error){status.textContent=error.message;}
  finally{saving=false;sync();}
 });
 const save=button('Save comments',async()=>{
  if(saving||!dirty)return;
  saving=true;status.textContent='Saving comments…';sync();
  try{
   const comments=Object.fromEntries(Object.entries(values).filter(([key])=>!Object.hasOwn(teacherFields,key)));
   const result=await request('save',{values:comments,expectedRevision:revision});
   revision=result.revision;dirty=false;status.textContent='Observation saved.';
  }catch(error){status.textContent=error.message;}
  finally{saving=false;sync();}
 });
 const print=button('Print / Save as PDF',async()=>{
  continuation.replaceChildren();
  if(slot.kind==='classroom'){
   for(const field of classroomPages.flat()){
    if(field.check)continue;
    const value=String(values[field.id]||'');
    const columns=Math.max(5,Math.floor(field.width/5));
    const lines=Math.max(1,Math.floor(field.height/15));
    const used=value.split('\n').reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/columns)),0);
    const {output}=fields.get(field.id);
    output.textContent=value;
    if(used>lines){
     if(!continuation.children.length)continuation.append(el('h2','Observation responses continued'),el('p','* Full responses from the proforma'));
     continuation.append(el('h3',field.label),el('p',value));
     output.textContent='*';
    }
   }
  }
  try{await Promise.all([...sheets.querySelectorAll('img')].map(image=>image.decode()));window.print();}
  catch{status.textContent='The original form pages could not load. Reopen the form before printing.';}
 });
 const send=button('Send signed PDF',async()=>{
  const file=upload.files[0];
  if(!file||uploading||dirty||headerDirty)return;
  if(file.size>2097152){status.textContent='Choose a signed PDF up to 2 MB.';return;}
  uploading=true;sync();
  try{
   const pdf=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(Error('Could not read that PDF.'));
    reader.readAsDataURL(file);
   });
   await request('upload-signed',{pdf});
   upload.value='';uploaded.textContent='Signed PDF submitted to the Principal.';status.textContent='Signed copy sent.';
  }catch(error){status.textContent=error.message;}
  finally{uploading=false;sync();}
 });
 upload.onchange=sync;
 if(!mock){if(readOnly)controls.append(print);else controls.append(...(slot.kind==='classroom'?[]:[saveHeader]),save,print,uploadLabel,send,uploaded);}
 tools.append(controls);
 function appendPageSave(){
  if(readOnly||mock)return;
  const bar=el('div',undefined,'proforma-page-save');
  const control=button('Save comments',()=>save.click()),message=el('span');
  message.setAttribute('role','status');bar.append(control,message);pageSaves.push({control,message});sheets.append(bar);
 }
 const sheets=el('div',undefined,slot.kind==='classroom'?'proforma-sheets classroom-proforma':'proforma-sheets misc-proforma');
 const continuation=el('section',undefined,'proforma-continuation');
 host.append(sheets,continuation);
 if(slot.kind==='classroom'){
  const original=el('a','Open original proforma PDF');
  original.href='cbse-inspection-classroom-original.pdf';original.target='_blank';original.rel='noopener';
  tools.append(original);
  values.teacher??=slot.teacher;values.designation??=slot.designation;values.period??=String(slot.period);
  values.date??='16/12/2026';values.date2??='16/12/2026';
  const header=el('section',undefined,'proforma-readable-header');
  header.append(el('h2','Basic lesson details'));
  const grid=el('div',undefined,'proforma-header-grid');
  const headerFields=classroomPages[0].filter(field=>['teacher','designation','date','period'].includes(field.id)||Object.hasOwn(teacherFields,field.id));
  for(const field of headerFields){
   const label=el('label',field.label);
   addField(label,field.id,field.label,{fixed:!Object.hasOwn(teacherFields,field.id)});
   grid.append(label);
  }
  header.append(grid);
  if(!readOnly&&!mock)header.append(saveHeader);
  tools.append(header);
  for(const [index,page] of classroomPages.entries()){
   const sheet=el('div',undefined,'proforma-classroom-page'),image=el('img');
   image.alt='KENDRIYA VIDYALAYA SANGATHAN · CLASSROOM OBSERVATION TOOL · Page '+(index+1);
   image.src='inspection-classroom-'+(index+1)+'.png';
   sheet.append(image);
   if(index===0)sheet.classList.add('proforma-first-page');
   for(const field of page){
    const area=el('div',undefined,'proforma-overlay');
    area.style.cssText='left:'+(field.x/869*100)+'%;top:'+(field.y/1228*100)+'%;width:'+(field.width/869*100)+'%;height:'+(field.height/1228*100)+'%';
    if(index===0&&fields.has(field.id))area.append(fields.get(field.id).output);
    else addField(area,field.id,field.label,{check:field.check,multiline:field.height>24});
    sheet.append(area);
   }
   sheets.append(sheet);appendPageSave();
  }
 }else{
  values[slot.kind==='library'?'m1_0_2':'m0_1_0']??=slot.teacher;
  if(slot.kind!=='library')values.m0_2_0??=slot.lesson+' · P'+slot.period;
  for(const block of miscProformae[slot.kind]){
   if(block.text!==undefined){sheets.append(el('p',block.text,'proforma-original-text'));continue;}
   const table=el('table');
   if(block.signatures)table.className='proforma-signatures';
   for(const row of block.table){
    const tr=table.insertRow();
    for(const cell of row){
     const td=tr.insertCell();td.colSpan=cell.span;
     for(const text of cell.paragraphs)if(text)td.append(el('div',text,'proforma-original-text'));
     if(cell.field){
      const label=cell.paragraphs.filter(Boolean).join(' ')||row.flatMap(part=>part.paragraphs).filter(Boolean).join(' ');
      addField(td,cell.field,label,{multiline:cell.field.startsWith('m1_')});
     }
    }
   }
   sheets.append(table);
  }
  appendPageSave();
 }
 dirty=!readOnly&&!revision;
 status.textContent=copy?'Print this observation form or save it as a PDF to sign.':mock?'Rehearsal only. Entries on this page are never saved.':preview?'Principal preview · '+(revision?'Saved observation':'Blank proforma'):revision?'Saved observation loaded.':'Save lesson details and comments before printing.';
 sync();
 function addField(parent,id,label,{check=false,multiline=false,fixed=false}={}){
  const field=el(multiline?'textarea':'input'),output=el('span',undefined,'proforma-print-value');
  field.setAttribute('aria-label',label);
  if(Object.hasOwn(teacherFields,id)&&!mock)field.title='Basic details saved by the teacher';
  if(check){field.type='checkbox';field.checked=values[id]===true;}
  else{field.value=values[id]||'';field.maxLength=2500;}
  fields.set(id,{field,output,check,fixed});
  const render=()=>{output.textContent=check?(field.checked?'✓':''):field.value;};
  field.oninput=()=>{
   values[id]=check?field.checked:field.value;
   if(check&&field.checked&&/^[gdv]\d$/.test(id)){
    for(const [other,entry] of fields)if(other!==id&&other[0]===id[0]&&/^[gdv]\d$/.test(other)){
     entry.field.checked=false;entry.output.textContent='';values[other]=false;
    }
   }
   render();
   if(Object.hasOwn(teacherFields,id)){headerDirty=true;status.textContent='Unsaved lesson details.';}
   else{dirty=true;status.textContent='Unsaved comments.';}
   sync();
  };
  render();parent.append(field,output);
 }
 function sync(){
  save.disabled=saving||!dirty||uploading;
  saveHeader.disabled=saving||!headerDirty||uploading;
  print.disabled=saving||dirty||headerDirty||!readOnly&&!revision||uploading;
  upload.disabled=!revision||dirty||headerDirty||saving||uploading;
  send.disabled=upload.disabled||!upload.files.length;
  for(const {field,fixed} of fields.values())field.disabled=fixed||readOnly&&!mock||saving||uploading;
  for(const {control,message} of pageSaves){
   control.disabled=save.disabled;
   message.textContent=status.textContent;
  }
 }
 window.addEventListener('beforeunload',event=>{if(!mock&&(dirty||headerDirty||saving||uploading)){event.preventDefault();event.returnValue='';}});
}
if(readOnly){
 openForm().catch(error=>{status.textContent=error.message;});
}else{
 const unlock=el('form',undefined,'proforma-unlock'),label=el('label','Observer PIN'),pin=el('input');
 pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.pattern='[0-9]{8}';pin.maxLength=8;pin.required=true;
 label.append(pin);
 const submit=el('button','Open observation form');submit.type='submit';
 unlock.append(label,submit);
 tools.append(unlock);
 status.textContent='Enter the PIN issued by the Principal for the observer assigned to this row.';
 unlock.onsubmit=async event=>{
  event.preventDefault();
  submit.disabled=true;observerPIN=pin.value;status.textContent='Opening observation form…';
  try{await openForm();unlock.remove();}
  catch(error){observerPIN='';status.textContent=error.message;pin.focus();}
  finally{submit.disabled=false;pin.value='';}
 };
}
