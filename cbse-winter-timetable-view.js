import {el,options} from './cbse-ui.js';
import {WINTER_TITLE,WINTER_PERIODS,WINTER_TIMETABLE,WINTER_DAYS,winterAttendanceDay,isWinterAttendanceTarget} from './cbse-winter-timetable.js';
import {renderExamCentreAttendance} from './cbse-exam-centre-view.js';
import {examCentreToday} from './cbse-exam-centre-model.js';
import {WINTER_XII_TIMETABLE,WINTER_XII_PERIODS,WINTER_XII_TEACHERS,WINTER_XII_HISTORY_INVIGILATORS} from './cbse-winter-xii-timetable.js';
import {renderWinterAttendanceReport,renderWinterSubjectCallReport,winterAttendanceSubjects} from './cbse-winter-attendance-report.js';
import {boardDateLabel} from './cbse-board-datesheet-model.js';

const historyDuty=day=>WINTER_XII_HISTORY_INVIGILATORS[day.pattern]+' · 8:00–9:00 a.m. · XII D+E History writing practice / MCQ test · XII-E';
const historyDutyDays=pattern=>'Days '+WINTER_DAYS.filter(day=>day.pattern===pattern).map(day=>day.day).join(', ');

async function downloadClassXTimetable(){
 const {pdfLibrary}=await import('./cbse-task-report-pdf.js');
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',orientation:'landscape',unit:'mm'});
 const title='Class X Winter Break Timetable';
 doc.setProperties({title});
 for(const [index,day] of WINTER_DAYS.entries()){
  const newPage=index%2===0;
  if(newPage){
   if(index)doc.addPage();
   doc.setTextColor('#173646').setFont('helvetica','bold').setFontSize(16).text(title,12,15);
   doc.setFont('helvetica','normal').setFontSize(10).text('PM SHRI KV No. 1 Itanagar | Break 11:00–11:30 a.m. IST',12,22);
  }
  const top=newPage?34:doc.lastAutoTable.finalY+14;
  doc.setTextColor('#173646').setFont('helvetica','bold').setFontSize(11)
   .text('Day '+day.day+' | '+boardDateLabel(day.date),12,top);
  doc.setFont('helvetica','normal').setFontSize(9).text(historyDuty(day),12,top+5);
  doc.autoTable({
   startY:top+10,margin:{left:12,right:12},
   head:[['Class',...WINTER_PERIODS]],
   body:Object.entries(WINTER_TIMETABLE[day.pattern]).map(([section,lessons])=>['X-'+section,...lessons]),
   styles:{fontSize:10,cellPadding:2.5,overflow:'linebreak'},
   headStyles:{fillColor:'#174c58'},columnStyles:{0:{cellWidth:18}},rowPageBreak:'avoid'
  });
 }
 doc.save('Class-X-Winter-Break-Timetable-All-Days.pdf');
}

const xiiHeaders=['Time (IST)','Activity','Group','Students','Teacher','Venue'];
const xiiGroupDetails={
 '1:2':'students without Maths','1:3':'students without Maths',
 '2:1':'Economics group','2:2':'Political Science group',
 '3:2':'Economics group','3:3':'Political Science group',
 '4:0':'CS group','4:2':'students outside CS','5:1':'IP group',
 '5:2':'students without Maths or IP','5:3':'students without Maths or IP','5:4':'students without IP'
};
const xiiEntries=WINTER_XII_TIMETABLE.flatMap((group,period)=>group.map(([activity,sections,count,teacher,venue],index)=>{
 const assignments=typeof teacher==='string'?[[teacher,'']]:Object.entries(teacher).map(([pattern,name])=>[name,historyDutyDays(pattern)]);
 const groupLabel=['XII '+sections.split('').join('+'),xiiGroupDetails[period+':'+index]].filter(Boolean).join(' · ');
 const staffLabel=assignments.map(([name,days])=>days?name+' ('+days+')':name).join(' / ');
 return {sections,assignments,row:[WINTER_XII_PERIODS[period],activity,groupLabel,String(count),staffLabel,venue]};
}));
const xiiRows=xiiEntries.map(entry=>entry.row);
function timetableTable(headers,rows){
 const scroll=el('div',undefined,'table-scroll'),table=el('table',undefined,'board-formal-table winter-period-table');
 const heading=table.createTHead().insertRow(),body=table.createTBody();
 for(const label of headers){const th=el('th',label);th.scope='col';heading.append(th);}
 for(const values of rows){
  const row=body.insertRow();
  for(const value of values)row.insertCell().textContent=value;
 }
 scroll.append(table);return scroll;
}
async function downloadClassXIITimetable(){
 const {pdfLibrary}=await import('./cbse-task-report-pdf.js');
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',orientation:'landscape',unit:'mm'});
 doc.setProperties({title:'Class XII Winter Break Timetable'});
 doc.setFontSize(16).text('Class XII Winter Break Timetable',12,14);
 doc.setFontSize(10).text('23 December 2026–1 January 2027 | Same periods daily | Lunch 11:00–11:30 a.m.',12,21);
 doc.autoTable({startY:26,head:[xiiHeaders],body:xiiRows,margin:{left:12,right:12},rowPageBreak:'avoid',
  styles:{fontSize:9,cellPadding:2},headStyles:{fillColor:'#174c58'}});
 doc.save('Class-XII-Winter-Break-Timetable.pdf');
}

