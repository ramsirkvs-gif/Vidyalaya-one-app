import {scryptSync,createHash} from 'node:crypto';
const viewSecret={salt:'synthetic-view-salt',hash:scryptSync('synthetic-curtain','synthetic-view-salt',64).toString('hex')};

test('one curtain login carries over to Staff Meetings across server instances',async()=>{
 const {db,auth,service}=fixture();
 const {viewerToken}=await service('view-login',{password:'synthetic-curtain'});
 const session={viewerToken};
 assert.equal((await service('view-version',{accessOnly:true},'','test',session)).ok,true);
 const reopened=createStaffService({db,auth,now:()=>1000000+86400000,displayKey:Buffer.alloc(32,7),viewSecret});
 assert.deepEqual(await reopened('staff-meetings-read',{},'','test',session),{ok:true,meetings:[]});
 await reopened('view-logout',{},'','test',session);
 await assert.rejects(reopened('staff-meetings-read',{},'','test',session),{curtainRequired:true});
});
import test from 'node:test';
import assert from 'node:assert/strict';
import {createStaffService,hashPIN,verifyPIN} from '../_server/staff-service.js';
import {emptyDraft} from '../cbse-model.js';
import {emptyFaculty} from '../cbse-faculty-model.js';
import {emptyMission} from '../cbse-mission-model.js';
function fixture({coldMCQ=false,coldInspection=false}={}){
 const draft=emptyDraft(),faculty=emptyFaculty(),mission=emptyMission();
 draft.classes.X.sections.a.subjects={english:{name:'English',code:''}};draft.classes.X.sections.a.students={one:{name:'Synthetic Student',roll:'001',subjects:{english:true}}};draft.classes.X.sections.b.students={two:{name:'Other Synthetic Student',roll:'002',subjects:{}}};
 faculty.classes.X.teachers.one={name:'Synthetic Teacher',designation:'TGT',subjects:'English',teachingSections:'A',status:'active'};
 mission.students['X:b:two']={gender:'unknown',guardian:'Private Guardian',phones:'private-phone',location:'private-address'};
 mission.records={restricted:{kind:'counselling',studentKey:'X:b:two',visibility:'restricted',authorId:'principal',notes:'PRIVATE_NOTE'}};
 const data={cbse:{adminUid:'principal-uid',draft,facultyDraft:faculty,mission}};
 const copy=v=>v===undefined?null:structuredClone(v);
 const at=path=>path.split('/').reduce((value,key)=>value?.[key],data);
 const put=(path,value)=>{const keys=path.split('/');let parent=data;for(const key of keys.slice(0,-1))parent=parent[key]||={};if(value===null)delete parent[keys.at(-1)];else parent[keys.at(-1)]=copy(value);};
 const db={ref:path=>({get:async()=>({val:()=>copy(at(path))}),set:async v=>put(path,v),update:async v=>put(path,{...at(path),...v}),remove:async()=>put(path,null),transaction:async fn=>{if((coldMCQ&&path==='cbse/mcq')||(coldInspection&&path==='cbse/chamber/inspectionObservation20261216')){const initial=fn(null);if(initial===undefined)return {committed:false};}const next=fn(copy(at(path)));if(next===undefined)return {committed:false};put(path,next);return {committed:true,snapshot:{val:()=>copy(next)}};}})};
 const auth={verifyIdToken:async token=>token==='principal'?{uid:'principal-uid'}:token==='outsider'?{uid:'not-principal'}:JSON.parse(token),createCustomToken:async(uid,claims)=>JSON.stringify({uid,...claims}),revokeRefreshTokens:async()=>{}};
 return {data,db,auth,service:createStaffService({db,auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret})};
}
test('PINs are salted and hashed and compared without storing the original value',async()=>{const first=await hashPIN('654321'),second=await hashPIN('654321');assert.notEqual(first.hash,second.hash);assert.ok(await verifyPIN('654321',first));assert.equal(await verifyPIN('123456',first),false);assert.ok(!JSON.stringify(first).includes('654321'));assert.ok(await verifyPIN('123',await hashPIN('123')));await assert.rejects(hashPIN('12'),/three-digit/);});
test('only Principal can set PINs; list/directory never disclose PIN hashes',async()=>{const{service}=fixture();await assert.rejects(service('set-pin',{staffId:'X:one',pin:'654321'},'outsider'),/Principal/);await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');const directory=await service('directory');assert.equal(directory.staff.length,1);const access=await service('list',{},'principal');assert.ok(access.access['X:one'].pinSet);assert.ok(!JSON.stringify(access).includes('salt'));assert.ok(!JSON.stringify(directory).includes('hash'));});
test('verified staff may comment on students but unassigned private details stay inaccessible',async()=>{const{service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');await assert.rejects(service('login',{staffId:'X:one',pin:'000000'},'', 'test-ip'),/correct PIN/);const{customToken}=await service('login',{staffId:'X:one',pin:'654321'},'','test-ip');const own=await service('profile',{studentKey:'X:a:one'},customToken);assert.ok(own.assigned);const other=await service('profile',{studentKey:'X:b:two'},customToken);assert.equal(other.contact,null);assert.equal(other.progress,null);assert.ok(!JSON.stringify(other).includes('PRIVATE_NOTE'));await service('comment',{pin:'654321',studentKey:'X:b:two',notes:'Synthetic support comment',authorName:'Spoofed Principal'},customToken);const comment=Object.values(data.cbse.mission.records).find(r=>r.kind==='faculty_comment');assert.equal(comment.authorName,'Synthetic Teacher');assert.equal(comment.authorId,'X:one');assert.equal(data.cbse.mission.revision,1);await assert.rejects(service('profile',{studentKey:'__proto__'},customToken),/not found/);});
test('reset and disabled access reject existing tokens immediately',async()=>{const{service}=fixture();await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');const{customToken}=await service('login',{staffId:'X:one',pin:'654321'},'','ip');await service('set-pin',{staffId:'X:one',pin:'123456'},'principal');await assert.rejects(service('students',{},customToken),/disabled or reset/);const fresh=await service('login',{staffId:'X:one',pin:'123456'},'','ip');await service('disable',{staffId:'X:one'},'principal');await assert.rejects(service('students',{},fresh.customToken),/disabled or reset/);});
test('repeated PIN attempts are limited and staff cannot update another person’s task',async()=>{const{service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');for(let i=0;i<8;i++)await assert.rejects(service('login',{staffId:'X:one',pin:'000000'},'','blocked-ip'));await assert.rejects(service('login',{staffId:'X:one',pin:'654321'},'','blocked-ip'),/Too many/);const{customToken}=await service('login',{staffId:'X:one',pin:'654321'},'','another-ip');data.cbse.mission.tasks.one={studentKey:'X:a:one',staffId:'support:other',status:'open'};await assert.rejects(service('update-task',{pin:'654321',studentKey:'X:a:one',taskId:'one',status:'done',outcome:'Wrong person'},customToken),/not assigned/);});

test('Principal generates three-digit PINs once, preserving existing and disabled PINs',async()=>{
 const {service,data}=fixture();
 await assert.rejects(service('generate-pins',{},'outsider'),/Principal/);
 const result=await service('generate-pins',{},'principal');assert.equal(result.created.length,1);const p=result.created[0];assert.match(p.pin,/^[0-9]{3}$/);assert.equal(p.staffId,'X:one');assert.ok(await verifyPIN(p.pin,data.cbse.staffAccess['X:one']));
 const token=(await service('login',{staffId:p.staffId,pin:p.pin},'','three-digit')).customToken;assert.ok((await service('students',{},token)).students.length);
 assert.equal((await service('generate-pins',{},'principal')).created.length,0);
 await service('disable',{staffId:p.staffId},'principal');assert.equal((await service('generate-pins',{},'principal')).created.length,0);assert.equal(data.cbse.staffAccess[p.staffId].enabled,false);
});

test('CSV PIN updates require Principal, validate before writing and invalidate previous sessions',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');const old=(await service('login',{staffId:'X:one',pin:'654321'},'','csv-ip')).customToken;
 const rows=[{staffId:'X:one',name:'Synthetic Teacher',pin:'029',enabled:true}];
 await assert.rejects(service('import-pins',{rows},'outsider'),/Principal/);
 const before=structuredClone(data.cbse.staffAccess);await assert.rejects(service('import-pins',{rows:[...rows,{staffId:'X:unknown',name:'Unknown',pin:'123',enabled:true}]},'principal'),/unknown/);assert.deepEqual(data.cbse.staffAccess,before);
 data.cbse.staffAccess.unlisted={enabled:false,hash:'retained'};
 const result=await service('import-pins',{rows},'principal');assert.equal(result.updated,1);assert.equal(result.access['X:one'].enabled,true);assert.ok(!JSON.stringify(result).includes('029'));assert.equal(data.cbse.staffAccess.unlisted.hash,'retained');assert.ok(await verifyPIN('029',data.cbse.staffAccess['X:one']));await assert.rejects(service('students',{},old),/disabled or reset/);
 const fresh=await service('login',{staffId:'X:one',pin:'029'},'','csv-ip');await service('import-pins',{rows:[{...rows[0],enabled:false}]},'principal');await assert.rejects(service('students',{},fresh.customToken),/disabled or reset/);
});

test('new faculty and initial PIN save atomically with Principal authorization and validation',async()=>{
 const {service,data}=fixture(),input={classId:'XII',name:'Synthetic New Teacher',designation:'PGT',subjects:'Physics',teachingSections:'A',pin:'047'};
 await assert.rejects(service('add-faculty-pin',input,'outsider'),/Principal/);
 const before=structuredClone(data.cbse);await assert.rejects(service('add-faculty-pin',{...input,name:''},'principal'),/faculty name/);assert.deepEqual(data.cbse,before);
 const result=await service('add-faculty-pin',input,'principal'),id=`XII:${result.teacherId}`;assert.equal(data.cbse.facultyDraft.classes.XII.teachers[result.teacherId].name,input.name);assert.ok(await verifyPIN('047',data.cbse.staffAccess[id]));assert.equal(data.cbse.staffAccess[id].enabled,true);
 const token=await service('login',{staffId:id,pin:'047'},'','new-person');assert.ok(token.customToken);
 const saved=structuredClone(data.cbse);await assert.rejects(service('add-faculty-pin',input,'principal'),/already exist/);assert.deepEqual(data.cbse,saved);assert.equal(data.cbse.adminUid,before.adminUid);assert.deepEqual(data.cbse.draft,before.draft);
});

test('only Principal can recover encrypted PIN list, stored database never contains clear PINs',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'029'},'principal');
 const record=data.cbse.staffAccess['X:one'];assert.ok(record.displayPIN);assert.equal(record.pin,undefined);assert.equal(record.displayPIN.ciphertext==='029',false);
 const list=await service('list',{},'principal');assert.equal(list.access['X:one'].pin,'029');await assert.rejects(service('list',{},'outsider'),/Principal/);
 const directory=await service('directory');assert.ok(!JSON.stringify(directory).includes('029'));assert.ok(!JSON.stringify(directory).includes('displayPIN'));
 record.displayPIN.tag='invalid';assert.equal((await service('list',{},'principal')).access['X:one'].pin,'');
});

test('staff contact updates are versioned, map-only updates work for any PIN holder, and protected phones stay scoped',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const token=(await service('login',{staffId:'X:one',pin:'123'},'','contact-test')).customToken;
 await service('update-contact',{pin:'123',studentKey:'X:b:two',expectedRevision:0,contact:{mapLocation:'27.1,93.7'}},token);assert.match(data.cbse.mission.students['X:b:two'].mapLocation,/google.com\/maps/);assert.equal(data.cbse.mission.students['X:b:two'].updatedBy,'X:one');assert.equal(data.cbse.mission.students['X:b:two'].phones,'private-phone');
 await assert.rejects(service('update-contact',{pin:'123',studentKey:'X:b:two',expectedRevision:1,contact:{numbers:{x:{label:'Father',phone:'1234567890'}}}},token),/assigned student/);
 await assert.rejects(service('update-contact',{pin:'123',studentKey:'X:b:two',expectedRevision:0,contact:{mapLocation:'27.2,93.8'}},token),/changed/);
 await assert.rejects(service('update-contact',{pin:'123',studentKey:'X:b:two',expectedRevision:1,contact:{mapLocation:'javascript:alert(1)'}},token),/Google Maps/);
 await service('update-contact',{pin:'123',studentKey:'X:a:one',expectedRevision:0,contact:{numbers:{one:{label:'Father',phone:'1234567890'}},mapLocation:'https://maps.app.goo.gl/example'}},token);assert.equal(data.cbse.mission.students['X:a:one'].numbers.one.phone,'1234567890');assert.equal((await service('profile',{studentKey:'X:a:one'},token)).contact.numbers.one.label,'Father');
});
test('remark roles are checked against live CT and subject allocations, and action replies retain identity',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const token=(await service('login',{staffId:'X:one',pin:'123'},'','roles-test')).customToken;
 await assert.rejects(service('comment',{pin:'123',studentKey:'X:a:one',notes:'Spoofed CT',role:'class_teacher'},token),/not assigned/);
 data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'one',coClassTeacher:''};await service('comment',{pin:'123',studentKey:'X:a:one',notes:'CT watch',role:'class_teacher'},token);
 await assert.rejects(service('comment',{pin:'123',studentKey:'X:a:one',notes:'Spoofed subject',role:'subject_teacher',subjectId:'english'},token),/not assigned/);
 data.cbse.mission.allocations.a={classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'};await service('comment',{pin:'123',studentKey:'X:a:one',notes:'English practice',role:'subject_teacher',subjectId:'english'},token);
 const record=Object.values(data.cbse.mission.records).find(r=>r.notes==='English practice');assert.equal(record.authorRole,'subject_teacher');assert.equal(record.subjectId,'english');
 data.cbse.mission.tasks.mine={staffId:'X:one',studentKey:'X:a:one',status:'open',title:'Home visit'};await service('comment',{pin:'123',studentKey:'X:a:one',notes:'Visit planned',channel:'home_visit',taskId:'mine'},token);const reply=Object.values(data.cbse.mission.records).find(r=>r.notes==='Visit planned');assert.equal(reply.replyTo,'mine');assert.equal(reply.kind,'contact');assert.equal(reply.authorName,'Synthetic Teacher');
 await service('update-task',{pin:'123',studentKey:'X:a:one',taskId:'mine',status:'done',outcome:'Family contacted'},token);assert.ok(Object.values(data.cbse.mission.records).some(r=>r.notes==='Family contacted'&&r.replyTo==='mine'));
});

test('staff curtain gives read-only browsing without personal PIN and never exposes PIN or restricted records',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');await assert.rejects(service('view-data'),/viewing password/);await assert.rejects(service('view-login',{password:'wrong'}),/staff viewing password/);
 const login=await service('view-login',{password:'synthetic-curtain'},'','viewer-ip');assert.match(login.viewerToken,/^[a-f0-9]{64}$/);const session={viewerToken:login.viewerToken};const view=await service('view-data',{},'','viewer-ip',session);assert.equal(view.mission.students['X:b:two'].phones,'private-phone');assert.ok(!JSON.stringify(view).includes('PRIVATE_NOTE'));assert.ok(!JSON.stringify(view).includes('displayPIN'));assert.equal(view.pinStaff[0].id,'X:one');assert.equal(view.mission.records.restricted,undefined);assert.ok(view.draft.classes.X.sections.b.students.two);
 const version=await service('view-version',{},'','viewer-ip',session);assert.ok(Array.isArray(version.versions));await service('view-logout',{},'','viewer-ip',session);await assert.rejects(service('view-data',{},'','viewer-ip',session),/viewing password/);
});
test('student portraits require the staff curtain and load one profile at a time',async()=>{
 const {service,data}=fixture(),photo={dataUrl:'data:image/png;base64,PRIVATE_SYNTHETIC_PHOTO',width:64,height:80};data.cbse.mission.studentPhotos={'X:a:one':photo};
 await assert.rejects(service('view-student-photo',{studentKey:'X:a:one'}),/viewing password/);await assert.rejects(service('view-student-photos',{studentKeys:['X:a:one']}),/viewing password/);
 const login=await service('view-login',{password:'synthetic-curtain'},'','photo-viewer'),session={viewerToken:login.viewerToken};
 const view=await service('view-data',{},'','photo-viewer',session);assert.equal(view.mission.studentPhotos,undefined);assert.ok(!JSON.stringify(view).includes('PRIVATE_SYNTHETIC_PHOTO'));
 assert.deepEqual((await service('view-student-photo',{studentKey:'X:a:one'},'','photo-viewer',session)).photo,photo);
 const batch=await service('view-student-photos',{studentKeys:['X:a:one','X:b:two']},'','photo-viewer',session);assert.deepEqual(batch.photos['X:a:one'],photo);assert.equal(batch.photos['X:b:two'],null);await assert.rejects(service('view-student-photos',{studentKeys:Array(21).fill('X:a:one')},'','photo-viewer',session),/up to 20/);await assert.rejects(service('view-student-photos',{studentKeys:['../staffAccess']},'','photo-viewer',session),/valid student/);
 assert.equal((await service('view-student-photo',{studentKey:'X:b:two'},'','photo-viewer',session)).photo,null);
 await assert.rejects(service('view-student-photo',{studentKey:'../../staffAccess'},'','photo-viewer',session),/Invalid student photo key/);
 await service('view-logout',{},'','photo-viewer',session);await assert.rejects(service('view-student-photo',{studentKey:'X:a:one'},'','photo-viewer',session),/viewing password/);
});
test('each direct submission verifies a fresh PIN without generating a login token',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'one',coClassTeacher:''};const input={operation:'comment',studentKey:'X:a:one',staffId:'X:one',pin:'123',role:'class_teacher',notes:'Fresh PIN remark'};
 await assert.rejects(service('pin-submit',{...input,pin:'000'},'','submit-ip'),/PIN does not match/);const result=await service('pin-submit',input,'','submit-ip');assert.equal(result.ok,true);assert.equal(result.customToken,undefined);assert.ok(Object.values(data.cbse.mission.records).some(r=>r.notes==='Fresh PIN remark'&&r.authorId==='X:one'));
 await assert.rejects(service('pin-submit',{...input,operation:'set-pin'},'','submit-ip'),/Principal/);
});
test('a requested teacher report completes only for the exact verified recipient and role',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'one',coClassTeacher:''};data.cbse.mission.reportRequests={r:{studentKey:'X:a:one',status:'open',targets:{ct:{staffId:'X:one',role:'class_teacher',subjectId:''}}}};
 data.cbse.mission.tasks.report={requestId:'r',requestTargetId:'ct',staffId:'X:one',studentKey:'X:a:one',status:'open'};const input={operation:'comment',studentKey:'X:a:one',staffId:'X:one',pin:'123',notes:'Requested CT report',requestId:'r',requestTargetId:'ct'};
 await assert.rejects(service('pin-submit',{...input,role:'faculty_support'},'','request-ip'),/not assigned/);await service('pin-submit',{...input,role:'class_teacher'},'','request-ip');assert.ok(Object.values(data.cbse.mission.records).some(r=>r.requestId==='r'&&r.requestTargetId==='ct'&&r.authorRole==='class_teacher'));assert.equal(data.cbse.mission.tasks.report.status,'done');
});

test('an existing staff login cannot bypass a fresh submission PIN',async()=>{
 const {service}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const token=(await service('login',{staffId:'X:one',pin:'123'},'','legacy-submit')).customToken;
 await assert.rejects(service('comment',{studentKey:'X:a:one',notes:'No new PIN'},token),/personal PIN/);await service('comment',{pin:'123',studentKey:'X:a:one',notes:'Fresh PIN supplied'},token);
});

test('teacher-profile comments require a fresh own-identity PIN and bind replies to a public Principal comment',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 data.cbse.mission.records.review={kind:'faculty_comment',studentKey:'',staffId:'X:one',authorId:'principal',visibility:'general',notes:'Report your review'};
 const payload={operation:'teacher-comment',teacherId:'X:one',staffId:'X:one',notes:'Practice reviewed',replyToRecord:'review'};
 await assert.rejects(service('pin-submit',payload),/personal PIN/);
 await assert.rejects(service('pin-submit',{...payload,pin:'000'}),/does not match/);
 await assert.rejects(service('pin-submit',{...payload,pin:'123',replyToRecord:'missing'}),/not available/);
 await service('pin-submit',{...payload,pin:'123'});
 const reply=Object.values(data.cbse.mission.records).find(r=>r.replyToRecord==='review');assert.equal(reply.authorId,'X:one');assert.equal(reply.studentKey,'');assert.equal(reply.staffId,'X:one');
 const login=await service('view-login',{password:'synthetic-curtain'}),view=await service('view-data',{},'','ip',{viewerToken:login.viewerToken});assert.ok(Object.values(view.mission.records).some(r=>r.replyToRecord==='review'));
});

test('student conversation replies require a same-student general remark and retain verified authorship',async()=>{
 const{service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 data.cbse.mission.records.parent={kind:'faculty_comment',studentKey:'X:a:one',staffId:'',subjectId:'',authorId:'principal',visibility:'general',notes:'Review practice'};
 const input={operation:'comment',studentKey:'X:a:one',staffId:'X:one',pin:'123',role:'faculty_support',notes:'Practice completed',replyToRecord:'parent'};
 await service('pin-submit',input,'','reply-ip');const reply=Object.values(data.cbse.mission.records).find(r=>r.notes==='Practice completed');assert.equal(reply.replyToRecord,'parent');assert.equal(reply.authorName,'Synthetic Teacher');
 await assert.rejects(service('pin-submit',{...input,studentKey:'X:b:two'},'','reply-ip'),/unavailable for reply/);
 data.cbse.mission.records.parent.visibility='restricted';await assert.rejects(service('pin-submit',input,'','reply-ip'),/unavailable for reply/);
});

test('Principal PIN list repairs newly added faculty from the current roster without resetting existing access',async()=>{
 const{service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'029'},'principal');await service('disable',{staffId:'X:one'},'principal');const original=structuredClone(data.cbse.staffAccess['X:one']);
 data.cbse.facultyDraft.classes.XII.teachers.new_chemistry={name:'Synthetic New Chemistry Teacher',designation:'PGT-Chemistry',subjects:'Chemistry',teachingSections:'A, B',status:'active'};
 data.cbse.facultyDraft.classes.XII.teachers.vacant={name:'Vacant Post',designation:'PGT',subjects:'AI',teachingSections:'',status:'vacant'};
 await assert.rejects(service('list',{generateMissing:true},'outsider'),/Principal/);assert.ok(!data.cbse.staffAccess['XII:new_chemistry']);
 assert.equal((await service('list',{},'principal')).created.length,0);assert.ok(!data.cbse.staffAccess['XII:new_chemistry']);
 const result=await service('list',{generateMissing:true},'principal');assert.equal(result.created.length,1);assert.equal(result.created[0].staffId,'XII:new_chemistry');assert.equal(result.staff['XII:new_chemistry'].name,'Synthetic New Chemistry Teacher');assert.match(result.access['XII:new_chemistry'].pin,/^\d{3}$/);assert.equal(result.access['XII:new_chemistry'].enabled,true);assert.ok(await verifyPIN(result.access['XII:new_chemistry'].pin,data.cbse.staffAccess['XII:new_chemistry']));assert.deepEqual(data.cbse.staffAccess['X:one'],original);assert.ok(!result.staff['XII:vacant']);
 const reopened=await service('list',{generateMissing:true},'principal');assert.equal(reopened.created.length,0);assert.equal(reopened.access['XII:new_chemistry'].pin,result.access['XII:new_chemistry'].pin);
 const directory=await service('directory');assert.deepEqual(directory.staff.map(t=>t.id),['XII:new_chemistry']);assert.ok(!JSON.stringify(directory).includes(result.access['XII:new_chemistry'].pin));
});

function uncachedMissionService(f){const base=f.db.ref;const db={ref:path=>{const ref=base(path);if(path!=='cbse/mission')return ref;return {...ref,transaction:async fn=>{const initial=fn(null);if(initial===undefined)return {committed:false,snapshot:{val:()=>null}};return ref.transaction(fn);}};}};return createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});}
test('teacher reply survives Firebase first transaction callback with an empty local cache',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');f.data.cbse.mission.records.review={kind:'faculty_comment',studentKey:'',staffId:'X:one',authorId:'principal',visibility:'general',notes:'Please focus on these students'};const service=uncachedMissionService(f);
 await service('pin-submit',{operation:'teacher-comment',teacherId:'X:one',staffId:'X:one',pin:'123',notes:'Yes, priority is these students',replyToRecord:'review'});
 const replies=Object.values(f.data.cbse.mission.records).filter(r=>r.replyToRecord==='review');assert.equal(replies.length,1);assert.equal(replies[0].authorId,'X:one');assert.equal(f.data.cbse.mission.records.review.notes,'Please focus on these students');
 await assert.rejects(service('pin-submit',{operation:'teacher-comment',teacherId:'X:one',staffId:'X:one',pin:'123',notes:'Invalid reply',replyToRecord:'not-present'}),/not available/);
});
test('student conversation and requested-report replies survive an empty transaction cache',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');f.data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'one',coClassTeacher:''};f.data.cbse.mission.records.parent={kind:'faculty_comment',studentKey:'X:a:one',staffId:'',subjectId:'',authorId:'principal',visibility:'general',notes:'Check progress'};f.data.cbse.mission.reportRequests={request:{studentKey:'X:a:one',status:'open',targets:{ct:{staffId:'X:one',role:'class_teacher',subjectId:''}}}};const service=uncachedMissionService(f);
 await service('pin-submit',{operation:'comment',studentKey:'X:a:one',staffId:'X:one',pin:'123',role:'class_teacher',notes:'Student progress checked',replyToRecord:'parent',requestId:'request',requestTargetId:'ct'});assert.equal(Object.values(f.data.cbse.mission.records).filter(r=>r.replyToRecord==='parent').length,1);
});

test('direct teacher submission automatically links the current pending Principal comment',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');f.data.cbse.mission.records.review={kind:'faculty_comment',studentKey:'',staffId:'X:one',authorId:'principal',visibility:'general',notes:'Priority students',updatedAt:100};const service=uncachedMissionService(f);
 await service('pin-submit',{operation:'teacher-comment',teacherId:'X:one',staffId:'X:one',pin:'123',notes:'Yes, priority is these students'});const reply=Object.values(f.data.cbse.mission.records).find(r=>r.notes==='Yes, priority is these students');assert.equal(reply.replyToRecord,'review');
});

