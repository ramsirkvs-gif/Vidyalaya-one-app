import {PREBOARD2_SOURCE,schoolPreboard2DateSheet} from './cbse-preboard2-datesheet.js';
import {PREBOARD1_SOURCE,schoolPreboard1DateSheet} from './cbse-preboard1-datesheet.js';
import {renderExamCentreAttendance} from './cbse-exam-centre-view.js';
import {el,options} from './cbse-ui.js';
import {CBSE_2027_SOURCE} from './cbse-board-datesheet-data.js';
import {schoolBoardDateSheet,boardDateLabel,boardTimeLabel} from './cbse-board-datesheet-model.js';
const gateURL='cbse-mission.html#tab=board-dates&exam=preboard2&gate=1';
function renderGateAttendance(parent,{draft,initialClass,initialDate,initialPaper,attendance}){
 parent.dataset.boardDatesheet='true';
 parent.dataset.pb2Gate='true';
 parent.append(el('h2','PB-2 On-Gate Student Attendance'));
 const classes=el('div',undefined,'actions'),dates=el('select'),dateLabel=el('label','Exam date'),papers=el('select'),paperLabel=el('label','Subject paper');
 const filters=el('div',undefined,'board-date-controls'),workspace=el('section',undefined,'exam-centre-panel'),buttons=new Map();
 const dateSheet=el('a','View PB-2 date sheet','button');
 dateSheet.href='cbse-mission.html#tab=board-dates&exam=preboard2&gate=0';
 let classId=['X','XII'].includes(initialClass)?initialClass:'',selectedDate='',selectedPaper='',rows=[];
 dateLabel.append(dates);
 paperLabel.append(papers);
 filters.append(dateLabel,paperLabel);
 parent.append(classes,filters,workspace);
 function canSwitch(){
  if(document.documentElement.dataset.portalBusy==='true'||document.querySelector('dialog.exam-centre-pin[open]'))return false;
  return !workspace.querySelector('[data-portal-dirty="true"]')||confirm('Discard unsaved attendance and switch the register?');
 }
 for(const standard of ['X','XII']){
  const item=el('button','Class '+standard,'primary');
  item.type='button';
  item.onclick=()=>{if(standard!==classId&&canSwitch()){classId=standard;chooseClass();}};
  buttons.set(standard,item);
  classes.append(item);
 }
 classes.append(dateSheet);
 function chooseClass(requestedDate='',requestedPaper=''){
  for(const [standard,item] of buttons)item.setAttribute('aria-pressed',String(standard===classId));
  rows=classId?schoolPreboard2DateSheet(draft,classId).rows.filter(row=>row.codeConfirmed):[];
  const availableDates=[...new Set(rows.map(row=>row.date))].sort();
  dateLabel.hidden=!availableDates.length;
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const firstUpcoming=availableDates.find(date=>date>=today);
  const preferred=availableDates.includes(requestedDate)?requestedDate:firstUpcoming||availableDates.at(-1)||'';
  options(dates,availableDates.map(date=>[date,boardDateLabel(date)]),preferred);
  selectedDate=dates.value;
  chooseDate(requestedPaper);
 }
 function chooseDate(requestedPaper=''){
  const dayRows=rows.filter(row=>row.date===selectedDate);
  paperLabel.hidden=dayRows.length<2;
  if(dayRows.length>1)options(papers,[['','Select subject paper'],...dayRows.map(row=>[row.id,row.name])],requestedPaper);
  selectedPaper=dayRows.length===1?dayRows[0].id:dayRows.length>1?papers.value:'';
  showPaper();
 }
 function showPaper(){
  workspace.replaceChildren();
  const row=rows.find(item=>item.id===selectedPaper);
  if(!row){
   workspace.append(el('p',classId?(rows.length?'Select a subject for '+boardDateLabel(selectedDate)+'.':'No mapped PB-2 papers for Class '+classId+'.'):'Select Class X or XII.'));
   return;
  }
  const host=el('section');
  workspace.append(host);
  renderExamCentreAttendance(host,{...attendance,exam:'preboard2',row,gate:true});
 }
 dates.onchange=()=>{
  if(!canSwitch()){dates.value=selectedDate;return;}
  selectedDate=dates.value;
  chooseDate();
 };
 papers.onchange=()=>{
  if(!canSwitch()){papers.value=selectedPaper;return;}
  selectedPaper=papers.value;
  showPaper();
 };
 chooseClass(initialDate,initialPaper);
}
export function renderBoardDateSheet(parent,{draft,initialClass='',initialDate='',initialPaper='',exam='cbse',onClass,attendance,gate=false}){
 if(exam==='preboard2'&&gate&&attendance){renderGateAttendance(parent,{draft,initialClass,initialDate,initialPaper,attendance});return;}
 parent.dataset.boardDatesheet='true';const title=exam==='preboard1'?'Preboard 1 Date Sheet & Student Attendance':exam==='preboard2'?'Preboard 2 Date Sheet & On-Gate Student Attendance':'CBSE Date Sheet 2027 & Student Attendance';parent.append(el('h2',title));
 const pb2=exam==='preboard2',preboard=exam==='preboard1'||pb2;if(pb2){const link=el('a','Open shareable gate attendance','button primary');link.href=gateURL;parent.append(link);}if(preboard){const banner=el('section',undefined,'preboard-date-banner');banner.append(el('strong',pb2?PREBOARD2_SOURCE.authority:PREBOARD1_SOURCE.school),el('h3',pb2?PREBOARD2_SOURCE.title:'Preboard 1 · November 2026'),el('p',pb2?'Classes X & XII · Session 2026–27 · RO date sheet':'Classes X & XII · Published 27 October 2026'),el('strong','Exam centre: KV-1 Itanagar · School’s own centre'),el('strong',pb2?'Reading: 9:15–9:30 a.m. · Exam: 9:30 a.m.–12:30 p.m. IST · 3 hours':'Report by 8:30 a.m. · Reading: 9:15–9:30 a.m. · Exams start: 9:30 a.m. IST'),...(pb2?[el('p','January papers: 12 and 14 January 2027. RO lists maximum marks as 80/70; reporting time is not specified.')]:[]));parent.append(banner);}
 const sheet=el('section',undefined,'board-formal-sheet');sheet.append(el('h3','Date sheet · Classes X & XII'));const table=el('table',undefined,'board-formal-table'),head=el('thead'),tr=el('tr');for(const label of ['Date / day','Class X','Class XII'])tr.append(el('th',label));head.append(tr);table.append(el('caption','School subjects only · Examination times in IST'),head);const tbody=el('tbody'),all=['X','XII'].flatMap(cl=>(pb2?schoolPreboard2DateSheet:preboard?schoolPreboard1DateSheet:schoolBoardDateSheet)(draft,cl).rows),dates=[...new Set(all.map(r=>r.date))].sort();for(const date of dates){const line=el('tr');line.dataset.formalDate=date;line.append(el('th',boardDateLabel(date)));for(const cl of ['X','XII']){const cell=el('td'),papers=all.filter(r=>r.date===date&&r.classId===cl);if(!papers.length)cell.textContent='—';for(const paper of papers){const entry=el('div',undefined,'board-formal-subject');entry.append(el('strong',paper.name),el('small',paper.start+'–'+paper.end));cell.append(entry);}line.append(cell);}tbody.append(line);}table.append(tbody);sheet.append(table);if(!dates.length)sheet.append(el('p','No school subjects are mapped yet.'));parent.append(sheet,el('h3',pb2?'On-gate student attendance':'Student attendance','board-attendance-heading'));
 const controls=el('div',undefined,'board-date-controls'),label=el('label','Choose standard'),standard=el('select');standard.name='board-standard';options(standard,[['','Choose Class X or XII'],['X','Class X'],['XII','Class XII']],initialClass);label.append(standard);controls.append(label);const subjectLabel=el('label','Subject'),subject=el('select');subject.name='board-subject';subjectLabel.append(subject);controls.append(subjectLabel);parent.append(el('p',preboard?(pb2?'RO Preboard 2 date sheet · Only our school’s mapped subjects. All times are IST.':'School examination-cell date sheet · Select Class X or XII. All times are IST.'):'Only subjects in the school’s saved section mappings are shown. Theory-paper times are in IST.'),controls);const output=el('section');parent.append(output);let result;
 const draw=()=>{output.replaceChildren();if(!standard.value){subjectLabel.hidden=true;output.append(el('p','Choose a standard to see its relevant papers.'));return;}subjectLabel.hidden=false;const rows=result.rows.filter(r=>!subject.value||r.id===subject.value);output.append(el('p',rows.length+(preboard?' subject papers · ':' mapped subject papers · ')+new Set(rows.map(r=>r.date)).size+' exam dates','board-date-total'));
 if(result.unmatched.length){const warning=el('section',undefined,'board-date-warning');warning.setAttribute('role','status');warning.append(el('strong','Some school mappings need checking'));const list=el('ul');for(const item of result.unmatched)list.append(el('li',standard.value+'-'+item.section+' · '+item.name+' — '+item.reason));warning.append(list);output.append(warning);}
 if(!preboard&&rows.some(r=>!r.codeConfirmed))output.append(el('p','English/Hindi course codes are not specified in some school mappings. Their listed alternatives have the same date and time; confirm the course code from LOC/admit cards.','board-date-warning'));
 if(!rows.length)output.append(el('p','No matched subjects in this selection.'));const list=el('div',undefined,'board-date-list');for(const row of rows){const card=el('article',undefined,'board-date-card');card.dataset.examDate=row.date;card.append(el('strong',boardDateLabel(row.date)),el('h3',row.name),el('p',preboard?'9:30 a.m. – '+(row.end==='11:30'?'11:30 a.m.':'12:30 p.m.')+' IST · '+row.duration:boardTimeLabel(row)));if(preboard)card.append(el('p',pb2?'Maximum marks: 80/70 (RO circular) · Reading 9:15–9:30 a.m.':row.marks+' marks · Report 8:30 a.m. · Reading 9:15–9:30 a.m.','board-date-code'));else card.append(el('p',row.codeConfirmed?'CBSE code: '+row.codes[0]:'Course code to confirm: '+row.codes.join(' / '),'board-date-code'),el('small','Class '+row.classId+' · Sections '+row.sections.join(', ')+' · '+row.studentKeys.length+' enrolled students'));if(preboard)card.append(el('small','Class '+row.classId+' · Sections '+row.sections.join(', ')+' · '+row.studentKeys.length+' enrolled students'));const source=el('a','Check source · page '+row.page);source.href=CBSE_2027_SOURCE.file+'#page='+row.page;source.target='_blank';source.rel='noopener';if(!preboard)card.append(source);if(attendance&&row.codeConfirmed){const open=el('button',pb2?'On-gate attendance':'Exam-centre attendance');open.type='button';open.onclick=()=>{if(pb2){location.href=gateURL+'&'+new URLSearchParams({class:row.classId,date:row.date,paper:row.id});return;}attendanceHost.hidden=false;renderExamCentreAttendance(attendanceHost,{...attendance,exam,row});attendanceHost.scrollIntoView({block:'start',behavior:'smooth'});};card.append(open);}list.append(card);}const attendanceHost=el('section',undefined,'exam-centre-panel');attendanceHost.hidden=true;output.append(list,attendanceHost,el('p',pb2?'Source: supplied KVS Tinsukia Region PB-2 date sheet, session 2026–27. Only school-mapped subjects are shown. Follow any subsequent RO/school corrections.':preboard?'Source: school examination-cell date sheet published 27 October 2026. Bring your school identity card and writing materials. Electronic devices and unfair means are prohibited. Follow the invigilator’s instructions and verify your question paper.':'Source: supplied CBSE circular dated 06 November 2026. Follow the admit card and any later CBSE revisions.','muted'));};
 standard.onchange=()=>{result=(pb2?schoolPreboard2DateSheet:preboard?schoolPreboard1DateSheet:schoolBoardDateSheet)(draft,standard.value);options(subject,[['',preboard?'All subjects':'All mapped subjects'],...result.rows.map(r=>[r.id,r.name])]);onClass?.(standard.value);draw();};subject.onchange=draw;standard.onchange();
}
