import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {taskFixture} from './task-manager-fixture.mjs';
import {attendanceTaskImport,attendanceDriveFolder,attendanceChangeCounts} from '../cbse-task-attendance-model.js';

test('Task 6 imports roster-matched targets and restricts student updates to CT and Co-CT PINs',async()=>{
 const f=taskFixture(),{draft,facultyDraft}=f.data.cbse;
 draft.classes.X.sections.a.students.one={name:'Sample Student',roll:'10101'};
 draft.classes.X.sections.a.students.two={name:'Another Student',roll:'10102'};
 facultyDraft.classes.X.roles={a:{classTeacher:'one'}};
 const csv='Class,Section,Roll,October,November\nX,A,10101,74%,82\nX,A,10102,76,75';
 assert.equal(attendanceTaskImport(csv,draft,75).imported,2);
 assert.throws(()=>attendanceTaskImport(csv+'\nX,A,10101,10,20',draft,75),/unique/);
 assert.throws(()=>attendanceDriveFolder('https://example.com/drive/folders/folder123456'),/Google Drive/);
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 await assert.rejects(f.admin({operation:'attendance6-publish'}),/Import/);
 await f.admin({operation:'attendance6-import',csv,threshold:75});
 assert.deepEqual(await f.service('task-read',{operation:'attendance6-directory'}),{published:false,teachers:[]});
 await f.admin({operation:'attendance6-publish'});
 const read={taskOperation:'attendance6-read'};
 const result=await f.teacher(read);
 assert.deepEqual(result.rows.map(row=>row.months),[[74,82]]);
 assert.equal((await f.teacher(read,'X:two','234')).rows.length,0);
 const update={taskOperation:'attendance6-save',studentKey:'X:a:one',entryId:'12345678-1234-1234-1234-123456789012',actionTaken:'Called parent',comment:'Review next week'};
 await assert.rejects(f.teacher(update,'X:two','234'),/assigned class teacher/);
 await f.teacher(update);
 assert.equal((await f.teacher(update)).attachmentCount,0);
 await assert.rejects(f.teacher({...update,evidence:[{name:'Parent notice.pdf',encoded:'AAAA'}]}),/different file count/);
 await assert.rejects(f.teacher({...update,attachmentChange:{add:true},evidence:[{name:'Parent notice.pdf',encoded:'AAAA'}]}),/valid PDF/);
 assert.equal((await f.admin({operation:'attendance6-read'})).rows[0].updates.length,1);
 assert.equal((await f.teacher(read)).rows[0].updates[0].actionTaken,'Called parent\nReview next week');
 const [caseKey]=Object.keys(f.data.cbse.taskAttendance.updates);
 const saved=f.data.cbse.taskAttendance.updates[caseKey][update.entryId];
 saved.evidence=[{name:'Parent notice.pdf',url:'https://drive.google.com/open?id=notice1'}];
 const [attachment]=(await f.teacher(read)).rows[0].updates[0].evidence;
 const token=createHash('sha256').update(attachment.url).digest('hex');
 const change={...update,attachmentChange:{index:0,token}};
 await assert.rejects(f.teacher(change,'X:two','234'),/assigned class teacher/);
 await f.teacher(change);
 assert.equal((await f.teacher(read)).rows[0].updates[0].actionTaken,'Called parent\nReview next week');
 assert.equal((await f.teacher(read)).rows[0].updates[0].evidence,undefined);
 await assert.rejects(f.teacher(change),/attachment changed/);
});

test('Task 6 evidence download resolves only a saved attachment in a permitted case',async()=>{
 const f=taskFixture(),{draft}=f.data.cbse;
 draft.classes.X.sections.a.students.one={name:'Sample Student',roll:'10101'};
 await f.admin({operation:'attendance6-import',csv:'Class,Section,Roll,October,November\nX,A,10101,70,72',threshold:75});
 await f.admin({operation:'attendance6-publish'});
 const request={operation:'attendance6-evidence',studentKey:'X:a:one',entryId:'12345678-1234-1234-1234-123456789012',index:0};
 await assert.rejects(f.service('task-read',request),error=>error.curtainRequired===true);
 await assert.rejects(f.admin({...request,url:'https://drive.google.com/open?id=arbitrary'}),/saved attachment could not be found/);
});

