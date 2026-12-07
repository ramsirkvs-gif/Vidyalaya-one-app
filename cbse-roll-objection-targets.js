import {linkSamagamRoles,SAMAGAM_ROLE_REVISION} from './cbse-samagam-teacher-roles.js';
import {secondaryObjectionAssignments} from './cbse-secondary-objection-data.js';
import {rollNameKey,rollRoster,rollStaffIdentityIds} from './cbse-roll-call-roster.js';

export const secondaryStandards=['VI','VII','VIII','IX','X','XI','XII'];
const standard=value=>secondaryStandards[Number(value)-6]||String(value||'').toUpperCase();
const sectionKey=(grade,section)=>grade+' '+section;

export const secondarySections=secondaryStandards.flatMap(grade=>Array.from(['XI','XII'].includes(grade)?'ABCDE':'ABCD',letter=>sectionKey(grade,letter)));

export function objectionRoster(staff,wing,actorId,assignments={}){
 const own=actorId?rollStaffIdentityIds(staff,actorId):[];
 const roster=rollRoster(staff,wing).filter(p=>p.id).map(p=>{
  const profiles=p.ids.map(id=>staff[id]);
  const roles=profiles.flatMap(profile=>(profile.classRoles||[]).map(r=>[standard(r.classId),String(r.sectionName||r.sectionId||'').toUpperCase(),r.role]));
  const names=new Set([p.name,...profiles.map(profile=>profile.name)].map(rollNameKey));
  const matches=wing==='secondary'?secondaryObjectionAssignments.filter(([aliases])=>aliases.some(alias=>names.has(rollNameKey(alias)))):[];
  return {...p,roles,subjects:matches.length===1?matches[0][2]:[],fallbackRoles:matches.length===1?matches[0][1]:[],isCT:profiles.some(profile=>profile.classTeacher||profile.coClassTeacher)};
 });
 const facultyOverrides=new Set(Object.values(staff).flatMap(person=>(person.classRoles||[]).filter(role=>role.samagamOverride).map(role=>sectionKey(standard(role.classId),String(role.sectionName||role.sectionId).toUpperCase()))));
 const official=linkSamagamRoles(staff).filter(row=>(row.ct.length||row.coCT.length)&&
  !facultyOverrides.has(sectionKey(row.classId,row.section))&&assignments[sectionKey(row.classId,row.section)]?.samagamRoleRevision!==SAMAGAM_ROLE_REVISION);
 const officialSections=new Set(official.map(row=>sectionKey(row.classId,row.section)));
 const currentRoles=new Set(roster.flatMap(p=>p.roles.map(role=>role.join('|'))));
 const overrides=wing==='secondary'?Object.entries(assignments):[];
 return roster.filter(p=>!p.ids.some(id=>own.includes(id))).map(({fallbackRoles,...p})=>{
  const roles=[...new Map([...p.roles,...fallbackRoles.filter(role=>!currentRoles.has(role.join('|')))].map(role=>[role.join('|'),role])).values()];
  const subjects=[...p.subjects];
  for(const tupleList of [roles,subjects]){
   for(let i=tupleList.length-1;i>=0;i--)if(Object.hasOwn(assignments,sectionKey(...tupleList[i])))tupleList.splice(i,1);
  }
  for(const [key,assignment] of overrides){
   const [grade,section]=key.split(' ');
   if(!officialSections.has(key)&&p.ids.includes(assignment.ct))roles.push([grade,section,'CT']);
   if(!officialSections.has(key)&&p.ids.includes(assignment.coCT))roles.push([grade,section,'Co-CT']);
   for(const entry of assignment.subjects||[])if(p.ids.includes(entry.staffId))subjects.push([grade,section,entry.subject]);
  }
  const selectedRoles=roles.filter(role=>!officialSections.has(sectionKey(...role)));
  for(const {classId,section,ct,coCT} of official){
   if(ct.some(id=>p.ids.includes(id)))selectedRoles.push([classId,section,'CT']);
   if(coCT.some(id=>p.ids.includes(id)))selectedRoles.push([classId,section,'Co-CT']);
  }
  return {...p,roles:selectedRoles,subjects,isCT:selectedRoles.length>0||!overrides.length&&!officialSections.size&&p.isCT};
 });
}

export function objectionTargets(roster,{mode,sections=[],grade='',subject=''}){
 return roster.filter(p=>{
  if(mode==='all')return true;
  if(mode==='ct')return p.isCT||p.roles.length>0;
  if(mode==='lower'||mode==='upper')return p.roles.some(([level])=>(mode==='lower'?secondaryStandards.slice(0,3):secondaryStandards.slice(3)).includes(level));
  if(mode==='sections')return p.roles.some(([level,section])=>sections.includes(sectionKey(level,section)));
  if(mode==='subject')return p.subjects.some(([level,,name])=>level===grade&&(subject==='__all__'||name===subject));
  return false;
 }).map(p=>p.id);
}
