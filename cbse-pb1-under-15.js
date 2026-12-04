import {el} from './cbse-ui.js';

export function pb1Under15Rows({scopes,rows},canView=()=>true){
 return rows.flatMap(row=>{
  const paper=scopes[row.scope],mark=row.current;
  if(!['X','XII'].includes(paper?.classId)||mark?.absent||!Number.isFinite(mark?.score)||mark.score>=15||!canView(paper))return [];
  return [{classId:paper.classId,section:paper.section,subject:paper.paperName||paper.subject,
   name:row.name,teacher:paper.teacher||paper.teachers?.map(person=>person.name).filter(Boolean).join(' / ')||'Unassigned',score:mark.score}];
 }).sort((a,b)=>a.score-b.score||a.section.localeCompare(b.section)||a.name.localeCompare(b.name));
}

export function renderPB1Under15(parent,rows){
 const report=el('details',undefined,'pb1-under-15');
 report.append(el('summary','PB-1 · Students below 15 marks · Classes X and XII'),
  el('p','Includes recorded scores from 0 to below 15 marks. A student can appear in more than one subject.'));
 for(const classId of ['X','XII']){
  const bySubject=new Map();
  for(const row of rows.filter(item=>item.classId===classId)){
   if(!bySubject.has(row.subject))bySubject.set(row.subject,[]);
   bySubject.get(row.subject).push(row);
  }
  const classGroup=el('details');
  classGroup.append(el('summary','Class '+classId+' · '+bySubject.size+' subjects'));
  if(!bySubject.size)classGroup.append(el('p','No recorded marks below 15.'));
  if(bySubject.size){
   const wrap=el('div');wrap.style.overflowX='auto';
   const table=el('table',undefined,'task-totals');
   const head=table.createTHead().insertRow(),body=table.createTBody();
   for(const label of ['Subject','Total under 15','Names','Teacher']){
    const column=el('th',label);column.scope='col';head.append(column);
   }
   const isAI=name=>/^(AI|Artificial Intelligence)\b/i.test(name);
   for(const [subject,students] of [...bySubject].sort(([a],[b])=>Number(isAI(a))-Number(isAI(b))||a.localeCompare(b))){
    const groups=new Map();
    for(const student of students){
     const teacher=student.teacher||'Unassigned';
     if(!groups.has(teacher))groups.set(teacher,[]);
     groups.get(teacher).push(student.name);
    }
    let first=true;
    for(const [teacher,names] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
     const row=body.insertRow();
     if(first){
      const label=el('th',subject),count=el('td',String(students.length));
      label.rowSpan=count.rowSpan=groups.size;
      row.append(label,count);
      first=false;
     }
     row.insertCell().textContent=names.sort((a,b)=>a.localeCompare(b)).join(', ');
     row.insertCell().textContent=teacher;
    }
   }
   wrap.append(table);classGroup.append(wrap);
  }
  report.append(classGroup);
 }
 parent.append(report);
 return report;
}
