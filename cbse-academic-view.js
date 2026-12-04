import {isMCQResult,isMonthlyResult,PB1_SAMAGAM_SOURCE} from './cbse-academic-exam-kind.js';
import {renderAcademicReportControls} from './cbse-academic-report-view.js';
import {effectiveStudentMarks} from './cbse-maths-carryover.js';
import {markStudentPhoto} from './cbse-student-photo.js';
import {supportRoleLabel} from './cbse-vc-model.js';
import {sectionStream} from './cbse-stream-model.js';
import {renderStreamTiles} from './cbse-stream-view.js';
import {genderCounts} from './cbse-mission-model.js';
import {markPercentage,percentage,outOf,renderPerformanceCriteria,renderCountStatistics,renderGenderStatistics,subjectCareLines} from './cbse-performance-display.js';
import {renderSectionTeam} from './cbse-section-team.js';
import {entries} from './cbse-model.js';
import {academicPeriods,periodRange,academicSnapshot,academicMarkBand,latestAcademicSnapshot,recordedProgressRange,academicHistoryMarks} from './cbse-academic-model.js';
import {el,cell,head,options,stats} from './cbse-ui.js';
const labels={critical:'Critical fail',red:'Fail (excluding critical)',yellow:'Borderline',pass:'Pass above borderline',green:'Secure pass',grey:'AB / not assessed'};
export const monthLabel=p=>new Intl.DateTimeFormat('en-IN',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(p+'-01T00:00:00Z'));
function tag(band,text){return el('span',text||labels[band],`band ${band}`);}
function table(parent,columns){const box=el('div',undefined,'table-scroll'),table=el('table'),thead=el('thead'),body=el('tbody');head(thead,columns);table.append(thead,body);box.append(table);parent.append(box);return body;}
function choose(parent,label,items,value){const wrap=el('label',label),select=el('select');select.setAttribute('aria-label',label);options(select,items,value);wrap.append(select);parent.append(wrap);return select;}
function action(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}
function teacherFor(person,subject,mission,staff){const allocation=entries(mission.allocations).find(([,a])=>a.classId===person.classId&&a.sectionId===person.sectionId&&a.subjectId===subject)?.[1];return allocation&&staff[allocation.staffId]?.status==='active'?{id:allocation.staffId,name:staff[allocation.staffId].name,temporary:!!allocation.temporary}:null;}
function teacherCell(parent,person,subject,mission,ctx){const teacher=teacherFor(person,subject,mission,ctx.staff||{});if(teacher&&ctx.onTeacher)parent.append(action(teacher.name,()=>ctx.onTeacher(teacher.id)));else{parent.append(el('span',teacher?.name||'Not assigned','muted'));if(ctx.onAssignTeacher)parent.append(action('Assign teacher',()=>ctx.onAssignTeacher(person.classId,person.sectionId,subject)));}if(teacher?.temporary)parent.append(el('small','Temporary coverage','temporary-teacher-note'));for(const member of (ctx.supportFor?.(person,subject)||[]).filter(t=>['prt','support','other_support'].includes(t.supportRole))){const line=el('div',undefined,'subject-support-line');line.append(el('small',supportRoleLabel(member.supportRole)));if(ctx.onTeacher)line.append(action(member.name,()=>ctx.onTeacher(member.id)));else line.append(el('span',member.name));parent.append(line);}}
export function academicGraph(periods,values,title){
 const NS='http://www.w3.org/2000/svg',make=(name,attrs={},text)=>{const n=document.createElementNS(NS,name);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
 const box=el('div',undefined,'academic-graph table-scroll'),svg=make('svg',{viewBox:'0 0 720 260',role:'img','aria-label':title});svg.append(make('title',{},title));
 const x=i=>58+i*(620/Math.max(1,periods.length-1)),y=v=>210-v*1.7;
 for(const v of [0,25,50,75,100]){svg.append(make('line',{x1:58,x2:690,y1:y(v),y2:y(v),stroke:'#dce7e0'}),make('text',{x:8,y:y(v)+4,'font-size':12},v+'%'));}
 const recorded=values.map((v,i)=>Number.isFinite(v)?{x:x(i),y:y(v)}:null).filter(Boolean);if(recorded.length>1){let path=`M ${recorded[0].x} ${recorded[0].y}`;for(let i=1;i<recorded.length;i++){const a=recorded[i-1],b=recorded[i],mid=(a.x+b.x)/2;path+=` C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}`;}svg.append(make('path',{d:path,fill:'none',stroke:'#17775a','stroke-width':3,'data-progress-curve':'true'}));}
 periods.forEach((p,i)=>{svg.append(make('text',{x:x(i),y:245,'text-anchor':'middle','font-size':11},p==='PB-1'?'PB-1':monthLabel(p)));const value=values[i];if(!Number.isFinite(value)){svg.append(make('text',{x:x(i),y:228,'text-anchor':'middle','font-size':10},'No result'));return;}svg.append(make('circle',{cx:x(i),cy:y(value),r:5,fill:'#17775a'}),make('text',{x:x(i),y:y(value)-11,'text-anchor':'middle','font-size':12},value.toFixed(1)));});box.append(svg);return box;
}
export function renderStudentAcademics(parent,person,mission,ctx={}){
 mission={...mission,marks:Object.fromEntries(entries(effectiveStudentMarks(person,mission.marks)).filter(([,mark])=>!isMCQResult(mission.exams?.[mark.examId],mark)))};
 const carried=Object.values(mission.marks).find(mark=>mark.sourceSubjectId);
 if(carried){const source=person.subjectCatalog?.[carried.sourceSubjectId]?.name||'Maths',target=person.subjectCatalog?.[carried.subjectId]?.name||'Maths';parent.append(el('p',`Previous ${source} marks carried forward unchanged to your current ${target} subject.`,'muted'));}
 parent.append(el('h2','Academic history and current status'));
 const periods=periodRange(academicPeriods(mission).filter(period=>entries(mission.marks).some(([,m])=>m.studentKey===person.key&&isMonthlyResult(mission.exams?.[m.examId],m)&&mission.exams[m.examId].date.startsWith(period))));


 const latest=latestAcademicSnapshot(person,mission),hasPB1=latest.subjects.some(subject=>subject.mark?.approvedPB1);
 const graphPeriods=hasPB1?[...periods,'PB-1']:periods;
 const snapshots=new Map(graphPeriods.map(p=>[p,academicSnapshot(person,mission,p)]));
 const summary=el('div',undefined,'stats academic-student-statistics'),selection=el('p',undefined,'academic-summary-selection');selection.setAttribute('aria-live','polite');const summaryButtons=[];let selected='all';
 const matchesSummary=(s,filter)=>filter==='all'||filter==='appeared'&&s.mark&&!s.mark.absent||filter==='failing'&&['critical','red'].includes(s.band)||filter==='critical'&&s.band==='critical';
 for(const[key,value,label]of [['all',latest.percentage===null?'—':latest.percentage.toFixed(1)+'%','Latest approved PB-1 or monthly results · appeared papers'],['appeared',`${latest.appeared}/${latest.expected}`,'Papers appeared'],['failing',latest.failing,`Failing subjects · out of ${latest.expected} (including critical)`],['critical',latest.critical,`Critical subjects · out of ${latest.expected}`]]){const tile=action('',()=>selectSummary(selected===key?'all':key));tile.className='stat academic-summary-button';tile.dataset.summary=key;tile.setAttribute('aria-label',`${label}: ${value}`);tile.append(el('strong',String(value)),el('span',label));summaryButtons.push(tile);summary.append(tile);}parent.append(summary,selection,el('p',periods.length?`Latest monthly progress through ${monthLabel(periods.at(-1))}. AB and missing results are excluded from marks and maximum; missing months are not zero scores.`:'No monthly results recorded for this student yet.','muted'));
 if(hasPB1)parent.append(el('p',latest.subjects.some(subject=>subject.mark?.importSource===PB1_SAMAGAM_SOURCE)?
  'Final Samagam PB-1 marks are used for current subject status and the PB-1 graph point.':
  'Frozen PB-1 marks are used for current subject status and the PB-1 graph point.','muted'));
 const latestTable=table(parent,['Subject','Subject teacher','Latest examination','Marks','Percentage','Change since first result']);
 for(const subject of latest.subjects){const row=el('tr'),m=subject.mark,history=entries(mission.marks).map(([id,m])=>({...m,id,exam:mission.exams?.[m.examId]})).filter(m=>m.studentKey===person.key&&m.subjectId===subject.id&&isMonthlyResult(m.exam,m)&&!m.absent).sort((a,b)=>a.exam.date.localeCompare(b.exam.date)||(a.updatedAt||0)-(b.updatedAt||0)),delta=m&&!m.absent&&(history.length>1||m.approvedPB1&&history.length)?m.score/m.maximum*100-history[0].score/history[0].maximum*100:null;cell(row,subject.name);teacherCell(cell(row,''),person,subject.id,mission,ctx);cell(row,m?.approvedPB1?m.exam.name+(m.importSource===PB1_SAMAGAM_SOURCE?'':' · Approved'):m?.exam?.name||'Not recorded');const markCell=cell(row,'');markCell.append(tag(subject.band,m?m.absent?'AB':`${m.score}/${m.maximum}`:'—'));if(m&&!m.approvedPB1&&ctx.onEditMark)markCell.append(action('Edit',()=>ctx.onEditMark(person.key,m.id)));cell(row,markPercentage(m));cell(row,delta===null?'No comparison':`${delta>=0?'+':''}${delta.toFixed(1)} pp`);latestTable.append(row);}
 latestTable.closest('.table-scroll').classList.add('student-current-results');
 const history=el('details',undefined,'academic-history-details'),historyTitle=el('summary','Full examination history · optional');history.append(historyTitle);
 const body=table(history,['Subject','Subject teacher',...periods.flatMap(p=>[monthLabel(p)+' · Marks',monthLabel(p)+' · %']),'Latest change']);
 for(const subject of latest.subjects){const row=el('tr');cell(row,subject.name);teacherCell(cell(row,''),person,subject.id,mission,ctx);const numeric=[];
  for(const period of periods){const s=snapshots.get(period).subjects.find(s=>s.id===subject.id),m=s?.mark,c=cell(row,'');const text=m?(m.absent?m.inferredAbsent?'AB*':'AB':`${m.score}/${m.maximum}`):'—';const value=tag(s?.band||'grey',text);if(m?.inferredAbsent)value.title='Source missing mark interpreted as AB under Principal instruction.';c.append(value);if(m&&!m.absent)numeric.push(m);if(m&&ctx.onEditMark)c.append(action('Edit',()=>ctx.onEditMark(person.key,m.id)));cell(row,markPercentage(m));}
  const delta=numeric.length>1?numeric.at(-1).score/numeric.at(-1).maximum*100-numeric.at(-2).score/numeric.at(-2).maximum*100:null;cell(row,delta===null?'No comparison':`${delta>=0?'+':''}${delta.toFixed(1)} pp · last two appeared results`);body.append(row);
 }
 history.append(el('p','AB* = a missing source mark displayed as absent. — = no result for that subject/month; a month with no examination is not an absence.','muted'));
 const progressWindow=el('section',undefined,'academic-progress-window'),consolidated=el('div');
 let updateGraphSubjects=()=>{};
 if(graphPeriods.length){
 const filters=el('div',undefined,'result-filters'),subject=choose(filters,'Graph subject',[],''),graph=el('div');progressWindow.append(el('h3','Subject progress'),el('p','One selected subject across monthly tests and frozen PB-1. Use this line to see whether practice and support are improving that subject; every point is marks ÷ maximum × 100. A gap means no appeared result, not zero.','graph-explanation'),filters,graph);
 const draw=()=>{const teacher=teacherFor(person,subject.value,mission,ctx.staff||{}),teacherLine=el('p',`Subject teacher: ${teacher?.name||'Not assigned'}`,'scope-notice');if(teacher&&ctx.onTeacher)teacherLine.append(action('Open teacher profile',()=>ctx.onTeacher(teacher.id)));const values=graphPeriods.map(p=>{const m=snapshots.get(p).subjects.find(s=>s.id===subject.value)?.mark;return m&&!m.absent?m.score/m.maximum*100:null;});graph.replaceChildren(teacherLine,academicGraph(graphPeriods,values,'Subject progress percentage'));};subject.onchange=draw;
 updateGraphSubjects=matching=>{
  const isAI=s=>/^(?:AI|ARTIFICIAL INTELLIGENCE)(?:\s*\([^)]*\))?$/i.test(s.name.trim());
  const ordered=[...matching].sort((a,b)=>Number(isAI(a))-Number(isAI(b)));
  options(subject,ordered.map(s=>[s.id,s.name]),subject.value);
  progressWindow.hidden=!ordered.length;
  if(ordered.length)draw();
 };
 if(latest.subjects.length>1)consolidated.append(el('h3','Consolidated progress'),el('p','Overall result for the appeared subjects at each assessment point: total marks ÷ their total maximum × 100. Use it for overall direction, then check individual subjects for weaknesses. Compare appeared/expected counts too: AB and missing results are excluded, so coverage may change.','graph-explanation'),academicGraph(graphPeriods,graphPeriods.map(p=>snapshots.get(p).percentage),'Consolidated progress percentage'));else consolidated.append(el('p','Only one subject is being reviewed, so the consolidated percentage is identical to the subject progress above. One graph is shown; monthly marks and paper coverage remain below.','graph-explanation'));
 progressWindow.append(consolidated);
 for(const note of progressWindow.querySelectorAll('.graph-explanation')){const detail=el('details',undefined,'graph-help');detail.append(el('summary','About this graph'));note.replaceWith(detail);detail.append(note);}
 parent.append(progressWindow);
 }
 const monthly=table(history,['Month','Marks / appeared maximum','Percentage','Appeared / expected','AB','Not recorded','Status']);for(const p of periods){const s=snapshots.get(p),row=el('tr');cell(row,monthLabel(p));cell(row,s.maximum?`${s.total}/${s.maximum}`:'—');cell(row,s.percentage===null?'—':s.percentage.toFixed(1)+'%');cell(row,`${s.appeared}/${s.expected}`);cell(row,outOf(s.absent,s.expected,'subjects'));cell(row,outOf(s.unrecorded,s.expected,'subjects'));cell(row,'').append(tag(s.academic));monthly.append(row);}
 history.append(el('h3','All examinations · complete subject record'),el('p','The monthly grid uses monthly examinations. Other academic examinations are listed below.','muted'));
 const allTitle=history.querySelector('h3');
 const all=table(history,['Examination','Period / date','Subject','Marks','Percentage','Status']);for(const mark of academicHistoryMarks(person,mission).filter(m=>person.subjects?.[m.subjectId])){const exam=mark.exam;if(!exam)continue;const row=el('tr');row.dataset.subjectId=mark.subjectId;cell(row,exam.name+(mark.approvedPB1&&mark.importSource!==PB1_SAMAGAM_SOURCE?' · Frozen':''));cell(row,exam.date+(exam.datePrecision==='month'?' · month only':''));cell(row,person.subjectCatalog?.[mark.subjectId]?.name||mark.subjectId);cell(row,mark.absent?'AB':`${mark.score}/${mark.maximum}`);cell(row,markPercentage(mark));cell(row,'').append(tag(academicMarkBand(mark,mission.settings.redBelow,mission.settings.greenFrom)));all.append(row);}
 const hideOtherSubjects=(rows,ids)=>Array.from(rows).forEach((row,i)=>{row.hidden=!ids.has(row.dataset.subjectId||latest.subjects[i]?.id);});
 function selectSummary(filter){
  selected=filter;
  summaryButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.summary===filter)));
  const matching=latest.subjects.filter(s=>matchesSummary(s,filter)),ids=new Set(matching.map(s=>s.id)),unfiltered=filter==='all';
  for(const tableBody of [latestTable,body,all])hideOtherSubjects(tableBody.children,ids);
  consolidated.hidden=!unfiltered;
  monthly.closest('.table-scroll').hidden=!unfiltered;
  history.hidden=!matching.length;
  historyTitle.textContent=unfiltered?'Full examination history · optional':'Examination history for selected subjects · optional';
  allTitle.textContent=unfiltered?'All examinations · complete subject record':'All examinations · selected subjects';
  updateGraphSubjects(matching);
  selection.textContent=unfiltered?'All subjects':`${filter==='critical'?'Critical subjects':filter==='failing'?'Failing subjects':'Appeared subjects'}: ${matching.map(s=>s.name).join(', ')||'None'}`;
  if(!unfiltered)selection.scrollIntoView({block:'nearest',behavior:'smooth'});
 }
 selectSummary('all');
 parent.append(history);if(ctx.showCriteria!==false){const reference=el('details',undefined,'academic-criteria-details');reference.append(el('summary','Colour criteria & result rules'));renderPerformanceCriteria(reference,academicHistoryMarks(person,mission).filter(m=>person.subjects?.[m.subjectId]),mission,{classId:person.classId});parent.append(reference);}
}
export function renderAcademicDashboard(parent,people,mission,ctx={}){
 renderAcademicReportControls(parent,people,mission,{classId:ctx.state?.classId||ctx.classId||'XII',subjectName:ctx.state?.subject||'Physics',staff:ctx.staff||{}});
 parent.append(el('h2','Students academic history'),el('p','Latest approved PB-1 or monthly results, with monthly progress. Choose a subject, then click a colour, Students, Girls or Boys to see the matching list. Colours follow the weakest selected subject.'));
 const periods=periodRange(academicPeriods(mission));if(!periods.length&&!Object.keys(mission.pb1Approvals||{}).length){parent.append(el('p','No academic history imported yet. Use Import academic history JSON in Principal controls.','muted'));return;}
 const state=ctx.state||{},filters=el('div',undefined,'result-filters'),cl=choose(filters,'Academic class',[['','All classes'],['X','Class X'],['XII','Class XII']],state.classId??ctx.classId??''),sections=[...new Set(entries(people).map(([,p])=>p.section))].sort(),stream={value:sectionStream('XII','',state.stream??ctx.stream??'')},section=choose(filters,'Academic section',[['','All sections'],...sections.map(s=>[s,s])],state.section??ctx.section??''),subject=choose(filters,'Academic subject',[['','All subjects'],...[...new Set(entries(people).flatMap(([,p])=>entries(p.subjects).map(([id])=>p.subjectCatalog?.[id]?.name||id)))].sort().map(n=>[n,n])],state.subject||''),searchLabel=el('label','Search student'),search=el('input');search.type='search';search.placeholder='Name or roll';search.setAttribute('aria-label','Academic student search');search.value=state.search||'';searchLabel.append(search);filters.append(searchLabel);const results=el('div');parent.append(filters,results);
 let selectedBand=state.band||'all',selectedGender=state.gender||'';
 const draw=()=>{
  Object.assign(state,{classId:cl.value,stream:stream.value,section:section.value,subject:subject.value,search:search.value,band:selectedBand,gender:selectedGender});results.replaceChildren();if(cl.value==='X')stream.value='';if(cl.value==='XII')renderStreamTiles(results,people,{selected:stream.value,onSelect:value=>{cl.value='XII';stream.value=value;section.value='';selectedBand='all';selectedGender='';draw();}});
  const scopeRecords=entries(people).filter(([,p])=>(!cl.value||p.classId===cl.value)&&(!section.value||p.section===section.value)&&(!stream.value||p.stream===stream.value)),eligible=scopeRecords.filter(([,p])=>!subject.value||entries(p.subjects).some(([id])=>(p.subjectCatalog?.[id]?.name||id)===subject.value)),cohort=eligible.filter(([key])=>!selectedGender||(mission.students?.[key]?.gender||'unknown')===selectedGender),records=cohort.filter(([,p])=>`${p.name} ${p.roll}`.toLowerCase().includes(search.value.toLowerCase())),total=cohort.length,counts={critical:0,red:0,yellow:0,pass:0,green:0,grey:0},list=el('div',undefined,'student-cards'),groups=new Map();
  for(const[key,p]of records){
   const snapshot=latestAcademicSnapshot(p,mission),relevant=snapshot.subjects.filter(s=>!subject.value||s.name===subject.value);if(!relevant.length)continue;const band=subject.value?relevant[0].band:snapshot.academic;counts[band]++;
   if(selectedBand==='all'||selectedBand==='fail'&&['critical','red'].includes(band)||selectedBand===band){const tile=action('',()=>ctx.onStudent?.(key,subject.value?relevant[0].id:''));tile.className=`student-card academic-student ${band}`;markStudentPhoto(tile,key,'card');tile.setAttribute('aria-label',`Academic profile: ${p.name}`);const text=el('span',undefined,'student-card-copy');text.append(el('strong',p.name),el('small',`${p.classId}-${p.section} · Roll ${p.roll}`),tag(band),el('small',subject.value?(relevant[0].mark?relevant[0].mark.absent?'AB':`${relevant[0].mark.score}/${relevant[0].mark.maximum} · ${markPercentage(relevant[0].mark)}`:'Not assessed'):`${snapshot.percentage===null?'—':snapshot.percentage.toFixed(1)+'%'} · ${snapshot.appeared}/${snapshot.expected} appeared · ${snapshot.absent} AB`));if(!subject.value)for(const line of subjectCareLines({subjects:relevant.map(s=>({...s,latest:s.mark}))}))text.append(el('small',line));tile.append(text);list.append(tile);}
   for(const s of relevant){const groupKey=`${p.classId}:${p.sectionId}:${s.id}`;if(!groups.has(groupKey))groups.set(groupKey,{person:p,subject:s,appeared:0,absent:0,critical:0,fail:0,yellow:0,missing:0});const g=groups.get(groupKey);if(!s.mark)g.missing++;else if(s.mark.absent)g.absent++;else{g.appeared++;if(s.band==='critical')g.critical++;if(['critical','red'].includes(s.band))g.fail++;if(s.band==='yellow')g.yellow++;}}
  }
  const scopeName=(cl.value?'Class '+cl.value:'X & XII')+(section.value?' · Section '+section.value:'')+(stream.value?' · '+stream.value:'');results.append(el('h3',`${scopeName} · Total ${scopeRecords.length} students`));
  const range=recordedProgressRange(mission,cohort.map(([key])=>key));results.append(el('p',range.to?`Monthly history · ${monthLabel(range.from)} to ${monthLabel(range.to)}. Latest status uses approved PB-1 where available.`:'No monthly results recorded for this selection.','latest-progress-note'));const keys=new Set(cohort.map(([key])=>key));renderPerformanceCriteria(results,cohort.flatMap(([,p])=>latestAcademicSnapshot(p,mission).subjects.filter(s=>!subject.value||s.name===subject.value).map(s=>s.mark)).filter(Boolean),mission,{classId:cl.value});
  if(ctx.teamFor){const teams=el('div',undefined,'section-team-grid compact-teams'),seen=new Set();for(const[,p]of eligible){const k=`${p.classId}:${p.sectionId}`;if(seen.has(k))continue;seen.add(k);renderSectionTeam(teams,ctx.teamFor(p),{onTeacher:ctx.onTeacher});}results.append(teams);}
  if(subject.value){const immediate=el('div',undefined,'subject-teacher-summary compact-subject-teachers'),seen=new Set();for(const[,p]of eligible){const key=p.classId+':'+p.sectionId;if(seen.has(key))continue;seen.add(key);const sid=entries(p.subjects).find(([id])=>(p.subjectCatalog?.[id]?.name||id)===subject.value)?.[0],line=el('p',`${p.classId}-${p.section} · ${subject.value} · Subject teacher: `,'scope-notice');teacherCell(line,p,sid,mission,ctx);immediate.append(line);}results.append(immediate);}
  const genders=genderCounts(eligible.map(([key])=>key),mission);renderGenderStatistics(results,genders,eligible.length,{selected:selectedGender,onSelect:gender=>{selectedGender=gender;selectedBand='all';draw();}});results.append(el('p',`${genders.unknown} students: gender not recorded${selectedGender?' · '+(selectedGender==='girl'?'Girls':'Boys')+' selected':''}`,'muted'));
  renderCountStatistics(results,counts,total,{selected:selectedBand,onSelect:band=>{selectedBand=band;draw();}});
  results.append(el('p',`Showing ${list.children.length} out of ${total} students${subject.value?' enrolled in '+subject.value+' (section/class population: '+scopeRecords.length+')':''}. Counts follow the current search; the total follows class/section/stream/subject and gender selection.`,'result-summary'),list);
  if(!list.children.length)results.append(el('p','No matching students.','muted'));
  results.append(el('h3','Subject-wise monitoring · latest results'));const body=table(results,['Section','Subject','Teacher','Section total students','Enrolled students','Appeared','AB','Not recorded','Critical fail','Fail incl. critical','Borderline','Pass % of appeared']);for(const g of groups.values()){const row=el('tr');cell(row,`${g.person.classId}-${g.person.section}`);cell(row,g.subject.name);teacherCell(cell(row,''),g.person,g.subject.id,mission,ctx);const sectionTotal=scopeRecords.filter(([,p])=>p.classId===g.person.classId&&p.sectionId===g.person.sectionId).length,enrolled=cohort.filter(([,p])=>p.classId===g.person.classId&&p.sectionId===g.person.sectionId&&p.subjects?.[g.subject.id]).length;cell(row,sectionTotal);cell(row,enrolled);for(const v of [g.appeared,g.absent,g.missing,g.critical,g.fail,g.yellow])cell(row,outOf(v,enrolled));cell(row,g.appeared?((g.appeared-g.fail)/g.appeared*100).toFixed(1)+'%':'—');body.append(row);}
 };
 cl.onchange=()=>{stream.value='';section.value='';selectedBand='all';selectedGender='';draw();};section.onchange=()=>{if(cl.value==='XII'&&section.value)stream.value=sectionStream('XII',section.value);selectedBand='all';selectedGender='';draw();};subject.onchange=()=>{selectedBand='all';selectedGender='';draw();};search.oninput=draw;draw();
}
