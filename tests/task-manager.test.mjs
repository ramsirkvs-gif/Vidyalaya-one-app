import {hashPIN} from '../_server/staff-service.js';
import {halfYearlyReport} from '../cbse-half-yearly-analyser-model.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {taskFixture} from './task-manager-fixture.mjs';
import {applyTask,taskView,taskHeader,taskReport,TASK_CLASSES,TASK_PRIORITIES,TASK_FIELDS} from '../cbse-task-manager-model.js';
import {TASK1} from '../_server/task-manager-seed.js';
import {taskQuestions,taskCompatibleValues} from '../cbse-task-manager-model.js';
import {taskFiguresTemplate,importTaskFiguresCSV,importTaskStrengthWorkbook,decodePreparedTaskFigures} from '../cbse-task-manager-import.js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {TASK1_ROSTER,taskRosterStore} from '../cbse-task-manager-roster.js';
import {TASK_AVAILABLE_CLASSES,taskClasses} from '../cbse-task-manager-model.js';
import {MONITORING_SHEETS,monitoringFormula} from '../cbse-task-workbook.js';
import {monitoringStage} from '../cbse-task-monitoring-workflow.js';
import {pb1CategoryCounts,pb1Metrics,pb1Risk,pb1SmartSummary,pb1ResultBand} from '../cbse-pb1-analyser-model.js';
import {studentIndex,studentProgress} from '../cbse-mission-model.js';
import {academicMarkBand,academicSnapshot,latestAcademicSnapshot} from '../cbse-academic-model.js';

test('Wisdom Analyser includes 25 in critical fail and 33 through 40 in borderline pass',()=>{
 assert.deepEqual([null,0,25,25.01,32.99,33,40,40.01,74.99,75,90].map(percentage=>pb1ResultBand(percentage)),
  ['grey','critical','critical','red','red','yellow','yellow','pass','pass','green','green']);
});

test('23 out of 70 passes in the analyser and Mission, including previously saved results',()=>{
 const boundary={score:23,maximum:70,percentage:23*100/70,band:'red',failed:true,borderline:false};
 assert.equal(pb1ResultBand(boundary.percentage,70),'yellow');
 assert.equal(pb1ResultBand(22*100/70,70),'red');
 assert.equal(academicMarkBand({...boundary,approvedPB1:true}),'yellow');
 assert.equal(academicMarkBand({...boundary,importSource:'monthly_workbook_v1',passFrom:24,secureFrom:53,criticalBelow:18}),'yellow');
 const report=halfYearlyReport({roster:{student:{key:'student'}},papers:{paper:{students:{student:{before:boundary,current:boundary}}}}});
 for(const result of [report.rows[0].before,report.rows[0].current]){
  assert.equal(result.score,23);
  assert.equal(result.band,'yellow');
  assert.equal(result.failed,false);
  assert.equal(result.borderline,true);
 }
});

test('smart PB-1 summary counts each student once and compares matching papers',()=>{
 const mark=(percentage,band='green')=>({percentage,band,failed:['red','critical'].includes(band)});
 const rows=[
  {key:'a',before:mark(70),current:mark(95)},{key:'a',before:mark(80),current:mark(85)},
  {key:'b',before:mark(25,'red'),current:mark(34,'yellow')},{key:'b',before:mark(45),current:null},
  {key:'c',before:null,current:mark(20,'critical')},{key:'d',before:mark(55),current:{absent:true}},
 ];
 assert.deepEqual(pb1SmartSummary(rows),{students:4,assessed:3,incomplete:1,absent:1,pending:1,passed:2,enrolledPassed:1,failed:1,critical:1,
  borderline:1,score90:1,score75:1,score50:1,paired:2,previousPassed:1,pairedPassed:2});
});
test('PB-1 appeared and enrolled results distinguish retest from pending marks',()=>{
 const pass={percentage:60,band:'pass',failed:false};
 const rows=Array.from({length:23},(_,index)=>({key:String(index),current:pass}));
 for(const current of [{absent:true},null]){
  const results=[...rows,{key:'23',current}],summary=pb1SmartSummary(results);
  assert.equal(summary.students,24);
  assert.equal(summary.passed/summary.assessed*100,100);
  assert.equal((summary.enrolledPassed/summary.students*100).toFixed(1),'95.8');
  assert.equal(summary.absent,current?1:0);
  assert.equal(summary.pending,current?0:1);
  assert.equal(summary.incomplete,current?0:1);
  assert.equal(pb1CategoryCounts(results,'current').enrolledPassPercentage.toFixed(1),'95.8');
 }
});

