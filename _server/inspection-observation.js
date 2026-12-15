import {createHash} from 'node:crypto';
import {inspectionProformaKind,inspectionFormFields} from '../cbse-inspection-proforma-model.js';

const itanagarPanel=[
 {name:'Sanjay Kumar',title:'Sh.',role:'Principal',school:'PM SHRI Kendriya Vidyalaya, Miao',mode:'Virtual',participation:'Morning assembly, selected classroom observations and post-inspection meeting'},
 {name:'Om Prakash',title:'Sh.',role:'Principal',school:'PM SHRI Kendriya Vidyalaya, Tezu',mode:'Physical presence'},
 {name:'Neeraj Singh Meena',title:'Sh.',role:'Principal',school:'Kendriya Vidyalaya NERIST, Nirjuli',mode:'Physical presence'},
 {name:'Ashutosh Singh',title:'Dr.',role:'Principal',school:'Kendriya Vidyalaya No. 2, Imphal',mode:'Virtual',participation:'Morning assembly, selected classroom observations and post-inspection meeting'},
 {name:'Pramod Parashar',title:'Sh.',role:'Headmaster',school:'PM SHRI Kendriya Vidyalaya No. 2, Itanagar',mode:'Physical presence'}
];
export const inspectionObservers=itanagarPanel.map(member=>member.name);
const observerAliases={'Omprakash':'Om Prakash','Neeraj Meena':'Neeraj Singh Meena'};
export function inspectionPlanForView(plan,inspection){
 const assignments=Object.fromEntries(Object.entries(plan?.assignments||{})
  .map(([key,name])=>[key,inspection==='nerist'?name:observerAliases[name]||name])
  .filter(([,name])=>inspection==='nerist'||inspectionObservers.includes(name)));
 return {...plan,revision:plan?.revision||0,assignments};
}

