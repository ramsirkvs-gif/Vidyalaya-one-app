import {attendanceRemarksBox} from './cbse-attendance-remarks.js';
import {renderTaskStudentSearch} from './cbse-task-student-search.js';
import {markStudentPhoto,observeStudentPhotos} from './cbse-student-photo.js';
import {el,options} from './cbse-ui.js';
import {rollTimestamp} from './cbse-roll-call-time.js';
import {ATTENDANCE_COMMENT_WORD_LIMIT,attendanceCommentWords,ATTENDANCE_EVIDENCE_LIMIT,ATTENDANCE_EVIDENCE_MB,ATTENDANCE_TASK_TITLE,ATTENDANCE_MONTHS,attendanceChangeCounts,novemberAttendanceText,savedAcademicAttendanceText} from './cbse-task-attendance-model.js';

async function showPDFPages(dialog,preview,blob,name){
 const status=el('p','Loading PDF…'),pages=el('div',undefined,'task6-document-toolbar');
 const previous=el('button','Previous page'),next=el('button','Next page');
 status.setAttribute('role','status');
 for(const control of [previous,next]){control.type='button';control.disabled=true;}
 pages.append(previous,status,next);
 preview.before(pages);
 let pdf,page=1;
 const closed=()=>!dialog.open;
 dialog.addEventListener('close',()=>{void pdf?.close().catch(()=>{});},{once:true});
 async function render(){
  previous.disabled=next.disabled=true;
  status.textContent='Loading page '+page+'…';
  try{
   const canvas=await pdf.canvas(page);
   if(closed())return;
   canvas.setAttribute('aria-label','Page '+page+' of '+name);
   preview.replaceChildren(canvas);
   preview.scrollTop=0;
   status.textContent='Page '+page+' of '+pdf.pages;
  }catch{
   if(!closed())status.textContent='This page could not be shown. Open the PDF in a new tab or download it.';
  }finally{
   previous.disabled=page<=1;
   next.disabled=page>=pdf.pages;
  }
 }
 try{
  const {openMCQDocument}=await import('./cbse-mcq-pdf.js');
  if(closed())return;
  pdf=await openMCQDocument(blob);
  if(closed()){await pdf.close();return;}
  previous.onclick=()=>{page--;void render();};
  next.onclick=()=>{page++;void render();};
  await render();
 }catch{
  if(!closed())status.textContent='This PDF could not be previewed. Open it in a new tab or download it.';
 }
}

function showDocument({name,blob}){
 const dialog=el('dialog',undefined,'task6-document-dialog');
 const title=el('strong',name),toolbar=el('div',undefined,'task6-document-toolbar');
 dialog.setAttribute('aria-label',name);
 const url=URL.createObjectURL(blob);
 const download=el('a','Download'),close=el('button','Close');
 download.href=url;download.download=name;
 close.type='button';close.onclick=()=>dialog.close();
 toolbar.append(title,download,close);
 const isPDF=blob.type==='application/pdf';
 const preview=el(isPDF?'div':'img',undefined,'task6-document-preview');
 if(isPDF){
  preview.classList.add('task6-pdf-pages');
  const open=el('a','Open PDF in new tab');
  open.href=url;open.target='_blank';open.rel='noopener noreferrer';
  toolbar.insertBefore(open,close);
 }else{preview.alt=name;preview.src=url;}
 dialog.append(toolbar,preview);
 dialog.addEventListener('close',()=>{dialog.remove();URL.revokeObjectURL(url);},{once:true});
 document.body.append(dialog);dialog.showModal();close.focus();
 if(isPDF)void showPDFPages(dialog,preview,blob,name);
}

async function evidenceFile(file){
 if(!file)return undefined;
 if(file.size>ATTENDANCE_EVIDENCE_LIMIT)throw Error(`Choose a PDF, JPEG or PNG up to ${ATTENDANCE_EVIDENCE_MB} MB.`);
 const encoded=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('The file could not be read.'));
  reader.readAsDataURL(file);
 });
 return {name:file.name,encoded};
}

