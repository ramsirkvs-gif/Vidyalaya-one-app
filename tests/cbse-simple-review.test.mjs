import test from 'node:test';import assert from 'node:assert/strict';
import {resolvedViewingData,resolvedAllocations,teacherIdentityIds} from '../cbse-view-data.js';
import {ORIGINAL_FACULTY_SHA} from '../cbse-faculty-model.js';
import {teacherResponsibilities,teacherReviewRows} from '../cbse-teacher-review.js';
import {studentProgress,emptyMission,studentIndex,genderCounts} from '../cbse-mission-model.js';
const tid=n=>`pdf_${ORIGINAL_FACULTY_SHA.slice(0,16)}_${n}`;
function setup(){const draft={classes:{X:{sections:{a:{name:'A',subjects:{english:{name:'English'},math:{name:'Maths'}},students:{one:{name:'One',roll:'1',gender:'Female',subjects:{english:true,math:true}}}},b:{name:'B',subjects:{english:{name:'English'},math:{name:'Maths'}},students:{two:{name:'Two',roll:'2',subjects:{english:true,math:true}}}}}}},streams:{}},faculty={classes:{X:{roles:{},teachers:{[tid(30)]:{name:'English teacher',designation:'TGT',subjects:'ENGLISH',teachingSections:'A, B',status:'active'},[tid(32)]:{name:'Science teacher',designation:'TGT',subjects:'SCIENCE',teachingSections:'A',status:'active'}}}}},mission=emptyMission();mission.exams.e={classId:'X',type:'monthly',date:'2026-09-01'};for(const[key,subjectId,score]of [['X:a:one','english',20],['X:a:one','math',4],['X:b:two','english',9]])mission.marks[key+subjectId]={studentKey:key,subjectId,examId:'e',score,maximum:40,absent:false,importSource:'monthly_workbook_v1',criticalBelow:10,passFrom:13,secureFrom:18};return {draft,faculty,mission};}
test('approved missing screenshot roles and unique original roster subjects resolve on every viewing path',()=>{const {draft,faculty,mission}=setup(),resolved=resolvedViewingData(draft,faculty,mission);assert.equal(resolved.faculty.classes.X.roles.a.classTeacher,tid(30));assert.equal(resolved.faculty.classes.X.roles.a.coClassTeacher,tid(32));assert.equal(Object.values(resolved.mission.allocations).filter(a=>a.staffId==='X:'+tid(30)).length,2);assert.equal(resolved.mission.students['X:a:one'].gender,'girl');assert.equal(genderCounts(['X:a:one'],resolved.mission).girl,1);assert.deepEqual(faculty.classes.X.roles,{});faculty.classes.X.roles.a={classTeacher:tid(32),coClassTeacher:tid(30)};assert.equal(resolvedViewingData(draft,faculty,mission).faculty.classes.X.roles.a.classTeacher,tid(32));});
test('ambiguous, mixed-subject and non-source faculty metadata cannot invent an allocation',()=>{const {draft,faculty,mission}=setup();faculty.classes.X.teachers[tid(31)]={...faculty.classes.X.teachers[tid(30)]};assert.equal(Object.keys(resolvedAllocations(draft,faculty,mission)).length,0);delete faculty.classes.X.teachers[tid(31)];faculty.classes.X.teachers[tid(30)].subjects='English · Hindi';assert.equal(Object.keys(resolvedAllocations(draft,faculty,mission)).length,0);});
test('teacher totals count unique subject students, section order and subject-only status rather than whole-student failure',()=>{const {draft,faculty,mission}=setup(),r=resolvedViewingData(draft,faculty,mission),people=studentIndex(draft),id='X:'+tid(30),rows=teacherReviewRows(id,r.faculty,r.mission,people);assert.equal(rows.length,2);assert.deepEqual(rows.map(r=>r.person.section),['A','B']);assert.equal(rows[0].band,'green');assert.equal(rows[1].band,'critical');assert.equal(studentProgress('X:a:one',mission,draft).academic,'critical');assert.equal(studentProgress('X:a:one',mission,draft,'',['english']).academic,'green');assert.equal(teacherResponsibilities(id,r.faculty,r.mission).ct.length,1);});
test('one confirmed teacher identity combines both standards without merging different designations',()=>{const {faculty,mission}=setup(),id='X:'+tid(30);faculty.classes.XII={roles:{a:{classTeacher:'same'}},teachers:{same:{...faculty.classes.X.teachers[tid(30)]},different:{...faculty.classes.X.teachers[tid(30)],designation:'PGT'}}};assert.deepEqual(teacherIdentityIds(id,faculty),[id,'XII:same']);assert.equal(teacherResponsibilities(id,faculty,mission).ct.length,1);});

