import {WINTER_XII_TEACHERS} from './cbse-winter-xii-timetable.js';
import {isAvinashGuestProfile} from './cbse-faculty-guest.js';
export const WINTER_TITLE='Winter break TT with daily attendance report';
export const WINTER_PERIODS=['P1 · 8:00–9:30 a.m.','P2 · 9:30–11:00 a.m.','P3 · 11:30 a.m.–1:00 p.m.','P4 · 1:00–2:30 p.m.'];
const classXAI='AI Class / Writing Practice / MCQ Test – Mr. Aman Mandal (PGT-CS)';
export const WINTER_TIMETABLE={
 odd:{A:['Maths – Priyanka Mehta','Science – Jyoti Verma','SST – Gaurav Singh',classXAI],B:['Maths – Bikas Jyoti Das','Science – Monika',classXAI,'SST – Gaurav Singh'],C:['Science – Jyoti Verma','Maths – Priyanka Mehta','SST – Ajaya Pratap Singh','Writing Practice – Invigilator: Bikas Jyoti Das'],D:['Science – Monika','Maths – Bikas Jyoti Das','Writing Practice – Invigilator: Monika','SST – Ajaya Pratap Singh']},
 even:{A:['Science – Jyoti Verma','Maths – Priyanka Mehta','SST – Gaurav Singh','Writing Practice – Invigilator: Jyoti'],B:['Maths – Bikas Jyoti Das','Science – Monika','Writing Practice – Invigilator: Priyanka Mehta','SST – Gaurav Singh'],C:['Maths – Priyanka Mehta','Science – Jyoti Verma',classXAI,'SST – Ajaya Pratap Singh'],D:['Science – Monika','Maths – Bikas Jyoti Das','SST – Ajaya Pratap Singh',classXAI]}
};
export const WINTER_DAYS=Array.from({length:10},(_,i)=>({day:i+1,date:new Date(Date.UTC(2026,11,23+i)).toISOString().slice(0,10),pattern:i%2?'even':'odd'}));
export function winterAttendanceDay(draft,input){
 const {classId,paperId}=input;
 const day=WINTER_DAYS.find(d=>paperId==='winter|'+classId+'|'+d.day);
 if(!['X','XII'].includes(classId)||!day)throw Error('Choose Class X or XII and a winter-break teaching day.');
 const sections=Object.entries(draft.classes?.[classId]?.sections||{});
 const studentKeys=sections.flatMap(([sectionId,section])=>Object.keys(section.students||{}).map(id=>classId+':'+sectionId+':'+id));
 return {...day,id:paperId,name:'Winter break · Class '+classId+' · Day '+day.day,classId,exam:'winter',codes:['WINTER'],codeConfirmed:true,studentKeys,storeKey:'winter_'+classId+'_'+day.date.replaceAll('-','')+'_WINTER'};
}

// The PDF uses abbreviated names; match only its seven teachers and known
// spelling variants from the school roster, never everyone teaching a subject.
const winterName=value=>String(value||'').replace(/\b(MRS|MR|MS|DR|SHRI|SMT|MISS)\b\.?\s*/gi,'').toUpperCase().replace(/[^A-Z]/g,'');
const winterTeacherNames=new Set(['PRIYANKAMEHTA','JYOTIVERMA','GAURAVSINGH','BIKASJYOTIDAS','BIKASHJYOTIDAS','AJAYAPRATAPSINGH','AJAYPRATAPSINGH','AJAYPRATAPSINGHC','MONIKA','MONIKAYADAV']);
const winterXIITeacherNames=new Set([...WINTER_XII_TEACHERS.map(winterName),'PARTHABORAH','PARTHBORA','PARTHAPBORAH','MICHILOODER']);
export function isWinterTimetableTeacher(person,classId){const key=winterName(person?.name),name=String(person?.name||'').replace(/\b(MRS|MR|MS|DR|SHRI|SMT|MISS)\b\.?\s*/gi,'').trim();return person?.status==='active'&&((classId==='X'&&key==='AMANMANDAL')||(classId==='XII'&&winterXIITeacherNames.has(key))||isAvinashGuestProfile(person)||winterTeacherNames.has(key)||/^BIBEK(?:\s|$)/i.test(name));}
export const winterTimetableStaff=(staff,classId)=>Object.fromEntries(Object.entries(staff||{}).filter(([,p])=>isWinterTimetableTeacher(p,classId)));
export const winterAttendanceComplete=(keys,records={})=>keys.length>0&&keys.every(key=>['reported','not-reported'].includes(records[key]?.status));

export const isWinterAttendanceTarget=band=>['critical','red','yellow'].includes(band);
