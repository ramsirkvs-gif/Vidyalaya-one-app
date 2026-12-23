import {boardDateLabel,schoolBoardDateSheet} from './cbse-board-datesheet-model.js';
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
