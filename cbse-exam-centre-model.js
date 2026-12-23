import {winterAttendanceDay,winterAttendanceComplete} from './cbse-winter-timetable.js';
import {schoolPreboard2DateSheet} from './cbse-preboard2-datesheet.js';
import {schoolPreboard1DateSheet} from './cbse-preboard1-datesheet.js';
import {schoolBoardDateSheet} from './cbse-board-datesheet-model.js';
export const examCentreToday=now=>new Date(now+19800000).toISOString().slice(0,10);
export function examCentrePaper(draft,input){
 if(input.exam==='winter')return winterAttendanceDay(draft,input);
 if(!['cbse','preboard1','preboard2'].includes(input.exam)||!['X','XII'].includes(input.classId))throw Error('Choose a published examination and standard.');
 const paper=(input.exam==='preboard2'?schoolPreboard2DateSheet:input.exam==='preboard1'?schoolPreboard1DateSheet:schoolBoardDateSheet)(draft,input.classId).rows.find(p=>p.id===input.paperId);if(!paper||!paper.codeConfirmed)throw Error('This paper or its school mapping changed. Reopen the date sheet.');
 return {...paper,exam:input.exam,storeKey:input.exam+'_'+input.classId+'_'+paper.date.replaceAll('-','')+'_'+paper.codes.join('-')};
}
export function examCentreRoster(draft,contacts,paper,transfers){
 return paper.studentKeys.map(key=>{const [classId,sectionId,id]=key.split(':'),section=draft.classes?.[classId]?.sections?.[sectionId],student=section?.students?.[id],contact=contacts?.[key]||{};if(!student)return null;return {key,classId,sectionId,section:section.name,roll:student.roll,name:student.name,...(transfers?.[key]?.date<=paper.date?{transfer:transfers[key]}:{}),contact:Object.fromEntries(['guardian','location','mapLocation','phones','numbers'].filter(k=>contact[k]!==undefined).map(k=>[k,contact[k]]))};}).filter(Boolean).sort((a,b)=>a.section.localeCompare(b.section,undefined,{numeric:true})||String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true})||a.name.localeCompare(b.name));
}
export function examCentreRecords(value={},principal=false){
 const students={...value.students};
 if(value.exam==='winter'){
  for(const entry of Object.values(value.audit||{})){
   const saved=students[entry.studentKey];
   const present=[entry.current,entry.previous].find(record=>record?.status==='reported');
   if(entry.studentKey&&saved?.status!=='reported'&&present){
    students[entry.studentKey]={...present,revision:saved?.revision??present.revision};
   }
  }
 }
 const fields=['status','reportedAt','updatedAt','updatedBy','updatedByName','revision',...(principal?['reason']:[])];
 return Object.fromEntries(Object.entries(students).map(([key,record])=>[key,
  Object.fromEntries(fields.filter(field=>record[field]!==undefined).map(field=>[field,record[field]]))]));
}
export function applyExamCentreAttendance(current,input,actor,paper,now,{winterBatch=false,allowPastWinter=false}={}){
 if(!actor||!actor.id||actor.role!=='principal'&&actor.status!=='active')throw Error('Use an active staff identity or Principal session.');
 if(!paper.studentKeys.includes(input.studentKey))throw Error('This student is not enrolled for the selected paper.');
 if(!['reported','not-reported','unconfirmed'].includes(input.status))throw Error('Choose a valid exam-centre attendance status.');
 const today=examCentreToday(now),principal=actor.role==='principal',reason=String(input.reason||'').trim();if(paper.date>today||!principal&&paper.date!==today&&!(allowPastWinter&&paper.exam==='winter'))throw Error('Attendance can be recorded only on the scheduled exam date.');if(principal&&paper.date<today&&reason.length<10)throw Error('Explain this past-exam correction in at least 10 characters.');if(reason.length>500||reason&&reason.split(/\s+/).length>100)throw Error('Keep the correction reason within 100 words and 500 characters.');
 if(!/^[A-Za-z0-9_-]{8,100}$/.test(input.requestId||''))throw Error('Reopen the attendance form before saving.');
 const next=structuredClone(current||{});if(next.paperKey&&next.paperKey!==paper.storeKey)throw Error('The examination record does not match this paper.');next.students||={};next.audit||={};const old=next.students[input.studentKey];
 if(old?.requestId===input.requestId&&old.updatedBy===actor.id&&old.status===input.status)return next;
 // Winter saves add arrivals. Repeated marks and concurrent absence initialization are harmless.
 if(paper.exam==='winter'&&(old?.status==='reported'||old?.status==='not-reported'&&input.status==='not-reported'))return next;
 const additiveWinterMark=paper.exam==='winter'&&input.status==='reported';
 if(!Number.isInteger(input.expectedRevision)||!additiveWinterMark&&input.expectedRevision!==(old?.revision||0))throw Error('Another staff member updated this student. Refresh attendance before saving.');
 if((old?.status||'unconfirmed')===input.status)throw Error('Choose a different attendance status.');
 const record={status:input.status,updatedAt:now,updatedBy:actor.id,updatedByName:actor.name,revision:(old?.revision||0)+1,requestId:input.requestId,reportedAt:input.status==='reported'?(old?.status==='reported'?old.reportedAt:now):null,...(reason?{reason}:{})};
 next.paperKey=paper.storeKey;next.exam=paper.exam;next.classId=paper.classId;next.date=paper.date;next.codes=paper.codes;next.subject=paper.name;next.students[input.studentKey]=record;next.revision=(next.revision||0)+1;next.updatedAt=now;next.audit['change_'+next.revision]={studentKey:input.studentKey,previous:old||null,current:structuredClone(record),actorId:actor.id,actorName:actor.name,changedAt:now};if(paper.exam==='winter'){delete next.winterFinalizedAt;if(!winterBatch&&winterAttendanceComplete(paper.studentKeys,next.students))next.attendanceCompletedAt||=now;}return next;
}

export function applyExamCentreAttendanceBatch(current,input,actor,paper,now,{allowPastWinter=false}={}){
 if(!Array.isArray(input.changes)||!input.changes.length||input.changes.length>500||new Set(input.changes.map(c=>c?.studentKey)).size!==input.changes.length)throw Error('Choose distinct students for this attendance save.');
 let next=structuredClone(current||{});for(const change of input.changes){if(!change||typeof change!=='object')throw Error('Choose valid attendance changes.');next=applyExamCentreAttendance(next,{studentKey:change.studentKey,status:change.status,expectedRevision:change.expectedRevision,requestId:change.requestId,reason:input.reason},actor,paper,now,{winterBatch:true,allowPastWinter});}if(paper.exam==='winter'&&winterAttendanceComplete(paper.studentKeys,next.students))next.attendanceCompletedAt||=now;return next;
}
