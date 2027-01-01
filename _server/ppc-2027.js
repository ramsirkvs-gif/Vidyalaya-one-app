import {ppcStaffRoster} from './ppc-staff-roster.js';
import {PPC_DAYS,PPC_STATUS} from '../cbse-ppc-2027.js';
import {PPC_SEED} from './ppc-2027-seed.js';

// Section totals from the supplied school enrolment workbook.
const sectionEnrolment={
 'VI A':40, 'VI B':40, 'VI C':40, 'VI D':40,
 'VII A':40, 'VII B':41, 'VII C':38, 'VII D':41,
 'VIII A':37, 'VIII B':42, 'VIII C':43, 'VIII D':38,
 'IX A':42, 'IX B':44, 'IX C':38, 'IX D':37,
 'X A':24, 'X B':27, 'X C':24, 'X D':22,
 'XI A':42, 'XI B':35, 'XI C':40, 'XI D':39, 'XI E':37,
 'XII A':24, 'XII B':29, 'XII C':26, 'XII D':35, 'XII E':27
};

const sectionPositions=new Map(Object.keys(sectionEnrolment).map((name,index)=>[name,index]));
const sectionPosition=name=>sectionPositions.get(name)??sectionPositions.size;

const nameKey=value=>String(value||'').toLowerCase().replace(/\b(mr|mrs|ms|shri|smt|dr)\b/g,'').replace(/[^a-z0-9]/g,'');
function ppcStaffId(staff,id){
 if(!id)return '';
 if(Object.hasOwn(staff,id))return id;
 return Object.keys(staff).find(key=>staff[key].ppcAliases?.some(alias=>alias.id===id))||'';
}

function ppcSavedStatus(store,staff,id){
 return store.staffStatus?.[id]||staff[id]?.ppcAliases?.map(alias=>store.staffStatus?.[alias.id])
  .filter(Boolean).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];
}

export function ppcTeacher(staff,entry,className){
 if(Object.hasOwn(entry,'staffId'))return ppcStaffId(staff,entry.staffId);
 const name=nameKey(entry.teacher);
 const matches=Object.entries(staff).filter(([,person])=>name?(nameKey(person.name)===name||person.ppcAliases?.some(alias=>nameKey(alias.name)===name)):
  person.classRoles?.some(role=>role.role==='CT'&&[role.classId,role.sectionName].join(' ').toUpperCase()===className));
 return matches.length===1?matches[0][0]:'';
}

function ppcClassTeachers(staff,row,className,mohan){
 const staffId=ppcTeacher(staff,row,className);
 const coIds=Object.hasOwn(row,'coStaffId')?[ppcStaffId(staff,row.coStaffId)]:Object.entries(staff)
  .filter(([,person])=>person.classRoles?.some(role=>role.role==='Co-CT'&&
   [role.classId,role.sectionName].join(' ').toUpperCase()===className)).map(([id])=>id);
 const ctIds=[...new Set([staffId,className==='XII E'?mohan?.id:''].filter(Boolean))];
 return [
  ...ctIds.map(id=>({id,name:staff[id].name,role:'CT'})),
  ...coIds.filter(id=>id&&!ctIds.includes(id)&&Object.hasOwn(staff,id))
   .map(id=>({id,name:staff[id].name,role:'Co-CT'}))
 ];
}

export function ppcDraft(){
 return {published:true,sections:structuredClone(PPC_SEED),staffStatus:{}};
}

export function ppcView(store,staff,actor){
 const roster=ppcStaffRoster(staff);
 const mohan=roster.find(person=>person.serial===8);
 const aman=roster.find(person=>person.serial===17);
 const sections=Object.entries(store.sections||{}).flatMap(([className,row])=>{
  const staffId=ppcTeacher(staff,row,className);
  const classTeachers=ppcClassTeachers(staff,row,className,mohan);
  const additionalEditors=aman?.id&&!classTeachers.some(person=>person.id===aman.id)?
   [{id:aman.id,name:aman.name,role:'Additional updater'}]:[];
  if(!actor.principal&&![...classTeachers,...additionalEditors].some(person=>actor.ids.includes(person.id)))return [];
  return [{className,teacher:staff[staffId]?.name||row.teacher||'',staffId,classTeachers,additionalEditors,daily:row.daily||{},
   enrolled:sectionEnrolment[className]??row.enrolled??null,enrolmentLocked:Object.hasOwn(sectionEnrolment,className),revision:row.revision||0,updatedAt:row.updatedAt||null}];
 });
 sections.sort((a,b)=>sectionPosition(a.className)-sectionPosition(b.className)||a.className.localeCompare(b.className));
 const teachers=(actor.principal?roster:roster.filter(person=>person.id===actor.id)).map(person=>{
  const saved=person.id?ppcSavedStatus(store,staff,person.id)||{}:{};
  const confirmed=person.designation==='Principal'||registeredStaffSerials.has(person.serial);
  // The Principal confirmed Ganga Devi’s registration separately from the workbook.
  const registration=saved.registration||(confirmed||person.serial===13?'yes':'unknown');
  return {...person,registration,quiz:saved.quiz||'unknown',revision:saved.revision||0,updatedAt:saved.updatedAt||null};
 });
 return {published:!!store.published,sections,teachers,decemberSnapshot:store.decemberSnapshot||null,januaryReconciliation:store.januaryReconciliation||null};
}