test('scoped conversations require Principal authorization or a fresh participant PIN; mentions invite other teachers into one flow',async()=>{
 const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.two={name:'Synthetic Counsellor',designation:'TGT',subjects:'Science',teachingSections:'B',status:'active'};await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');const payload={operation:'start',context:{kind:'class',classId:'X',sectionId:'a',teacherId:'X:one',subjectId:'english',studentKeys:[]},notes:'Review this class',mentionIds:[]};await assert.rejects(f.service('conversation-principal',payload,'outsider'),/Principal/);
 const service=uncachedMissionService(f),created=await service('conversation-principal',payload,'principal'),id=created.threadId;assert.equal(f.data.cbse.mission.conversations[id].context.kind,'class');
 await assert.rejects(service('pin-submit',{operation:'conversation-reply',threadId:id,staffId:'X:two',pin:'456',notes:'Uninvited'}),/@tag/);
 await service('conversation-principal',{operation:'reply',threadId:id,notes:'@Synthetic Counsellor please join',mentionIds:['X:two']},'principal');
 await assert.rejects(service('pin-submit',{operation:'conversation-reply',threadId:id,staffId:'X:two',pin:'000',notes:'Wrong PIN'}),/does not match/);
 await service('pin-submit',{operation:'conversation-reply',threadId:id,staffId:'X:two',pin:'456',notes:'Counselling feedback',authorName:'Spoofed Principal'});const reply=Object.values(f.data.cbse.mission.records).find(r=>r.notes==='Counselling feedback');assert.equal(reply.authorId,'X:two');assert.equal(reply.authorName,'Synthetic Counsellor');assert.equal(reply.conversationId,id);
 await assert.rejects(service('pin-submit',{operation:'conversation-close',threadId:id,staffId:'X:two',pin:'456'}),/Principal/);
 await service('conversation-principal',{operation:'close',threadId:id},'principal');await assert.rejects(service('pin-submit',{operation:'conversation-reply',threadId:id,staffId:'X:two',pin:'456',notes:'After closure'}),/closed/);
 const session=await service('view-login',{password:'synthetic-curtain'});const view=await service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.ok(view.mission.conversations[id]);assert.equal(view.mission.records[Object.keys(f.data.cbse.mission.records).find(k=>f.data.cbse.mission.records[k].notes==='Counselling feedback')].conversationId,id);assert.ok(!JSON.stringify(view).includes('salt'));await assert.rejects(service('view-data'),/password/);
});

test('one faculty save is Principal-only and creates contacts, photo, roles, allocations and both standard PINs atomically',async()=>{
 const{service,data}=fixture();data.cbse.draft.classes.XII.sections.a.subjects={chemistry:{name:'Chemistry'}};
 const input={name:'Synthetic New Faculty',designation:'PGT',subjects:'English, Chemistry',classes:['X','XII'],email:'faculty@example.test',mobile:'9876543210',whatsapp:'9876543211',photoData:'data:image/jpeg;base64,/9j/2Q==',pin:'456',expectedFacultyRevision:0,expectedMissionRevision:0,assignments:[{classId:'X',sectionId:'a',subjectId:'english'},{classId:'XII',sectionId:'a',subjectId:'chemistry'}],roles:[{classId:'X',sectionId:'a',role:'classTeacher'},{classId:'XII',sectionId:'a',role:'other',label:'Examination coordinator'}]};
 await assert.rejects(service('save-faculty',input,'outsider'),/Principal/);const result=await service('save-faculty',input,'principal');const ids=Object.keys(data.cbse.staffAccess);assert.equal(ids.length,2);for(const id of ids){assert.ok(await verifyPIN('456',data.cbse.staffAccess[id]));assert.equal(data.cbse.mission.staffEmails[id].email,input.email);assert.equal(data.cbse.mission.staffContacts[id].mobile,input.mobile);assert.equal(data.cbse.mission.staffPhotos[id].data,input.photoData);}assert.equal(Object.values(data.cbse.mission.allocations).length,2);assert.equal(data.cbse.facultyDraft.classes.X.roles.a.classTeacher,result.staffId.split(':')[1]);
 const before=structuredClone(data.cbse);await assert.rejects(service('save-faculty',input,'principal'),/changed/);assert.deepEqual(data.cbse,before);
 const edit={...input,staffId:result.staffId,name:'Synthetic Renamed Faculty',pin:'999',expectedFacultyRevision:1,expectedMissionRevision:1,assignments:[input.assignments[1]],roles:[],email:'',photoData:''};await service('save-faculty',edit,'principal');assert.deepEqual(data.cbse.staffAccess,before.staffAccess);assert.equal(Object.keys(data.cbse.mission.allocations).length,1);assert.equal(data.cbse.facultyDraft.classes.X.roles.a.classTeacher,'');assert.ok(!data.cbse.mission.staffEmails[result.staffId]);assert.equal(data.cbse.facultyDraft.classes.XII.teachers[ids.find(id=>id.startsWith('XII:')).split(':')[1]].name,edit.name);
});

test('faculty save rejects conflicting roles/subjects, duplicates and malformed photos without partial writes',async()=>{
 const{service,data}=fixture();data.cbse.mission.allocations.x={classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'};const base={name:'Another Faculty',designation:'TGT',classes:['X'],subjects:'English',assignments:[{classId:'X',sectionId:'a',subjectId:'english'}],roles:[],pin:'456',expectedFacultyRevision:0,expectedMissionRevision:0};const before=structuredClone(data.cbse);await assert.rejects(service('save-faculty',base,'principal'),/already has a teacher/);assert.deepEqual(data.cbse,before);await assert.rejects(service('save-faculty',{...base,assignments:[],name:'Synthetic Teacher'},'principal'),/already exists/);await assert.rejects(service('save-faculty',{...base,assignments:[],photoData:'data:image/svg+xml;base64,PHN2Zz4='},'principal'),/photo/);assert.deepEqual(data.cbse,before);
});


test('adding a standard preserves an existing PIN and photo; role conflicts leave every record unchanged',async()=>{
 const{service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const access=structuredClone(data.cbse.staffAccess['X:one']);data.cbse.mission.staffPhotos={'X:one':{data:'data:image/jpeg;base64,/9j/2Q=='}};
 const input={staffId:'X:one',name:'Synthetic Teacher',designation:'TGT',subjects:'English',classes:['X','XII'],email:'',mobile:'',whatsapp:'',assignments:[],roles:[],expectedFacultyRevision:0,expectedMissionRevision:0};await service('save-faculty',input,'principal');assert.deepEqual(data.cbse.staffAccess['X:one'],access);const newId=Object.keys(data.cbse.staffAccess).find(id=>id.startsWith('XII:'));assert.ok(await verifyPIN('123',data.cbse.staffAccess[newId]));const list=await service('list',{},'principal');assert.equal(list.access[newId].pin,'123');assert.equal(data.cbse.mission.staffPhotos['X:one'].data,'data:image/jpeg;base64,/9j/2Q==');
 data.cbse.facultyDraft.classes.X.teachers.other={name:'Other Faculty',designation:'TGT',subjects:'',teachingSections:'',status:'active'};data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'other',coClassTeacher:''};const before=structuredClone(data.cbse);await assert.rejects(service('save-faculty',{...input,expectedFacultyRevision:1,expectedMissionRevision:1,roles:[{classId:'X',sectionId:'a',role:'classTeacher'}]},'principal'),/already belongs/);assert.deepEqual(data.cbse,before);
 const login=await service('view-login',{password:'synthetic-curtain'});const view=await service('view-data',{},'','ip',{viewerToken:login.viewerToken});assert.ok(view.mission.staffPhotos['X:one']);assert.ok(!JSON.stringify(view).includes('displayPIN'));await assert.rejects(service('view-data'),/password/);
});

test('unified support save creates a PIN atomically and edits preserve identity, history and PIN',async()=>{
 const {service,data}=fixture();data.cbse.mission.records={};
 data.cbse.mission.conversations={saved:{context:{kind:'general',teacherId:'X:one'},status:'open',rootRecordId:'old_record'}};
 const history=structuredClone(data.cbse.mission.conversations),faculty=structuredClone(data.cbse.facultyDraft);
 const input={memberType:'support',name:'Synthetic Co-opted PRT',kind:'prt',subjects:'Practice',status:'active',email:'support@example.test',mobile:'9876543210',whatsapp:'9876543211',photoData:'data:image/png;base64,AAAA',expectedFacultyRevision:0,expectedMissionRevision:0,pin:'029',assignments:[{classId:'X',sectionId:'a',subjectId:'english',purpose:'Writing practice'}]};
 const before=structuredClone(data.cbse);await assert.rejects(service('save-faculty',input,'outsider'),/Principal/);assert.deepEqual(data.cbse,before);
 const {staffId}=await service('save-faculty',input,'principal');assert.match(staffId,/^support:/);assert.ok(await verifyPIN('029',data.cbse.staffAccess[staffId]));
 assert.deepEqual(data.cbse.facultyDraft,faculty);assert.deepEqual(data.cbse.mission.conversations,history);assert.equal(data.cbse.mission.staffPhotos[staffId].data,input.photoData);
 const access=structuredClone(data.cbse.staffAccess),assignments=structuredClone(data.cbse.mission.supportAssignments);
 await service('save-faculty',{...input,staffId,name:'Updated Support Name',expectedMissionRevision:1},'principal');
 assert.deepEqual(data.cbse.staffAccess,access);assert.deepEqual(data.cbse.mission.supportAssignments,assignments);assert.equal(data.cbse.mission.staff[staffId.slice(8)].name,'Updated Support Name');
 const saved=structuredClone(data.cbse);await assert.rejects(service('save-faculty',{...input,staffId,expectedMissionRevision:1},'principal'),/changed/);assert.deepEqual(data.cbse,saved);
 await assert.rejects(service('save-faculty',{...input,staffId,expectedMissionRevision:2,assignments:[{...input.assignments[0],subjectId:'missing'}]},'principal'),/valid class/);assert.deepEqual(data.cbse,saved);
 await assert.rejects(service('save-faculty',{...input,staffId,expectedMissionRevision:2,email:'invalid'},'principal'),/email/);assert.deepEqual(data.cbse,saved);
});


test('separate AI and other support roles retain legacy identity, PIN, assignments and history',async()=>{
 const {service,data}=fixture();Object.assign(data.cbse.mission.records.restricted,{date:'2026-01-01',outcome:'',staffId:'',sectionKey:'',subjectId:''});
 const input={memberType:'support',name:'Synthetic AI Member',designation:'TGT-Maths',kind:'support',subjects:'Co-opted member',status:'active',email:'support@example.test',mobile:'9876543210',whatsapp:'9876543211',photoData:'data:image/png;base64,AAAA',expectedFacultyRevision:0,expectedMissionRevision:0,pin:'029',assignments:[{classId:'X',sectionId:'a',subjectId:'english',purpose:'Co-opted member for Class X section A'}]};
 const {staffId}=await service('save-faculty',input,'principal');
 const access=structuredClone(data.cbse.staffAccess),faculty=structuredClone(data.cbse.facultyDraft),records=structuredClone(data.cbse.mission.records),assignments=structuredClone(data.cbse.mission.supportAssignments);
 const {supportRoleLabel,supportTeam}=await import('../cbse-vc-model.js');
 assert.equal(supportRoleLabel('support'),'AI support');assert.equal(supportRoleLabel('other_support'),'Other support');
 await service('save-faculty',{...input,staffId,kind:'other_support',expectedMissionRevision:1},'principal');
 assert.deepEqual(data.cbse.staffAccess,access);assert.deepEqual(data.cbse.facultyDraft,faculty);assert.deepEqual(data.cbse.mission.records,records);
 assert.equal(data.cbse.mission.staff[staffId.slice(8)].designation,'TGT-Maths');
 for(const [id,a] of Object.entries(assignments))assert.deepEqual(data.cbse.mission.supportAssignments[id],{...a,role:'other_support'});
 const team=supportTeam(data.cbse.mission,data.cbse.facultyDraft,'X','a');assert.ok(team.some(p=>p.id===staffId&&p.supportRole==='other_support'));assert.equal(supportTeam(data.cbse.mission,data.cbse.facultyDraft,'X','b').some(p=>p.id===staffId),false);
 const list=await service('list',{},'principal');assert.ok(list.access[staffId].pinSet);assert.ok(await verifyPIN('029',data.cbse.staffAccess[staffId]));
 const saved=structuredClone(data.cbse);await assert.rejects(service('save-faculty',{...input,kind:'other_support',expectedMissionRevision:2},'principal'),/already exists/);assert.deepEqual(data.cbse,saved);
});

test('information broadcasts retain participant PIN protection and expose purpose without credentials',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const payload={operation:'start',context:{kind:'all',studentKeys:[]},notes:'Staff information',recipientGroups:['all','team_x'],mentionIds:['X:one'],deliveryMode:'information'};
 await assert.rejects(f.service('conversation-principal',payload,'outsider'),/Principal/);
 const {threadId}=await f.service('conversation-principal',payload,'principal'),t=f.data.cbse.mission.conversations[threadId];assert.deepEqual(t.requests,{});assert.deepEqual(t.participantIds,['X:one']);
 await assert.rejects(f.service('pin-submit',{operation:'conversation-reply',threadId,staffId:'X:one',pin:'000',notes:'Unauthenticated'}),/does not match/);
 await f.service('pin-submit',{operation:'conversation-reply',threadId,staffId:'X:one',pin:'123',notes:'Acknowledged',deliveryMode:'information'});
 const session=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','ip',{viewerToken:session.viewerToken});const message=Object.values(view.mission.records).find(r=>r.notes==='Staff information');assert.equal(message.deliveryMode,'information');assert.deepEqual(message.recipientGroups,['all','team_x']);assert.ok(!JSON.stringify(view).includes('displayPIN'));
});

test('Principal comment deletion excludes the original and private audit from staff viewing',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const {threadId}=await f.service('conversation-principal',{operation:'start',context:{kind:'general',teacherId:'X:one',studentKeys:[]},notes:'PRIVATE_DELETED_ORIGINAL'},'principal');const root=f.data.cbse.mission.conversations[threadId].rootRecordId;
 await assert.rejects(f.service('conversation-principal',{operation:'delete_comment',threadId,recordId:root},'outsider'),/Principal/);
 await assert.rejects(f.service('pin-submit',{operation:'conversation-delete_comment',threadId,recordId:root,staffId:'X:one',pin:'123'}),/Principal/);
 await f.service('conversation-principal',{operation:'delete_comment',threadId,recordId:root},'principal');assert.equal(Object.values(f.data.cbse.mission.conversationAudit)[0].record.notes,'PRIVATE_DELETED_ORIGINAL');
 const session=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.ok(!JSON.stringify(view).includes('PRIVATE_DELETED_ORIGINAL'));assert.equal(view.mission.conversationAudit,undefined);assert.ok(view.mission.records[root].deletedAt);
});

test('Principal edits keep prior text in a private audit, not staff responses',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const {threadId}=await f.service('conversation-principal',{operation:'start',context:{kind:'general',teacherId:'X:one',studentKeys:[]},notes:'PRIVATE_OLD_VERSION'},'principal');const root=f.data.cbse.mission.conversations[threadId].rootRecordId;
 await assert.rejects(f.service('pin-submit',{operation:'conversation-edit_comment',threadId,recordId:root,notes:'Forged edit',staffId:'X:one',pin:'123'}),/Principal/);
 await f.service('conversation-principal',{operation:'edit_comment',threadId,recordId:root,notes:'Corrected message'},'principal');assert.equal(Object.values(f.data.cbse.mission.conversationAudit)[0].record.notes,'PRIVATE_OLD_VERSION');const session=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.ok(!JSON.stringify(view).includes('PRIVATE_OLD_VERSION'));assert.equal(view.mission.records[root].notes,'Corrected message');assert.ok(view.mission.records[root].editedAt);
});

test('official effort summaries require Principal access and previous summaries stay private',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const {threadId}=await f.service('conversation-principal',{operation:'start',context:{kind:'general',teacherId:'X:one',studentKeys:[]},notes:'Exercise review'},'principal');const effort={date:'2026-11-02',topic:'Practice',actionTaken:'Checked work',outcome:'PRIVATE_PREVIOUS_OUTCOME'};
 await assert.rejects(f.service('conversation-principal',{operation:'save_effort',threadId,effort},'outsider'),/Principal/);await assert.rejects(f.service('pin-submit',{operation:'conversation-save_effort',threadId,effort,staffId:'X:one',pin:'123'}),/Principal/);
 await f.service('conversation-principal',{operation:'save_effort',threadId,effort},'principal');await f.service('conversation-principal',{operation:'save_effort',threadId,effort:{...effort,outcome:'Completed'},closeAfterSave:true},'principal');assert.equal(f.data.cbse.mission.conversations[threadId].status,'closed');assert.ok(Object.values(f.data.cbse.mission.conversationAudit).some(a=>a.previousEffort?.outcome==='PRIVATE_PREVIOUS_OUTCOME'));
 const session=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.equal(view.mission.conversations[threadId].effort.outcome,'Completed');assert.ok(!JSON.stringify(view).includes('PRIVATE_PREVIOUS_OUTCOME'));assert.equal(view.mission.conversationAudit,undefined);
});

test('contact updates require the selected contributor PIN and keep old values out of staff responses',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');data.cbse.mission.students['X:a:one']={gender:'unknown',guardian:'Parent',phones:'Father: 1234567890',location:'PRIVATE_PREVIOUS_ADDRESS',revision:0};
 const payload={operation:'update-contact',studentKey:'X:a:one',staffId:'X:one',pin:'000',expectedRevision:0,contact:{location:'Corrected address',numbers:{one:{label:'Father',phone:'9876543210'}},mapLocation:'27.1,93.7'}};
 await assert.rejects(service('pin-submit',payload),/PIN does not match/);assert.equal(data.cbse.mission.students['X:a:one'].location,'PRIVATE_PREVIOUS_ADDRESS');
 const result=await service('pin-submit',{...payload,pin:'123',updatedByName:'Spoofed name'});assert.equal(result.ok,true);assert.equal(result.revision,1);assert.equal(result.contact.updatedByName,'Synthetic Teacher');assert.equal(result.contact.location,'Corrected address');const audit=Object.values(data.cbse.mission.contactAudit)[0];assert.equal(audit.previous.location,'PRIVATE_PREVIOUS_ADDRESS');assert.equal(audit.changedBy,'X:one');assert.equal(audit.changedByName,'Synthetic Teacher');
 const saved=structuredClone(data.cbse.mission);await assert.rejects(service('pin-submit',{...payload,pin:'123'}),/changed/);assert.deepEqual(data.cbse.mission,saved);
 const session=await service('view-login',{password:'synthetic-curtain'}),view=await service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.equal(view.mission.contactAudit,undefined);assert.ok(!JSON.stringify(view).includes('PRIVATE_PREVIOUS_ADDRESS'));assert.equal(view.mission.students['X:a:one'].location,'Corrected address');
});

test('MCQ bank is protected, shared across teachers, PIN verified, and answer keys never enter browsing responses',async()=>{
 const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.two={name:'Other Teacher',designation:'TGT',subjects:'English',teachingSections:'B',status:'active'};await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'X:two',pin:'456'},'principal');
 await assert.rejects(f.service('mcq-read'),/password/);await assert.rejects(f.service('mcq-read',{},'outsider'),/Principal/);const questions=Array.from({length:10},(_,i)=>({stem:'Synthetic MCQ '+i,options:['One','Two','Three','Four'],answer:'B',image:''})),input={operation:'mcq-contribute',requestId:'service_deposit',staffId:'X:one',pin:'000',subjectId:'english',topic:'Mixed',verified:true,questions};await assert.rejects(f.service('pin-submit',input),/PIN does not match/);assert.equal(f.data.cbse.mcq,undefined);const contribution=await f.service('pin-submit',{...input,pin:'123'});assert.equal(contribution.questionIds.length,10);
 const session=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('mcq-read',{},'','ip',{viewerToken:session.viewerToken});assert.equal(view.questions.length,10);assert.equal(view.questions[0].answer,undefined);const paper=await f.service('pin-submit',{operation:'mcq-paper',requestId:'service_shared_paper',staffId:'X:two',pin:'456',questionIds:contribution.questionIds});assert.ok(paper.paperId);const publicPaper=await f.service('mcq-read',{paperId:paper.paperId},'principal');assert.equal(publicPaper.paper.questions[0].answer,undefined);
 const evaluated=await f.service('pin-submit',{operation:'mcq-evaluate',paperId:paper.paperId,studentKey:'X:a:one',responses:Array(10).fill('B'),reviewed:true,staffId:'X:two',pin:'456'});assert.equal(evaluated.score,10);assert.equal(f.data.cbse.mission.marks[evaluated.evaluationId].maximum,10);await assert.rejects(f.service('pin-submit',{operation:'mcq-evaluate',paperId:paper.paperId,studentKey:'X:a:one',responses:Array(10).fill('A'),reviewed:true,correction:true,staffId:'X:two',pin:'456'}),/Principal/);
 const browsing=await f.service('view-data',{},'','ip',{viewerToken:session.viewerToken});assert.equal(browsing.mission.mcq,undefined);assert.ok(!JSON.stringify(browsing).includes('"answer":"B"'));assert.equal(f.data.cbse.mcq.evaluations[evaluated.evaluationId].evaluatorName,'Other Teacher');
});

test('MCQ service rejects a valid PIN teacher from the wrong class before changing the bank',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const input={operation:'mcq-contribute',classId:'XII',requestId:'wrong_class_save',staffId:'X:one',pin:'123',subjectId:'chemistry',topic:'Mixed',verified:true,questions:Array.from({length:10},()=>({stem:'Prepared question',options:['a','b','c','d'],answer:'A'}))};await assert.rejects(f.service('pin-submit',input),/selected Class XII/);assert.equal(f.data.cbse.mcq,undefined);});

test('Principal contributes, prepares and evaluates under authenticated identity; impersonation and outsider tokens fail',async()=>{const f=fixture(),input={operation:'mcq-contribute',requestId:'principal_deposit',classId:'X',subjectId:'english',topic:'Mixed',verified:true,staffId:'X:spoofed',questions:Array.from({length:10},()=>({stem:'Principal prepared question',options:['one','two','three','four'],answer:'B'}))};await assert.rejects(f.service('mcq-principal',input,'outsider'),/Principal/);await assert.rejects(f.service('mcq-principal',input,''));await assert.rejects(f.service('mcq-principal',{...input,operation:'set-pin'},'principal'),/Unknown Principal MCQ operation/);assert.equal(f.data.cbse.mcq,undefined);const saved=await f.service('mcq-principal',input,'principal');assert.equal(f.data.cbse.mcq.questions[saved.questionIds[0]].contributorId,'principal');assert.equal(f.data.cbse.mcq.questions[saved.questionIds[0]].contributorName,'Principal');assert.equal(f.data.cbse.staffAccess,undefined);const made=await f.service('mcq-principal',{operation:'mcq-paper',requestId:'principal_paper',questionIds:saved.questionIds},'principal');assert.equal(f.data.cbse.mcq.papers[made.paperId].createdBy,'principal');const evaluation={operation:'mcq-evaluate',paperId:made.paperId,studentKey:'X:a:one',responses:Array(10).fill('B'),reviewed:true};const scored=await f.service('mcq-principal',evaluation,'principal');assert.equal(scored.score,10);assert.equal(f.data.cbse.mcq.evaluations[scored.evaluationId].evaluatorId,'principal');await f.service('mcq-principal',{...evaluation,correction:true,responses:Array(10).fill('A')},'principal');assert.equal(Object.values(f.data.cbse.mcq.audit)[0].principalUid,'principal-uid');await assert.rejects(f.service('pin-submit',{...input,staffId:'principal',pin:'123'}),/correct PIN/);});
test('MCQ paper creation retries a cold Firebase transaction cache and never overwrites the bank',async()=>{const f=fixture();const saved=await f.service('mcq-principal',{operation:'mcq-contribute',requestId:'cold_deposit',subjectId:'english',topic:'Mixed',verified:true,questions:Array.from({length:10},(_,i)=>({stem:'Question '+i,options:['one','two','three','four'],answer:'B'}))},'principal');const base=f.db.ref;let attempts=0;const db={ref:path=>{const ref=base(path);if(path!=='cbse/mcq')return ref;return {...ref,transaction:async fn=>{attempts++;const initial=fn(null);assert.equal(initial,null);return ref.transaction(fn);}};}};const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});const result=await service('mcq-principal',{operation:'mcq-paper',requestId:'cold_paper_request',questionIds:saved.questionIds},'principal');assert.equal(attempts,1);assert.equal(result.ok,true);assert.deepEqual(f.data.cbse.mcq.papers[result.paperId].questionIds,saved.questionIds);assert.equal(Object.keys(f.data.cbse.mcq.questions).length,10);const before=structuredClone(f.data.cbse.mcq);await assert.rejects(service('mcq-principal',{operation:'mcq-paper',requestId:'genuinely_missing',questionIds:[...saved.questionIds.slice(1),'M10-999999']},'principal'),/no longer exist/);assert.deepEqual(f.data.cbse.mcq,before);});
test('single question text/images and short codes use the existing Principal and staff PIN authorisation',async()=>{const f=fixture();f.data.cbse.draft.classes.X.sections.a.subjects.hindi={name:'Hindi',code:'002'};f.data.cbse.draft.classes.X.sections.a.students.one.subjects.hindi=true;const input={operation:'mcq-contribute',single:true,verified:true,requestId:'single_principal_image',subjectId:'hindi',topic:'Grammar',questions:[{verbatim:true,stem:'One ready question',images:['data:image/jpeg;base64,AAAA','data:image/jpeg;base64,AAAA'],answer:'C'}]};await assert.rejects(f.service('mcq-principal',input,'outsider'),/Principal/);const saved=await f.service('mcq-principal',input,'principal');assert.deepEqual(saved.questionIds,['QH001']);assert.equal(f.data.cbse.mcq.questions.QH001.images.length,2);await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const staffInput={...input,requestId:'single_staff_text',subjectId:'english',staffId:'X:one',pin:'000',questions:[{verbatim:true,stem:'Prepared text and all options',images:[],answer:'A'}]};await assert.rejects(f.service('pin-submit',staffInput),/PIN does not match/);assert.equal(Object.keys(f.data.cbse.mcq.questions).length,1);const second=await f.service('pin-submit',{...staffInput,pin:'123'});assert.deepEqual(second.questionIds,['QE001']);const paper=await f.service('mcq-principal',{operation:'mcq-paper',requestId:'single_short_paper',questionIds:['QH001']},'principal');assert.equal(paper.paperId,'QPH001');const view=await f.service('mcq-read',{paperId:'qph001'},'principal');assert.equal(view.paper.questions[0].answer,undefined);assert.equal(view.paper.questions[0].images.length,2);const score=await f.service('mcq-principal',{operation:'mcq-evaluate',paperId:'QPH001',studentKey:'X:a:one',responses:['C'],reviewed:true},'principal');assert.equal(score.score,1);assert.equal(score.attendance.paperId,'QPH001');assert.equal(score.attendance.evaluatedByName,'Principal');assert.equal(f.data.cbse.mission.marks.QPH001_X_a_one.maximum,1);});
test('bulk MCQ CSV import requires the contributor PIN or Principal token and saves atomically',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const text='Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,"Ready question\nA) One B) Two C) Three D) Four",B\nEnglish,Poetry,"Another question\nA) One B) Two C) Three D) Four",C',input={operation:'mcq-import-csv',subjectId:'english',requestId:'service_csv_import',verified:true,csvText:text,staffId:'X:one',pin:'000'};await assert.rejects(f.service('pin-submit',input),/PIN does not match/);assert.equal(f.data.cbse.mcq,undefined);await assert.rejects(f.service('mcq-principal',input,'outsider'),/Principal/);const result=await f.service('pin-submit',{...input,pin:'123'});assert.equal(result.addedCount,2);assert.deepEqual(result.questionIds,['QE001','QE002']);assert.equal(f.data.cbse.mcq.questions.QE001.contributorId,'X:one');const before=structuredClone(f.data.cbse.mcq);await assert.rejects(f.service('mcq-principal',{...input,requestId:'csv_invalid_row',csvText:text.replace(/,C$/,',Z')},'principal'),/row 3.*correct answer/);assert.deepEqual(f.data.cbse.mcq,before);const repeated=await f.service('pin-submit',{...input,pin:'123'});assert.equal(repeated.addedCount,2);assert.equal(Object.keys(f.data.cbse.mcq.questions).length,2);const another=await f.service('mcq-principal',{...input,requestId:'principal_csv_repeat'},'principal');assert.equal(another.addedCount,0);assert.equal(another.skippedCount,2);});
test('any active PIN member can correct or delete another contributor question, including outside that class',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.XII.teachers.other={name:'Other-class teacher',designation:'PGT',subjects:'History',status:'active'};await f.service('set-pin',{staffId:'XII:other',pin:'456'},'principal');const made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Mixed',single:true,verified:true,requestId:'manage_original',questions:[{verbatim:true,stem:'Question A) 1 B) 2 C) 3 D) 4',answer:'A'}]},'principal'),questionId=made.questionIds[0],input={operation:'mcq-question-edit',staffId:'XII:other',pin:'000',questionId,expectedRevision:0,requestId:'other_teacher_edit',topic:'Corrected',question:{verbatim:true,stem:'Corrected A) 1 B) 2 C) 3 D) 4',answer:'D'}};await assert.rejects(f.service('pin-submit',input),/PIN does not match/);await assert.rejects(f.service('mcq-question-edit',input),/verify their PIN/);await f.service('pin-submit',{...input,pin:'456'});assert.equal(f.data.cbse.mcq.questions[questionId].updatedBy,'XII:other');assert.equal(f.data.cbse.mcq.questions[questionId].answer,'D');await assert.rejects(f.service('pin-submit',{...input,pin:'456',requestId:'stale_teacher_edit'}),/Another person/);await f.service('pin-submit',{...input,pin:'456',operation:'mcq-question-delete',expectedRevision:1,requestId:'other_teacher_delete'});assert.equal(f.data.cbse.mcq.questions[questionId].deleted,true);assert.equal(f.data.cbse.mcq.questionAudit[questionId]['2'].changedBy,'XII:other');await f.service('disable',{staffId:'XII:other'},'principal');await assert.rejects(f.service('pin-submit',{...input,pin:'456'}),/correct PIN/);});
test('team News posts and comments require own enabled PIN or Principal identity; reads/photo require staff-view access',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const input={operation:'news-create',staffId:'X:one',pin:'000',requestId:'service_news_post',text:'Team contribution',photo:'data:image/jpeg;base64,YWJj',authorName:'Spoofed'};await assert.rejects(f.service('pin-submit',input),/PIN does not match/);await assert.rejects(f.service('news-create',input),/own name and PIN/);await assert.rejects(f.service('news-principal',input,'outsider'),/Principal/);await assert.rejects(f.service('news-read',{}),/staff viewing password/);const post=await f.service('pin-submit',{...input,pin:'123'});assert.equal(f.data.cbse.teamNews.posts[post.newsId].authorName,'Synthetic Teacher');const view=await f.service('news-read',{},'principal');assert.equal(view.posts.length,1);assert.ok(!JSON.stringify(view).includes('base64'));const session=await f.service('remember-view',{},'principal');assert.equal((await f.service('news-read',{photoId:post.newsId},'','ip',{viewerToken:session.viewerToken})).photo,input.photo);await assert.rejects(f.service('news-read',{photoId:'../../staffAccess'},'principal'),/News photo/);const reply=await f.service('news-principal',{operation:'news-comment',newsId:post.newsId,requestId:'principal_news_comment',text:'Well done.'},'principal');assert.equal(reply.newsId,post.newsId);assert.equal((await f.service('news-read',{newsId:post.newsId},'principal')).comments[0].authorName,'Principal');await assert.rejects(f.service('pin-submit',{...input,pin:'123',requestId:'too_long_news',text:'word '.repeat(101)}),/100 words/);const retry=await f.service('pin-submit',{...input,pin:'123'});assert.equal(retry.newsId,post.newsId);await f.service('disable',{staffId:'X:one'},'principal');await assert.rejects(f.service('pin-submit',{...input,pin:'123'}),/correct PIN/);assert.equal(Object.keys(f.data.cbse.teamNews.posts).length,1);});

