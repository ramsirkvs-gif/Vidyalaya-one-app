import {el,options} from './cbse-ui.js';
import {rollDateText,rollTimestamp} from './cbse-roll-call-time.js';
import {remedialSessionCompleted} from './cbse-remedial-status.js';

export function completedRows(plans){
 const rows=[];
 for(const [planId,plan] of Object.entries(plans)){
  if(plan.status==='cancelled')continue;
  for(const date of new Set(plan.dates||[])){
   const session=plan.sessions?.[date];
   if(!remedialSessionCompleted(session))continue;
   const presentKeys=[...new Set(session.presentKeys||[])],absentKeys=session.absentKeys||[];
   rows.push({planId,date,start:plan.start,teacher:plan.teacherName,teacherId:plan.teacherId,
    classId:plan.classId,sections:plan.sections||[plan.section],subject:plan.subjectName,
    present:presentKeys.length,absent:absentKeys.length,presentKeys,absentKeys,hasPhoto:!!session.evidence?.ref});
  }
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||String(b.start).localeCompare(String(a.start)));
}

export function groupRemedialReport(rows,teacherIdentity,teacherName){
 const groups=new Map();
 for(const row of rows){
  const id=teacherIdentity(row.teacherId)||row.teacherId;
  if(!groups.has(id))groups.set(id,{id,name:teacherName(id)||row.teacher||'Teacher unavailable',sessions:[],attendances:0,students:new Set()});
  const group=groups.get(id);
  group.sessions.push(row);
  group.attendances+=row.present;
  for(const key of row.presentKeys)group.students.add(key);
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id)));
}