export function attendanceFigures(months,novemberOnly,threshold=75,missingLabel='—'){
 const panel=el('div'),graph=el('ul',undefined,'portfolio-progress-graph');
 graph.setAttribute('aria-label','Cumulative attendance');
 ATTENDANCE_MONTHS.forEach((label,index)=>{
  const value=months?.[index],available=Number.isFinite(value);
  const line=el('li');
  line.append(el('span',label),el('strong',available?value+'%':missingLabel));
  if(available){
   const track=el('span',undefined,'portfolio-progress-track'),bar=el('span');
   track.setAttribute('aria-hidden','true');
   bar.style.width=value+'%';
   if(value<threshold)bar.style.background='#92283b';
   track.append(bar);line.append(track);
  }
  graph.append(line);
 });
 panel.append(graph,el('p','November only (1–29 Nov) · '+novemberAttendanceText(novemberOnly)));
 return panel;
}

export async function openAttendanceTask(host,{principal,request,button,field,form,run,withStaffViewing,back,message,portrait}){
 const card=el('section',undefined,'task-card'),content=el('div'),studentSearch=el('section',undefined,'task-card'),period=el('p');
 studentSearch.hidden=true;
 host.replaceChildren(button('Back to task list',back),card);
 card.append(el('h2','Task 6 — '+ATTENDANCE_TASK_TITLE),period,studentSearch);
 const send=(operation,values={})=>request({action:principal?'task-principal':'task-read',operation,...values},principal);
 const pinSend=(taskOperation,staffId,pin,values={})=>request({action:'pin-submit',operation:'task-manager',taskOperation,staffId,pin,...values});
 const readStaff=()=>send('attendance6-staff-read');
 let evidenceFolderUrl;
 observeStudentPhotos(card,()=>({enabled:card.isConnected,revision:0,
  fetch:studentKeys=>send('attendance6-photos',{studentKeys})}));
 function draw(data){
  const findCase=new Map();
  renderTaskStudentSearch(studentSearch,data.rows,{field,button,
   portrait:student=>markStudentPhoto(portrait(student.name),student.key,'avatar'),
   detail:student=>student.classId+'-'+student.section,afterStrip:student=>attendanceRemarksBox(student.updates),open:student=>findCase.get(student.key)?.(student.key)});
  evidenceFolderUrl=data.evidenceFolderUrl||(principal&&data.folder?'https://drive.google.com/drive/folders/'+data.folder:null);
  period.textContent=data.december?'Cumulative attendance through 7 December 2026':'Cumulative attendance through 31 October and 29 November 2026';
  content.replaceChildren(el('p',data.december?'Students below 75% in the Class X and XII KVS reports.':'Students below '+data.threshold+'% in either report. A dash means the student was not listed in that month’s low-attendance report.'));
  for(const [title,classes] of [['Part A · Classes X and XII',['X','XII']],['Part B · Classes IX and XI',['IX','XI']]]){
   if(data.december&&classes.includes('IX'))continue;
   const group=el('details'),rows=data.rows.filter(row=>classes.includes(row.classId));group.open=rows.length>0;
   group.append(el('summary',title+' · '+rows.length+' students'));content.append(group);
   if(!rows.length)group.append(el('p','No students in this view.'));
   for(const classId of classes){
    const students=rows.filter(row=>row.classId===classId);
    const standard=el('details',undefined,'task6-class');standard.open=true;
    standard.append(el('summary','Class '+classId+' · '+students.length+' students'));
    if(!students.length)standard.append(el('p','No students in this view.'));
    group.append(standard);
    for(const section of [...new Set(students.map(student=>student.section))].sort()){
     const inSection=students.filter(student=>student.section===section);
     const {classTeachers=[],coClassTeachers=[]}=inSection[0];
     const sectionGroup=el('details',undefined,'task6-section');
     const strip=el('summary',undefined,'task6-section-strip');
     strip.append(el('strong','Class '+classId+'-'+section+' · '+inSection.length+' students'),
      el('small','CT · '+(classTeachers.join(' / ')||'Assignment pending')),
      el('small','Co-CT · '+(coClassTeachers.join(' / ')||'Assignment pending')));
     const trend=attendanceChangeCounts(inSection),comparison=el('span',undefined,'task6-section-trend');
     comparison.append(el('strong','Cumulative change · November vs October'));
     for(const [key,label] of [['improved','Improved'],['decreased','Decreased'],['unchanged','Unchanged'],['missing','One figure missing']]){
      if(key==='missing'&&!trend.missing)continue;
      comparison.append(el('span',label+' '+trend[key],'task6-trend-'+key));
     }
     if(!data.december)strip.append(comparison);
     sectionGroup.append(strip);
     function loadStudents(){
      if(sectionGroup.childElementCount>1)return;
      const list=el('div');
      if(principal&&!data.december){
       const advisory=el('details',undefined,'task-card');
       advisory.prepend(el('summary','Advisory letter for CT and Co-CT'));
       advisory.append(button('View / download advisory PDF',async()=>{
        const {createAttendanceAdvisoryPDF}=await import('./cbse-task-report-pdf.js');
        showDocument(await createAttendanceAdvisoryPDF({classSection:classId+'-'+section,classTeachers,coClassTeachers,
         students:inSection,trend,threshold:data.threshold}));
       }));
       list.append(advisory);
      }
      for(const student of inSection)list.append(drawStudent(student,data.threshold));
      sectionGroup.append(list);
     }
     sectionGroup.addEventListener('toggle',()=>{if(sectionGroup.open)loadStudents();});
     function openCase(key){
      group.open=standard.open=sectionGroup.open=true;
      loadStudents();
      const record=[...sectionGroup.querySelectorAll('.task6-student')].find(student=>student.dataset.studentKey===key);
      if(!record)return;
      record.open=true;
      record.querySelector('summary')?.focus({preventScroll:true});
      record.scrollIntoView({block:'start'});
     }
     for(const student of inSection)findCase.set(student.key,openCase);
     if(inSection.some(student=>student.key===data.openStudent)){sectionGroup.open=true;loadStudents();}
     standard.append(sectionGroup);
    }
   }
  }
 }
  function drawStudent(student,threshold){
    const record=el('details',undefined,'task6-student'),strip=el('summary',undefined,'portfolio-student-strip'),copy=el('span',undefined,'portfolio-student-copy');
    copy.append(el('strong',student.name),el('small',student.classId+'-'+student.section+' · Roll '+student.roll),
     el('small',Number.isFinite(student.decemberPercentage)?'Through 7 December 2026 · '+student.decemberPercentage+'%':'Cumulative · '+student.months.map((value,index)=>ATTENDANCE_MONTHS[index]+' '+(value===null?'—':value+'%')).join(' · ')));
    const remarks=attendanceRemarksBox(student.updates);
    if(remarks)copy.append(remarks);
    strip.append(markStudentPhoto(portrait(student.name),student.key,'avatar'),copy,el('span','›','portfolio-student-arrow'));
    const noticeActions=el('div',undefined,'task6-evidence-actions');
    noticeActions.append(button('View / download parent notice PDF',async()=>{
     const {createParentAttendanceNoticePDF}=await import('./cbse-task-report-pdf.js');
     const read=()=>send('attendance6-notice-signature',{studentKey:student.key});
     const notice=principal?await read():await withStaffViewing(read,'Open Task 6 parent notice','View notice');
     if(notice)showDocument(await createParentAttendanceNoticePDF(student,notice.signature));
    }));
    if(evidenceFolderUrl&&(principal||student.commentTeachers?.length)){
     const driveUpload=el('a','Upload signed notice in Google Drive','button task6-drive-tile');
     driveUpload.href=evidenceFolderUrl;
     driveUpload.target='_blank';driveUpload.rel='noopener noreferrer';
     noticeActions.append(driveUpload);
    }
    record.append(strip);
    if(!Number.isFinite(student.decemberPercentage))record.append(attendanceFigures(student.months,student.novemberOnly,threshold));
    const savedAttendance=savedAcademicAttendanceText(student.savedAttendance);
    if(savedAttendance&&!Number.isFinite(student.decemberPercentage))record.append(el('p',savedAttendance));
    record.append(noticeActions);
    for(const update of student.updates){
     const attachments=Array.isArray(update.evidence)?update.evidence:update.evidence?[update.evidence]:[];
     if(!attachments.length)continue;
     const note=el('section',undefined,'task-card');
     note.append(el('strong',update.teacher+' · '+rollTimestamp(update.at)));
     for(const [index,evidence] of attachments.entries()){
      const open=button('View / download '+evidence.name,async()=>{
       const read=()=>send('attendance6-evidence',{studentKey:student.key,entryId:update.entryId,index});
       const file=principal?await read():await withStaffViewing(read,'Open Task 6 evidence','View evidence');
       if(!file)return;
       const bytes=Uint8Array.from(atob(file.encoded),character=>character.charCodeAt(0));
       showDocument({name:file.name,blob:new Blob([bytes],{type:file.mime})});
      });
      const fileRow=el('div',undefined,'task6-evidence-actions');
      fileRow.append(open);
      note.append(fileRow);
     }
     record.append(note);
    }
    record.dataset.studentKey=student.key;
    if(student.commentTeachers?.length){
     const editor=el('details',undefined,'task6-remark-editor');
     editor.setAttribute('name','task6-attendance-editor');
     editor.append(el('summary','Add remark / comment'),entryForm(student));
     record.append(editor);
    }
    if(principal&&!student.updates.length)record.append(el('p','Action taken / comment · Pending'));
    return record;
  }
 function entryForm(student){
  const editor=form(),reporter=field(editor,'Select your name','attendance6-reporter','select');
  options(reporter,[['','Choose your name'],...student.commentTeachers.map(({id,name})=>[id,name])],
   student.commentTeachers.length===1?student.commentTeachers[0].id:'');
  reporter.required=true;
  const action=field(editor,'Action taken / comment','attendance6-action','textarea');
  action.required=true;
  const wordCount=el('small','0 / '+ATTENDANCE_COMMENT_WORD_LIMIT+' words');
  wordCount.id='attendance6-words-'+crypto.randomUUID();
  action.setAttribute('aria-describedby',wordCount.id);
  editor.append(wordCount);
  action.oninput=()=>{
   const count=attendanceCommentWords(action.value);
   wordCount.textContent=count+' / '+ATTENDANCE_COMMENT_WORD_LIMIT+' words';
   action.setCustomValidity(count>ATTENDANCE_COMMENT_WORD_LIMIT?'Use up to '+ATTENDANCE_COMMENT_WORD_LIMIT+' words.':'');
  };
  const pin=field(editor,'Personal PIN to save','attendance6-save-pin','password');pin.required=true;pin.inputMode='numeric';pin.autocomplete='off';
  const submit=el('button','Save remark');
  const receipt=el('p');receipt.setAttribute('role','status');
  editor.append(submit,receipt);
  const entryId=crypto.randomUUID();
  editor.onsubmit=event=>{event.preventDefault();
   const secret=pin.value;pin.value='';run(async()=>{
   receipt.className='';
   receipt.textContent='Saving remark…';
   try{
    await pinSend('attendance6-save',reporter.value,secret,{studentKey:student.key,entryId,actionTaken:action.value});
   }catch(error){
    receipt.className='task-error';
    receipt.textContent=error.message+' Enter your PIN to retry.';
    return;
   }
   editor.dataset.portalDirty='false';
   const confirmation='Remark saved successfully.';
   receipt.className='task-save-confirmation';
   receipt.textContent=confirmation;
   try{draw({...await readStaff(),openStudent:student.key});}
   catch{message(confirmation+' Refresh Task 6 to see the saved record.');return;}
   const selected=[...content.querySelectorAll('.task6-student')].find(item=>item.dataset.studentKey===student.key);
   if(selected){selected.open=true;selected.scrollIntoView({block:'start'});}
   message(confirmation);
  });};
  return editor;
 }
 if(principal){
  const state=await send('attendance6-read');
  const settings=form(),file=field(settings,'October and November attendance CSV','attendance6-csv','file');
  file.accept='.csv,text/csv';
  const pdfs=field(settings,'KVS low-attendance reports (all eight PDFs)','attendance6-pdfs','file');
  pdfs.accept='.pdf,application/pdf';pdfs.multiple=true;
  const decemberPDFs=field(settings,'7 December 2026 · Class X and XII KVS PDFs','attendance6-december-pdfs','file');
  decemberPDFs.accept='.pdf,application/pdf';decemberPDFs.multiple=true;
  settings.append(button('Import 7 December attendance PDFs',async()=>{
   const {readDecemberAttendanceReports}=await import('./cbse-task-attendance-pdf.js');
   const csv=await readDecemberAttendanceReports(decemberPDFs.files);
   await update('attendance6-december-import',{csv});
   message('Task 6 now shows the 7 December attendance report.');
  }));
  const threshold=field(settings,'Low attendance threshold (%)','attendance6-threshold','number',String(state.threshold));
  threshold.min='0.01';threshold.max='100';threshold.step='0.01';
  const drive=field(settings,'Attendance evidence Google Drive folder link','attendance6-folder','url',state.folder?'https://drive.google.com/drive/folders/'+state.folder:'');
  async function update(operation,values){
   await send(operation,values);settings.dataset.portalDirty='false';await openAttendanceTask(host,{principal,request,button,field,form,run,withStaffViewing,back,message,portrait});
  }
  settings.append(el('p','Select all eight original KVS reports and choose Import KVS PDFs. For a CSV, use Class, Section, Roll or Name, October and November. Optional CSV columns: November Attended and November Working Days. Include all students with both cumulative percentages to calculate Mission 100 credit for attendance above 75% in both months.'));
  settings.append(button('Add November-only counts from KVS PDFs',async()=>{
   const {readLowAttendanceReports}=await import('./cbse-task-attendance-pdf.js');
   const csv=await readLowAttendanceReports(pdfs.files);
   await update('attendance6-november-counts',{csv});
   message('November-only counts saved for matching attendance cases.');
  }));
  settings.append(button('Import KVS PDFs',async()=>{
   const {readLowAttendanceReports}=await import('./cbse-task-attendance-pdf.js');
   const csv=await readLowAttendanceReports(pdfs.files);
   await update('attendance6-import',{csv,threshold:Number(threshold.value),source:'kvs-below-75-pdfs'});
  }));
  settings.append(button('Fill missing attendance from CSV',async()=>{
   if(!file.files[0])throw Error('Choose the dated attendance CSV.');
   if(file.files[0].size>150000)throw Error('Choose an attendance CSV up to 150 KB.');
   const {filled}=await send('attendance6-fill-missing',{csv:await file.files[0].text()});
   settings.dataset.portalDirty='false';
   await openAttendanceTask(host,{principal,request,button,field,form,run,withStaffViewing,back,message,portrait});
   message(filled?filled+' missing attendance figures added.':'The CSV matched no blank attendance figures.');
  }),button('Import attendance CSV',async()=>{
   if(!file.files[0])throw Error('Choose the attendance CSV.');
   if(file.files[0].size>150000)throw Error('Choose an attendance CSV up to 150 KB.');
   await update('attendance6-import',{csv:await file.files[0].text(),threshold:Number(threshold.value)});
  }),button('Save Drive folder',()=>update('attendance6-folder',{folder:drive.value})),
  button(state.published?'Stop publishing Task 6':'Publish Task 6',()=>update(state.published?'attendance6-unpublish':'attendance6-publish')));
  const signature=form(),signatureFile=field(signature,'Principal signature for parent notices','attendance6-signature','file');
  signatureFile.accept='image/png,image/jpeg';
  const signatureSaved='Signature saved for parent notices. Upload a new image to replace it.';
  const signatureStatus=el('p',state.signatureConfigured?signatureSaved:'Upload a PNG or JPEG signature image up to 330 KB.');
  signature.append(signatureStatus);
  signature.append(button('Save Principal signature',async()=>{
   const image=signatureFile.files[0];
   if(!image||image.size>330000)throw Error('Choose a PNG or JPEG signature image up to 330 KB.');
   const bytes=new Uint8Array(await image.arrayBuffer());
   const mime=bytes[0]===255&&bytes[1]===216?'image/jpeg':'image/png';
   const encoded=await evidenceFile(image);
   await send('attendance6-signature-save',{signature:'data:'+mime+';base64,'+encoded.encoded});
   signatureFile.value='';
   signature.dataset.portalDirty='false';
   signatureStatus.textContent=signatureSaved;
   message('Principal signature saved for parent notices.');
  }));
  card.append(el('p',state.published?'Published for assigned CTs and Co-CTs':'Draft · awaiting publication'),settings,signature,content);
  draw(state);return;
 }
 const {published}=await send('attendance6-directory');
 if(!published){card.append(el('p','Task 6 is awaiting publication.'));return;}
 card.append(el('p','Browse the attendance cases below. Assigned class teachers, co-class teachers and subject teachers can save remarks with their personal PIN.'),content);
 async function openStaffCases(){
  const data=await withStaffViewing(readStaff,'Open Task 6 staff attendance cases','Open attendance cases');
  if(data)draw(data);
  else content.replaceChildren(button('Open staff attendance cases',openStaffCases));
 }
 await openStaffCases();
}