test('QP service validates and saves section scope and A4 settings, and rejects another section during evaluation',async()=>{const f=fixture(),made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Mixed',single:true,verified:true,requestId:'scope_source_question',questions:[{verbatim:true,stem:'Question A) 1 B) 2 C) 3 D) 4',answer:'A'}]},'principal');const input={operation:'mcq-paper',questionIds:made.questionIds,requestId:'scoped_layout_paper',targetSections:['a'],pageSettings:{columns:2,fontSize:10,target:2}},r=await f.service('mcq-principal',input,'principal');assert.deepEqual(f.data.cbse.mcq.papers[r.paperId].targetSectionNames,['A']);assert.equal(f.data.cbse.mcq.papers[r.paperId].pageSettings.columns,2);await assert.rejects(f.service('mcq-principal',{...input,requestId:'invalid_section_paper',targetSections:['missing']},'principal'),/section/);await assert.rejects(f.service('mcq-principal',{operation:'mcq-evaluate',paperId:r.paperId,studentKey:'X:b:two',responses:['A'],reviewed:true},'principal'),/another section/);});

test('ready QPs filter by subject; PIN deletion hides the library entry while preserving QR snapshots and evaluations',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const saved=await f.service('mcq-principal',{operation:'mcq-contribute',single:true,verified:true,requestId:'ready_delete_question',subjectId:'english',topic:'Grammar',questions:[{verbatim:true,stem:'Question A) 1 B) 2 C) 3 D) 4',answer:'B'}]},'principal');
 const paper=await f.service('mcq-principal',{operation:'mcq-paper',requestId:'ready_delete_paper',questionIds:saved.questionIds},'principal');
 await f.service('mcq-principal',{operation:'mcq-evaluate',paperId:paper.paperId,studentKey:'X:a:one',responses:['B'],reviewed:true},'principal');
 const before=structuredClone(f.data.cbse),input={operation:'mcq-paper-delete',staffId:'X:one',pin:'000',paperId:paper.paperId,expectedRevision:0,requestId:'ready_delete_request'};
 await assert.rejects(f.service('pin-submit',input),/PIN does not match/);assert.deepEqual(f.data.cbse.mcq,before.mcq);assert.deepEqual(f.data.cbse.mission,before.mission);
 await assert.rejects(f.service('mcq-paper-delete',input),/verify their PIN/);
 await assert.rejects(f.service('mcq-principal',input,'outsider'),/Principal/);
 assert.equal((await f.service('mcq-read',{papersOnly:true,paperSubjectId:'english'},'principal')).paperTotal,1);
 assert.equal((await f.service('mcq-read',{papersOnly:true,paperSubjectId:'other'},'principal')).paperTotal,0);
 await assert.rejects(f.service('pin-submit',{...input,pin:'123',expectedRevision:9}),/changed/);
 await f.service('pin-submit',{...input,pin:'123'});
 assert.equal((await f.service('mcq-read',{papersOnly:true},'principal')).paperTotal,0);
 const archived=await f.service('mcq-read',{paperId:paper.paperId},'principal');assert.equal(archived.paper.deleted,true);assert.equal(archived.paper.questions[0].answer,undefined);
 assert.deepEqual(f.data.cbse.mcq.papers[paper.paperId].questions,before.mcq.papers[paper.paperId].questions);
 assert.deepEqual(f.data.cbse.mcq.evaluations,before.mcq.evaluations);assert.deepEqual(f.data.cbse.mission.marks,before.mission.marks);
 assert.equal(f.data.cbse.mcq.paperAudit[paper.paperId]['1'].changedBy,'X:one');
 const revision=f.data.cbse.mcq.revision;await f.service('pin-submit',{...input,pin:'123'});assert.equal(f.data.cbse.mcq.revision,revision);
 await assert.rejects(f.service('pin-submit',{...input,pin:'123',requestId:'repeat_another_request'}),/already removed/);
});

