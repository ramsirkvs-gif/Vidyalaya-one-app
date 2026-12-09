export const inspectionPeriods=['08:20–09:00','09:00–09:40','09:40–10:20','10:20–11:00','11:30–12:10','12:10–12:50','12:50–13:30','13:30–14:10'];

const validText=(value,limit)=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=limit;
export function inspectionSource(input){
 const {teachers,observers}=input;
 if(!Array.isArray(teachers)||!teachers.length||teachers.length>120||teachers.some(row=>
  !Array.isArray(row)||row.length!==3||!validText(row[0],150)||!['Primary','Secondary'].includes(row[1])||
  !Array.isArray(row[2])||row[2].length!==inspectionPeriods.length||
  row[2].some(slot=>slot!==''&&!validText(slot,400))))throw Error('Choose the inspection timetable file with all eight periods.');
 if(!Array.isArray(observers)||observers.length!==3||new Set(observers).size!==3||
  observers.some(name=>!validText(name,80)))throw Error('The timetable file must list three distinct observers.');
 return {teachers,observers};
}
export function inspectionDraft(current,input,now,{teachers,observers}){
 if(input.expectedRevision!==(current?.revision||0))throw Error('The saved plan changed. Reopen it before saving.');
 const {assignments,absent}=input;
 if(!assignments||typeof assignments!=='object'||Array.isArray(assignments)||!Array.isArray(absent)||
  new Set(absent).size!==absent.length||absent.some(index=>!Number.isInteger(index)||!teachers[index]))throw Error('Invalid inspection plan.');
 const absentTeachers=new Set(absent),bookings=new Set();
 for(const [key,observer] of Object.entries(assignments)){
  if(!/^(?:0|[1-9]\d{0,2})-[0-7]$/.test(key))throw Error('Choose a timetable period.');
  const [teacher,period]=key.split('-').map(Number);
  if(!teachers[teacher]?.[2]?.[period]||!observers.includes(observer))throw Error('Choose a listed inspector and a scheduled period.');
  if(absentTeachers.has(teacher))continue;
  const booking=period+':'+observer;
  if(bookings.has(booking))throw Error(observer+' is already assigned to another teacher in Period '+(period+1)+'.');
  bookings.add(booking);
 }
 return {assignments,absent,revision:(current?.revision||0)+1,updatedAt:now};
}
