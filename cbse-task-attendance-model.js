import {parseCSVRows} from './cbse-basic-import.js';
import {studentIndex} from './cbse-mission-model.js';

export const ATTENDANCE_COMMENT_WORD_LIMIT=100;
export const attendanceCommentWords=value=>value.trim().split(/\s+/u).filter(Boolean).length;

export const ATTENDANCE_EVIDENCE_LIMIT=3_200_000;
export const ATTENDANCE_EVIDENCE_MB=ATTENDANCE_EVIDENCE_LIMIT/1_000_000;

export const ATTENDANCE_TASK_TITLE='Low Attendance Monitoring and Action Taken';
export const ATTENDANCE_MONTHS=['Through 31 October','Through 29 November'];
export function taskAttendanceRegisters(mission){
 const byStudent=new Map();
 for(const saved of Object.values(mission.attendanceRegisters||{})){
  let register=saved;
  // A complete November register can supply the 29 November cutoff by removing day 30.
  if(saved.asOf==='2026-11-30'&&saved.days?.length===30&&saved.current&&saved.total){
   const last=saved.days[29],present=Number(['P','ML','O/D'].includes(last)),working=Number(!['H','S'].includes(last));
   const total={present:saved.total.present-present,working:saved.total.working-working};
   if(total.working>0)register={...saved,asOf:'2026-11-29',
    current:{present:saved.current.present-present,working:saved.current.working-working},
    reportedPercentage:Number((100*total.present/total.working).toFixed(2))};
  }
  const index=['2026-10-31','2026-11-29'].indexOf(register.asOf);
  if(index<0||!register.studentKey||!Number.isFinite(register.reportedPercentage))continue;
  if(!byStudent.has(register.studentKey))byStudent.set(register.studentKey,[null,null]);
  const records=byStudent.get(register.studentKey),previous=records[index];
  if(!previous||(register.updatedAt||0)>(previous.updatedAt||0))records[index]=register;
 }
 return byStudent;
}

export function taskAttendanceFromSources(primary,targets,registers,november){
 const months=ATTENDANCE_MONTHS.map((_,index)=>primary?.[index]??targets?.[index]??registers?.[index]?.reportedPercentage??null);
 const novemberRegister=registers?.[1],current=novemberRegister?.current;
 const consistent=Number.isFinite(current?.present)&&current.working>0&&
  Math.abs(months[1]-novemberRegister.reportedPercentage)<0.011;
 return {months,november:november||(consistent?{attended:current.present,working:current.working}:null)};
}
export function missingTaskAttendanceText(reportStatus){
 if(reportStatus==='below75')return 'Not listed in the below-75% report';
 if(reportStatus==='task6')return 'No figure in Task 6 low-attendance data';
 return 'Attendance data unavailable';
}
export function savedAcademicAttendanceText(saved){
 return Number.isFinite(saved?.percentage)?
  'Saved academic attendance · '+saved.percentage+'%'+(saved.session?' · Session '+saved.session:''):'';
}
export const novemberAttendanceText=counts=>counts
 ?counts.attended+' / '+counts.working+' days ('+(100*counts.attended/counts.working).toFixed(2)+'%)'
 :'Unavailable';
export function attendanceChangeCounts(students){
 const counts={improved:0,decreased:0,unchanged:0,missing:0};
 for(const {months:[october,november]} of students){
  if(!Number.isFinite(october)||!Number.isFinite(november))counts.missing++;
  else if(november>october)counts.improved++;
  else if(november<october)counts.decreased++;
  else counts.unchanged++;
 }
 return counts;
}

const nameKey=value=>String(value||'').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'');

export function taskAttendanceIdentity(person){
 const {classId,section,roll,name}=person||{};
 if(!classId||!section||!String(roll??'').trim()||!nameKey(name))return '';
 return JSON.stringify([classId,String(section).trim().toUpperCase(),String(roll).trim(),nameKey(name)]);
}

export function taskAttendanceLinks(state,people){
 const identities=new Map();
 const keys=new Set([...Object.keys(state.cumulative||{}),...Object.keys(state.targets||{}),...Object.keys(state.novemberOnly||{})]);
 for(const key of keys){
  const identity=state.studentIdentities?.[key]||taskAttendanceIdentity(people[key]);
  if(identity)identities.set(identity,identities.has(identity)?null:key);
 }
 return person=>{
  if(!person)return null;
  if(keys.has(person.key))return person.key;
  return identities.get(taskAttendanceIdentity(person))||null;
 };
}