test('saved MCQ scores remain in practice views and do not replace the latest monthly academic mark',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const made=await f.service('mcq-principal',{operation:'mcq-contribute',single:true,verified:true,subjectId:'english',requestId:'progress_source_question',topic:'Mixed',questions:[{verbatim:true,stem:'Question A) 1 B) 2 C) 3 D) 4',answer:'B'}]},'principal');
 const paper=await f.service('mcq-principal',{operation:'mcq-paper',subjectId:'english',requestId:'progress_source_paper',questionIds:made.questionIds},'principal');
 const result=await f.service('pin-submit',{operation:'mcq-evaluate',classId:'X',subjectId:'english',paperId:paper.paperId,studentKey:'X:a:one',responses:['B'],reviewed:true,staffId:'X:one',pin:'123',method:'photo-assisted'});
 const {studentIndex,studentProgress,staffProfileView}=await import('../cbse-mission-model.js'),{latestAcademicSnapshot}=await import('../cbse-academic-model.js'),{mcqPaperUsage,studentMCQParticipation}=await import('../cbse-mcq-participation.js');
 const {draft,mission,facultyDraft}=f.data.cbse,key='X:a:one',p=studentIndex(draft)[key];assert.equal(result.score,1);
 mission.exams.monthly={name:'September monthly test',classId:'X',type:'monthly',date:'2026-09'};
 mission.marks.monthly={studentKey:key,subjectId:'english',examId:'monthly',maximum:40,score:27,absent:false};
 assert.equal(studentProgress(key,mission,draft).subjects[0].latest.score,27);
 assert.equal(staffProfileView('X:one',key,mission,draft,facultyDraft).progress.subjects[0].latest.score,27);
 assert.equal(latestAcademicSnapshot(p,mission).subjects[0].mark.score,27);
 assert.equal(mcqPaperUsage(mission,draft,paper.paperId)[0].students[0].score,1);
 assert.equal(studentMCQParticipation(mission,key)[0].score,1);
});
test('Principal credits the chosen teacher on bulk and single contributions, without delegation of authentication',async()=>{
 const {service,data}=fixture(),common={classId:'X',subjectId:'english',verified:true,creditContributorId:'X:one',creditContributorName:'Untrusted name'};
 const bulk={...common,operation:'mcq-import-csv',csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,A complete question,A',requestId:'credited_csv_request'};
 await assert.rejects(service('mcq-principal',bulk,'outsider'),/Principal/);
 await service('mcq-principal',bulk,'principal');
 let q=Object.values(data.cbse.mcq.questions)[0];assert.equal(q.contributorName,'Synthetic Teacher');assert.equal(q.contributorId,'X:one');assert.equal(q.uploadedBy,'principal');
 const single={...common,operation:'mcq-contribute',single:true,topic:'Grammar',questions:[{verbatim:true,stem:'Second question',images:[],answer:'B'}],requestId:'credited_single_request'};
 const added=await service('mcq-principal',single,'principal');assert.equal(data.cbse.mcq.questions[added.questionIds[0]].contributorName,'Synthetic Teacher');
 await assert.rejects(service('mcq-principal',{...single,creditContributorId:'principal'},'principal'),/already saved/);
 const own=await service('mcq-principal',{...single,creditContributorId:'principal',requestId:'own_single_request'},'principal');assert.equal(data.cbse.mcq.questions[own.questionIds[0]].contributorName,'Principal');
 await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');
 await assert.rejects(service('pin-submit',{...single,operation:'mcq-contribute',staffId:'X:one',pin:'654321',requestId:'spoofed_credit_request'},'','credit-ip'),/Only the Principal/);
 const publicBank=await service('mcq-read',{classId:'X',subjectId:'english'},'principal');assert.ok(!JSON.stringify(publicBank).includes('uploadedBy'));assert.equal(publicBank.questions.find(q=>q.id===added.questionIds[0]).contributorName,'Synthetic Teacher');
});
test('Principal previews, recredits and archives only the reviewed contribution selection',async()=>{
 const {service,data}=fixture(),base={classId:'X',subjectId:'english'};
 const upload=await service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,First question,A\nEnglish,Grammar,Second question,B',requestId:'manage_upload_request'},'principal');
 const made=await service('mcq-principal',{...base,operation:'mcq-paper',questionIds:upload.questionIds,requestId:'manage_paper_request'},'principal');
 const filters={...base,contributorId:'principal',contributionDate:'1970-01-01'},review=await service('mcq-principal',{...filters,operation:'mcq-manage-preview'},'principal');assert.equal(review.questions.length,2);
 const change={...filters,operation:'mcq-contribution-credit',creditContributorId:'X:one',expectedRevision:review.revision,questionIds:review.questions.map(q=>q.id),requestId:'manage_credit_request'};
 await assert.rejects(service('mcq-principal',change,'outsider'),/Principal/);
 await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');await assert.rejects(service('pin-submit',{...change,staffId:'X:one',pin:'654321'},'','manage-ip'),/Principal access/);
 await assert.rejects(service('mcq-principal',{...change,questionIds:[upload.questionIds[0]]},'principal'),/selection changed/);
 const changed=await service('mcq-principal',change,'principal');assert.equal(changed.changedCount,2);assert.equal(data.cbse.mcq.questions[upload.questionIds[0]].contributorName,'Synthetic Teacher');assert.equal(data.cbse.mcq.questions[upload.questionIds[0]].uploadedBy,'principal');
 assert.equal((await service('mcq-principal',change,'principal')).changedCount,2);assert.equal(data.cbse.mcq.papers[made.paperId].questions[0].contributorName,'Principal');
 await assert.rejects(service('mcq-principal',{...change,requestId:'stale_manage_request'},'principal'),/bank changed/);
 const deletionFilters={...base,contributorId:'X:one',contributionDate:'1970-01-01'},remove=await service('mcq-principal',{...deletionFilters,operation:'mcq-manage-preview'},'principal');
 const deletion={...deletionFilters,operation:'mcq-contribution-delete',expectedRevision:remove.revision,questionIds:remove.questions.map(q=>q.id),requestId:'manage_delete_request'};
 await service('mcq-principal',deletion,'principal');assert.equal((await service('mcq-read',base,'principal')).total,0);assert.equal(data.cbse.mcq.questions[upload.questionIds[0]].deleted,true);assert.equal(data.cbse.mcq.papers[made.paperId].questions.length,2);assert.equal(data.cbse.mcq.questionCodeCounters.E,2);
 assert.equal((await service('mcq-principal',deletion,'principal')).changedCount,2);
});
test('upload history separates same-day uploads and groups CSV topics for safe selection',async()=>{
 const {service,data}=fixture(),base={classId:'X',subjectId:'english'},upload=async(id,rows)=>service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\n'+rows,requestId:id},'principal');
 const first=await upload('history_first_upload','English,Grammar,First history question,A\nEnglish,Poetry,Second history question,B'),second=await upload('history_second_upload','English,Grammar,Third history question,C');
 const history=await service('mcq-principal',{...base,operation:'mcq-contribution-history'},'principal');assert.equal(history.ok,true,'history must satisfy submitMCQ response confirmation');assert.equal(history.uploads.length,2);const entry=history.uploads.find(row=>row.id==='request:history_first_upload');assert.equal(entry.activeCount,2);assert.deepEqual(entry.topics,['Grammar','Poetry']);assert.equal(entry.uploadedByName,'Principal');assert.ok(!JSON.stringify(history).includes('First history question'));await assert.rejects(service('mcq-principal',{...base,operation:'mcq-contribution-history'},'outsider'),/Principal/);
 const scoped={...base,historyId:entry.id},review=await service('mcq-principal',{...scoped,operation:'mcq-manage-preview'},'principal');assert.equal(review.ok,true,'preview must satisfy submitMCQ response confirmation');assert.deepEqual(review.questions.map(q=>q.id),first.questionIds);
 await assert.rejects(service('mcq-principal',{...scoped,subjectId:'science',operation:'mcq-manage-preview'},'principal'),/not in the selected class and subject/);
 await service('mcq-principal',{...scoped,operation:'mcq-contribution-credit',creditContributorId:'X:one',questionIds:first.questionIds,expectedRevision:review.revision,requestId:'history_credit_request'},'principal');assert.equal(data.cbse.mcq.questions[second.questionIds[0]].contributorId,'principal');
 const recheck=await service('mcq-principal',{...scoped,operation:'mcq-manage-preview'},'principal');await service('mcq-principal',{...scoped,operation:'mcq-contribution-delete',questionIds:first.questionIds,expectedRevision:recheck.revision,requestId:'history_delete_request'},'principal');const after=await service('mcq-principal',{...base,operation:'mcq-contribution-history'},'principal');const deleted=after.uploads.find(row=>row.id===entry.id);assert.equal(deleted.activeCount,0);assert.equal(deleted.deletedCount,2);assert.equal(data.cbse.mcq.questions[second.questionIds[0]].deleted,undefined);
});

test('130-question batch deletion and contributor correction retry a cold Firebase transaction',async()=>{
 const {service,data}=fixture({coldMCQ:true}),base={classId:'X',subjectId:'english'},rows=Array.from({length:130},(_,i)=>'English,Grammar,Cold-cache question '+i+',A').join('\n');
 const uploaded=await service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\n'+rows,requestId:'cold_bulk_upload'},'principal');assert.equal(uploaded.addedCount,130);
 const historyId='request:cold_bulk_upload',preview=await service('mcq-principal',{...base,historyId,operation:'mcq-manage-preview'},'principal');
 await service('mcq-principal',{...base,historyId,operation:'mcq-contribution-credit',creditContributorId:'X:one',expectedRevision:preview.revision,questionIds:uploaded.questionIds,requestId:'cold_credit_request'},'principal');assert.equal(data.cbse.mcq.questions[uploaded.questionIds[0]].contributorId,'X:one');
 const paper=await service('mcq-principal',{...base,operation:'mcq-paper',questionIds:[uploaded.questionIds[0]],requestId:'cold_paper_request'},'principal');
 const fresh=await service('mcq-principal',{...base,historyId,operation:'mcq-manage-preview'},'principal'),deleted=await service('mcq-principal',{...base,historyId,operation:'mcq-contribution-delete',expectedRevision:fresh.revision,questionIds:uploaded.questionIds,requestId:'cold_delete_request'},'principal');assert.equal(deleted.ok,true);assert.equal(deleted.changedCount,130);assert.equal((await service('mcq-read',base,'principal')).total,0);assert.equal(data.cbse.mcq.papers[paper.paperId].questions.length,1);assert.equal(data.cbse.mcq.questionCodeCounters.E,130);
 const history=await service('mcq-principal',{...base,operation:'mcq-contribution-history'},'principal');assert.equal(history.uploads[0].activeCount,0);assert.equal(history.uploads[0].deletedCount,130);
});
test('Principal all-subject cleanup confirms totals, retries cold cache, protects score dependencies and resets safely',async()=>{
 const {service,data}=fixture({coldMCQ:true});data.cbse.draft.classes.X.sections.a.subjects.hindi={name:'Hindi'};
 for(const subjectId of ['english','hindi'])await service('mcq-principal',{classId:'X',subjectId,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\n,Mixed,Question '+subjectId+',A',requestId:'reset_seed_'+subjectId},'principal');
 const preview=await service('mcq-principal',{operation:'mcq-clear-banks-preview'},'principal');assert.equal(preview.ok,true);assert.equal(preview.total,2);assert.equal(preview.subjects.length,2);
 await assert.rejects(service('mcq-principal',{operation:'mcq-clear-banks-preview'},'outsider'),/Principal/);
 const result=await service('mcq-principal',{operation:'mcq-clear-banks',confirmation:'CLEAR ALL',restartIds:true,expectedRevision:preview.revision,requestId:'clear_all_subjects'},'principal');assert.equal(result.ok,true);assert.equal(result.changedCount,2);assert.equal(result.idsRestarted,true);assert.equal((await service('mcq-read',{},'principal')).total,0);assert.equal((await service('mcq-read',{classId:'XII'},'principal')).total,0);
});
test('complete MCQ reset clears saved QPs and linked scores atomically under Principal UID authorization',async()=>{
 const {service,data}=fixture();const base={classId:'X',subjectId:'english'};
 const upload=await service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Mixed,Full reset question,A',requestId:'full_reset_seed'},'principal');const paper=await service('mcq-principal',{...base,operation:'mcq-paper',questionIds:upload.questionIds,requestId:'full_reset_paper'},'principal');await service('mcq-principal',{...base,operation:'mcq-evaluate',paperId:paper.paperId,studentKey:'X:a:one',responses:['A'],reviewed:true},'principal');
 data.cbse.mission.exams.manual={name:'Manual assessment'};data.cbse.mission.marks.manual={score:20,examId:'manual'};
 const preview=await service('mcq-principal',{operation:'mcq-reset-all-preview'},'principal');assert.equal(preview.ok,true);assert.equal(preview.paperCount,1);assert.equal(preview.scoreCount,1);const input={operation:'mcq-reset-all',confirmation:'RESET ALL MCQ',expectedRevision:preview.revision,expectedMissionRevision:preview.missionRevision,requestId:'full_reset_service'};await assert.rejects(service('mcq-principal',input,'outsider'),/Principal/);const result=await service('mcq-principal',input,'principal');assert.equal(result.ok,true);assert.equal(result.cleared.papers,1);assert.equal(data.cbse.mcq.papers,undefined);assert.equal(data.cbse.mcq.questions,undefined);assert.equal(data.cbse.mcq.evaluations,undefined);assert.deepEqual(Object.keys(data.cbse.mission.marks),['manual']);assert.deepEqual(Object.keys(data.cbse.mission.exams),['manual']);assert.ok(data.cbse.draft.classes.X.sections.a.students.one);assert.ok(data.cbse.mission.records.restricted);
});
test('Principal topic merge updates old labels without deleting questions or changing credits',async()=>{
 const {service,data}=fixture({coldMCQ:true}),base={classId:'X',subjectId:'english'};
 const batch=await service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,First question,A\nEnglish,Poetry,Second question,B',requestId:'merge_topic_seed'},'principal');const [first,second]=batch.questionIds;data.cbse.mcq.questions[second].topic='Grammer';const before=structuredClone(data.cbse.mcq.questions[second]);const preview=await service('mcq-principal',{...base,operation:'mcq-manage-preview',sourceTopic:'Grammer'},'principal');assert.equal(preview.ok,true);const input={...base,operation:'mcq-contribution-topic',sourceTopic:'Grammer',canonicalTopic:'Grammar',expectedRevision:preview.revision,questionIds:[second],requestId:'merge_topic_service'};await assert.rejects(service('mcq-principal',input,'outsider'),/Principal/);await service('mcq-principal',input,'principal');assert.equal(data.cbse.mcq.questions[second].topic,'Grammar');assert.equal(data.cbse.mcq.questions[second].contributorId,before.contributorId);assert.equal(data.cbse.mcq.questions[second].answer,before.answer);assert.equal(data.cbse.mcq.questionAudit[second][1].previous.topic,'Grammer');const visible=await service('mcq-read',{...base,topic:'Grammar'},'principal');assert.equal(visible.total,2);assert.equal(visible.topics.length,1);const imported=await service('mcq-principal',{...base,operation:'mcq-import-csv',verified:true,csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammer,Later question,A',requestId:'merge_alias_csv'},'principal');assert.equal(data.cbse.mcq.questions[imported.questionIds[0]].topic,'Grammar');
});

test('answer keys require verified PIN or Principal, stay frozen, and never leak through normal reads',async()=>{const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const deposit=await service('mcq-principal',{operation:'mcq-contribute',classId:'X',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'answer_key_seed',questions:[{verbatim:true,stem:'Original question',answer:'B'}]},'principal'),paper=await service('mcq-principal',{operation:'mcq-paper',classId:'X',subjectId:'english',requestId:'answer_key_paper',questionIds:deposit.questionIds},'principal');const base={operation:'mcq-answer-key',classId:'X',subjectId:'english',paperId:paper.paperId,staffId:'X:one'};await assert.rejects(service('mcq-answer-key',base),/PIN/);await assert.rejects(service('pin-submit',{...base,pin:'000'}),/PIN does not match/);await assert.rejects(service('mcq-principal',base,'outsider'),/Principal/);data.cbse.mcq.questions[deposit.questionIds[0]].answer='D';const key=await service('pin-submit',{...base,pin:'123'});assert.equal(key.answerKey.questions[0].answer,'B');assert.equal(key.answerKey.questions[0].question.stem,'Original question');assert.equal((await service('mcq-principal',base,'principal')).answerKey.questions[0].answer,'B');const ordinary=await service('mcq-read',{classId:'X',paperId:paper.paperId,answerKey:true},'principal');assert.ok(!JSON.stringify(ordinary).includes('"answer"'));assert.equal(ordinary.answerKey,undefined);});

test('report publication is Principal-only, staff-private and tied to reviewed saved results',async()=>{const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const deposit=await service('mcq-principal',{operation:'mcq-contribute',classId:'X',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'report_seed_question',questions:[{verbatim:true,stem:'Question',answer:'B'}]},'principal'),paper=await service('mcq-principal',{operation:'mcq-paper',classId:'X',subjectId:'english',requestId:'report_seed_paper',questionIds:deposit.questionIds},'principal');await service('mcq-principal',{operation:'mcq-evaluate',classId:'X',subjectId:'english',paperId:paper.paperId,studentKey:'X:a:one',responses:['B'],reviewed:true},'principal');const {mcqReportGroups,mcqEvaluationRows}=await import('../cbse-mcq-evaluation-reports.js'),group=mcqReportGroups(mcqEvaluationRows(data.cbse.draft,data.cbse.mission))[0],payload={operation:'mcq-report-publish',classId:'X',subjectId:'english',paperId:paper.paperId,sectionId:'a',teacherId:'principal',signature:group.signature};await assert.rejects(service('pin-submit',{...payload,staffId:'X:one',pin:'123'}),/Principal/);await assert.rejects(service('mcq-principal',payload,'outsider'),/Principal/);const result=await service('mcq-principal',payload,'principal');assert.equal(result.publication.visibility,'staff');assert.equal(result.publication.rows[0].score,1);assert.equal(data.cbse.public,undefined);assert.ok(!JSON.stringify(result).includes('"responses"'));await service('mcq-principal',{operation:'mcq-evaluate',classId:'X',subjectId:'english',paperId:paper.paperId,studentKey:'X:a:one',responses:['A'],reviewed:true,correction:true},'principal');await assert.rejects(service('mcq-principal',payload,'principal'),/Results changed/);assert.equal(data.cbse.mission.marks[paper.paperId+'_X_a_one'].score,0);});

test('remedial plans require own PIN or Principal, save one grouped record and stay private',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const payload={operation:'remedial-plan',teacherId:'X:one',staffId:'X:one',pin:'123',scope:'X|a|english',studentKeys:['X:a:one'],purpose:'Reading practice',schedule:'holiday',holidayDates:['2026-11-08','2026-11-24'],slot:'morning',requestId:'secure_remedial_plan'};await assert.rejects(f.service('remedial-plan',payload),/own PIN/);await assert.rejects(f.service('pin-submit',{...payload,pin:'000'}),/PIN does not match/);const r=await f.service('pin-submit',payload);assert.ok(r.ok);assert.equal(Object.keys(f.data.cbse.mission.remedialPlans).length,1);assert.equal(f.data.cbse.mission.remedialPlans[r.planId].dates.length,2);assert.equal(f.data.cbse.mission.remedialPlans[r.planId].createdBy,'X:one');const login=await f.service('view-login',{password:'synthetic-curtain'}),snapshot=await f.service('view-data',{},'','remedial-viewer',{viewerToken:login.viewerToken});assert.ok(snapshot.mission.remedialPlans[r.planId]);assert.equal(f.data.cbse.public,undefined);assert.ok(!JSON.stringify(f.data.cbse.mission.remedialPlans).includes('"pin"'));await assert.rejects(f.service('remedial-principal',{...payload,requestId:'outsider_remedial'},'outsider'),/Principal/);const warning=await f.service('pin-submit',{...payload,purpose:'Another session',requestId:'overlapping_remedial'});assert.ok(warning.needsCoordination);assert.equal(Object.keys(f.data.cbse.mission.remedialPlans).length,1);await f.service('pin-submit',{...payload,planOperation:'cancel',planId:r.planId});assert.equal(f.data.cbse.mission.remedialPlans[r.planId].status,'cancelled');});
test('Principal remedial create/edit/cancel uses the existing session without PIN and broadcasts revision/status',async()=>{const f=fixture(),input={teacherId:'X:one',scope:'X|a|english',studentKeys:['X:a:one'],purpose:'Principal test',schedule:'day',from:'2030-01-02',slot:'morning',requestId:'principal_remedial_test'};const made=await f.service('remedial-principal',input,'principal');assert.equal(f.data.cbse.mission.remedialPlans[made.planId].createdBy,'principal');await f.service('remedial-principal',{...input,operation:'edit',planId:made.planId,expectedRevision:0,requestId:'principal_edit_test',purpose:'Revised by Principal',keepDates:true},'principal');assert.equal(Object.keys(f.data.cbse.mission.remedialPlans).length,1);assert.equal(f.data.cbse.mission.remedialPlans[made.planId].revision,1);await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('pin-submit',{...input,operation:'remedial-plan',planOperation:'edit',planId:made.planId,expectedRevision:1,requestId:'teacher_edit_program',purpose:'Teacher revision',staffId:'X:one',pin:'123',keepDates:true});assert.equal(f.data.cbse.mission.remedialPlans[made.planId].updatedBy,'X:one');await f.service('remedial-principal',{operation:'cancel',planId:made.planId,expectedRevision:2},'principal');const login=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','plan-board',{viewerToken:login.viewerToken});assert.equal(view.mission.remedialPlans[made.planId].status,'cancelled');assert.equal(view.mission.remedialPlans[made.planId].cancelledByName,'Principal');assert.equal(f.data.cbse.public,undefined);});

test('completed remedial evidence stays outside shared snapshots and only Principal can read/verify it',async()=>{const f=fixture(),base={teacherId:'X:one',scope:'X|a|english',studentKeys:['X:a:one'],purpose:'Synthetic completed class',schedule:'day',from:'1970-01-01',slot:'morning',requestId:'completed_remedial_test'},made=await f.service('remedial-principal',base,'principal');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const staff={operation:'remedial-plan',planOperation:'complete',staffId:'X:one',pin:'123',planId:made.planId,date:'1970-01-01',sessionRevision:0,presentKeys:['X:a:one'],photo:'data:image/jpeg;base64,AAAA',evidence:{ref:'client_chosen_reference',capturedAt:1000000,latitude:27,longitude:93,accuracy:10}};await f.service('pin-submit',staff);const session=f.data.cbse.mission.remedialPlans[made.planId].sessions['1970-01-01'];assert.equal(session.status,'submitted');assert.notEqual(session.evidence.ref,staff.evidence.ref);assert.equal(f.data.cbse.remedialEvidence[session.evidence.ref].photo,staff.photo);assert.ok(!JSON.stringify(f.data.cbse.mission).includes(staff.photo));await assert.rejects(f.service('pin-submit',{...staff,planOperation:'evidence'}),/Principal/);await assert.rejects(f.service('pin-submit',{...staff,planOperation:'verify',sessionRevision:1}),/Principal/);const read=await f.service('remedial-principal',{operation:'evidence',planId:made.planId,date:'1970-01-01'},'principal');assert.equal(read.photo.photo,staff.photo);await f.service('remedial-principal',{operation:'verify',planId:made.planId,date:'1970-01-01',sessionRevision:1},'principal');assert.equal(f.data.cbse.mission.remedialPlans[made.planId].sessions['1970-01-01'].status,'verified');const login=await f.service('view-login',{password:'synthetic-curtain'}),view=await f.service('view-data',{},'','evidence-board',{viewerToken:login.viewerToken});assert.ok(!JSON.stringify(view).includes(staff.photo));assert.equal(view.remedialEvidence,undefined);});

test('permanent remedial deletion removes cancelled plan and its private evidence, never another teacher’s data',async()=>{const f=fixture(),base={teacherId:'X:one',scope:'X|a|english',studentKeys:['X:a:one'],purpose:'Dummy class',schedule:'day',from:'1970-01-01',slot:'morning',requestId:'delete_dummy_class'},made=await f.service('remedial-principal',base,'principal');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('remedial-principal',{operation:'complete',planId:made.planId,date:'1970-01-01',presentKeys:['X:a:one'],photo:'data:image/jpeg;base64,AAAA',evidence:{capturedAt:1000000,latitude:27,longitude:93,accuracy:10}},'principal');const ref=f.data.cbse.mission.remedialPlans[made.planId].sessions['1970-01-01'].evidence.ref;await f.service('remedial-principal',{operation:'cancel',planId:made.planId,expectedRevision:1},'principal');const remove={operation:'delete',planId:made.planId,expectedRevision:2,confirmDelete:true};await assert.rejects(f.service('pin-submit',{...remove,operation:'remedial-plan',planOperation:'delete',staffId:'X:one',pin:'123'}),/Only the Principal/);await f.service('remedial-principal',remove,'principal');assert.equal(f.data.cbse.mission.remedialPlans[made.planId],undefined);assert.equal(f.data.cbse.remedialEvidence[ref],undefined);assert.ok(f.data.cbse.mission.records.restricted);});

test('subject teacher PIN can create a student-specific exam for multiple sections beyond the teacher’s own section',async()=>{const f=fixture();f.data.cbse.draft.classes.X.sections.b.subjects.english={name:'English'};f.data.cbse.draft.classes.X.sections.b.students.two.subjects.english=true;await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const question=await f.service('mcq-principal',{operation:'mcq-contribute',classId:'X',subjectId:'english',topic:'Reading',single:true,verified:true,requestId:'multisection_exam_seed',questions:[{verbatim:true,stem:'Synthetic question',answer:'B'}]},'principal');const r=await f.service('pin-submit',{operation:'mcq-paper',classId:'X',subjectId:'english',staffId:'X:one',pin:'123',requestId:'multisection_staff_exam',questionIds:question.questionIds,targetSections:['a','b'],targetStudentKeys:['X:a:one','X:b:two'],paperType:'student-specific'});const paper=f.data.cbse.mcq.papers[r.paperId];assert.deepEqual(paper.targetSections,['a','b']);assert.equal(paper.createdBy,'X:one');assert.equal(paper.copyAssignments.length,2);assert.equal(paper.paperType,'student-specific');});
test('Roll Call opens without the curtain, requires a personal PIN and protects private records',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');assert.equal((await f.service('roll-call-read')).ok,true);await assert.rejects(f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'999',rollOperation:'read'}),/PIN/);const payload={action:'pin-submit',operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'no',leaveType:'today',answers:{informed:'yes',cover:'yes',exam:'na',data:'yes'},remark:'Private leave task',noReason:'Emergency leave requires Principal review.'};await f.service('pin-submit',payload);const board=await f.service('roll-call-read',{});assert.equal(Object.keys(board.rollCall.reports).length,1);assert.ok(!JSON.stringify(board).includes('Private leave task'));assert.ok(!JSON.stringify(board).includes('answers'));const own=await f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'read'});assert.ok(JSON.stringify(own).includes('Private leave task'));const [id]=Object.keys(f.data.cbse.rollCall.reports);f.data.cbse.rollCall.reports[id].principalComments={example:{text:'Private Principal feedback'}};const limited=await f.service('roll-call-read',{staffId:'X:one'});assert.ok(!JSON.stringify(limited).includes('Private Principal feedback'));await assert.rejects(f.service('roll-call-read',{requireViewing:true}),/viewing password/);await assert.rejects(f.service('roll-call-principal',{rollOperation:'read'},'outsider'),/Principal/);await assert.rejects(f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'approve'}),/Principal/);});
test('roll-call submission keeps other staff statuses without exposing their private answers or reasons',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.two={name:'Second Synthetic Teacher',designation:'TGT',status:'active'};for(const staffId of ['X:one','X:two'])await f.service('set-pin',{staffId,pin:staffId==='X:one'?'123':'456'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},{ROLL_CHECKS}=await import('../cbse-roll-call-model.js');await f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'yes',answers:Object.fromEntries(ROLL_CHECKS.map(([k])=>[k,'no'])),noReason:'PRIVATE reason for the Principal to review.'},'','test',session);const result=await f.service('pin-submit',{operation:'roll-call',staffId:'X:two',pin:'456',rollOperation:'report',wing:'secondary',period:'morning',reported:'yes',answers:Object.fromEntries(ROLL_CHECKS.map(([k])=>[k,'yes']))},'','test',session);const reports=Object.values(result.rollCall.reports);assert.equal(reports.length,2);assert.equal(reports.find(r=>r.staffId==='X:one').status,'recorded');assert.equal(reports.find(r=>r.staffId==='X:one').answers,undefined);assert.ok(!JSON.stringify(result).includes('PRIVATE reason'));assert.ok(reports.find(r=>r.staffId==='X:two').answers);});
test('long-leave dates persist through curtain reads and block reporting on later days',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const v=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:v.viewerToken};const payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'no',leaveType:'long',from:'1970-01-01',to:'1970-01-03',answers:{informed:'yes',cover:'yes',exam:'yes',data:'yes'},noReason:'Pre-approved leave for a family emergency.'};await f.service('pin-submit',payload,'','test',session);const board=await f.service('roll-call-read',{},'','test',session),r=Object.values(board.rollCall.reports)[0];assert.equal(r.from,'1970-01-01');assert.equal(r.to,'1970-01-03');assert.equal(r.noReason,undefined);assert.equal(r.status,'review');await f.service('roll-call-principal',{rollOperation:'approve',reportId:Object.keys(board.rollCall.reports)[0]},'principal');const later=createStaffService({db:f.db,auth:f.auth,now:()=>1000000+86400000,displayKey:Buffer.alloc(32,7),viewSecret});await assert.rejects(later('pin-submit',{...payload,leaveType:'none',reported:'yes'},'','test',session),/on recorded long leave/);const principal=await later('roll-call-principal',{rollOperation:'read'},'principal');assert.ok(Object.values(principal.rollCall.reports)[0].noReason);});
test('Chamber setup reuses all distributed Mission PINs, preserves disabled access and creates only missing staff/PINs',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. ABHISHEK SINGH';f.data.cbse.mission.staff.disabled={name:'Synthetic Disabled PRT',designation:'PRT',kind:'prt',status:'active'};await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'support:disabled',pin:'456'},'principal');await f.service('disable',{staffId:'support:disabled'},'principal');const original=structuredClone(f.data.cbse.staffAccess);for(const action of ['roll-call-setup','roll-call-context'])await assert.rejects(f.service(action,{},'outsider'),/Principal/);const setup=await f.service('roll-call-setup',{},'principal');assert.equal(setup.createdStaff,42);assert.equal(setup.createdPins,42);assert.deepEqual(f.data.cbse.staffAccess['X:one'],original['X:one']);assert.deepEqual(f.data.cbse.staffAccess['support:disabled'],original['support:disabled']);const list=await f.service('list',{},'principal'),generated=Object.entries(list.access).filter(([id])=>!original[id]).map(([,a])=>a.pin);assert.equal(new Set(generated).size,42);assert.ok(!generated.includes('123')&&!generated.includes('456'));const again=await f.service('roll-call-setup',{},'principal');assert.equal(again.createdStaff,0);assert.equal(again.createdPins,0);assert.deepEqual(f.data.cbse.staffAccess['X:one'],original['X:one']);const context=await f.service('roll-call-context',{},'principal');assert.deepEqual(context.draft.classes.X.sections.a.students,{});assert.ok(context.faculty.classes.X.teachers.one);});
test('roll-call directory exposes recorded CT/Co-CT flags for target selection without PINs',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.X.roles.a={classTeacher:'one',coClassTeacher:''};const view=await f.service('view-login',{password:'synthetic-curtain'}),result=await f.service('roll-call-read',{},'','test',{viewerToken:view.viewerToken});assert.equal(result.staff['X:one'].classTeacher,true);assert.equal(result.staff['X:one'].coClassTeacher,false);assert.ok(!JSON.stringify(result).includes('displayPIN'));assert.ok(!JSON.stringify(result).includes('hash'));});
test('reporting draft/publish is Principal-only and versioned server-side without changing old submissions',async()=>{const f=fixture(),{defaultReporting}=await import('../cbse-reporting-model.js');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},draft=defaultReporting();draft.title='Published Staff Reporting';draft.groups.morning=[{id:'new_duty',label:'New published duty?',type:'yesno',required:true}];await assert.rejects(f.service('chamber-principal',{operation:'read'},'outsider'),/Principal/);await f.service('chamber-principal',{operation:'reporting-save',expectedRevision:0,draft},'principal');let publicView=await f.service('chamber-read',{},'','test',session);assert.equal(publicView.reporting.title,'Roll Call');await f.service('chamber-principal',{operation:'reporting-publish',expectedRevision:1,draft},'principal');publicView=await f.service('roll-call-read',{},'','test',session);assert.equal(publicView.reporting.title,draft.title);const payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'yes',answers:{new_duty:'yes'}};await assert.rejects(f.service('pin-submit',{...payload,formVersion:1},'','test',session),/form changed/);await f.service('pin-submit',{...payload,formVersion:2},'','test',session);const old=structuredClone(f.data.cbse.rollCall.reports);draft.groups.morning=[];await f.service('chamber-principal',{operation:'reporting-publish',expectedRevision:2,draft},'principal');assert.deepEqual(f.data.cbse.rollCall.reports,old);assert.equal(Object.values(old)[0].questionSnapshot[0].label,'New published duty?');});
test('podcast video IDs require assigned staff PINs; acknowledgements recheck assignment/version and preserve distributed PINs',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.two={name:'Other Teacher',designation:'TGT',subjects:'',teachingSections:'',status:'active'};for(const[id,pin]of [['X:one','123'],['X:two','456']])await f.service('set-pin',{staffId:id,pin},'principal');const pins=structuredClone(f.data.cbse.staffAccess),view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const published=await f.service('chamber-principal',{operation:'podcast-publish',expectedRevision:0,title:'Private teacher guidance',youtubeUrl:'https://youtu.be/abcdefghijk',recipientIds:['X:one']},'principal');const publicData=await f.service('chamber-read',{},'','test',session);assert.ok(!JSON.stringify(publicData).includes('abcdefghijk'));assert.equal(publicData.videos[0].title,'Private teacher guidance');assert.deepEqual(publicData.videos[0].recipients.map(p=>p.id),['X:one']);assert.ok(!JSON.stringify(publicData).includes('pinHash'));const one={operation:'podcast-list',staffId:'X:one',pin:'123'},two={operation:'podcast-list',staffId:'X:two',pin:'456'};await assert.rejects(f.service('pin-submit',one),/viewing password/);assert.equal((await f.service('pin-submit',one,'','test',session)).videos[0].youtubeId,'abcdefghijk');assert.deepEqual((await f.service('pin-submit',two,'','test',session)).videos,[]);await assert.rejects(f.service('pin-submit',{...two,operation:'podcast-ack',id:published.id,version:1,acknowledged:true},'','test',session),/not assigned/);await assert.rejects(f.service('pin-submit',{...one,operation:'podcast-ack',id:published.id,version:2,acknowledged:true},'','test',session),/updated/);await f.service('pin-submit',{...one,operation:'podcast-ack',id:published.id,version:1,acknowledged:true,remark:'Noted the instructions.'},'','test',session);const admin=await f.service('chamber-principal',{operation:'read'},'principal');assert.equal(admin.podcasts.acks[published.id][1]['X:one'].name,'Synthetic Teacher');assert.deepEqual(f.data.cbse.staffAccess,pins);});
test('published content and acknowledgement/approval transactions retry an initially empty Firebase cache',async()=>{const f=fixture(),{defaultReporting}=await import('../cbse-reporting-model.js');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const draft=defaultReporting();await f.service('chamber-principal',{operation:'reporting-save',expectedRevision:0,draft},'principal');const video=await f.service('chamber-principal',{operation:'podcast-publish',expectedRevision:0,title:'Cold cache test',youtubeUrl:'https://youtu.be/abcdefghijk',recipientIds:['X:one']},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};await f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'no',leaveType:'today',answers:{informed:'yes',cover:'yes',exam:'yes',data:'yes'},noReason:'Emergency leave required today.'},'','test',session);const base=f.db.ref,paths=new Set(['cbse/chamber/reporting','cbse/chamber/podcasts','cbse/rollCall']),db={ref:path=>{const ref=base(path);return paths.has(path)?{...ref,transaction:async fn=>{assert.equal(fn(null),null);return ref.transaction(fn);}}:ref;}},cold=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});await cold('chamber-principal',{operation:'reporting-publish',expectedRevision:1,draft},'principal');await cold('pin-submit',{operation:'podcast-ack',staffId:'X:one',pin:'123',id:video.id,version:1,acknowledged:true},'','test',session);await cold('roll-call-principal',{rollOperation:'approve',reportId:Object.keys(f.data.cbse.rollCall.reports)[0]},'principal');assert.equal(Object.values(f.data.cbse.rollCall.reports)[0].status,'approved');assert.ok(f.data.cbse.chamber.podcasts.acks[video.id][1]['X:one']);});
test('Principal controls publication of pending podcast names; staff cannot publish and private acknowledgements remain private',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const video=await f.service('chamber-principal',{operation:'podcast-publish',expectedRevision:0,title:'Pending guidance',youtubeUrl:'https://youtu.be/abcdefghijk',recipientIds:['X:one']},'principal');const command={operation:'podcast-pending-publish',id:video.id,expectedRevision:1};await assert.rejects(f.service('chamber-principal',command,'outsider'),/Principal/);await f.service('chamber-principal',command,'principal');let catalogue=await f.service('chamber-read',{},'','test',session);assert.deepEqual(catalogue.videos[0].pendingList.teachers.map(p=>p.id),['X:one']);await f.service('pin-submit',{operation:'podcast-ack',staffId:'X:one',pin:'123',id:video.id,version:1,acknowledged:true},'','test',session);catalogue=await f.service('chamber-read',{},'','test',session);assert.deepEqual(catalogue.videos[0].pendingList.teachers,[]);assert.ok(!JSON.stringify(catalogue).includes('acknowledgedAt'));await f.service('chamber-principal',{operation:'podcast-pending-hide',id:video.id,expectedRevision:2},'principal');assert.equal((await f.service('chamber-read',{},'','test',session)).videos[0].pendingList,undefined);});
test('explicit PIN replacement is shared by Mission login, Roll Call and Podcast across active aliases without changing other staff',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.XII.teachers.alias={name:'Synthetic Teacher',designation:'TGT',subjects:'English',teachingSections:'A',status:'active'};f.data.cbse.facultyDraft.classes.X.teachers.other={name:'Different Staff',designation:'TGT',subjects:'',teachingSections:'',status:'active'};await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await f.service('set-pin',{staffId:'X:other',pin:'999'},'principal');const other=structuredClone(f.data.cbse.staffAccess['X:other']),old=await f.service('login',{staffId:'XII:alias',pin:'123'},'','old-mission-login');await f.service('set-pin',{staffId:'X:one',pin:'456'},'principal');assert.deepEqual(f.data.cbse.staffAccess['X:other'],other);await assert.rejects(f.service('students',{},old.customToken),/disabled or reset/);await assert.rejects(f.service('login',{staffId:'XII:alias',pin:'123'},'','new-mission-login'),/does not match|PIN/i);assert.ok((await f.service('login',{staffId:'XII:alias',pin:'456'},'','new-mission-login')).customToken);const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};await f.service('chamber-principal',{operation:'podcast-publish',expectedRevision:0,title:'Shared PIN guidance',youtubeUrl:'https://youtu.be/abcdefghijk',recipientIds:['X:one']},'principal');const podcast={operation:'podcast-list',staffId:'XII:alias'};await assert.rejects(f.service('pin-submit',{...podcast,pin:'123'},'','shared-pin-test',session),/PIN/);assert.equal((await f.service('pin-submit',{...podcast,pin:'456'},'','shared-pin-test',session)).videos.length,1);await f.service('pin-submit',{operation:'roll-call',staffId:'XII:alias',pin:'456',rollOperation:'report',wing:'secondary',period:'morning',reported:'no',leaveType:'today',answers:{informed:'yes',cover:'yes',exam:'yes',data:'yes'},noReason:'Emergency leave arranged and communicated.'},'','shared-pin-test',session);assert.equal(Object.values(f.data.cbse.rollCall.reports)[0].staffId,'XII:alias');});
test('missing linked profiles reuse the distributed Mission PIN and shared disable blocks every linked login',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const original=structuredClone(f.data.cbse.staffAccess['X:one']);f.data.cbse.facultyDraft.classes.XII.teachers.alias={name:'Synthetic Teacher',designation:'TGT',subjects:'English',teachingSections:'A',status:'active'};await f.service('generate-pins',{},'principal');assert.deepEqual(f.data.cbse.staffAccess['X:one'],original);assert.ok((await f.service('login',{staffId:'XII:alias',pin:'123'},'','linked-login')).customToken);await f.service('disable',{staffId:'X:one'},'principal');await assert.rejects(f.service('login',{staffId:'XII:alias',pin:'123'},'','linked-login'),/correct PIN/i);assert.equal(f.data.cbse.staffAccess['XII:alias'].enabled,false);});

test('advance leave saves with existing PIN, sanitizes read data, and requires Principal for No-answer review',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const access=structuredClone(f.data.cbse.staffAccess),view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const answers={advance_approval:'no',advance_cover:'yes',advance_exam:'yes',advance_tasks:'yes'},save={operation:'roll-call',rollOperation:'advance-leave-save',staffId:'X:one',pin:'123',wing:'secondary',formVersion:1,dates:['1970-01-02','1970-01-04'],answers,reason:'Approval is requested for an urgent personal matter.'};
 await assert.rejects(f.service('pin-submit',{...save,pin:'999'},'','advance-test',session),/PIN/);const result=await f.service('pin-submit',save,'','advance-test',session),id=Object.keys(result.rollCall.advanceLeaves)[0];assert.equal(result.rollCall.advanceLeaves[id].status,'pending');const read=await f.service('roll-call-read',{},'','test',session);assert.equal(read.rollCall.advanceLeaves[id].answers,undefined);assert.equal(read.rollCall.advanceLeaves[id].reason,undefined);await assert.rejects(f.service('pin-submit',{operation:'roll-call',rollOperation:'advance-leave-approve',staffId:'X:one',pin:'123',leaveId:id,expectedRevision:1},'','advance-test',session),/Principal/);await f.service('roll-call-principal',{rollOperation:'advance-leave-approve',leaveId:id,expectedRevision:1},'principal');assert.equal(f.data.cbse.rollCall.advanceLeaves[id].status,'recorded');const admin=await f.service('roll-call-principal',{rollOperation:'read'},'principal');assert.equal(admin.rollCall.advanceLeaves[id].answers.advance_approval,'no');for(const [staffId,record]of Object.entries(access))assert.deepEqual(f.data.cbse.staffAccess[staffId],record);
});

test('exam-centre attendance requires staff viewing access/PIN or Principal and exposes only the selected paper roster',async()=>{
 const f=fixture(),{schoolBoardDateSheet}=await import('../cbse-board-datesheet-model.js');let clock=Date.parse('2027-02-26T04:00:00Z');const service=createStaffService({db:f.db,auth:f.auth,now:()=>clock,displayKey:Buffer.alloc(32,7),viewSecret});f.data.cbse.mission.students['X:a:one']={guardian:'Synthetic Parent',phones:'9876543210',location:'Saved address',privateNote:'PRIVATE_DETAIL'};await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const credentials=structuredClone(f.data.cbse.staffAccess),view=await service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},row=schoolBoardDateSheet(f.data.cbse.draft,'X').rows.find(r=>r.codes.includes('184')),scope={exam:'cbse',classId:'X',paperId:row.id};await assert.rejects(service('exam-attendance-read',scope),/viewing password/);const value=await service('exam-attendance-read',scope,'','test',session);assert.deepEqual(value.students.map(p=>p.key),['X:a:one']);assert.ok(!JSON.stringify(value).includes('private-phone'));assert.ok(!JSON.stringify(value).includes('PRIVATE_DETAIL'));
 const input={...scope,operation:'exam-attendance-save',staffId:'X:one',pin:'123',studentKey:'X:a:one',status:'reported',expectedRevision:0,requestId:'centre_test_one'};await assert.rejects(service('pin-submit',{...input,pin:'999'},'','exam-test',session),/PIN/);await assert.rejects(service('pin-submit',{...input,studentKey:'X:b:two'},'','exam-test',session),/not enrolled/);const saved=await service('pin-submit',input,'','exam-test',session);assert.equal(saved.records['X:a:one'].status,'reported');assert.equal(saved.records['X:a:one'].updatedBy,'X:one');clock+=86400000;const correction={...input,status:'not-reported',expectedRevision:1,requestId:'centre_test_two'};await assert.rejects(service('pin-submit',correction,'','exam-test',session),/scheduled exam date/);await assert.rejects(service('exam-attendance-principal',correction,'outsider'),/Principal/);await service('exam-attendance-principal',{...correction,reason:'Verified against the examination centre arrival register.'},'principal');assert.deepEqual(f.data.cbse.staffAccess,credentials);
});

