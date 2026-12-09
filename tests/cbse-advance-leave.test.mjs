import test from 'node:test';import assert from 'node:assert/strict';
import {applyRollCall,rollToday} from '../cbse-roll-call-model.js';
import {activeAdvanceLeave} from '../cbse-roll-call-leave.js';
import {defaultReporting,applyReporting,publishedReporting} from '../cbse-reporting-model.js';
import {rollStaffStatus} from '../cbse-roll-call-status.js';
const now=Date.parse('2026-11-08T05:00:00Z'),staff={'X:one':{name:'Synthetic Teacher',designation:'TGT',status:'active',wing:'secondary'},'XII:one':{name:'Synthetic Teacher',designation:'TGT',status:'active',wing:'secondary'},'X:two':{name:'Other Teacher',designation:'TGT',status:'active',wing:'secondary'}},actor={id:'X:one',name:'Synthetic Teacher'},admin={id:'principal',name:'Principal'},answers=Object.fromEntries(defaultReporting().groups.advanceLeave.map(q=>[q.id,'yes'])),input={rollOperation:'advance-leave-save',wing:'secondary',formVersion:1,dates:['2026-11-09','2026-11-11'],answers};
test('non-consecutive recorded dates exempt only those days, across linked teacher identities, through final day',()=>{
 const s=applyRollCall({},input,actor,staff,now,'leave1');assert.equal(s.advanceLeaves.leave1.status,'recorded');assert.ok(activeAdvanceLeave(s.advanceLeaves,['X:one','XII:one'],'2026-11-09'));assert.equal(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-10'),null);assert.ok(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-11'));assert.equal(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-12'),null);
 const dayNow=Date.parse('2026-11-09T04:00:00Z');assert.throws(()=>applyRollCall(s,{rollOperation:'report'},actor,staff,dayNow),/Advance leave reporting done/);
 const person=rollStaffStatus({rollCall:s,staff,serverDate:'2026-11-09'},'secondary').find(p=>p.id==='X:one');assert.equal(person.morningExcused,true);assert.equal(person.afternoonLeave,true);assert.equal(rollStaffStatus({rollCall:s,staff,serverDate:'2026-11-10'},'secondary').find(p=>p.id==='X:one').advanceLeave,null);
});
test('No answers require explanation and Principal review before exemption; teacher cannot approve own leave',()=>{
 const no={...input,answers:{...answers,advance_approval:'no'}};assert.throws(()=>applyRollCall({},no,actor,staff,now,'l'),/Explain/);let s=applyRollCall({},{...no,reason:'Approval is requested for a family emergency.'},actor,staff,now,'l');assert.equal(s.advanceLeaves.l.status,'pending');assert.equal(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-09'),null);assert.throws(()=>applyRollCall(s,{rollOperation:'advance-leave-approve',leaveId:'l',expectedRevision:1},actor,staff,now),/Principal/);s=applyRollCall(s,{rollOperation:'advance-leave-approve',leaveId:'l',expectedRevision:1},admin,staff,now);assert.ok(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-09'));
});
test('cancel selected future dates restores normal RC only on cancelled dates; protects other teachers and revisions',()=>{
 let s=applyRollCall({},input,actor,staff,now,'l');const cancel={rollOperation:'advance-leave-cancel',leaveId:'l',expectedRevision:1,dates:['2026-11-09']};assert.throws(()=>applyRollCall(s,cancel,{id:'X:two'},staff,now),/Only this teacher/);s=applyRollCall(s,cancel,actor,staff,now);assert.equal(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-09'),null);assert.ok(activeAdvanceLeave(s.advanceLeaves,['X:one'],'2026-11-11'));assert.throws(()=>applyRollCall(s,cancel,admin,staff,now),/changed/);
});
test('past/duplicate/invalid/overlapping dates and stale questionnaire versions are rejected',()=>{
 for(const dates of [['2026-11-07'],['2026-11-09','2026-11-09'],['2027-02-30'],[]])assert.throws(()=>applyRollCall({},{...input,dates},actor,staff,now,'l'),/Choose distinct/);
 const s=applyRollCall({},input,actor,staff,now,'l');assert.throws(()=>applyRollCall(s,input,{id:'XII:one',name:actor.name},staff,now,'other'),/already reported/);
 const draft=defaultReporting();draft.groups.advanceLeave.push({id:'handover',label:'Handover completed?',type:'yesno',required:true});const store=applyReporting(null,{operation:'reporting-publish',expectedRevision:0,draft},now);assert.throws(()=>applyRollCall({},input,actor,staff,now,'l',store),/questionnaire changed/);assert.throws(()=>applyRollCall({},{...input,formVersion:2},actor,staff,now,'l',store),/Handover/);
 const legacy={published:{...defaultReporting(),version:4}};delete legacy.published.groups.advanceLeave;assert.equal(publishedReporting(legacy).groups.advanceLeave.length,4);assert.equal(rollToday(now),'2026-11-08');
});


test('new leave workflow records type and undertaking, rejects missing confirmation and remarks above 50 words',()=>{
 const report={...input,workflowVersion:2,leaveKind:'Casual leave (CL)',undertaking:true};
 assert.throws(()=>applyRollCall({}, {...report,undertaking:false},actor,staff,now,'new'),/undertaking/);
 assert.throws(()=>applyRollCall({}, {...report,leaveKind:'arbitrary'},actor,staff,now,'new'),/leave type/);
 assert.throws(()=>applyRollCall({}, {...report,reason:Array(51).fill('word').join(' ')},actor,staff,now,'new'),/50 words/);
 const next=applyRollCall({},report,actor,staff,now,'new');assert.equal(next.advanceLeaves.new.leaveKind,'Casual leave (CL)');assert.equal(next.advanceLeaves.new.undertaking,true);
});
test('explicit date ranges include every day and both endpoints across months and leap days',async()=>{
 const {rollDateRange}=await import('../cbse-roll-call-time.js');assert.deepEqual(rollDateRange('2026-11-15','2026-11-21'),['2026-11-15','2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-21']);assert.deepEqual(rollDateRange('2024-02-28','2024-03-01'),['2024-02-28','2024-02-29','2024-03-01']);assert.throws(()=>rollDateRange('2026-02-30','2026-03-01'),/valid/);assert.throws(()=>rollDateRange('2026-11-21','2026-11-15'),/valid/);assert.throws(()=>rollDateRange('2026-11-15','2026-11-21','2026-11-16','2027-11-16'),/valid/);assert.throws(()=>rollDateRange('2024-01-01','2025-01-01'),/366/);
});
test('Principal reverts with public comment; only concerned staff resubmit and the review history remains private',async()=>{
 const {publicAdvanceLeaves,advanceLeaveStatus}=await import('../cbse-advance-leave-model.js');let state=applyRollCall({},input,actor,staff,now,'review1');const revert={rollOperation:'advance-leave-revert',leaveId:'review1',expectedRevision:1,reviewComment:'Select every date of the OD period.'};assert.throws(()=>applyRollCall(state,revert,actor,staff,now),/Principal/);assert.throws(()=>applyRollCall(state,{...revert,reviewComment:''},admin,staff,now),/comment/);state=applyRollCall(state,revert,admin,staff,now);assert.equal(activeAdvanceLeave(state.advanceLeaves,['X:one'],'2026-11-09'),null);assert.equal(state.advanceLeaves.review1.history[1].status,'recorded');const publicRow=publicAdvanceLeaves(state.advanceLeaves).review1;assert.match(publicRow.reviewComment,/every date/);assert.equal(publicRow.answers,undefined);assert.equal(publicRow.history,undefined);assert.match(advanceLeaveStatus(publicRow),/Reverted/);
 const resubmit={...input,rollOperation:'advance-leave-resubmit',leaveId:'review1',expectedRevision:2,requestId:'corrected_dates',dates:['2026-11-09','2026-11-10','2026-11-11'],workflowVersion:3,leaveKind:'OD outside',undertaking:true};assert.throws(()=>applyRollCall(state,resubmit,{id:'X:two',name:'Other Teacher'},staff,now),/concerned/);state=applyRollCall(state,resubmit,actor,staff,now);assert.equal(state.advanceLeaves.review1.revision,3);assert.equal(state.advanceLeaves.review1.status,'recorded');assert.equal(Object.keys(state.advanceLeaves).length,1);assert.equal(state.advanceLeaves.review1.history[2].status,'returned');assert.ok(activeAdvanceLeave(state.advanceLeaves,['X:one'],'2026-11-10'));assert.deepEqual(applyRollCall(state,resubmit,actor,staff,now),state);
});
test('Principal edits dates/type with a comment and stale or overlapping edits are rejected',()=>{
 let state=applyRollCall({},input,actor,staff,now,'edit1');const edit={rollOperation:'advance-leave-edit',leaveId:'edit1',expectedRevision:1,dates:['2026-11-10'],leaveKind:'OD outside',reviewComment:'Verified the correct duty date.'};assert.throws(()=>applyRollCall(state,edit,actor,staff,now),/Principal/);state=applyRollCall(state,edit,admin,staff,now);assert.equal(state.advanceLeaves.edit1.leaveKind,'OD outside');assert.ok(activeAdvanceLeave(state.advanceLeaves,['X:one'],'2026-11-10'));assert.equal(activeAdvanceLeave(state.advanceLeaves,['X:one'],'2026-11-09'),null);assert.throws(()=>applyRollCall(state,edit,admin,staff,now),/changed/);
});

test('OD outside saves short Samagam details through retries, review edits and public leave lists',async()=>{
 const payload={...input,workflowVersion:3,undertaking:true,leaveKind:'OD outside',odDetails:'CBSE workshop at regional office'},id='od_details';let state=applyRollCall({},payload,actor,staff,now,id);assert.equal(state.advanceLeaves[id].odDetails,payload.odDetails);assert.deepEqual(applyRollCall(state,payload,actor,staff,now,id),state);
 assert.throws(()=>applyRollCall(state,{...payload,odDetails:'Different duty'},actor,staff,now,id),/reference/);assert.throws(()=>applyRollCall({},{...payload,odDetails:'x'.repeat(301)},actor,staff,now,'too_long'),/300/);
 const {publicAdvanceLeaves}=await import('../cbse-advance-leave-model.js');assert.equal(publicAdvanceLeaves(state.advanceLeaves)[id].odDetails,payload.odDetails);assert.equal(publicAdvanceLeaves(state.advanceLeaves)[id].answers,undefined);
 state=applyRollCall(state,{rollOperation:'advance-leave-edit',leaveId:id,expectedRevision:1,dates:payload.dates,leaveKind:'OD outside',odDetails:'Updated workshop venue',reviewComment:'Corrected the duty venue.'},admin,staff,now+1);assert.equal(state.advanceLeaves[id].odDetails,'Updated workshop venue');assert.equal(state.advanceLeaves[id].history[1].odDetails,payload.odDetails);
 state=applyRollCall(state,{rollOperation:'advance-leave-revert',leaveId:id,expectedRevision:2,reviewComment:'Please correct duty details.'},admin,staff,now+2);
 state=applyRollCall(state,{...payload,rollOperation:'advance-leave-resubmit',leaveId:id,expectedRevision:3,requestId:'od_corrected',odDetails:'Teacher training at KVS RO'},actor,staff,now+3);assert.equal(state.advanceLeaves[id].odDetails,'Teacher training at KVS RO');assert.equal(state.advanceLeaves[id].history[3].status,'returned');
 const leave=applyRollCall({},{...payload,leaveKind:'Casual leave (CL)'},actor,staff,now,'cl');assert.equal(leave.advanceLeaves.cl.odDetails,undefined);
});

test('advance leave caps custom text at 20 characters and preserves earlier types on review',()=>{
 const other='Family duty.\nUrgent!';
 assert.equal(other.length,20);
 assert.throws(()=>applyRollCall({}, {...input,workflowVersion:3,leaveKind:'Other',otherLeaveKind:other+'!',undertaking:true},actor,staff,now,'custom'),/up to 20 characters/);
 const state=applyRollCall({},{
  ...input,workflowVersion:3,leaveKind:'Other',otherLeaveKind:other,undertaking:true,
 },actor,staff,now,'custom');
 assert.equal(state.advanceLeaves.custom.leaveKind,'Other: '+other);
 state.advanceLeaves.custom.leaveKind='Other: '+other+' Earlier detail.';
 const reviewed=applyRollCall(state,{
  rollOperation:'advance-leave-edit',leaveId:'custom',expectedRevision:1,reviewComment:'Reviewed.',
  dates:input.dates,leaveKind:state.advanceLeaves.custom.leaveKind,
 },admin,staff,now);
 assert.equal(reviewed.advanceLeaves.custom.leaveKind,state.advanceLeaves.custom.leaveKind);
});

test('teachers can update or delete their own current leave and restore Roll Call without changing other dates',()=>{
 const dayNow=Date.parse('2026-11-09T04:00:00Z');
 const original=applyRollCall({},input,actor,staff,now,'leave');
 const update={...input,rollOperation:'advance-leave-update',leaveId:'leave',expectedRevision:1,requestId:'staff_update',dates:['2026-11-11']};
 const other={id:'X:two',name:'Other Teacher'};
 assert.throws(()=>applyRollCall(original,update,other,staff,dayNow),/concerned employee/);
 const updated=applyRollCall(original,update,actor,staff,dayNow);
 assert.equal(activeAdvanceLeave(updated.advanceLeaves,[actor.id],'2026-11-09'),null);
 assert.ok(activeAdvanceLeave(updated.advanceLeaves,[actor.id],'2026-11-11'));
 assert.deepEqual(applyRollCall(updated,update,actor,staff,dayNow),updated);
 const remove={rollOperation:'advance-leave-delete',leaveId:'leave',expectedRevision:2,confirmDelete:true};
 assert.throws(()=>applyRollCall(updated,remove,other,staff,dayNow),/Only the owner/);
 const removed=applyRollCall(updated,remove,actor,staff,dayNow);
 assert.equal(removed.advanceLeaves.leave,undefined);
 assert.equal(Object.values(removed.deletedRecords)[0].deletedBy,actor.id);
 assert.throws(()=>applyRollCall(original,{...remove,expectedRevision:1},actor,staff,Date.parse('2026-11-10T04:00:00Z')),/eligible/);
 const cancelled=applyRollCall(original,{rollOperation:'advance-leave-cancel',leaveId:'leave',expectedRevision:1,dates:['2026-11-09']},actor,staff,dayNow);
 assert.equal(activeAdvanceLeave(cancelled.advanceLeaves,[actor.id],'2026-11-09'),null);
 assert.ok(activeAdvanceLeave(cancelled.advanceLeaves,[actor.id],'2026-11-11'));
});
