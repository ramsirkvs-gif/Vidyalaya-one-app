import test from 'node:test';
import assert from 'node:assert/strict';
import {taskFixture} from './task-manager-fixture.mjs';
import {attendanceTaskImport,attendanceDriveFolder} from '../cbse-task-attendance-model.js';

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
 await f.teacher(update);
 assert.equal((await f.admin({operation:'attendance6-read'})).rows[0].updates.length,1);
 assert.equal((await f.teacher(read)).rows[0].updates[0].actionTaken,'Called parent');
});

test('attendance evidence uploads to the configured Drive folder and returns its file link',async()=>{
 const {uploadAttendanceEvidence}=await import('../_server/task-attendance-drive.js');
 const env={TASK_DRIVE_CLIENT_ID:'example',TASK_DRIVE_CLIENT_SECRET:'example',TASK_DRIVE_REFRESH_TOKEN:'example'};
 const photo=Buffer.from([0xff,0xd8,0xff,0xd9]).toString('base64');
 const calls=[];
 const fetchImpl=async(url,init)=>{
  calls.push({url,init});
  const data=url.includes('oauth2')?{access_token:'sample'}:url.includes('/upload/')?{id:'evidenceId'}:{files:[]};
  return {ok:true,json:async()=>data};
 };
 const evidence=await uploadAttendanceEvidence({name:'Visit.jpg',encoded:photo},{folder:'approvedFolder123',key:'requestId'},{env,fetchImpl});
 assert.deepEqual(evidence,{name:'Visit.jpg',url:'https://drive.google.com/open?id=evidenceId'});
 assert.equal(calls.length,3);
 assert.match(calls[2].init.body.toString(),/"parents":\["approvedFolder123"\]/);
 await assert.rejects(uploadAttendanceEvidence({name:'file.jpg',encoded:'AAAA'},{folder:'approvedFolder123',key:'requestId'},{env,fetchImpl}),/valid PDF/);
});