test('Principal contact save uses authenticated server transaction, revision conflict and private audit',async()=>{const {service,data}=fixture(),input={studentKey:'X:a:one',expectedRevision:0,contact:{numbers:{mother:{label:'Mother',phone:'9770000001'}}}},before=structuredClone(data);await assert.rejects(service('contact-principal',input,'outsider'),/Principal/);assert.deepEqual(data,before);const result=await service('contact-principal',input,'principal');assert.equal(result.ok,true);assert.equal(result.contact.updatedBy,'principal');assert.equal(result.contact.revision,1);assert.equal(result.contact.numbers.mother.phone,'9770000001');assert.ok(Object.values(data.cbse.mission.contactAudit).some(a=>a.changedBy==='principal'&&a.targetId==='X:a:one'));const saved=structuredClone(data);await assert.rejects(service('contact-principal',input,'principal'),/changed/);assert.deepEqual(data,saved);await assert.rejects(service('contact-principal',{...input,studentKey:'X:a:missing'},'principal'),/not found/);await assert.rejects(service('contact-principal',{...input,expectedRevision:1,contact:{meetingLink:'bad'}},'principal'),/permitted/);assert.deepEqual(data,saved);});

test('Roll Call warm reads fetch the staff directory once and skip the full Mission record',async()=>{
 const f=fixture(),view=await f.service('view-login',{password:'synthetic-curtain'}),reads=[];
 const db={ref:path=>{const ref=f.db.ref(path);return {...ref,get:()=>{reads.push(path);return ref.get();}};}};
 const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});
 assert.equal((await service('roll-call-read')).ok,true);
 reads.length=0;
 const value=await service('roll-call-read',{},'','test',{viewerToken:view.viewerToken});
 assert.equal(value.ok,true);
 for(const path of ['cbse/rollCall','cbse/facultyDraft','cbse/mission/staff','cbse/draft'])
  assert.equal(reads.filter(key=>key===path).length,1,path);
 for(const path of ['cbse/mission','cbse/draft/revision','cbse/facultyDraft/revision','cbse/mission/revision'])
  assert.ok(!reads.includes(path),path);
});
test('attendance list saves one authorized batch atomically with one PIN',async()=>{const f=fixture();f.data.cbse.draft.classes.X.sections.a.students.two={name:'Second Synthetic Student',subjects:{english:true}};const service=createStaffService({db:f.db,auth:f.auth,now:()=>Date.parse('2027-02-26T04:00:00Z'),displayKey:Buffer.alloc(32,7),viewSecret});await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},input={exam:'cbse',classId:'X',paperId:'X|2027-02-26|184',operation:'exam-attendance-save',staffId:'X:one',pin:'123',changes:[{studentKey:'X:a:one',status:'reported',expectedRevision:0,requestId:'batch_endpoint_one'},{studentKey:'X:a:two',status:'not-reported',expectedRevision:0,requestId:'batch_endpoint_two'}]};await assert.rejects(service('pin-submit',{...input,pin:'999'},'','batch',session),/PIN/);await assert.rejects(service('pin-submit',{...input,changes:[input.changes[0],{...input.changes[1],studentKey:'X:b:two'}]},'','batch',session),/not enrolled/);assert.equal(f.data.cbse.examCentreAttendance,undefined);const result=await service('pin-submit',input,'','batch',session);assert.equal(result.records['X:a:one'].status,'reported');assert.equal(result.records['X:a:two'].status,'not-reported');const visible=await service('exam-attendance-read',{...input,attendanceOnly:true,revision:0},'','another-viewer',session);assert.equal(visible.records['X:a:one'].status,'reported');assert.equal(visible.records['X:a:two'].status,'not-reported');assert.equal(visible.students,undefined);const unchanged=await service('exam-attendance-read',{...input,attendanceOnly:true,revision:visible.revision},'','another-viewer',session);assert.equal(unchanged.unchanged,true);assert.equal(unchanged.records,undefined);});

test('published VEMS Preboard attendance is read-only, scoped and hides PINs and raw feed',async()=>{const f=fixture(),clock=Date.parse('2026-11-12T04:00:00Z'),feed={schemaVersion:1,session:'2026-27',examTitle:'Preboard-1',date:'2026-11-12',rows:[{classId:'X',section:'A',roll:'001',subject:'ENGLISH',status:'present',submittedAt:'2026-11-12T04:00:00Z',submittedBy:'Room Invigilator',pin:'DO_NOT_SEND'}]},service=createStaffService({db:f.db,auth:f.auth,now:()=>clock,displayKey:Buffer.alloc(32,7),viewSecret,readVemsAttendance:async()=>feed}),input={exam:'preboard1',classId:'X',paperId:'preboard1|X|184'};const value=await service('exam-attendance-read',input,'principal');assert.equal(value.records['X:a:one'].status,'reported');assert.equal(value.vems.available,true);assert.ok(!JSON.stringify(value).includes('DO_NOT_SEND'));assert.equal(value.students.length,1);const unchanged=await service('exam-attendance-read',{...input,attendanceOnly:true,revision:value.revision},'principal');assert.equal(unchanged.unchanged,true);await assert.rejects(service('exam-attendance-principal',{...input,status:'not-reported'},'principal'),/recorded in VEMS/);assert.equal(f.data.cbse.examCentreAttendance,undefined);});


test('teachers bulk-upload normal and linked CSVs with their own PIN without Principal login',async()=>{const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const credentials=structuredClone(data.cbse.staffAccess),base={operation:'mcq-import-csv',classId:'X',subjectId:'english',staffId:'X:one',pin:'123',verified:true};for(const linkedSet of [false,true]){const input={...base,linkedSet,requestId:linkedSet?'teacher_linked_csv':'teacher_normal_csv',csvText:linkedSet?'Subject,Topic,SharedPassage,Question,CorrectAnswer\nEnglish,Grammar,Shared passage,Linked first question,A\nEnglish,Grammar,,Linked second question,B':'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,Normal question,A'};await assert.rejects(service('pin-submit',{...input,pin:'999'}),/PIN does not match/);const result=await service('pin-submit',input);assert.equal(result.addedCount,linkedSet?2:1);for(const id of result.questionIds){assert.equal(data.cbse.mcq.questions[id].contributorId,'X:one');assert.equal(data.cbse.mcq.questions[id].uploadedBy,'X:one');if(linkedSet)assert.ok(data.cbse.mcq.questions[id].linkedSetId);}}assert.deepEqual(data.cbse.staffAccess,credentials);await assert.rejects(service('pin-submit',{...base,creditContributorId:'principal',requestId:'teacher_credit_spoof',csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,Unauthorized credit,A'}),/Only the Principal/);});

test('restored Principal normal and linked CSV imports require only Principal session and keep contributor credit',async()=>{const {service,data}=fixture();const base={classId:'X',subjectId:'english',operation:'mcq-import-csv',verified:true,creditContributorId:'X:one'};for(const linkedSet of [false,true]){const input={...base,linkedSet,requestId:linkedSet?'restored_principal_linked':'restored_principal_normal',csvText:linkedSet?'Subject,Topic,SharedPassage,Question,CorrectAnswer\nEnglish,Grammar,Shared passage,Linked one,A\nEnglish,Grammar,,Linked two,B':'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,Normal question,A'};await assert.rejects(service('mcq-principal',input,'outsider'),/Principal/);const result=await service('mcq-principal',input,'principal');assert.equal(result.addedCount,linkedSet?2:1);for(const id of result.questionIds){assert.equal(data.cbse.mcq.questions[id].contributorId,'X:one');assert.equal(data.cbse.mcq.questions[id].uploadedBy,'principal');}}assert.equal(data.cbse.staffAccess,undefined);});
test('MCQ disconnect fallback confirms a committed evaluation without duplicating progress or corrections',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'disconnect_question',questions:[{verbatim:true,stem:'Question',answer:'B'}]},'principal');
 const paper=await f.service('mcq-principal',{operation:'mcq-paper',requestId:'disconnect_paper',questionIds:made.questionIds},'principal');
 let fallbackCalls=0;const db={ref:path=>{const ref=f.db.ref(path);return path==='cbse'?{...ref,transaction:async update=>{await ref.transaction(update);throw Error('disconnect');}}:ref;}};
 const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async(path,update)=>{fallbackCalls++;return f.db.ref(path).transaction(update);}});
 const input={operation:'mcq-evaluate',paperId:paper.paperId,studentKey:'X:a:one',responses:['B'],reviewed:true,staffId:'X:one',pin:'123',requestId:'disconnect_evaluation'};
 const result=await service('pin-submit',input);assert.equal(result.score,1);assert.equal(fallbackCalls,1);assert.equal(Object.keys(f.data.cbse.mcq.evaluations).length,1);assert.equal(Object.keys(f.data.cbse.mission.marks).length,1);
 const revision=f.data.cbse.mcq.revision;await f.service('pin-submit',input);assert.equal(f.data.cbse.mcq.revision,revision);
 await assert.rejects(f.service('pin-submit',{...input,responses:['A']}),/different answers/);
 await f.service('disable',{staffId:'X:one'},'principal');await assert.rejects(service('pin-submit',input),/correct PIN/);
});
test('winter daily attendance uses existing private read and teacher PIN routes, independently of exam attendance',async()=>{
 const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.one.name='MRS. PRIYANKA MEHTA';await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const clock=Date.parse('2026-12-23T06:00Z'),service=createStaffService({db:f.db,auth:f.auth,now:()=>clock,displayKey:Buffer.alloc(32,7),viewSecret}),scope={exam:'winter',classId:'X',paperId:'winter|X|1'};
 await assert.rejects(service('exam-attendance-read',scope),/access|password|curtain/i);
 const initial=await service('exam-attendance-read',scope,'principal');assert.equal(initial.students.length,2);assert.equal(initial.paper.date,'2026-12-23');assert.equal(initial.vems,undefined);
 const input={...scope,operation:'exam-attendance-save',staffId:'X:one',pin:'123',changes:[{studentKey:'X:a:one',status:'reported',expectedRevision:0,requestId:'winter_service_one'}]};
 const session={viewerToken:(await service('view-login',{password:'synthetic-curtain'})).viewerToken};f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. LENJING GETE';await assert.rejects(service('pin-submit',input,'','winter',session),/Only teachers named/);f.data.cbse.facultyDraft.classes.X.teachers.one.name='MRS. PRIYANKA MEHTA';const saved=await service('pin-submit',input,'','winter',session);assert.equal(saved.records['X:a:one'].status,'reported');assert.equal(saved.records['X:b:two'],undefined);
 const second=await service('exam-attendance-read',{...scope,paperId:'winter|X|2'},'principal');assert.deepEqual(second.records,{});await assert.rejects(service('pin-submit',{...input,paperId:'winter|X|2'},'','winter',session),/scheduled exam date/);assert.equal(f.data.cbse.examCentreAttendance.winter_X_20261223_WINTER.revision,1);
});
test('Avinash/Bibek uses the existing teacher ID and unchanged PIN for winter attendance',async()=>{const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. AVINASH SINGH';await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const access=structuredClone(f.data.cbse.staffAccess);const directory=await f.service('directory');assert.equal(directory.staff.find(t=>t.id==='X:one').name,'AVINASH/Bibek');const service=createStaffService({db:f.db,auth:f.auth,now:()=>Date.parse('2026-12-23T06:00Z'),displayKey:Buffer.alloc(32,7),viewSecret}),view=await service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const result=await service('pin-submit',{operation:'exam-attendance-save',exam:'winter',classId:'X',paperId:'winter|X|1',staffId:'X:one',pin:'123',changes:[{studentKey:'X:a:one',status:'reported',expectedRevision:0,requestId:'guest_existing_pin'}]},'','guest',session);assert.equal(result.records['X:a:one'].updatedBy,'X:one');assert.equal(result.records['X:a:one'].updatedByName,'AVINASH/Bibek');assert.deepEqual(f.data.cbse.staffAccess,access);assert.equal(Object.keys(f.data.cbse.facultyDraft.classes.X.teachers).length,1);});
test('Principal notifications reject guests and non-Principal tokens and return summaries without PINs or evidence',async()=>{const f=fixture();f.data.cbse.rollCall={reports:{pending:{name:'Synthetic Teacher',date:'1970-01-01',period:'morning',status:'pending',submittedAt:1000,answers:{secret:'PRIVATE_ANSWER'}}}};f.data.cbse.teamNews={posts:{news_item:{authorName:'Teacher',text:'Synthetic News',createdAt:1000}},photos:{news_item:'PRIVATE_PHOTO'}};await assert.rejects(f.service('principal-notifications'));await assert.rejects(f.service('principal-notifications',{},'outsider'),/Principal/);const value=await f.service('principal-notifications',{},'principal');assert.equal(value.pendingCount,0);assert.equal((await f.service('principal-notifications',{scope:'chamber'},'principal')).pendingCount,1);assert.equal(value.news[0].detail,'Synthetic News');assert.ok(!JSON.stringify(value).includes('PRIVATE_'));});
test('teacher PIN attendance amendments retain evidence and close at approval or midnight',async()=>{const f=fixture();let clock=Date.parse('2026-11-06T03:00Z');const service=createStaffService({db:f.db,auth:f.auth,now:()=>clock,displayKey:Buffer.alloc(32,7),viewSecret});await service('set-pin',{staffId:'X:one',pin:'123'},'principal');const made=await service('remedial-principal',{operation:'save',teacherId:'X:one',scope:'X|a|english',studentKeys:['X:a:one'],purpose:'Synthetic class',schedule:'day',from:'2026-11-06',slot:'morning',requestId:'return_service_plan'},'principal'),base={planId:made.planId,date:'2026-11-06'},pin={staffId:'X:one',pin:'123',operation:'remedial-plan'};await service('pin-submit',{...pin,...base,planOperation:'complete',presentKeys:[],photo:'data:image/jpeg;base64,AA==',evidence:{capturedAt:clock}});const old=f.data.cbse.mission.remedialPlans[made.planId].sessions[base.date].evidence.ref;await service('remedial-principal',{...base,operation:'revert',sessionRevision:1,returnComment:'Check late arrivals.'},'principal');const result=await service('pin-submit',{...pin,...base,planOperation:'amend-attendance',sessionRevision:2,presentKeys:['X:a:one']});assert.equal(result.plan.sessions[base.date].evidence.ref,old);assert.equal(result.plan.sessions[base.date].status,'submitted');clock+=86400000;await assert.rejects(service('pin-submit',{...pin,...base,planOperation:'amend-attendance',sessionRevision:3,presentKeys:[]}),/class day/);clock-=86400000;await service('remedial-principal',{...base,operation:'verify',sessionRevision:3,approvalComment:'Attendance checked.'},'principal');await assert.rejects(service('pin-submit',{...pin,...base,planOperation:'amend-attendance',sessionRevision:4,presentKeys:[]}),/before Principal approval/);assert.ok(f.data.cbse.remedialEvidence[old].photo);const view=await service('view-login',{password:'synthetic-curtain'}),shared=await service('view-data',{},'','public',{viewerToken:view.viewerToken});assert.equal(shared.mission.remedialPlans[made.planId].sessions[base.date].approvalComment,'Attendance checked.');});
test('notification Seen persists across sessions, rejects stale versions, and never approves work',async()=>{const f=fixture();f.data.cbse.teamNews={posts:{news_item:{id:'news_item',authorId:'X:one',authorName:'Teacher',text:'Original update',createdAt:1000,comments:{}}}};f.data.cbse.rollCall={reports:{pending:{name:'Teacher',date:'1970-01-01',period:'morning',status:'pending',submittedAt:1000}}};const first=await f.service('principal-notifications',{},'principal'),item=first.news[0],before=structuredClone(f.data.cbse.rollCall);await assert.rejects(f.service('principal-notifications',{operation:'seen',key:item.key,version:item.version},'outsider'),/Principal/);assert.equal(f.data.cbse.principalNotificationSeen,undefined);const result=await f.service('principal-notifications',{operation:'seen',key:item.key,version:item.version},'principal');assert.equal(result.ok,true);const nextSession=createStaffService({db:f.db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});assert.equal((await nextSession('principal-notifications',{},'principal')).news[0].seen,true);assert.deepEqual(f.data.cbse.rollCall,before);f.data.cbse.teamNews.posts.news_item.comments.new={id:'new',authorId:'support:prt',authorName:'PRT Member',text:'New comment',createdAt:1001};await assert.rejects(f.service('principal-notifications',{operation:'seen',key:item.key,version:item.version},'principal'),/changed/);assert.equal((await nextSession('principal-notifications',{},'principal')).news[0].seen,false);});

test('teacher normal and linked CSV recover disconnects before or after commit without duplicate uploads',async()=>{
 for(const linkedSet of [false,true])for(const committedBeforeDisconnect of [false,true]){
  const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const access=structuredClone(f.data.cbse.staffAccess);let fallbacks=0;
  const db={ref:path=>{const ref=f.db.ref(path);return path==='cbse/mcq'?{...ref,transaction:async update=>{if(committedBeforeDisconnect)await ref.transaction(update);throw Error('disconnect');}}:ref;}};
  const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async(path,update)=>{assert.equal(path,'cbse/mcq');fallbacks++;return f.db.ref(path).transaction(update);}});
  const input={operation:'mcq-import-csv',classId:'X',subjectId:'english',staffId:'X:one',pin:'123',verified:true,linkedSet,requestId:'recover_teacher_csv',csvText:linkedSet?'Subject,Topic,SharedPassage,Question,CorrectAnswer\nEnglish,Grammar,Passage one,First question,A\nEnglish,Grammar,,Second question,B\nEnglish,Poetry,Passage two,Third question,C\nEnglish,Poetry,,Fourth question,D':'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,First question,A\nEnglish,Grammar,Second question,B'};
  await assert.rejects(service('pin-submit',{...input,pin:'999'}),/PIN does not match/);assert.equal(fallbacks,0);
  const saved=await service('pin-submit',input);assert.equal(saved.addedCount,linkedSet?4:2);const bank=structuredClone(f.data.cbse.mcq);const retry=await service('pin-submit',input);assert.deepEqual(retry,saved);assert.deepEqual(f.data.cbse.mcq,bank);assert.deepEqual(f.data.cbse.staffAccess,access);
  for(const q of Object.values(bank.questions)){assert.equal(q.contributorId,'X:one');assert.equal(q.uploadedBy,'X:one');if(linkedSet)assert.ok(q.linkedSetId);}
 }
});
test('failed CSV recovery reports failure and leaves the bank unchanged',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const before=structuredClone(f.data);
 const db={ref:path=>{const ref=f.db.ref(path);return path==='cbse/mcq'?{...ref,transaction:async()=>{throw Error('disconnect');}}:ref;}};
 const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async()=>{throw Object.assign(Error('Database unavailable'),{code:'MCQ_DATABASE_UNAVAILABLE'});}});
 await assert.rejects(service('pin-submit',{operation:'mcq-import-csv',classId:'X',subjectId:'english',staffId:'X:one',pin:'123',verified:true,requestId:'failed_teacher_csv',csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Grammar,First question,A'}),e=>e.code==='MCQ_DATABASE_UNAVAILABLE');assert.equal(f.data.cbse.mcq,undefined);assert.deepEqual(f.data.cbse.staffAccess,before.cbse.staffAccess);assert.deepEqual(f.data.cbse.mission,before.cbse.mission);
});

test('contribution credit is staff-view protected; teacher PIN claims need Principal review and never accept spoofed points',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');await assert.rejects(f.service('credits-read',{}),/password|curtain|view/i);await assert.rejects(f.service('credits-read',{},'outsider'),/Principal/);
 const before=structuredClone(f.data.cbse.staffAccess),input={operation:'credit-claim',claimOperation:'submit',staffId:'X:one',pin:'123',kind:'vc',title:'Motivation meeting',description:'Held VC with student; register reference.',event:'motivation-meeting-1',evidenceReference:'Synthetic verified meeting register',date:'1970-01-01',studentKeys:['X:a:one'],rate:99999,requestedPoints:99999,contributorName:'Spoofed',requestId:'service_credit_claim'};
 await assert.rejects(f.service('pin-submit',{...input,pin:'999'}),/PIN/);await assert.rejects(f.service('pin-submit',{...input,claimOperation:'approve'}),/only the Principal/i);
 const result=await f.service('pin-submit',input),pending=await f.service('credits-read',{},'principal');assert.equal(pending.pendingCount,1);assert.equal(pending.members.find(m=>m.id==='X:one').total,0);assert.equal(pending.claims[0].rate,30);assert.equal(pending.claims[0].contributorName,'Synthetic Teacher');assert.ok(!JSON.stringify(pending).includes('salt'));assert.ok(!JSON.stringify(pending).includes('PRIVATE_NOTE'));
 await assert.rejects(f.service('credits-principal',{operation:'approve',claimId:result.claimId,expectedRevision:0},'outsider'),/Principal/);
 await f.service('credits-principal',{operation:'approve',claimId:result.claimId,expectedRevision:0,comment:'Verified outcome'},'principal');const approved=await f.service('credits-read',{},'principal');assert.equal(approved.members.find(m=>m.id==='X:one').total,30);assert.equal(approved.claims[0].comment,'Verified outcome');assert.equal(approved.pendingCount,0);
 const compact=await f.service('credits-read',{compact:true},'principal');assert.equal(compact.claims,undefined);assert.equal(compact.ledger,undefined);assert.deepEqual(f.data.cbse.staffAccess,before);
 const notes=await f.service('principal-notifications',{},'principal');assert.ok(notes.recent.some(n=>n.kind==='Contribution credit claims'));
});

test('score correction keeps the original evaluator for contribution credit',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'credit_origin_question',questions:[{verbatim:true,stem:'Question',answer:'B'}]},'principal'),paper=await f.service('mcq-principal',{operation:'mcq-paper',requestId:'credit_origin_paper',questionIds:made.questionIds},'principal'),base={paperId:paper.paperId,studentKey:'X:a:one',reviewed:true};await f.service('pin-submit',{...base,operation:'mcq-evaluate',staffId:'X:one',pin:'123',responses:['A'],requestId:'credit_origin_score'});await f.service('mcq-principal',{...base,operation:'mcq-evaluate',correction:true,responses:['B'],requestId:'credit_origin_correction'},'principal');const evaluation=Object.values(f.data.cbse.mcq.evaluations)[0];assert.equal(evaluation.evaluatorId,'principal');assert.equal(evaluation.originalEvaluatorId,'X:one');const summary=await f.service('credits-read',{},'principal');assert.equal(summary.members.find(m=>m.id==='X:one').breakdown.mcq.points,50);
});

test('conversation points are generated without credit approval and automatic types cannot be claimed with PIN',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');f.data.cbse.mission.conversations={thread:{context:{kind:'general'},createdAt:1000000}};f.data.cbse.mission.records.first={kind:'faculty_comment',conversationId:'thread',visibility:'general',authorId:'X:one',notes:'Student support update',updatedAt:1000000};f.data.cbse.mission.records.second={...f.data.cbse.mission.records.first,notes:'Follow-up reply'};const summary=await f.service('credits-read',{},'principal');assert.equal(summary.members.find(m=>m.id==='X:one').breakdown.conversation.points,10);assert.equal(summary.pendingCount,0);assert.equal(summary.members[0].rank,1);
 await assert.rejects(f.service('pin-submit',{operation:'credit-claim',claimOperation:'submit',staffId:'X:one',pin:'123',kind:'conversation',requestId:'locked_conversation_claim'}),/locked/);assert.equal(f.data.cbse.contributionCredits,undefined);
});

test('manual claim photos remain Principal-only while evidence-free claims and unsupported rates are rejected',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const base={operation:'credit-claim',claimOperation:'submit',staffId:'X:one',pin:'123',kind:'writing',title:'Invigilated writing',description:'Students wrote in an extra period.',event:'Writing register period one',date:'1970-01-01',studentKeys:['X:a:one'],startTime:'08:00',endTime:'08:40',requestId:'private_writing_evidence'};await assert.rejects(f.service('pin-submit',base),/evidence|photo/);const photo='data:image/jpeg;base64,/9j/2Q==',saved=await f.service('pin-submit',{...base,photo,evidenceReference:'PRIVATE_EVIDENCE_REFERENCE',requestedPoints:9999});const summary=await f.service('credits-read',{},'principal');assert.equal(summary.claims[0].requestedPoints,40);assert.ok(summary.claims[0].hasEvidence);assert.ok(!JSON.stringify(summary).includes(photo));assert.ok(!JSON.stringify(summary).includes('PRIVATE_EVIDENCE_REFERENCE'));await assert.rejects(f.service('credits-principal',{operation:'evidence',claimId:saved.claimId},'outsider'),/Principal/);const evidence=await f.service('credits-principal',{operation:'evidence',claimId:saved.claimId},'principal');assert.equal(evidence.photo,photo);const session=await f.service('view-login',{password:'synthetic-curtain'}),shared=await f.service('credits-read',{},'','ip',{viewerToken:session.viewerToken});assert.ok(!JSON.stringify(shared).includes(photo));await assert.rejects(f.service('credits-principal',{operation:'evidence',claimId:saved.claimId},'','ip',{viewerToken:session.viewerToken}),/Principal/);await f.service('credits-principal',{operation:'approve',claimId:saved.claimId,expectedRevision:0},'principal');assert.equal((await f.service('credits-read',{},'principal')).members[0].breakdown.writing.points,40);});

test('teacher new-contribution points are ignored and only Principal selects the awarded rate and basis',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const input={operation:'credit-claim',claimOperation:'submit',staffId:'X:one',pin:'123',kind:'custom',title:'New student support contribution',description:'Completed outreach and shared learning work.',event:'New outreach event',date:'1970-01-01',studentKeys:['X:a:one','X:b:two'],evidenceReference:'Private outreach register',requestId:'principal_decides_new_claim',rate:99999,proposedPoints:99999,requestedPoints:99999,awardedRate:99999};const made=await f.service('pin-submit',input),pending=await f.service('credits-read',{},'principal');assert.equal(pending.claims[0].rate,null);assert.equal(pending.claims[0].requestedPoints,null);assert.equal(pending.members[0].total,0);await assert.rejects(f.service('pin-submit',{...input,claimOperation:'approve',claimId:made.claimId,awardedRate:50}),/only the Principal/i);await assert.rejects(f.service('credits-principal',{operation:'approve',claimId:made.claimId,expectedRevision:0},'principal'),/Principal-decided/);await f.service('credits-principal',{operation:'approve',claimId:made.claimId,expectedRevision:0,awardedRate:12,awardBasis:'student-event'},'principal');const approved=await f.service('credits-read',{},'principal');assert.equal(approved.members[0].total,24);assert.equal(approved.claims[0].rate,12);assert.equal(approved.claims[0].pointsDecidedBy,'principal');assert.equal(approved.claims[0].awardedPoints,24);});