export function renderTeacherSessionReport(parent,rows,teacherIdentity,teacherName,{
 title='Teacher-wise remedial report',sessionLabel='remedial classes',classes:expectedClasses,
 description='Each student is counted once in the teacher total, even if they attended more than one class.'
}={}){
 const sessionText=row=>{
  const sections=row.sections.filter(Boolean);
  const scope='Class '+row.classId+(sections.length?'-'+sections.join(', '):'');
  return scope+' · '+(row.date?rollDateText(row.date):'Date unavailable')+' ('+
   row.present+' '+(row.present===1?'student':'students')+')';
 };
 const report=el('section',undefined,'remedial-teacher-report'),filters=el('div',undefined,'remedial-report-filters');
 const control=(label,type)=>{
  const wrap=el('label',label),input=el(type==='date'?'input':'select');
  if(type==='date')input.type='date';
  wrap.append(input);filters.append(wrap);return input;
 };
 const teacher=control('Teacher','select'),classFilter=control('Class','select');
 const from=control('From date','date'),to=control('To date','date');
 options(teacher,[['','All teachers'],...groupRemedialReport(rows,teacherIdentity,teacherName).map(group=>[group.id,group.name])]);
 options(classFilter,[['','All classes'],...(expectedClasses||[...new Set(rows.map(row=>row.classId))].filter(Boolean).sort()).map(id=>[id,'Class '+id])]);
 const status=el('p'),list=el('div'),pdfStatus=el('p');
 const download=el('button','Download PDF · X and XII'),view=el('button','Display report');
 download.type=view.type='button';
 view.setAttribute('aria-expanded','false');
 const actions=el('div',undefined,'remedial-report-actions');actions.append(view,download);
 const heading=el('div',undefined,'remedial-report-heading');heading.append(el('h3',title),actions);
 let directView=false;
 view.onclick=()=>{
  directView=!directView;
  view.textContent=directView?'Close report':'Display report';
  view.setAttribute('aria-expanded',String(directView));
  draw();
 };
 pdfStatus.setAttribute('role','status');pdfStatus.hidden=true;
 const rankClass=(classId,records)=>({
  classId,teachers:groupRemedialReport(records.filter(row=>row.classId===classId),teacherIdentity,teacherName)
   .sort((a,b)=>b.sessions.length-a.sessions.length||a.name.localeCompare(b.name)),
 });
 let pdfClasses=[],exporting=false;
 download.onclick=async()=>{
  if(!pdfClasses.length||exporting)return;
  const scope=[teacher.selectedOptions[0]?.textContent,'Classes X and XII',
   from.value?'From '+rollDateText(from.value):'From earliest recorded session',
   to.value?'Through '+rollDateText(to.value):'Through export date'].filter(Boolean).join(' | ');
  const report={title,sessionLabel,sessionText,classGroups:pdfClasses,scope,generatedAt:rollTimestamp(Date.now())};
  exporting=true;download.disabled=true;pdfStatus.hidden=false;pdfStatus.textContent='Preparing PDF…';
  try{
   const {downloadTeacherSessionPDF}=await import('./cbse-task-report-pdf.js');
   await downloadTeacherSessionPDF(report);
   pdfStatus.hidden=true;
  }catch(error){pdfStatus.textContent=error.message;}
  finally{exporting=false;download.disabled=!pdfClasses.length;}
 };
 status.setAttribute('role','status');
 report.append(heading,el('p',description),filters,status,pdfStatus,list);
 parent.append(report);

 function draw(){
  list.replaceChildren();
  pdfClasses=[];download.disabled=true;
  if(from.value&&to.value&&from.value>to.value){status.textContent='Choose an end date on or after the start date.';return;}
  const matches=rows.filter(row=>(!teacher.value||(teacherIdentity(row.teacherId)||row.teacherId)===teacher.value)&&
   (!from.value||row.date>=from.value)&&(!to.value||row.date<=to.value));
  const filtered=matches.filter(row=>!classFilter.value||row.classId===classFilter.value);
  const groups=groupRemedialReport(filtered,teacherIdentity,teacherName);
  pdfClasses=['X','XII'].map(classId=>rankClass(classId,matches));
  download.disabled=exporting;
  status.textContent=filtered.length?filtered.length+' '+sessionLabel+' · '+groups.length+' teachers':'No '+sessionLabel+' match these filters.';
  const classes=[...new Set(filtered.map(row=>row.classId))];
  const classOrder=['X','XII',...classes.filter(id=>!['X','XII'].includes(id)).sort()];
  const classGroups=classOrder.filter(id=>(classes.includes(id)||expectedClasses?.includes(id))&&(!classFilter.value||classFilter.value===id))
   .map(classId=>rankClass(classId,filtered));
  if(directView){
   for(const {classId,teachers} of classGroups){
    const wrap=el('div',undefined,'remedial-report-table'),table=el('table');
    table.createCaption().textContent='Class '+classId;
    const head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of ['Teacher',sessionLabel,'Different students','Class, date, student count and subject']){
     const cell=el('th',label);cell.scope='col';head.append(cell);
    }
    if(!teachers.length){
     const cell=body.insertRow().insertCell();cell.colSpan=4;
     cell.textContent='No saved '+sessionLabel+' match these filters.';
    }
    for(const teacher of teachers){
     const row=body.insertRow(),name=el('th',teacher.name);
     name.scope='row';row.append(name);
     row.insertCell().textContent=teacher.sessions.length;
     row.insertCell().textContent=teacher.students.size;
     const sessions=el('ul');
     for(const session of teacher.sessions)sessions.append(el('li',[sessionText(session),session.subject].filter(Boolean).join(' · ')));
     row.insertCell().append(sessions);
    }
    wrap.append(table);list.append(wrap);
   }
   return;
  }
  for(const group of groups){
   const details=el('details',undefined,'remedial-report-teacher');
   const summary=el('summary');
   summary.append(el('strong',group.name),el('small',group.sessions.length+' '+sessionLabel+' · '+group.students.size+' different students'));
   const sessions=el('ul');
   for(const row of group.sessions){
    const item=el('li');
    item.append(el('strong',sessionText(row)));
    if(row.subject)item.append(el('span',row.subject));
    sessions.append(item);
   }
   details.append(summary,sessions);list.append(details);
  }
 }
 for(const input of [teacher,classFilter,from,to])input.onchange=draw;
 draw();
}

export async function renderCompletedRemedial(parent,request,{plans,teacherPhoto,studentCard,teacherIdentity,teacherName}={}){
 const section=el('section',undefined,'remedial-public'),status=el('p','Loading completed classes…');
 status.setAttribute('role','status');
 section.append(el('h2','Completed remedial classes'),status);
 parent.append(section);
 try{
  const rows=plans?completedRows(plans):(await request({})).rows;
  if(!section.isConnected)return;
  status.textContent=rows.length?rows.length+' completed classes':'No completed remedial classes yet.';
  if(plans&&teacherIdentity&&teacherName)renderTeacherSessionReport(section,rows,teacherIdentity,teacherName);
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