test('PB-1 uses assigned enrolled students, paper maxima, explicit absence and paired comparisons',async()=>{
 const f=taskFixture(),draft=f.data.cbse.draft,mission=f.data.cbse.mission;
 const section=(name)=>({name,subjects:{english:{name:'English',code:'184'}},students:{
  one:{name:'Synthetic Student',roll:1,subjects:{english:true}},two:{name:'Synthetic Absentee',roll:2,subjects:{english:true}},
  three:{name:'Not enrolled',roll:3,subjects:{}},
 }});
 draft.classes.X.sections={a:section('A'),b:section('B')};
 mission.allocations={a:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'},b:{classId:'X',sectionId:'b',subjectId:'english',staffId:'X:two'}};
 mission.exams={earlier:{name:'October test',classId:'X',type:'test',date:'2026-10-19'},
  practice:{name:'English MCQs',classId:'X',type:'test',date:'2026-11-10'}};
 mission.marks={earlier:{studentKey:'X:a:one',subjectId:'english',examId:'earlier',maximum:40,score:12,absent:false},
  practice:{studentKey:'X:a:one',subjectId:'english',examId:'practice',maximum:10,score:10,absent:false}};
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const data=await f.teacher({taskOperation:'pb1-read'});
 assert.equal(data.scopes.length,1);
 assert.equal(data.scopes[0].maximum,80);
 assert.equal(data.rows.length,2);
 assert.equal(data.rows[0].before.exam,'October test');
 assert.equal(pb1Risk(data.rows,'before')[0].failed.length,1);
 const save=(entries,extra={})=>f.teacher({taskOperation:'pb1-save',classId:'X',sectionId:'a',subjectId:'english',expectedRevision:0,entries,...extra});
 const approve=(expectedRevision)=>f.admin({operation:'pb1-approve',classId:'X',sectionId:'a',subjectId:'english',expectedRevision});
 await assert.rejects(approve(0),/every enrolled student/);
 await assert.rejects(save([{key:'X:b:one',mark:55}]),/enrolled/);
 await assert.rejects(save([{key:'X:a:one',mark:55}],{sectionId:'b'}),/assigned/);
 await assert.rejects(save([{key:'X:a:one',mark:81}]),/between 0 and 80/);
 const saved=await save([{key:'X:a:one',mark:28},{key:'X:a:two',mark:'AB'}]);
 assert.equal(saved.rows[0].current.percentage,35);
 assert.equal(saved.rows[1].current.absent,true);
 assert.deepEqual(pb1Metrics(saved.rows),{paired:1,total:2,recorded:2,absent:1,beforePass:0,currentPass:100,beforeAverage:30,currentAverage:35});
 assert.equal(pb1Risk(saved.rows)[0].borderline.length,1);
 assert.equal(pb1CategoryCounts(saved.rows,'before').failed,1);
 const categories=pb1CategoryCounts(saved.rows,'current');
 assert.equal(categories.yellow,1);
 assert.equal(categories.absent,1);
 assert.equal(categories.passPercentage,100);
 assert.equal(categories.average,35);
 assert.equal(categories.critical,0);
 await assert.rejects(save([{key:'X:a:one',mark:30}]),/results changed/);
 const principal=await f.admin({operation:'pb1-read'});assert.equal(principal.scopes.length,2);
 await assert.rejects(f.service('task-read',{operation:'pb1-public'}),/not published/);
 await assert.rejects(f.service('task-read',{operation:'pb1-read'}),/teacher PIN/);
 await f.admin({operation:'monitoring-publish',expectedRevision:0});
 const publicReport=await f.service('task-read',{operation:'pb1-public'});
 assert.equal(publicReport.scopes.length,2);
 const anonymous=publicReport.rows.find(row=>row.current?.score===28);
 assert.match(anonymous.name,/^Student [A-F0-9]{10}$/);
 assert.equal(anonymous.before.maximum,40);
 assert.equal(anonymous.current.maximum,80);
 assert.equal(anonymous.roll,undefined);
 assert.equal(anonymous.markId,undefined);
 assert.ok(!JSON.stringify(publicReport).includes('Synthetic Student'));
 await assert.rejects(f.service('task-read',{operation:'pb1-named'}),/viewing password/);
 const viewing=await f.service('remember-view',{},'principal');
 const named=await f.service('task-read',{operation:'pb1-named'},'','test',{viewerToken:viewing.viewerToken});
 assert.equal(named.rows.find(row=>row.current?.score===28).name,'Synthetic Student');
 const student=studentIndex(draft)['X:a:one'],latest=()=>studentProgress(student.key,f.data.cbse.mission,draft).subjects[0].latest;
 assert.equal(latest().score,12);
 await assert.rejects(f.teacher({taskOperation:'pb1-approve'}),/Teachers may only/);
 const frozen=await approve(saved.revision);
 assert.ok(frozen.scopes[0].approvedAt);
 assert.equal(frozen.scopes[1].approvedAt,0);
 assert.equal(latest().score,28);
 assert.equal(latestAcademicSnapshot(student,f.data.cbse.mission).subjects[0].mark.approvedPB1,true);
 assert.equal(academicSnapshot(student,f.data.cbse.mission,'2026-10').subjects[0].mark.score,12);
 await assert.rejects(save([{key:student.key,mark:30}],{expectedRevision:frozen.revision}),/approved and frozen/);
 f.data.cbse.mission.marks[saved.rows[0].markId].score=50;
 assert.equal(latest().score,28);
 assert.equal((await f.admin({operation:'pb1-read'})).rows[0].current.score,28);
});

test('Task 2 workbook stays private and saves editable cells with revision checks',async()=>{
 const f=taskFixture();
 const sheets=MONITORING_SHEETS.map(({rows,columns})=>Array.from({length:rows},()=>Array(columns).fill('')));
 sheets[0][5].splice(0,3,'1','English','X A');
 sheets[0][5][4]='Teacher One';sheets[1][8][0]='Teacher One';
 sheets[1][8][1]="=COUNTIF('Evaluation Plan'!\$E\$6:\$E\$109, A9)";
 sheets[1][8][4]='=SUM(B9:D9)';
 assert.equal(monitoringFormula(sheets[1][8][4],sheets,1),1);
 await assert.rejects(f.service('task-principal',{operation:'monitoring-read'},'outsider'),/Principal/);
 const save=(expectedRevision)=>f.admin({operation:'monitoring-save',sheets,expectedRevision});
 assert.equal((await save(0)).monitoring.revision,1);
 sheets[0][5][4]='Teacher Two';
 assert.equal(monitoringFormula(sheets[1][8][4],sheets,1),0);
 await assert.rejects(save(0),/changed/);
 assert.equal((await save(1)).monitoring.revision,2);
 assert.deepEqual((await f.admin({operation:'monitoring-read'})).monitoring.sheets,sheets);
 assert.deepEqual(await f.service('task-read'),{tasks:{}});
 await f.admin({operation:'monitoring-publish',expectedRevision:2});
 await assert.rejects(f.service('task-read',{operation:'monitoring-read'}),/viewing password/);
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const staffRead=()=>f.service('task-read',{operation:'monitoring-read'},'','test',{viewerToken});
 assert.equal((await staffRead()).monitoring.sheets[0][5][4],'Teacher Two');
 sheets[0][5][4]='Private edit';sheets[0].forEach(row=>row.push(''));sheets[0].push(Array(9).fill(''));
 await save(3);
 assert.equal((await staffRead()).monitoring.sheets[0][5][4],'Teacher Two');
 await f.admin({operation:'monitoring-unpublish',expectedRevision:4});
 await assert.rejects(staffRead(),/no longer published/);
});
test('Task 2 tracks PIN-gated handoffs, corrections and authorized Exam closure across republication',async()=>{
 let uploadCount=0;
 const f=taskFixture({uploadSignedSlip:async(pdf,paper)=>{
  uploadCount++;
  assert.equal(paper.section,'X A');
  if(pdf==='synthetic-failure')throw Error('Drive rejected test upload.');
  assert.equal(pdf,'synthetic-pdf');
  return {id:'synthetic-drive-id',name:'Signed slip.pdf'};
 }});
 f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. PARAMVEER MEENA';
 f.data.cbse.facultyDraft.classes.X.teachers.two.name='MR. SUNIL KUMAR';
 f.data.cbse.facultyDraft.classes.X.teachers.three={name:'Synthetic Other IC',status:'active',designation:'PGT-Commerce'};
 const sheets=MONITORING_SHEETS.map(({rows,columns})=>Array.from({length:rows},()=>Array(columns).fill('')));
 sheets[0][5].splice(0,7,'1','English','X A','','MR. PARAMVEER MEENA','MR. SUNIL KUMAR','MR. SUNIL KUMAR');
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 await f.service('set-pin',{staffId:'X:three',pin:'789'},'principal');
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const session={viewerToken};
 await f.admin({operation:'monitoring-save',expectedRevision:0,sheets});
 await f.admin({operation:'monitoring-settings',expectedRevision:1,overrides:{}});
 await f.admin({operation:'monitoring-publish',expectedRevision:2});
 const submit=(staff,expectedRevision,outcome='advance',remark='',publicationRevision=3,pdf)=>f.service('pin-submit',{
  operation:'task-manager',taskOperation:'monitoring-update',pdf,staffId:'X:'+staff,pin:{one:'123',two:'456',three:'789'}[staff],rowKey:'row_1',publicationRevision,expectedRevision,outcome,remark,
 },'','test',session);
 const practice=(staff,pin)=>f.service('pin-submit',{
  operation:'task-manager',taskOperation:'monitoring-practice',staffId:'X:'+staff,pin,rowKey:'row_1',publicationRevision:3,stage:0,outcome:'advance',
 },'','test',session);
 await assert.rejects(practice('one','000'),/PIN/);
 await assert.rejects(practice('two','456'),/another staff member/);
 assert.equal((await practice('one','123')).stage,1);
 assert.equal(f.data.cbse.taskMonitoring.progress,undefined);
 await assert.rejects(submit('two',0),/another staff member/);
 await submit('one',0);
 await submit('two',1,'return','Recheck totals');
 await assert.rejects(submit('two',2),/another staff member/);
 await submit('one',2);
 await submit('two',3);
 await submit('one',4);
 await assert.rejects(submit('two',5,'advance','',3,'synthetic-pdf'),/another staff member/);
 assert.equal(uploadCount,0);
 await assert.rejects(submit('one',5),/Scan or select/);
 await assert.rejects(submit('one',5,'advance','',3,'synthetic-failure'),/Drive rejected/);
 assert.equal(monitoringStage(f.data.cbse.taskMonitoring.progress.row_1),3);
 await submit('one',5,'advance','',3,'synthetic-pdf');
 assert.equal(uploadCount,2);
 await assert.rejects(submit('one',6),/another staff member/);
 await submit('two',6);
 await submit('two',7);
 await assert.rejects(submit('three',8,'advance','Received'),/another staff member/);
 await assert.rejects(submit('one',8),/Enter a remark/);
 await f.admin({operation:'monitoring-publish',expectedRevision:3});
 await assert.rejects(submit('one',8,'advance','Received'),/changed/);
 const emergency={operation:'monitoring-emergency',rowKey:'row_1',stage:6,staffId:'X:two',expectedRevision:4};
 await assert.rejects(f.service('task-principal',emergency,'outsider'),/Principal/);
 await assert.rejects(f.admin(emergency),/Only the two named/);
 const legacy=f.data.cbse.taskMonitoring.published;
 legacy.examReviewers=[{id:'X:three',name:'Synthetic Other IC'}];
 legacy.assignments.row_1.substitutes={step_6:{id:'X:three',name:'Synthetic Other IC'}};
 const current=await f.service('task-read',{operation:'monitoring-read'},'','test',session);
 assert.deepEqual(current.monitoring.examReviewers.map(({name})=>name),['Mr. Paramveer Meena','Mr. Sunil Kumar']);
 await assert.rejects(submit('three',8,'advance','Received',4),/another staff member/);
 await assert.rejects(submit('one',8),/changed/);
 await submit('two',8,'advance','Received',4);
 const {monitoring}=await f.service('task-read',{operation:'monitoring-read'},'','test',session);
 assert.equal(monitoringStage(monitoring.progress.row_1),7);
 assert.equal(monitoring.progress.row_1.signedSlip.id,'synthetic-drive-id');
 assert.equal(monitoring.progress.row_1.history.at(-1).remark,'Received');
 assert.equal(monitoring.progress.row_1.history.at(-1).name,'MR. SUNIL KUMAR');
});
test('existing Task 2 progress treats the old combined upload and matching step as complete',()=>{
 assert.deepEqual([0,1,2,3,4,5,6].map(stage=>monitoringStage({stage})),[0,1,2,3,5,6,7]);
 assert.equal(monitoringStage({stage:4,separateMatching:true}),4);
});
const remark=lead=>lead+" "+'These are synthetic class-level observations for testing the survey. Regular practice, accessible materials, guided revision, and coordinated support may improve participation. Teachers can review progress weekly, discuss general learning barriers, provide clear feedback, and adjust classroom activities. No student names, identifying family details, private health information, or real school records are included.';
const report={examContext:'Synthetic preboard',passed:20,failed:4,ptms:40,firstGeneration:null};
async function setup(){const f=taskFixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');await f.admin({operation:'create-task1'});let t=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,assignments:{'IX A':'X:one','XI E':'X:two'},headers:{'IX A':{total:24,catV:0,st:null}}}});t=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:t.revision});return f;}
test('exact class catalogue, unknown figures, independent overlapping categories and meeting counts',()=>{
 assert.equal(TASK_CLASSES.length,18);assert.ok(TASK_CLASSES.includes('XI E'));assert.ok(!TASK_CLASSES.includes('X E'));
 assert.deepEqual(taskHeader(),{total:null,catV:null,st:null});assert.equal(taskHeader({total:24,catV:0}).catV,0);
 assert.equal(taskReport({...report,hostel:24,sports:24},{total:24}).ptms,40);
 for(const v of [-1,1.5,'2',false,NaN])assert.throws(()=>taskReport({...report,passed:v},{total:24}),/Counts/);
 assert.throws(()=>taskReport({...report,failed:5},{total:24}),/Passed plus failed/);
 assert.throws(()=>taskReport({...report,sleepy:25},{total:24}),/enrollment/);
 assert.throws(()=>taskHeader({total:20,st:21}),/enrollment/);
 assert.throws(()=>taskReport({...report,studentNames:['Private']}),/Only aggregate/);
 assert.equal(taskReport({...report,examContext:''}).examContext,'');
 assert.equal(taskReport(report,{}).passed,20);
});
test('Task 1 creation is idempotent, unpublished, has no invented enrollment or deadline; outsiders denied',async()=>{
 const f=taskFixture();await assert.rejects(f.service('task-principal',{operation:'create-task1'},'outsider'),/Principal/);
 assert.deepEqual(await f.service('task-read'),{tasks:{}});
 const a=await f.admin({operation:'create-task1'});assert.equal(a.tasks.task1.draft.title,TASK1.title);assert.equal(a.tasks.task1.draft.deadline,'');assert.deepEqual(a.tasks.task1.draft.headers,{});assert.ok(!a.tasks.task1.published);
 assert.deepEqual(taskView(f.data.cbse.taskManager).tasks,{});await f.admin({operation:'create-task1'});assert.equal(Object.keys(f.data.cbse.taskManager.tasks).length,1);
});
test('existing PINs authorize only assigned class reports, updates replace one class and reject stale revisions',async()=>{
 const f=await setup(),pins=structuredClone(f.data.cbse.staffAccess),read=await f.teacher();assert.deepEqual(read.tasks.task1.classes,['IX A']);assert.deepEqual(read.tasks.task1.headers['IX A'],{total:24,catV:0,st:null});
 await assert.rejects(f.teacher({},'X:one','000'),/PIN/);
 const input={taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:read.tasks.task1.revision,reportRevision:0,report};
 await assert.rejects(f.teacher({...input,classId:'XI E'}),/not assigned/);
 await assert.rejects(f.teacher({...input,taskOperation:'publish'}),/Teachers may only/);
 await f.teacher(input);await assert.rejects(f.teacher(input),/Class report changed/);
 await f.teacher({...input,reportRevision:1,report:{...report,passed:19}});
 const result=await f.admin({operation:'read'});assert.equal(result.tasks.task1.reports['IX A'].revision,2);assert.equal(Object.keys(result.tasks.task1.reports).length,1);assert.equal(result.tasks.task1.summary.totals.passed.total,null);assert.deepEqual(result.tasks.task1.summary.totals.passed.classes,[]);assert.equal(result.tasks.task1.summary.totals.firstGeneration.total,null);assert.ok(result.tasks.task1.summary.pending.includes('XI E'));
 const other=await f.teacher({},'X:two','456');assert.ok(!JSON.stringify(other).includes('Synthetic preboard'));assert.deepEqual(other.tasks.task1.classes,['XI E']);assert.deepEqual(f.data.cbse.staffAccess,pins);
});
test('publishing instructions to all staff never exposes reports, private comments, drafts, headers or assignments',async()=>{
 const f=await setup(),t=f.data.cbse.taskManager.tasks.task1;await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report});
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,title:'Private edited title',visibility:'all'}});
 assert.equal((await f.teacher()).tasks.task1.title,TASK1.title);assert.equal((await f.teacher()).tasks.task1.revision,t.publishedRevision);
 let current=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'comment',taskId:'task1',expectedRevision:current.revision,comment:'Principal private analysis'});current=f.data.cbse.taskManager.tasks.task1;
 await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});
 const remembered=await f.service('remember-view',{},'principal');const broad=await f.service('view-data',{},'','synthetic-ip',{viewerToken:remembered.viewerToken});assert.ok(!JSON.stringify(broad).includes('Synthetic preboard'));assert.ok(!JSON.stringify(broad).includes('Principal private analysis'));assert.ok(!JSON.stringify(broad).includes('taskManager'));
 const shared=taskView(f.data.cbse.taskManager);assert.equal(shared.tasks.task1.title,'Private edited title');assert.deepEqual(shared.tasks.task1.reports,{});assert.deepEqual(shared.tasks.task1.headers,{});assert.ok(!JSON.stringify(shared).includes('Principal private analysis'));assert.ok(!JSON.stringify(shared).includes('Synthetic preboard'));assert.ok(!shared.tasks.task1.assignments);
 current=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'unpublish',taskId:'task1',expectedRevision:current.revision});assert.deepEqual((await f.teacher()).tasks,{});assert.equal(f.data.cbse.taskManager.tasks.task1.reports['IX A'].values.passed,null);
 await assert.rejects(f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:current.revision,reportRevision:1,report}),/not assigned/);
});
test('reassignment, disabled PINs, task conflicts and invalid configuration are enforced by server',async()=>{
 const f=await setup();let t=f.data.cbse.taskManager.tasks.task1;
 await assert.rejects(f.admin({operation:'save',taskId:'task1',expectedRevision:0,draft:t.draft}),/Task changed/);
 await assert.rejects(f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,assignments:{'X E':'X:one'}}}),/Unknown class/);
 await assert.rejects(f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,assignments:{'IX A':'made-up'}}}),/active existing/);
 await assert.rejects(f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,priority:TASK_PRIORITIES[2]}}),/deadline/);
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,assignments:{'IX A':'X:two'}}});t=f.data.cbse.taskManager.tasks.task1;
 await f.admin({operation:'publish',taskId:'task1',expectedRevision:t.revision});assert.deepEqual((await f.teacher()).tasks,{});
 await f.service('disable',{staffId:'X:two'},'principal');await assert.rejects(f.teacher({},'X:two','456'),/correct PIN/);
 await assert.rejects(f.teacher({taskOperation:'submit',taskId:'__proto__',classId:'IX A'}),/Task not found/);
});
test('private Task 1 import is safe and Task manager namespace defaults to no client access',async()=>{
 const imported=JSON.parse(await fs.readFile(new URL('../private-templates/task1-draft.json',import.meta.url)));assert.equal(imported.draft.title,TASK1.title);assert.ok(!imported.published);assert.deepEqual(imported.reports,{});
 const rules=JSON.parse(await fs.readFile(new URL('../database.rules.json',import.meta.url))).rules;assert.equal(rules.cbse.taskManager['.read'],false);assert.equal(rules.cbse.taskManager['.write'],false);assert.equal(rules.cbse['.read'],undefined);
 const result=applyTask(null,{operation:'create-task1',draft:TASK1},{principal:true},{},100,'task1');assert.deepEqual(taskView(result,{ids:['X:one']}).tasks,{});assert.equal(Object.keys(TASK_FIELDS).length,16);
});
test('Principal can edit and add draft questions without changing published forms or reinterpreting old reports',async()=>{
 const f=await setup();let t=f.data.cbse.taskManager.tasks.task1;
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report:{...report,sleepy:3}});
 t=f.data.cbse.taskManager.tasks.task1;const original=structuredClone(t.reports['IX A']);
 const questions=taskQuestions(t.draft).map(q=>q.id==='sleepy'?{...q,label:'Students sleepy in at least three lessons this week'}:q);questions.push({id:'q_additional_students',label:'Additional synthetic student category',kind:'students'},{id:'q_extra_meetings',label:'Additional synthetic meetings',kind:'meetings'});
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,questions}});
 let current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.summary.totals.sleepy.total,null);assert.equal(current.summary.totals.passed.total,null);assert.equal(current.summary.totals.q_additional_students.total,null);assert.deepEqual(current.reports['IX A'],original);
 assert.equal((await f.teacher()).tasks.task1.questions.length,14);
 await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});const mine=(await f.teacher()).tasks.task1;assert.equal(mine.questions.length,16);assert.equal(taskCompatibleValues(mine.reports['IX A'],mine).sleepy,null);assert.equal(taskCompatibleValues(mine.reports['IX A'],mine).passed,undefined);
 const input={taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:mine.revision,reportRevision:1,report:{...report,sleepy:2,q_additional_students:25,q_extra_meetings:50}};
 await assert.rejects(f.teacher(input),/enrollment/);await assert.rejects(f.teacher({...input,report:{...report,forgedField:1}}),/Only aggregate/);
 await f.teacher({...input,report:{...input.report,q_additional_students:4}});current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.summary.totals.q_extra_meetings.total,50);assert.equal(current.summary.totals.q_additional_students.total,4);assert.equal(current.summary.totals.sleepy.total,2);assert.equal(Object.keys(current.reports).length,1);
});
test('question definitions reject duplicates, invalid identifiers, answer types and loss of passed/failed count checks',()=>{
 const questions=taskQuestions();for(const invalid of [[],[...questions,questions[0]],[{id:'__proto__',label:'Invalid',kind:'students'}],[{id:'q_new_question',label:'',kind:'students'}],[{id:'q_new_question',label:'Invalid format',kind:'unsupported'}],[{id:'passed',label:'Passed',kind:'meetings'}]])assert.throws(()=>taskQuestions({questions:invalid}));
 assert.equal(taskQuestions({}).length,16);
});
test('one CSV imports all 18 classes, names and figures; blanks stay unknown and invalid rows reject the whole file',async()=>{
 const staff={'X:one':{name:'Synthetic Teacher one',status:'active'},'X:two':{name:'Synthetic Teacher two',status:'active'}};
 const template=taskFiguresTemplate(),blank=importTaskFiguresCSV(template,staff);assert.equal(Object.keys(blank.headers).length,18);assert.deepEqual(blank.headers['XI E'],{total:null,catV:null,st:null});assert.deepEqual(blank.assignments,{});
 assert.equal((await fs.readFile(new URL('../Task_Class_Figures_Template.csv',import.meta.url),'utf8')).replaceAll('\r',''),template.replaceAll('\r',''));
 const filled=template.replace('IX A,,,,','IX A,Synthetic Teacher one,24,0,5').replace('XI E,,,,','XI E,Synthetic Teacher two,30,,');const imported=importTaskFiguresCSV(filled,staff);assert.equal(Object.keys(imported.headers).length,18);assert.equal(imported.assignments['IX A'],'X:one');assert.equal(imported.assignments['XI E'],'X:two');assert.equal(imported.headers['IX A'].catV,0);assert.equal(imported.headers['XI E'].catV,null);
 for(const invalid of [filled.replace('24,0,5','24,0,25'),filled.replace('24,0,5','-1,0,5'),filled.replace('24,0,5','2.5,0,1'),filled.replace('XI E,Synthetic Teacher two,30,,','X E,Synthetic Teacher two,30,,'),filled.replace('Synthetic Teacher one','Unknown Teacher'),filled+'IX A,,,,\r\n'])assert.throws(()=>importTaskFiguresCSV(invalid,staff));
 assert.throws(()=>importTaskFiguresCSV(filled,{...staff,duplicate:staff['X:one']}),/ambiguous/);
});
test('school-strength Excel import maps all task classes, ignores younger classes and summary sheets, and rejects incomplete/invalid sheets',async()=>{
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Class Strength Data');sheet.addRow(['CLASS','TOTAL STUDENTS','CAT-V STUDENTS','TOTAL ST STUDENTS']);sheet.addRow(['VI A',24,2,3]);for(const c of TASK_CLASSES)sheet.addRow([c,24,2,3]);sheet.addRow(['TOTAL (VI-A to XII-E)',null,null,null]);book.addWorksheet('Summary & Chart').addRow(['CLASS GROUP','TOTAL STUDENTS','CAT-V STUDENTS','TOTAL ST STUDENTS']);
 const value=await importTaskStrengthWorkbook(await book.xlsx.writeBuffer(),ExcelJS,JSZip);assert.equal(Object.keys(value.headers).length,18);assert.deepEqual(value.headers['XI E'],{total:24,catV:2,st:3});assert.deepEqual(value.ignored,['VI A']);assert.deepEqual(value.assignments,{});
 sheet.getRow(3).getCell(3).value=25;await assert.rejects(importTaskStrengthWorkbook(await book.xlsx.writeBuffer(),ExcelJS,JSZip),/enrollment/);
 sheet.getRow(3).getCell(3).value=2;sheet.getRow(3).getCell(1).value='X E';await assert.rejects(importTaskStrengthWorkbook(await book.xlsx.writeBuffer(),ExcelJS,JSZip),/XI E/);
 sheet.getRow(3).getCell(1).value='';await assert.rejects(importTaskStrengthWorkbook(await book.xlsx.writeBuffer(),ExcelJS,JSZip),/missing task classes/);
});
test('teacher remarks are optional, bounded, editable and private to assigned class access',async()=>{
 assert.equal(taskReport(report).remarks,'');assert.throws(()=>taskReport({...report,remarks:'x'.repeat(2001)}),/teacher remarks/);assert.throws(()=>taskReport({...report,remarks:42}),/teacher remarks/);
 const f=await setup(),t=f.data.cbse.taskManager.tasks.task1,input={taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report:{...report,remarks:remark('Synthetic class perspective: irregular practice.\nSupport: guided revision.')}};
 await f.teacher(input);assert.equal((await f.teacher()).tasks.task1.reports['IX A'].values.remarks,input.report.remarks);
 await assert.rejects(f.teacher({...input,reportRevision:1},'X:two','456'),/not assigned/);await assert.rejects(f.teacher({...input,reportRevision:1},'X:one','000'),/PIN/);
 const other=await f.teacher({},'X:two','456');assert.ok(!JSON.stringify(other).includes('irregular practice'));
 let current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].values.remarks,input.report.remarks);assert.ok(!Object.hasOwn(current.summary.totals,'remarks'));
 await f.admin({operation:'save',taskId:'task1',expectedRevision:current.revision,draft:{...current.draft,visibility:'all'}});current=(await f.admin({operation:'read'})).tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});assert.ok(!JSON.stringify(taskView(f.data.cbse.taskManager)).includes('irregular practice'));
 const published=(await f.teacher()).tasks.task1;await f.teacher({...input,expectedRevision:published.revision,reportRevision:1,report:{...report,remarks:remark('Synthetic updated perspective.')}});
 await f.teacher({...input,expectedRevision:published.revision,reportRevision:2,report});assert.equal((await f.teacher()).tasks.task1.reports['IX A'].values.remarks,remark('Synthetic updated perspective.'));
 await f.teacher({...input,expectedRevision:published.revision,reportRevision:3,report:{...report,remarks:''}});current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].values.remarks,'');assert.equal(Object.keys(current.reports).length,1);
});
test('public task list exposes published mentor/support/status only; questionnaires and all report data require assigned PIN',async()=>{
 const f=await setup(),t=f.data.cbse.taskManager.tasks.task1;
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report:{...report,remarks:remark('PRIVATE_CLASS_REMARK')}});
 const output=await f.service('task-read');assert.equal(output.tasks.task1.rows.length,18);assert.equal(output.tasks.task1.rows[0].mentor,'Synthetic Teacher one');assert.equal(output.tasks.task1.rows[0].status,'Submitted');assert.equal(output.tasks.task1.rows[2].support,'Mr. Nitish Raj Sharma');assert.equal(output.tasks.task1.rows[1].status,'Pending');
 const json=JSON.stringify(output);for(const secret of ['PRIVATE_CLASS_REMARK','Synthetic preboard','firstGeneration','questions','headers','reports','instructions','summary','comment','salt','hash'])assert.ok(!json.includes(secret),secret);
 const mine=await f.teacher({taskId:'task1',classId:'IX A'});assert.deepEqual(mine.tasks.task1.classes,['IX A']);assert.equal(mine.tasks.task1.questions.length,14);assert.equal(mine.tasks.task1.reports['IX A'].values.remarks,remark('PRIVATE_CLASS_REMARK'));
 await assert.rejects(f.teacher({taskId:'task1',classId:'XI E'}),/not assigned/);await assert.rejects(f.teacher({taskId:'__proto__',classId:'IX A'}),/not assigned/);
 const current=(await f.admin({operation:'read'})).tasks.task1;await f.admin({operation:'unpublish',taskId:'task1',expectedRevision:current.revision});assert.deepEqual(await f.service('task-read'),{tasks:{}});await assert.rejects(f.teacher({taskId:'task1',classId:'IX A'}),/not assigned/);
});
test('supplied roster maps documented mentor names safely, retains explicit assignments, and does not authorize technical support',async()=>{
 assert.deepEqual(TASK1_ROSTER.map(r=>r.classId),TASK_CLASSES);assert.equal(TASK1_ROSTER.at(-1).mentor,'Dr. Mohan Singh');assert.equal(TASK1_ROSTER.find(r=>r.classId==='X B').support,'Ms. Monika');
 const source={tasks:{task1:{draft:{assignments:{}},published:{assignments:{'IX B':'explicit'}}}}},staff={mentor:{name:'MR. ABHISHEK SINGH',status:'active'},support:{name:'MR. NITISH RAJ SHARMA',status:'active'}};
 const resolved=taskRosterStore(source,staff);assert.equal(resolved.tasks.task1.published.assignments['IX A'],'mentor');assert.equal(resolved.tasks.task1.published.assignments['IX B'],'explicit');assert.equal(resolved.tasks.task1.published.assignments['IX C'],undefined);assert.deepEqual(source.tasks.task1.draft.assignments,{});
 const ambiguous=taskRosterStore(source,{...staff,another:{...staff.mentor}});assert.equal(ambiguous.tasks.task1.published.assignments['IX A'],undefined);
 const linked=taskRosterStore(source,{...staff,another:{...staff.mentor}},()=>['mentor','another']);assert.ok(['mentor','another'].includes(linked.tasks.task1.published.assignments['IX A']));
 resolved.tasks.task1.published.assignments={};assert.deepEqual(taskRosterStore(resolved,staff).tasks.task1.published.assignments,{});
 const f=taskFixture();f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. ABHISHEK SINGH';f.data.cbse.facultyDraft.classes.X.teachers.two.name='MR. NITISH RAJ SHARMA';await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');await f.admin({operation:'create-task1'});await f.admin({operation:'publish',taskId:'task1',expectedRevision:1});
 assert.equal((await f.service('task-read')).tasks.task1.rows[0].staffId,'X:one');assert.equal((await f.teacher({taskId:'task1',classId:'IX A'})).tasks.task1.classes[0],'IX A');await assert.rejects(f.teacher({taskId:'task1',classId:'IX C'},'X:two','456'),/not assigned/);
});
test('Principal deletes questions in a private draft; publishing updates forms while original answers survive resubmission',async()=>{
 const f=await setup();let t=f.data.cbse.taskManager.tasks.task1;
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report:{...report,hostel:3}});
 t=f.data.cbse.taskManager.tasks.task1;const previous=structuredClone(t.reports['IX A']),questions=taskQuestions(t.draft).filter(q=>q.id!=='hostel');
 await assert.rejects(f.service('task-principal',{operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,questions}},'outsider'),/Principal/);
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,questions}});assert.deepEqual(f.data.cbse.taskManager.tasks.task1.reports['IX A'],previous);assert.ok((await f.teacher()).tasks.task1.questions.some(q=>q.id==='hostel'));
 t=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:t.revision});let mine=(await f.teacher()).tasks.task1;assert.ok(!mine.questions.some(q=>q.id==='hostel'));assert.equal(mine.reports['IX A'].values.hostel,3);
 await assert.rejects(f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:mine.revision,reportRevision:1,report:{...report,hostel:4}}),/Only aggregate/);
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:mine.revision,reportRevision:1,report});
 let current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].retiredAnswers.hostel.value,3);assert.equal(current.reports['IX A'].retiredAnswers.hostel.label,TASK_FIELDS.hostel);assert.ok(!Object.hasOwn(current.summary.totals,'hostel'));assert.equal(Object.keys(current.reports).length,1);
 mine=(await f.teacher()).tasks.task1;await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:mine.revision,reportRevision:2,report:{...report,passed:19}});current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].retiredAnswers.hostel.value,3);assert.ok(!JSON.stringify(await f.service('task-read')).includes('retiredAnswers'));assert.ok(!JSON.stringify(await f.teacher({},'X:two','456')).includes('retiredAnswers'));
});
test('one shared questionnaire applies to selected classes; class removal hides access but retains reports and excludes them from totals',async()=>{
 const f=await setup();let t=f.data.cbse.taskManager.tasks.task1;const questions=taskQuestions(t.draft).map(q=>q.id==='firstGeneration'?{...q,label:'Shared first-generation count for every concerned class'}:q);
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,draft:{...t.draft,questions,selectedClasses:['IX A','XI E']}});assert.equal((await f.service('task-read')).tasks.task1.rows.length,18);
 t=f.data.cbse.taskManager.tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:t.revision});assert.deepEqual((await f.service('task-read')).tasks.task1.rows.map(r=>r.classId),['IX A','XI E']);
 const first=(await f.teacher()).tasks.task1,second=(await f.teacher({},'X:two','456')).tasks.task1;assert.deepEqual(first.questions,second.questions);assert.equal(first.questions[0].label,'Shared first-generation count for every concerned class');
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:first.revision,reportRevision:0,report:{...report,firstGeneration:20}});await f.teacher({taskOperation:'submit',taskId:'task1',classId:'XI E',expectedRevision:second.revision,reportRevision:0,report:{...report,firstGeneration:3}},'X:two','456');
 let current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.summary.totals.firstGeneration.total,23);await f.admin({operation:'save',taskId:'task1',expectedRevision:current.revision,draft:{...current.draft,selectedClasses:['XI E']}});current=(await f.admin({operation:'read'})).tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});
 await assert.rejects(f.teacher({taskId:'task1',classId:'IX A'}),/not assigned/);current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].values.firstGeneration,20);assert.deepEqual(current.summary.archivedClasses,['IX A']);assert.equal(current.summary.totals.firstGeneration.total,3);assert.equal((await f.service('task-read')).tasks.task1.rows.length,1);
 await f.admin({operation:'save',taskId:'task1',expectedRevision:current.revision,draft:{...current.draft,selectedClasses:['VI A','IX A','XI E'],assignments:{...current.draft.assignments,'VI A':'X:one'},headers:{...current.draft.headers,'VI A':{total:30,catV:0,st:5}}}});current=(await f.admin({operation:'read'})).tasks.task1;await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});assert.deepEqual((await f.teacher()).tasks.task1.classes,['VI A','IX A']);assert.equal((await f.teacher()).tasks.task1.reports['IX A'].values.firstGeneration,20);
 current=(await f.admin({operation:'read'})).tasks.task1;const oldClient={...current.draft};delete oldClient.selectedClasses;await f.admin({operation:'save',taskId:'task1',expectedRevision:current.revision,draft:oldClient});assert.deepEqual(f.data.cbse.taskManager.tasks.task1.draft.selectedClasses,['VI A','IX A','XI E']);
 for(const selectedClasses of [[],['X E'],['IX A','IX A']])assert.throws(()=>taskClasses({selectedClasses}),/Select/);assert.equal(TASK_AVAILABLE_CLASSES.length,35);
});
test('an authenticated figures import saves private defaults for later tasks without changing existing published figures',async()=>{
 const f=await setup(),t=f.data.cbse.taskManager.tasks.task1;
 await f.admin({operation:'save',taskId:'task1',expectedRevision:t.revision,rememberFigures:true,draft:{...t.draft,headers:{'IX A':{total:30,catV:4,st:5},'VI A':{total:24,catV:2,st:3}}}});
 const current=await f.admin({operation:'read'});assert.equal(current.classFigures['IX A'].total,30);assert.equal(current.tasks.task1.published.headers['IX A'].total,24);assert.equal(current.tasks.task1.draft.headers['IX A'].total,30);
 const created=await f.admin({operation:'create',draft:{...TASK1,title:'Another synthetic shared survey'}});assert.equal(created.tasks[created.taskId].draft.headers['IX A'].total,30);assert.equal(created.tasks[created.taskId].draft.headers['VI A'].total,24);assert.ok(!JSON.stringify(await f.service('task-read')).includes('classFigures'));
});
test('prepared figures payload accepts only valid aggregate class data and never includes credentials or report fields',()=>{
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 assert.deepEqual(decodePreparedTaskFigures(encode({taskId:'task1',rows:[['IX A',24,0,null]]})),{taskId:'task1',headers:{'IX A':{total:24,catV:0,st:null}}});
 for(const value of [{taskId:'__proto__',rows:[['IX A',24,0,1]]},{taskId:'task1',rows:[['X E',24,0,1]]},{taskId:'task1',rows:[['IX A',24,0,25]]},{taskId:'task1',rows:[['IX A',-1,0,0]]},{taskId:'task1',rows:[['IX A',2.5,0,0]]},{taskId:'task1',rows:[['IX A',24,0,0],['IX A',24,0,0]]}])assert.throws(()=>decodePreparedTaskFigures(encode(value)));
 assert.throws(()=>decodePreparedTaskFigures('invalid!'));assert.throws(()=>decodePreparedTaskFigures('a'.repeat(10001)));
});
test('Counselor/Special Educator/Yoga remarks use private written answers, stay out of totals and preserve an older numeric answer',async()=>{
 const f=await setup();let current=(await f.admin({operation:'read'})).tasks.task1;const question={id:'q_counselor_remarks',label:'Remarks / observations obtained from the Counselor, Special Educator, or Yoga Teacher',kind:'students'};
 await f.admin({operation:'save',taskId:'task1',expectedRevision:current.revision,draft:{...current.draft,questions:[...taskQuestions(current.draft),question]}});current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.draft.questions.at(-1).kind,'text');await f.admin({operation:'publish',taskId:'task1',expectedRevision:current.revision});
 const input={taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:(await f.teacher()).tasks.task1.revision,reportRevision:0,report:{...report,[question.id]:remark('Synthetic counselling observations.\nGuided revision recommended.')}};
 await assert.rejects(f.teacher({...input,report:{...report,[question.id]:3}}),/written remarks answer/);await assert.rejects(f.teacher({...input,report:{...report,[question.id]:'x'.repeat(2001)}}),/written remarks answer/);await f.teacher(input);
 current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].values[question.id],input.report[question.id]);assert.ok(!Object.hasOwn(current.summary.totals,question.id));assert.equal(current.summary.totals.passed.total,null);assert.ok(!JSON.stringify(await f.service('task-read')).includes('Guided revision'));assert.ok(!JSON.stringify(await f.teacher({},'X:two','456')).includes('Guided revision'));
 // Simulate a report submitted by the older numeric-only questionnaire.
 const legacy=f.data.cbse.taskManager.tasks.task1.reports['IX A'];legacy.questions=legacy.questions.map(q=>q.id===question.id?{...q,kind:'students'}:q);legacy.values[question.id]=2;
 assert.equal(taskQuestions(legacy).at(-1).kind,'students');const mine=(await f.teacher()).tasks.task1;assert.equal(taskCompatibleValues(mine.reports['IX A'],mine)[question.id],null);
 await f.teacher({...input,reportRevision:1});current=(await f.admin({operation:'read'})).tasks.task1;assert.equal(current.reports['IX A'].retiredAnswers[question.id].value,2);assert.equal(current.reports['IX A'].values[question.id],input.report[question.id]);
});
test('new written comments require 50–100 words while blank answers and unchanged legacy comments remain valid',async()=>{
 const words=n=>Array.from({length:n},(_,i)=>'word'+i).join(' ');
 for(const n of [49,101])assert.throws(()=>taskReport({...report,remarks:words(n)}),/50–100 words/);
 for(const n of [50,100])assert.equal(taskReport({...report,remarks:words(n)}).remarks,words(n));assert.equal(taskReport({...report,remarks:''}).remarks,'');
 const f=await setup(),t=f.data.cbse.taskManager.tasks.task1;await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:0,report:{...report,remarks:words(50)}});
 f.data.cbse.taskManager.tasks.task1.reports['IX A'].values.remarks='Older short comment';await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:1,report:{...report,remarks:'Older short comment'}});assert.equal((await f.teacher()).tasks.task1.reports['IX A'].values.remarks,'Older short comment');
 await assert.rejects(f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:t.publishedRevision,reportRevision:2,report:{...report,remarks:'A newly written short comment'}}),/50–100 words/);
});
test('Principal edits submitted answers with revision checks, retains teacher attribution and original questions, and updates private totals',async()=>{
 const f=await setup();let teacher=(await f.teacher()).tasks.task1;await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:teacher.revision,reportRevision:0,report});
 let t=(await f.admin({operation:'read'})).tasks.task1;const original=structuredClone(t.reports['IX A']);const edit={operation:'edit-report',taskId:'task1',classId:'IX A',expectedRevision:t.revision,reportRevision:original.revision,report:{passed:19,failed:5,remarks:remark('Synthetic Principal correction.')}};
 await assert.rejects(f.service('task-principal',edit,'outsider'),/Principal/);await assert.rejects(f.teacher({...edit,operation:'task-manager',taskOperation:'edit-report'}),/Teachers may only/);
 await assert.rejects(f.admin({...edit,report:{passed:25}}),/enrollment/);assert.ok(!t.reports['IX A'].questions.some(q=>q.id==='failed'));
 await f.admin(edit);t=(await f.admin({operation:'read'})).tasks.task1;const saved=t.reports['IX A'];assert.equal(saved.values.passed,19);assert.equal(saved.values.ptms,40);assert.equal(saved.submittedBy,original.submittedBy);assert.deepEqual(saved.questions,original.questions);assert.equal(saved.revision,original.revision+1);assert.ok(saved.principalEditedAt);assert.deepEqual(saved.principalEditHistory.revision_1.values,original.values);assert.equal(t.summary.totals.passed.total,19);assert.equal(t.summary.submitted.length,1);
 await assert.rejects(f.admin(edit),/Task changed/);await assert.rejects(f.admin({...edit,expectedRevision:t.revision}),/Class report changed/);await assert.rejects(f.admin({...edit,expectedRevision:t.revision,classId:'IX B',reportRevision:0}),/not found/);await assert.rejects(f.admin({...edit,expectedRevision:t.revision,classId:'__proto__',reportRevision:0}),/not found/);
 teacher=(await f.teacher()).tasks.task1;assert.equal(teacher.reports['IX A'].values.passed,19);await assert.rejects(f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:teacher.revision,reportRevision:1,report}),/Class report changed/);
 await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:teacher.revision,reportRevision:2,report});assert.deepEqual((await f.admin({operation:'read'})).tasks.task1.reports['IX A'].principalEditHistory.revision_1.values,original.values);
 const publicText=JSON.stringify(await f.service('task-read'));assert.ok(!publicText.includes('principalEditHistory'));assert.ok(!publicText.includes('Synthetic Principal correction'));
});
test('Principal corrections edit retained reports after unpublication without changing shared questionnaire wording',async()=>{
 const f=await setup();let teacher=(await f.teacher()).tasks.task1;await f.teacher({taskOperation:'submit',taskId:'task1',classId:'IX A',expectedRevision:teacher.revision,reportRevision:0,report});let t=(await f.admin({operation:'read'})).tasks.task1;
 await f.admin({operation:'unpublish',taskId:'task1',expectedRevision:t.revision});t=(await f.admin({operation:'read'})).tasks.task1;const qs=taskQuestions(t.reports['IX A']);await f.admin({operation:'edit-report',taskId:'task1',classId:'IX A',expectedRevision:t.revision,reportRevision:1,report:{passed:18,failed:6}});t=(await f.admin({operation:'read'})).tasks.task1;assert.equal(t.reports['IX A'].values.passed,18);assert.deepEqual(taskQuestions(t.reports['IX A']),qs);assert.deepEqual(taskQuestions(t.draft),qs);assert.equal(t.published,undefined);
});
test('whole-report closing comments are Principal-only, revision checked and excluded from public and teacher views',async()=>{const f=await setup();let t=(await f.admin({operation:'read'})).tasks.task1;const input={operation:'report-comments',taskId:'task1',expectedRevision:t.revision,comments:{ro:'Synthetic RO support.',deputyCommissioner:'Synthetic DC guidance.',assistantCommissioner:'Synthetic AC review.',principalAction:'Synthetic Principal action.',higherOfficials:'Synthetic official visit.'}};await assert.rejects(f.service('task-principal',input,'outsider'),/Principal/);await f.admin(input);t=(await f.admin({operation:'read'})).tasks.task1;assert.deepEqual(t.reportComments,input.comments);assert.ok(t.reportCommentsUpdatedAt);await assert.rejects(f.admin(input),/Task changed/);await assert.rejects(f.admin({...input,expectedRevision:t.revision,comments:{unknown:'No'}}),/valid closing/);await assert.rejects(f.admin({...input,expectedRevision:t.revision,comments:{ro:'x'.repeat(4001)}}),/valid closing/);assert.ok(!JSON.stringify(await f.service('task-read')).includes('Synthetic RO support'));assert.ok(!JSON.stringify(await f.teacher()).includes('Synthetic RO support'));});
test('Principal title correction applies to existing Task 1 views even after roster migration and preserves other titles and answers',()=>{const old='IX-XII : High-urgency survey for HQ meeting — regional inputs relevant to our Vidyalaya — Confidential student data for higher level submission',store={tasks:{task1:{revision:9,rosterAssignmentsApplied:true,draft:{title:old},published:{title:old},publishedRevision:3,reports:{'IX A':{values:{passed:12},revision:2}}},other:{draft:{title:old}}}};const before=structuredClone(store),updated=taskRosterStore(store,{});assert.equal(updated.tasks.task1.draft.title,TASK1.title);assert.equal(updated.tasks.task1.published.title,TASK1.title);assert.equal(updated.tasks.task1.reports['IX A'].values.passed,12);assert.equal(updated.tasks.task1.reports['IX A'].principalEditHistory.exam_policy_2.values.passed,12);assert.equal(updated.tasks.task1.revision,11);assert.equal(updated.tasks.task1.publishedRevision,5);assert.equal(updated.tasks.other.draft.title,old);assert.deepEqual(store,before);store.tasks.task1.draft.title='A different custom task title';assert.equal(taskRosterStore(store,{}).tasks.task1.draft.title,'A different custom task title');});

