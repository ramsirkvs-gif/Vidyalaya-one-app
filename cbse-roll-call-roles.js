import {linkSamagamRoles,SAMAGAM_ROLE_REVISION} from './cbse-samagam-teacher-roles.js';
import {resolvedFaculty} from './cbse-faculty-model.js';
import {rollStaffIdentityIds} from './cbse-roll-call-roster.js';
// Share Mission's section-role resolution; never guess CT status from designation.
export function rollRoleDirectory(staff,faculty,classes){
 const resolved=resolvedFaculty(faculty,classes),roles=[];
 for(const [cl,area]of Object.entries(resolved?.classes||{}))for(const [sectionId,r]of Object.entries(area.roles||{}))for(const [key,label]of [['classTeacher','CT'],['coClassTeacher','Co-CT']]){if(classes?.[cl]?.sections&&!Object.hasOwn(classes[cl].sections,sectionId))continue;const teacherId=r[key];if(!teacherId||!area.teachers?.[teacherId]||area.teachers[teacherId].status!=='active')continue;roles.push({staffId:cl+':'+teacherId,classId:cl,sectionId,sectionName:classes?.[cl]?.sections?.[sectionId]?.name||sectionId,role:label,...(r.samagamRoleRevision===SAMAGAM_ROLE_REVISION?{samagamOverride:true}:{})});}
 const manual=new Set(roles.filter(role=>role.samagamOverride).map(role=>role.classId+' '+role.sectionName.toUpperCase()));
 const official=linkSamagamRoles(staff).filter(row=>(row.ct.length||row.coCT.length)&&!manual.has(row.classId+' '+row.section));
 const covered=new Set(official.map(row=>row.classId+' '+row.section));
 for(const {classId,section,ct,coCT} of official){
  const sectionId=Object.entries(classes?.[classId]?.sections||{}).find(([,item])=>item.name.toUpperCase()===section)?.[0]||section;
  for(const [role,ids] of [['CT',ct],['Co-CT',coCT]])for(const staffId of ids)
   roles.push({staffId,classId,sectionId,sectionName:section,role,samagam:true});
 }
 return Object.fromEntries(Object.entries(staff).map(([id,p])=>{const ids=rollStaffIdentityIds(staff,id),classRoles=[...new Map(roles.filter(r=>ids.includes(r.staffId)&&(r.samagam||!covered.has(r.classId+' '+r.sectionName.toUpperCase()))).map(({staffId,samagam,...role})=>[role.classId+'|'+role.sectionId+'|'+role.role,role])).values()];return [id,{...p,classTeacher:classRoles.some(r=>r.role==='CT'),coClassTeacher:classRoles.some(r=>r.role==='Co-CT'),classRoles}];}));
}