const classXTeacherNames={
 'Priyanka Mehta':'Mrs. Priyanka Mehta',
 'Jyoti Verma':'Mrs. Jyoti Verma',
 Jyoti:'Mrs. Jyoti Verma',
 'Gaurav Singh':WINTER_XII_HISTORY_INVIGILATORS.odd,
 'Ajaya Pratap Singh':WINTER_XII_HISTORY_INVIGILATORS.even,
 'Bikas Jyoti Das':'Mr. Bikas Jyoti Das',
 Monika:'Mrs. Monika',
 'Mr. Aman Mandal (PGT-CS)':'Mr. Aman Mandal'
};

const classXDuties=new Map();
for(const day of WINTER_DAYS){
 for(const [section,lessons] of Object.entries(WINTER_TIMETABLE[day.pattern])){
  lessons.forEach((lesson,period)=>{
   const [activity,staff]=lesson.split(' – ');
   const name=classXTeacherNames[staff.replace(/^Invigilator: /,'')]||staff;
   const time=WINTER_PERIODS[period].split(' · ')[1];
   const room='X-'+section;
   const duty=staff.startsWith('Invigilator: ')?activity+' invigilation':activity;
   const duties=classXDuties.get(name)||new Map();
   const key=JSON.stringify([period,room,duty]);
   const entry=duties.get(key)||{period,time,room,duty,days:[]};
   entry.days.push(day.day);
   duties.set(key,entry);
   classXDuties.set(name,duties);
  });
 }
}

function renderWinterTeacherDuties(parent){
 const label=el('label','Select teacher'),teacher=el('select'),results=el('div',undefined,'winter-teacher-duties');
 const scheduledTeachers=new Set([...classXDuties.keys(),...xiiEntries.flatMap(entry=>entry.assignments.map(([name])=>name))]);
 options(teacher,[...scheduledTeachers].sort((a,b)=>a.replace(/^\S+ /,'').localeCompare(b.replace(/^\S+ /,''))).map(name=>[name,name]),WINTER_XII_HISTORY_INVIGILATORS.odd);
 label.append(teacher);
 parent.append(label,results);

 function show(){
  const name=teacher.value;
  const xRows=[...(classXDuties.get(name)?.values()||[])].sort((a,b)=>a.period-b.period||a.room.localeCompare(b.room))
   .map(({time,room,duty,days})=>[time,duty,room,days.length===WINTER_DAYS.length?'All days':'Days '+days.join(', ')]);
  const xiiRows=xiiEntries.flatMap(({row:[time,activity,group,count,,venue],assignments})=>
   assignments.filter(([teacherName])=>teacherName===name)
    .map(([,days])=>[time,activity,group,count,venue,days||'All days']));
  if(name==='Mr. Partha Protim Borah')xiiRows.unshift(['9:00–10:00 a.m.','Evaluation','Staff duty','—','Staff room','All days']);
  if(name==='Mr. Michi Loder')xiiRows.splice(2,0,['10:00 a.m.–12:30 p.m.','Reserved for Class XI Physics','Class XI','—','—','All days']);
  if(WINTER_XII_TEACHERS.includes(name))xiiRows.push(['2:30–3:30 p.m.','Evaluation','Staff duty','—','Staff room','All days']);

  const classX=el('section'),classXII=el('section');
  classX.append(el('h4','Class X duties'),xRows.length?
   timetableTable(['Time (IST)','Activity','Section / venue','Days'],xRows):el('p','No scheduled Class X duties.'));
  classXII.append(el('h4','Class XII duties'),xiiRows.length?
   timetableTable(['Time (IST)','Activity','Group','Students','Venue','Days'],xiiRows):el('p','No scheduled Class XII duties.'));
  results.replaceChildren(classX,classXII);
 }
 teacher.onchange=show;
 show();
}