test('named PB-1 roster includes all enrolled sections even without paper registrations or marks',async()=>{
 const f=taskFixture();
 for(const [classId,sections] of [['X','ABCD'],['XII','ABCDE']]){
  f.data.cbse.draft.classes[classId].sections=Object.fromEntries([...sections].map(section=>[section,{
   name:section,subjects:{},students:{one:{name:'Synthetic '+classId+' '+section,roll:1,subjects:{}}},
  }]));
 }
 await f.admin({operation:'monitoring-publish',expectedRevision:0});
 const anonymous=await f.service('task-read',{operation:'pb1-public'});
 assert.equal(anonymous.roster,undefined);
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const named=await f.service('task-read',{operation:'pb1-named'},'','test',{viewerToken});
 assert.equal(named.roster.length,9);
 assert.equal(named.roster.find(row=>row.classId==='XII'&&row.section==='E').name,'Synthetic XII E');
});

test('Class XI CSV import, PIN entry and approval keep Half-Yearly results separate from PB-1',async()=>{
 const f=taskFixture(),exam='half-yearly';
 const directory=()=>f.service('task-read',{exam,operation:'pb1-directory'});
 assert.deepEqual(await directory(),{teachers:[],paperCount:0});
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 await f.admin({operation:'monitoring-publish',expectedRevision:0});
 const header='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,HalfYearlyMM,Teacher\n';
 const csv=header+'A,1,"Synthetic, First",English,15,40,80,X:one\nA,2,Synthetic Second,English,AB,40,80,X:one\nA,2,Synthetic Second,AI,—,,,\nE,1,Synthetic Unenrolled,English,-,,,\n';
 const upload={operation:'half-yearly-import',exam,expectedRevision:0,csv};
 await assert.rejects(f.service('task-principal',upload,'outsider'),/Principal access/);
 await assert.rejects(f.admin({...upload,csv:csv+'A,1,"Synthetic, First",English,15,40,80,X:one\n'}),/already has a row/);
 const ref=f.db.ref;
 f.db.ref=path=>{
  const target=ref(path);
  if(path==='cbse'){
   const transaction=target.transaction;
   target.transaction=update=>{
    assert.equal(update(null),null,'Retry once Firebase loads the Class XI database');
    return transaction(update);
   };
  }
  return target;
 };
 const imported=await f.admin(upload);
 const {teachers,paperCount}=await directory();
 assert.equal(paperCount,1);
 assert.deepEqual(teachers.map(({id})=>id),['X:one']);
 assert.equal(imported.rows[0].before.percentage,37.5);
 assert.equal(imported.rows[1].before.absent,true);
 assert.equal(imported.rows[1].before.exam,'Periodic Test 1 (PT-1)');
 assert.equal(imported.rows.length,2);
 assert.equal(imported.roster.length,3);
 assert.equal(imported.scopes[0].maximum,80);
 const {classId,sectionId,subjectId}=imported.scopes[0],paper={exam,classId,sectionId,subjectId};
 const save={...paper,taskOperation:'pb1-save',expectedRevision:imported.revision,entries:imported.rows.map(({key},i)=>({key,mark:i?'AB':36}))};
 await assert.rejects(f.teacher(save,'X:two','456'),/outside your assigned teaching scope/);
 const saved=await f.teacher(save);
 assert.equal(saved.rows[0].current.percentage,45);
 assert.equal(saved.rows[1].current.absent,true);
 const restored=await f.admin({...upload,expectedRevision:saved.revision});
 assert.equal(restored.rows[0].current.score,36);
 const approved=await f.admin({...paper,operation:'pb1-approve',expectedRevision:restored.revision,discussionComment:'XI discussion feedback'});
 assert.equal(approved.scopes[0].discussionComment,'XI discussion feedback');
 assert.ok(approved.scopes[0].approvedAt);
 await assert.rejects(f.teacher({...save,expectedRevision:approved.revision}),/approved and frozen/);
 const reopened=await f.admin({...paper,operation:'pb1-unfreeze',expectedRevision:approved.revision});
 assert.ok(!reopened.scopes[0].approvedAt);
 assert.equal(reopened.scopes[0].discussionComment,'XI discussion feedback');
 const correction=await f.teacher({...save,expectedRevision:reopened.revision});
 assert.equal(correction.rows[0].current.score,36);

 const publicReport=await f.service('task-read',{exam,operation:'pb1-public'});
 assert.equal(publicReport.roster,undefined);
 assert.equal(publicReport.classRoster.length,3);
 assert.ok(!JSON.stringify(publicReport).includes('Synthetic, First'));
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const named=await f.service('task-read',{exam,operation:'pb1-named'},'','test',{viewerToken});
 assert.equal(named.roster[0].name,'Synthetic, First');
 assert.equal((await f.admin({operation:'pb1-read'})).rows.length,0);
 assert.deepEqual(f.data.cbse.mission.marks,{});
});

