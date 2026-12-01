import {xiSamagamAnalysis} from './cbse-xi-samagam-analysis.js';
import {el,options} from './cbse-ui.js';
import {sectionStream} from './cbse-stream-model.js';

export const XI_HALF_YEARLY_TASK_TITLE='XI Half-Yearly Academic Performance Status and Action Plan';

export function xiHalfYearlyDraft(priority){
 const enrollment={'XI A':42,'XI B':35,'XI C':40,'XI D':39,'XI E':37};
 return {
  title:XI_HALF_YEARLY_TASK_TITLE,priority,deadline:'',visibility:'concerned',
  selectedClasses:Object.keys(enrollment),assignments:{},
  headers:Object.fromEntries(Object.entries(enrollment).map(([section,total])=>[section,{total}])),
  instructions:'Review the Class XI Half-Yearly result using the consolidated Samagam figures. Pass percentage uses students who appeared and excludes AI. Give a section-level summary without student names. Coordinate follow-up with the subject teachers and record the support planned and how progress will be reviewed.',
  questions:[
   {id:'q_he_review',label:'Summarise the main subject-level performance gaps in your section.',kind:'text'},
   {id:'q_he_actions',label:'Summarise the remedial teaching and parent follow-up already completed.',kind:'text'},
   {id:'q_he_followup',label:'Set out the next steps for students who failed one or more subjects, including reassessment and the next review date.',kind:'text'},
  ],
 };
}

// Consolidated Samagam exports prepared at 15:58 IST on 1 December 2026.
const samagam=[
 ['Science','XI A–B',77,74,46,11],
 ['Commerce','XI C',40,40,31,5],
 ['Humanities','XI D–E',76,75,55,13],
];
const total=samagam.reduce((sums,row)=>sums.map((sum,index)=>sum+row[index+2]),[0,0,0,0]);
const rate=(passed,appeared)=>(100*passed/appeared).toFixed(2)+'%';

// Five Half-Yearly marks statements and two Principal-confirmed Economics marks.
const marksReview=[
 ['Science','XI A–B',77,36,1,40,23,5],
 ['Commerce','XI C',40,40,0,0,31,5],
 ['Humanities','XI D–E',76,75,1,0,55,13],
];
const comparisonGroups=[...marksReview,['Class XI overall','XI A–E',
 ...marksReview.reduce((sums,row)=>sums.map((sum,index)=>sum+row[index+2]),[0,0,0,0,0,0])]];
const comparisonHeaders=['Stream','Sections','Enrolled','Appeared','Absent','Incomplete','Passed','Failed','Pass %','Failed in one subject'];
const comparisonCells=([stream,sections,enrolled,appeared,absent,incomplete,passed,single])=>
 [stream,sections,enrolled,appeared,absent,incomplete,passed,appeared-passed,appeared?rate(passed,appeared):'—',single];

function appendTable(parent,headers,rows){
 const wrap=el('div',undefined,'task-scroll'),table=el('table',undefined,'task-totals');
 const head=table.createTHead().insertRow(),body=table.createTBody();
 for(const title of headers){
  const th=el('th',title);th.scope='col';head.append(th);
 }
 for(const values of rows){
  const row=body.insertRow(),name=el('th',values[0]);
  name.scope='row';row.append(name);
  for(const value of values.slice(1))row.insertCell().textContent=value;
 }
 wrap.append(table);parent.append(wrap);
}

