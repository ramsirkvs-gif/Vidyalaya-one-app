import {studentIndex} from './cbse-mission-model.js';

export const studyMaterialClasses=['X','XII'];

export function studyMaterialSubjects(draft,classId,{combineMaths=false}={}){
 if(!studyMaterialClasses.includes(classId))throw Error('Choose Class X or XII.');
 const groups=new Map();
 for(const student of Object.values(studentIndex(draft))){
  if(student.classId!==classId)continue;
  for(const [id,enrolled] of Object.entries(student.subjects||{})){
   const name=student.subjectCatalog[id]?.name?.trim();
   if(!enrolled||!name)continue;
   const normalized=name.replace(/\s+/g,' ').toLocaleUpperCase('en-IN');
   const combined=combineMaths&&classId==='X'&&/^(MATHS|MATHEMATICS)( (BASIC|STANDARD))?$/.test(normalized);
   const key=combined?'MATHS':normalized;
   if(!groups.has(key))groups.set(key,{name:combined?'Maths':name,students:new Map()});
   groups.get(key).students.set(student.key,{key:student.key,name:student.name,section:student.section,roll:student.roll});
  }
 }
 return groups;
}

function validDistributionDate(date,today){
 return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&
  Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date<=today;
}

export function applyStudyMaterialChanges(records,changes,students,teacher,now,today){
 if(!Array.isArray(changes)||!changes.length||changes.length>600)throw Error('Change at least one student’s distribution status or date.');
 const next={...records},seen=new Set();
 for(const change of changes){
  const {key,status,date,expectedVersion}=change||{};
  if(!students.has(key)||seen.has(key)||!['yes','no'].includes(status)||
     status==='yes'&&!validDistributionDate(date,today)||status==='no'&&date)
   throw Error('Choose Yes or No for each student and enter a valid handover date for Yes.');
  if((records?.[key]?.version||0)!==expectedVersion)throw Error('A marked student was updated by another teacher. Reload the list before saving.');
  seen.add(key);
  next[key]={status,...(status==='yes'?{date}:{}),teacher,updatedAt:now,version:expectedVersion+1};
 }
 return next;
}