test('teacher QP save recovers disconnects before or after commit, preserving named QR copies and PIN records',async()=>{
 for(const committedBeforeDisconnect of [false,true]){
  const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const credentials=structuredClone(f.data.cbse.staffAccess),made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'qp_disconnect_question',questions:[{verbatim:true,stem:'Synthetic question',answer:'B'}]},'principal');let fallbacks=0;
  const db={ref:path=>{const ref=f.db.ref(path);return path==='cbse/mcq'?{...ref,transaction:async update=>{if(committedBeforeDisconnect)await ref.transaction(update);throw Error('disconnect');}}:ref;}},service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async(path,update)=>{assert.equal(path,'cbse/mcq');fallbacks++;return f.db.ref(path).transaction(update);}});
  const input={operation:'mcq-paper',staffId:'X:one',pin:'123',classId:'X',subjectId:'english',questionIds:made.questionIds,targetStudentKeys:['X:a:one'],targetSections:['a'],paperType:'student-specific',requestId:'qp_disconnect_save'};
  await assert.rejects(service('pin-submit',{...input,pin:'999'}),/PIN does not match/);assert.equal(fallbacks,0);const saved=await service('pin-submit',input),bank=structuredClone(f.data.cbse.mcq);assert.equal(Object.keys(bank.papers).length,1);assert.equal(bank.papers[saved.paperId].copyAssignments.length,1);assert.equal(bank.papers[saved.paperId].createdBy,'X:one');const retried=await service('pin-submit',input);assert.equal(retried.paperId,saved.paperId);assert.deepEqual(f.data.cbse.mcq,bank);assert.deepEqual(f.data.cbse.staffAccess,credentials);assert.equal(fallbacks,2);
  await f.service('disable',{staffId:'X:one'},'principal');await assert.rejects(service('pin-submit',input),/correct PIN/);
 }
});

test('teacher QP creation recovers a PIN-check disconnect before or after commit with unchanged credentials',async()=>{for(const committedBeforeDisconnect of [false,true]){const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const credentials=structuredClone(f.data.cbse.staffAccess),made=await f.service('mcq-principal',{operation:'mcq-contribute',subjectId:'english',topic:'Topic',single:true,verified:true,requestId:'pin_stage_seed_question',questions:[{verbatim:true,stem:'Synthetic question',answer:'B'}]},'principal');let recovered=0;const db={ref:path=>{const ref=f.db.ref(path);return path.startsWith('cbse/staffAttempts/')?{...ref,transaction:async update=>{if(committedBeforeDisconnect)await ref.transaction(update);throw Error('disconnect');}}:ref;}},service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async(path,update)=>{assert.ok(path.startsWith('cbse/staffAttempts/'));recovered++;return f.db.ref(path).transaction(update);}});const saved=await service('pin-submit',{operation:'mcq-paper',staffId:'X:one',pin:'123',classId:'X',subjectId:'english',questionIds:made.questionIds,requestId:'pin_stage_save_paper'});assert.ok(saved.paperId);assert.equal(recovered,6);assert.equal(Object.keys(f.data.cbse.mcq.papers).length,1);assert.deepEqual(f.data.cbse.staffAccess,credentials);assert.equal(Object.keys(f.data.cbse.staffAttempts||{}).length,0);}});
test('PIN-stage disconnect recovery keeps the eight-wrong-attempt limit and rejects a later correct PIN',async()=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const db={ref:path=>{const ref=f.db.ref(path);return path.startsWith('cbse/staffAttempts/')?{...ref,transaction:async update=>{await ref.transaction(update);throw Error('disconnect');}}:ref;}},service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:(path,update)=>f.db.ref(path).transaction(update)});for(let i=0;i<8;i++)await assert.rejects(service('pin-submit',{operation:'mcq-paper',staffId:'X:one',pin:'999'},'','pin-recovery-ip'),e=>e.status===401);await assert.rejects(service('pin-submit',{operation:'mcq-paper',staffId:'X:one',pin:'123'},'','pin-recovery-ip'),e=>e.status===429);assert.equal(f.data.cbse.mcq,undefined);});
test('PIN database failure reports a specific unavailable response and prevents all MCQ saves',async t=>{const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const db={ref:path=>{const ref=f.db.ref(path);return path.startsWith('cbse/staffAttempts/')?{...ref,transaction:async()=>{throw Error('disconnect');}}:ref;}};t.mock.method(console,'error',()=>{});const service=createStaffService({db,auth:f.auth,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:async()=>{throw Object.assign(Error('unavailable'),{code:'MCQ_DATABASE_UNAVAILABLE'});}});await assert.rejects(service('pin-submit',{operation:'mcq-paper',staffId:'X:one',pin:'123'}),e=>e.status===503&&/PIN verification could not reach/.test(e.message));assert.equal(f.data.cbse.mcq,undefined);});

test('Mission exclusions preserve school PINs and Roll Call eligibility, while Michi remains eligible',async()=>{
 const {service,data}=fixture();
 data.cbse.mission.staff={removed:{name:'MS. IPI RIBA',designation:'PGT-Chemistry',kind:'other_support',wing:'secondary',status:'active'},keep:{name:'MR. MICHI LODER',designation:'PGT-Physics',kind:'other_support',wing:'secondary',status:'active'}};
 await service('set-pin',{staffId:'support:removed',pin:'123456'},'principal');
 await service('set-pin',{staffId:'support:keep',pin:'654321'},'principal');
 const directory=await service('directory');assert.ok(!directory.staff.some(p=>p.id==='support:removed'));assert.ok(directory.staff.some(p=>p.id==='support:keep'));
 await assert.rejects(service('login',{staffId:'support:removed',pin:'123456'},'','excluded'),/not part of the Mission/);
 await assert.rejects(service('pin-submit',{staffId:'support:removed',pin:'123456',operation:'news-create'},'','excluded-submit'),/not part of the Mission/);
 assert.ok((await service('login',{staffId:'support:keep',pin:'654321'},'','kept')).customToken);
 assert.equal(data.cbse.staffAccess['support:removed'].enabled,true);
 const school=await service('chamber-principal',{operation:'read'},'principal');assert.equal(school.staff['support:removed'].name,'MS. IPI RIBA');
});


test('Mission PIN selector lists Ganga once and retains both existing PIN records',async()=>{
 const {service,data}=fixture();
 data.cbse.facultyDraft.classes.XII.teachers.ganga={name:'LAISHRAM GANGA DEVI',designation:'PGT-Chemistry',status:'active'};
 data.cbse.mission.staff={ganga:{name:'MS. L. GANGA DEVI',designation:'PGT-Chemistry',status:'active',kind:'other_support'}};
 await service('set-pin',{staffId:'XII:ganga',pin:'654321'},'principal');
 const before=JSON.stringify(data.cbse.staffAccess),directory=await service('directory');
 assert.deepEqual(directory.staff.filter(p=>/GANGA/.test(p.name)).map(p=>p.id),['XII:ganga']);
 assert.equal(JSON.stringify(data.cbse.staffAccess),before);
});


test('PPC links Ganga’s duplicate profiles to her existing PIN account',async()=>{
 const {service,data}=fixture();
 data.cbse.facultyDraft.classes.XII.teachers.ganga={name:'LAISHRAM GANGA DEVI',designation:'PGT-Chemistry',status:'active'};
 data.cbse.mission.staff={ganga:{name:'MS. L. GANGA DEVI',designation:'PGT-Chemistry',status:'active',kind:'other_support'}};
 await service('set-pin',{staffId:'XII:ganga',pin:'123'},'principal');
 data.cbse.chamber={ppc2027:{published:true,sections:{
  'XI A':{coStaffId:'support:ganga',daily:{'2026-12-31':7}}
 },staffStatus:{'support:ganga':{registration:'yes',revision:2}}}};
 const board=await service('task-principal',{operation:'ppc-read'},'principal');
 const row=board.teachers.find(person=>person.serial===13);
 assert.equal(row.id,'XII:ganga');
 assert.equal(row.revision,2);
 assert.deepEqual(board.sections[0].classTeachers,[{id:'XII:ganga',name:'LAISHRAM GANGA DEVI',role:'Co-CT'}]);
 assert.equal(board.sections[0].daily['2026-12-31'],7);
 data.cbse.mission.staffContacts={'support:ganga':{mobile:'+91 98765 43210'}};
 const contact={operation:'ppc-class-contact',className:'XI A',staffId:row.id};
 await assert.rejects(service('task-read',contact),/staff viewing password/i);
 const {viewerToken}=await service('view-login',{password:'synthetic-curtain'});
 assert.deepEqual(await service('task-read',contact,'','ppc-contact',{viewerToken}),{phone:'+919876543210'});
 delete data.cbse.mission.staffContacts;
 data.cbse.mission.staff.ganga.phone='9876543210';
 assert.deepEqual(await service('task-read',contact,'','ppc-contact',{viewerToken}),{phone:'9876543210'});
 await assert.rejects(service('task-read',{...contact,className:'XII A'},'','ppc-contact',{viewerToken}),/assigned CT or Co-CT/);
 const saved=await service('pin-submit',{operation:'task-manager',taskOperation:'ppc-staff-save',
  staffId:row.id,pin:'123',registration:'yes',revision:row.revision},'','ppc-ganga',{viewerToken});
 assert.equal(saved.teachers.find(person=>person.serial===13).registration,'yes');
 assert.equal(data.cbse.chamber.ppc2027.staffStatus['support:ganga'].revision,2);
});


test('PPC bulk call links show saved CT and Co-CT numbers only to authorised viewers',async()=>{
 const {service,data}=fixture();
 data.cbse.mission.staff={
  munya:{name:'MS. M.T. MUNYA',designation:'TGT-English',status:'active',kind:'other_support'},
  suraj:{name:'MR. SURAJ DAHAL',designation:'TGT-Sanskrit',status:'active',kind:'other_support'}
 };
 data.cbse.chamber={ppc2027:{published:true,sections:{'VI A':{staffId:'support:munya',coStaffId:'support:suraj'}}}};
 data.cbse.mission.staffContacts={'support:munya':{mobile:'9876500003'}};
 const request={operation:'ppc-class-contacts'};
 await assert.rejects(service('task-read',request),/staff viewing password/i);
 const {viewerToken}=await service('view-login',{password:'synthetic-curtain'});
 const expected={contacts:{'support:munya':'9876500003','support:suraj':''}};
 assert.deepEqual(await service('task-read',request,'','ppc-contacts',{viewerToken}),expected);
 assert.deepEqual(await service('task-principal',request,'principal'),expected);
});

test('PPC links Sushil PRT aliases without using the PGT account',async()=>{
 const {service,data}=fixture();
 data.cbse.facultyDraft.classes.XII.teachers.physics={name:'MR. SUSHIL KUMAR',designation:'PGT-Physics',status:'active'};
 data.cbse.mission.staff={
  sushil:{name:'MR. SUSHIL',designation:'PRT',status:'active',kind:'prt'},
  sushilyadav:{name:'MR. SUSHIL YADAV',designation:'PRT',status:'active',kind:'prt'}
 };
 await service('set-pin',{staffId:'support:sushilyadav',pin:'123'},'principal');
 delete data.cbse.staffAccess['support:sushil'];
 const board=await service('task-principal',{operation:'ppc-read'},'principal');
 const row=board.teachers.find(person=>person.serial===55);
 assert.equal(row.id,'support:sushilyadav');
 assert.equal(board.teachers.find(person=>person.serial===9).id,'XII:physics');
 const {viewerToken}=await service('view-login',{password:'synthetic-curtain'});
 const saved=await service('pin-submit',{operation:'task-manager',taskOperation:'ppc-staff-save',
  staffId:row.id,pin:'123',registration:'yes',revision:row.revision},'','ppc-sushil',{viewerToken});
 assert.equal(saved.teachers.find(person=>person.serial===55).registration,'yes');
});

test('PPC accepts Bamang Meha’s active PIN from her legacy spelling profile',async()=>{
 const {service,data}=fixture();
 data.cbse.mission.staff={
  meha:{name:'BAMANG MEHA',designation:'Counsellor',status:'active',kind:'counsellor'},
  oldmeha:{name:'MS. DAMIANG MEHA',designation:'Counsellor',status:'active',kind:'counsellor'}
 };
 await service('set-pin',{staffId:'support:oldmeha',pin:'123'},'principal');
 delete data.cbse.staffAccess['support:meha'];
 const board=await service('task-principal',{operation:'ppc-read'},'principal');
 const row=board.teachers.find(person=>person.serial===44);
 assert.equal(row.id,'support:oldmeha');
 const report=await service('task-principal',{operation:'ppc-pin-check'},'principal');
 assert.ok(!report.issues.some(issue=>issue.name===row.name));
 assert.ok(report.issues.some(issue=>issue.status==='No linked staff profile'));

 const {viewerToken}=await service('view-login',{password:'synthetic-curtain'});
 const saved=await service('pin-submit',{operation:'task-manager',taskOperation:'ppc-staff-save',
  staffId:row.id,pin:'123',registration:'yes',revision:row.revision},'','ppc-meha',{viewerToken});
 assert.equal(saved.teachers.find(person=>person.serial===44).registration,'yes');
});

test('Principal-only mock cleanup requires confirmation and never exposes private archives to staff',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const {publishedReporting}=await import('../cbse-reporting-model.js'),form=publishedReporting(null),answers=Object.fromEntries(form.groups.morning.map(q=>[q.id,'yes']));
 const payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',workflowVersion:3,formVersion:form.version,undertaking:true,wing:'secondary',period:'morning',reported:'yes',answers};await f.service('pin-submit',payload,'','cleanup',session);
 const [id,r]=Object.entries(f.data.cbse.rollCall.reports)[0],deletion={rollOperation:'report-delete',reportId:id,expectedUpdatedAt:r.updatedAt,expectedSubmittedAt:r.submittedAt,confirmDelete:true};
 await assert.rejects(f.service('pin-submit',{...payload,...deletion},'','cleanup',session),/Principal/);await assert.rejects(f.service('roll-call-principal',deletion,'outsider'),/Principal/);await f.service('roll-call-principal',deletion,'principal');assert.equal(f.data.cbse.rollCall.reports[id],undefined);assert.ok(f.data.cbse.rollCall.deletedRecords);
 const read=await f.service('roll-call-read',{},'','cleanup',session);assert.equal(read.rollCall.deletedRecords,undefined);
 const next=await f.service('pin-submit',payload,'','cleanup',session);assert.equal(next.rollCall.deletedRecords,undefined);assert.equal(Object.keys(next.rollCall.reports).length,1);
});

for(const afterCommit of [false,true])test('Bharat Lal Meena leave save recovers a disconnect '+(afterCommit?'after':'before')+' commit without duplicate dates',async()=>{
 const f=fixture();f.data.cbse.facultyDraft.classes.X.teachers.one.name='MR. BHARAT LAL MEENA';await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const original=structuredClone(f.data.cbse.staffAccess['X:one']);const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};let recoveries=0;
 const db={ref:path=>{const ref=f.db.ref(path);return path==='cbse'?{...ref,transaction:async update=>{if(afterCommit)await ref.transaction(update);throw Error('disconnect');}}:ref;}};
 const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret,restTransaction:(path,update)=>{recoveries++;return f.db.ref(path).transaction(update);}}),{publishedReporting}=await import('../cbse-reporting-model.js'),{rollToday}=await import('../cbse-roll-call-model.js'),form=publishedReporting(null),payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'advance-leave-save',requestId:'meena_leave_retry_123',workflowVersion:3,formVersion:form.version,undertaking:true,wing:'secondary',dates:[rollToday(1000000)],leaveKind:'Earned leave (EL)',answers:Object.fromEntries(form.groups.advanceLeave.map(q=>[q.id,'yes']))};
 const result=await service('pin-submit',payload,'','meena-retry',session);assert.equal(result.ok,true);assert.equal(recoveries,1);assert.equal(Object.keys(f.data.cbse.rollCall.advanceLeaves).length,1);assert.equal(Object.values(f.data.cbse.rollCall.advanceLeaves)[0].name,'MR. BHARAT LAL MEENA');assert.equal(f.data.cbse.rollCall.revision,1);
 await service('pin-submit',payload,'','meena-retry',session);assert.equal(Object.keys(f.data.cbse.rollCall.advanceLeaves).length,1);assert.equal(f.data.cbse.rollCall.revision,1);assert.deepEqual(f.data.cbse.staffAccess['X:one'],original);
 await assert.rejects(service('pin-submit',{...payload,dates:['1970-01-02']},'','meena-retry',session),/already used/);assert.equal(Object.keys(f.data.cbse.rollCall.advanceLeaves).length,1);
});

test('instant first-half leave stays morning-excused after a fresh public directory read',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},{publishedReporting}=await import('../cbse-reporting-model.js'),{rollStaffStatus}=await import('../cbse-roll-call-status.js'),form=publishedReporting(null);
 await f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',workflowVersion:4,formVersion:form.version,undertaking:true,wing:'secondary',period:'morning',reported:'no',leaveType:'half',halfDay:'first',answers:Object.fromEntries(form.groups.leave.map(q=>[q.id,'yes']))},'','instant-half-read',session);
 const read=await f.service('roll-call-read',{},'','instant-half-read',session),record=Object.values(read.rollCall.reports)[0];assert.equal(record.workflowVersion,4);assert.equal(record.answers,undefined);const person=rollStaffStatus(read,'secondary').find(p=>p.ids.includes('X:one'));assert.equal(person.morningExcused,true);assert.equal(person.afternoonLeave,false);assert.equal(person.afternoon,undefined);
});


test('page-specific notifications separate active items, seen history, counts and acknowledgements',async()=>{
 const f=fixture();f.data.cbse.teamNews={posts:{news:{authorName:'Mission Teacher',text:'Mission-only update',createdAt:1000}}};f.data.cbse.rollCall={reports:{rc:{name:'Chamber Teacher',date:'1970-01-01',period:'morning',status:'pending',submittedAt:1000}}};f.data.cbse.chamber={podcasts:{posts:{video:{published:{title:'Staff guidance',version:1},updatedAt:1000}},acks:{video:{1:{'X:one':{name:'Podcast Teacher',acknowledgedAt:1000,version:1}}}}}};
 const mission=await f.service('principal-notifications',{scope:'mission'},'principal'),chamber=await f.service('principal-notifications',{scope:'chamber'},'principal');assert.equal(mission.pendingCount,0);assert.equal(chamber.pendingCount,1);assert.equal(chamber.news.length,0);assert.ok(chamber.recent.some(r=>r.kind==='Podcast viewing reports'));assert.ok(!JSON.stringify(mission).includes('Chamber Teacher'));assert.ok(!JSON.stringify(chamber).includes('Mission-only update'));
 const m=mission.news[0],c=chamber.pending[0];await f.service('principal-notifications',{scope:'mission',operation:'seen',key:m.key,version:m.version},'principal');await assert.rejects(f.service('principal-notifications',{scope:'chamber',operation:'seen',key:m.key,version:m.version},'principal'),/changed|no longer/);
 await f.service('principal-notifications',{scope:'chamber',operation:'seen',key:c.key,version:c.version},'principal');assert.equal(f.data.cbse.rollCall.reports.rc.status,'pending');assert.equal((await f.service('principal-notifications',{scope:'chamber'},'principal')).pendingCount,0);
 delete f.data.cbse.teamNews.posts.news;delete f.data.cbse.rollCall.reports.rc;
 const mh=await f.service('principal-notifications',{scope:'mission',includeSeen:true},'principal'),ch=await f.service('principal-notifications',{scope:'chamber',includeSeen:true},'principal');assert.ok(!mh.archivedSeen.some(r=>r.key===m.key));assert.ok(!mh.archivedSeen.some(r=>r.key===c.key));assert.ok(!ch.archivedSeen.some(r=>r.key===c.key));assert.ok(!ch.archivedSeen.some(r=>r.key===m.key));
 await assert.rejects(f.service('principal-notifications',{scope:'other'},'principal'),e=>e.status===400);await assert.rejects(f.service('principal-notifications',{scope:'chamber'},'outsider'),/Principal/);
});

test('current morning answers require own PIN to read/edit and stay locked after approval and Principal correction',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const v=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:v.viewerToken},{publishedReporting}=await import('../cbse-reporting-model.js'),form=publishedReporting(null),payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',workflowVersion:5,formVersion:form.version,undertaking:true,wing:'secondary',period:'morning',morningMode:'present',reported:'yes',leaveType:'none',answers:Object.fromEntries(form.groups.morningPresent.map(q=>[q.id,'yes']))};await f.service('pin-submit',payload,'','morning-current',session);const publicRead=await f.service('roll-call-read',{},'','morning-current',session),id=Object.keys(publicRead.rollCall.reports)[0];assert.equal(publicRead.rollCall.reports[id].answers,undefined);await assert.rejects(f.service('pin-submit',{...payload,pin:'999',rollOperation:'read'},'','morning-current',session),/PIN/);const own=await f.service('pin-submit',{...payload,rollOperation:'read'},'','morning-current',session);assert.ok(own.rollCall.reports[id].answers);
 await f.service('pin-submit',{...payload,answers:{...payload.answers,morning_register:'no'},answerComments:{morning_register:'The replacement register is not ready.'}},'','morning-current',session);assert.equal(f.data.cbse.rollCall.reports[id].revision,2);await f.service('roll-call-principal',{rollOperation:'approve',reportId:id},'principal');await assert.rejects(f.service('pin-submit',payload,'','morning-current',session),/approved/);const r=f.data.cbse.rollCall.reports[id],correction={rollOperation:'report-edit',reportId:id,expectedUpdatedAt:r.updatedAt,expectedSubmittedAt:r.submittedAt,answers:payload.answers,answerComments:{}};await assert.rejects(f.service('pin-submit',{...payload,...correction},'','morning-current',session),/Principal/);await f.service('roll-call-principal',correction,'principal');await assert.rejects(f.service('pin-submit',payload,'','morning-current',session),/approved/);assert.ok(f.data.cbse.rollCall.reportEdits);assert.equal((await f.service('roll-call-read',{},'','morning-current',session)).rollCall.reportEdits,undefined);
});

test('movement opens directly without viewing password while PIN and Principal approval remain required',async()=>{
 const {service,data}=fixture();await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');
 const open=await service('movement-read');assert.equal(open.ok,true);assert.ok(open.staff['X:one']);
 const input={operation:'movement',staffId:'X:one',pin:'654321',movementOperation:'submit',requestId:'direct_request',date:'1970-01-01',wing:open.staff['X:one'].wing,purpose:'PRIVATE_MOVEMENT_PURPOSE',from:'06:00',to:'07:00',freeTime:'yes',comment:'PRIVATE_MOVEMENT_REMARK',undertaking:true};
 await assert.rejects(service('pin-submit',{...input,pin:'000000'}),/PIN/);
 const saved=await service('pin-submit',input);assert.equal(saved.ok,true);const id='movement_direct_request';assert.equal(saved.movements.requests[id].status,'pending');
 const publicView=await service('movement-read');assert.equal(publicView.movements.requests[id].status,'pending');assert.ok(!JSON.stringify(publicView).includes('PRIVATE_MOVEMENT'));assert.ok(!JSON.stringify(publicView).includes('displayPIN'));
 const own=await service('pin-submit',{operation:'movement',staffId:'X:one',pin:'654321',movementOperation:'read'});assert.equal(own.movements.requests[id].purpose,input.purpose);
 await assert.rejects(service('movement-principal',{movementOperation:'read'},'outsider'),/Principal/);
 await assert.rejects(service('pin-submit',{operation:'movement',staffId:'X:one',pin:'654321',movementOperation:'approve',id,actionId:'approve_direct',expectedRevision:1}),/Principal/);
 assert.equal(data.cbse.chamber.movements.requests[id].status,'pending');
 assert.equal((await service('roll-call-read')).ok,true);
});

test('movement approval PIN can be delegated only by Principal and revocation blocks it immediately',async()=>{
 const {service,data}=fixture();data.cbse.facultyDraft.classes.X.teachers.senior={name:'MRS. E.T. ZIRDO',designation:'PGT-English',status:'active'};
 await service('set-pin',{staffId:'X:one',pin:'654321'},'principal');await service('set-pin',{staffId:'X:senior',pin:'321'},'principal');
 let current=await service('movement-principal',{movementOperation:'read'},'principal');assert.ok(current.movements.delegationSettings.some(p=>p.id==='X:senior'));
 const permit={movementOperation:'delegation-save',expectedStoreRevision:0,actionId:'delegate_service',delegations:[{id:'X:senior',enabled:true,until:'1970-01-01'}]};
 await assert.rejects(service('pin-submit',{operation:'movement',staffId:'X:senior',pin:'321',...permit}),/Principal/);current=await service('movement-principal',permit,'principal');assert.equal(current.movements.approvers.length,1);
 await service('pin-submit',{operation:'movement',staffId:'X:one',pin:'654321',movementOperation:'submit',requestId:'delegated_request',date:'1970-01-01',wing:'secondary',purpose:'Private movement detail',from:'06:00',to:'07:00',freeTime:'yes',undertaking:true});
 const read=await service('pin-submit',{operation:'movement',staffId:'X:senior',pin:'321',movementOperation:'review-read'});assert.equal(read.movements.approvalAccess,true);assert.equal(read.movements.requests.movement_delegated_request.purpose,'Private movement detail');
 const approved=await service('pin-submit',{operation:'movement',staffId:'X:senior',pin:'321',movementOperation:'approve',id:'movement_delegated_request',expectedRevision:1,actionId:'delegate_approve'});assert.equal(approved.movements.requests.movement_delegated_request.approvedBy,'X:senior');
 await service('movement-principal',{...permit,actionId:'delegate_revoke',expectedStoreRevision:approved.movements.revision,delegations:[]},'principal');await assert.rejects(service('pin-submit',{operation:'movement',staffId:'X:senior',pin:'321',movementOperation:'review-read'}),/not permitted/);
});

test('Avinash and Bibek use their separate selected-name PINs without resetting credentials',async()=>{
 const {service,data}=fixture();data.cbse.facultyDraft.classes.X.teachers.avinash={name:'MR. AVINASH SINGH',designation:'Computer Instructor-1',subjects:'AI',status:'active'};data.cbse.mission.staff.bibek={name:'BIBEK KUMAR DUBEY',kind:'other_support',status:'active'};
 await service('set-pin',{staffId:'X:avinash',pin:'357'},'principal');const owner=structuredClone(data.cbse.staffAccess['X:avinash']);data.cbse.staffAccess['support:bibek']={...await hashPIN('468'),enabled:true,version:'legacy-bibek'};const old=structuredClone(data.cbse.staffAccess['support:bibek']);
 const directory=await service('directory');assert.equal(directory.staff.filter(p=>/AVINASH|BIBEK/i.test(p.name)).length,2);assert.equal(directory.staff.find(p=>/AVINASH/i.test(p.name)).id,'X:avinash');
 await assert.rejects(service('login',{staffId:'support:bibek',pin:'357'}),/correct PIN/);const login=await service('login',{staffId:'support:bibek',pin:'468'});assert.equal(JSON.parse(login.customToken).staffId,'support:bibek');
 const own=await service('pin-submit',{operation:'movement',movementOperation:'read',staffId:'support:bibek',pin:'468'});assert.equal(own.ok,true);await assert.rejects(service('pin-submit',{operation:'movement',movementOperation:'read',staffId:'support:bibek',pin:'357'}),/PIN/);assert.deepEqual(data.cbse.staffAccess['X:avinash'],owner);assert.deepEqual(data.cbse.staffAccess['support:bibek'],old);
});

