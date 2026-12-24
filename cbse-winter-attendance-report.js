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

export function renderWinterAttendanceReport(parent,{paper,students,records}){
 const sections=new Map();
 for(const student of students){
  if(student.transfer)continue;
  const group=sections.get(student.section)||{registered:0,present:[]};
  group.registered++;
  if(records[student.key]?.status==='reported')group.present.push(student);
  sections.set(student.section,group);
 }
 const groups=[...sections].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
 const total=groups.reduce((sum,[,group])=>sum+group.present.length,0);
 parent.replaceChildren(
  el('h4','Attendance report · '+boardDateLabel(paper.date)),
  el('p','Class '+paper.classId+' · '+total+' present','exam-centre-totals')
 );
 for(const [section,group] of groups){
  const block=el('section');
  block.append(el('h4','Class '+paper.classId+'-'+section+' · '+group.present.length+' present of '+group.registered+' registered'));
  if(group.present.length){
   const list=el('ul',undefined,'winter-present-students');
   for(const student of group.present)list.append(el('li',student.name+' · Roll '+student.roll));
   block.append(list);
  }
  parent.append(block);
 }
}

export function winterAttendanceReportRows({subjects,students,records,academicBand}){
 return subjects.map(({subject,enrolled})=>{
  const subjectStudents=students.filter(student=>!student.transfer&&enrolled.has(student.key));
  const registeredBySection=new Map();
  let targetPresent=0,otherPresent=0;
  let targetAbsent=0,targetUnmarked=0;
  const followUp=[];
  for(const student of subjectStudents){
   registeredBySection.set(student.section,(registeredBySection.get(student.section)||0)+1);
   const status=records[student.key]?.status;
   const bands=[...enrolled.get(student.key)].map(id=>academicBand(student.key,id));
   const band=performanceOrder.find(value=>bands.includes(value));
   if(band&&status==='reported')targetPresent++;
   if(band&&status!=='reported'){
    const absent=status==='not-reported';
    if(absent)targetAbsent++;
    else targetUnmarked++;
    followUp.push({student,band,absent});
   }
   if(!band&&status==='reported')otherPresent++;
  }
  followUp.sort((a,b)=>performanceOrder.indexOf(a.band)-performanceOrder.indexOf(b.band));
  return {subject,rosterSize:subjectStudents.length,registeredBySection,targetPresent,targetAbsent,targetUnmarked,followUp,otherPresent};
 });
}

export function renderWinterSubjectCallReport(parent,options){
 const rows=winterAttendanceReportRows(options);
 const openSubjects=new Set([...parent.querySelectorAll('details[open][data-subject]')].map(list=>list.dataset.subject));
 const sectionNames=[...new Set(options.students.map(student=>student.section))].sort();
 const sections=sectionNames.join('+');
 const scroll=el('div',undefined,'table-scroll winter-call-report'),table=el('table',undefined,'board-formal-table');
 const head=table.createTHead(),top=head.insertRow(),bottom=head.insertRow(),body=table.createTBody();
 for(const [text,rowSpan,colSpan] of [['Subject',2,1],['Part T · Targeted ('+sections+')',1,4],['Part O · Others ('+sections+')',1,1]]){
  const th=el('th',text);th.rowSpan=rowSpan;th.colSpan=colSpan;th.scope=colSpan>1?'colgroup':'col';top.append(th);
 }
 for(const text of ['Present','Absent','Unmarked','Call student','Present']){
  const th=el('th',text);th.scope='col';bottom.append(th);
 }
 for(const row of rows){
  const tr=body.insertRow();
  const subjectCell=tr.insertCell();
  subjectCell.className='winter-call-subject';
  subjectCell.append(el('strong',row.subject));
  if(row.rosterSize){
   const breakdown=sectionNames.map(section=>section+' '+(row.registeredBySection.get(section)||0)).join(' · ');
   subjectCell.append(el('small',breakdown+' · '+row.rosterSize+' registered'));
  }
  for(const [label,value] of [['T Present',row.targetPresent],['T Absent',row.targetAbsent],['T Unmarked',row.targetUnmarked]]){
   const count=tr.insertCell();
   count.dataset.label=label;
   count.textContent=row.rosterSize?value:'—';
  }
  const calls=tr.insertCell();
  calls.className='winter-call-links';
  if(!row.rosterSize)calls.textContent='No matched roster';
  else if(!row.followUp.length)calls.textContent='No students to call';
  else{
   const list=el('details');
   list.dataset.subject=row.subject;
   list.open=openSubjects.has(row.subject);
   list.append(el('summary','View call links ('+row.followUp.length+')'));
   for(const {student,band,absent} of row.followUp){
    const entry=el('div',undefined,'winter-call-student');
    entry.append(el('strong',student.name+' · '+student.classId+'-'+student.section),
     el('small',performanceLabels[band],'band '+band),
     el('div',absent?'Marked absent':'Attendance unmarked'));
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
  const other=tr.insertCell();
  other.dataset.label='O Present';
  other.textContent=row.rosterSize?row.otherPresent:'—';
 }
 scroll.append(table);
 parent.replaceChildren(el('p','Call links cover Part T students recorded absent or still unmarked. Part T uses the student’s performance in that subject.'),scroll);
}
