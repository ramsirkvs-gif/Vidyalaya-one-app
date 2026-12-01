import {xiSamagamAnalysis} from './cbse-xi-samagam-analysis.js';
import {el} from './cbse-ui.js';
import {pb1ResultBand} from './cbse-academic-exam-kind.js';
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

// Consolidated Samagam export prepared at 17:48 IST on 1 December 2026.
const samagam=[
 ['Science','XI A–B',77,74,3,0,48,9],
 ['Commerce','XI C',40,40,0,0,31,5],
 ['Humanities','XI D–E',76,75,1,0,55,13],
];
const comparisonGroups=[...samagam,['Class XI overall','XI A–E',
 ...samagam.reduce((sums,row)=>sums.map((sum,index)=>sum+row[index+2]),[0,0,0,0,0,0])]];
const rate=(passed,appeared)=>(100*passed/appeared).toFixed(2)+'%';
const comparisonHeaders=['Stream','Sections','Enrolled','Appeared','Absent','Incomplete','Passed','Failed','Pass %','Failed in one subject'];
const comparisonCells=([stream,sections,enrolled,appeared,absent,incomplete,passed,single])=>
 [stream,sections,enrolled,appeared,absent,incomplete,passed,appeared-passed,appeared?rate(passed,appeared):'—',single];

const bandLabels={critical:'Critical Fail',red:'Fail',yellow:'Borderline Pass',pass:'Pass',green:'Pass'};
const isAI=subject=>/^(AI|Artificial Intelligence)\b/i.test(subject);
const subjectOrder=(a,b)=>Number(isAI(a))-Number(isAI(b))||a.localeCompare(b);
const isMain=paper=>!paper.additional&&!isAI(paper.subject);
const targetOrder={critical:0,red:1,yellow:2};
const isFailure=band=>band==='critical'||band==='red';

function displayMark(mark){
 return mark?.absent?'AB':Number.isFinite(mark?.score)?mark.score+' / '+mark.maximum:'—';
}

function openStudentPortfolio(student,button){
 const dialog=el('dialog',undefined,'task-start-dialog pb1-student-dialog xi-student-portfolio');
 dialog.setAttribute('aria-label','Half-Yearly portfolio for '+student.name);
 const content=el('article');
 const profile=el('header',undefined,'portfolio-profile-heading');
 const copy=el('div');
 copy.append(el('h2',student.name),el('p',['XI '+student.section,sectionStream('XI',student.section),
  student.roll?'Roll '+student.roll:''].filter(Boolean).join(' · ')));
 profile.append(copy);
 content.append(profile,el('p',student.failures.length+' failed subjects · '+
  student.targets.filter(({band})=>band==='yellow').length+' borderline passes'));
 const performance=el('section',undefined,'xi-portfolio-performance');
 performance.append(el('h3','Subject performance'));
 if(!student.papers.length)performance.append(el('p','No papers assigned.'));
 else appendTable(performance,['Subject','Subject teacher','PT-1','Half-Yearly','Half-Yearly status'],
  student.papers.map(({paper,before,mark,band})=>[paper.subject,paper.teacher||'Unassigned',
   displayMark(before),displayMark(mark),mark?.absent?'Absent':
    !Number.isFinite(mark?.score)?'Pending':bandLabels[band]||'Pass']));
 content.append(performance);
 const actions=el('div',undefined,'task-actions');
 actions.append(button('Print portfolio',()=>{
  const print=content.cloneNode(true);
  print.classList.add('task-status-print');
  document.body.append(print);
  try{window.print();}finally{print.remove();}
 }),button('Close',()=>dialog.close()));
 dialog.append(actions,content);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}

function filterStrip(parent,label,name,items,onChange){
 const group=el('fieldset',undefined,'xi-filter-strip');
 group.append(el('legend',label));
 const choices=el('div',undefined,'xi-filter-choices');
 items.forEach(([value,text],index)=>{
  const choice=el('label'),radio=el('input');
  radio.type='radio';
  radio.name=name;
  radio.value=value;
  radio.checked=index===0;
  choice.append(radio,el('span',text));
  choices.append(choice);
 });
 group.append(choices);
 group.addEventListener('change',onChange);
 parent.append(group);
 return {get value(){return choices.querySelector('input:checked').value;}};
}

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

