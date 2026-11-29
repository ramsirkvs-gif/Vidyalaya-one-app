import {el,options} from './cbse-ui.js';
import {rollTimestamp} from './cbse-roll-call-time.js';
import {ATTENDANCE_TASK_TITLE,ATTENDANCE_MONTHS} from './cbse-task-attendance-model.js';

async function evidenceFile(file){
 if(!file)return undefined;
 if(file.size>2_500_000)throw Error('Choose a PDF, JPEG or PNG up to 2.5 MB.');
 const encoded=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('The file could not be read.'));
  reader.readAsDataURL(file);
 });
 return {name:file.name,encoded};
}

export async function openAttendanceTask(host,{principal,request,button,field,form,run,discard,back,message,portrait}){
 const card=el('section',undefined,'task-card'),content=el('div');
 host.replaceChildren(button('Back to task list',back),card);
 card.append(el('h2','Task 6 — '+ATTENDANCE_TASK_TITLE),el('p','Cumulative attendance through 31 October and 29 November 2026'));
 const send=(operation,values={})=>request({action:principal?'task-principal':'task-read',operation,...values},principal);
 const pinSend=(taskOperation,staffId,pin,values={})=>request({action:'pin-submit',operation:'task-manager',taskOperation,staffId,pin,...values});
 let folder;
 function draw(data,staffId=''){
  folder=data.folder;
  content.replaceChildren(el('p','Students below '+data.threshold+'% in either report. A dash means the student was not listed in that month’s low-attendance report.'));
  for(const [title,classes] of [['Part A · Classes X and XII',['X','XII']],['Part B · Classes IX and XI',['IX','XI']]]){
   const group=el('details'),rows=data.rows.filter(row=>classes.includes(row.classId));group.open=rows.length>0;
   group.append(el('summary',title+' · '+rows.length+' students'));content.append(group);
   if(!rows.length)group.append(el('p','No students in this view.'));
   for(const student of rows){
    const record=el('details',undefined,'task6-student'),strip=el('summary',undefined,'portfolio-student-strip'),copy=el('span',undefined,'portfolio-student-copy');
    copy.append(el('strong',student.name),el('small',student.classId+'-'+student.section+' · Roll '+student.roll),
     el('small',student.months.map((value,index)=>ATTENDANCE_MONTHS[index]+' '+(value===null?'—':value.toFixed(1)+'%')).join(' · ')));
    strip.append(portrait(student.name),copy,el('span','›','portfolio-student-arrow'));
    const graph=el('ul',undefined,'portfolio-progress-graph');
    student.months.forEach((value,index)=>{
     const line=el('li'),track=el('span',undefined,'portfolio-progress-track'),bar=el('span');
     line.append(el('span',ATTENDANCE_MONTHS[index]),el('strong',value===null?'—':value.toFixed(1)+'%'));
     if(value!==null){bar.style.width=value+'%';if(value<data.threshold)bar.style.background='#92283b';track.append(bar);line.append(track);}
     graph.append(line);
    });
    record.append(strip,graph,el('p','CT / Co-CT · '+(student.teachers.join(' / ')||'Assignment pending')));
    if(student.updates.length)record.append(el('h4','Recorded actions and comments'));
    for(const update of student.updates){
     const note=el('section',undefined,'task-card');
     note.append(el('strong',update.teacher+' · '+rollTimestamp(update.at)));
     const action=[...new Set([update.actionTaken,update.comment].filter(Boolean))].join('\n');
     if(action)note.append(el('p','Action taken / comment · '+action,'task6-action-note'));
     const attachments=Array.isArray(update.evidence)?update.evidence:update.evidence?[update.evidence]:[];
     for(const evidence of attachments){
      const line=el('p'),link=el('a',evidence.name);
      link.href=evidence.url;link.target='_blank';link.rel='noopener noreferrer';line.append(link);note.append(line);
     }
     record.append(note);
    }
    if(staffId)record.append(entryForm(student,staffId,record));
    if(principal&&!student.updates.length)record.append(el('p','Action taken / comment · Pending'));
    group.append(record);
   }
  }
 }
 function entryForm(student,id,record){
  const editor=form(),action=field(editor,'Action taken / comment','attendance6-action','textarea');
  action.maxLength=1500;
  const evidence=field(editor,'Optional evidence · parent letters, home-visit photos or other records','attendance6-evidence','file');
  evidence.accept='.pdf,.jpg,.jpeg,.png';evidence.multiple=true;evidence.disabled=!folder;
  if(folder)editor.append(el('p','PDF, JPEG or PNG. Up to five files, 2.5 MB total.'));
  if(!folder)editor.append(el('p','Evidence upload opens when the Principal sets the Drive folder.'));
  const pin=field(editor,'Personal PIN to save','attendance6-save-pin','password');pin.required=true;pin.inputMode='numeric';pin.autocomplete='off';
  editor.append(el('button','Save attendance update'));
  const entryId=crypto.randomUUID();
  editor.onsubmit=event=>{event.preventDefault();const secret=pin.value;pin.value='';run(async()=>{
   const files=[...evidence.files];
   if(files.length>5||files.reduce((sum,file)=>sum+file.size,0)>2_500_000)throw Error('Choose up to five evidence files, 2.5 MB total.');
   const attachments=await Promise.all(files.map(evidenceFile));
   await pinSend('attendance6-save',id,secret,{studentKey:student.key,entryId,actionTaken:action.value,evidence:attachments});
   editor.dataset.portalDirty='false';
   const data=await pinSend('attendance6-read',id,secret);
   draw(data,id);
   const selected=[...content.querySelectorAll('.task6-student')].find(item=>item.dataset.studentKey===student.key);
   if(selected){selected.open=true;selected.scrollIntoView({block:'start'});}
   message('Attendance update saved.');
  });};
  record.dataset.studentKey=student.key;
  return editor;
 }
 if(principal){
  const state=await send('attendance6-read');
  const settings=form(),file=field(settings,'October and November attendance CSV','attendance6-csv','file');
  file.accept='.csv,text/csv';
  const pdfs=field(settings,'KVS low-attendance reports (all eight PDFs)','attendance6-pdfs','file');
  pdfs.accept='.pdf,application/pdf';pdfs.multiple=true;
  const threshold=field(settings,'Low attendance threshold (%)','attendance6-threshold','number',String(state.threshold));
  threshold.min='0.01';threshold.max='100';threshold.step='0.01';
  const drive=field(settings,'Attendance evidence Google Drive folder link','attendance6-folder','url',state.folder?'https://drive.google.com/drive/folders/'+state.folder:'');
  async function update(operation,values){
   await send(operation,values);settings.dataset.portalDirty='false';await openAttendanceTask(host,{principal,request,button,field,form,run,discard,back,message,portrait});
  }
  settings.append(el('p','Select all eight original KVS reports and choose Import KVS PDFs. For a CSV, use Class, Section, Roll or Name, October and November.'));
  settings.append(button('Import KVS PDFs',async()=>{
   const {readLowAttendanceReports}=await import('./cbse-task-attendance-pdf.js');
   const csv=await readLowAttendanceReports(pdfs.files);
   await update('attendance6-import',{csv,threshold:Number(threshold.value)});
  }));
  settings.append(button('Import attendance CSV',async()=>{
   if(!file.files[0])throw Error('Choose the attendance CSV.');
   if(file.files[0].size>150000)throw Error('Choose an attendance CSV up to 150 KB.');
   await update('attendance6-import',{csv:await file.files[0].text(),threshold:Number(threshold.value)});
  }),button('Save Drive folder',()=>update('attendance6-folder',{folder:drive.value})),
  button(state.published?'Stop publishing Task 6':'Publish Task 6',()=>update(state.published?'attendance6-unpublish':'attendance6-publish')));
  card.append(el('p',state.published?'Published for assigned CTs and Co-CTs':'Draft · awaiting publication'),settings,content);
  draw(state);return;
 }
 const {published,teachers}=await send('attendance6-directory');
 if(!published){card.append(el('p','Task 6 is awaiting publication.'));return;}
 const login=form(),staff=field(login,'Select your name','attendance6-staff','select'),pin=field(login,'Personal PIN','attendance6-pin','password');
 options(staff,[['','Choose your name'],...teachers.map(({id,name})=>[id,name])]);
 staff.required=pin.required=true;pin.inputMode='numeric';pin.autocomplete='off';
 login.append(el('button','Open assigned attendance cases'));
 login.onsubmit=event=>{event.preventDefault();if(content.querySelector('form[data-portal-dirty=true]')&&!discard())return;const id=staff.value,secret=pin.value;pin.value='';run(async()=>{
  draw(await pinSend('attendance6-read',id,secret),id);login.dataset.portalDirty='false';
 });};
 card.append(login,content);
}