test('attendance evidence uploads to the configured Drive folder and returns its file link',async()=>{
 const {readAttendanceEvidence,uploadAttendanceFiles}=await import('../_server/task-attendance-drive.js');
 const env={TASK_DRIVE_CLIENT_ID:'example',TASK_DRIVE_CLIENT_SECRET:'example',TASK_DRIVE_REFRESH_TOKEN:'example'};
 const photo=Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(2_800_000),Buffer.from([0xff,0xd9])]).toString('base64');
 const calls=[];
 const fetchImpl=async(url,init)=>{
  calls.push({url,init});
  if(url.includes('alt=media'))return new Response(Buffer.from(photo,'base64'));
  const data=url.includes('oauth2')?{access_token:'sample'}:url.includes('/upload/')?{id:'evidenceId'}:{files:[]};
  return {ok:true,json:async()=>data};
 };
 const evidence=await uploadAttendanceFiles([{name:'Visit.jpg',encoded:photo},{name:'Parent notice.pdf',encoded:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')}],{folder:'approvedFolder123',key:'requestId'},{env,fetchImpl});
 assert.deepEqual(evidence.map(file=>file.name),['Visit.jpg','Parent notice.pdf']);
 assert.ok(evidence.every(file=>file.url==='https://drive.google.com/open?id=evidenceId'));
 assert.equal(calls.length,5);
 assert.ok(calls.filter(call=>call.url.includes('/upload/')).every(call=>call.init.body.toString().includes('"parents":["approvedFolder123"]')));
 const preview=await readAttendanceEvidence(evidence[0],{env,fetchImpl});
 assert.deepEqual(preview,{name:'Visit.jpg',mime:'image/jpeg',encoded:photo});
 assert.match(calls.at(-1).url,/evidenceId\?alt=media/);
 await assert.rejects(uploadAttendanceFiles([{name:'file.jpg',encoded:'AAAA'}],{folder:'approvedFolder123',key:'requestId'},{env,fetchImpl}),/valid PDF/);
});

test('Task 6 accepts the Class IX and XI exam rosters and uses saved Roll Call section roles',async()=>{
 const f=taskFixture();
 const {cbse}=f.data;
 cbse.taskClassIX={roster:{ix:{key:'ix',classId:'IX',section:'A',roll:'1',name:'Class IX Student'}}};
 cbse.taskHalfYearly={roster:{xi:{key:'xi',classId:'XI',section:'A',roll:'15',name:'Class XI Student'}}};
 cbse.rollCall={objectionAssignments:{'IX A':{ct:'X:one'},'XI A':{coCT:'X:two'}}};
 await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await f.service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 await f.admin({operation:'attendance6-import',threshold:75,csv:'Class,Section,Roll,October,November\nIX,A,9101,60,\nXI,A,15,,70'});
 await f.admin({operation:'attendance6-publish'});
 assert.deepEqual((await f.teacher({taskOperation:'attendance6-read'})).rows.map(row=>row.classId),['IX']);
 assert.deepEqual((await f.teacher({taskOperation:'attendance6-read'},'X:two','234')).rows.map(row=>row.classId),['XI']);
});

test('attendance imports can match a unique name within a class and section',()=>{
 const people={
  first:{key:'first',classId:'XI',section:'A',name:'Example A. Student',roll:'15'},
  second:{key:'second',classId:'XI',section:'B',name:'Example A Student',roll:'26'}
 };
 const csv='Class,Section,Name,October,November\nXI,A,Example A Student,67.5,70';
 assert.deepEqual(attendanceTaskImport(csv,{},75,people).targets,{first:[67.5,70]});
 assert.throws(()=>attendanceTaskImport(csv,{},75,{...people,duplicate:{...people.first,key:'duplicate'}}),/unique/);
});

test('Task 6 supplies the school evidence folder unless the Principal sets an override',async()=>{
 const f=taskFixture(),read={operation:'attendance6-read'};
 assert.equal((await f.admin(read)).folder,'1NhIaSWdNh4iT8EUu-fDERup7W4v7UUAk');
 await f.admin({operation:'attendance6-folder',folder:'https://drive.google.com/drive/folders/syntheticFolder123'});
 assert.equal((await f.admin(read)).folder,'syntheticFolder123');
});

test('November attendance comparison counts changes only when both percentages exist',()=>{
 const students=[[72.50,72.54],[60,59],[65,65],[null,70],[20,null],[0,1]].map(months=>({months}));
 assert.deepEqual(attendanceChangeCounts(students),{improved:2,decreased:1,unchanged:1,missing:2});
});

test('Mission 100 scores October to November cases once for each assigned CT and Co-CT',async()=>{
 const f=taskFixture(),{draft,facultyDraft}=f.data.cbse;
 facultyDraft.classes.X.roles={a:{classTeacher:'one',coClassTeacher:'two'}};
 const cases=[[70,72],[71,66],[60,60],[72,''],[82,80],[75,80],['',81]];
 for(const index of cases.keys()){
  draft.classes.X.sections.a.students['test'+index]={name:'Sample '+index,roll:String(10101+index)};
 }
 const csv=['Class,Section,Roll,October,November',...cases.map((months,index)=>['X','A',10101+index,...months].join(','))].join('\n');
 await f.admin({operation:'attendance6-import',csv,threshold:75});
 const summary=await f.service('credits-read',{},'principal');
 for(const id of ['X:one','X:two']){
  assert.deepEqual(summary.members.find(member=>member.id===id)?.breakdown.attendance,{units:3,points:-25});
  assert.deepEqual(summary.ledger.filter(row=>row.staffId===id&&row.kind==='attendance').map(row=>row.points),[50,-100,25]);
 }
});

test('Task 6 derives November-only attendance from matched cumulative counts',async()=>{
 const {combineLowAttendanceReports}=await import('../cbse-task-attendance-pdf.js');
 const reports=[9,10,11,12].flatMap(grade=>['October','November'].map(month=>{
  const october=month==='October';
  const counts=october?'100 60 40 60':'120 76 44 63.33';
  return {name:grade+' '+month,text:[
   'Low Attendance Students (< 75%) — '+month+' 2026',
   'Session-to-date: 2026-04-01 to '+(october?'2026-10-31':'2026-11-29'),
   '1 TINSUKIA PM SHRI KENDRIYA VIDYALAYA NO.1 ITANAGAR '+grade+' A '+grade+' Student '+grade+' '+counts+'%'
  ].join('\n')};
 }));
 const people=Object.fromEntries(['IX','X','XI','XII'].map((classId,index)=>[classId,{key:classId,classId,section:'A',name:'Student '+(index+9)}]));
 const state=attendanceTaskImport(combineLowAttendanceReports(reports),{},75,people);
 assert.deepEqual(state.targets.X,[60,63.33]);
 assert.deepEqual(state.novemberOnly.X,{attended:16,working:20});
 assert.throws(()=>attendanceTaskImport('Class,Section,Name,October,November,November Attended,November Working Days\nX,A,Student 10,60,63.33,21,20',{},75,people),/valid November-only/);
});

test('Task 6 backfills matching November counts and restricts signature changes to Principal',async()=>{
 const f=taskFixture(),{draft}=f.data.cbse;
 draft.classes.X.sections.a.students.one={name:'Sample Student',roll:'10101'};
 await f.admin({operation:'attendance6-import',csv:'Class,Section,Roll,October,November\nX,A,10101,66.67,65.49',threshold:75});
 const header='Class,Section,Roll,October,November,November Attended,November Working Days\n';
 const counts={operation:'attendance6-november-counts',csv:header+'X,A,10101,66.67,65.49,13,22'};
 await assert.rejects(f.admin({...counts,csv:header+'X,A,10101,66,65.49,13,22'}),/No exact November counts/);
 await f.admin(counts);
 const notice={operation:'attendance6-notice-signature',studentKey:'X:a:one'};
 const signature='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6FcAAAAASUVORK5CYII=';
 await assert.rejects(f.service('task-principal',{operation:'attendance6-signature-save',signature},'outsider'),/Principal access/);
 await assert.rejects(f.admin({operation:'attendance6-signature-save',signature:'data:image/png;base64,AAAA'}),/valid PNG or JPEG/);
 await f.admin({operation:'attendance6-signature-save',signature});
 assert.equal((await f.admin(notice)).signature,signature);
 await assert.rejects(f.service('task-read',notice),error=>error.curtainRequired===true);
 const state=await f.admin({operation:'attendance6-read'});
 assert.equal(state.signatureConfigured,true);
 assert.deepEqual(state.rows[0].months,[66.67,65.49]);
 assert.deepEqual(state.rows[0].novemberOnly,{attended:13,working:22});
 assert.ok(!JSON.stringify(state).includes(signature));
});

test('Task 6 accepts subject-teacher remarks only for students taking the assigned subject',async()=>{
 const f=taskFixture(),{draft,facultyDraft,mission}=f.data.cbse;
 const section=draft.classes.X.sections.a;
 section.subjects={english:{name:'English',code:''}};
 section.students={
  one:{name:'First Student',roll:'10101',subjects:{english:true}},
  two:{name:'Second Student',roll:'10102',subjects:{}}
 };
 facultyDraft.classes.X.roles={a:{classTeacher:'one'}};
 mission.allocations={english:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:two'}};
 await f.service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 await f.admin({operation:'attendance6-import',csv:'Class,Section,Roll,October,November\nX,A,10101,70,72\nX,A,10102,70,72',threshold:75});
 await f.admin({operation:'attendance6-publish'});
 const read={taskOperation:'attendance6-read'};
 assert.deepEqual((await f.teacher(read,'X:two','234')).rows.map(row=>row.key),['X:a:one']);
 const save={taskOperation:'attendance6-save',studentKey:'X:a:one',entryId:'12345678-1234-1234-1234-123456789012',actionTaken:'Called parent'};
 await f.teacher(save,'X:two','234');
 await assert.rejects(f.teacher({...save,studentKey:'X:a:two'},'X:two','234'),/assigned class teacher/);
 assert.equal((await f.admin({operation:'attendance6-read'})).rows.find(row=>row.key==='X:a:one').updates[0].actionTaken,'Called parent');
 const projection={operation:'attendance6-remarks'};
 const {remarks}=await f.admin(projection);
 assert.deepEqual(Object.keys(remarks),['X:a:one']);
 assert.equal(remarks['X:a:one'][0].actionTaken,'Called parent');
 assert.equal(Object.hasOwn(remarks['X:a:one'][0],'evidence'),false);
 await assert.rejects(f.service('task-read',projection),/view|access|password/i);
});

test('Task 6 December reports replace the visible list while retaining the historical import',async()=>{
 const f=taskFixture(),{draft}=f.data.cbse;
 draft.classes.X.sections.a.students={
  one:{name:'Still Low',roll:'10101'},two:{name:'Earlier Only',roll:'10102'}
 };
 draft.classes.XII.sections.a={name:'A',students:{one:{name:'New December Case',roll:'12101'}}};
 await f.admin({operation:'attendance6-import',threshold:75,csv:'Class,Section,Roll,October,November\nX,A,10101,70,71\nX,A,10102,72,73'});
 const december={operation:'attendance6-december-import',
  csv:'Class,Section,Name,October,November\nX,A,Still Low,,72\nXII,A,New December Case,,68'};
 await f.service('task-read',december);
 assert.equal(f.data.cbse.taskAttendance.december7,undefined);
 await f.admin(december);
 const {rows,december:active}=await f.admin({operation:'attendance6-read'});
 assert.equal(active,true);
 assert.deepEqual(rows.map(row=>[row.name,row.decemberPercentage]),[['New December Case',68],['Still Low',72]]);
 assert.deepEqual(f.data.cbse.taskAttendance.targets['X:a:two'],[72,73]);
});