test('credit read includes existing saved question and QP preparation, replaced by own evaluation without exposing question data',async()=>{
 const {service,data}=fixture();data.cbse.mcq={questions:{QEN001:{id:'QEN001',contributorId:'X:one',createdAt:1,stem:'PRIVATE_SOURCE_QUESTION',image:'PRIVATE_SOURCE_IMAGE'}},papers:{QPEN001:{id:'QPEN001',createdBy:'X:one',createdAt:2,questionIds:['QEN001'],questions:[{id:'QEN001',stem:'PRIVATE_SOURCE_QUESTION'}]}},evaluations:{}};
 let summary=await service('credits-read',{},'principal');assert.equal(summary.members.find(m=>m.id==='X:one').total,6);assert.ok(!JSON.stringify(summary).includes('PRIVATE_SOURCE'));
 data.cbse.mcq.evaluations.saved={paperId:'QPEN001',studentKey:'X:a:one',evaluatorId:'X:one',score:0,maximum:1,evaluatedAt:3,photo:'PRIVATE_EVALUATION_PHOTO'};summary=await service('credits-read',{},'principal');assert.equal(summary.members.find(m=>m.id==='X:one').total,50);assert.ok(!JSON.stringify(summary).includes('PRIVATE_'));
});

test('Chamber movement notifications retain pending status on Seen and disappear after source deletion',async()=>{
 const f=fixture();f.data.cbse.chamber={movements:{requests:{move:{id:'move',name:'Movement Teacher',staffId:'X:one',date:'1970-01-01',from:'06:00',to:'07:00',status:'pending',submittedAt:1000,updatedAt:1000,purpose:'PRIVATE_MOVEMENT_PURPOSE',comment:'PRIVATE_MOVEMENT_COMMENT'}}}};
 const result=await f.service('principal-notifications',{scope:'chamber'},'principal'),item=result.pending.find(n=>n.kind==='Movement approvals');assert.ok(item);assert.ok(!JSON.stringify(result).includes('PRIVATE_MOVEMENT'));
 await f.service('principal-notifications',{scope:'chamber',operation:'seen',key:item.key,version:item.version},'principal');assert.equal(f.data.cbse.chamber.movements.requests.move.status,'pending');delete f.data.cbse.chamber.movements.requests.move;
 const after=await f.service('principal-notifications',{scope:'chamber',includeSeen:true},'principal');assert.equal(after.archivedSeen.length,0);assert.equal(after.pending.length,0);assert.equal(after.recent.length,0);
});

test('credit reads reuse unchanged versions, detect new work immediately and never cache Principal authorization',async()=>{
 const f=fixture();for(const node of ['draft','facultyDraft','mission'])f.data.cbse[node].revision=1;const picture='x'.repeat(100000);f.data.cbse.mission.studentPhotos={s:{data:picture}};f.data.cbse.mcq={revision:1,questions:{QEN001:{id:'QEN001',contributorId:'X:one',image:picture,stem:'Question text',createdAt:1}},papers:{QPEN001:{id:'QPEN001',createdBy:'X:one',questionIds:['QEN001'],questions:[{id:'QEN001',image:picture}],createdAt:2}},evaluations:{}};f.data.cbse.teamNews={revision:1,posts:{}};f.data.cbse.contributionCredits={revision:1,claims:{}};
 let downloaded=0;const sourceReads={};const db={ref:path=>{const ref=f.db.ref(path);return {...ref,get:async()=>{const snapshot=await ref.get(),value=snapshot.val();downloaded+=Buffer.byteLength(JSON.stringify(value)??'null');sourceReads[path]=(sourceReads[path]||0)+1;return {val:()=>value};}};}};const service=createStaffService({db,auth:f.auth,now:()=>1000000,displayKey:Buffer.alloc(32,7),viewSecret});const stored=structuredClone(f.data);const first=await service('credits-read',{},'principal'),initialBytes=downloaded;
 for(let i=0;i<5;i++)assert.deepEqual(await service('credits-read',{},'principal'),first);const repeatedBytes=downloaded-initialBytes;assert.ok(repeatedBytes<initialBytes*.01,`Repeated reads used ${repeatedBytes} vs initial ${initialBytes} bytes`);assert.equal(sourceReads['cbse/mcq/questions'],1);assert.equal(first.members.find(m=>m.id==='X:one').total,6);assert.deepEqual(f.data,stored);
 f.data.cbse.mcq.questions.QEN002={id:'QEN002',contributorId:'X:one',createdAt:3};f.data.cbse.mcq.revision++;assert.equal((await service('credits-read',{},'principal')).members.find(m=>m.id==='X:one').total,7);assert.equal(sourceReads['cbse/mcq/questions'],2);f.data.cbse.adminUid='different-principal';await assert.rejects(service('credits-read',{},'principal'),/Principal/);
});
test('warm read caches do not bypass an expired staff viewing session or revive deleted notifications',async()=>{
 const f=fixture();for(const node of ['draft','facultyDraft','mission'])f.data.cbse[node].revision=1;f.data.cbse.rollCall={revision:1,reports:{r:{name:'Teacher',date:'1970-01-01',period:'morning',status:'pending',submittedAt:1000}}};const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};await f.service('credits-read',{},'','ip',session);f.data.cbse.viewAccess={salt:'changed-view-salt',hash:scryptSync('new-curtain','changed-view-salt',64).toString('hex')};await assert.rejects(f.service('credits-read',{},'','ip',session),/viewing password/);
 const notifications=await f.service('principal-notifications',{scope:'chamber'},'principal'),item=notifications.pending[0];await f.service('principal-notifications',{scope:'chamber'},'principal');await f.service('principal-notifications',{scope:'chamber',operation:'seen',key:item.key,version:item.version},'principal');assert.equal(f.data.cbse.rollCall.reports.r.status,'pending');delete f.data.cbse.rollCall.reports.r;f.data.cbse.rollCall.revision++;const after=await f.service('principal-notifications',{scope:'chamber',includeSeen:true},'principal');assert.equal(after.pending.length,0);assert.equal(after.archivedSeen.length,0);
});
test('remembered viewing has no app expiry, works across pages, and stops when the password changes',async()=>{
 const f=fixture(),login=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:login.viewerToken},saved=Object.values(f.data.cbse.viewSessions)[0];assert.equal(saved.version,2);assert.equal(saved.expiresAt,undefined);assert.ok(saved.secretVersion);assert.ok(!JSON.stringify(saved).includes('synthetic-curtain'));
 const later=createStaffService({db:f.db,auth:f.auth,now:()=>1000000+30*365*86400000,displayKey:Buffer.alloc(32,7),viewSecret});for(const action of ['view-version','roll-call-read','chamber-read','office-staff-read'])await later(action,{accessOnly:true},'','remembered-browser',session);
 f.data.cbse.viewAccess={salt:'rotated-salt',hash:scryptSync('new-view-password','rotated-salt',64).toString('hex')};for(const action of ['view-version','roll-call-read','chamber-read','office-staff-read'])await assert.rejects(later(action,{accessOnly:true,requireViewing:true},'','remembered-browser',session),error=>error.status===401&&error.curtainRequired===true);
 const fresh=await later('view-login',{password:'new-view-password'});await later('roll-call-read',{},'','remembered-browser',{viewerToken:fresh.viewerToken});await later('view-logout',{},'','remembered-browser',{viewerToken:fresh.viewerToken});await assert.rejects(later('view-version',{accessOnly:true},'','remembered-browser',{viewerToken:fresh.viewerToken}),/viewing password/);
});
test('still-valid legacy viewing cookies upgrade without another password prompt',async()=>{
 const f=fixture(),token='a'.repeat(64),key=createHash('sha256').update(token).digest('hex');f.data.cbse.viewSessions={[key]:{createdAt:900000,expiresAt:2000000}};await f.service('view-version',{accessOnly:true},'','legacy',{viewerToken:token});assert.equal(f.data.cbse.viewSessions[key].version,2);assert.ok(f.data.cbse.viewSessions[key].secretVersion);
 const expired='b'.repeat(64),expiredKey=createHash('sha256').update(expired).digest('hex');f.data.cbse.viewSessions[expiredKey]={createdAt:1,expiresAt:2};await assert.rejects(f.service('view-version',{accessOnly:true},'','legacy',{viewerToken:expired}),/viewing password/);
});
test('Leave/OD revert and PIN resubmission update one shared record and keep review history private',async()=>{
 const f=fixture();await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};const form=(await f.service('roll-call-read',{},'','leave-test',session)).reporting,answers=Object.fromEntries(form.groups.advanceLeave.map(q=>[q.id,'yes'])),payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'advance-leave-save',requestId:'leave_revert_service',workflowVersion:3,undertaking:true,leaveKind:'OD outside',formVersion:form.version,wing:'secondary',dates:['1970-01-02'],answers};
 await f.service('pin-submit',payload,'','leave-test',session);const [id]=Object.keys(f.data.cbse.rollCall.advanceLeaves);await f.service('roll-call-principal',{rollOperation:'advance-leave-revert',leaveId:id,expectedRevision:1,reviewComment:'Include the next duty day.'},'principal');const returned=await f.service('roll-call-read',{},'','leave-test',session);assert.equal(returned.rollCall.advanceLeaves[id].status,'returned');assert.equal(returned.rollCall.advanceLeaves[id].reviewComment,'Include the next duty day.');assert.equal(returned.rollCall.advanceLeaves[id].history,undefined);
 await assert.rejects(f.service('pin-submit',{...payload,rollOperation:'advance-leave-resubmit',leaveId:id,expectedRevision:2,requestId:'leave_resubmit_service',dates:['1970-01-02','1970-01-03'],pin:'999'},'','leave-test',session),/PIN/);const corrected={...payload,rollOperation:'advance-leave-resubmit',leaveId:id,expectedRevision:2,requestId:'leave_resubmit_service',dates:['1970-01-02','1970-01-03']};await f.service('pin-submit',corrected,'','leave-test',session);await f.service('pin-submit',corrected,'','leave-test',session);assert.equal(Object.keys(f.data.cbse.rollCall.advanceLeaves).length,1);assert.equal(f.data.cbse.rollCall.advanceLeaves[id].revision,3);assert.equal(f.data.cbse.rollCall.advanceLeaves[id].history[2].status,'returned');
});

test('Roll Call records without approval and accepts Principal-only comments on the same record',async()=>{
 const f=fixture(),{ROLL_CHECKS}=await import('../cbse-roll-call-model.js');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken};
 const payload={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'yes',answers:Object.fromEntries(ROLL_CHECKS.map(([k])=>[k,'yes']))};
 const submitted=await f.service('pin-submit',payload,'','direct-rc',session),[reportId,r]=Object.entries(submitted.rollCall.reports)[0];assert.equal(r.status,'recorded');assert.equal(r.approvalRequired,false);
 const input={rollOperation:'report-comment',reportId,expectedUpdatedAt:r.updatedAt,expectedSubmittedAt:r.submittedAt,comment:'Thank you. Please update the register.'};
 await assert.rejects(f.service('roll-call-principal',input,'outsider'),/Principal/);await assert.rejects(f.service('pin-submit',{...payload,...input},'','direct-rc',session),/Principal/);
 const reviewed=await f.service('roll-call-principal',input,'principal');assert.equal(reviewed.rollCall.reports[reportId].status,'recorded');assert.equal(Object.values(reviewed.rollCall.reports[reportId].principalComments)[0].text,input.comment);
 const board=await f.service('roll-call-read',{},'','direct-rc',session);assert.equal(Object.values(board.rollCall.reports[reportId].principalComments)[0].text,input.comment);assert.equal(board.rollCall.reports[reportId].answers,undefined);
});

test('Principal holds require Principal access, save held attendance, and cannot be cleared by staff',async()=>{
 const f=fixture(),{ROLL_CHECKS}=await import('../cbse-roll-call-model.js');await f.service('set-pin',{staffId:'X:one',pin:'123'},'principal');const view=await f.service('view-login',{password:'synthetic-curtain'}),session={viewerToken:view.viewerToken},hold={rollOperation:'principal-hold',targetMode:'selected',wing:'secondary',targets:['X:one'],remark:'Meet Principal for NOC'};
 await assert.rejects(f.service('roll-call-principal',hold,'outsider'),/Principal/);await assert.rejects(f.service('pin-submit',{operation:'roll-call',staffId:'X:one',pin:'123',...hold},'','hold-test',session),/Only the Principal/);
 const held=await f.service('roll-call-principal',hold,'principal'),[holdId]=Object.keys(held.rollCall.objections),morning={operation:'roll-call',staffId:'X:one',pin:'123',rollOperation:'report',wing:'secondary',period:'morning',reported:'yes',answers:Object.fromEntries(ROLL_CHECKS.map(([key])=>[key,'yes']))};
 const reported=await f.service('pin-submit',morning,'','hold-test',session);assert.equal(Object.values(reported.rollCall.reports)[0].status,'recorded');assert.equal(reported.rollCall.objections[holdId].remark,hold.remark);
 const {AFTERNOON_QUESTIONS}=await import('../cbse-afternoon-checklist.js');
 const answers=Object.fromEntries(AFTERNOON_QUESTIONS.map(q=>[q.id,q.type==='text'?'synthetic '.repeat(50).trim():'yes']));
 const payload={...morning,period:'afternoon',answers:{...answers,afternoon_check_1:'no'},answerComments:{afternoon_check_1:'private '.repeat(50).trim()}};
 const access=structuredClone(f.data.cbse.staffAccess);
 await assert.rejects(f.service('pin-submit',{...payload,pin:'999'},'','hold-test',session),/PIN/);
 assert.equal(Object.values(f.data.cbse.rollCall.reports).some(r=>r.period==='afternoon'),false);
 const afternoon=await f.service('pin-submit',payload,'','hold-test',session);
 const [afternoonId,record]=Object.entries(afternoon.rollCall.reports).find(([,r])=>r.period==='afternoon');
 assert.equal(record.status,'blocked');assert.deepEqual(record.answers,payload.answers);
 assert.deepEqual(record.answerComments,payload.answerComments);assert.deepEqual(f.data.cbse.staffAccess,access);
 await assert.rejects(f.service('pin-submit',{...morning,rollOperation:'clear',objectionId:holdId},'','hold-test',session),/Only/);
 const publicBoard=await f.service('roll-call-read',{},'','hold-test',session);assert.equal(publicBoard.rollCall.objections[holdId].kind,'principal-hold');assert.equal(publicBoard.rollCall.reports[afternoonId].answers,undefined);assert.equal(publicBoard.rollCall.reports[afternoonId].answerComments,undefined);assert.equal(publicBoard.rollCall.reports[afternoonId].staffId,'X:one');assert.equal(publicBoard.rollCall.reports[afternoonId].period,'afternoon');
 const released=await f.service('roll-call-principal',{rollOperation:'clear',objectionId:holdId},'principal');assert.equal(Object.values(released.rollCall.reports).find(r=>r.period==='afternoon').status,'recorded');
});

test('public remedial strips expose aggregate counts and only explicitly shared photos',async()=>{
 const {data,service}=fixture(),date='1970-01-01',recent='1970-01-02',planId='remedial_public_test',ref='photo_public_test';
 data.cbse.mission.remedialPlans={
  [planId]:{id:planId,status:'planned',dates:[date],teacherName:'Sample Teacher',classId:'X',sections:['A'],subjectName:'Science',
   purpose:'Private notes',studentKeys:['X:a:one'],sessions:{[date]:{status:'completed',submittedAt:1,revision:1,presentKeys:['X:a:one'],evidence:{ref}}}},
  remedial_recent_test:{dates:[recent],sessions:{[recent]:{status:'submitted',submittedAt:2}},sections:['B']}
 };
 data.cbse.remedialEvidence={[ref]:{planId,date,photo:'data:image/png;base64,AAAA',actorId:'private'}};
 const list=()=>service('completed-remedial-public');
 const photo=()=>service('completed-remedial-public',{operation:'photo',planId,date});
 const rows=(await list()).rows;
 assert.deepEqual(rows.map(row=>row.date),[recent,date]);
 assert.equal(rows[1].hasPhoto,false);
 assert.equal(rows[1].present,1);
 assert.doesNotMatch(JSON.stringify(rows),/X:a:one|Private notes|photo_public_test/);
 await assert.rejects(photo(),/unavailable/);
 const privatePhoto={operation:'staff-photo',planId,date};
 await assert.rejects(service('completed-remedial-public',privatePhoto),/staff view/);
 const login=await service('view-login',{password:'synthetic-curtain'});
 assert.deepEqual(await service('completed-remedial-public',privatePhoto,'','test',{viewerToken:login.viewerToken}),{photo:'data:image/png;base64,AAAA'});
 const change={operation:'share-photo',planId,date,sessionRevision:1,shared:true};
 await service('remedial-principal',change,'principal');
 assert.equal((await list()).rows[1].hasPhoto,true);
 assert.deepEqual(await photo(),{photo:'data:image/png;base64,AAAA'});
 await service('remedial-principal',{...change,sessionRevision:2,shared:false},'principal');
 await assert.rejects(photo(),/unavailable/);
});

test('Principal can publish Task 2 and staff access follows publication',async()=>{
 const f=fixture();
 const login=await f.service('view-login',{password:'synthetic-curtain'});
 const viewer={viewerToken:login.viewerToken},open=()=>f.service('task-read',{operation:'monitoring-read'},'','test',viewer);
 assert.equal((await f.service('task-read')).monitoringPublishedAt,undefined);
 await assert.rejects(open(),/no longer published/);
 const publish={operation:'monitoring-publish',expectedRevision:0};
 await assert.rejects(f.service('task-principal',publish,'outsider'));
 const {monitoring}=await f.service('task-principal',publish,'principal');
 assert.equal((await f.service('task-read')).monitoringPublishedAt,monitoring.published.updatedAt);
 await assert.rejects(f.service('task-read',{operation:'monitoring-read'}),error=>error.curtainRequired===true);
 assert.equal((await open()).monitoring.revision,monitoring.published.revision);
 await f.service('task-principal',{operation:'monitoring-unpublish',expectedRevision:monitoring.revision},'principal');
 assert.equal((await f.service('task-read')).monitoringPublishedAt,undefined);
 await assert.rejects(open(),/no longer published/);
});

