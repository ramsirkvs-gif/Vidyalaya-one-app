import {el,options,head,cell} from './cbse-ui.js';
import {printStudyMaterialRegister} from './cbse-study-material-print.js';

function control(parent,label,type='select'){
 const wrapper=el('label',label),input=el(type==='select'?'select':'input');
 if(type!=='select')input.type=type;
 input.setAttribute('aria-label',label);
 wrapper.append(input);
 parent.append(wrapper);
 return input;
}

export function renderStudyMaterial(parent,{read,save}){
 parent.dataset.studyMaterialWorkspace='true';
 const filters=el('div',undefined,'result-filters'),classInput=control(filters,'Class'),subject=control(filters,'Subject');
 options(classInput,[['X','Class X'],['XII','Class XII']],'X');
 options(subject,[['','Select subject']]);
 const status=el('p');
 status.setAttribute('role','status');
 const content=el('div');
 parent.append(el('h2','Study Material Distribution and Print for Sign/Upload'),filters,status,content);
 let sequence=0;
 async function load(){
  const ticket=++sequence,classId=classInput.value,subjectKey=subject.value;
  content.replaceChildren();
  status.textContent='Loading…';
  try{
   const data=await read({classId,subject:subjectKey});
   if(ticket!==sequence||!parent.isConnected)return;
   options(subject,[['','Select subject'],...data.subjects],subjectKey);
   status.textContent='';
   if(subject.value&&data.students)draw(data,classId,subjectKey);
  }catch(error){if(ticket===sequence)status.textContent=error.message;}
 }
 function changeScope(input){
  if(content.querySelector('form[data-portal-dirty="true"]')&&!confirm('Discard unsaved distribution changes?')){
   input.value=input.dataset.lastSelection||'';
   return;
  }
  input.dataset.lastSelection=input.value;
  if(input===classInput){
   options(subject,[['','Select subject']]);
   subject.dataset.lastSelection='';
  }
  void load();
 }
 classInput.dataset.lastSelection=classInput.value;
 classInput.onchange=()=>changeScope(classInput);
 subject.onchange=()=>changeScope(subject);

 function draw(data,classId,subjectKey){
  const form=el('form'),filters=el('div',undefined,'result-filters'),section=control(filters,'Section');
  const sections=[...new Set(data.students.map(student=>student.section))];
  options(section,[['','All sections'],...sections.map(value=>[value,value])]);
  const batchDate=control(filters,'Default handover date','date');
  batchDate.value=batchDate.max=data.today;
  const scroll=el('div',undefined,'table-scroll study-material-table'),table=el('table'),thead=el('thead'),body=el('tbody');
  head(thead,['Student','Section / roll','Distributed','Handover date','Saved by']);
  table.append(thead,body);
  scroll.append(table);
  const tally=el('p'),print=el('button','Print student signature sheet / Save PDF');
  print.type='button';
  print.onclick=()=>{
   if(changes().length){status.textContent='Save distribution changes before printing.';return;}
   const students=data.students.filter(student=>!section.value||student.section===section.value);
   if(!students.length)return;
   try{
    printStudyMaterialRegister({classId,subject:subject.selectedOptions[0].textContent,students,records:data.records});
   }catch(error){status.textContent=error.message;}
  };
  const entries=data.students.map(student=>{
   const saved=data.records[student.key]||{},row=body.insertRow();
   cell(row,student.name);
   cell(row,[student.section,student.roll].filter(Boolean).join(' · '));
   const state=el('select'),date=el('input');
   state.setAttribute('aria-label','Distributed for '+student.name);
   date.setAttribute('aria-label','Handover date for '+student.name);
   options(state,[...(saved.status?[]:[['','Not recorded']]),['yes','Yes'],['no','No']],saved.status||'');
   date.type='date';
   date.max=data.today;
   date.value=saved.date||'';
   date.disabled=state.value!=='yes';
   date.required=true;
   cell(row,'').append(state);
   cell(row,'').append(date);
   cell(row,saved.teacher||'—');
   state.onchange=()=>{
    date.disabled=state.value!=='yes';
    date.value=date.disabled?'':saved.date||batchDate.value||data.today;
    refresh();
   };
   date.onchange=refresh;
   return {row,student,saved,state,date};
  });
  function changes(){
   return entries.flatMap(({student,saved,state,date})=>{
    const value=state.value;
    const handover=value==='yes'?date.value:'';
    return value&&(value!==saved.status||handover!==(saved.date||''))?
     [{key:student.key,status:value,date:handover,expectedVersion:saved.version||0}]:[];
   });
  }
  function refresh(){
   let total=0,distributed=0;
   for(const {row,student,state} of entries){
    row.hidden=!!section.value&&section.value!==student.section;
    if(!row.hidden){total++;if(state.value==='yes')distributed++;}
   }
   tally.textContent=distributed+' of '+total+' marked distributed';
   print.disabled=!total;
   form.dataset.portalDirty=String(!!changes().length);
  }
  section.onchange=refresh;
  const sign=el('div',undefined,'result-filters'),teacher=control(sign,'Teacher'),pin=control(sign,'Personal PIN','password');
  options(teacher,[['','Select your name'],...data.teachers.map(({id,name})=>[id,name])]);
  teacher.required=pin.required=true;
  pin.pattern='[0-9]{3}';
  pin.maxLength=3;
  pin.inputMode='numeric';
  pin.autocomplete='off';
  const submit=el('button','Save distribution','primary');
  const upload=el('a','Upload signed distribution PDF in Google Drive','button');
  upload.href='https://drive.google.com/drive/folders/1OhWmofbDO02G8kaSnZu41PdSGQMOLl22?usp=sharing';
  upload.target='_blank';
  upload.rel='noopener noreferrer';
  const reportActions=el('div',undefined,'study-material-report-actions');
  reportActions.append(print,upload);
  form.append(filters,tally,reportActions,scroll,sign,submit);
  submit.disabled=!data.teachers.length;
  if(submit.disabled)status.textContent='No enabled teacher PIN is available.';
  content.replaceChildren(form);
  refresh();
  form.onsubmit=async event=>{
   event.preventDefault();
   if(submit.disabled)return;
   const pending=changes();
   if(!pending.length){status.textContent='Change at least one student’s status or handover date.';return;}
   const secret=pin.value;
   pin.value='';
   const controls=[classInput,subject,...form.elements].filter(input=>!input.disabled);
   controls.forEach(input=>{input.disabled=true;});
   status.textContent='Saving distribution…';
   try{
    await save({classId,subject:subjectKey,changes:pending,staffId:teacher.value,pin:secret});
   }catch(error){
    controls.forEach(input=>{input.disabled=false;});
    status.textContent=error.message;
    return;
   }
   classInput.disabled=subject.disabled=false;
   form.dataset.portalDirty='false';
   await load();
   if(!status.textContent)status.textContent='Distribution saved for '+pending.length+' '+(pending.length===1?'student.':'students.');
  };
 }
 void load();
}
