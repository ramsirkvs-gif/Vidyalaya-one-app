import {bamangMehaIdentityIds,gangaDeviIdentityIds,avinashBibekIdentityIds} from './cbse-faculty-guest.js';
import {resolvedFaculty,ORIGINAL_FACULTY_SHA} from './cbse-faculty-model.js';
const entries=v=>Object.entries(v||{});
export const normalizedGender=v=>({female:'girl',f:'girl',girl:'girl',male:'boy',m:'boy',boy:'boy'}[String(v||'').trim().toLowerCase()]||'unknown');
const subjectKey=v=>{const n=String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return /^(MATHEMATICS|MATHS|MATH)(STANDARD|BASIC)?$/.test(n)?'MATHS':/^(ENGLISH|ENGLISHLANGUAGEANDLITERATURE|ENGLISHCORE)$/.test(n)?'ENGLISH':/^(AI|ARTIFICIALINTELLIGENCE)$/.test(n)?'AI':n;};
// Principal confirmed Chemistry for XII A and B on 8 December 2026.
const chemistryConfirmation=Date.parse('2026-12-08T03:38:30Z');
function confirmedChemistryTeacher(faculty,mission){
 const matches=teacher=>teacher?.status==='active'&&teacher.chamberOnly!==true&&
  /^(?:MR\.?\s+)?NAGENDRA\s+RAI$/i.test(teacher.name?.trim()||'')&&
  /^(?:PGT\b|Post Graduate Teacher\b)/i.test(teacher.designation?.trim()||'');
 for(const [prefix,people] of [['XII',faculty?.classes?.XII?.teachers],['X',faculty?.classes?.X?.teachers],['support',mission?.staff]]){
  const candidates=entries(people).filter(([,teacher])=>matches(teacher));
  if(candidates.length)return candidates.length===1?prefix+':'+candidates[0][0]:'';
 }
 return '';
}
export function resolvedAllocations(draft,faculty,mission){
 const out={...mission?.allocations},chemistryTeacher=confirmedChemistryTeacher(faculty,mission);
 for(const[cl,c]of entries(draft?.classes))for(const[sid,section]of entries(c.sections))for(const[subId,subject]of entries(section.subjects)){
  const existing=Object.entries(out).filter(([,a])=>a.classId===cl&&a.sectionId===sid&&a.subjectId===subId);
  if(chemistryTeacher&&cl==='XII'&&/^(?:XII[ -]*)?[AB]$/i.test(section.name.trim())&&
     /^CHEMISTRY(?:043)?$/.test(subjectKey(subject.name))&&
     !existing.some(([,a])=>a.updatedAt>chemistryConfirmation)){
   const [key,allocation]=existing[0]||[];
   for(const [staleKey] of existing.slice(1))delete out[staleKey];
   out[key||`${cl}_${sid}_${subId}`]={...allocation,classId:cl,sectionId:sid,subjectId:subId,staffId:chemistryTeacher,temporary:false};
   continue;
  }
  if(existing.length)continue;
  const candidates=entries(faculty?.classes?.[cl]?.teachers).filter(([tid,t])=>{if(!tid.startsWith(`pdf_${ORIGINAL_FACULTY_SHA.slice(0,16)}_`))return false;const subjects=[...new Set(String(t.subjects||'').split(/[·,+;/]/).map(subjectKey).filter(Boolean))];return t.status==='active'&&subjects.length===1&&subjects[0]===subjectKey(subject.name)&&String(t.teachingSections||'').split(/[,;]/).map(s=>s.trim().toUpperCase()).includes(section.name.toUpperCase());});
  // Only a single subject and a unique section match are unambiguous. Explicit
  // saved allocations always take precedence; mixed-subject rosters need review.
  if(candidates.length===1)out[`${cl}_${sid}_${subId}`]={classId:cl,sectionId:sid,subjectId:subId,staffId:cl+':'+candidates[0][0]};
 }
 return out;
}
export function resolvedViewingData(draft,faculty,mission){
 const f=resolvedFaculty(faculty,draft?.classes),students={...mission?.students};
 for(const[cl,c]of entries(draft?.classes))for(const[sid,s]of entries(c.sections))for(const[id,p]of entries(s.students)){
  const key=`${cl}:${sid}:${id}`,old=students[key]||{};
  students[key]={guardian:'',phones:'',location:'',...old,gender:normalizedGender(old.gender==='unknown'||!old.gender?p.gender:old.gender)};
 }
 return {faculty:f,mission:mission?{...mission,students,allocations:resolvedAllocations(draft,f,mission)}:mission};
}

export function teacherIdentityIds(id,faculty,mission={}){
 const guest=avinashBibekIdentityIds(id,faculty,mission);if(guest?.length)return guest;
 const ganga=gangaDeviIdentityIds(id,faculty,mission);if(ganga?.length)return ganga;
 const meha=bamangMehaIdentityIds(id,faculty,mission);if(meha?.length)return meha;
 const [cl,...parts]=id.split(':'),own=faculty?.classes?.[cl]?.teachers?.[parts.join(':')];if(!own||own.status!=='active')return [id];
 const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toUpperCase();
 return entries(faculty.classes).flatMap(([c,g])=>entries(g.teachers).filter(([,t])=>t.status==='active'&&norm(t.name)===norm(own.name)&&norm(t.designation)===norm(own.designation)).map(([tid])=>`${c}:${tid}`));
}