// PPC figures supplied on 31 December. Later date cells were blank or placeholder zeros.
const decemberSnapshot={
 'VI A':[0,0,0,0], 'VI B':[0,0,0,0], 'VI C':[0,3,2],
 'VII D':[0,41,0,0], 'VIII B':[0,3,9,18], 'VIII D':[0,0,0,19],
 'IX A':[0,0,0,25], 'IX B':[5,3,7,8], 'IX D':[8,8,0,21],
 'X A':[5,4,15,0], 'XI E':[0,0,0,1], 'XII A':[0,0,0,24],
 'XII B':[0,0,1], 'XII E':[0,0,0,7]
};
const registeredStaffSerials=new Set([8,11,12,14,16,17,20,22,23,26,28,29,30,31,34,35,36,40,54]);
const snapshotDay='2026-12-31';

function applyDecemberSnapshot(store,staff,now){
 if(store.decemberSnapshot)return store;
 const skippedSections=[];
 const skippedTeachers=['Sushil Yadav'];
 for(const [className,counts] of Object.entries(decemberSnapshot)){
  const row=store.sections?.[className];
  if(!row){skippedSections.push(className);continue;}
  const daily={...row.daily};
  let preserved=false;
  counts.forEach((count,index)=>{
   const day=PPC_DAYS[index];
   if((row.daily?.[day]??0)>0&&!count||row.updatedAt&&row.daily?.[day]!=null){
    if(row.daily[day]!==count)preserved=true;
    return;
   }
   daily[day]=count;
  });
  if(row.enrolled!=null&&Object.values(daily).reduce((sum,count)=>sum+count,0)>row.enrolled){
   skippedSections.push(className);
   continue;
  }
  if(preserved)skippedSections.push(className);
  if(Object.entries(daily).some(([day,count])=>row.daily?.[day]!==count)){
   Object.assign(row,{daily,revision:(row.revision||0)+1,updatedAt:now});
  }
 }
 store.staffStatus||={};
 for(const person of ppcStaffRoster(staff)){
  if(!registeredStaffSerials.has(person.serial))continue;
  if(!person.id){skippedTeachers.push(person.name);continue;}
  const saved=store.staffStatus[person.id];
  if(saved?.registration==='yes')continue;
  if(saved?.registration==='no'){skippedTeachers.push(person.name);continue;}
  store.staffStatus[person.id]={...saved,registration:'yes',quiz:saved?.quiz||'unknown',
   revision:(saved?.revision||0)+1,updatedAt:now};
 }
 store.decemberSnapshot={day:snapshotDay,appliedAt:now,skippedSections,skippedTeachers};
 return store;
}

const januaryReconciliation={
 'VI C':{before:0,add:{'2026-12-29':3,'2026-12-30':2}},
 'VIII B':{before:23,add:{'2027-01-01':13}},
 'IX C':{before:0,add:{'2026-12-31':4}},
 'XI E':{before:0,add:{'2026-12-31':1}},
 'XII D':{before:0,add:{'2026-12-28':7,'2026-12-29':8,'2026-12-30':8}}
};