export function attendanceTaskImport(csv,draft,threshold,people=studentIndex(draft)){
 if(typeof csv!=='string'||csv.length>150000)throw Error('Choose an attendance CSV up to 150 KB.');
 if(!Number.isFinite(threshold)||threshold<=0||threshold>100)throw Error('Enter a low-attendance threshold from above 0 to 100.');
 const [header,...rows]=parseCSVRows(csv.replace(/^\uFEFF/,''));
 const columns=header?.map(cell=>cell.trim().toLowerCase()).join(',');
 const countSuffix=',november attended,november working days';
 const withCounts=columns?.endsWith(countSuffix);
 const base=withCounts?columns.slice(0,-countSuffix.length):columns;
 const byName=base==='class,section,name,october,november';
 if((!byName&&base!=='class,section,roll,october,november')||!rows.length||rows.length>2000)
  throw Error('Use Class, Section, Roll (or Name), October and November columns.');
 const roster=Object.values(people),seen=new Set(),targets={},cumulative={},above75={},novemberOnly={},studentIdentities={};
 for(const [index,values] of rows.entries()){
  const [classId,section,roll,october,november,attended,working]=values.map(cell=>cell.trim().toUpperCase());
  const matches=roster.filter(person=>person.classId===classId&&String(person.section).toUpperCase()===section&&(byName?nameKey(person.name)===nameKey(roll):String(person.roll)===roll));
  if(!['IX','X','XI','XII'].includes(classId)||matches.length!==1||values.length!==(withCounts?7:5)||seen.has(matches[0].key))
   throw Error('Row '+(index+2)+': use a unique class, section and '+(byName?'name':'roll number')+' from the saved roster.');
  const percentages=[october,november].map(value=>value===''?null:/^\d+(?:\.\d+)?%?$/.test(value)?Number(value.replace('%','')):NaN);
  if(!percentages.some(value=>value!==null)||percentages.some(value=>value!==null&&(!Number.isFinite(value)||value<0||value>100)))
   throw Error('Row '+(index+2)+': enter at least one attendance percentage from 0 to 100.');
  const person=matches[0];seen.add(person.key);
  if(withCounts&&(attended||working)){
   if(!/^\d+$/.test(attended)||!/^\d+$/.test(working)||+working<1||+working>29||+attended>+working)
    throw Error('Row '+(index+2)+': enter valid November-only attended days and working days.');
   novemberOnly[person.key]={attended:+attended,working:+working};
  }
  cumulative[person.key]=percentages;
  const identity=taskAttendanceIdentity(person);
  if(identity)studentIdentities[person.key]=identity;
  if(percentages.every(value=>value>75))above75[person.key]=true;
  if(percentages.some(value=>value!==null&&value<threshold))targets[person.key]=percentages;
 }
 return {targets,cumulative,above75,novemberOnly,studentIdentities,imported:seen.size,threshold};
}

export function fillMissingTaskAttendance(current,incoming){
 const cumulative={...current.cumulative},novemberOnly={...current.novemberOnly},studentIdentities={...current.studentIdentities};
 let filled=0;
 for(const [key,values] of Object.entries(incoming.cumulative)){
  const previous=values.map((_,index)=>cumulative[key]?.[index]??current.targets?.[key]?.[index]??null);
  const next=previous.map((value,index)=>value??values[index]);
  const added=next.filter((value,index)=>value!==null&&previous[index]===null).length;
  const counts=incoming.novemberOnly[key];
  if(added){
   cumulative[key]=next;
   if(incoming.studentIdentities[key])studentIdentities[key]=incoming.studentIdentities[key];
   filled+=added;
  }
  if(counts&&!novemberOnly[key]&&next.every((value,index)=>value===values[index])){
   novemberOnly[key]=counts;
   if(incoming.studentIdentities[key])studentIdentities[key]=incoming.studentIdentities[key];
   filled++;
  }
 }
 return {next:{...current,cumulative,novemberOnly,studentIdentities},filled};
}

export function attendanceDriveFolder(value){
 const match=/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,150})\/?(?:\?[^#]*)?$/.exec(String(value||'').trim());
 if(!match)throw Error('Enter the Google Drive folder link for attendance evidence.');
 return match[1];
}