export async function readXIAbsenceStatements(ExcelJS,files){
 const sections=new Set(),absences=[];
 for(const file of files){
  if(!/\.xlsx$/i.test(file.name)||file.size>2_000_000)throw Error('Choose Half-Yearly .xlsx files under 2 MB each.');
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet=book.getWorksheet('Statement');
  const section=sheet?.getCell('B4').text.match(/^11([A-E])$/)?.[1];
  if(!section||!/^Half Yearly Exam — XI\b/i.test(sheet.getCell('B3').text))throw Error('Expected a Class XI Half-Yearly marks statement.');
  if(sections.has(section))throw Error('Choose only one marks statement per section.');
  sections.add(section);
  const columns=[];
  sheet.getRow(8).eachCell((cell,index)=>{
   const subject=index>4&&!/^Total\b/i.test(cell.text)&&cell.text.match(/^(.+) \(\d+\)$/);
   if(subject)columns.push([index,subject[1]]);
  });
  if(!columns.length||sheet.getCell('C8').text!=='Name of the Student')throw Error('The marks statement has no recognised subject columns.');
  sheet.eachRow((row,index)=>{
   if(index<9||typeof row.getCell(1).value!=='number')return;
   const subjects=columns.filter(([column])=>/^(AB|ABS)$/i.test(row.getCell(column).text.trim())).map(([,subject])=>subject);
   if(subjects.length)absences.push({student:{name:row.getCell(3).text,section},subjects});
  });
 }
 if(sections.size!==5)throw Error('Choose the five Half-Yearly statements, one for each section XI A–E.');
 return absences;
}

const absenceSubjectKey=value=>{
 const key=value.toUpperCase().replace(/[^A-Z0-9]/g,'');
 return ({COMPUTERSCIENCE:'CS',MATHEMATICS:'MATHS',MATH:'MATHS',HINDICORE:'HINDI',
  INFORMATICSPRACTICES:'IP',ARTIFICIALINTELLIGENCE:'AI',ARTIFICIALINTELLIGENCENEW:'AI'})[key]||key;
};
const absenceNameKey=value=>value.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'');

export function planXIAbsenceUpdates(report,entries){
 const groups=new Map(),skipped=[];
 for(const {student,subjects} of entries){
  for(const subject of subjects){
   const matches=report.rows.filter(row=>{
    const paper=report.scopes[row.scope];
    return paper?.classId==='XI'&&paper.section===student.section&&absenceNameKey(row.name)===absenceNameKey(student.name)&&
     absenceSubjectKey(paper.subject)===absenceSubjectKey(subject);
   });
   const label=student.name+' · '+subject;
   if(matches.length!==1){skipped.push(label+' (no unique match)');continue;}
   const [row]=matches,paper=report.scopes[row.scope];
   if(row.current?.absent)continue;
   if(row.current||paper.approvedAt){skipped.push(label+(row.current?' (saved mark)':' (frozen paper)'));continue;}
   if(!groups.has(row.scope))groups.set(row.scope,{paper,entries:[]});
   groups.get(row.scope).entries.push({key:row.key,mark:'AB',previous:null});
  }
 }
 return {groups:[...groups.values()],skipped};
}