export function renderXIHalfYearlyTask(host,{button,field,back,refresh,openMarks,openDraft,draftLabel}){
 const page=el('section',undefined,'task-card');
 const search=el('section',undefined,'task-card');
 const overview=el('section',undefined,'task-card');
 const comparison=el('section',undefined,'task-card');
 const plan=el('section',undefined,'task-card');
 const actions=el('div',undefined,'task-actions');
 actions.append(button(draftLabel,openDraft),button('Refresh app marks',refresh),button('Open Half-Yearly Wisdom Analyser',openMarks));
 page.append(el('h2',XI_HALF_YEARLY_TASK_TITLE),search,overview,comparison,plan,actions);
 host.replaceChildren(button('Back to task list',back),page);

 overview.append(el('h3','Half-Yearly performance overview'),
  el('p','Samagam consolidated results · Exported 1 December 2026 at 3:58 pm IST'));
 appendTable(overview,['Stream','Sections','Enrolled','Appeared','Absent','Passed','Failed','Pass %','Failed in one subject'],
  [...samagam,['Class XI overall','XI A–E',...total]].map(([stream,sections,enrolled,appeared,passed,single])=>
   [stream,sections,enrolled,appeared,enrolled-appeared,passed,appeared-passed,rate(passed,appeared),single]));
 overview.append(el('p','AI is excluded from overall results. Pass percentage uses students who appeared. Samagam reported zero students awaiting marks entry.'));
 comparison.append(el('h3','Recalculation from the five marks statements'),
  el('p','Includes the two Economics marks confirmed by the Principal. AI is excluded. The app’s overall rule requires five assigned non-AI subjects per student.'));
 appendTable(comparison,comparisonHeaders,comparisonGroups.map(comparisonCells));
 comparison.append(el('p','The XI A statement has no Physics or Economics column. The two Economics entries complete two five-subject records. The other 40 XI A records have four subjects in the supplied file. Rates in this recalculation apply to the appeared count shown and are provisional.'));
 const appComparison=el('section');
 appComparison.append(el('h4','Comparison with saved app marks'),el('p','Checking saved app marks…'));
 comparison.append(appComparison);

 const steps=el('ol');
 for(const step of [
  'Subject teachers should check the answer scripts, identify the topics where students lost marks and record any corrections in the Half-Yearly marks workspace.',
  'Prioritise students who failed exactly one subject for targeted practice. Prepare a coordinated plan with the Class Teacher for students who failed multiple subjects.',
  'Class Teachers should review each case with the student and parent, agree on follow-up and coordinate any retest with the subject teachers.',
  'After remedial teaching, review the reassessment results and record action taken, progress and the next review date for the Principal.',
 ])steps.append(el('li',step));
 plan.append(el('h3','Action plan for Class Teachers and Subject Teachers'),steps);
 search.append(el('h3','Student results from the app'),el('p','Loading saved Half-Yearly marks…'));

 return {
  showError(message){
   search.lastElementChild.textContent='Saved app marks could not be loaded. '+message;
   appComparison.lastElementChild.textContent='Comparison unavailable. Reload the saved app marks to compare.';
  },
  showMarks(report){
   const appRows=comparisonGroups.map(([stream,sections],index)=>{
    const row=xiSamagamAnalysis(report,index===marksReview.length?'':stream).overall.rows.at(-1);
    const [, ,enrolled,appeared,absent,incomplete,passed]=row;
    return [stream,sections,enrolled,appeared,absent,incomplete,passed,row[14]];
   });
   const matches=appRows.every((row,index)=>row.slice(2).every((value,column)=>value===comparisonGroups[index][column+2]));
   appComparison.lastElementChild.textContent=matches?
    'The saved app totals match the recalculation for all streams and Class XI overall.':
    'The saved app totals differ from the recalculation. Compare the counts below.';
   appendTable(appComparison,comparisonHeaders,appRows.map(comparisonCells));
   const students=new Map((report.roster||[]).filter(student=>student.classId==='XI')
    .map(student=>[student.key,{...student,papers:[]}]));
   for(const row of report.rows){
    const paper=report.scopes[row.scope];
    if(paper.classId!=='XI')continue;
    if(!students.has(row.key))students.set(row.key,{...row,papers:[]});
    students.get(row.key).papers.push({paper,mark:row.current});
   }
   search.lastElementChild.textContent='Search current saved marks by student name. These marks are read from the app separately from the Samagam export.';
   if(!students.size){search.append(el('p','No Class XI roster or marks are available in the app.'));return;}
   const name=field(search,'Find a student by name','xi-student-name','search');
   name.placeholder='Type all or part of a name';
   const stream=field(search,'Stream','xi-stream','select');
   options(stream,[['','All streams'],...samagam.map(([label])=>[label,label])]);
   const results=el('div');
   search.append(results);
   function draw(){
    const words=name.value.toLowerCase().trim().split(/\s+/);
    const matches=[...students.values()].filter(student=>
     (!stream.value||sectionStream('XI',student.section)===stream.value)&&words.every(word=>student.name.toLowerCase().includes(word)));
    results.replaceChildren();
    if(!name.value.trim())return;
    if(!matches.length){results.append(el('p','No matching Class XI students.'));return;}
    for(const student of matches.sort((a,b)=>a.name.localeCompare(b.name)).slice(0,12)){
     const details=el('details');
     details.append(el('summary',student.name+' · XI '+student.section+' · '+sectionStream('XI',student.section)));
     if(!student.papers.length)details.append(el('p','No papers assigned.'));
     else appendTable(details,['Subject','Teacher','Marks','Status'],student.papers.map(({paper,mark})=>
      [paper.subject,paper.teacher||'Unassigned',
       mark?.absent?'AB':Number.isFinite(mark?.score)?mark.score+' / '+mark.maximum:'—',
       mark?.absent?'Absent':!Number.isFinite(mark?.score)?'Pending':mark.failed?'Fail':'Pass']));
     results.append(details);
    }
   }
   name.oninput=stream.onchange=draw;
  },
 };
}
