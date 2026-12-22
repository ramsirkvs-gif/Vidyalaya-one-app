import {boardDateLabel,schoolBoardDateSheet} from './cbse-board-datesheet-model.js';
import {contactNumbers,dialNumber} from './cbse-contact-model.js';
import {el} from './cbse-ui.js';
import {isWinterAttendanceTarget} from './cbse-winter-timetable.js';

const subjectOrder=new Map([['Mathematics',0],['Science',1],['Artificial Intelligence',3]]);
const subjectRank=subject=>subjectOrder.get(subject)??2;

export function winterAttendanceReportRows({draft,classId,students,records,groups,academicBand}){
 const report=new Map();
 const roster=schoolBoardDateSheet(draft,classId).rows;
 for(const {subject,teacher,sections,codes} of groups){
  const key=JSON.stringify([subject,teacher]);
  const row=report.get(key)||{subject,teacher,sections:new Set(),students:new Map()};
  for(const section of sections)row.sections.add(section);
  for(const paper of roster){
   if(!paper.codes.some(code=>codes.includes(code)))continue;
   const keys=new Set(paper.studentKeys);
   for(const student of students){
    if(student.transfer||!sections.includes(student.section)||!keys.has(student.key))continue;
    row.students.set(student.key,student);
   }
  }
  report.set(key,row);
 }
 return [...report.values()].sort((a,b)=>subjectRank(a.subject)-subjectRank(b.subject)||a.subject.localeCompare(b.subject)||a.teacher.localeCompare(b.teacher)).map(row=>{
  let targetPresent=0,otherPresent=0;
  const targetAbsent=[];
  for(const student of row.students.values()){
   const target=isWinterAttendanceTarget(academicBand(student.key));
   const status=records[student.key]?.status;
   if(target&&status==='reported')targetPresent++;
   if(target&&status==='not-reported')targetAbsent.push(student);
   if(!target&&status==='reported')otherPresent++;
  }
  return {...row,targetPresent,targetAbsent,otherPresent};
 });
}

export function renderWinterAttendanceReport(parent,{paper,...options}){
 const rows=winterAttendanceReportRows(options);
 const scroll=el('div',undefined,'table-scroll'),table=el('table',undefined,'board-formal-table');
 const head=table.createTHead(),top=head.insertRow(),bottom=head.insertRow(),body=table.createTBody();
 for(const [text,rowSpan,colSpan] of [['Subject',2,1],['Sections',2,1],['Teacher',2,1],['Part T · Targeted',1,3],['Part O · Others',1,1]]){
  const th=el('th',text);th.rowSpan=rowSpan;th.colSpan=colSpan;th.scope=colSpan>1?'colgroup':'col';top.append(th);
 }
 for(const text of ['Present','Absent','Call student','Present']){
  const th=el('th',text);th.scope='col';bottom.append(th);
 }
 for(const row of rows){
  const tr=body.insertRow();
  for(const value of [row.subject,[...row.sections].sort().join('+'),row.teacher,row.students.size?row.targetPresent:'—',row.students.size?row.targetAbsent.length:'—'])tr.insertCell().textContent=value;
  const calls=tr.insertCell();
  if(!row.students.size)calls.textContent='No matched roster';
  else if(!row.targetAbsent.length)calls.textContent='No students marked absent';
  else{
   const list=el('details');list.append(el('summary','View call links ('+row.targetAbsent.length+')'));
   for(const student of row.targetAbsent){
    const line=el('div',undefined,'contact-number-actions');
    line.append(el('span',student.name+' · '+student.classId+'-'+student.section));
    const numbers=contactNumbers(student.contact).filter(number=>dialNumber(number.phone));
    for(const number of numbers){
     const call=el('a','Call '+number.label,'button');
     call.href='tel:'+dialNumber(number.phone);
     call.setAttribute('aria-label','Call '+number.label+' for '+student.name);
     line.append(call);
    }
    if(!numbers.length)line.append(el('small','No phone number saved'));
    list.append(line);
   }
   calls.append(list);
  }
  tr.insertCell().textContent=row.students.size?row.otherPresent:'—';
 }
 scroll.append(table);
 parent.replaceChildren(el('h4',(paper.mock?'Mock attendance report':'Attendance report')+' · '+boardDateLabel(paper.date)),
  el('p','Part T includes students flagged Critical Fail, Fail or Borderline in Mission. Open View call links in the Call student column to call a Part T absentee. Unmarked students are excluded from the counts.'),scroll);
}
