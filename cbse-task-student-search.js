import {el} from './cbse-ui.js';

export function renderTaskStudentSearch(studentSearch,students,{field,button,portrait,detail,open,afterStrip}){
 studentSearch.hidden=!students.length;
 studentSearch.replaceChildren();
 if(studentSearch.hidden)return;
 const search=field(studentSearch,'Find a student by name','task-student-name-search','search');
 search.placeholder='Type all or part of a name';
 const feedback=el('p'),results=el('ul',undefined,'portfolio-student-list');
 feedback.setAttribute('role','status');
 feedback.hidden=true;
 studentSearch.append(feedback,results);
 const normalize=value=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const ordered=[...students].sort((a,b)=>a.name.localeCompare(b.name)||a.section.localeCompare(b.section));
 search.oninput=()=>{
  const query=normalize(search.value);
  results.replaceChildren();
  feedback.hidden=!query;
  if(!query)return;
  const terms=query.split(' '),matches=ordered.filter(student=>{
   const name=normalize(student.name);
   return terms.every(term=>name.includes(term));
  });
  const limit=12;
  feedback.textContent=matches.length?
   matches.length+' matching '+(matches.length===1?'student':'students')+(matches.length>limit?' · refine the name to narrow results':''):
   'No matching students in this task.';
  for(const student of matches.slice(0,limit)){
   const row=el('li'),strip=button('',()=>open(student)),copy=el('span',undefined,'portfolio-student-copy');
   strip.className='portfolio-student-strip';
   copy.append(el('strong',student.name),el('small',[detail(student),student.roll?'Roll '+student.roll:''].filter(Boolean).join(' · ')));
   const arrow=el('span','›','portfolio-student-arrow');
   arrow.setAttribute('aria-hidden','true');
   strip.append(portrait(student),copy,arrow);
   row.append(strip);
   const extra=afterStrip?.(student);
   if(extra)row.append(extra);
   results.append(row);
  }
 };
}