export const inspectionTeacherName=value=>String(value||'').normalize('NFKC').toUpperCase().replace(/^(?:(?:MR|MRS|MS|MISS|SHRI|SH|SMT|DR)\b[.\s]*)+/,'').replace(/[^\p{L}\p{N}]/gu,'');
export function normalizeInspectionMeetURL(value){
 if(typeof value!=='string')return null;
 const text=value.trim();
 if(!text)return '';
 const code=/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(text)?text:
  text.match(/(?:^|[\s<(])(?:https:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?=$|[\s/?#>),.])/i)?.[1];
 return code?'https://meet.google.com/'+code.toLowerCase():null;
}

export function inspectionMeetAssignments(value,names){
 const {assignments,absent=[]}=inspectionPlanForView(value?.plan,'itanagar');
 return Object.entries(assignments).flatMap(([key,observer])=>{
  const [index,period]=key.split('-').map(Number),teacher=value?.teachers?.[index],member=itanagarPanel.find(person=>person.name===observer);
  if(!member||absent.includes(index)||!teacher?.[2]?.[period]||names&&!names.has(inspectionTeacherName(teacher[0])))return [];
  const saved=value.meets?.[key];
  return [{key,observer,observerLabel:member.title+' '+observer,teacher:teacher[0],virtual:member.mode==='Virtual',period:period+1,time:inspectionPeriods[period],lesson:teacher[2][period],url:member.mode==='Virtual'&&saved?.observer===observer?saved.url:''}];
 });
}

export function inspectionFormSlots(value){
 const designations=value?.designations||inspectionDesignations(value?.teachers||[]);
 return inspectionMeetAssignments(value).map(slot=>{
  const designation=designations[Number(slot.key.split('-')[0])]||'';
  return {...slot,designation,kind:inspectionProformaKind(designation)};
 });
}
export const inspectionFormId=(observer,key)=>createHash('sha256').update(observer+'|'+key).digest('hex');
export function inspectionFormValues(kind,values){
 if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Enter valid observation fields.');
 const fields=inspectionFormFields(kind);
 for(const [key,value] of Object.entries(values)){
  if(!Object.hasOwn(fields,key)||!(fields[key]==='check'?typeof value==='boolean':typeof value==='string'))throw Error('An observation entry is invalid or too long.');
 }
 return values;
}

export function sharedItanagarInspection(value,{includeRoster=false}={}){
 const {assignments,absent=[]}=inspectionPlanForView(value?.plan,'itanagar');
 const teachers=value?.teachers||[],designations=value?.designations||inspectionDesignations(teachers);
 const absentSet=new Set(absent),assigned=new Set();
 const rosterPositions=new Map(includeRoster?inspectionRosterOrder(teachers).map((index,position)=>[index,position]):[]);
 const slots=Object.fromEntries(itanagarPanel.map(member=>[member.name,[]]));
 for(const [key,observer] of Object.entries(assignments)){
  const [index,period]=key.split('-').map(Number),teacher=teachers[index];
  if(!absentSet.has(index)&&teacher?.[2]?.[period]){
   assigned.add(index);
   const meet=value.meets?.[key];
   const designation=designations[index]||'';
   slots[observer][period]={teacher:teacher[0],designation,formKind:inspectionProformaKind(designation),wing:teacher[1],lesson:teacher[2][period],...(includeRoster?{rosterPosition:rosterPositions.get(index)}:{}),...(meet?.observer===observer&&itanagarPanel.some(member=>member.name===observer&&member.mode==='Virtual')?{meet:meet.url}:{})};
  }
 }
 const settings=inspectionSettingsFor('itanagar');
 const unassigned=includeRoster?teachers.flatMap(([teacher,wing],index)=>{
  const designation=designations[index]||'';
  if(assigned.has(index)||/\bvacant\b/i.test(teacher)||/^(principal|vice[ -]principal|vp|nurse)$/i.test(designation.trim()))return [];
  const onLeave=absentSet.has(index)&&value?.scheduledLeave?.includes(index);
  return [{teacher,wing,designation,rosterPosition:rosterPositions.get(index),...(onLeave?{onLeave:true}:{})}];
 }):[];
 return {ok:true,...(includeRoster?{unassigned}:{}),title:settings.title,dateLabel:settings.dateLabel,panel:itanagarPanel,periods:inspectionPeriods,slots,centralMeet:value?.centralMeet||''};
}
export const inspectionPeriods=['08:20–09:00','09:00–09:40','09:40–10:20','10:20–11:00','11:30–12:10','12:10–12:50','12:50–13:30','13:30–14:10'];

const inspectionSettings={
 itanagar:{date:'2026-12-16',dateLabel:'Wednesday, 16 December 2026',title:'Inspection KV 1 Itanagar',
  school:'PM SHRI Kendriya Vidyalaya No. 1, Itanagar',observers:inspectionObservers,panel:itanagarPanel,headmaster:'Pramod Parashar'},
 nerist:{date:'2026-12-17',dateLabel:'Thursday, 17 December 2026',title:'Inspection KV NERIST',
  school:'Kendriya Vidyalaya NERIST, Nirjuli',observers:['Om Prakash','Ramkumar Singh','Rohtash'],headmaster:'Rohtash'}
};
export function inspectionSettingsFor(id='itanagar'){
 return Object.hasOwn(inspectionSettings,id)?inspectionSettings[id]:null;
}

const validText=(value,limit)=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=limit;
export function inspectionSource(input){
 const {teachers,observers,designations}=input;
 if(!Array.isArray(teachers)||!teachers.length||teachers.length>120||teachers.some(row=>
  !Array.isArray(row)||row.length!==3||!validText(row[0],150)||!['Primary','Secondary'].includes(row[1])||
  !Array.isArray(row[2])||row[2].length!==inspectionPeriods.length||
  row[2].some(slot=>slot!==''&&!validText(slot,400))))throw Error('Choose the inspection timetable file with all eight periods.');
 if(!Array.isArray(observers)||observers.length!==3||new Set(observers).size!==3||
  observers.some(name=>!validText(name,80)))throw Error('The timetable file must list three distinct observers.');
 if(designations!==undefined&&(!Array.isArray(designations)||designations.length!==teachers.length||
  designations.some(value=>value!==''&&!validText(value,100))))throw Error('Check the teacher designations in the timetable.');
 return {teachers,observers,...(designations?{designations}:{})};
}
export function inspectionDraft(current,input,now,{teachers,observers}){
 if(input.expectedRevision!==(current?.revision||0))throw Error('The saved plan changed. Reopen it before saving.');
 const {assignments,absent}=input;
 if(!assignments||typeof assignments!=='object'||Array.isArray(assignments)||!Array.isArray(absent)||
  new Set(absent).size!==absent.length||absent.some(index=>!Number.isInteger(index)||!teachers[index]))throw Error('Invalid inspection plan.');
 const absentTeachers=new Set(absent),bookings=new Set(),assignedTeachers=new Map();
 for(const [key,observer] of Object.entries(assignments)){
  if(!/^(?:0|[1-9]\d{0,2})-[0-7]$/.test(key))throw Error('Choose a timetable period.');
  const [teacher,period]=key.split('-').map(Number);
  if(!teachers[teacher]?.[2]?.[period]||!observers.includes(observer))throw Error('Choose a listed inspector and a scheduled period.');
  if(absentTeachers.has(teacher))continue;
  const earlier=assignedTeachers.get(teacher);
  if(earlier)throw Error(teachers[teacher][0]+' is already assigned to '+earlier.observer+' in Period '+(earlier.period+1)+'. Remove the duplicate before saving.');
  assignedTeachers.set(teacher,{observer,period});
  const booking=period+':'+observer;
  if(bookings.has(booking))throw Error(observer+' is already assigned to another teacher in Period '+(period+1)+'.');
  bookings.add(booking);
 }
 return {assignments,absent,revision:(current?.revision||0)+1,updatedAt:now};
}

// Designations follow the original PDF row order. Match the complete roster before applying them.
const originalRosterHash='4b71d2b02eb73451ffb91e4dc8a1a50d850a05c6d5cffdb46f468a866a3545be';
const originalDesignations=["PRINCIPAL", "VICE PRINCIPAL", "PGT-ENGLISH", "PGT-ENGLISH", "PGT-HISTORY", "PGT-MATHS", "PGT-GEOGRAPHY", "PGT-COMMERCE", "PGT-HINDI", "PGT-PHYSICS", "PGT-BIOLOGY", "PGT-ECONOMICS", "PGT-COMPUTER SCIENCE", "PGT-CHEMISTRY", "PGT-PHYSICS", "PGT-CHEMISTRY", "PGT-POL.SC.", "PGT-COMPUTER SCIENCE", "TGT-HINDI", "TGT-P&HE", "TGT-WE", "TGT-SANSKRIT", "TGT-ENGLISH", "TGT-ENGLISH", "TGT-ART EDUCATION", "TGT-MATHS", "TGT-SO.SC.", "TGT-HINDI", "TGT-HINDI", "TGT-SO.SC.", "TGT-SO.SC.", "TGT-SCIENCE", "TGT-SCIENCE", "TGT-SO.SC.", "TGT-SCIENCE", "TGT-ENGLISH", "TGT-ENGLISH", "TGT-MATHS", "TGT-MATHS", "TGT-MATHS", "TGT-SANSKRIT", "LIBRARIAN", "SPORTS COACH-1", "SPORTS COACH-2", "YOGA INSTRUCTOR", "COUNSELOR", "SPECIAL EDUCATOR", "NURSE", "PRT", "HEADMASTER (HM)", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT", "PRT MUSIC", "ART INSTRUCTOR", "COMPUTER INSTRUCTOR-2", "COMPUTER INSTRUCTOR-1", "COMPUTER INSTRUCTOR-2", "VOCATIONAL INSTRUCTOR"];
// Both KV 1 timetable PDFs list employment type in the same order as the imported roster.
const contractualRows=new Set([11,12,13,14,15,16,17,35,36,37,38,39,40,42,43,44,45,46,47,68,69,70,71,72,73,74,75,76,77,78,79,80]);
const matchesOriginalRoster=teachers=>createHash('sha256').update(JSON.stringify(teachers.map(row=>row[0]))).digest('hex')===originalRosterHash;
export function inspectionDesignations(teachers){
 return matchesOriginalRoster(teachers)?originalDesignations:[];
}
export function inspectionEmploymentTypes(teachers){
 return matchesOriginalRoster(teachers)?teachers.map((_,index)=>contractualRows.has(index)?'Contractual':'Permanent'):[];
}

export function inspectionRosterOrder(teachers){
 const order=Array.from(teachers.keys());
 if(matchesOriginalRoster(teachers)){
  // The Principal's Primary seniority list starts with Rohtash, Pooran Mal Meena, Girraj Prasad Meena and Anil Kumar.
  order.splice(48,4,49,51,48,50);
 }
 return order;
}
