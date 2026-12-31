import {ppcStaffRoster} from './ppc-staff-roster.js';
import {PPC_DAYS,PPC_STATUS} from '../cbse-ppc-2027.js';
import {PPC_SEED} from './ppc-2027-seed.js';

const nameKey=value=>String(value||'').toLowerCase().replace(/\b(mr|mrs|ms|shri|smt|dr)\b/g,'').replace(/[^a-z0-9]/g,'');
export function ppcTeacher(staff,entry,className){
 if(Object.hasOwn(entry,'staffId'))return staff[entry.staffId]?.name?entry.staffId:'';
 const name=nameKey(entry.teacher);
 const matches=Object.entries(staff).filter(([,person])=>name?nameKey(person.name)===name:
  person.classRoles?.some(role=>role.role==='CT'&&[role.classId,role.sectionName].join(' ').toUpperCase()===className));
 return matches.length===1?matches[0][0]:'';
}

export function ppcDraft(){
 return {published:true,sections:structuredClone(PPC_SEED),staffStatus:{}};
}

export function ppcView(store,staff,actor){
 const sections=Object.entries(store.sections||{}).flatMap(([className,row])=>{
  const staffId=ppcTeacher(staff,row,className);
  if(!actor.principal&&!actor.ids.includes(staffId))return [];
  return [{className,teacher:staff[staffId]?.name||row.teacher||'',staffId,daily:row.daily||{},
   enrolled:row.enrolled??null,revision:row.revision||0,updatedAt:row.updatedAt||null}];
 });
 const roster=ppcStaffRoster(staff);
 const teachers=(actor.principal?roster:roster.filter(person=>person.id===actor.id)).map(person=>{
  const saved=person.id?store.staffStatus?.[person.id]||{}:{};
  return {...person,registration:saved.registration||'unknown',quiz:saved.quiz||'unknown',revision:saved.revision||0,updatedAt:saved.updatedAt||null};
 });
 return {published:!!store.published,sections,teachers};
}

export function updatePpc(current,input,staff,actor,now){
 const store=structuredClone(current||ppcDraft());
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
  const old=store.staffStatus?.[id];
  if((old?.revision||0)!==input.revision)throw Error('The teacher’s PPC status changed. Reopen the tracker.');
  const valid=value=>PPC_STATUS.some(([key])=>key===value);
  if(!valid(input.registration)||!valid(input.quiz))throw Error('Choose a registration status and a quiz status.');
  store.staffStatus||={};
  store.staffStatus[id]={registration:input.registration,quiz:input.quiz,revision:input.revision+1,updatedAt:now};
  return store;
 }
 if(input.operation!=='ppc-class-save'||!Object.hasOwn(store.sections,input.className))throw Error('Choose a class section.');
 const row=store.sections[input.className],assigned=ppcTeacher(staff,row,input.className);
 if(!actor.principal&&!actor.ids.includes(assigned))throw Error('Only the assigned class teacher can update this section.');
 if((row.revision||0)!==input.revision)throw Error('The section changed. Reopen the tracker before saving.');
 if(!input.daily||typeof input.daily!=='object'||Array.isArray(input.daily)||
  Object.entries(input.daily).some(([day,count])=>!PPC_DAYS.includes(day)||!Number.isSafeInteger(count)||count<0||count>999))
  throw Error('Enter whole-number counts for the listed dates.');
 if(input.enrolled!==null&&(!Number.isSafeInteger(input.enrolled)||input.enrolled<1||input.enrolled>999))throw Error('Enter a valid enrolment total.');
 if(input.enrolled!==null&&Object.values(input.daily).reduce((sum,count)=>sum+count,0)>input.enrolled)
  throw Error('The cumulative registrations exceed enrolment. Count each student only once.');
 if(input.staffId!==undefined){
  if(!actor.principal||input.staffId&&!Object.hasOwn(staff,input.staffId))throw Error('Choose an active class teacher.');
  row.staffId=input.staffId;
  if(input.staffId)row.teacher=staff[input.staffId].name;
 }
 row.daily={...input.daily};
 row.enrolled=input.enrolled;
 row.revision=input.revision+1;
 row.updatedAt=now;
 return store;
}