test('published Task 5 staff browsing requires staff viewing access and PIN saves stay role-scoped',async()=>{
 const {data,service}=fixture(),{cbse}=data;
 const {pb1ApprovalKey,PB1_SAMAGAM_SOURCE}=await import('../cbse-academic-exam-kind.js');
 cbse.draft.classes.X.sections.a.subjects.english.code='184';
 cbse.facultyDraft.classes.X.roles={a:{classTeacher:'one'}};
 cbse.facultyDraft.classes.X.teachers.two={name:'Unassigned Teacher',designation:'TGT',status:'active'};
 cbse.mission.allocations={eng:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'}};
 const studentKey='X:a:one',paperKey=pb1ApprovalKey('X','a','english');
 cbse.mission.pb1Approvals={[paperKey]:{approvedAt:1,source:PB1_SAMAGAM_SOURCE,maximum:80,marks:{
  [studentKey]:{score:17,maximum:80,exam:{type:'PB-1',name:'PB-1',date:'2026-11-12'},importSource:PB1_SAMAGAM_SOURCE}
 }}};
 const {taskAttendanceIdentity}=await import('../cbse-task-attendance-model.js');
 const pupil=cbse.draft.classes.X.sections.a.students.one;
 const oldKey='X:a:previous-id';
 cbse.taskAttendance={cumulative:{[oldKey]:[66.67,null]},targets:{[oldKey]:[null,65.49]},
  studentIdentities:{[oldKey]:taskAttendanceIdentity({...pupil,classId:'X',section:cbse.draft.classes.X.sections.a.name})},
  novemberOnly:{[oldKey]:{attended:13,working:22}}};
 cbse.mission.records.restricted.studentKey=studentKey;
 cbse.mission.records.general={kind:'weekly',studentKey,visibility:'general',notes:'GENERAL_NOTE'};
 await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 const read={operation:'portfolio-staff-read'};
 await assert.rejects(service('task-read',read),/viewing|password/i);
 const login=await service('view-login',{password:'synthetic-curtain'}),session={viewerToken:login.viewerToken};
 await assert.rejects(service('task-read',read,'','test',session),/awaiting publication/);
 await service('task-principal',{operation:'portfolio-publish'},'principal');
 const staffView=()=>service('task-read',read,'','test',session);
 data.cbse.mission.remedialPlans={class1:{teacherId:'X:one',teacherName:'Sample Teacher',classId:'X',sections:['A'],
  subjectName:'English',dates:['2026-11-29'],sessions:{'2026-11-29':{submittedAt:1,presentKeys:[studentKey]}}}};
 data.cbse.mcq={papers:{QPE001:{subjectId:'english'}},evaluations:{sample:{
  paperId:'QPE001',studentKey,score:0,maximum:10,evaluatorId:'X:one',evaluatedAt:1}}};
 const participation=await service('task-read',{...read,participationReports:true},'','test',session);
 assert.equal(participation.remedial[0].present,1);
 assert.equal(participation.mcq[0].present,1);
 assert.doesNotMatch(JSON.stringify(participation),/X:a:one/);
 await service('task-principal',{operation:'portfolio-advisory-save',caseKey:JSON.stringify([studentKey,'english']),instructions:'PRIVATE_ADVISORY',additional:'',revision:0},'principal');
 const view=await staffView(),student=view.students[0],subject=student.subjects[0];
 assert.equal(student.key,studentKey);
 for(const row of [student,view.performanceTargets.find(target=>target.key===studentKey)]){
  assert.deepEqual(row.attendanceSnapshot,[66.67,65.49]);
  assert.deepEqual(row.novemberAttendance,{attended:13,working:22});
 }
 assert.doesNotMatch(JSON.stringify(await service('task-read',{operation:'portfolio-directory'})),/attendanceSnapshot|novemberAttendance/);
 assert.deepEqual(student.commentTeachers.map(person=>person.id),['X:one']);
 assert.deepEqual(subject.commentTeachers.map(person=>person.id),['X:one']);
 assert.doesNotMatch(JSON.stringify(view),/PRIVATE_NOTE|PRIVATE_ADVISORY|advisory/);
 assert.match(JSON.stringify(view),/GENERAL_NOTE/);
 const save={operation:'task-manager',taskOperation:'portfolio-save',caseKey:subject.key,entryId:'12345678-1234-1234-1234-123456789012',taken:'Contacted family',plan:'',progress:'',review:''};
 await assert.rejects(service('pin-submit',{...save,staffId:'X:two',pin:'234'}),/assigned subject teacher/);
 await service('pin-submit',{...save,staffId:'X:one',pin:'123'});
 assert.equal((await staffView()).students[0].subjects[0].actions[0].taken,'Contacted family');
});

test('Task 6 staff can browse published cases and only assigned teachers can report',async()=>{
 const {data,service}=fixture(),{cbse}=data;
 const {createHash}=await import('node:crypto');
 cbse.facultyDraft.classes.X.roles={a:{classTeacher:'one'}};
 cbse.facultyDraft.classes.X.teachers.two={name:'Unassigned Teacher',designation:'TGT',status:'active'};
 const studentKey='X:a:one',caseKey=createHash('sha256').update(studentKey).digest('hex');
 cbse.taskAttendance={published:true,imported:2,threshold:75,folder:'privateFolder',
  targets:{[studentKey]:[70,68],'X:b:two':[73,null]},
  updates:{[caseKey]:{sample:{actionTaken:'Contacted family',teacher:'Teacher',at:1,
   evidence:[{name:'Private notice.pdf',url:'https://drive.google.com/open?id=privateNotice'}]}}}};
 await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 const read={operation:'attendance6-staff-read'};
 await assert.rejects(service('task-read',read),/viewing|password/i);
 const login=await service('view-login',{password:'synthetic-curtain'}),session={viewerToken:login.viewerToken};
 const view=await service('task-read',read,'','test',session),assigned=view.rows.find(row=>row.key===studentKey);
 assert.equal(view.rows.length,2);
 assert.deepEqual(assigned.commentTeachers.map(person=>person.id),['X:one']);
 assert.deepEqual(assigned.classTeachers,['Synthetic Teacher']);
 const photo={dataUrl:'data:image/png;base64,AAAA',width:32,height:32};
 data.cbse.mission.studentPhotos={[studentKey]:photo};
 const photoRead={operation:'attendance6-photos',studentKeys:[studentKey]};
 await assert.rejects(service('task-read',photoRead),/viewing|password/i);
 assert.deepEqual((await service('task-read',photoRead,'','test',session)).photos,{[studentKey]:photo});
 await assert.rejects(service('task-read',{...photoRead,studentKeys:['X:a:missing']},'','test',session),/student photos/);
 assert.deepEqual(view.rows.find(row=>row.key==='X:b:two').commentTeachers,[]);
 assert.equal(assigned.updates[0].evidenceCount,1);
 assert.doesNotMatch(JSON.stringify(view),/privateFolder|privateNotice|Private notice/);
 const save={operation:'task-manager',taskOperation:'attendance6-save',studentKey,entryId:'12345678-1234-1234-1234-123456789012',actionTaken:'Follow-up planned'};
 await assert.rejects(service('pin-submit',{...save,staffId:'X:two',pin:'234'}),/assigned class teacher/);
 await service('pin-submit',{...save,staffId:'X:one',pin:'123'});
 assert.equal((await service('task-read',read,'','test',session)).rows.find(row=>row.key===studentKey).updates[0].actionTaken,'Follow-up planned');
 await service('task-principal',{operation:'attendance6-unpublish'},'principal');
 await assert.rejects(service('task-read',read,'','test',session),/awaiting publication/);
});


test('inspection assignments save through a cold transaction with an already imported timetable',async()=>{
 const {service}=fixture({coldInspection:true});
 const call=input=>service('inspection-observation',input,'principal');
 const teachers=[['Synthetic Teacher','Primary',['1A English','','','','','','','']]];
 await call({operation:'import',teachers,observers:['First','Second','Third']});
 const {plan}=await call({operation:'read'});
 const input={operation:'save',expectedRevision:plan.revision,assignments:{'0-0':'Om Prakash'},absent:[]};
 assert.deepEqual((await call(input)).plan.assignments,input.assignments);
 const reopened=await call({operation:'read'});
 assert.deepEqual(reopened.plan.assignments,input.assignments);
 assert.deepEqual(reopened.teachers,teachers);
 await assert.rejects(call(input),/saved plan changed/);
});

test('inspection plan saves use bounded REST and acknowledge a retry after a lost response',async()=>{
 const f=fixture();
 const call=input=>f.service('inspection-observation',{inspection:'itanagar',...input},'principal');
 await call({operation:'import',teachers:[['Sample Teacher','Primary',['1A','','','','','','','']]],observers:['One','Two','Three']});
 let attempts=0;
 const db={ref:path=>{
  const ref=f.db.ref(path);
  if(path==='cbse/chamber/inspectionObservation20261216')return {...ref,get:async()=>{throw Error('Unneeded SDK plan read');}};
  return ref;
 }};
 const service=createStaffService({db,auth:f.auth,restTransaction:async(path,apply,options)=>{
  assert.equal(path,'cbse/chamber/inspectionObservation20261216');
  assert.deepEqual(options,{retryTransport:true,timeoutMs:10000});
  const result=await f.db.ref(path).transaction(apply);
  if(++attempts===1)throw Object.assign(Error('Connection dropped after commit'),{code:'MCQ_DATABASE_UNAVAILABLE'});
  return {...result,snapshot:result.snapshot||await f.db.ref(path).get()};
 }});
 const input={inspection:'itanagar',operation:'save',expectedRevision:0,assignments:{'0-0':'Om Prakash'},requestId:'11111111-1111-4111-8111-111111111111'};
 await assert.rejects(service('inspection-observation',input,'principal'),/Connection dropped/);
 const retry=await service('inspection-observation',input,'principal');
 assert.equal(retry.plan.revision,1);
 assert.deepEqual(retry.plan.assignments,input.assignments);
 await assert.rejects(service('inspection-observation',{...input,assignments:{}},'principal'),/saved plan changed/);
});

test('NERIST inspection keeps its own timetable, observers and saved assignments',async()=>{
 const {service}=fixture();
 const call=(inspection,values)=>service('inspection-observation',{inspection,...values},'principal');
 const thursday=[['Test NERIST Teacher','Primary',['VA Hindi','','','','','','','']]];
 const wednesday=[['Test Itanagar Teacher','Secondary',['X Science','','','','','','','']]];
 await call('itanagar',{operation:'import',teachers:wednesday,observers:['First','Second','Third']});
 await call('nerist',{operation:'import',teachers:thursday,observers:['Om Prakash','Ramkumar Singh','Rohtash'],designations:['PRT']});
 const state=await call('nerist',{operation:'read'});
 assert.equal(state.date,'2026-12-17');
 assert.deepEqual(state.designations,['PRT']);
 assert.deepEqual(state.observers,['Om Prakash','Ramkumar Singh','Rohtash']);
 const input={operation:'save',expectedRevision:0,assignments:{'0-0':'Om Prakash'},absent:[]};
 await assert.rejects(call('nerist',{...input,assignments:{'0-0':'Vinay Kumar'}}),/listed inspector/);
 await call('nerist',input);
 const updated=await call('nerist',{operation:'read'});
 const original=await call('itanagar',{operation:'read'});
 assert.deepEqual(updated.plan.assignments,input.assignments);
 assert.deepEqual(original.plan.assignments,{});
 assert.deepEqual(original.teachers,wednesday);
 assert.deepEqual(updated.periods,original.periods);
});

test('the public bell schedule only exposes validated times and grants no staff access',async()=>{
 const {data,service}=fixture();
 data.cbse.chamber={schoolBellTimes:{revision:2,times:{regular:{0:'07:36',1:'invalid'},pb2:{3:'08:10'},private:{0:'09:00'}},internal:'private'}};
 assert.deepEqual(await service('school-bell-read',{operation:'save',times:{0:'07:00'}}),{
  ok:true,revision:2,times:{regular:{0:'07:36'},pb2:{3:'08:10'}}
 });
 assert.equal(data.cbse.chamber.schoolBellTimes.times.regular[0],'07:36');
 await assert.rejects(service('school-bell-principal',{operation:'save'},'outsider'),{status:403});
 await assert.rejects(service('remember-view',{},'outsider'),{status:403});
 await assert.rejects(service('view-data'),{status:401,curtainRequired:true});
 await assert.rejects(service('chamber-read'),{status:401,curtainRequired:true});
});

test('KV 1 inspection share requires a valid link and lists both wings without unassigned lesson details',async()=>{
 const {service,data}=fixture();
 const call=values=>service('inspection-observation',{inspection:'itanagar',...values},'principal');
 const teachers=[['Assigned Teacher','Secondary',['X Science','','','','','','','']],['Unassigned Teacher','Primary',['II Hindi period','','','','','','','']]];
 await call({operation:'import',teachers,observers:['First','Second','Third']});
 data.cbse.chamber.inspectionObservation20261216.plan={revision:1,assignments:{'0-0':'Omprakash','1-0':'Vinay Kumar'}};
 await assert.rejects(service('inspection-observation',{inspection:'itanagar',operation:'share'},'outsider'),{status:403});
 await assert.rejects(service('inspection-share-read',{shareToken:'x'.repeat(43)}),{status:404});
 const {shareToken}=await call({operation:'share'});
 const result=await service('inspection-share-read',{shareToken});
 assert.deepEqual(result.panel.map(p=>p.name),['Sanjay Kumar','Om Prakash','Neeraj Singh Meena','Ashutosh Singh','Pramod Parashar']);
 assert.equal(result.panel[3].title,'Dr.');
 assert.equal(result.slots['Om Prakash'][0].teacher,'Assigned Teacher');
 assert.equal(result.slots['Om Prakash'][0].wing,'Secondary');
 assert.equal(result.slots['Om Prakash'][0].rosterPosition,0);
 assert.deepEqual(result.unassigned,[{teacher:'Unassigned Teacher',wing:'Primary',designation:'',rosterPosition:1}]);
 assert.ok(!JSON.stringify(result).includes('II Hindi period'));
 const markLeave={operation:'save',expectedRevision:1,assignments:{},absent:[0],scheduledLeave:[0]};
 await assert.rejects(call({...markLeave,absent:[]}),/Choose leave only for unavailable teachers/);
 const availability=await call({operation:'save-availability',expectedRevision:1,changes:{0:'leave'}});
 assert.deepEqual(availability.plan.absent,[0]);
 assert.deepEqual(availability.scheduledLeave,[0]);
 await assert.rejects(call({operation:'save-availability',expectedRevision:1,changes:{0:'available'}}),/saved plan changed/);
 await call({operation:'save',expectedRevision:2,assignments:{'1-0':'Sanjay Kumar'}});
 const reopened=await call({operation:'read'});
 assert.deepEqual(reopened.scheduledLeave,[0]);
 assert.deepEqual(reopened.plan.absent,[0]);
 assert.deepEqual(reopened.plan.assignments,{'1-0':'Sanjay Kumar'});
 const updated=await service('inspection-share-read',{shareToken});
 assert.equal(updated.slots['Om Prakash'][0],undefined);
 assert.deepEqual(updated.unassigned.find(row=>row.teacher==='Assigned Teacher'),{teacher:'Assigned Teacher',wing:'Secondary',designation:'',rosterPosition:0,onLeave:true});
 await call({operation:'save-availability',expectedRevision:3,changes:{0:'available'}});
 const restored=await call({operation:'read'});
 assert.deepEqual(restored.scheduledLeave,[]);
 assert.deepEqual(restored.plan.assignments,{'1-0':'Sanjay Kumar'});
 assert.ok(!JSON.stringify(data.cbse.chamber.inspectionItanagarShare).includes(shareToken));
 await call({operation:'revoke-share'});
 await assert.rejects(service('inspection-share-read',{shareToken}),{status:404});
});

test('stopping inspection publication hides the shared plan until the Principal republishes',async()=>{
 const {service}=fixture();
 const call=input=>service('inspection-observation',{inspection:'itanagar',...input},'principal');
 await call({operation:'import',teachers:[['Sample Teacher','Primary',['1A','','','','','','','']]],observers:['One','Two','Three']});
 await call({operation:'save',expectedRevision:0,assignments:{'0-0':'Om Prakash'}});
 const {shareToken}=await call({operation:'share'});
 const shared=operation=>service('inspection-share-read',{shareToken,operation});
 await assert.rejects(service('inspection-observation',{inspection:'itanagar',operation:'set-publication',published:false},'outsider'),{status:403});
 await call({operation:'set-publication',published:false});
 assert.deepEqual(await shared(),{ok:true,published:false});
 assert.deepEqual(await shared('photos'),{ok:true,published:false});
 await assert.rejects(shared('blank-form'),{status:409});
 await assert.rejects(service('inspection-form',{operation:'read',shareToken,observer:'Om Prakash',period:1}),{status:409});
 const privatePlan=await call({operation:'read'});
 assert.equal(privatePlan.published,false);
 assert.equal(privatePlan.plan.revision,1);
 await call({operation:'save',expectedRevision:1,assignments:{'0-0':'Sanjay Kumar'}});
 assert.equal((await shared()).published,false);
 await call({operation:'set-publication',published:true});
 assert.equal((await shared()).slots['Sanjay Kumar'][0].teacher,'Sample Teacher');
});

test('only the assigned virtual-observation teacher can save a Meet link with their PIN',async()=>{
 const {service,data}=fixture();
 const call=input=>service('inspection-observation',{inspection:'itanagar',...input},'principal');
 await call({operation:'import',teachers:[
  ['MR Synthetic Teacher','Secondary',['X English','','','','','','','']],
  ['Other Teacher','Secondary',['','X Science','','','','','','']]
 ],observers:['First','Second','Third']});
 await call({operation:'save',expectedRevision:0,assignments:{'0-0':'Sanjay Kumar','1-1':'Om Prakash'},absent:[]});
 await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const request={operation:'inspection-meet',staffName:'Synthetic Teacher',pin:'123'};
 const {assignments,chart}=await service('pin-submit',{...request,meetOperation:'read'});
 assert.equal(chart.unassigned,undefined);
 assert.deepEqual(assignments.map(({key,observer})=>[key,observer]),[['0-0','Sanjay Kumar']]);
 const details={...request,meetOperation:'save-details',slotKey:'0-0',expectedRevision:0,values:{class:'X-A',topic:'Grammar'}};
 await assert.rejects(service('pin-submit',{...details,slotKey:'1-1'}),{status:404});
 await assert.rejects(service('pin-submit',{...details,values:{suggestion:'Observer only'}}),{status:403});
 assert.equal((await service('pin-submit',details)).revision,1);
 const teacherRead={...request,meetOperation:'read-details',observer:'Sanjay Kumar',period:1,teacher:'MR Synthetic Teacher'};
 assert.deepEqual((await service('pin-submit',teacherRead)).values,details.values);
 await assert.rejects(service('pin-submit',{...teacherRead,observer:'Om Prakash',period:2}),{status:404});
 await assert.rejects(service('pin-submit',details),{status:409});
 const observerLink=await call({operation:'observer-form-link',observer:'Sanjay Kumar'});
 const openForm={shareToken:observerLink.shareToken,slotKey:'0-0'};
 assert.deepEqual((await service('inspection-form',{...openForm,operation:'read'})).values,details.values);
 await assert.rejects(service('inspection-form',{...openForm,operation:'save',expectedRevision:0,values:{topic:'Observer overwrite'}}),{status:403});
 await service('inspection-form',{...openForm,operation:'save',expectedRevision:0,values:{suggestion:'Observer comment'}});
 const revised=await service('pin-submit',{...details,expectedRevision:1,values:{topic:'English grammar'}});
 assert.equal(revised.revision,2);
 assert.deepEqual((await service('inspection-form',{...openForm,operation:'read'})).values,{class:'X-A',topic:'English grammar',suggestion:'Observer comment'});
 const save={...request,meetOperation:'save',slotKey:'0-0',observer:'Sanjay Kumar'};
 await assert.rejects(service('pin-submit',{...save,meetURL:'https://example.com/abc-defg-hij'}),{status:400});
 await assert.rejects(service('pin-submit',{...save,slotKey:'1-1',observer:'Om Prakash',meetURL:'https://meet.google.com/abc-defg-hij'}),{status:409});
 const {url}=await service('pin-submit',{...save,meetURL:'https://meet.google.com/abc-defg-hij'});
 const {shareToken}=await call({operation:'share'});
 const panel=await service('inspection-share-read',{shareToken});
 assert.equal(panel.slots['Sanjay Kumar'][0].meet,url);
 const stored=data.cbse.chamber.inspectionObservation20261216.meets['0-0'];
 stored.updatedAt=123;
 assert.equal((await call({operation:'save-meet',slotKey:'0-0',observer:'Sanjay Kumar',meetURL:url})).url,url);
 assert.equal(data.cbse.chamber.inspectionObservation20261216.meets['0-0'].updatedAt,123);
 assert.equal(panel.slots['Om Prakash'][1].meet,undefined);
 await call({operation:'save',expectedRevision:1,assignments:{'0-0':'Om Prakash','1-1':'Sanjay Kumar'},absent:[]});
 assert.deepEqual(data.cbse.chamber.inspectionObservation20261216.meets,{});
});

test('Principal can share the central Meet and classroom links are restricted to virtual observations',async()=>{
 const {service,data}=fixture();
 const call=input=>service('inspection-observation',{inspection:'itanagar',...input},'principal');
 await call({operation:'import',teachers:[['Synthetic Teacher','Secondary',['X English','','','','','','','']]],observers:['First','Second','Third']});
 await call({operation:'save',expectedRevision:0,assignments:{'0-0':'Om Prakash'},absent:[]});
 const central='https://meet.google.com/aaa-bbbb-ccc',url='https://meet.google.com/abc-defg-hij';
 await assert.rejects(service('inspection-observation',{inspection:'itanagar',operation:'save-central-meet',meetURL:central},'outsider'),{status:403});
 await call({operation:'save-central-meet',meetURL:central});
 await assert.rejects(call({operation:'save-meet',slotKey:'0-0',observer:'Om Prakash',meetURL:url}),{status:409});
 data.cbse.chamber.inspectionObservation20261216.meets={'0-0':{observer:'Om Prakash',url}};
 assert.deepEqual((await call({operation:'read'})).meetAssignments,[]);
 const {shareToken}=await call({operation:'share'});
 const panel=await service('inspection-share-read',{shareToken});
 assert.equal(panel.centralMeet,central);
 assert.equal(panel.slots['Om Prakash'][0].meet,undefined);
 await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 const teacher={operation:'inspection-meet',staffName:'Synthetic Teacher',pin:'123'};
 const own=await service('pin-submit',{...teacher,meetOperation:'read'});
 assert.equal(own.centralMeet,central);
 assert.deepEqual(own.chart.panel.map(member=>member.name),['Om Prakash']);
 assert.deepEqual(Object.keys(own.chart.slots).filter(observer=>own.chart.slots[observer].length),['Om Prakash']);
 assert.equal(own.assignments[0].url,'');
 assert.equal(own.assignments[0].virtual,false);
 await assert.rejects(service('pin-submit',{...teacher,meetOperation:'save',slotKey:'0-0',observer:'Om Prakash',meetURL:central}),{status:409});
});

test('A stale inspection editor cannot remove or overwrite a saved classroom Meet link',async()=>{
 const {service}=fixture();
 const call=input=>service('inspection-observation',{inspection:'itanagar',...input},'principal');
 await call({operation:'import',teachers:[['Synthetic Teacher','Secondary',['X English','','','','','','','']]],observers:['First','Second','Third']});
 await call({operation:'save',expectedRevision:0,assignments:{'0-0':'Sanjay Kumar'},absent:[]});
 const save={operation:'save-meet',slotKey:'0-0',observer:'Sanjay Kumar',previousMeetURL:''};
 const meetURL='https://meet.google.com/abc-defg-hij';
 assert.equal((await call({...save,meetURL:'Video call link: meet.google.com/ABC-DEFG-HIJ/?hs=224&extra=one+two'})).url,meetURL);
 await assert.rejects(call({...save,meetURL:''}),{status:409});
 await assert.rejects(call({...save,meetURL:'https://meet.google.com/aaa-bbbb-ccc'}),{status:409});
 await call({...save,meetURL:'abc-defg-hij'});
 await call({operation:'save',expectedRevision:1,assignments:{'0-0':'Sanjay Kumar'},absent:[]});
 const {shareToken}=await call({operation:'share'});
 const read=()=>service('inspection-share-read',{shareToken});
 assert.equal((await read()).slots['Sanjay Kumar'][0].meet,meetURL);
 await call({...save,previousMeetURL:meetURL,meetURL:''});
 assert.equal((await read()).slots['Sanjay Kumar'][0].meet,undefined);
});

test('observer form links isolate assigned teachers, route the post-specific form, and accept signed copies',async()=>{
 const {service,data}=fixture();
 const admin=values=>service('inspection-observation',{inspection:'itanagar',...values},'principal');
 await admin({operation:'import',teachers:[
  ['Art Teacher','Secondary',['7 Art','','','','','','','']],
  ['English Teacher','Secondary',['','8 English','','','','','','']]
 ],designations:['TGT-ART EDUCATION','TGT-ENGLISH'],observers:['One','Two','Three']});
 await admin({operation:'save',expectedRevision:0,assignments:{'0-0':'Sanjay Kumar','1-1':'Om Prakash'},absent:[]});
 const {shareToken}=await admin({operation:'observer-form-link',observer:'Sanjay Kumar'});
 const general=(await admin({operation:'share'})).shareToken;
 const open=(values,token=shareToken)=>service('inspection-form',{shareToken:token,slotKey:'0-0',...values});
 const schedule=await service('inspection-share-read',{shareToken});
 assert.equal(schedule.slots['Sanjay Kumar'][0].formKey,'0-0');
 assert.equal(schedule.slots['Om Prakash'][1].formKey,undefined);
 assert.equal((await open({operation:'read'})).slot.kind,'art');
 await assert.rejects(open({operation:'read',slotKey:'1-1'}),{status:404});
 const sharedObserver={shareToken:general,observer:'Sanjay Kumar',period:1};
 const publicForm=await service('inspection-form',{...sharedObserver,operation:'read'});
 assert.equal(publicForm.shared,true);
 assert.equal(publicForm.slot.key,'0-0');
 assert.deepEqual(publicForm.values,{});
 await assert.rejects(service('inspection-form',{...sharedObserver,slotKey:'0-0',operation:'save-header',expectedRevision:0,values:{m0_1_1:'2024'}}),{status:400});
 const header=await service('inspection-form',{...sharedObserver,slotKey:'0-0',operation:'save-header',staffName:'Staff member',expectedRevision:0,values:{m0_1_1:'2022'}});
 assert.equal(header.revision,1);
 assert.equal((await open({operation:'read'})).values.m0_1_1,'2022');
 await assert.rejects(open({operation:'save',expectedRevision:0,values:{suggestion:'Wrong template'}}),{status:400});
 const feedback='Sample feedback '.repeat(1250);
 const wholeForm={...sharedObserver,staffName:'Staff member',slotKey:'0-0',operation:'save',expectedRevision:0,values:{m1_0_2:feedback}};
 await assert.rejects(service('inspection-form',{...wholeForm,headerValues:{m0_1_1:'2024'}}),{status:409});
 const saved=await service('inspection-form',{...wholeForm,headerValues:{m0_2_0:'VII A · P1'}});
 assert.equal((await open({operation:'read'})).values.m0_2_0,'VII A · P1');
 assert.equal((await open({operation:'read'})).values.m0_1_1,'2022');
 assert.equal(saved.revision,1);
 assert.equal((await open({operation:'read'})).values.m1_0_2,feedback);
 assert.equal((await service('inspection-form',{...sharedObserver,operation:'read'})).values.m1_0_2,feedback);
 const otherRow={shareToken,observer:'Om Prakash',period:2};
 const otherForm=await service('inspection-form',{...otherRow,operation:'read'});
 assert.equal(otherForm.slot.key,'1-1');
 assert.equal(otherForm.commentsReadOnly,undefined);
 await service('inspection-form',{...otherRow,staffName:'Staff member',operation:'save',slotKey:'1-1',expectedRevision:0,values:{ict1:true}});
 const blank=input=>service('inspection-share-read',{operation:'blank-form',shareToken:general,...input});
 const copy=await blank({observer:'Sanjay Kumar',period:1});
 assert.equal(copy.slot.kind,'art');
 assert.deepEqual(copy.values,{});
 assert.equal(copy.revision,0);
 assert.equal(copy.slot.key,undefined);
 assert.equal((await blank({observer:'Om Prakash',period:2})).slot.kind,'classroom');
 await assert.rejects(blank({observer:'Om Prakash',period:1}),{status:404});
 await assert.rejects(blank({shareToken:'x'.repeat(43),observer:'Sanjay Kumar',period:1}),{status:404});
 await admin({operation:'revoke-share'});
 await assert.rejects(service('inspection-form',{...sharedObserver,operation:'read'}),{status:403});
 assert.equal((await service('inspection-form',{...otherRow,operation:'read'})).commentsReadOnly,true);
 await assert.rejects(service('inspection-form',{...otherRow,operation:'save',slotKey:'1-1',expectedRevision:1,values:{ict1:false}}),{status:403});
 await assert.rejects(open({operation:'save',expectedRevision:0,values:{}}),{status:409});
 await open({operation:'upload-signed',pdf:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')});
 const {forms}=await admin({operation:'list-forms'});
 assert.equal(forms.find(form=>form.key==='0-0').signed,true);
 assert.equal(forms.find(form=>form.key==='1-1').kind,'classroom');
 await assert.rejects(service('inspection-observation',{inspection:'itanagar',operation:'download-signed-form',observer:'Sanjay Kumar',slotKey:'0-0'},'outsider'),{status:403});
 assert.equal((await admin({operation:'download-signed-form',observer:'Sanjay Kumar',slotKey:'0-0'})).name,'Signed-observation-P1.pdf');
 assert.ok(data.cbse.chamber.inspectionObserverGrants);
});

test('Principal inspection chart shares observer portraits only and verifies form preview access',async()=>{
 const {service,data}=fixture();
 const admin=input=>service('inspection-observation',{inspection:'itanagar',...input},'principal');
 const photo='data:image/png;base64,iVBORw0KGgo=';
 data.cbse.mission.staffPhotos={'X:one':{data:photo},'X:unassigned':{data:photo}};
 await admin({operation:'import',teachers:[['MR Synthetic Teacher','Secondary',['X English','','','','','','','']]],observers:['One','Two','Three']});
 await admin({operation:'save',expectedRevision:0,assignments:{'0-0':'Sanjay Kumar'},absent:[]});
 await admin({operation:'save-observer-photo',observer:'Sanjay Kumar',photoData:photo});
 const chart=await admin({operation:'chart'});
 assert.equal(chart.portraits.teachers,undefined);
 assert.deepEqual(chart.portraits.observers,{'Sanjay Kumar':photo});
 assert.equal(chart.slots['Sanjay Kumar'][0].formKey,'0-0');
 await assert.rejects(service('inspection-observation',{inspection:'itanagar',operation:'form-preview',slotKey:'0-0',observer:'Sanjay Kumar'},'outsider'),{status:403});
 const view=await admin({operation:'form-preview',slotKey:'0-0',observer:'Sanjay Kumar'});
 assert.equal(view.slot.teacher,'MR Synthetic Teacher');
 const edit={principal:true,observer:'Sanjay Kumar',slotKey:'0-0'};
 await assert.rejects(service('inspection-form',{...edit,operation:'read'},'outsider'),{status:403});
 assert.equal((await service('inspection-form',{...edit,operation:'read'},'principal')).slot.teacher,'MR Synthetic Teacher');
 await service('inspection-form',{...edit,operation:'save',expectedRevision:0,values:{ict1:true,suggestion:'Saved from Principal Chamber'}},'principal');
 assert.deepEqual((await service('inspection-form',{...edit,operation:'read'},'principal')).values,{ict1:true,suggestion:'Saved from Principal Chamber'});
 const {shareToken}=await admin({operation:'share'});
 await assert.rejects(service('inspection-share-read',{operation:'photos'}),{status:404});
 const shared=await service('inspection-share-read',{operation:'photos',shareToken});
 assert.deepEqual(shared.portraits,chart.portraits);
});

test('PB-2 preview uses the PB-1 roster and publishes only scoped, separate marks entry',async()=>{
 const {data,service}=fixture(),{cbse}=data;
 const section=cbse.draft.classes.X.sections.a;
 section.subjects.english.code='184';
 cbse.facultyDraft.classes.X.teachers.two={name:'Unassigned Teacher',designation:'TGT',status:'active'};
 cbse.mission.allocations={eng:{classId:'X',sectionId:'a',subjectId:'english',staffId:'X:one'}};
 const {pb1ApprovalKey,PB1_SAMAGAM_SOURCE}=await import('../cbse-academic-exam-kind.js');
 const key='X:a:one',paperKey=pb1ApprovalKey('X','a','english');
 cbse.mission.pb1Approvals={[paperKey]:{approvedAt:1,source:PB1_SAMAGAM_SOURCE,maximum:80,marks:{
  [key]:{score:17,maximum:80,exam:{type:'PB-1',name:'PB-1',date:'2026-11-12'}}
 }}};
 const approvals=structuredClone(cbse.mission.pb1Approvals);
 const principal=(operation,values={})=>service('task-principal',{exam:'pb2',operation,...values},'principal');
 const teacher=(taskOperation,values={})=>service('pin-submit',{operation:'task-manager',exam:'pb2',taskOperation,staffId:'X:one',pin:'123',...values});
 await service('set-pin',{staffId:'X:one',pin:'123'},'principal');
 await service('set-pin',{staffId:'X:two',pin:'234'},'principal');
 const preview=await principal('pb1-read');
 assert.equal(preview.rows[0].before.score,17);
 assert.equal(preview.rows[0].current,null);
 assert.equal(preview.scopes[0].date,'2026-12-16');
 const paper={classId:'X',sectionId:'a',subjectId:'english'};
 await assert.rejects(principal('pb1-approve',{...paper,expectedRevision:preview.revision,freezeToken:preview.scopes[0].freezeToken}),/every enrolled student/);
 await assert.rejects(teacher('pb1-read'),{status:403});
 assert.equal((await service('task-read',{operation:'read'})).pb2Published,false);
 await principal('pb2-publication',{published:true});
 assert.equal((await service('task-read',{operation:'read'})).pb2Published,true);
 const report=await teacher('pb1-read');
 assert.deepEqual(report.rows.map(row=>row.key),preview.rows.map(row=>row.key));
 const save={classId:'X',sectionId:'a',subjectId:'english',expectedRevision:report.revision,expectedMaximum:80,entries:[{key,mark:42,previous:null}]};
 await assert.rejects(teacher('pb1-save',{...save,staffId:'X:two',pin:'234'}),/assigned teaching scope/);
 const saved=await teacher('pb1-save',save);
 assert.equal(saved.rows[0].before.score,17);
 assert.equal(saved.rows[0].current.score,42);
 assert.equal((await teacher('pb1-read')).rows[0].current.score,42);
 const review=await principal('pb1-read');
 await assert.rejects(principal('pb1-approve',{...paper,expectedRevision:review.revision,freezeToken:preview.scopes[0].freezeToken}),/marks or roster changed/);
 const frozen=await principal('pb1-approve',{...paper,expectedRevision:review.revision,freezeToken:review.scopes[0].freezeToken,discussionComment:'Reviewed'});
 assert.ok(frozen.scopes[0].approvedAt);
 assert.equal(frozen.scopes[0].discussionComment,'Reviewed');
 assert.equal(frozen.rows[0].current.score,42);
 assert.equal(frozen.rows[0].before.score,17);
 assert.ok((await teacher('pb1-read')).scopes[0].approvedAt);
 await assert.rejects(teacher('pb1-save',save),/approved and frozen/);
 const reopened=await principal('pb1-unfreeze',{...paper,expectedRevision:frozen.revision});
 assert.equal(reopened.scopes[0].approvedAt,0);
 assert.equal(reopened.rows[0].current.score,42);
 const corrected=await teacher('pb1-save',{...save,expectedRevision:reopened.revision,entries:[{key,mark:48}]});
 assert.equal(corrected.rows[0].current.score,48);
 assert.deepEqual(cbse.mission.pb1Approvals,approvals);
 await principal('pb2-publication',{published:false});
 await assert.rejects(teacher('pb1-save',save),{status:403});
});
