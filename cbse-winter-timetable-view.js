import {el,options} from './cbse-ui.js';
import {WINTER_TITLE,WINTER_PERIODS,WINTER_TIMETABLE,WINTER_DAYS,winterAttendanceDay} from './cbse-winter-timetable.js';
import {renderExamCentreAttendance} from './cbse-exam-centre-view.js';
import {WINTER_XII_TIMETABLE,WINTER_XII_PERIODS,WINTER_XII_TEACHERS,winterXIIStudentTimetables} from './cbse-winter-xii-timetable.js';
import {boardDateLabel} from './cbse-board-datesheet-model.js';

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
  doc.autoTable({
   startY:top+4,margin:{left:12,right:12},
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
const xiiRows=WINTER_XII_TIMETABLE.flatMap((group,period)=>group.map(([activity,sections,count,teacher,venue],index)=>
 [WINTER_XII_PERIODS[period],activity,['XII '+sections.split('').join('+'),xiiGroupDetails[period+':'+index]].filter(Boolean).join(' · '),String(count),teacher,venue]));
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
 doc.setFontSize(10).text('23 December 2026–1 January 2027 | Same timetable daily | Lunch 11:00–11:30 a.m.',12,21);
 doc.autoTable({startY:26,head:[xiiHeaders],body:xiiRows,margin:{left:12,right:12},rowPageBreak:'avoid',
  styles:{fontSize:9,cellPadding:2},headStyles:{fillColor:'#174c58'}});
 doc.save('Class-XII-Winter-Break-Timetable.pdf');
}

function renderClassXIITimetable(parent,draft,onAttendance){
 const switcher=el('div',undefined,'winter-shortcuts'),content=el('div');
 const headings=['Main timetable','Teacher-wise timetable','Student-wise timetable'];
 const buttons=headings.map((heading,index)=>{
  const button=el('button',heading);button.type='button';button.onclick=()=>open(index);return button;
 });
 switcher.append(...buttons);
 parent.append(el('h3','Class XII winter-break timetable'),
  el('p','Same timetable each day · Lunch 11:00–11:30 a.m. · Student dismissal at 2:30 p.m.'),switcher,content);
 function open(index){
  buttons.forEach((button,i)=>button.setAttribute('aria-expanded',String(i===index)));
  content.replaceChildren();
  if(index===0){content.append(timetableTable(xiiHeaders,xiiRows));return;}
  if(index===1){
   const label=el('label','Select teacher'),teacher=el('select'),results=el('div');
   options(teacher,WINTER_XII_TEACHERS.map(name=>[name,name]));
   label.append(teacher);content.append(label,results);
   const show=()=>{
    const rows=xiiRows.filter(row=>row[4]===teacher.value).map(([time,activity,group,count,,venue])=>[time,activity,group,count,venue]);
    if(teacher.value==='Mr. Partha Protim Borah')rows.splice(0,0,['9:00–10:00 a.m.','Evaluation','Staff duty','—','Staff room']);
    if(teacher.value==='Mr. Michi Loder')rows.splice(2,0,['10:00 a.m.–12:30 p.m.','Reserved for Class XI Physics','Class XI','—','—']);
    if(teacher.value!=='Mr. Ramesh Yadav')rows.push(['2:30–3:30 p.m.','Evaluation','Staff duty','—','Staff room']);
    results.replaceChildren(timetableTable(['Time (IST)','Activity','Group','Students','Venue'],rows));
   };
   teacher.onchange=show;show();return;
  }
  const {students,schedule,issues}=winterXIIStudentTimetables(draft);
  const sectionLabel=el('label','Section'),section=el('select'),searchLabel=el('label','Find student by name or roll'),search=el('input');
  options(section,[['','All sections'],...Array.from('ABCDE',letter=>[letter,'XII-'+letter])],'');
  search.type='search';search.placeholder='Type a name or roll number';
  sectionLabel.append(section);searchLabel.append(search);
  const results=el('div',undefined,'actions'),studentView=el('section');
  content.append(sectionLabel,searchLabel,results,studentView);
  if(issues.size)content.append(el('p','The current Mission roster differs from the timetable in some periods. Check any missing assignments with the school.'));
  const find=()=>{
   results.replaceChildren();studentView.replaceChildren();
   const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
   if(!words.length&&!section.value){results.append(el('p','Choose a section or enter a student name.'));return;}
   const matches=students.filter(person=>(!section.value||person.section.trim().toUpperCase()===section.value)&&
    words.every(word=>(person.name+' '+(person.roll||'')).toLowerCase().includes(word)));
   for(const person of matches){
    const button=el('button',person.name+' · XII-'+person.section+(person.roll?' · Roll '+person.roll:''));
    button.type='button';
    button.onclick=()=>{
     const lessons=schedule.get(person.key),attendanceButton=el('button','Open attendance for XII-'+person.section);
     attendanceButton.type='button';attendanceButton.onclick=()=>onAttendance(person.section);
     const title=el('h4',person.name+' · XII-'+person.section);title.tabIndex=-1;
     studentView.replaceChildren(title,
      timetableTable(['Time (IST)','Activity','Teacher','Venue'],WINTER_XII_PERIODS.map((time,period)=>{
       const matches=lessons.filter(lesson=>lesson.period===period);
       if(matches.length!==1)return [time,'Confirm assignment with the school','—','—'];
       const [{activity,teacher,venue}]=matches;return [time,activity,teacher,venue];
      })),attendanceButton);
     title.focus();
    };
    results.append(button);
   }
   if(!matches.length)results.append(el('p','No matching students.'));
  };
  section.onchange=search.oninput=find;find();
 }
 open(0);
}

export function renderWinterTimetable(parent,{draft,attendance,initialClass}){
 parent.dataset.winterTimetable='true';
 parent.append(el('h2',WINTER_TITLE),el('p','23 December 2026–1 January 2027'));
 const controls=el('div',undefined,'winter-shortcuts');
 for(const [label,url] of [
  ['Upload signed NOC PDF in Google Drive','https://drive.google.com/drive/folders/1PN9fdvW9ELW2ZBaHyqVrTCHbIkInXrL9?usp=sharing'],
  ['Upload signed attendance sheets, class photos, and snack distribution photos','https://drive.google.com/drive/folders/1ql2NNQjiUS15UWkn6PtWwE9VXMTolBoE?usp=sharing']
 ]){
  const link=el('a',label,'button');
  Object.assign(link,{href:url,target:'_blank',rel:'noopener noreferrer'});
  controls.append(link);
 }

 const classControls=el('div',undefined,'winter-shortcuts'),classButtons=new Map();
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
 parent.append(classControls);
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
 const label=el('label','Choose teaching day'),day=el('select');
 day.name='winter-day';
 options(day,WINTER_DAYS.map(d=>[String(d.day),'Day '+d.day+' · '+boardDateLabel(d.date)]),String(attendance.state.winterDay||1));
 label.append(day);
 const tableHost=el('section');
 let attendanceHost=el('section');
 const details=el('section');
 details.id='winter-class-details';
 details.append(label,tableHost,attendanceHost);
 const downloads=el('div',undefined,'winter-shortcuts winter-downloads');
 const classXIIDownload=el('button','Download Class XII timetable · All days (PDF)');
 classXIIDownload.type='button';
 classXIIDownload.onclick=async()=>{
  classXIIDownload.disabled=true;downloadStatus.hidden=true;
  try{await downloadClassXIITimetable();}
  catch(error){downloadStatus.textContent=error.message;downloadStatus.hidden=false;}
  finally{classXIIDownload.disabled=false;}
 };
 downloads.append(download,classXIIDownload);
 parent.append(details,downloads,downloadStatus);

 function canChange(){
  if(document.documentElement.dataset.portalBusy==='true')return false;
  return !parent.querySelector('[data-portal-dirty="true"]')||window.confirm('Discard unsaved attendance and change the register?');
 }
 function draw(){
  for(const [classId,button] of classButtons)button.setAttribute('aria-expanded',String(classId===selectedClass));
  details.hidden=!selectedClass;
  attendanceHost.remove();
  tableHost.replaceChildren();
  if(!selectedClass)return;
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
   tableHost.append(scroll);
  }else{
   renderClassXIITimetable(tableHost,draft,section=>{
    if(!canChange())return;
    openAttendance(section);
    attendanceHost.scrollIntoView({block:'start'});
   });
  }
  openAttendance();
  function openAttendance(initialSection=''){
   attendanceHost.remove();
   attendanceHost=el('section');
   details.append(attendanceHost);
   renderExamCentreAttendance(attendanceHost,{...attendance,exam:'winter',initialSection,
    row:winterAttendanceDay(draft,{classId:selectedClass,paperId:'winter|'+selectedClass+'|'+d.day})});
  }
 }
 day.onchange=()=>{
  if(!canChange()){day.value=String(attendance.state.winterDay);return;}
  draw();
 };
 draw();
}
