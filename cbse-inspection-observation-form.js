import {el} from './cbse-ui.js';
import {classroomPages,inspectionTeacherFields} from './cbse-inspection-proforma-model.js';
import {miscProformae} from './cbse-inspection-misc-proforma.js';

const host=document.getElementById('inspection-form'),tools=host.querySelector('.proforma-tools'),status=document.getElementById('proforma-status');
const [shareToken,slotKey]=location.hash.slice(1).split(':');
const query=new URLSearchParams(location.search),principalMode=query.has('observer')&&query.has('slot');
const copy=!principalMode&&query.get('copy')==='1',mock=!copy&&query.get('mock')==='1',readOnly=copy;
let activeSlotKey=principalMode?query.get('slot'):slotKey;
async function request(operation,values={}){
 let payload={action:'inspection-form',shareToken,slotKey:activeSlotKey,observer:query.get('observer'),period:Number(query.get('period')),operation,...values};
 const headers={'Content-Type':'application/json'};
 if(copy){
  if(operation!=='read')throw Error('This copy is for printing.');
  payload={action:'inspection-share-read',operation:'blank-form',shareToken,observer:query.get('observer'),period:Number(query.get('period'))};
 }else if(principalMode){
  const {auth}=await import('./firebase-client.js');
  await auth.authStateReady();
  if(!auth.currentUser)throw Error('Sign in to the Principal Chamber to open this form.');
  headers.Authorization='Bearer '+await auth.currentUser.getIdToken();
  payload.principal=true;
 }
 const response=await fetch('/api/staff-access',{
  method:'POST',credentials:'omit',cache:'no-store',headers,body:JSON.stringify(payload)
 });
 if(response.status===413)throw Error('The saved form is too large for one request. Keep a copy of your text before retrying.');
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'The observation could not be saved.');
 return result;
}
const button=(label,action)=>{
 const control=el('button',label);control.type='button';control.onclick=action;return control;
};
async function openForm(){
 const data=await request('read'),{slot}=data;
 const canObserve=!readOnly&&!data.commentsReadOnly;
 let headerMessage='',observationMessage='';
 const editedHeader=new Set();
 const teacherName=el('input'),teacherPin=el('input');
 async function requestTeacher(operation,credentials,values={}){
  const response=await fetch('/api/staff-access',{
   method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'pin-submit',operation:'inspection-meet',meetOperation:operation,
    observer:slot.observer,period:slot.period,teacher:slot.teacher,...credentials,...values})
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'The lesson details could not be saved.');
  return result;
 }
 if(mock){data.values={};data.revision=0;}
 let revision=data.revision,headerRevision=data.headerRevision||0,dirty=false,headerDirty=false,saving=false,uploading=false;
 let editingComments=canObserve&&!revision;
 activeSlotKey=slot.key||activeSlotKey;
 const fields=new Map(),values={...data.values},teacherFields=inspectionTeacherFields(slot.kind);
 const back=el('a',principalMode?'← Back to Principal inspection planner':'← Back to main inspection page','proforma-back-link');
 back.href=principalMode?'./?open=inspection-kv1#principal-chamber':'cbse-inspection-kv1.html#'+shareToken;
 tools.append(back,el('h2',slot.teacher+' · '+slot.observerLabel),el('p','P'+slot.period+' · '+slot.time+' · '+slot.lesson));
 if(copy){
  const editable=el('a','Open editable observation form');
  const params=new URLSearchParams(query);params.delete('copy');
  editable.href=location.pathname+'?'+params+location.hash;
  tools.append(editable);
 }
 const upload=el('input'),uploadLabel=el('label','Signed PDF (up to 2 MB)'),uploaded=el('p');
 upload.type='file';upload.accept='application/pdf,.pdf';uploadLabel.append(upload);
 uploaded.textContent=data.signed?'Signed PDF submitted.':'';
 const saveHeader=button('Save lesson details',async()=>{
  if(saving||!headerDirty)return;
  const credentials=readTeacherCredentials();
  if(data.shared&&!credentials)return;
  saving=true;headerMessage='Saving lesson details…';sync();
  try{
   const header=Object.fromEntries([...editedHeader].map(key=>[key,values[key]]));
   const payload={values:header,expectedRevision:headerRevision};
   const result=data.shared
    ? await requestTeacher('save-details',credentials,{slotKey:activeSlotKey,...payload})
    : await request('save-header',payload);
   editedHeader.clear();headerDirty=false;
   applyTeacherDetails(result);headerMessage='Lesson details saved.';
  }catch(error){headerMessage=error.message;}
  finally{teacherPin.value='';saving=false;sync();}
 });
 const save=button('Save comments',async()=>{
  if(saving||!dirty)return;
  saving=true;observationMessage='Saving comments…';sync();
  try{
   const comments=Object.fromEntries(Object.entries(values).filter(([key])=>!Object.hasOwn(teacherFields,key)));
   const result=await request('save',{values:comments,expectedRevision:revision});
   revision=result.revision;dirty=false;editingComments=false;observationMessage='Observation saved.';
  }catch(error){observationMessage=error.message;}
  finally{saving=false;sync();}
 });
 const edit=button('Edit comments',()=>{
  editingComments=true;observationMessage='Editing comments. Save your changes when finished.';
  sync();
  const first=[...fields.entries()].find(([id,{field}])=>!Object.hasOwn(teacherFields,id)&&!field.disabled);
  first?.[1].field.focus();
 });
 const print=button('Print / Save as PDF',async()=>{
  continuation.replaceChildren();
  const printFields=slot.kind==='classroom'?classroomPages.flat():[];
  const printLayout=new Map(printFields.map(field=>[field.id,field]));
  for(const [key,{field,output,check}] of fields){
   if(check)continue;
   const value=String(values[key]||'');
   const layout=printLayout.get(key);
   const columns=layout?Math.max(5,Math.floor(layout.width/5)):80;
   const lines=layout?Math.max(1,Math.floor(layout.height/15)):12;
   const used=value.split('\n').reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/columns)),0);
   output.textContent=value;
   if(used>lines){
    if(!continuation.children.length)continuation.append(el('h2','Observation responses continued'),el('p','* Full responses from the proforma'));
    continuation.append(el('h3',field.getAttribute('aria-label')),el('p',value));
    output.textContent='*';
   }
  }
  try{await Promise.all([...sheets.querySelectorAll('img')].map(image=>image.decode()));window.print();}
  catch{observationMessage='The original form pages could not load. Reopen the form before printing.';sync();}
 });
 const send=button('Send signed PDF',async()=>{
  const file=upload.files[0];
  if(!file||uploading||dirty||headerDirty)return;
  if(file.size>2097152){observationMessage='Choose a signed PDF up to 2 MB.';sync();return;}
  uploading=true;sync();
  try{
   const pdf=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(Error('Could not read that PDF.'));
    reader.readAsDataURL(file);
   });
   await request('upload-signed',{pdf});
   upload.value='';uploaded.textContent='Signed PDF submitted to the Principal.';observationMessage='Signed copy sent.';
  }catch(error){observationMessage=error.message;}
  finally{uploading=false;sync();}
 });
 upload.onchange=sync;
 const header=el('section',undefined,'proforma-readable-header');
 const grid=el('div',undefined,'proforma-header-grid');
 header.append(el('h2','Part 1 · Lesson details'),grid);
 const editor=el('section',undefined,'proforma-comment-editor');
 if(data.shared)editor.classList.add('proforma-shared-observation');
 editor.append(el('h2','Part 2 · Observation'));
 if(data.shared&&!data.commentsReadOnly)editor.append(el('p','Observer: complete Part 2, save comments, then print the form.'));
 const headerStatus=el('span');headerStatus.setAttribute('role','status');
 const headerActions=el('div',undefined,'proforma-actions');
 if(!readOnly)headerActions.append(saveHeader,headerStatus);
 header.append(headerActions);
 tools.append(header);
 function readTeacherCredentials(){
  if(!data.shared)return null;
  if(!teacherName.value.trim()||!teacherPin.value){
   headerMessage='Enter your registered staff name and PIN below the lesson details.';
   (teacherName.value.trim()?teacherPin:teacherName).focus();
   sync();return null;
  }
  return {staffName:teacherName.value.trim(),pin:teacherPin.value};
 }
 function applyTeacherDetails(result){
  activeSlotKey=result.key||activeSlotKey;headerRevision=result.revision;
  for(const [key,value] of Object.entries(result.values||{})){
   if(!Object.hasOwn(teacherFields,key)||editedHeader.has(key))continue;
   values[key]=value;
   const {field,output}=fields.get(key);
   field.value=output.textContent=value;
  }
 }
 if(data.shared){
  const identity=el('div',undefined,'proforma-unlock'),nameLabel=el('label','Registered staff name'),pinLabel=el('label','Teacher PIN');
  teacherName.autocomplete='off';teacherPin.type='password';teacherPin.inputMode='numeric';teacherPin.autocomplete='off';
  nameLabel.append(teacherName);pinLabel.append(teacherPin);
  const load=button('Load saved details',async()=>{
   const credentials=readTeacherCredentials();
   if(!credentials||saving)return;
   saving=true;load.disabled=true;headerMessage='Loading saved lesson details…';sync();
   try{
    applyTeacherDetails(await requestTeacher('read-details',credentials,{slotKey:activeSlotKey}));
    headerMessage=editedHeader.size?'Saved details loaded. Your unsaved changes are still in the form.':'Saved lesson details loaded.';
   }catch(error){headerMessage=error.message;}
   finally{saving=false;load.disabled=false;teacherPin.value='';sync();}
  });
  identity.append(nameLabel,pinLabel,load);header.insertBefore(identity,headerActions);
 }
 const sheets=el('div',undefined,slot.kind==='classroom'?'proforma-sheets classroom-proforma':'proforma-sheets misc-proforma');
 const continuation=el('section',undefined,'proforma-continuation');
 host.append(editor,sheets,continuation);
 if(slot.kind==='classroom'){
  const original=el('a','Open original proforma PDF');
  original.href='cbse-inspection-classroom-original.pdf';original.target='_blank';original.rel='noopener';
  editor.append(original);
  values.teacher??=slot.teacher;values.designation??=slot.designation;values.period??=String(slot.period);
  values.date??='16/12/2026';values.date2??='16/12/2026';
  const groups={
   i:'3. Introduction to the lesson / topic',p:'4. Observations on the Lesson Plan',
   q:'5(i). Interaction between the teacher & the student',ict:'5(ii). Application of TLM & use of audio-visual aid including ICT',
   s:'5(iii). Involvement of the students',c:'7. Communication skills of the teacher in English and Hindi',
   n:'8. Observations on maintenance of notebooks and Records',b:'10. Areas which require improvement in the teacher',
   o:'11. Any other specific observation on the classroom teaching',m:'11. Classroom management',
   a:'11. Assessment',w:'12. Planning',t:'12. Instruction',r:'12. Classroom management',
   e:'12. Assessment',g:'13. Overall grading of the teacher',d:'14. Whether debriefing was done with the teacher after observation',
   v:'15. The level of improvement shown by the teacher after considering the suggestions given during the first inspection'
  };
  const sections=new Map();
  for(const [index,page] of classroomPages.entries()){
   const sheet=el('div',undefined,'proforma-classroom-page'),image=el('img');
   image.alt='KENDRIYA VIDYALAYA SANGATHAN · CLASSROOM OBSERVATION TOOL · Page '+(index+1);
   image.src='inspection-classroom-'+(index+1)+'.png';
   sheet.append(image);
   for(const field of page){
    const area=el('div',undefined,'proforma-overlay');
    area.style.cssText='left:'+(field.x/869*100)+'%;top:'+(field.y/1228*100)+'%;width:'+(field.width/869*100)+'%;height:'+(field.height/1228*100)+'%';
    const fixed=['teacher','designation','date','period'].includes(field.id);
    const basic=fixed||Object.hasOwn(teacherFields,field.id);
    const label=el('label');
    if(field.check)label.className='proforma-tick';
    addField(label,field.id,field.label,{check:field.check,multiline:!basic&&!field.check,fixed});
    const {field:control,output}=fields.get(field.id);
    const text=el('span',field.label);
    if(field.check)label.append(text);else label.prepend(text);
    if(basic)grid.append(label);
    else if(field.check||field.id==='planning'){
     const key=field.id==='planning'?'p':field.id.replace(/\d+$/,'');
     if(!sections.has(key)){
      const group=el('fieldset');
      group.append(el('legend',groups[key]));
      sections.set(key,group);editor.append(group);
     }
     sections.get(key).append(label);
    }else editor.append(label);
    if(!field.check&&!basic)control.rows=field.id==='suggestion'?6:3;
    area.append(output);sheet.append(area);
   }
   sheets.append(sheet);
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
      if(Object.hasOwn(teacherFields,cell.field)){
       const basic=el('label',teacherFields[cell.field]);
       addField(basic,cell.field,label);
       grid.append(basic);td.append(fields.get(cell.field).output);
      }else addField(td,cell.field,label,{multiline:true});
     }
    }
   }
   sheets.append(table);
  }
  editor.append(sheets);
 }
 const commentsActions=el('div',undefined,'proforma-page-save');
 const commentsStatus=el('span');commentsStatus.setAttribute('role','status');
 if(!mock){
  if(canObserve)commentsActions.append(save,edit);
  commentsActions.append(print,commentsStatus);
  editor.append(commentsActions);
 }
 if(canObserve&&!mock){
  const drive=el('a','Upload PDF · Observation KV 1 Itanagar · 16 Dec 2026','proforma-drive-link');
  drive.href='https://drive.google.com/drive/folders/1HCpdklfXXhjfUxw34QKKrRqsS0qykEC8?usp=sharing';
  drive.target='_blank';drive.rel='noopener noreferrer';
  editor.append(drive);
  const signed=el('details',undefined,'proforma-signed-upload');
  signed.append(el('summary','Upload a signed PDF'),uploadLabel,send,uploaded);
  editor.append(signed);
 }
 editor.append(back.cloneNode(true));
 dirty=canObserve&&!revision;
 status.hidden=true;
 if(data.shared)headerMessage='Enter your staff PIN to save Part 1.';
 observationMessage=copy?'Print this blank proforma or save it as a PDF.':
  data.commentsReadOnly?'Shared editing has closed. Open the assigned observer’s link to save Part 2.':
  mock?'Rehearsal only. Entries on this page are never saved.':
  revision?'Saved observation loaded.':'Save comments before printing.';
 sync();
 function addField(parent,id,label,{check=false,multiline=false,fixed=false}={}){
  const field=el(multiline?'textarea':'input'),output=el('span',undefined,'proforma-print-value');
  field.setAttribute('aria-label',label);
  if(Object.hasOwn(teacherFields,id)&&!mock)field.title='Basic lesson details';
  if(check){field.type='checkbox';field.checked=values[id]===true;}
  else field.value=values[id]||'';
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
   if(Object.hasOwn(teacherFields,id)){editedHeader.add(id);headerDirty=true;headerMessage='Unsaved lesson details.';}
   else{dirty=true;observationMessage='Unsaved comments.';}
   sync();
  };
  render();parent.append(field,output);
 }
 function sync(){
  save.disabled=saving||!dirty||uploading;
  edit.hidden=!revision||editingComments;
  edit.disabled=saving||uploading;
  saveHeader.disabled=(!canObserve&&!data.shared)||saving||!headerDirty||uploading;
  print.disabled=saving||dirty||headerDirty||canObserve&&!revision||uploading;
  upload.disabled=!revision||dirty||headerDirty||saving||uploading;
  send.disabled=upload.disabled||!upload.files.length;
  for(const [id,{field,fixed}] of fields){
   const editable=Object.hasOwn(teacherFields,id)?canObserve||data.shared:canObserve&&editingComments;
   field.disabled=fixed||!editable||saving||uploading;
  }
  teacherName.disabled=teacherPin.disabled=saving||uploading;
  headerStatus.textContent=headerMessage;
  commentsStatus.textContent=observationMessage;
 }
 window.addEventListener('beforeunload',event=>{if(!mock&&(dirty||headerDirty||saving||uploading)){event.preventDefault();event.returnValue='';}});
}
openForm().catch(error=>{status.textContent=error.message;});