test('Principal can transfer a Class XI subject while retaining the original marks in private history',async()=>{
 const f=taskFixture(),exam='half-yearly';
 const csv='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,HalfYearlyMM,Teacher\nD,31,Synthetic Transfer,Hindi,10,40,80,\nD,32,Synthetic IP,IP,12,40,70,X:one\n';
 const imported=await f.admin({operation:'half-yearly-import',exam,csv,expectedRevision:0});
 const [from,to]=imported.scopes,studentKey=imported.rows[0].key;
 const paper={classId:from.classId,sectionId:from.sectionId,subjectId:from.subjectId};
 const saved=await f.admin({operation:'pb1-save',exam,...paper,expectedRevision:imported.revision,entries:[{key:studentKey,mark:33}]});
 const transfer={operation:'half-yearly-transfer',exam,studentKey,fromSubjectId:from.subjectId,toSubjectId:to.subjectId,expectedRevision:saved.revision};
 await assert.rejects(f.service('task-principal',transfer,'outsider'),/Principal/);
 const approved=await f.admin({operation:'pb1-approve',exam,...paper,expectedRevision:saved.revision});
 await assert.rejects(f.admin({...transfer,expectedRevision:approved.revision}),/Unfreeze/);
 const reopened=await f.admin({operation:'pb1-unfreeze',exam,...paper,expectedRevision:approved.revision});
 const updated=await f.admin({...transfer,expectedRevision:reopened.revision});
 assert.deepEqual(updated.rows.filter(row=>row.key===studentKey).map(row=>[updated.scopes[row.scope].subject,row.before,row.current]),[['IP',null,null]]);
 assert.equal(updated.transfers[0].before.score,10);
 assert.equal(updated.transfers[0].current.score,33);
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const teacher=await f.teacher({taskOperation:'pb1-read',exam});
 assert.ok(teacher.rows.some(row=>row.key===studentKey));
 assert.equal(teacher.transfers,undefined);
});

