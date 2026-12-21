import {studentIndex} from './cbse-mission-model.js';
import {effectiveStudentMarks} from './cbse-maths-carryover.js';
import {schoolPreboard1DateSheet} from './cbse-preboard1-datesheet.js';
import {PREBOARD2_DATES} from './cbse-preboard2-datesheet.js';

import {isMCQResult,isMonthlyResult,pb1ApprovalKey,pb1ResultBand,PB1_SAMAGAM_SOURCE} from './cbse-academic-exam-kind.js';

export {pb1ResultBand};
export const PAPER_COMMENT_LIMIT=1000;
export function paperDiscussionComment(value=''){
 if(typeof value!=='string'||value.length>PAPER_COMMENT_LIMIT)throw Error('Enter a comment of up to '+PAPER_COMMENT_LIMIT+' characters.');
 return value.trim();
}

export function pb1Scopes(draft,mission,staff,teacherIds,teacherIdentity=id=>id,checkers=()=>[],pb2=false){
 const allocations=Object.values(mission.allocations||{}),scopes=[],seen=new Set();
 for(const classId of ['X','XII']){
  if(!draft?.classes?.[classId])continue;
  for(const paper of schoolPreboard1DateSheet(draft,classId).rows){
   const pb2Date=PREBOARD2_DATES[classId]?.[paper.codes[0]];
   if(pb2&&!pb2Date)continue;
   for(const {sectionId,subjectId} of paper.subjectRefs){
    const section=draft.classes[classId].sections[sectionId],subject=section.subjects[subjectId];
    const key=JSON.stringify([classId,sectionId,subjectId]);
    if(seen.has(key))continue;
    seen.add(key);
    const teachers=[...new Set(allocations.filter(a=>a.classId===classId&&a.sectionId===sectionId&&a.subjectId===subjectId).map(a=>a.staffId))];
    if(teacherIds&&![...teachers,...checkers({classId,section:section.name,subject:subject.name,paperName:paper.name})].some(id=>teacherIds.has(id)))continue;
    const namedTeachers=new Map();
    for(const id of teachers){
     const identity=teacherIdentity(id),name=staff[identity]?.name||staff[id]?.name;
     if(name)namedTeachers.set(identity,{key:identity,name});
    }
    const additional=paper.codes.some(code=>['417','843'].includes(code))||subject.additional===true||/\badditional\b/i.test(subject.name);
    const approval=mission.pb1Approvals?.[pb1ApprovalKey(classId,sectionId,subjectId)];
    const samagamFinal=approval?.source===PB1_SAMAGAM_SOURCE;
    const approvedAt=approval?.approvedAt||0,discussionComment=approval?.discussionComment||'';
    scopes.push({classId,sectionId,section:section.name,subjectId,subject:subject.name,paperName:paper.name,date:paper.date,code:paper.codes[0],maximum:!pb2&&samagamFinal?approval.maximum:paper.marks,samagamFinal,approvedAt,discussionComment,additional,
     ...(pb2?{pb2Date}:{}),
     teachers:[...namedTeachers.values()],teacher:[...namedTeachers.values()].map(person=>person.name).join(' / ')});
   }
  }
 }
 return scopes;
}
export function pb1Report(draft,mission,staff,teacherIds,teacherIdentity,checkers,pb2=false){
 const scopes=pb1Scopes(draft,mission,staff,teacherIds,teacherIdentity,checkers,pb2),people=studentIndex(draft),byStudent={},rows=[];
 for(const [id,mark] of Object.entries(mission.marks||{}))(byStudent[mark.studentKey]??={})[id]=mark;
 for(const [scope,info] of scopes.entries()){
  const {classId,sectionId,subjectId,date}=info;
  for(const student of Object.values(people)){
   if(student.classId!==classId||student.sectionId!==sectionId||!student.subjects?.[subjectId])continue;
   let before,current,second;
   for(const [id,mark] of Object.entries(effectiveStudentMarks(student,byStudent[student.key]))){
    const exam=mission.exams?.[mark.examId];
    if(mark.subjectId!==subjectId||!exam||exam.classId!==classId||isMCQResult(exam,mark))continue;
    const item={...mark,id,exam};
    const newer=other=>!other||exam.date>other.exam.date||exam.date===other.exam.date&&(mark.updatedAt||0)>=(other.updatedAt||0);
    if(exam.type==='PB-1'&&!mark.sourceSubjectId&&exam.date.startsWith(date.slice(0,7))){
     if(newer(current))current=item;
    }else if(pb2&&exam.type==='PB-2'&&!mark.sourceSubjectId&&exam.date===info.pb2Date&&newer(second))second=item;
    else if(!pb2&&isMonthlyResult(exam,mark)&&exam.date<(exam.date.length===7?date.slice(0,7):date)&&newer(before))before=item;
   }
   if(info.approvedAt)current=mission.pb1Approvals[pb1ApprovalKey(classId,sectionId,subjectId)].marks?.[student.key];
   if(pb2){
    before=current;
    const approval=mission.pb2Approvals?.[pb1ApprovalKey(classId,sectionId,subjectId)];
    current=approval?.approvedAt?approval.marks?.[student.key]:second;
   }
   const result=mark=>{
    if(!mark)return null;
    const percentage=mark.absent?null:mark.score*100/mark.maximum;
    const band=pb1ResultBand(percentage,mark.maximum,mark.importSource);
    return {score:mark.absent?null:mark.score,maximum:mark.maximum,percentage,absent:mark.absent,importSource:mark.importSource||'',
     band,
     failed:band==='critical'||band==='red',borderline:band==='yellow',exam:mark.exam.name,date:mark.exam.date};
   };
   rows.push({scope,key:student.key,name:student.name,roll:student.roll??'',before:result(before),current:result(current),
    ...(current&&!current.sourceSubjectId?{markId:current.id,examId:current.examId}:{})});
  }
 }
 rows.sort((a,b)=>a.scope-b.scope||String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true})||a.name.localeCompare(b.name));
 const reportScopes=pb2?scopes.map(({pb2Date,...scope})=>{
  const approval=mission.pb2Approvals?.[pb1ApprovalKey(scope.classId,scope.sectionId,scope.subjectId)];
  return {...scope,date:pb2Date,samagamFinal:false,approvedAt:approval?.approvedAt||0,discussionComment:approval?.discussionComment||''};
 }):scopes;
 return {revision:mission.revision||0,scopes:reportScopes,rows};
}
export function pb1CategoryCounts(rows,key){
 const counts={critical:0,red:0,yellow:0,pass:0,green:0,absent:0,missing:0,appeared:0};
 let total=0;
 for(const row of rows){
  const mark=row[key];
  if(!mark){counts.missing++;continue;}
  if(mark.absent){counts.absent++;continue;}
  if(mark.percentage==null){counts.missing++;continue;}
  counts.appeared++;total+=mark.percentage;
  if(Object.hasOwn(counts,mark.band))counts[mark.band]++;
 }
 const failed=counts.critical+counts.red,passed=counts.yellow+counts.pass+counts.green;
 return {...counts,failed,passed,enrolled:rows.length,passPercentage:counts.appeared?passed/counts.appeared*100:null,
  enrolledPassPercentage:rows.length?passed/rows.length*100:null,
  average:counts.appeared?total/counts.appeared:null};
}
export function pb1SmartStudents(rows){
 const grouped=new Map();
 for(const row of rows){
  if(!grouped.has(row.key))grouped.set(row.key,[]);
  grouped.get(row.key).push(row);
 }
 const appeared=mark=>Number.isFinite(mark?.percentage);
 return [...grouped.values()].map(papers=>{
  const current=papers.filter(row=>appeared(row.current));
  const matched=current.filter(row=>appeared(row.before)),failed=current.some(row=>row.current.failed);
  return {papers,current,matched,failed,incomplete:papers.some(row=>!row.current?.absent&&!appeared(row.current)),
   absent:papers.some(row=>row.current?.absent),pending:papers.some(row=>!row.current),
   critical:current.some(row=>row.current.band==='critical'),
   borderline:!failed&&current.some(row=>row.current.band==='yellow'),
   percentage:current.length?current.reduce((sum,row)=>sum+row.current.percentage,0)/current.length:null,
   previousPassed:matched.length>0&&matched.every(row=>!row.before.failed),
   pairedPassed:matched.length>0&&matched.every(row=>!row.current.failed)};
 });
}
export function pb1SmartSummary(rows){
 const students=pb1SmartStudents(rows);
 const summary={students:students.length,assessed:0,incomplete:0,absent:0,pending:0,passed:0,enrolledPassed:0,failed:0,critical:0,borderline:0,
  score90:0,score75:0,score50:0,paired:0,previousPassed:0,pairedPassed:0};
 for(const student of students){
  if(student.incomplete)summary.incomplete++;
  if(student.absent)summary.absent++;
  if(student.pending)summary.pending++;
  if(!student.current.length)continue;
  summary.assessed++;
  if(student.failed)summary.failed++;else summary.passed++;
  if(!student.failed&&!student.absent&&!student.incomplete)summary.enrolledPassed++;
  if(student.critical)summary.critical++;
  if(student.borderline)summary.borderline++;
  for(const cutoff of [90,75,50])if(student.percentage>=cutoff)summary['score'+cutoff]++;
  if(student.matched.length)summary.paired++;
  if(student.previousPassed)summary.previousPassed++;
  if(student.pairedPassed)summary.pairedPassed++;
 }
 return summary;
}
export function pb1Metrics(rows){
 const paired=rows.filter(row=>row.before?.percentage!=null&&row.current?.percentage!=null);
 const average=key=>paired.length?paired.reduce((sum,row)=>sum+row[key].percentage,0)/paired.length:null;
 const pass=key=>paired.length?paired.filter(row=>!row[key].failed).length/paired.length*100:null;
 return {paired:paired.length,total:rows.length,recorded:rows.filter(row=>row.current).length,
  absent:rows.filter(row=>row.current?.absent).length,beforePass:pass('before'),currentPass:pass('current'),
  beforeAverage:average('before'),currentAverage:average('current')};
}
export function pb1Risk(rows,resultKey='current'){
 const students=new Map();
 for(const row of rows){
  if(!students.has(row.key))students.set(row.key,{name:row.name,scope:row.scope,failed:[],borderline:[],unavailable:[]});
  const student=students.get(row.key);
  const result=row[resultKey];
  if(result?.failed)student.failed.push(row.scope);
  if(result?.borderline)student.borderline.push(row.scope);
  if(result?.percentage==null)student.unavailable.push(row.scope);
 }
 return [...students.values()];
}