test('teacher touch reports provide CT, each taught section and a combined report',async()=>{
 const {teacherReportScopes,sectionReviewBreakdown}=await import('../cbse-teacher-review.js'),{draft,faculty,mission}=setup(),r=resolvedViewingData(draft,faculty,mission),people=studentIndex(draft),id='X:'+tid(30),scopes=teacherReportScopes(id,r.faculty,r.mission,people);
 assert.deepEqual(scopes.map(s=>s.key),['ct','subject:X:a','subject:X:b','combined']);assert.deepEqual(scopes.at(-1).sections,['X:a','X:b']);assert.match(scopes[0].detail,/Class teacher: X-A/);
 const rows=teacherReviewRows(id,r.faculty,r.mission,people);assert.deepEqual(sectionReviewBreakdown(rows,rows.filter(r=>r.band==='critical')),[{section:'X-A',total:1,listed:0},{section:'X-B',total:1,listed:1}]);
});
test('a combined list shows how eighteen selected students split across sections',async()=>{
 const {sectionReviewBreakdown}=await import('../cbse-teacher-review.js'),rows=Array.from({length:62},(_,i)=>({key:String(i),person:{classId:'XII',sectionId:i<31?'d':'e',section:i<31?'D':'E'}})),listed=rows.filter((_,i)=>i<8||i>=31&&i<41),split=sectionReviewBreakdown(rows,listed);
 assert.deepEqual(split,[{section:'XII-D',total:31,listed:8},{section:'XII-E',total:31,listed:10}]);assert.equal(split.reduce((n,g)=>n+g.listed,0),18);
});

test('Nagendra Rai sees Chemistry progress for XII A and B without changing other papers',()=>{
 const draft={classes:{XII:{sections:{}}}};
 for(const section of ['A','B','C'])draft.classes.XII.sections[section.toLowerCase()]={name:section,
  subjects:{chem:{name:'Chemistry (043)'},physics:{name:'Physics'}},
  students:{one:{name:'Student '+section,roll:'1',subjects:{chem:true,physics:true}}}};
 const faculty={classes:{XII:{teachers:{rai:{name:'MR. NAGENDRA RAI',designation:'PGT-Chemistry',status:'active'}}}}},mission=emptyMission();
 mission.allocations={old:{classId:'XII',sectionId:'a',subjectId:'chem',staffId:'XII:previous'},
  physics:{classId:'XII',sectionId:'a',subjectId:'physics',staffId:'XII:physics'}};
 const resolved=resolvedViewingData(draft,faculty,mission);
 const rows=teacherReviewRows('XII:rai',resolved.faculty,resolved.mission,studentIndex(draft));
 assert.deepEqual(rows.map(row=>[row.person.section,row.subjects.map(subject=>subject.id)]),[['A',['chem']],['B',['chem']]]);
 assert.equal(resolved.mission.allocations.physics.staffId,'XII:physics');
 assert.equal(mission.allocations.old.staffId,'XII:previous');
 mission.allocations.old.updatedAt=Date.parse('2026-12-09T00:00:00Z');
 assert.equal(resolvedAllocations(draft,faculty,mission).old.staffId,'XII:previous');
});