function renderClassXIITimetable(parent){
 const switcher=el('div',undefined,'winter-shortcuts'),content=el('div');
 const headings=['Main timetable','Teacher-wise timetable','Stream-wise timetable'];
 const buttons=headings.map((heading,index)=>{
  const button=el('button',heading);button.type='button';button.onclick=()=>open(index);return button;
 });
 switcher.append(...buttons);
 parent.append(el('h3','Class XII winter-break timetable'),
  el('p','Same periods each day · Lunch 11:00–11:30 a.m. · Dispersal at 2:30 p.m.'),switcher,content);
 function open(index){
  buttons.forEach((button,i)=>button.setAttribute('aria-expanded',String(i===index)));
  content.replaceChildren();
  if(index===0){content.append(timetableTable(xiiHeaders,xiiRows));return;}
  if(index===1){renderWinterTeacherDuties(content);return;}
  const label=el('label','Select stream'),stream=el('select'),results=el('div');
  options(stream,[['AB','Science · XII A+B'],['C','Commerce · XII C'],['DE','Humanities · XII D+E']],'AB');
  label.append(stream);
  content.append(label,el('p','Shared lessons show all participating sections and the full group strength.'),results);
  const show=()=>{
   const rows=xiiEntries.filter(({sections})=>[...sections].some(section=>stream.value.includes(section))).map(entry=>entry.row);
   results.replaceChildren(timetableTable(xiiHeaders,rows));
  };
  stream.onchange=show;show();
 }
 open(0);
}

const winterSelectionKey='mission.winter.attendance.selection';

function readWinterSession(key){
 try{return JSON.parse(sessionStorage.getItem(key));}
 catch{return null;}
}