test('PB-1 reclassifies a monthly borderline student immediately and Mission follows after freeze',async()=>{
 const f=taskFixture(),{draft,mission}=f.data.cbse,key='X:a:one';
 draft.classes.X.sections={a:{name:'A',subjects:{english:{name:'English',code:'184'}},students:{
  one:{name:'Synthetic Student',roll:1,subjects:{english:true}},
 }}};
 mission.exams={oct:{name:'October test',type:'monthly',classId:'X',date:'2026-10-15'}};
 mission.marks={oct:{studentKey:key,subjectId:'english',examId:'oct',score:15,maximum:40,absent:false}};
 const person=studentIndex(draft)[key],latest=()=>studentProgress(key,f.data.cbse.mission,draft);
 const paper={classId:'X',sectionId:'a',subjectId:'english'};
 const saved=await f.admin({operation:'pb1-save',...paper,expectedRevision:0,entries:[{key,mark:48}]});
 assert.equal(saved.rows[0].before.band,'yellow');
 assert.equal(saved.rows[0].current.band,'pass');
 assert.equal(pb1CategoryCounts(saved.rows,'current').yellow,0);
 assert.equal(latest().academic,'yellow');
 assert.equal(latest().subjects[0].latest.score,15);
 const approval={operation:'pb1-approve',...paper,expectedRevision:saved.revision};
 const comment='Synthetic private discussion note';
 await assert.rejects(f.admin({...approval,discussionComment:'x'.repeat(1001)}),/up to 1000/);
 await assert.rejects(f.admin({...approval,freezeToken:'old-paper-contents',discussionComment:comment}),/paper’s marks or roster changed/);
 f.data.cbse.mission.revision++;
 await f.admin({...approval,freezeToken:saved.scopes[0].freezeToken,discussionComment:comment});
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 f.data.cbse.mission.allocations={one:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'}};
 assert.equal((await f.teacher({taskOperation:'pb1-read'})).scopes[0].discussionComment,comment);
 await f.admin({operation:'monitoring-publish',expectedRevision:0});
 assert.ok(!JSON.stringify(await f.service('task-read',{operation:'pb1-public'})).includes(comment));
 assert.equal(latest().academic,'pass');
 assert.equal(latest().subjects[0].latest.score,48);
 assert.equal(latestAcademicSnapshot(person,f.data.cbse.mission).subjects[0].band,'pass');
 assert.equal(academicSnapshot(person,f.data.cbse.mission,'2026-10').subjects[0].band,'yellow');
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const {mission:staffView}=await f.service('view-data',{},'','test',{viewerToken});
 assert.equal(latestAcademicSnapshot(person,staffView).subjects[0].band,'pass');
 assert.ok(!JSON.stringify(staffView).includes(comment));
 const unfreeze={operation:'pb1-unfreeze',...paper,expectedRevision:f.data.cbse.mission.revision};
 const correction={taskOperation:'pb1-save',...paper,entries:[{key,mark:62}]};
 await assert.rejects(f.teacher({...correction,expectedRevision:unfreeze.expectedRevision}),/frozen/);
 await assert.rejects(f.teacher({...paper,taskOperation:'pb1-unfreeze',expectedRevision:unfreeze.expectedRevision}),/Teachers may only/);
 await assert.rejects(f.service('task-principal',unfreeze,'outsider'),/Principal/);
 await assert.rejects(f.admin({...unfreeze,expectedRevision:0}),/results changed/);
 const reopened=await f.admin(unfreeze);
 assert.equal(reopened.scopes[0].approvedAt,0);
 assert.equal(reopened.scopes[0].discussionComment,comment);
 assert.equal(reopened.rows[0].current.score,48);
 assert.equal(latest().subjects[0].latest.score,15);
 const correctionFromOpenPage={...correction,expectedRevision:reopened.revision-1,expectedMaximum:80};
 await assert.rejects(f.teacher({...correctionFromOpenPage,entries:[{key,mark:62,previous:null}]}),/changed for these marks/);
 const corrected=await f.teacher({...correctionFromOpenPage,entries:[{key,mark:62,previous:{score:48,absent:false,maximum:80}}]});
 assert.equal(corrected.rows[0].current.score,62);
 assert.equal(latest().subjects[0].latest.score,15);
 await f.admin({...approval,discussionComment:comment,expectedRevision:corrected.revision});
 assert.equal(latest().subjects[0].latest.score,62);

});

test('class teacher analysis counts each enrolled student and separates AB, missing, failures and AI',async()=>{
 const {pb1ClassAnalysis}=await import('../cbse-pb1-class-analysis.js');
 const sections=[{classId:'X',section:'A'},{classId:'X',section:'B'}];
 const scopes=[
  {...sections[0],subject:'English'},{...sections[0],subject:'Science'},{...sections[0],subject:'AI',additional:true},
  {...sections[1],subject:'English'},
 ];
 const roster=['a','b','c','d','g'].map(key=>({key,name:key,roll:key,...sections[0]}))
  .concat([{key:'e',name:'e',roll:1,...sections[1]},{key:'f',name:'f',roll:2,...sections[1]}]);
 const pass={percentage:75,failed:false},fail={percentage:22,failed:true},absent={absent:true};
 const marks=[
  ['a',[pass,pass,fail]],['b',[absent,fail,absent]],['c',[absent,absent,pass]],
  ['d',[pass,null,pass]],['g',[fail,fail,pass]],
 ];
 const rows=marks.flatMap(([key,papers])=>papers.map((current,scope)=>({key,scope,current})))
  .concat([{key:'e',scope:3,current:pass}]);
 const core=pb1ClassAnalysis({roster,rows,scopes},{classId:'X'});
 assert.deepEqual([core.enrolled,core.appearedAll,core.absentOne,core.absentMultiple,core.pending,core.unmapped,core.passedAll,core.failed],[7,3,1,1,1,1,2,2]);
 const all=pb1ClassAnalysis({classRoster:roster,rows,scopes},{classId:'X',section:'A',includeAdditional:true});
 assert.deepEqual([all.enrolled,all.appearedAll,all.absentOne,all.absentMultiple,all.pending,all.passedAll,all.failed],[5,2,0,2,1,0,3]);
 assert.deepEqual(all.failures.map(row=>row.failed.map(paper=>paper.subject)),[['AI'],['Science'],['English','Science']]);
});

test('PB-1 class breakdown includes coded enrollment, class teacher and AI metadata',async()=>{
 const f=taskFixture();
 f.data.cbse.draft.classes.X.sections={a:{name:'A',subjects:{english:{name:'English',code:'184'},ai:{name:'Artificial Intelligence',code:'417'}},students:{
  one:{name:'Synthetic Class Student',roll:1,subjects:{english:true,ai:true}},
  two:{name:'Synthetic No Papers',roll:2,subjects:{}},
 }}};
 f.data.cbse.facultyDraft.classes.X.roles={a:{classTeacher:'one'}};
 await f.admin({operation:'monitoring-publish',expectedRevision:0});
 const report=await f.service('task-read',{operation:'pb1-public'});
 assert.deepEqual(report.classSections.find(row=>row.classId==='X'),{classId:'X',section:'A',teacher:'Synthetic Teacher one'});
 assert.equal(report.scopes.find(row=>/intelligence/i.test(row.subject)).additional,true);
 assert.equal(report.classRoster.length,2);
 assert.ok(report.classRoster.every(row=>/^Student [A-F0-9]{10}$/.test(row.name)));
 assert.ok(report.rows.every(row=>report.classRoster.some(student=>student.key===row.key)));
 assert.ok(!JSON.stringify(report).includes('Synthetic No Papers'));
});

test('PB-1 evaluator names follow seniority, consolidate aliases and include published paper assignments',async()=>{
 const f=taskFixture(),{draft,facultyDraft,mission}=f.data.cbse;
 const teacher=(name,designation)=>({name,designation,status:'active',subjects:'',teachingSections:''});
 facultyDraft.classes.X.teachers={
  junior:teacher('MR. ABHISHEK SINGH','TGT-English'),
  senior:teacher('MRS. E.T. ZIRDO','PGT-English'),
  ganga:teacher('LAISHRAM GANGA DEVI','PGT-Chemistry'),
 };
 facultyDraft.classes.XII.teachers={ganga:teacher('MS. L. GANGA DEVI','PGT-Chemistry')};
 draft.classes.X.sections={a:{name:'A',subjects:{english:{name:'English',code:'184'}},students:{
  one:{name:'Synthetic Student',roll:1,subjects:{english:true}},
 }}};
 draft.classes.XII.sections={a:{name:'A',subjects:{chem:{name:'Chemistry',code:'043'}},students:{}}};
 mission.allocations={one:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:junior'},
  two:{classId:'XII',sectionId:'a',subjectId:'chem',staffId:'X:ganga'}};
 f.data.cbse.taskMonitoring={published:{assignments:{
  row_1:{subject:'ENGLISH',section:'Class 10-A',roles:{evaluator:{id:'X:senior'}}},
  row_2:{subject:'ENGLISH',section:'Class 11-A',roles:{evaluator:{id:'XII:ganga'}}},
 }}};
 await f.service('set-pin',{staffId:'X:senior',pin:'321'},'principal');
 await f.service('set-pin',{staffId:'XII:ganga',pin:'654'},'principal');
 f.data.cbse.staffAccess['X:ganga'].enabled=false;
 const {teachers}=await f.service('task-read',{operation:'pb1-directory'});
 assert.deepEqual(teachers.map(({id})=>id),['X:senior','XII:ganga','X:junior']);
 const own=await f.teacher({taskOperation:'pb1-read'},'X:senior','321');
 assert.equal(own.scopes.length,1);
 assert.equal(own.scopes[0].subjectId,'english');
 const saved=await f.teacher({taskOperation:'pb1-save',classId:'X',sectionId:'a',subjectId:'english',expectedRevision:own.revision,entries:[{key:own.rows[0].key,mark:40}]},'X:senior','321');
 assert.equal(saved.rows[0].current.score,40);
});

test('published Task 2 recovers the verified Avinash alias without changing explicit assignments',async()=>{
 const f=taskFixture();
 f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. AVINASH SINGH';
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 const sheets=MONITORING_SHEETS.map(({rows,columns})=>Array.from({length:rows},()=>Array(columns).fill('')));
 sheets[0][5].splice(0,7,'1','AI','X A','','MR. AVINASH SINGH','Synthetic Teacher two','MR. AVINASH SINGH');
 await f.admin({operation:'monitoring-save',expectedRevision:0,sheets});
 await f.admin({operation:'monitoring-publish',expectedRevision:1});
 const source=f.data.cbse.taskMonitoring;
 assert.equal(source.published.assignments.row_1.roles.evaluator.id,'X:one');
 delete source.published.assignments.row_1.roles.evaluator;
 const {viewerToken}=await f.service('remember-view',{},'principal'),session={viewerToken};
 const read=()=>f.service('task-read',{operation:'monitoring-read'},'','test',session);
 assert.equal((await read()).monitoring.assignments.row_1.roles.evaluator.id,'X:one');
 const submit=(staffId,pin)=>f.service('pin-submit',{operation:'task-manager',taskOperation:'monitoring-update',
  staffId,pin,rowKey:'row_1',publicationRevision:2,expectedRevision:0,outcome:'advance'},'','test',session);
 source.overrides={row_1:{evaluator:''}};
 assert.equal((await read()).monitoring.assignments.row_1.roles.evaluator,undefined);
 await assert.rejects(submit('X:one','123'),/another staff member/);
 delete source.overrides;
 await assert.rejects(submit('X:two','456'),/another staff member/);
 assert.equal((await submit('X:one','123')).ok,true);
 assert.equal((await read()).monitoring.progress.row_1.stage,1);
});

test('assigned cross-checkers can save PB-1 and XI marks with their PIN while frozen papers stay locked',async()=>{
 const f=taskFixture(),{draft,facultyDraft}=f.data.cbse;
 facultyDraft.classes.X.teachers.two.name='LAISHRAM GANGA DEVI';
 draft.classes.XII.sections.a.subjects.chemistry={name:'Chemistry',code:'043'};
 draft.classes.XII.sections.a.students.one={name:'Synthetic PB-1 student',roll:1,subjects:{chemistry:true}};
 const sheets=MONITORING_SHEETS.map(({rows,columns})=>Array.from({length:rows},()=>Array(columns).fill('')));
 sheets[0][5].splice(0,6,'1','CHEMISTRY','Class 12-A','','Vacant','MS. L. GANGA DEVI');
 f.data.cbse.taskMonitoring={published:{revision:1,sheets,assignments:{
  row_1:{subject:'CHEMISTRY',section:'Class 12-A',roles:{}},
  row_2:{subject:'CHEMISTRY',section:'Class 11-A',roles:{checker:{id:'X:two',name:'LAISHRAM GANGA DEVI'}}},
  row_3:{subject:'CHEMISTRY',section:'Class 12-B',roles:{}},
 }},progress:Object.fromEntries(['row_1','row_2','row_3'].map(key=>[key,{stage:2,revision:2,separateMatching:true}]))};
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 // A legacy linked profile can have the PIN previously issued to the same staff member.
 f.data.cbse.facultyDraft.classes.XII.teachers.ganga={name:'MS. L. GANGA DEVI',designation:'PGT-Chemistry',status:'active'};
 f.data.cbse.staffAccess['XII:ganga']={...await hashPIN('789'),enabled:true,version:'legacy'};
 await assert.rejects(f.teacher({taskOperation:'pb1-read'},'X:two','999'),/does not match/);
 const csv='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,HalfYearlyMM,Teacher\nA,1,Synthetic XI student,Chemistry,10,40,70,X:one\nB,1,Synthetic unassigned student,Chemistry,10,40,70,X:one\n';
 await f.admin({operation:'half-yearly-import',exam:'half-yearly',csv,expectedRevision:0});
 for(const exam of [undefined,'half-yearly']){
  const {teachers}=await f.service('task-read',{operation:'pb1-directory',exam});
  assert.ok(teachers.some(({id})=>id==='X:two'));
  const data=await f.teacher({taskOperation:'pb1-read',exam},'X:two','789');
  assert.equal(data.scopes.length,1);
  const {classId,sectionId,subjectId,teachers:attributed}=data.scopes[0],paper={classId,sectionId,subjectId,exam};
  assert.ok(!attributed.some(({key})=>key==='X:two'));
  const save=(expectedRevision,mark)=>f.teacher({...paper,taskOperation:'pb1-save',expectedRevision,entries:[{key:data.rows[0].key,mark}]},'X:two','789');
  const saved=await save(data.revision,30);
  assert.equal(saved.rows[0].current.score,30);
  const frozen=await f.admin({...paper,operation:'pb1-approve',expectedRevision:saved.revision});
  await assert.rejects(save(frozen.revision,40),/frozen/);
  const key=exam?'row_2':'row_1';
  const progress=f.data.cbse.taskMonitoring.progress;
  assert.equal(progress[key].stage,3);
  assert.equal(progress[key].revision,3);
  assert.equal(progress[key].history[0].remark,'Marks approved and frozen.');
  assert.equal(progress.row_3.stage,2);

  // Recreate an older approval that predates automatic Task 2 updates.
  progress[key]={stage:2,revision:2,separateMatching:true};
  const caughtUp=await f.admin({operation:'monitoring-read'});
  assert.equal(caughtUp.monitoring.progress[key].stage,3);
  assert.equal(caughtUp.monitoring.progress.row_3.stage,2);
  const reopened=await f.admin({operation:'monitoring-read'});
  assert.deepEqual(reopened.monitoring.progress[key],caughtUp.monitoring.progress[key]);
 }
 f.data.cbse.staffAccess['XII:ganga'].enabled=false;
 await assert.rejects(f.teacher({taskOperation:'pb1-read'},'X:two','789'),/does not match/);
 f.data.cbse.taskMonitoring.overrides={row_1:{checker:''}};
 assert.equal((await f.teacher({taskOperation:'pb1-read'},'X:two','456')).scopes.length,0);
});

test('Principal and assigned evaluators can reopen a signed slip while matching is pending',async()=>{
 const f=taskFixture();
 const paper={section:'Class 10-B',subject:'ENGLISH',roles:{evaluator:{id:'X:one',name:'Synthetic Teacher one'}}};
 const signedSlip={id:'sample-pdf',name:'Sample signed slip.pdf'};
 f.data.cbse.taskMonitoring={published:{revision:1,assignments:{row_1:paper,row_2:paper}},progress:{
  row_1:{stage:4,separateMatching:true,revision:4,history:[{label:'Signed PDF uploaded'}],signedSlip},
  row_2:{stage:5,separateMatching:true,revision:5,history:[],signedSlip},
 }};
 const request={operation:'monitoring-reopen-upload',rowKey:'row_1',publicationRevision:1,expectedRevision:4};
 await assert.rejects(f.service('task-principal',request,'outsider'),/Principal/);
 await assert.rejects(f.admin({...request,rowKey:'row_2',expectedRevision:5}),/matching is still pending/);
 const {monitoring}=await f.admin(request);
 assert.equal(monitoringStage(monitoring.progress.row_1),3);
 assert.equal(monitoring.progress.row_1.signedSlip,undefined);
 assert.equal(monitoring.progress.row_1.history.at(-1).name,'Principal');
 assert.equal(monitoring.archivedSignedSlips.row_1_4.id,'sample-pdf');
 assert.equal(monitoring.progress.row_2.stage,5);
 await assert.rejects(f.admin(request),/row changed/);
 f.data.cbse.taskMonitoring.progress.row_1={stage:4,separateMatching:true,revision:6,history:[],signedSlip};
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const reopen=(staffId,pin)=>f.service('pin-submit',{operation:'task-manager',taskOperation:'monitoring-reopen-upload',
  rowKey:'row_1',publicationRevision:1,expectedRevision:6,staffId,pin},'','test',{viewerToken});
 await assert.rejects(reopen('X:two','456'),/Only the assigned evaluator/);
 assert.deepEqual(await reopen('X:one','123'),{ok:true});
 const progress=f.data.cbse.taskMonitoring.progress.row_1;
 assert.equal(monitoringStage(progress),3);
 assert.equal(progress.history.at(-1).name,'Synthetic Teacher one');
});

test('Class IX seating uses Jyoti’s PIN and marks and remedial notes stay scoped to the assigned teacher',async()=>{
 const f=taskFixture();
 f.data.cbse.facultyDraft.classes.X.teachers.one.name='MRS. JYOTI VERMA';
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 const exam='class-ix';
 const seating=await f.service('task-read',{operation:'class-ix-seating-read'});
 assert.equal(seating.icId,'X:one');
 const duties=Object.fromEntries(['A1','A21','A41','B1','B21','B41','C1','C21','D1','D21'].map(key=>[key,
  {area:'Room '+key,invigilator:'Synthetic invigilator',from:'08:00',to:'11:00'}]));
 const seat={taskOperation:'class-ix-seating-save',duties,expectedRevision:0};
 await assert.rejects(f.teacher(seat,'X:two','456'),/Only Mrs/);
 await assert.rejects(f.teacher({...seat,duties:{...duties,A1:{...duties.A1,to:'07:00'}}}),/From earlier than To/);
 await f.teacher(seat);
 assert.deepEqual((await f.service('task-read',{operation:'class-ix-seating-read'})).duties,duties);
 await assert.rejects(f.teacher(seat),/changed/i);
 const blank=Object.fromEntries(['Science','Hindi','Mathematics','English','Social Science'].map(subject=>[subject,'']));
 const dateNotes={taskOperation:'class-ix-date-notes-save',expectedRevision:0,values:{...blank,Science:'Synthetic exam instruction'}};
 const qp={operation:'class-ix-qp-save',expectedRevision:0,values:{...blank,Science:'Synthetic QP assignment'}};
 await assert.rejects(f.teacher(dateNotes,'X:two','456'),/Only Mrs/);
 await assert.rejects(f.service('task-read',qp),/Principal access/);
 const qpNotes={taskOperation:'class-ix-qp-notes-save',expectedRevision:0,values:{...blank,Science:'Synthetic QP instructions'}};
 await assert.rejects(f.teacher(qpNotes,'X:two','456'),/Only Mrs/);
 await Promise.all([f.teacher(dateNotes),f.admin(qp)]);
 f.data.cbse.taskClassIXSeating.qpNotes={revision:2,values:qpNotes.values};
 const legacy=await f.service('task-read',{operation:'class-ix-seating-read'});
 assert.equal(legacy.qpAssignments.values.Science,qpNotes.values.Science+'\n'+qp.values.Science);
 await assert.rejects(f.teacher(qpNotes),/comments changed/i);
 await f.teacher({...qpNotes,expectedRevision:1,values:legacy.qpAssignments.values});
 await assert.rejects(f.teacher(dateNotes),/comments changed/i);
 await assert.rejects(f.admin(qp),/comments changed/i);
 await f.teacher({...seat,expectedRevision:1});
 const updated=await f.service('task-read',{operation:'class-ix-seating-read'});
 assert.deepEqual(updated.dateNotes.values,dateNotes.values);
 assert.deepEqual(updated.qpAssignments.values,legacy.qpAssignments.values);
 assert.deepEqual(updated.duties,duties);


 const csv='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,PreAnnualMM,Teacher\nA,1,Synthetic IX student,Science,8,40,80,X:one\nB,1,Synthetic other student,Hindi,14,40,80,X:two\n';
 const uploaded=await f.admin({operation:'half-yearly-import',exam,expectedRevision:0,csv});
 assert.deepEqual(uploaded.scopes.map(p=>p.classId),['IX','IX']);
 assert.equal(uploaded.rows[0].before.exam,'Periodic Test 2 (PT-2)');
 assert.equal((await f.admin({operation:'pb1-read',exam:'half-yearly'})).scopes.length,0);
 await assert.rejects(f.service('task-read',{operation:'pb1-named',exam}),/teacher PIN/);
 const own=await f.teacher({exam,taskOperation:'pb1-read'});
 assert.equal(own.rows.length,1);
 const {classId,sectionId,subjectId}=own.scopes[0],studentKey=own.rows[0].key;
 const edit={classId,sectionId,subjectId,exam,taskOperation:'class-ix-remedial-save',studentKey,
  expectedRevision:own.revision,comment:'Reteach key concepts and check next Friday.'};
 await assert.rejects(f.teacher(edit,'X:two','456'),/outside your assigned/);
 const noted=await f.teacher(edit);
 assert.equal(Object.values(noted.rows[0].weeklyActions)[0].comment,edit.comment);
 const saved=await f.teacher({classId,sectionId,subjectId,exam,taskOperation:'pb1-save',expectedRevision:noted.revision,
  entries:[{key:studentKey,mark:30}]});
 assert.equal(saved.rows[0].current.exam,'Pre-Annual Exam');
 assert.equal(saved.rows[0].current.band,'yellow');
 assert.equal(Object.values(saved.rows[0].weeklyActions)[0].comment,edit.comment);
 const publicReport=await f.service('task-read',{operation:'pb1-public',exam});
 assert.equal(publicReport.rows.length,2);
 assert(publicReport.rows.every(row=>/^Student [0-9A-F]{10}$/.test(row.name)&&!('roll' in row)&&!('weeklyActions' in row)));
 assert(publicReport.rows.some(row=>row.before.exam==='Periodic Test 2 (PT-2)'&&row.current?.exam==='Pre-Annual Exam'));
 assert(publicReport.rows.some(row=>row.current===null));
 const openRemedial=()=>f.service('task-read',{operation:'pb1-public',exam,remedial:true});
 const remedial=await openRemedial();
 const codedStudent=remedial.rows.find(row=>remedial.scopes[row.scope].subjectId===subjectId).key;
 const namedInput={operation:'pb1-named',exam,remedial:true};
 await assert.rejects(f.service('task-read',namedInput),/viewing password/);
 const viewing=await f.service('remember-view',{},'principal');
 const namedRemedial=await f.service('task-read',namedInput,'','test',{viewerToken:viewing.viewerToken});
 const namedStudent=namedRemedial.rows.find(row=>row.key===codedStudent);
 assert.equal(namedStudent.name,'Synthetic IX student');
 assert.equal(namedStudent.roll,'9101');
 assert(!JSON.stringify(namedRemedial).includes(edit.comment));

 const codedEdit={...edit,studentKey:undefined,codedStudent,expectedRevision:remedial.revision,comment:'Synthetic coded remark'};
 await assert.rejects(f.teacher(codedEdit,'X:two','456'),/outside your assigned/);
 const codedSave=await f.teacher(codedEdit);
 assert.equal(Object.values(codedSave.rows[0].weeklyActions)[0].comment,codedEdit.comment);
 const openAfter=await openRemedial();
 assert(openAfter.rows.find(row=>row.key===codedStudent).actionWeeks.length);
 assert(!JSON.stringify(openAfter).includes(codedEdit.comment));

 const refreshed=await f.admin({operation:'half-yearly-import',exam,expectedRevision:codedSave.revision,
  csv:csv.replace('A,1,','A,9101,').replace('B,1,','B,9201,')});
 assert.deepEqual(refreshed.roster.map(row=>row.roll),['9101','9201']);
 assert.equal(refreshed.rows.length,2);
 assert.equal(refreshed.rows[0].key,studentKey);
 assert.equal(refreshed.rows[0].current.score,30);
 assert.equal(Object.values(refreshed.rows[0].weeklyActions)[0].comment,codedEdit.comment);


});


test('Class IX imports unmatched teacher labels for PT-2 analysis without granting PIN access',async()=>{
 const f=taskFixture(),exam='class-ix';
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const csv='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,PreAnnualMM,Teacher\nA,1,Synthetic IX student,Hindi,22,40,80,Synthetic Unmatched Teacher\n';
 const report=await f.admin({operation:'half-yearly-import',exam,expectedRevision:0,csv});
 assert.equal(report.scopes[0].teacher,'Synthetic Unmatched Teacher');
 assert.equal(report.scopes[0].teacherAssignmentPending,true);
 assert.deepEqual(report.scopes[0].teachers,[]);
 assert.equal(report.rows[0].before.score,22);
 assert.equal(report.rows[0].current,null);
 assert.deepEqual((await f.teacher({exam,taskOperation:'pb1-read'})).rows,[]);
 assert.deepEqual((await f.service('task-read',{exam,operation:'pb1-directory'})).teachers,[]);
});

test('the IX D Mathematics assignment applies to existing marks and only permits Bikash Jyoti Das',async()=>{
 const f=taskFixture(),exam='class-ix';
 f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. BIKASH JYOTI DAS';
 f.data.cbse.facultyDraft.classes.X.teachers.two.name='MR. RANJAN CHETRY';
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 const csv='Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,PreAnnualMM,Teacher\nD,1,Synthetic student,Mathematics,8,40,80,X:two\nB,1,Other synthetic student,Mathematics,16,40,80,X:two\n';
 const imported=await f.admin({operation:'half-yearly-import',exam,expectedRevision:0,csv});
 const paper=Object.values(f.data.cbse.taskClassIX.papers).find(paper=>paper.section==='D');
 paper.teacherId='X:two';paper.teacher='MR. RANJAN CHETRY';
 const index=imported.scopes.findIndex(scope=>scope.section==='D');
 const {classId,sectionId,subjectId}=imported.scopes[index];
 const studentKey=imported.rows.find(row=>row.scope===index).key;
 const marks={exam,classId,sectionId,subjectId,taskOperation:'pb1-save',expectedRevision:imported.revision,entries:[{key:studentKey,mark:25}]};
 assert.deepEqual((await f.teacher({exam,taskOperation:'pb1-read'},'X:two','456')).scopes.map(scope=>scope.section),['B']);
 await assert.rejects(f.teacher(marks,'X:two','456'),/outside your assigned/);
 const saved=await f.teacher(marks);
 assert.equal(saved.scopes[0].teacher,'MR. BIKASH JYOTI DAS');
 assert.equal(saved.rows[0].current.score,25);
 const analysis=await f.service('task-read',{exam,operation:'pb1-public'});
 assert.equal(analysis.scopes.find(scope=>scope.section==='D').teacher,'MR. BIKASH JYOTI DAS');
});

test('Task 4 imports, updates and publishes the retest register behind staff viewing access',async()=>{
 const f=taskFixture();
 const csv='Name,Class with section,Roll number,Subject,Exam date\nSynthetic Student,X D,10423,Maths Basic,2026-11-16\n';
 const imported=await f.admin({operation:'retest-import',expectedRevision:0,csv});
 const [key]=Object.keys(imported.rows);
 assert.deepEqual(await f.service('task-read',{operation:'retest-read'}),{published:false});
 await assert.rejects(f.service('task-read',{operation:'retest-publish'}),/Principal access/);
 await assert.rejects(f.admin({operation:'retest-save',expectedRevision:1,changes:{[key]:{retestDate:'2026-11-31'}}}),/Retest date/);
 const saved=await f.admin({operation:'retest-save',expectedRevision:1,changes:{[key]:{
  subjectTeacher:'Synthetic Teacher',classTeacher:'Synthetic Class Teacher',medicalStatus:'Received',
  retestDate:'2026-11-25',qpReady:'Ready',testDone:'Done',principalDiscussion:'Discussed',
 }}});
 assert.equal(saved.rows[key].medicalStatus,'Received');
 await assert.rejects(f.admin({operation:'retest-publish',expectedRevision:1}),/changed/);
 const refreshed=await f.admin({operation:'retest-import',expectedRevision:2,csv});
 assert.deepEqual(refreshed.rows,saved.rows);
 const withTeachers=await f.admin({operation:'retest-import',expectedRevision:3,
  csv:csv.replace('Exam date\n','Exam date,Subject teacher,Class teacher\n')
   .replace('2026-11-16\n','2026-11-16,AI instructor (Vacant),Supplied Class Teacher\n')});
 assert.equal(withTeachers.rows[key].subjectTeacher,'AI instructor (Vacant)');
 assert.equal(withTeachers.rows[key].classTeacher,'Supplied Class Teacher');
 assert.equal(withTeachers.rows[key].medicalStatus,'Received');
 await f.admin({operation:'retest-publish',expectedRevision:4});
 await assert.rejects(f.service('task-read',{operation:'retest-read'}),/viewing password/);
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const read=()=>f.service('task-read',{operation:'retest-read'},'','test',{viewerToken});
 assert.deepEqual((await read()).rows,withTeachers.rows);
 await f.admin({operation:'retest-unpublish',expectedRevision:5});
 assert.deepEqual(await read(),{published:false});
});

test('Task 4 accepts step comments by either assigned teacher’s PIN and rejects other teachers',async()=>{
 const f=taskFixture();
 const staff=f.data.cbse.facultyDraft.classes.X.teachers;
 staff.one.name='MRS. PRIYANKA MEHTA';
 staff.two.name='MR. GAURAV SINGH';
 staff.three={...staff.two,name:'Synthetic Unassigned Teacher'};
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 await f.service('set-pin',{staffId:'X:three',pin:'789'},'principal');
 const csv='Name,Class with section,Roll number,Subject,Exam date,Subject teacher,Class teacher\nSynthetic Student,X A,10113,Maths Standard,2026-11-16,MRS. PRIYANKA MEHTA,MR. GAURAV SINGH\n';
 const draft=await f.admin({operation:'retest-import',expectedRevision:0,csv});
 const [rowId]=Object.keys(draft.rows),{viewerToken}=await f.service('remember-view',{},'principal');
 const session={viewerToken};
 const update=(staffId,pin,values)=>f.service('pin-submit',{
  operation:'task-manager',taskOperation:'retest-teacher-save',rowId,staffId,pin,...values,
 },'','test',session);
 const date={step:'retestDate',value:'2026-11-26',comment:'Room to be confirmed.',expectedRevision:1};
 await assert.rejects(update('X:one','123',date),/published retest step/);
 await f.admin({operation:'retest-publish',expectedRevision:1});
 const viewed=await f.service('task-read',{operation:'retest-read'},'','test',session);
 assert.deepEqual(viewed.editors[rowId].map(person=>person.id),['X:one','X:two']);
 await assert.rejects(update('X:three','789',{...date,expectedRevision:2}),/assigned subject or class teacher/);
 const saved=await update('X:one','123',{...date,expectedRevision:2});
 assert.equal(saved.row.retestDate,'2026-11-26');
 assert.equal(saved.row.retestDateComment,'Room to be confirmed.');
 const qp=await update('X:two','456',{step:'qpReady',value:'Ready',comment:'Paper ready.',expectedRevision:saved.revision});
 assert.equal(qp.row.qpReadyComment,'Paper ready.');
 assert.equal(qp.row.retestDateComment,date.comment);
 await assert.rejects(update('X:two','456',{...date,step:'subjectTeacher',expectedRevision:qp.revision}),/published retest step/);
});

test('teacher PIN entry reopens legacy Class XI papers and preserves marks and later Principal freezes',async()=>{
 const f=taskFixture(),exam='half-yearly';
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const csv=['Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,HalfYearlyMM,Teacher',
  'A,1,Sample A,English,20,40,80,X:one','B,1,Sample B,English,22,40,80,X:one'].join('\n');
 await f.admin({exam,operation:'half-yearly-import',expectedRevision:0,csv});
 const state=f.data.cbse.taskHalfYearly;
 const [first,second]=Object.values(state.papers);
 for(const paper of [first,second]){
  paper.discussionComment='Saved discussion';
  Object.values(paper.students)[0].current={score:54,maximum:80,exam:'Half-Yearly'};
 }
 first.approvedAt=Date.parse('2026-11-23T08:49:47Z');
 second.approvedAt=Date.parse('2026-12-02T08:49:47Z');
 const command={exam,operation:'half-yearly-reopen-once'};
 await assert.rejects(f.service('task-read',command),/Principal access/);
 const openTeacher=()=>f.teacher({exam,taskOperation:'pb1-read'});
 let report=await openTeacher();
 assert.equal(report.scopes[0].approvedAt,undefined);
 assert.equal(report.scopes[1].approvedAt,second.approvedAt);
 assert.equal(report.rows[0].current.score,54);
 assert.equal(report.scopes[0].discussionComment,'Saved discussion');
 const {classId,sectionId,subjectId}=report.scopes[0];
 report=await f.admin({exam,operation:'pb1-approve',classId,sectionId,subjectId,expectedRevision:report.revision,discussionComment:'Principal reviewed'});
 assert.ok(report.scopes[0].approvedAt);
 assert.equal((await openTeacher()).scopes[0].approvedAt,report.scopes[0].approvedAt);
 assert.equal((await f.admin(command)).scopes[0].approvedAt,report.scopes[0].approvedAt);
});

test('Class XI AI opens for its recorded instructor and concurrent saves keep independent marks',async()=>{
 const f=taskFixture(),exam='half-yearly',ai='X:avinash';
 f.data.cbse.facultyDraft.classes.X.teachers.avinash={name:'MR. AVINASH SINGH',status:'active',designation:'Computer Instructor'};
 await f.service('set-pin',{staffId:ai,pin:'123'},'principal');
 const csv=['Section,RollNo,StudentName,Subject,PreviousMarks,PreviousMM,HalfYearlyMM,Teacher',
  'E,1,Sample A,AI,20,40,50,','E,2,Sample B,AI,22,40,50,','E,1,Sample A,English,20,40,80,X:one'].join('\n');
 await f.admin({exam,operation:'half-yearly-import',expectedRevision:0,csv});
 const report=await f.teacher({exam,taskOperation:'pb1-read'},ai);
 assert.equal(report.scopes.length,1);
 const {classId,sectionId,subjectId}=report.scopes[0];
 const payload={exam,taskOperation:'pb1-save',classId,sectionId,subjectId,expectedRevision:report.revision,expectedMaximum:50};
 const save=(row,mark)=>f.teacher({...payload,entries:[{key:report.rows[row].key,mark,previous:null}]},ai);
 await save(0,50);
 const second=await save(1,'AB');
 assert.equal(second.rows[0].current.score,50);
 assert.equal(second.rows[1].current.absent,true);
 await assert.rejects(save(0,49),/These marks changed/);
});
