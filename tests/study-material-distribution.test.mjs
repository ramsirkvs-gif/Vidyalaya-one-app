import test from 'node:test';
import assert from 'node:assert/strict';
import {taskFixture} from './task-manager-fixture.mjs';

test('teachers with PINs can save partial handovers on different dates',async()=>{
 const f=taskFixture(),section=f.data.cbse.draft.classes.X.sections.a;
 section.subjects={science:{name:'Science'}};
 section.students={
  first:{name:'First Student',roll:'1',subjects:{science:true}},
  second:{name:'Second Student',roll:'2',subjects:{science:true}},
  other:{name:'Other Student',roll:'3',subjects:{}}
 };
 const classId='X',subject='SCIENCE';
 const {viewerToken}=await f.service('remember-view',{},'principal');
 const call=(action,input)=>f.service(action,input,'','study-material-test',{viewerToken});
 const scope={classId,subject};
 const read=()=>call('study-material-read',scope);
 const save=changes=>call('pin-submit',{operation:'study-material-save',staffId:'X:two',pin:'234',...scope,changes});
 await f.service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 await assert.rejects(f.service('study-material-read',scope),/viewing password/);
 const initial=await read();
 assert.deepEqual(initial.students.map(student=>student.key),['X:a:first','X:a:second']);
 const first={key:'X:a:first',status:'yes',date:'2026-01-02',expectedVersion:0};
 const second={key:'X:a:second',status:'no',date:'',expectedVersion:0};
 await save([first,second]);
 await save([{...second,status:'yes',date:'2026-01-05',expectedVersion:1}]);
 await assert.rejects(save([first]),/another teacher/);
 await assert.rejects(save([{...first,key:'X:a:other'}]),/Choose Yes or No/);
 const {records}=await read();
 assert.deepEqual(Object.values(records).map(record=>record.date),['2026-01-02','2026-01-05']);
});
