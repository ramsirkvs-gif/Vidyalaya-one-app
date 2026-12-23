import {boardDateLabel,schoolBoardDateSheet} from './cbse-board-datesheet-model.js';
import {contactNumbers,dialNumber} from './cbse-contact-model.js';
import {el} from './cbse-ui.js';

const performanceLabels={critical:'Critical Fail',red:'Fail',yellow:'Borderline'};
const performanceOrder=Object.keys(performanceLabels);

const subjectOrder=new Map([['Mathematics',0],['Science',1],['Artificial Intelligence',3]]);
const subjectRank=subject=>subjectOrder.get(subject)??2;

const winterSubjects={
 X:{Mathematics:['041','241'],Science:['086'],'Social Science':['087'],'Artificial Intelligence':['417']},
 XII:{Physics:['042'],'Artificial Intelligence':['843'],History:['027'],Mathematics:['041'],Economics:['030'],
  'Political Science':['028'],Chemistry:['043'],Accountancy:['055'],'Computer Science':['083'],
  'Business Studies':['054'],'Informatics Practices':['065']}
};

export function winterAttendanceSubjects(draft,classId){
 const roster=schoolBoardDateSheet(draft,classId).rows;
 const sections=draft.classes?.[classId]?.sections||{};
 return Object.entries(winterSubjects[classId]||{}).sort(([a],[b])=>subjectRank(a)-subjectRank(b)||a.localeCompare(b)).map(([subject,codes])=>{
  const enrolled=new Map();
  for(const paper of roster){
   if(!paper.codes.some(code=>codes.includes(code)))continue;
   for(const {sectionId,subjectId} of paper.subjectRefs){
    for(const [studentId,student] of Object.entries(sections[sectionId]?.students||{})){
     if(!student.subjects?.[subjectId])continue;
     const key=classId+':'+sectionId+':'+studentId;
     const subjectIds=enrolled.get(key)||new Set();
     subjectIds.add(subjectId);
     enrolled.set(key,subjectIds);
    }
   }
  }
  return {subject,enrolled};
 });
}

export function winterAttendanceReportRows({subjects,students,records,academicBand}){
 return subjects.map(({subject,enrolled})=>{
  const subjectStudents=students.filter(student=>!student.transfer&&enrolled.has(student.key));
  const registeredBySection=new Map();
  let targetPresent=0,otherPresent=0;
  const targetAbsent=[];
  for(const student of subjectStudents){
   registeredBySection.set(student.section,(registeredBySection.get(student.section)||0)+1);
   const status=records[student.key]?.status;
   if(status!=='reported'&&status!=='not-reported')continue;
   const bands=[...enrolled.get(student.key)].map(id=>academicBand(student.key,id));
   const band=performanceOrder.find(value=>bands.includes(value));
   if(band&&status==='reported')targetPresent++;
   if(band&&status==='not-reported')targetAbsent.push({student,band});
   if(!band&&status==='reported')otherPresent++;
  }
  targetAbsent.sort((a,b)=>performanceOrder.indexOf(a.band)-performanceOrder.indexOf(b.band));
  return {subject,rosterSize:subjectStudents.length,registeredBySection,targetPresent,targetAbsent,otherPresent};
 });
}

export function renderWinterAttendanceReport(parent,{paper,...options}){
 const rows=winterAttendanceReportRows(options);
 const sectionNames=[...new Set(options.students.map(student=>student.section))].sort();
 const sections=sectionNames.join('+');
 const presentBySection=new Map(sectionNames.map(section=>[section,0]));
 let presentTotal=0;
 for(const student of options.students){
  if(student.transfer||options.records[student.key]?.status!=='reported')continue;
  presentBySection.set(student.section,presentBySection.get(student.section)+1);
  presentTotal++;
 }
 const sectionTotals=sectionNames.map(section=>section+' '+presentBySection.get(section)).join(' · ');
 const scroll=el('div',undefined,'table-scroll'),table=el('table',undefined,'board-formal-table');
 const head=table.createTHead(),top=head.insertRow(),bottom=head.insertRow(),body=table.createTBody();
 for(const [text,rowSpan,colSpan] of [['Subject',2,1],['Part T · Targeted ('+sections+')',1,3],['Part O · Others ('+sections+')',1,1]]){
  const th=el('th',text);th.rowSpan=rowSpan;th.colSpan=colSpan;th.scope=colSpan>1?'colgroup':'col';top.append(th);
 }
 for(const text of ['Present','Absent','Call student','Present']){
  const th=el('th',text);th.scope='col';bottom.append(th);
 }
 for(const row of rows){
  const tr=body.insertRow();
  const subjectCell=tr.insertCell();
  subjectCell.append(el('div',row.subject));
  if(row.rosterSize){
   const breakdown=sectionNames.map(section=>section+' '+(row.registeredBySection.get(section)||0)).join(' · ');
   subjectCell.append(el('small',breakdown+' · '+row.rosterSize+' registered'));
  }
  for(const value of [row.rosterSize?row.targetPresent:'—',row.rosterSize?row.targetAbsent.length:'—'])tr.insertCell().textContent=value;
  const calls=tr.insertCell();
  if(!row.rosterSize)calls.textContent='No matched roster';
  else if(!row.targetAbsent.length)calls.textContent='No students marked absent';
  else{
   const list=el('details');list.append(el('summary','View call links ('+row.targetAbsent.length+')'));
   for(const {student,band} of row.targetAbsent){
    const entry=el('div',undefined,'winter-call-student');
    entry.append(el('div',student.name+' · '+student.classId+'-'+student.section),
     el('small',performanceLabels[band],'band '+band));
    const line=el('div',undefined,'contact-number-actions');
    const numbers=contactNumbers(student.contact).filter(number=>dialNumber(number.phone));
    for(const number of numbers){
     const call=el('a','Call '+number.label,'button');
     call.href='tel:'+dialNumber(number.phone);
     call.setAttribute('aria-label','Call '+number.label+' for '+student.name);
     line.append(call);
    }
    if(!numbers.length)line.append(el('small','No phone number saved'));
    entry.append(line);
    list.append(entry);
   }
   calls.append(list);
  }
  tr.insertCell().textContent=row.rosterSize?row.otherPresent:'—';
 }
 scroll.append(table);
 parent.replaceChildren(el('h4',(paper.mock?'Mock attendance report':'Attendance report')+' · '+boardDateLabel(paper.date)),
  el('p','Class '+paper.classId+' present · '+sectionTotals+' · Total '+presentTotal,'exam-centre-totals'),
  el('p','Each subject combines saved attendance across all sections for students enrolled in that subject. Part T uses each student’s Critical Fail, Fail or Borderline result in that subject. Open View call links in the Call student column to call a Part T absentee. Unmarked students are excluded from the counts.'),scroll);
}
