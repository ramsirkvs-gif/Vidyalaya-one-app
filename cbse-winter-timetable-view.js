import {el,options} from './cbse-ui.js';
import {WINTER_TITLE,WINTER_PERIODS,WINTER_TIMETABLE,WINTER_DAYS,winterAttendanceDay} from './cbse-winter-timetable.js';
import {renderExamCentreAttendance} from './cbse-exam-centre-view.js';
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
 const classXIIDownload=el('button','Class XII timetable PDF · Awaiting timetable');
 classXIIDownload.type='button';classXIIDownload.disabled=true;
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
   tableHost.append(el('p','The Class XII period timetable is awaiting the school’s update.'));
  }
  attendanceHost=el('section');
  details.append(attendanceHost);
  renderExamCentreAttendance(attendanceHost,{...attendance,exam:'winter',row:winterAttendanceDay(draft,{classId:selectedClass,paperId:'winter|'+selectedClass+'|'+d.day})});
 }
 day.onchange=()=>{
  if(!canChange()){day.value=String(attendance.state.winterDay);return;}
  draw();
 };
 draw();
}
