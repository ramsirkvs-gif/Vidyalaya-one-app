import test from 'node:test';
import assert from 'node:assert/strict';
import {portfolioCases,portfolioPerformanceTargets,portfolioAction} from '../_server/pb1-support-portfolio.js';
import {pb1ConferenceOverview} from '../_server/pb1-hq-verification.js';
import {PB1_SAMAGAM_SOURCE} from '../cbse-academic-exam-kind.js';

test('Task 5 includes failed and borderline results from final Samagam papers',()=>{
 const paper={classId:'X',section:'A',paperName:'English',subjectId:'184',approvedAt:1};
 const result={scope:0,key:'X:a:one',current:{importSource:PB1_SAMAGAM_SOURCE,percentage:30,failed:true,band:'red'}};
 const borderline={...result,key:'X:a:two',current:{...result.current,percentage:40,failed:false,band:'yellow'}};
 const report={scopes:[paper],rows:[result,borderline,{...result,current:{...result.current,failed:false,band:'green'}}]};
 assert.deepEqual(portfolioCases(report).map(entry=>entry.row),[result,borderline]);
});

test('conference stream totals reconcile with Class XII and the overview contains aggregate figures only',()=>{
 const {classes,streams,subjects}=pb1ConferenceOverview();
 assert.deepEqual(classes.map(({classId,appeared,passed})=>[classId,appeared,passed]),[['X',97,79],['XII',138,115]]);
 for(const key of ['roster','appeared','absent','passed','failed']){
  assert.equal(streams.reduce((sum,row)=>sum+row[key],0),classes[1][key]);
 }
 assert.ok(subjects.length>0);
 for(const row of [...classes,...streams,...subjects]){
  assert.equal(row.appeared+row.absent,row.roster);
  assert.equal(row.passed+row.failed,row.appeared);
  assert.equal(row.students,undefined);
 }
});

test('performance targets show only permitted final Samagam critical, failed and borderline subjects',()=>{
 const scopes=[
  {classId:'X',section:'A',paperName:'English'},
  {classId:'X',section:'A',paperName:'Maths'},
  {classId:'XII',section:'B',paperName:'Physics'}
 ];
 const row=(scope,band,overrides={})=>({scope,key:scope===2?'y':'x',name:scope===2?'Example B':'Example A',roll:1,
  current:{importSource:PB1_SAMAGAM_SOURCE,band,score:25,maximum:80,...overrides}});
 const rows=[row(0,'yellow'),row(1,'critical'),row(2,'red'),row(0,'green'),row(1,'red',{absent:true}),row(2,'red',{importSource:'local'})];
 const all=portfolioPerformanceTargets({scopes,rows});
 assert.deepEqual(all.map(({section,subjects})=>[section,subjects.map(s=>[s.subject,s.band])]),[
  ['XA',[['Maths','critical'],['English','yellow']]],['XIIB',[['Physics','red']]]
 ]);
 const assigned=portfolioPerformanceTargets({scopes,rows},paper=>paper.paperName==='English');
 assert.equal(assigned.length,1);
 assert.deepEqual(assigned[0].subjects.map(({subject})=>subject),['English']);
});

test('performance targets rank students by decreasing subject count and put AI last',()=>{
 const scopes=['English','Maths','Science','Artificial Intelligence'].map(paperName=>({classId:'X',section:'A',paperName}));
 const row=(key,scope,band)=>({key,name:key,roll:key,scope,current:{importSource:PB1_SAMAGAM_SOURCE,band,score:20,maximum:80}});
 const rows=[row('1',0,'yellow'),row('2',0,'yellow'),row('2',1,'red'),row('2',2,'critical'),row('2',3,'red')];
 const targets=portfolioPerformanceTargets({scopes,rows});
 assert.deepEqual(targets.map(student=>student.roll),['2','1']);
 assert.deepEqual(targets[0].subjects.map(subject=>subject.subject),['Science','Maths','English','Artificial Intelligence']);
});

test('portfolio updates accept standalone short teacher reports',()=>{
 const input={taken:'',plan:'',progress:'',review:'',remedialReport:'  Revised key concepts.  ',mcqReport:'Completed a short quiz.'};
 const actor={name:'Example Teacher'};
 const report=portfolioAction(input,actor,1);
 assert.equal(report.remedialReport,'Revised key concepts.');
 assert.equal(report.mcqReport,'Completed a short quiz.');
 assert.throws(()=>portfolioAction({...input,mcqReport:'a'.repeat(501)},actor,1),/length/);
 assert.throws(()=>portfolioAction({...input,remedialReport:'',mcqReport:''},actor,1),/Enter an effort/);
});

test('class teacher reports and subject teacher causes can be saved independently',()=>{
 const actor={name:'Example Teacher'};
 const classNote=portfolioAction({kind:'issues',attendanceMonitoring:'  Check absences daily. ',primeMentorship:'Met the student.',causes:'Ignored'},actor,1);
 assert.equal(classNote.attendanceMonitoring,'Check absences daily.');
 assert.equal(classNote.primeMentorship,'Met the student.');
 assert.equal(classNote.causes,undefined);
 const subject=portfolioAction({taken:'',plan:'',progress:'',review:'',causes:'Needs help with fractions.',primeMentorship:'Ignored'},actor,2);
 assert.equal(subject.causes,'Needs help with fractions.');
 assert.equal(subject.primeMentorship,undefined);
 assert.throws(()=>portfolioAction({kind:'issues',attendanceMonitoring:'a'.repeat(801)},actor,1),/length/);
});
