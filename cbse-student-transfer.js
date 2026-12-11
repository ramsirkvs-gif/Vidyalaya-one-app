export function transferDateValid(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
export function transferLabel(record){
 return record?.date?'Inactive · Transfer Certificate (TC) · '+record.date.split('-').reverse().join('/'):'';
}
export function recordStudentTransfers(mission,students,cases,now){
 if(!Array.isArray(cases)||!cases.length||cases.length>25)throw Error('Choose up to 25 transfer certificate records.');
 const transfers={...mission.studentTransfers},keys=[];
 for(const {classId,section,roll,date} of cases){
  if(!['X','XII'].includes(classId)||typeof section!=='string'||typeof roll!=='string'||!transferDateValid(date))throw Error('Check the class, section, roll number and TC date.');
  const matches=Object.values(students).filter(p=>p.classId===classId&&p.section.toUpperCase()===section.toUpperCase()&&String(p.roll)===roll);
  if(matches.length!==1)throw Error('Could not identify exactly one student for '+classId+'-'+section+' / '+roll+'.');
  const key=matches[0].key;
  if(keys.includes(key))throw Error('The same student appears twice.');
  keys.push(key);
  if(transfers[key]?.date!==date)transfers[key]={date,updatedAt:now};
 }
 if(keys.every(key=>transfers[key]===mission.studentTransfers?.[key]))return {next:mission,keys};
 return {next:{...mission,studentTransfers:transfers,revision:(mission.revision||0)+1,updatedAt:now},keys};
}
