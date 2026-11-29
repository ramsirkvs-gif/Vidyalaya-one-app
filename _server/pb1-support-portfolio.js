import {hqPB1Verification} from './pb1-hq-verification.js';
import {RECORD_KINDS,studentIndex} from '../cbse-mission-model.js';
import {studentRemedialParticipation} from '../cbse-remedial-participation.js';

import {isMCQResult,isMonthlyResult,PB1_SAMAGAM_SOURCE} from '../cbse-academic-exam-kind.js';
import {mcqAttendanceIndex,mcqResultDetails} from '../cbse-mcq-participation.js';
import {facultyPortraitSource} from '../cbse-faculty-portrait.js';
import {validateStudentPhoto} from '../cbse-student-photo.js';
import {effectiveStudentMarks,currentMarkSubject} from '../cbse-maths-carryover.js';

const {updated,groups}=hqPB1Verification();
// Match completed subject blocks from the HQ return, including both Class X Maths variants.
const reported=new Set(groups.filter(group=>!group.total.at(-1)&&group.sections.every(paper=>paper.samagamFinal||paper.frozen))
 .flatMap(group=>group.sections.map(paper=>JSON.stringify([paper.section,paper.paper]))));
const paperKey=paper=>JSON.stringify([paper.classId+paper.section,paper.paperName]);
export const portfolioCaseKey=(student,paper)=>JSON.stringify([student,paper.subjectId]);

const targetBands=['critical','red','yellow'];

const isAI=subject=>/^(?:AI|ARTIFICIAL INTELLIGENCE)$/i.test(subject.trim());
function comparePortfolioSubjects(a,b){
 const nameA=a.paperName||a.subject,nameB=b.paperName||b.subject;
 return Number(isAI(nameA))-Number(isAI(nameB))||
  targetBands.indexOf(a.band)-targetBands.indexOf(b.band)||nameA.localeCompare(nameB);
}

export function isPB1PerformanceTarget(mark){
 return mark?.importSource===PB1_SAMAGAM_SOURCE&&!mark.absent&&targetBands.includes(mark.band);
}

export function portfolioPerformanceTargets(report,canView=()=>true){
 const students=new Map();
 for(const {scope,key,name,roll,current} of report.rows){
  const paper=report.scopes[scope];
  if(!isPB1PerformanceTarget(current)||!canView(paper))continue;
  if(!students.has(key))students.set(key,{key,name,roll,classId:paper.classId,section:paper.classId+paper.section,subjects:[]});
  students.get(key).subjects.push({subject:paper.paperName||paper.subject,score:current.score,maximum:current.maximum,band:current.band});
 }
 for(const student of students.values())student.subjects.sort(comparePortfolioSubjects);
 return [...students.values()].sort((a,b)=>b.subjects.length-a.subjects.length||a.section.localeCompare(b.section)||String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true})||a.name.localeCompare(b.name));
}

export function portfolioCases(report,teacherIds){
 return report.rows.flatMap(row=>{
  const paper=report.scopes[row.scope],mark=row.current;
  if(!paper.approvedAt||!mark||mark.absent||!Number.isFinite(mark.percentage))return [];
  const eligible=mark.importSource===PB1_SAMAGAM_SOURCE?isPB1PerformanceTarget(mark):
   reported.has(paperKey(paper))&&mark.percentage<33;
  if(!eligible)return [];
  if(teacherIds&&!paper.teachers.some(teacher=>teacherIds.has(teacher.key)))return [];
  return [{row,paper,key:portfolioCaseKey(row.key,paper)}];
 });
}