export function renderWinterTimetable(parent,{draft,attendance,initialClass,initialDay,academicProgress}){
 parent.dataset.winterTimetable='true';
 parent.append(el('h2',WINTER_TITLE),el('p','23 December 2026–1 January 2027'));
 const controls=el('div',undefined,'winter-shortcuts winter-overview');
 for(const [label,url] of [
  ['Upload signed NOC PDF in Google Drive','https://drive.google.com/drive/folders/1PN9fdvW9ELW2ZBaHyqVrTCHbIkInXrL9?usp=sharing'],
  ['Upload signed attendance sheets, class photos, and snack distribution photos','https://drive.google.com/drive/folders/1ql2NNQjiUS15UWkn6PtWwE9VXMTolBoE?usp=sharing']
 ]){
  const link=el('a',label,'button');
  Object.assign(link,{href:url,target:'_blank',rel:'noopener noreferrer'});
  controls.append(link);
 }

 const master=el('section');
 const classControls=el('div',undefined,'winter-shortcuts winter-overview winter-class-folders'),classButtons=new Map();
 const today=examCentreToday(Date.now());
 const savedSelection=readWinterSession(winterSelectionKey);
 const lastClass=savedSelection?.classId;
 let selectedClass=['X','XII'].includes(initialClass)?initialClass:['X','XII'].includes(lastClass)?lastClass:'';
 for(const classId of ['X','XII']){
  const button=el('button','Class '+classId);
  button.type='button';
  button.setAttribute('aria-controls','winter-class-details');
  button.onclick=()=>{
   if(!canChange())return;
   selectedClass=classId;
   draw();
   back.focus();
  };
  classButtons.set(classId,button);
  classControls.append(button);
 }
 const teacherDuties=el('details',undefined,'winter-teacher-duties-panel');
 teacherDuties.append(el('summary','Teacher-wise duties · Class X and Class XII'));
 teacherDuties.addEventListener('toggle',()=>{
  if(teacherDuties.open&&teacherDuties.children.length===1)renderWinterTeacherDuties(teacherDuties);
 });
 master.append(classControls,teacherDuties,controls);
 parent.append(master);
 const download=el('button','Download Class X timetable · All days (PDF)'),downloadStatus=el('p');
 download.type='button';
 downloadStatus.setAttribute('role','status');downloadStatus.hidden=true;
 download.onclick=async()=>{
  download.disabled=true;downloadStatus.hidden=true;
  try{await downloadClassXTimetable();}
  catch(error){downloadStatus.textContent=error.message;downloadStatus.hidden=false;}
  finally{download.disabled=false;}
 };
 const label=el('label','Choose teaching day'),day=el('select');
 day.name='winter-day';
 const defaultDay=WINTER_DAYS.find(item=>item.date===today)?.day||1;
 const restoredDay=WINTER_DAYS.find(item=>String(item.day)===savedSelection?.day)?.day;
 options(day,WINTER_DAYS.map(d=>[String(d.day),'Day '+d.day+' · '+boardDateLabel(d.date)]),
  String(initialDay||restoredDay||attendance.state.winterDay||defaultDay));
 let selectedDay=day.value;
 label.append(day);
 const tableHost=el('section');
 const attendanceHost=el('div');
 const details=el('section');
 details.id='winter-class-details';
 const back=el('button','← Back to Class X and XII');
 back.type='button';
 back.onclick=()=>{
  if(!canChange())return;
  const previousClass=selectedClass;
  selectedClass='';
  draw();
  classButtons.get(previousClass)?.focus();
 };
 const classHeading=el('h3');
 details.append(back,classHeading,label,attendanceHost,tableHost);
 const downloads=el('div',undefined,'winter-shortcuts winter-downloads winter-overview');
 const classXIIDownload=el('button','Download Class XII timetable · All days (PDF)');
 classXIIDownload.type='button';
 classXIIDownload.onclick=async()=>{
  classXIIDownload.disabled=true;downloadStatus.hidden=true;
  try{await downloadClassXIITimetable();}
  catch(error){downloadStatus.textContent=error.message;downloadStatus.hidden=false;}
  finally{classXIIDownload.disabled=false;}
 };
 downloads.append(download,classXIIDownload);
 details.insertBefore(downloads,label);
 details.insertBefore(downloadStatus,label);
 parent.append(details);

 const reportBands=new Map();
 function bandForSubject(key,subjectId){
  if(!reportBands.has(key)){
   reportBands.set(key,new Map(academicProgress?.(key).subjects.map(({id,band})=>[id,band])));
  }
  return reportBands.get(key).get(subjectId);
 }
 function reportOptions(classId){
  if(!academicProgress)return {attendanceReport:renderWinterAttendanceReport};
  const subjects=winterAttendanceSubjects(draft,classId);
  return {
   attendanceReport:renderWinterAttendanceReport,
   callReport:(host,data)=>renderWinterSubjectCallReport(host,{...data,subjects,academicBand:bandForSubject}),
   isTargetedForPrint:key=>subjects.some(({enrolled})=>[...(enrolled.get(key)||[])].some(id=>isWinterAttendanceTarget(bandForSubject(key,id))))
  };
 }
 function canChange(){
  if(document.documentElement.dataset.portalBusy==='true')return false;
  return !parent.querySelector('[data-portal-dirty="true"]')||window.confirm('Discard unsaved attendance and change the register?');
 }
 function renderRegister(host,classId,teachingDay){
  const options=reportOptions(classId);
  const totals=el('p','Loading Class X and XII totals…','exam-centre-totals');
  totals.setAttribute('role','status');
  const historyNote=el('p');
  historyNote.hidden=true;
  const sectionHistory=el('details');
  sectionHistory.hidden=true;
  const sectionHistoryList=el('ul');
  sectionHistory.append(el('summary','Saved attendance history by section'),sectionHistoryList);
  const callPanel=el('details'),callContent=el('div');
  callPanel.append(el('summary','Subject-wise attendance and call links'),callContent);
  let callData,lastCallRecords,lastCallStudents;
  function drawCalls(){
   if(!callPanel.open||!callData||
    lastCallRecords===callData.records&&lastCallStudents===callData.students)return;
   options.callReport(callContent,callData);
   lastCallRecords=callData.records;
   lastCallStudents=callData.students;
  }
  callPanel.addEventListener('toggle',drawCalls);
  let totalsRequest=0,lastTotalsRead=0;
  async function refreshTotals(){
   const ticket=++totalsRequest;
   lastTotalsRead=Date.now();
   try{
    const {present,total,history}=await attendance.read({exam:'winter',presentTotals:true,day:teachingDay.day});
    if(host.isConnected&&ticket===totalsRequest){
     totals.textContent='Class X total present: '+present.X+' · Class XII total present: '+present.XII+' · Grand total present: '+total;
     const summary=history?.[classId];
     historyNote.hidden=present[classId]!==0||!summary;
     sectionHistory.hidden=!summary?.sections?.length;
     sectionHistoryList.replaceChildren(...(summary?.sections||[]).map(section=>el('li',
      'Class '+classId+'-'+section.name+' · '+section.registered+' registered · '+section.present+
      ' present · '+section.everPresent+' with a Present mark in history')));
     if(!historyNote.hidden){
      historyNote.textContent='Class '+classId+' saved history · '+summary.savedChanges+' changes · '+
       summary.studentsEverPresent+' students ever marked Present'+
       (summary.excludedPresent?' · '+summary.excludedPresent+' outside the active roster for this day':'')+'.';
     }
    }
   }catch{
    if(host.isConnected&&ticket===totalsRequest){
     totals.textContent='Combined present totals could not load.';
     historyNote.hidden=true;
     sectionHistory.hidden=true;
    }
   }
  }
  renderExamCentreAttendance(host,{...attendance,exam:'winter',...options,
   read:values=>{
    if(options.attendanceReport&&Date.now()-lastTotalsRead>=20000)void refreshTotals();
    return attendance.read(values);
   },
   save:async values=>{
    const result=await attendance.save(values);
    if(result?.ok&&host.isConnected&&options.attendanceReport)void refreshTotals();
    return result;
   },
   attendanceReport:options.attendanceReport&&((target,data)=>{
    options.attendanceReport(target,data);
    target.append(totals,historyNote,sectionHistory);
    if(options.callReport){
     callData=data;
     target.append(callPanel);
     drawCalls();
    }
   }),
   row:winterAttendanceDay(draft,{classId,paperId:'winter|'+classId+'|'+teachingDay.day})});
 }
 function draw(){
  try{
   sessionStorage.setItem(winterSelectionKey,JSON.stringify({classId:selectedClass,day:day.value}));
  }catch{}
  for(const [classId,button] of classButtons)button.setAttribute('aria-expanded',String(classId===selectedClass));
  master.hidden=!!selectedClass;
  details.hidden=!selectedClass;
  classHeading.textContent=selectedClass?'Class '+selectedClass+' · Winter break':'';
  download.hidden=selectedClass!=='X';
  classXIIDownload.hidden=selectedClass!=='XII';
  downloadStatus.hidden=true;
  attendanceHost.replaceChildren();
  tableHost.replaceChildren();
  if(!selectedClass)return;
  attendance.state.winterDay=Number(day.value);
  const d=WINTER_DAYS[(attendance.state.winterDay||defaultDay)-1];
  if(selectedClass==='X'){
   const scroll=el('div',undefined,'table-scroll'),table=el('table',undefined,'board-formal-table winter-period-table'),head=el('thead'),row=el('tr');
   table.append(el('caption','Class X · Day '+d.day+' · '+boardDateLabel(d.date)+' · Break 11:00–11:30 a.m. IST'));
   for(const title of ['Class',...WINTER_PERIODS])row.append(el('th',title));
   head.append(row);
   table.append(head);
   const body=el('tbody');
   for(const [section,lessons] of Object.entries(WINTER_TIMETABLE[d.pattern])){
    const tr=el('tr');
    tr.append(el('th','X-'+section));
    lessons.forEach(text=>tr.append(el('td',text)));
    body.append(tr);
   }
   table.append(body);
   scroll.append(table);
   tableHost.append(scroll,el('p',historyDuty(d)));
  }else{
   renderClassXIITimetable(tableHost);
  }
  const host=el('section',undefined,'winter-attendance-entry');
  host.dataset.winterClass=selectedClass;
  attendanceHost.append(host);
  renderRegister(host,selectedClass,d);
 }
 day.onchange=()=>{
  if(!canChange()){day.value=selectedDay;return;}
  selectedDay=day.value;
  draw();
 };
 draw();
}
