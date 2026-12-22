import {el,options} from './cbse-ui.js';
import {WINTER_TITLE,WINTER_PERIODS,WINTER_TIMETABLE,WINTER_DAYS,winterAttendanceDay} from './cbse-winter-timetable.js';
import {renderExamCentreAttendance} from './cbse-exam-centre-view.js';
import {WINTER_XII_TIMETABLE,WINTER_XII_PERIODS,WINTER_XII_TEACHERS,WINTER_XII_HISTORY_INVIGILATORS} from './cbse-winter-xii-timetable.js';
import {renderWinterAttendanceReport} from './cbse-winter-attendance-report.js';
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

function winterReportGroups(classId,pattern){
 if(classId==='X'){
  const subjects={Maths:['Mathematics',['041','241']],Science:['Science',['086']],SST:['Social Science',['087']],
   'AI Class / Writing Practice / MCQ Test':['Artificial Intelligence',['417']]};
  return Object.entries(WINTER_TIMETABLE[pattern]).flatMap(([section,lessons])=>lessons.flatMap(lesson=>{
   const [activity,staff]=lesson.split(' – ');
   const mapped=subjects[activity];
   return mapped?[{subject:mapped[0],codes:mapped[1],sections:[section],teacher:classXTeacherNames[staff]||staff}]:[];
  }));
 }
 const subjects={'042':'Physics','843':'Artificial Intelligence','027':'History','041':'Mathematics','030':'Economics',
  '028':'Political Science','043':'Chemistry','055':'Accountancy','083':'Computer Science','054':'Business Studies','065':'Informatics Practices'};
 return WINTER_XII_TIMETABLE.flat().flatMap(([activity,sections,,teacher,,code])=>{
  if(!code||(!activity.startsWith('History writing practice /')&&/MCQ|slip test/.test(activity)))return [];
  return [{subject:subjects[code],teacher:typeof teacher==='string'?teacher:teacher[pattern],sections:[...sections],codes:[code]}];
 });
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

export function renderWinterTimetable(parent,{draft,attendance,initialClass,academicBand}){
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

 const classControls=el('div',undefined,'winter-shortcuts winter-overview'),classButtons=new Map();
 let selectedClass=['X','XII'].includes(initialClass)?initialClass:'';
 for(const classId of ['X','XII']){
  const button=el('button','Winter Break TT – Class '+classId+' & Take Attendance and Print');
  button.type='button';
  button.setAttribute('aria-controls','winter-class-details');
  button.onclick=()=>{
   if(!canChange())return;
   selectedClass=classId===selectedClass?'':classId;
   draw();
  };
  classButtons.set(classId,button);
  classControls.append(button);
 }
 const teacherDuties=el('details',undefined,'winter-teacher-duties-panel');
 teacherDuties.append(el('summary','Teacher-wise duties · Class X and Class XII'));
 teacherDuties.addEventListener('toggle',()=>{
  if(teacherDuties.open&&teacherDuties.children.length===1)renderWinterTeacherDuties(teacherDuties);
 });
 parent.append(classControls,teacherDuties);
 const download=el('button','Download Class X timetable · All days (PDF)'),downloadStatus=el('p');
 download.type='button';
 downloadStatus.setAttribute('role','status');downloadStatus.hidden=true;
 download.onclick=async()=>{
  download.disabled=true;downloadStatus.hidden=true;
  try{await downloadClassXTimetable();}
  catch(error){downloadStatus.textContent=error.message;downloadStatus.hidden=false;}
  finally{download.disabled=false;}
 };
 parent.append(controls);
 const mockButton=el('button','Mock attendance practice & print');
 mockButton.type='button';
 const mockControls=el('div',undefined,'winter-shortcuts');
 mockControls.append(mockButton);
 parent.insertBefore(mockControls,controls);
 const label=el('label','Choose teaching day'),day=el('select');
 day.name='winter-day';
 options(day,WINTER_DAYS.map(d=>[String(d.day),'Day '+d.day+' · '+boardDateLabel(d.date)]),String(attendance.state.winterDay||1));
 day.append(Object.assign(el('option','Today · Mock attendance practice'),{value:'mock'}));
 mockButton.onclick=()=>{
  if(!canChange())return;
  selectedClass||='X';
  day.value='mock';
  draw();
 };
 label.append(day);
 const mockClassControls=el('div',undefined,'winter-shortcuts winter-overview');
 const mockClassButtons=new Map();
 mockClassControls.setAttribute('role','group');
 mockClassControls.setAttribute('aria-label','Class for mock attendance');
 for(const classId of ['X','XII']){
  const button=el('button','Class '+classId+' mock attendance');
  button.type='button';
  button.onclick=()=>{
   if(classId===selectedClass||!canChange())return;
   selectedClass=classId;
   draw();
  };
  mockClassButtons.set(classId,button);
  mockClassControls.append(button);
 }
 const tableHost=el('section');
 let attendanceHost=el('section');
 const details=el('section');
 details.id='winter-class-details';
 details.append(label,mockClassControls,tableHost,attendanceHost);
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
 parent.append(downloads,downloadStatus,details);

 const reportBands=new Map();
 function bandForReport(key){
  if(!reportBands.has(key))reportBands.set(key,academicBand?.(key));
  return reportBands.get(key);
 }
 function reportFor(classId,pattern){
  return academicBand?(host,data)=>renderWinterAttendanceReport(host,{...data,draft,classId,
   groups:winterReportGroups(classId,pattern||WINTER_DAYS.find(day=>day.date===data.paper.date)?.pattern||'odd'),
   academicBand:bandForReport}):undefined;
 }
 function canChange(){
  if(document.documentElement.dataset.portalBusy==='true')return false;
  return !parent.querySelector('[data-portal-dirty="true"]')||window.confirm('Discard unsaved attendance and change the register?');
 }
 function draw(){
  const mockOpen=!!selectedClass&&day.value==='mock';
  mockButton.setAttribute('aria-expanded',String(mockOpen));
  mockClassControls.hidden=!mockOpen;
  for(const [classId,button] of mockClassButtons)button.setAttribute('aria-pressed',String(classId===selectedClass));
  for(const [classId,button] of classButtons)button.setAttribute('aria-expanded',String(classId===selectedClass));
  details.hidden=!selectedClass;
  attendanceHost.remove();
  tableHost.replaceChildren();
  if(!selectedClass)return;
  if(day.value==='mock'){
   const row=winterAttendanceDay(draft,{classId:selectedClass,paperId:'winter|'+selectedClass+'|1'});
   const mockRegisters=attendance.state.winterMockRegisters??={};
   let register;
   attendanceHost=el('section');
   details.append(attendanceHost);
   renderExamCentreAttendance(attendanceHost,{...attendance,exam:'winter',mock:true,
    academicBand:bandForReport,attendanceReport:reportFor(selectedClass),row:{...row,name:'Mock practice · Class '+selectedClass},
    read:async scope=>{
     const {paper,students,serverDate}=await attendance.read(scope);
     const key=serverDate+'|'+row.classId;
     register=mockRegisters[key]??={records:{},revision:0,date:serverDate};
     return {paper:{...paper,date:serverDate,mock:true},students,serverDate,...register};
    },
    save:async ({changes})=>{
     for(const {studentKey,status} of changes)register.records[studentKey]={status};
     register.revision++;
     return {ok:true,serverDate:register.date,...register};
    }});
   return;
  }
  attendance.state.winterDay=Number(day.value);
  const d=WINTER_DAYS[attendance.state.winterDay-1];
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
  attendanceHost=el('section');
  details.append(attendanceHost);
  renderExamCentreAttendance(attendanceHost,{...attendance,exam:'winter',academicBand:bandForReport,attendanceReport:reportFor(selectedClass,d.pattern),
   row:winterAttendanceDay(draft,{classId:selectedClass,paperId:'winter|'+selectedClass+'|'+d.day})});
 }
 day.onchange=()=>{
  if(!canChange()){day.value=mockButton.getAttribute('aria-expanded')==='true'?'mock':String(attendance.state.winterDay||1);return;}
  draw();
 };
 draw();
}
