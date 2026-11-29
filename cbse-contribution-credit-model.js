import {academicMarkBand} from './cbse-academic-model.js';
import {approvedPB1Mark,PB1_SAMAGAM_SOURCE} from './cbse-academic-exam-kind.js';
import {remedialSessionCompleted} from './cbse-remedial-status.js';
import {mcqPreparationCredits,validMCQCreditEvaluation} from './cbse-mcq-preparation-credit.js';
import {missionMemberAllowed} from './cbse-mission-membership.js';
import {conversationThreads} from './cbse-conversation-model.js';
import {staffIndex,studentIndex} from './cbse-mission-model.js';
import {teacherIdentityIds} from './cbse-view-data.js';
export const PB1_SCORE_RATES=Object.freeze({aboveBorderline:300,borderline:0,fail:-100});
export const ATTENDANCE_SCORE_RATES=Object.freeze({improved:50,decreased:-100,maintained:25});
export const CREDIT_RULES={
 final:{label:'Perfect result with quality',rate:1000,unit:'student',mode:'review',note:'Final result and quality standard require Principal verification.'},
 pb1:{label:'PB-1 · Final Samagam performance',mode:'automatic',note:'One score per student and subject for the assigned subject teacher.'},
 attendance:{label:'CT / Co-CT · Low attendance follow-up',mode:'automatic',note:'Task 6 compares October and November 2026. Each assigned CT and Co-CT receives one score per student. Attendance above 75% in both reports earns 25 points. Other unchanged cases and missing figures earn zero.'},
 preboard:{label:'Real performance · PB-2',rate:300,unit:'student per PB exam',mode:'review',note:'Specify PB-2 and the subject. Attach actual performance evidence.'},
 weekly:{label:'Weekly test · progressive improvement',rate:200,unit:'student per weekly test',mode:'review',note:'Record previous and current test results and the week.'},
 remedial:{label:'Completed remedial class',rate:50,unit:'student per class',mode:'automatic',note:'Only present students in submitted class records.'},
 mcqQuestion:{label:'MCQ question contributed',rate:1,unit:'question',mode:'automatic',note:'Preparation only: 1 point per saved question until its contributor evaluates students using it.'},
 mcqPaper:{label:'Question paper prepared',rate:5,unit:'saved QP',mode:'automatic',note:'Preparation only: 5 points per saved QP until its creator evaluates students using it.'},
 mcq:{label:'MCQ test evaluated',rate:50,unit:'evaluated student per test',mode:'automatic',note:'One credit per evaluated student and saved QP; corrections do not multiply credit.'},
 contact:{label:'Student contact / home location update',rate:20,unit:'student',mode:'automatic',note:'Once per student per contributor, across contact and location edits.'},
 vc:{label:'Student VC · motivation and bonding',rate:30,unit:'student per completed VC',mode:'review',note:'A meeting link alone is not proof of a completed VC.'},
 news:{label:'Team News contribution',rate:20,unit:'news item',mode:'automatic',note:'One credit per News post; comments and edits do not create extra News credit.'},
 conversation:{label:'Team conversation participation',rate:10,unit:'conversation',mode:'automatic',note:'10 points per member per conversation with a saved contribution; repeated replies do not multiply credit.'},
 writing:{label:'Invigilated student writing practice',rate:40,unit:'student per extra time period',mode:'review',photoRequired:true,note:'One extra invigilated period per claim; select present students and attach a classroom photo.'},
 additional:{label:'Additional teaching period · games/library replacement',rate:35,unit:'class per week',mode:'review',photoRequired:true,note:'One award per class-section per teacher per week, with classroom photo evidence.'},
 mentorship:{label:'Prime Mentorship · teaching, bonding & attendance efforts',rate:50,unit:'student for the four-month programme',mode:'review',note:'11 Nov 2026–10 Mar 2027. One award per student for the programme, with evidence and Principal approval.'},
 custom:{label:'Add new contribution',rate:0,unit:'student per event / event',mode:'review',note:'Submit the work, benefited students and evidence. Only the Principal decides and awards the points.'}
};
const entries=v=>Object.entries(v||{}),check=(v,m)=>{if(!v)throw Error(m);};
const clean=(v,max,label)=>{check(typeof v==='string'&&v.trim()&&v.length<=max,'Enter '+label+'.');return v.trim();};
export const creditRateText=rule=>rule===CREDIT_RULES.pb1?'Category-based points per student and subject':rule===CREDIT_RULES.attendance?('+'+ATTENDANCE_SCORE_RATES.improved+' improved / '+ATTENDANCE_SCORE_RATES.decreased+' decreased / +'+ATTENDANCE_SCORE_RATES.maintained+' above 75% in both months per student'):rule.rate?rule.rate.toLocaleString('en-IN')+(rule.rate===1?' point per ':' points per ')+rule.unit:'Points decided by Principal · per student / event';
const stableKey=(kind,staffId,event,student='')=>JSON.stringify([kind,staffId,event,student]);
export function creditDirectory(faculty,mission){
 const all=staffIndex(faculty,mission),canonical=id=>typeof id==='string'&&id?(teacherIdentityIds(id,faculty,mission).filter(key=>all[key])[0]||id):'';
 const supportRole=p=>['prt','counsellor','special_educator','support','other_support'].includes(p?.kind)||/\bPRT\b|COUNSELL?OR|SPECIAL\s*EDUCATOR/i.test(p?.designation||'');
 const members=Object.fromEntries(entries(all).filter(([id,p])=>p.status==='active'&&canonical(id)===id).map(([id,p])=>{
  const aliases=entries(all).filter(([key])=>canonical(key)===id).map(([key])=>key),subjectTeacher=aliases.some(key=>/^(X|XII):/.test(key)&&!supportRole(all[key]))||Object.values(mission?.allocations||{}).some(a=>aliases.includes(a.staffId)&&a.subjectId),isCoopted=!subjectTeacher&&aliases.some(key=>key.startsWith('support:')||supportRole(all[key]));
  return [id,{id,name:p.name,designation:p.designation||p.kind||'',aliases,isCoopted}];
 }));return {all,canonical,members};
}
export function automaticCredits(data){
 const {faculty={},mission={},evaluations={},posts={}}=data,{all,canonical}=creditDirectory(faculty,mission),ledger=new Map();
 const add=(kind,member,event,student,at,detail,href,points=CREDIT_RULES[kind].rate)=>{const staffId=canonical(member);if(!all[staffId]||!member||!missionMemberAllowed(all[staffId]))return;const key=stableKey(kind,staffId,event,student);if(!ledger.has(key))ledger.set(key,{key,kind,staffId,studentKey:student,event,at:Number(at)||0,detail,href,points,origin:'automatic'});};
 if(mission.samagamPB1?.importedAt){
  const teachers=new Map();
  for(const allocation of Object.values(mission.allocations||{})){
   const id=canonical(allocation.staffId);
   if(all[id]?.status!=='active'||!missionMemberAllowed(all[id]))continue;
   const key=JSON.stringify([allocation.classId,allocation.sectionId,allocation.subjectId]);
   if(!teachers.has(key))teachers.set(key,new Set());
   teachers.get(key).add(id);
  }
  for(const person of Object.values(studentIndex(data.draft))){
   for(const [subjectId,enrolled] of entries(person.subjects)){
    if(!enrolled)continue;
    const mark=approvedPB1Mark(mission,person,subjectId);
    if(mark?.importSource!==PB1_SAMAGAM_SOURCE||mark.exam?.type!=='PB-1'||mark.absent||
       !Number.isFinite(mark.score)||!Number.isFinite(mark.maximum)||mark.maximum<=0||mark.score<0||mark.score>mark.maximum)continue;
    const assigned=teachers.get(JSON.stringify([person.classId,person.sectionId,subjectId]));
    if(assigned?.size!==1)continue;
    const band=academicMarkBand(mark);
    const category=band==='critical'||band==='red'?'fail':band==='yellow'?'borderline':'aboveBorderline';
    const label={critical:'Critical Fail',red:'Fail',yellow:'Borderline',pass:'Pass above Borderline',green:'Secure Pass'}[band];
    const subject=person.subjectCatalog?.[subjectId]?.name||subjectId;
    add('pb1',[...assigned][0],'PB-1|'+subjectId,person.key,mission.samagamPB1.importedAt,
     'PB-1 · '+person.classId+'-'+person.section+' · '+subject+' · '+label,
     'cbse-mission.html#'+new URLSearchParams({student:person.key}),PB1_SCORE_RATES[category]);
   }
  }
 }
 for(const row of data.attendanceCredit||[]){
  const {outcome}=row;
  for(const id of row.staffIds){
   const member=canonical(id);
   if(all[member]?.status==='active')
    add('attendance',member,'2026-10|2026-11',row.studentKey,Date.parse('2026-11-29T00:00:00+05:30'),
     row.classSection+' · '+(outcome==='maintained'?'Attendance above 75% in both months':'Attendance '+outcome),'cbse-task-manager.html',ATTENDANCE_SCORE_RATES[outcome]);
  }
 }
 for(const[id,p]of entries(mission.remedialPlans))if(p.status!=='cancelled')for(const[date,s]of entries(p.sessions))if((p.dates||[]).includes(date)&&remedialSessionCompleted(s))for(const key of new Set(s.presentKeys||[]))if(p.studentKeys?.includes(key))add('remedial',p.teacherId,id+':'+date,key,s.verifiedAt||s.submittedAt,`${date} · ${p.subjectName||'Remedial class'}`,'cbse-mission.html#'+new URLSearchParams({tab:'remedial',reviewPlan:id,reviewDate:date}));
 for(const r of Object.values(evaluations).filter(validMCQCreditEvaluation))add('mcq',r.originalEvaluatorId||r.evaluatorId,r.paperId,r.studentKey,r.evaluatedAt,`${r.paperId} · evaluated`,'cbse-mission.html#'+new URLSearchParams({student:r.studentKey}));
 for(const r of mcqPreparationCredits(data,canonical))add(r.kind,r.member,r.event,'',r.at,r.detail,r.href);
 for(const r of Object.values(mission.contactAudit||{}))if(r.targetType==='student'&&r.targetId&&(r.fields||[]).some(f=>['phones','numbers','location','mapLocation'].includes(f)&&JSON.stringify(r.previous?.[f]??'')!==JSON.stringify(r.next?.[f]??'')&&!!r.next?.[f]&&(typeof r.next[f]!=='object'||Object.keys(r.next[f]).length)))add('contact',r.changedBy,'',r.targetId,r.changedAt,'Contact / home location updated','cbse-mission.html#'+new URLSearchParams({student:r.targetId}));
 for(const[id,r]of entries(posts))if(r.text?.trim())add('news',r.authorId,id,'',r.createdAt,'Team News posted','cbse-mission.html#'+new URLSearchParams({tab:'news',news:id}));
 for(const t of conversationThreads(mission,data.draft||{classes:{}},faculty))for(const r of t.messages)if(!r.deletedAt&&r.visibility==='general'&&String(r.notes||r.outcome||'').trim())add('conversation',r.authorId,t.id,'',r.updatedAt||r.createdAt||t.createdAt,'Conversation participation','cbse-mission.html#'+new URLSearchParams({tab:'conversations',thread:t.id}));
 return [...ledger.values()];
}
function claimUnits(claim,canonical){const id=canonical(claim.staffId);return (claim.awardBasis==='event'?['']:claim.studentKeys?.length?claim.studentKeys:['']).map(key=>stableKey(claim.kind,id,claim.kind==='contact'?'':claim.unitEvent||claim.event,key));}
function rankCreditMembers(members){
 const rows=[...members].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
 const coopted=rows.filter(m=>m.isCoopted);return rows.map(m=>{const rank=rows.findIndex(r=>r.total===m.total)+1,tied=rows.filter(r=>r.total===m.total).length>1,next=rows.filter(r=>r.total>m.total).at(-1);return {...m,rank,tied,teamSize:rows.length,pointsToNext:next?next.total-m.total:0,...(m.isCoopted?{cooptedRank:coopted.findIndex(r=>r.total===m.total)+1,cooptedTied:coopted.filter(r=>r.total===m.total).length>1,cooptedTeamSize:coopted.length}:{})};});
}
export function regularEffortCreditMembers(members){
 return rankCreditMembers(members.map(member=>{
  const {pb1,...breakdown}=member.breakdown;
  const adjustment=pb1?.points||0;
  return {...member,breakdown,total:member.total-adjustment,automatic:member.automatic-adjustment};
 }));
}
export function creditSummary(data,bank={},now=Date.now()){
 const {all,canonical,members}=creditDirectory(data.faculty||{},data.mission||{}),ledger=automaticCredits(data),used=new Set(ledger.map(r=>r.key)),claims=[];
 const allExcluded=c=>!missionMemberAllowed(all[canonical(c.staffId)]);
 for(const[id,c]of entries(bank.claims).sort((a,b)=>(a[1].reviewedAt||a[1].submittedAt)-(b[1].reviewedAt||b[1].submittedAt)||a[0].localeCompare(b[0]))){if(allExcluded(c))continue;const units=claimUnits(c,canonical),covered=units.filter(key=>used.has(key)).length,row={...c,rate:c.kind==='custom'&&!c.pointsDecidedBy&&c.status!=='approved'?null:c.rate,requestedPoints:c.requestedPoints??null,id,staffId:canonical(c.staffId),overlapUnits:covered};claims.push(row);if(c.status!=='approved')continue;for(const[key,i]of units.map((key,i)=>[key,i]))if(!used.has(key)){used.add(key);ledger.push({key,staffId:canonical(c.staffId),kind:c.kind,studentKey:c.awardBasis==='event'?'':c.studentKeys?.[i]||'',event:c.event,at:c.reviewedAt,detail:c.title,points:c.rate,origin:'approved claim',claimId:id,href:'cbse-mission.html#'+new URLSearchParams({tab:'credits',claim:id})});}}
 const rows=Object.values(members).map(member=>{const own=ledger.filter(r=>r.staffId===member.id),pending=claims.filter(r=>r.staffId===member.id&&r.status==='pending');return {...member,total:own.reduce((n,r)=>n+r.points,0),automatic:own.filter(r=>r.origin==='automatic').reduce((n,r)=>n+r.points,0),approved:own.filter(r=>r.origin!=='automatic').reduce((n,r)=>n+r.points,0),pending:pending.length,pendingPoints:pending.reduce((n,r)=>n+(Number(r.requestedPoints)||0),0),breakdown:Object.fromEntries(Object.keys(CREDIT_RULES).map(kind=>[kind,{units:own.filter(r=>r.kind===kind).length,points:own.filter(r=>r.kind===kind).reduce((n,r)=>n+r.points,0)}]))};});
 const ranked=rankCreditMembers(rows);
 return {generatedAt:now,revision:bank.revision||0,members:ranked,ledger:ledger.sort((a,b)=>b.at-a.at),claims:claims.sort((a,b)=>b.submittedAt-a.submittedAt),pendingCount:claims.filter(c=>c.status==='pending').length,totalPoints:rows.reduce((n,r)=>n+r.total,0)};
}
export function applyCreditClaim(bank,input,actor,data,now){
 const {all,canonical}=creditDirectory(data.faculty||{},data.mission||{}),next=structuredClone(bank||{});next.claims||={};const principal=actor.id==='principal';
 if(['approve','reject','revert'].includes(input.operation)){
  check(principal,'Only the Principal can review credit claims.');check(typeof input.claimId==='string'&&/^credit_[A-Za-z0-9_-]{8,80}$/.test(input.claimId),'Choose a valid credit claim.');const c=Object.hasOwn(next.claims,input.claimId)?next.claims[input.claimId]:null;check(c,'Claim not found. Refresh the list.');check(Number.isInteger(input.expectedRevision)&&input.expectedRevision===(c.revision||0),'This claim changed. Refresh before reviewing.');check(input.operation==='revert'?c.status==='approved':c.status==='pending','This claim is no longer awaiting this action.');const comment=input.operation==='approve'?String(input.comment||'').trim():clean(input.comment,1000,'a review comment');check(comment.length<=1000,'Keep the review comment within 1,000 characters.');
  if(input.operation==='approve'){creditEvidence(bank.evidence?.[input.claimId],CREDIT_RULES[c.kind]?.photoRequired);if(c.kind==='custom'){const rate=Number(input.awardedRate),basis=input.awardBasis;check(Number.isInteger(rate)&&rate>=1&&rate<=1000000,'Enter the Principal-decided rate between 1 and 1,000,000 whole points.');check(['student-event','event'].includes(basis),'Choose points per student per event, or once per event.');check(basis!=='student-event'||c.studentKeys?.length>0,'This claim has no selected students. Award per event or ask the teacher to submit the benefited students.');c.rate=rate;c.awardBasis=basis;c.awardedPoints=rate*(basis==='student-event'?c.studentKeys.length:1);c.pointsDecidedBy='principal';}const summary=creditSummary(data,bank,now),units=claimUnits(c,canonical),existing=new Set(summary.ledger.map(r=>r.key));check(!(c.kind==='custom'&&summary.ledger.some(r=>r.kind==='custom'&&r.staffId===canonical(c.staffId)&&r.event===c.event&&(c.awardBasis==='event'||!r.studentKey||c.studentKeys?.includes(r.studentKey))))&&!units.some(key=>existing.has(key)),'Some units already have credit. Reject this claim with a comment and ask for only the missing work.');}
  c.status=input.operation==='approve'?'approved':input.operation==='reject'?'rejected':'reverted';c.comment=comment;c.reviewedAt=now;c.reviewedBy='principal';c.revision=(c.revision||0)+1;c.history||=[];c.history.push({status:c.status,comment,at:now,by:'principal',...(c.kind==='custom'&&c.pointsDecidedBy?{rate:c.rate,awardBasis:c.awardBasis,awardedPoints:c.awardedPoints}:{})});next.revision=(next.revision||0)+1;return {next,claimId:input.claimId};
 }
 if(input.operation==='attach-evidence'){
  check(all[actor.id]?.status==='active','Verify an active team member PIN.');check(typeof input.claimId==='string'&&/^credit_[A-Za-z0-9_-]{8,80}$/.test(input.claimId),'Choose a valid claim.');const c=next.claims[input.claimId];check(c&&canonical(c.staffId)===canonical(actor.id),'This claim belongs to another member.');check(c.status==='pending','Evidence is locked after review. Submit a new claim if correction is needed.');const evidence=creditEvidence(input,CREDIT_RULES[c.kind]?.photoRequired),old=next.evidence?.[input.claimId];if(old&&old.photo===evidence.photo&&old.reference===evidence.reference)return {next,claimId:input.claimId};check(!old,'Evidence is already attached and locked for review.');check(Number.isInteger(input.expectedRevision)&&input.expectedRevision===(c.revision||0),'This claim changed. Refresh before attaching evidence.');next.evidence||={};next.evidence[input.claimId]={...evidence,submittedBy:actor.id,submittedAt:now};c.hasEvidence=true;c.hasPhoto=!!evidence.photo;c.evidenceAt=now;c.revision=(c.revision||0)+1;next.revision=(next.revision||0)+1;return {next,claimId:input.claimId};
 }
 check(input.operation==='submit','Choose a credit claim action.');check(all[actor.id]?.status==='active','Choose an active team member and verify their PIN.');check(Object.hasOwn(CREDIT_RULES,input.kind),'Choose a valid contribution type.');check(typeof input.requestId==='string'&&/^[A-Za-z0-9_-]{8,80}$/.test(input.requestId),'Reload the claim form.');
 const kind=input.kind,rule=CREDIT_RULES[kind];check(rule.mode!=='automatic','Automatic contribution credit is locked. Complete the activity in its manager; points are generated from saved work.');const title=clean(input.title,160,'a short contribution title'),description=clean(input.description,2000,'the work done and supporting evidence'),event=clean(input.event,120,'the test, class, conversation or activity reference'),date=clean(input.date,10,'the activity date');check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date&&date<=new Date(now+19800000).toISOString().slice(0,10),'Choose a valid completed activity date, not a future date.');
 if(kind==='preboard')check(!/\b(?:PB|pre[ -]?board)[ -]?1\b/i.test(title+' '+event),'PB-1 scores are automatic from final Samagam marks.');
 const students=studentIndex(data.draft),studentKeys=input.studentKeys||[];check(Array.isArray(studentKeys)&&studentKeys.length<=500&&new Set(studentKeys).size===studentKeys.length&&studentKeys.every(k=>typeof k==='string'&&Object.hasOwn(students,k)),'Choose valid distinct students from the saved roster.');if(!['news','conversation','custom','additional'].includes(kind))check(studentKeys.length>0,'Select the students who benefited.');else if(kind!=='custom')check(studentKeys.length===0,'This contribution is counted once per activity, not per student.');
 let unitEvent=event,scope={};
 if(kind==='writing'){const start=String(input.startTime||''),end=String(input.endTime||'');check(/^([01]\d|2[0-3]):[0-5]\d$/.test(start)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(end)&&end>start,'Enter a valid extra-period start and end time.');unitEvent=date+'|'+start+'-'+end;scope={startTime:start,endTime:end};}
 if(kind==='additional'){const classKey=String(input.classKey||''),parts=classKey.split(':');check(parts.length===2&&Object.hasOwn(data.draft.classes||{},parts[0])&&Object.hasOwn(data.draft.classes[parts[0]].sections||{},parts[1]),'Choose a saved class and section.');const day=new Date(date+'T00:00:00Z'),delta=(day.getUTCDay()+6)%7;day.setUTCDate(day.getUTCDate()-delta);const weekStart=day.toISOString().slice(0,10);check(!input.weekStart||input.weekStart===weekStart,'The selected week does not match the activity date.');unitEvent=classKey+'|'+weekStart;scope={classKey,weekStart};}
 if(kind==='mentorship'){check(date>='2026-11-11'&&date<='2027-03-10','Choose a mentorship activity date within 11 Nov 2026–10 Mar 2027.');unitEvent='prime-mentorship-2026-11-11_2027-03-10';}
 const evidence=creditEvidence(input,rule.photoRequired);
 const rate=kind==='custom'?null:rule.rate;const units=studentKeys.length||1,staffId=canonical(actor.id),claim={staffId,submittedBy:actor.id,contributorName:all[actor.id].name,kind,title,description,event,unitEvent,...scope,hasEvidence:true,hasPhoto:!!evidence.photo,evidenceAt:now,studentKeys:[...studentKeys].sort(),date,rate,requestedPoints:rate===null?null:rate*units,...(kind==='custom'?{pointsDecision:'principal'}:{}),status:'pending',submittedAt:now,revision:0};
 const id='credit_'+input.requestId,prior=next.claims[id];if(prior){check(['staffId','submittedBy','kind','title','description','event','studentKeys','date','rate','unitEvent'].every(k=>k==='rate'&&kind==='custom'||JSON.stringify(k==='studentKeys'?prior[k]||[]:prior[k])===JSON.stringify(claim[k])),'This request was already used for a different claim. Reload the form.');const previous=next.evidence?.[id];check(previous?.photo===evidence.photo&&previous?.reference===evidence.reference,'This request was already used with different evidence. Reload the claim form.');return {next,claimId:id};}
 if(kind==='writing')check(!Object.values(next.claims).some(c=>c.kind==='writing'&&canonical(c.staffId)===staffId&&c.date===date&&['pending','approved'].includes(c.status)&&c.startTime<claim.endTime&&c.endTime>claim.startTime&&c.studentKeys?.some(key=>studentKeys.includes(key))),'A writing-practice claim already covers some selected students during this time period.');
 const wanted=new Set(claimUnits(claim,canonical)),summary=creditSummary(data,bank,now);check(!summary.ledger.some(r=>wanted.has(r.key)),'Credit already exists for this activity. Claim only missing work.');check(!Object.values(next.claims).filter(c=>c.status==='pending').some(c=>claimUnits(c,canonical).some(key=>wanted.has(key))),'A claim for this activity is already awaiting review.');
 next.claims[id]=claim;next.evidence||={};next.evidence[id]={...evidence,submittedBy:actor.id,submittedAt:now};next.revision=(next.revision||0)+1;return {next,claimId:id};
}

