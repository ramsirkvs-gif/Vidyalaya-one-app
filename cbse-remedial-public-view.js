import {el} from './cbse-ui.js';
import {rollDateText} from './cbse-roll-call-time.js';
import {remedialSessionCompleted} from './cbse-remedial-status.js';

function completedRows(plans){
 const rows=[];
 for(const [planId,plan] of Object.entries(plans)){
  if(plan.status==='cancelled')continue;
  for(const date of plan.dates||[]){
   const session=plan.sessions?.[date];
   if(!remedialSessionCompleted(session))continue;
   const presentKeys=session.presentKeys||[],absentKeys=session.absentKeys||[];
   rows.push({planId,date,start:plan.start,teacher:plan.teacherName,teacherId:plan.teacherId,
    classId:plan.classId,sections:plan.sections||[plan.section],subject:plan.subjectName,
    present:presentKeys.length,absent:absentKeys.length,presentKeys,absentKeys,hasPhoto:!!session.evidence?.ref});
  }
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||String(b.start).localeCompare(String(a.start)));
}

export async function renderCompletedRemedial(parent,request,{plans,teacherPhoto,studentCard}={}){
 const section=el('section',undefined,'remedial-public'),status=el('p','Loading completed classes…');
 status.setAttribute('role','status');
 section.append(el('h2','Completed remedial classes'),status);
 parent.append(section);
 try{
  const rows=plans?completedRows(plans):(await request({})).rows;
  if(!section.isConnected)return;
  status.textContent=rows.length?rows.length+' completed classes':'No completed remedial classes yet.';
  const list=el('div'),more=el('button','Show more classes');
  more.type='button';
  let offset=0;
  const pageSize=plans?4:12;
  function showNext(){
   for(const row of rows.slice(offset,offset+pageSize)){
    const strip=el('article',undefined,'remedial-public-strip'),details=el('div'),header=el('div',undefined,'remedial-public-header');
    const heading=row.teacher+' · '+row.classId+'-'+row.sections.join(', ')+' · '+row.subject;
    const portrait=teacherPhoto?.(row.teacherId);
    if(portrait){
     const avatar=el('img',undefined,'remedial-teacher-avatar');
     avatar.src=portrait;avatar.alt='';header.append(avatar);
    }
    header.append(el('strong',heading));
    details.append(header,el('p',rollDateText(row.date)));
    if(plans){
     const attendance=el('div',undefined,'remedial-student-counts');
     for(const [label,keys] of [['present',row.presentKeys],['absent',row.absentKeys]]){
      const group=el('details'),summary=el('summary',keys.length+' '+label),students=el('div',undefined,'remedial-student-strips');
      group.append(summary,students);attendance.append(group);
      group.addEventListener('toggle',()=>{
       if(!group.open||students.hasChildNodes())return;
       for(const key of keys){const card=studentCard?.(key);if(card)students.append(card);}
       if(!students.hasChildNodes())students.append(el('p','No student records to display.'));
      });
     }
     details.append(attendance);
    }else details.append(el('p',row.present+' present · '+row.absent+' absent'));
    strip.append(details);list.append(strip);
    if(row.hasPhoto){
     const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      request({operation:plans?'staff-photo':'photo',planId:row.planId,date:row.date}).then(async ({photo})=>{
       if(!strip.isConnected||!photo)return;
       const image=el('img',undefined,'remedial-public-class-photo');
       image.src=photo;image.alt='Class photo · '+heading;
       await image.decode();
       strip.append(image);
      }).catch(()=>{});
     },{rootMargin:'150px'});
     observer.observe(strip);
    }
   }
   offset+=pageSize;more.hidden=offset>=rows.length;
  }
  more.onclick=showNext;section.append(list,more);showNext();
 }catch(error){status.textContent=error.message;}
}