export function renderXIHalfYearlyTask(host,{button,field,back,refresh,openMarks,openDraft,draftLabel,loadExcel,saveAbsences}){
 const page=el('section',undefined,'task-card');
 const search=el('section',undefined,'task-card');
 const overview=el('section',undefined,'task-card xi-exam-overview');
 const targetsPanel=el('section',undefined,'task-card');
 targetsPanel.hidden=true;
 const comparison=el('section',undefined,'task-card');
 const plan=el('section',undefined,'task-card');
 const actions=el('div',undefined,'task-actions');
 actions.append(button(draftLabel,openDraft),button('Refresh app marks',refresh),button('Open Half-Yearly Wisdom Analyser',openMarks));
 const header=el('header');
 header.append(el('h2',XI_HALF_YEARLY_TASK_TITLE),search,overview);
 page.append(header,targetsPanel,comparison,plan,actions);
 host.replaceChildren(button('Back to task list',back),page);

 overview.append(el('h3','Half-Yearly performance overview'),
  el('p','Samagam consolidated results · Exported 1 December 2026 at 5:48 pm IST'));
 const summaryRows=(groups)=>groups.map(group=>{
  const [name,,enrolled,appeared,absent,,passed,failed,passRate]=comparisonCells(group);
  return [name,enrolled,appeared,absent,passed,failed,passRate];
 });
 const summaryColumns=['Enrolled','Appeared','Absent','Passed','Failed','Pass %'];
 appendTable(overview,['Class XI results',...summaryColumns],summaryRows([...comparisonGroups.slice(-1),...samagam]));
 overview.append(el('p','AI is excluded from overall results. Pass percentage uses students who appeared.'));
 const retests=el('details');
 const retestSummary=el('summary','Absence retests · Checking saved app marks…');
 const importFiles=el('input');
 importFiles.type='file';
 importFiles.accept='.xlsx';
 importFiles.multiple=true;
 const result=el('div');
 const showAbsences=(entries,source)=>{
  const main=entries.map(({student,subjects})=>({student,subjects:subjects.filter(subject=>!isAI(subject))})).filter(entry=>entry.subjects.length);
  const ai=entries.filter(({subjects})=>subjects.some(isAI));
  const total=main.reduce((sum,{subjects})=>sum+subjects.length,0);
  retestSummary.textContent='Absence retests · '+main.length+' students · '+total+' missed non-AI papers';
  result.replaceChildren(el('p',source));
  if(main.length)appendTable(result,['Student','Section','Missed papers','Subjects'],
   main.map(({student,subjects})=>[student.name,'XI '+student.section,subjects.length,subjects.join(', ')]));
  if(ai.length)result.append(el('p','AI retests ('+ai.length+') · '+ai.map(({student})=>student.name+' (XI '+student.section+')').join(', ')));
 };
 let importedAbsences;
 let usingStatements=false;
 const importResult=el('p');
 importResult.setAttribute('role','status');
 const importLabel=el('label','Use the five Samagam Half-Yearly statements for this view');
 importLabel.append(importFiles);
 const apply=button('Update retest list from files',async()=>{
  if(importFiles.files.length!==5)throw Error('Select five Samagam Half-Yearly marks statements.');
  const {ExcelJS}=await loadExcel();
  const entries=await readXIAbsenceStatements(ExcelJS,importFiles.files);
  usingStatements=true;
  importedAbsences=entries;
  save.hidden=false;
  showAbsences(entries,'Source · Samagam statements selected for this view.');
  importResult.textContent='Samagam absences loaded.';
 });
 const save=button('Save missing AB entries',async()=>{
  importResult.textContent=await saveAbsences(importedAbsences);
 });
 save.hidden=true;
 const retestSettings=el('details',undefined,'xi-extra-filters');
 retestSettings.append(el('summary','Principal retest settings'),importLabel,apply,save,importResult);
 retests.append(retestSummary,result,retestSettings);
 overview.append(retests);
 comparison.append(el('h3','App marks review'),
  el('p','Critical Fail and Borderline Pass are app follow-up categories. The refreshed XI A statement includes Physics by roll number. The updated XI A and XI B statements reconcile with the latest Samagam pass counts.'));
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
   if(!usingStatements)retestSummary.textContent='Absence retests · Saved app marks unavailable';
   search.lastElementChild.textContent='Saved app marks could not be loaded. '+message;
   appComparison.lastElementChild.textContent='Comparison unavailable. Reload the saved app marks to compare.';
  },
  showMarks(report){
   const appRows=comparisonGroups.map(([stream,sections],index)=>{
    const row=xiSamagamAnalysis(report,index===samagam.length?'':stream).overall.rows.at(-1);
    const [, ,enrolled,appeared,absent,incomplete,passed]=row;
    return [stream,sections,enrolled,appeared,absent,incomplete,passed,row[14]];
   });
   const matches=appRows.every((row,index)=>row.slice(2).every((value,column)=>value===comparisonGroups[index][column+2]));
   appComparison.lastElementChild.textContent=matches?
    'The saved app totals match the Samagam export for all streams and Class XI overall.':
    'The saved app totals differ from the Samagam export. Compare the counts below.';
   appendTable(appComparison,comparisonHeaders,appRows.map(comparisonCells));
   const subjectResults=el('details');
   subjectResults.append(el('summary','Subject-wise results by stream'));
   for(const [stream] of samagam){
    const group=el('details');
    group.append(el('summary',stream));
    for(const block of xiSamagamAnalysis(report,stream).subjects){
     const subject=el('details');
     subject.append(el('summary',block.title),el('p','From saved Half-Yearly app marks.'));
     appendTable(subject,block.headers,block.rows);
     group.append(subject);
    }
    subjectResults.append(group);
   }
   const subjectRanking=el('details');
   subjectRanking.append(el('summary','Subjects ranked by number of failures'));
   const ranked=xiSamagamAnalysis(report).subjects.filter(block=>isMain({subject:block.title})).map(block=>{
    const [, , ,appeared,passed,passRate]=block.rows.at(-1);
    return [block.title,appeared,passed,appeared-passed,passRate];
   }).sort((a,b)=>b[3]-a[3]||a[0].localeCompare(b[0]));
   appendTable(subjectRanking,['Subject','Appeared','Passed','Failed','Pass %'],ranked);
   overview.append(subjectRanking,subjectResults);
   const students=new Map((report.roster||[]).filter(student=>student.classId==='XI')
    .map(student=>[student.key,{...student,papers:[]}]));
   for(const row of report.rows){
    const paper=report.scopes[row.scope];
    if(paper.classId!=='XI')continue;
    if(!students.has(row.key))students.set(row.key,{...row,papers:[]});
    const mark=row.current;
    const band=mark?.absent?'':mark?.band||pb1ResultBand(mark?.percentage,mark?.maximum,mark?.importSource);
    students.get(row.key).papers.push({paper,before:row.before,mark,band});
   }
   const missedPapers=[...students.values()].flatMap(student=>{
    const subjects=[...new Set(student.papers.filter(({paper,mark})=>mark?.absent&&(isMain(paper)||isAI(paper.subject)))
     .map(({paper})=>paper.subject))].sort(subjectOrder);
    return subjects.length?[{student,subjects}]:[];
   }).sort((a,b)=>b.subjects.length-a.subjects.length||a.student.name.localeCompare(b.student.name));
   if(!usingStatements){
    if(report.rows.length)showAbsences(missedPapers,'Source · Saved Half-Yearly papers marked AB in the app.');
    else retestSummary.textContent='Absence retests · No saved marks available';
   }
   search.lastElementChild.textContent='Search current saved marks by student name. These marks are read from the app separately from the Samagam export.';
   if(!students.size){search.append(el('p','No Class XI roster or marks are available in the app.'));return;}
   const name=field(search,'Find a student by name','xi-student-name','search');
   name.placeholder='Type all or part of a name';
   const filters=el('div',undefined,'xi-filter-strips');
   targetsPanel.append(filters);
   const choices=(values,label)=>[['',label],...[...new Set(values.filter(Boolean))].sort(subjectOrder).map(value=>[value,value])];
   const entries=[...students.values()].map(student=>{
    student.papers.sort((a,b)=>subjectOrder(a.paper.subject,b.paper.subject));
    const main=student.papers.filter(({paper})=>isMain(paper));
    const targets=main.filter(({band})=>isFailure(band)||band==='yellow')
     .sort((a,b)=>targetOrder[a.band]-targetOrder[b.band]);
    const failures=targets.filter(({band})=>isFailure(band));
    const complete=main.length===5&&main.every(({mark})=>!mark?.absent&&Number.isFinite(mark?.score));
    return {...student,targets,failures,complete};
   }).sort((a,b)=>b.failures.length-a.failures.length||b.targets.length-a.targets.length||
    a.section.localeCompare(b.section)||a.name.localeCompare(b.name));
   const subjects=entries.flatMap(student=>student.papers.map(({paper})=>paper));
   const filter=filterStrip(filters,'Show','xi-target',[
    ['targets','Performance targets'],['failures','All failures'],['single','Exactly one failed subject'],
    ['critical','Critical Fail'],['borderline','Borderline Pass'],['all','All students']
   ],draw);
   const stream=filterStrip(filters,'Stream','xi-stream',[['','All streams'],...samagam.map(([label])=>[label,label])],draw);
   const section=filterStrip(filters,'Section','xi-section',choices(entries.map(student=>student.section),'All sections'),draw);
   const extraFilters=el('details',undefined,'xi-extra-filters');
   const extraSummary=el('summary','Subject and teacher filters');
   extraFilters.append(extraSummary);
   filters.append(extraFilters);
   const subject=filterStrip(extraFilters,'Subject','xi-subject',choices(subjects.map(paper=>paper.subject),'All subjects'),draw);
   const teacher=filterStrip(extraFilters,'Subject teacher','xi-teacher',choices(subjects.map(paper=>paper.teacher),'All teachers'),draw);
   const status=el('p');
   status.setAttribute('role','status');
   const results=el('div',undefined,'task5-target-list xi-ranked-list');
   targetsPanel.hidden=false;
   targetsPanel.prepend(el('h3','Student performance targets'));
   targetsPanel.append(el('p','Students are ranked from most to fewest failed subjects. AI is excluded from the ranking.'),status,results);
   function draw(){
    const selectedFilters=[subject.value,teacher.value].filter(Boolean);
    extraSummary.textContent=['Subject and teacher filters',...selectedFilters].join(' · ');
    const words=name.value.toLowerCase().trim().split(/\s+/);
    const matches=entries.filter(student=>{
     if(!words.every(word=>student.name.toLowerCase().includes(word))||
      (stream.value&&sectionStream('XI',student.section)!==stream.value)||
      (section.value&&student.section!==section.value))return false;
     const selected=({paper})=>(!subject.value||paper.subject===subject.value)&&(!teacher.value||paper.teacher===teacher.value);
     const targets=student.targets.filter(selected);
     if(isAI(subject.value))return student.papers.some(selected);
     if(filter.value==='all')return !subject.value&&!teacher.value||student.papers.some(selected);
     if(filter.value==='failures')return targets.some(({band})=>isFailure(band));
     if(filter.value==='single')return student.complete&&student.failures.length===1&&student.failures.some(selected);
     if(filter.value==='critical')return targets.some(({band})=>band==='critical');
     if(filter.value==='borderline')return targets.some(({band})=>band==='yellow');
     return targets.length>0;
    });
    results.replaceChildren();
    status.textContent=matches.length?matches.length+' matching students':'No matching Class XI students.';
    for(const student of matches){
     const card=el('div',undefined,'task5-target-row');
     const open=button('',()=>openStudentPortfolio(student,button));
     open.className='portfolio-student-strip';
     open.setAttribute('aria-label','Open portfolio for '+student.name);
     const copy=el('span',undefined,'portfolio-student-copy');
     copy.append(el('strong',student.name),el('small',
      ['XI '+student.section,student.roll?'Roll '+student.roll:'',student.failures.length+' failed',
       student.targets.filter(({band})=>band==='yellow').length+' borderline'].filter(Boolean).join(' · ')));
     const arrow=el('span','›','portfolio-student-arrow');
     arrow.setAttribute('aria-hidden','true');
     const targetList=el('span',undefined,'xi-target-chips');
     for(const {paper,mark,band} of student.targets){
      const item=el('span',paper.subject+' '+mark.score+'/'+mark.maximum,'task5-target-mark '+band);
      item.title=bandLabels[band];
      item.setAttribute('aria-label',item.textContent+' '+bandLabels[band]);
      targetList.append(item);
     }
     open.append(copy,targetList,arrow);
     card.append(open);
     results.append(card);
    }
   }
   name.oninput=draw;
   draw();
  },
 };
}