export function creditMotivation(member){
 const position=(member.isCoopted?(member.tied?'Joint overall position #':'Overall position #'):(member.tied?'Joint position #':'Position #'))+member.rank+' of '+member.teamSize,cooptedPosition=member.isCoopted?(member.cooptedTied?'Joint co-opted position #':'Co-opted position #')+member.cooptedRank+' of '+member.cooptedTeamSize:'';
 let guidance=!member.breakdown?.remedial?.units?'Organise a remedial class: earn 50 points per present student after submitting attendance and a class photo.':!member.breakdown?.mcq?.units?'Evaluate an MCQ test: earn 50 points per evaluated student.':!member.breakdown?.contact?.units?'Update a student’s contact or home location: earn 20 points per student.':'Keep supporting students through remedial classes and MCQ evaluations.';
 if(member.pointsToNext)guidance+=' '+member.pointsToNext+' more points will match the next higher score.';else if(member.total>0)guidance='You are leading—keep supporting students! '+guidance;
 return {position,cooptedPosition,guidance};
}

export function creditEvidence(input={},photoRequired=false){
 const photo=input?.photo||'',reference=String(input?.evidenceReference??input?.reference??'').trim();check(typeof photo==='string'&&(!photo||photo.length<=100000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)),'Attach a compressed JPEG evidence photo smaller than 100 KB.');check(reference.length<=1500,'Keep the evidence reference within 1,500 characters.');check(photo||reference.length>=8,'Attach an evidence photo or provide a specific report/document/meeting reference.');check(!photoRequired||!!photo,'A classroom evidence photo is required for this claim.');return {photo,reference};
}