function reconcileJanuary(store,now){
 if(store.januaryReconciliation)return store;
 const applied=[],review=[];
 for(const [className,{before,add}] of Object.entries(januaryReconciliation)){
  const row=store.sections?.[className];
  const daily=row?.daily||{};
  const previous=Object.entries(daily).filter(([day])=>day<='2027-01-01').reduce((sum,[,count])=>sum+count,0);
  const merged={...daily,...add};
  const total=Object.values(merged).reduce((sum,count)=>sum+count,0);
  if(!row||previous!==before||Object.keys(add).some(day=>Object.hasOwn(daily,day))||total>sectionEnrolment[className]){
   review.push(className);
   continue;
  }
  Object.assign(row,{daily:merged,revision:(row.revision||0)+1,updatedAt:now});
  applied.push(className);
 }
 store.januaryReconciliation={applied,review,updatedAt:now};
 return store;
}

export function updatePpc(current,input,staff,actor,now){
 const store=structuredClone(current||ppcDraft());
 if(input.operation==='ppc-reconcile-january'){
  if(!actor.principal)throw Error('Principal access required.');
  return reconcileJanuary(store,now);
 }
 if(input.operation==='ppc-import-december-snapshot'){
  if(!actor.principal)throw Error('Principal access required.');
  return applyDecemberSnapshot(store,staff,now);
 }
 if(input.operation==='ppc-publish'){
  if(!actor.principal)throw Error('Principal access required.');
  store.published=true;
  store.publishedAt||=now;
  return store;
 }
 if(!store.published&&!actor.principal)throw Error('The PPC tracker has not been published.');
 if(input.operation==='ppc-staff-save'){
  const id=actor.principal?input.targetId:actor.id;
  if(!Object.hasOwn(staff,id))throw Error('Choose an active teacher.');
  const old=ppcSavedStatus(store,staff,id);
  if((old?.revision||0)!==input.revision)throw Error('The teacher’s PPC status changed. Reopen the tracker.');
  const valid=value=>PPC_STATUS.some(([key])=>key===value);
  if(!valid(input.registration)||input.quiz!==undefined&&!valid(input.quiz))throw Error('Choose a valid PPC status.');
  store.staffStatus||={};
  store.staffStatus[id]={registration:input.registration,quiz:input.quiz??old?.quiz??'unknown',revision:input.revision+1,updatedAt:now};
  return store;
 }
 if(input.operation!=='ppc-class-save'||!Object.hasOwn(store.sections,input.className))throw Error('Choose a class section.');
 const row=store.sections[input.className];
 if(!actor.principal){
  const roster=ppcStaffRoster(staff);
  const mohan=roster.find(person=>person.serial===8);
  const aman=roster.find(person=>person.serial===17);
  const assigned=ppcClassTeachers(staff,row,input.className,mohan);
  if(!(aman?.id&&actor.ids.includes(aman.id))&&!assigned.some(person=>actor.ids.includes(person.id)))
   throw Error('Only an assigned CT, Co-CT or additional updater can update this section.');
 }
 if((row.revision||0)!==input.revision)throw Error('The section changed. Reopen the tracker before saving.');
 if(!input.daily||typeof input.daily!=='object'||Array.isArray(input.daily)||
  Object.entries(input.daily).some(([day,count])=>!PPC_DAYS.includes(day)||!Number.isSafeInteger(count)||count<0||count>999))
  throw Error('Enter whole-number counts for the listed dates.');
 const locked=Object.hasOwn(sectionEnrolment,input.className);
 const enrolled=locked?sectionEnrolment[input.className]:input.enrolled;
 const total=Object.values(input.daily).reduce((sum,count)=>sum+count,0);
 const previousTotal=Object.values(row.daily||{}).reduce((sum,count)=>sum+count,0);
 if(enrolled!==null&&(!Number.isSafeInteger(enrolled)||enrolled<1||enrolled>999))throw Error('Enter a valid enrolment total.');
 if(enrolled!==null&&total>enrolled&&(!locked||total>previousTotal))
  throw Error('The cumulative registrations exceed enrolment. Count each student only once.');
 if(input.staffId!==undefined){
  if(!actor.principal||input.staffId&&!Object.hasOwn(staff,input.staffId))throw Error('Choose an active class teacher.');
  row.staffId=input.staffId;
  if(input.staffId)row.teacher=staff[input.staffId].name;
 }
 if(input.coStaffId!==undefined){
  if(!actor.principal||input.coStaffId&&!Object.hasOwn(staff,input.coStaffId))throw Error('Choose an active co-class teacher.');
  row.coStaffId=input.coStaffId;
 }
 row.daily={...input.daily};
 if(!locked)row.enrolled=enrolled;
 row.revision=input.revision+1;
 row.updatedAt=now;
 return store;
}