export function portfolioView(cases,mission,actions,teacherIds,draft,directory={},advisories={},staffView=false){
 const teachers=new Map(),students=new Map(),people=studentIndex(draft),mcqIndex=mcqAttendanceIndex(mission);
 for(const {row,paper,key,canRecordIssues,canRecordPlan} of cases){
  if(!students.has(row.key)){
   const mcq=[...(mcqIndex.get(row.key)?.values()||[])].map(mark=>{
    const {testDate,subjectName,teacherName,evaluatedAt}=mcqResultDetails(mission,draft,mark);
    return {paperId:mark.paperId,date:testDate,subject:subjectName,teacher:teacherName,evaluatedAt,score:mark.score,maximum:mark.maximum};
   }).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.evaluatedAt-a.evaluatedAt);
   const remedialClasses=studentRemedialParticipation(mission,row.key).map(({date,subjectName,teacherName,purpose})=>
    ({date,subjectName,teacherName,purpose}));
   const student={key:row.key,name:row.name,roll:row.roll,section:paper.classId+paper.section,subjects:[],mcq,canRecordIssues,issueKey:JSON.stringify(['issues',row.key]),
    issues:Object.values(actions?.[JSON.stringify(['issues',row.key])]||{}).sort((a,b)=>b.at-a.at),remedialClasses,remedialCount:remedialClasses.length};
   try{student.photo=validateStudentPhoto(mission.studentPhotos?.[row.key]).dataUrl;}catch{/* A missing or invalid portrait uses initials. */}
   students.set(row.key,student);
  }
  const records=Object.values(mission.records||{}).filter(record=>record.studentKey===row.key&&
   (!record.subjectId||record.subjectId===paper.subjectId)&&
   (record.visibility==='general'||!staffView&&(!teacherIds||teacherIds.has(record.authorId))));
  const evidence=records.map(record=>({date:record.date,source:RECORD_KINDS[record.kind]||'Portal record',detail:[record.notes,record.outcome].filter(Boolean).join(' · ')}));
  const remedial=studentRemedialParticipation(mission,row.key,[paper.subjectId]);
  for(const session of remedial)
   evidence.push({date:session.date,source:'Remedial attendance',detail:[session.purpose,session.teacherName].filter(Boolean).join(' · ')});
  const person=people[row.key]||{key:row.key};
  const mcqCount=[...(mcqIndex.get(row.key)?.values()||[])].filter(mark=>currentMarkSubject(person,mark.subjectId)===paper.subjectId).length;
  const assessments=[];
  for(const mark of Object.values(effectiveStudentMarks(person,mission.marks))){
   const exam=mission.exams?.[mark.examId];
   if(mark.subjectId!==paper.subjectId||!exam||exam.type==='PB-1'||isMCQResult(exam,mark)||mcqIndex.get(row.key)?.has(mark.paperId))continue;
   assessments.push({date:exam.date,name:exam.name,monthly:isMonthlyResult(exam,mark),score:mark.score,maximum:mark.maximum,absent:mark.absent});
  }
  assessments.push({date:paper.date,name:'PB-1',score:row.current.score,maximum:row.current.maximum,pb1:true});
  assessments.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  for(const task of Object.values(mission.tasks||{})){
   if(task.studentKey!==row.key||task.status!=='done'||staffView&&task.visibility!=='general'||teacherIds&&!teacherIds.has(task.staffId))continue;
   evidence.push({date:task.due,source:'Completed Mission task',detail:[task.title,task.outcome].filter(Boolean).join(' · ')});
  }
  evidence.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const teacherKeys=(paper.teachers||[]).map(({key:teacherKey,name})=>{
   if(!teachers.has(teacherKey)){
    const person=directory[teacherKey];
    teachers.set(teacherKey,{name,designation:person?.designation||'',photo:facultyPortraitSource(teacherKey,person)});
   }
   return teacherKey;
  });
  students.get(row.key).subjects.push({key,subject:paper.subject,paperName:paper.paperName,band:row.current.band,teacher:paper.teacher,teacherKeys,canRecordPlan,
   score:row.current.score,maximum:row.current.maximum,assessments,evidence,remedialCount:remedial.length,mcqCount,advisory:advisories[key],actions:Object.values(actions?.[key]||{}).sort((a,b)=>b.at-a.at)});
 }
 for(const student of students.values())student.subjects.sort(comparePortfolioSubjects);
 return {updated:mission.samagamPB1?updated:'24/11/2026 18:45:35 IST',teachers:Object.fromEntries(teachers),students:[...students.values()].sort((a,b)=>a.section.localeCompare(b.section)||String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true}))};
}

export function portfolioAction(input,actor,at){
 const clean=(field,limit)=>{
  const value=input[field];
  if(typeof value!=='string'||value.length>limit)throw Error('Check the length of the action fields.');
  return value.trim();
 };
 const optional=(field,limit)=>input[field]===undefined?'':clean(field,limit);
 if(input.kind==='issues'){
  const issues=optional('issues',1500),attendanceMonitoring=optional('attendanceMonitoring',800),primeMentorship=optional('primeMentorship',800);
  if(!issues&&!attendanceMonitoring&&!primeMentorship)throw Error('Enter a student issue, attendance monitoring or Prime Mentorship update.');
  return {issues,...(attendanceMonitoring?{attendanceMonitoring}:{}),...(primeMentorship?{primeMentorship}:{}),at,teacher:actor.name};
 }
 const taken=clean('taken',1500),plan=clean('plan',1500),progress=clean('progress',800),review=clean('review',10);
 const causes=optional('causes',1500),remedialReport=optional('remedialReport',500),mcqReport=optional('mcqReport',500);
 if(!causes&&!taken&&!plan&&!progress&&!remedialReport&&!mcqReport)throw Error('Enter an effort, a cause, an action plan, a progress update or a short report.');
 if(review&&(!/^\d{4}-\d{2}-\d{2}$/.test(review)||!Number.isFinite(Date.parse(review))||new Date(review).toISOString().slice(0,10)!==review))
  throw Error('Enter a valid review date.');
 return {taken,plan,progress,review,...(causes?{causes}:{}),...(remedialReport?{remedialReport}:{}),...(mcqReport?{mcqReport}:{}),at,teacher:actor.name};
}
