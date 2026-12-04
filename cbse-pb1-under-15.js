import {el} from './cbse-ui.js';

export function pb1Under15Rows({scopes,rows}){
 return rows.flatMap(row=>{
  const paper=scopes[row.scope],mark=row.current;
  if(!['X','XII'].includes(paper?.classId)||mark?.absent||!Number.isFinite(mark?.score)||mark.score>=15)return [];
  return [{classId:paper.classId,section:paper.section,subject:paper.paperName||paper.subject,
   name:row.name,roll:row.roll,score:mark.score,maximum:mark.maximum}];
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
  const isAI=name=>/^(AI|Artificial Intelligence)\b/i.test(name);
  for(const [subject,students] of [...bySubject].sort(([a],[b])=>Number(isAI(a))-Number(isAI(b))||a.localeCompare(b))){
   const group=el('details'),list=el('ul');
   group.append(el('summary',subject+' · '+students.length+' students'));
   for(const row of students){
    const item=el('li');
    item.append(el('strong',row.name),el('span',' · '+classId+'-'+row.section+
     (row.roll?' · Roll '+row.roll:'')+' · '+row.score+'/'+row.maximum));
    list.append(item);
   }
   group.append(list);classGroup.append(group);
  }
  report.append(classGroup);
 }
 parent.append(report);
 return report;
}
