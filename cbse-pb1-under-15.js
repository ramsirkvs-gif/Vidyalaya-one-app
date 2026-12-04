import {el} from './cbse-ui.js';

export function pb1Under15Rows({scopes,rows},canView=()=>true){
 return rows.flatMap(row=>{
  const paper=scopes[row.scope],mark=row.current;
  if(!['X','XII'].includes(paper?.classId)||mark?.absent||!Number.isFinite(mark?.score)||mark.score>=15||!canView(paper))return [];
  return [{classId:paper.classId,section:paper.section,subject:paper.paperName||paper.subject,
   studentKey:row.key,name:row.name,teacher:paper.teacher||paper.teachers?.map(person=>person.name).filter(Boolean).join(' / ')||'Unassigned',score:mark.score,maximum:mark.maximum}];
 }).sort((a,b)=>a.score-b.score||a.section.localeCompare(b.section)||a.name.localeCompare(b.name));
}

export function pb1Under15Summary(rows){
 const isAI=name=>/^(AI|Artificial Intelligence)\b/i.test(name);
 return ['X','XII'].map(classId=>{
  const bySubject=new Map(),byStudent=new Map();
  for(const row of rows.filter(item=>item.classId===classId)){
   const key=row.studentKey||JSON.stringify([row.section,row.name]);
   if(!byStudent.has(key))byStudent.set(key,{name:row.name,section:row.section,subjects:new Set()});
   byStudent.get(key).subjects.add(row.subject);
   if(!bySubject.has(row.subject))bySubject.set(row.subject,new Map());
   const students=bySubject.get(row.subject);
   if(!students.has(key))students.set(key,row);
  }
  const subjects=[...bySubject].sort(([a],[b])=>Number(isAI(a))-Number(isAI(b))||a.localeCompare(b))
   .map(([subject,students])=>{
    const teachers=new Map();
    for(const {name,teacher='Unassigned',score,maximum} of students.values()){
     if(!teachers.has(teacher))teachers.set(teacher,[]);
     const marks=Number.isFinite(maximum)&&maximum>0?score+'/'+maximum:score;
     teachers.get(teacher).push(Number.isFinite(score)?name+' ('+marks+')':name);
    }
    return {subject,total:students.size,teachers:[...teachers].sort(([a],[b])=>a.localeCompare(b))
     .map(([teacher,names])=>[teacher,names.sort((a,b)=>a.localeCompare(b)).join(', ')])};
   });
  const common=[...byStudent.values()].filter(student=>student.subjects.size>1)
   .sort((a,b)=>b.subjects.size-a.subjects.size||a.name.localeCompare(b.name));
  return {classId,subjects,common};
 });
}

export function renderPB1Under15(parent,rows){
 const classes=pb1Under15Summary(rows),report=el('details',undefined,'pb1-under-15');
 const download=el('button','Download PDF · X and XII'),status=el('p');
 download.type='button';status.setAttribute('role','status');status.hidden=true;
 download.onclick=async()=>{
  download.disabled=true;status.hidden=false;status.textContent='Preparing PDF…';
  try{
   const {downloadPB1Under15PDF}=await import('./cbse-task-report-pdf.js');
   await downloadPB1Under15PDF(classes);
   status.hidden=true;
  }catch(error){status.textContent=error.message;}
  finally{download.disabled=false;}
 };
 report.append(el('summary','PB-1 · Students below 15 marks · Classes X and XII'),download,status);
 for(const {classId,subjects,common} of classes){
  const classGroup=el('details');
  classGroup.append(el('summary','Class '+classId+' · '+subjects.length+' subjects · '+common.length+' students below 15 in multiple subjects'));
  if(common.length){
   const overlaps=el('details'),list=el('ul');
   overlaps.append(el('summary','Common students ('+common.length+')'),list);
   for(const student of common)list.append(el('li',student.name+' · '+[...student.subjects].sort().join(', ')));
   classGroup.append(overlaps);
  }
  if(!subjects.length)classGroup.append(el('p','No recorded marks below 15.'));
  else{
   const wrap=el('div');wrap.style.overflowX='auto';
   const table=el('table',undefined,'task-totals');
   const head=table.createTHead().insertRow(),body=table.createTBody();
   for(const label of ['Subject','Total under 15','Names','Teacher']){
    const column=el('th',label);column.scope='col';head.append(column);
   }
   for(const {subject,total,teachers} of subjects){
    teachers.forEach(([teacher,names],index)=>{
     const row=body.insertRow();
     if(index===0){
      const label=el('th',subject),count=el('td',String(total));
      label.rowSpan=count.rowSpan=teachers.length;
      row.append(label,count);
     }
     row.insertCell().textContent=names;
     row.insertCell().textContent=teacher;
    });
   }
   wrap.append(table);classGroup.append(wrap);
  }
  report.append(classGroup);
 }
 parent.append(report);
 return report;
}
