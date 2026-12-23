import {contactNumbers,dialNumber} from './cbse-contact-model.js';
import {transferLabel} from './cbse-student-transfer.js';
import {winterTimetableStaff,winterAttendanceComplete} from './cbse-winter-timetable.js';
import {printWinterSignatureSheet} from './cbse-winter-attendance-print.js';
import {VEMS_PORTAL} from './cbse-vems-attendance.js';
import {el,options} from './cbse-ui.js';
import {rollSettingsRoster} from './cbse-roll-call-roster.js';
import {boardDateLabel} from './cbse-board-datesheet-model.js';
const button=(text,fn)=>{const n=el('button',text);n.type='button';n.onclick=fn;return n;};
function askPIN(actor,{chooseTeacher=false,confirmation=''}={}){
 return new Promise(resolve=>{
  const dialog=el('dialog',undefined,'exam-centre-pin'),form=el('form'),label=el('label','Your personal PIN'),pin=el('input');
  dialog.setAttribute('aria-label','Confirm exam attendance with PIN');
  form.append(el('h3','Confirm attendance'));
  const teacher=chooseTeacher?actor.cloneNode(true):actor;
  if(chooseTeacher){
   teacher.value=actor.value;
   teacher.required=true;
   const field=el('label','Your name');
   field.append(teacher);
   form.append(field);
  }else form.append(el('p',actor.selectedOptions[0].textContent));
  if(confirmation)form.append(el('p',confirmation));
  pin.type='password';pin.name='exam-attendance-pin';pin.inputMode='numeric';pin.autocomplete='off';pin.required=true;
  label.append(pin);
  form.append(label,el('button','Confirm attendance'),button('Cancel',()=>dialog.close()));
  let credentials;
  form.onsubmit=e=>{e.preventDefault();credentials={staffId:teacher.value,pin:pin.value};dialog.close();};
  dialog.onclose=()=>{pin.value='';dialog.remove();resolve(credentials);};
  dialog.append(form);document.body.append(dialog);dialog.showModal();
  (chooseTeacher&&!teacher.value?teacher:pin).focus();
 });
}
export function renderExamCentreAttendance(parent,{exam,row,staff={},principal=false,state={},read,save,onStudent,renderStudentTile,gate=false,mock=false,attendanceReport,isTargetedForPrint,printHost}){
 const winter=exam==='winter';
 parent.replaceChildren();parent.dataset.examCentreWorkspace='true';const notice=el('p'),controls=el('div',undefined,'exam-centre-controls'),actor=el('select'),section=el('select'),search=el('input'),body=el('div'),submit=button(principal?'Save attendance':'Save attendance · PIN',()=>update()),reason=el('textarea');notice.setAttribute('role','status');actor.name='exam-attendance-staff';section.name='exam-attendance-section';search.name='exam-attendance-search';search.type='search';reason.name='exam-attendance-reason';reason.maxLength=500;const roster=rollSettingsRoster(winter?winterTimetableStaff(staff,row.classId):staff).filter(p=>p.ids.some(id=>staff[id]?.status==='active'));options(actor,[['','Choose your name'],...roster.map(p=>[p.ids.find(id=>staff[id]?.status==='active'),p.name])],state.staffId||'');actor.onchange=()=>state.staffId=actor.value;
 const field=(label,input)=>{const wrap=el('label',label);wrap.append(input);controls.append(wrap);};if(gate){field('Search Class '+row.classId+' by student name or roll',search);search.placeholder='Type a name or roll number';}
 if(!principal&&!winter&&!gate)field('Your name',actor);if(!gate&&!winter)field('Section',section);if(!gate)field(winter?'Find student by name or roll across all sections':'Find student / roll',search);const refresh=button('Refresh attendance',()=>load());if(!winter&&!gate)controls.append(refresh);parent.append(el('h3',(exam==='preboard2'?'On-gate attendance · ':'Attendance · ')+row.name));if(!gate&&(exam==='preboard1'||exam==='preboard2'))parent.append(el('p','Exam centre: KV-1 Itanagar · School’s own centre','exam-centre-venue'));const vemsNotice=el('p',undefined,'exam-centre-vems-status');if(exam==='preboard1'){const link=el('a','Open VEMS · Invigilator PIN attendance','button');link.href=VEMS_PORTAL;link.target='_blank';link.rel='noopener noreferrer';parent.append(link,vemsNotice);}if(exam==='preboard2'&&!gate)parent.append(el('p','Mark student arrivals at the school gate on the scheduled exam date. Staff save using their personal PIN.'));parent.append(...(gate?[controls,notice,body]:winter?[notice,controls,body]:[notice,controls,body,submit]));let data,loading=0,saving=false,gateTotals,gateCallList;const drafts=new Map(),gateCards=[],gatePending=new Map(),gateMessages=new Map(),scope={exam,classId:row.classId,paperId:row.id};
 let printing=false;
 const printNotice=printHost?el('p'):notice;
 if(printHost)printNotice.setAttribute('role','status');
 const print=button(mock?'Print mock class-wide attendance & snacks sheet':'Print class-wide attendance & snacks signature sheet',async()=>{
  if(printing||saving||gatePending.size||!data)return;
  printing=true;
  sync();
  try{
   if(drafts.size)throw Error('Save your attendance changes before printing.');
   printNotice.textContent='Checking the latest saved attendance…';
   const latest=await read(scope);
   if(!parent.isConnected)return;
   if(drafts.size)throw Error('Save your attendance changes before printing.');
   if(latest.revision>=data.revision)data=latest;
   draw();
   const present=winterStudents().filter(student=>data.records[student.key]?.status==='reported').length;
   printNotice.textContent=present?'Printing '+present+' students marked present.':'No Present marks are saved for this class and day. The sheet has blank late-arrival rows.';
   printWinterSignatureSheet({paper:data.paper,students:data.students,records:data.records,isTargetedForPrint});
  }catch(e){
   if(parent.isConnected)printNotice.textContent=e.message;
  }finally{
   printing=false;
   if(parent.isConnected)sync();
  }
 });
 print.name='winter-attendance-print';
 print.disabled=true;
 const report=el('details'),reportBody=el('div');
 if(attendanceReport){
  report.open=!winter;
  report.append(el('summary',winter?'Attendance report · Present students by section':'Attendance report'),reportBody);
  parent.append(report);
  report.addEventListener('toggle',()=>{if(report.open&&data)attendanceReport(reportBody,data);});
 }
 if(winter){
  if(printHost)printHost.append(print,printNotice);
  else parent.append(print);
 }
 const completed=()=>winter&&data&&winterAttendanceComplete(data.students.filter(p=>!p.transfer).map(p=>p.key),data.records);
 const winterStudents=()=>data?.students.filter(p=>!p.transfer)||[];
 const hasChanges=()=>drafts.size>0;
 const editable=()=>data&&!data.vems&&(data.serverDate===data.paper.date||(principal||winter)&&data.paper.date<data.serverDate),sync=()=>{submit.disabled=saving||printing||!editable()||!hasChanges();submit.textContent=mock?'Save mock attendance':winter?(data?.students.some(p=>data.records[p.key]?.status)?'Save attendance changes':'Save attendance'):completed()?(principal?'Save attendance changes':'Save attendance changes · PIN'):principal?'Save attendance':'Save attendance · PIN';print.disabled=saving||printing||gatePending.size>0||drafts.size>0||!data;parent.dataset.portalDirty=String(drafts.size>0||gatePending.size>0);
 for(const {person,actions,status,message} of gateCards){
  const record=data.records[person.key],pending=gatePending.get(person.key),value=pending?.status||record?.status;
  status.textContent=value==='reported'?'Present':value==='not-reported'?'Absent':'Attendance not taken';
  status.dataset.status=value||'unconfirmed';
  message.textContent=pending?'Saving…':gateMessages.get(person.key)||'';
  for(const [mark,control] of actions){
   control.setAttribute('aria-pressed',String(value===mark));
   control.disabled=!!pending||!editable()||record?.status===mark;
  }
 }};
 async function load(){if(saving)return;const ticket=++loading;refresh.disabled=true;notice.textContent='Loading student list…';try{const result=await read(scope);if(!parent.isConnected||ticket!==loading)return;data=result;vemsNotice.textContent=data.vems?.note||'';submit.hidden=!!data.vems;if(actor.parentElement)actor.parentElement.hidden=!!data.vems;for(const [key,draft]of drafts){if(!data.students.some(p=>p.key===key&&!p.transfer)||(data.records[key]?.status||'unconfirmed')===draft.status)drafts.delete(key);else draft.expectedRevision=data.records[key]?.revision||0;}if(!winter)options(section,[['','All sections'],...[...new Set(data.students.map(p=>p.section))].sort().map(s=>[s,s])],section.value);notice.textContent=data.vems?'Present / Absent / Attendance not taken · Updates automatically.':editable()?(gate?'Tap Present or Absent to save that student’s attendance. Saved marks refresh automatically.':'Tick Present or Absent, then save.')+(drafts.size?' Your unsaved choices are kept; review them before saving.':''):'Attendance opens on '+boardDateLabel(data.paper.date)+'.';if(winter&&editable())notice.textContent=(mock?'Practice only. ':'')+'Search by name or roll, then tap Present to save that student immediately.';draw();}catch(e){if(parent.isConnected&&ticket===loading){notice.textContent=e.message;if(gate)notice.append(' ',button('Retry loading',()=>load()));}}finally{if(parent.isConnected&&ticket===loading)refresh.disabled=false;}}
 function gateContacts(person){
  const row=el('div',undefined,'contact-number-actions');
  if(person.contact?.guardian)row.append(el('span',person.contact.guardian));
  for(const number of contactNumbers(person.contact)){
   const phone=dialNumber(number.phone);
   if(!phone)continue;
   const call=el('a',number.label+' · '+number.phone,'button');
   call.href='tel:'+phone;
   row.append(call);
  }
  if(!row.querySelector('a'))row.append(el('small','No phone number saved'));
  return row;
 }
 function gateCard(person,withContacts=false){
  const card=el('article',undefined,'exam-attendance-row');
  card.dataset.examStudent=person.key;
  const record=data.records[person.key],identity=el('div'),name=el('a','↗ '+person.name,'exam-attendance-name');
  name.href='#student='+encodeURIComponent(person.key);
  if(onStudent)name.onclick=event=>{event.preventDefault();onStudent(person.key);};
  const status=el('span',transferLabel(person.transfer)||(record?.status==='reported'?'Present':record?.status==='not-reported'?'Absent':'Attendance not taken'),'exam-attendance-saved-status');
  status.dataset.status=record?.status||'unconfirmed';
  identity.append(name,el('small','Class '+person.classId+'-'+person.section+' · Roll '+person.roll),status);
  if(withContacts&&!person.transfer)identity.append(gateContacts(person));
  const message=el('small');message.setAttribute('aria-live','polite');identity.append(message);
  card.append(identity);
  if(person.transfer)return card;
  const choices=el('div',undefined,'exam-attendance-choices exam-gate-actions'),actions=new Map();
  for(const [value,text] of [['reported','✓ Present'],['not-reported','Absent']]){
   const control=button(text,()=>void markStudent(person.key,value));
   control.setAttribute('aria-label',person.name+' — '+(value==='reported'?'Present':'Absent'));
   choices.append(control);actions.set(value,control);
  }
  card.append(choices);gateCards.push({person,actions,status,message});
  return card;
 }
 function gateFollowup(){
  const followup=el('section',undefined,'exam-gate-followup');
  followup.append(el('h3','Call list · Class '+row.classId));
  if(data.serverDate<data.paper.date){followup.append(el('p','The call list opens on the exam date.'));return followup;}
  const columns=el('div',undefined,'exam-gate-call-columns');
  for(const [key,label] of [['not-reported','Absent'],['unconfirmed','Unmarked']]){
   const students=data.students.filter(person=>!person.transfer&&(data.records[person.key]?.status||'unconfirmed')===key);
   const group=el('section',undefined,'exam-gate-section');
   group.append(el('h4',label+' · '+students.length));
   if(!students.length)group.append(el('p','No students'));
   for(const person of students){
    const card=el('article',undefined,'exam-gate-call-card');
    card.append(el('strong',person.name),el('small','Section '+person.section+' · Roll '+person.roll),gateContacts(person));
    group.append(card);
   }
   columns.append(group);
  }
  followup.append(columns);
  return followup;
 }
 function drawGate(){
  const query=search.value.trim().toLowerCase();
  if(query){
   const results=el('section');
   results.append(el('h3','Search results'));
   const list=el('div',undefined,'exam-attendance-list');
   for(const person of data.students.filter(person=>(person.name+' '+person.roll).toLowerCase().includes(query)))list.append(gateCard(person,true));
   if(!list.children.length)list.append(el('p','No matching students.'));
   results.append(list);body.append(results);
  }
  const layout=el('div',undefined,'exam-gate-layout'),full=el('section',undefined,'exam-gate-roster');
  full.append(el('h3','Full class list · Class '+row.classId));
  for(const name of [...new Set(data.students.map(person=>person.section))].sort()){
   full.append(el('h4','Section '+name));
   const list=el('div',undefined,'exam-attendance-list');
   for(const person of data.students.filter(person=>person.section===name))list.append(gateCard(person));
   full.append(list);
  }
  gateCallList=gateFollowup();layout.append(full,gateCallList);body.append(layout);sync();
 }
 function refreshGateView(){
  const available=data.students.filter(person=>!person.transfer);
  const present=available.filter(person=>data.records[person.key]?.status==='reported').length;
  const absent=available.filter(person=>data.records[person.key]?.status==='not-reported').length;
  const transfers=data.students.length-available.length;
  gateTotals.textContent=present+' Present · '+absent+' Absent · '+(available.length-present-absent)+' Unmarked'+(transfers?' · '+transfers+' TC':'');
  const positions=[...gateCallList.querySelectorAll('.exam-gate-section')].map(group=>group.scrollTop);
  const next=gateFollowup();
  gateCallList.replaceWith(next);gateCallList=next;
  [...gateCallList.querySelectorAll('.exam-gate-section')].forEach((group,index)=>{group.scrollTop=positions[index]||0;});
  sync();
 }
 function drawWinter(){
  if(principal&&data.paper.date<data.serverDate){
   const label=el('label','Reason for past-day correction');
   label.append(reason);
   body.append(label);
  }
  const query=search.value.trim().toLowerCase();
  if(!query||!editable())return;
  const matches=winterStudents().filter(student=>(student.name+' '+student.roll).toLowerCase().includes(query));
  const list=el('div',undefined,'exam-attendance-list');
  if(!matches.length)list.append(el('p','No students match this search.'));
  for(const student of matches){
   const card=el('article',undefined,'exam-attendance-row'),identity=el('div');
   identity.append(el('strong',student.name),el('small','Class '+student.classId+'-'+student.section+' · Roll '+student.roll));
   const saved=data.records[student.key]?.status==='reported';
   const pending=gatePending.has(student.key);
   if(saved)identity.append(el('small','✓ Already marked present','exam-attendance-saved-status'));
   if(!saved&&gateMessages.has(student.key))identity.append(el('small',gateMessages.get(student.key)));
   card.append(identity);
   if(!saved){
    const mark=button(pending?'Saving…':'Present',()=>markStudent(student.key,'reported',student.name));
    mark.disabled=printing||gatePending.size>0;
    card.append(mark);
   }
   list.append(card);
  }
  body.append(list);
 }
 function draw(){gateCards.length=0;body.replaceChildren();if(!data)return;if(attendanceReport&&(winter||report.open))attendanceReport(reportBody,data);if(winter){drawWinter();sync();return;}const roster=data.students,summaryStudents=roster.filter(p=>!p.transfer),present=summaryStudents.filter(p=>data.records[p.key]?.status==='reported').length,absent=summaryStudents.filter(p=>data.records[p.key]?.status==='not-reported').length;gateTotals=el('p',present+' Present · '+absent+' Absent · '+(summaryStudents.length-present-absent)+' Unmarked'+(roster.length>summaryStudents.length?' · '+(roster.length-summaryStudents.length)+' TC':''),'exam-centre-totals');body.append(gateTotals);if(completed()&&!mock){const note=el('p',editable()?'Attendance is saved. Tick late arrivals and select Save attendance changes. For subject progress, use Remedial Class Manager.':'Recorded snacks attendance.','notice');const link=el('a','Go to Remedial Class Manager','button');link.href='#tab=remedial';body.append(note,link);}if(!gate&&!data.vems&&!editable()&&!completed())body.append(el('p','Present / Absent marking opens on '+boardDateLabel(data.paper.date)+'.','exam-attendance-date-lock'));if(principal&&data.paper.date<data.serverDate){const label=el('label',exam==='winter'?'Reason for past-day correction':'Reason for past-exam correction');label.append(reason);body.append(label);}if(gate){drawGate();return;}const list=el('div',undefined,'exam-attendance-list');
 let lastSection;
 for(const person of data.students.filter(p=>(winter||!section.value||p.section===section.value)&&(!search.value||(p.name+' '+p.roll).toLowerCase().includes(search.value.trim().toLowerCase())))){
  if(winter&&person.section!==lastSection){
   const heading=el('h4','Class '+row.classId+'-'+person.section,'exam-attendance-section-heading');
   list.append(heading);
   lastSection=person.section;
  }
  const card=el('article',undefined,'exam-attendance-row');card.dataset.examStudent=person.key;const identity=el('div'),profile=el('a','↗ '+person.name,'exam-attendance-name');profile.href='#student='+encodeURIComponent(person.key);profile.title='Open student profile and saved contact details';if(onStudent)profile.onclick=e=>{e.preventDefault();onStudent(person.key);};identity.append(profile,el('small','Class '+person.classId+'-'+person.section+' · Roll '+person.roll));const savedStatus=el('span',transferLabel(person.transfer)||(data.records[person.key]?.status==='reported'?'Present':data.records[person.key]?.status==='not-reported'?'Absent':'Attendance not taken'),'exam-attendance-saved-status');savedStatus.dataset.status=data.records[person.key]?.status||'unconfirmed';identity.append(savedStatus);const existingTile=renderStudentTile?.(person);if(existingTile){if(!person.transfer||!existingTile.querySelector('[data-student-transfer]'))(existingTile.querySelector('.student-card-copy')||existingTile).append(savedStatus);card.append(existingTile);}else card.append(identity);if(person.transfer){list.append(card);continue;}const choices=el('div',undefined,'exam-attendance-choices'),record=data.records[person.key];for(const [value,text]of (winter?[['reported','Present']]:[['reported','Present'],['not-reported','Absent']])){const label=el('label',text),tick=el('input');tick.type=winter?'checkbox':'radio';tick.name='exam-attendance-'+person.key;tick.value=value;tick.setAttribute('aria-label',person.name+' — '+text);tick.checked=(drafts.get(person.key)?.status||record?.status)===value;tick.disabled=saving||!editable()||winter&&record?.status==='reported';tick.onchange=()=>{const status=winter&&!tick.checked?'not-reported':value;if(status===record?.status||winter&&status==='not-reported'&&!['reported','not-reported'].includes(record?.status))drafts.delete(person.key);else drafts.set(person.key,{status,expectedRevision:record?.revision||0,requestId:'exam_'+crypto.randomUUID().replaceAll('-','')});sync();};label.prepend(tick);choices.append(label);}card.append(choices);list.append(card);
 }if(!list.children.length)list.append(el('p','No students in this selection.'));body.append(list);sync();}
 async function markStudent(studentKey,status,studentName){
  if(winter&&(printing||gatePending.size))return;
  if(!editable()||gatePending.has(studentKey)||data.records[studentKey]?.status===status)return;
  if(principal&&data.paper.date<data.serverDate&&reason.value.trim().length<10){
   notice.textContent='Explain the past-exam correction in at least 10 characters.';reason.focus();return;
  }
  const change={studentKey,status,expectedRevision:data.records[studentKey]?.revision||0,requestId:'exam_'+crypto.randomUUID().replaceAll('-','')};
  gatePending.set(studentKey,change);gateMessages.delete(studentKey);if(winter)draw();else sync();
  let redraw=false;
  try{
   const result=await save({...scope,...(gate?{gate:true}:{}),changes:[change],reason:reason.value.trim()});
   if(!parent.isConnected)return;
   if(result?.ok!==true)throw Error('Save not confirmed. Tap again to retry.');
   if(result.revision>=data.revision){data.records=result.records;data.revision=result.revision;data.serverDate=result.serverDate;}
   gateMessages.set(studentKey,data.records[studentKey]?.status===status?'Saved':'Updated by another observer.');
   if(winter&&data.records[studentKey]?.status==='reported'){
    notice.textContent='✓ Present saved for '+studentName+'.';
    search.value='';
    search.focus();
   }
   redraw=true;
  }catch(e){
   if(!parent.isConnected)return;
   gateMessages.set(studentKey,e.message);
   if(/another staff member updated/i.test(e.message)){
    try{
     const result=await read({...scope,attendanceOnly:true,revision:data.revision});
     if(result.records&&result.revision>=data.revision){data.records=result.records;data.revision=result.revision;data.serverDate=result.serverDate;}
     gateMessages.set(studentKey,'Another observer updated this student. Check the latest mark and tap again if needed.');
     redraw=true;
    }catch{}
   }
  }finally{
   gatePending.delete(studentKey);
   if(parent.isConnected){if(winter)draw();else if(redraw)refreshGateView();else sync();}
  }
 }
 async function update(){if(saving||!editable()||!hasChanges())return;if(!principal&&!winter&&!gate&&!actor.value){notice.textContent='Choose your name before saving.';actor.focus();return;}if(principal&&data.paper.date<data.serverDate&&reason.value.trim().length<10){notice.textContent='Explain the past-exam correction in at least 10 characters.';reason.focus();return;}saving=true;parent.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=true);notice.textContent='Saving attendance…';try{
  const students=winter?winterStudents():[];
  const present=students.filter(p=>(drafts.get(p.key)?.status||data.records[p.key]?.status)==='reported').length;
  const confirmation=winter?'Save Class '+row.classId+' attendance? '+present+' present after this save · '+(students.length-present)+' absent.':'';
  if(winter&&!window.confirm(confirmation))throw Error('Cancelled. Your choices are kept.');
  const pending=new Map(drafts);
  for(const student of students){
   const record=data.records[student.key];
   if(!pending.has(student.key)&&!['reported','not-reported'].includes(record?.status)){
    pending.set(student.key,{status:'not-reported',expectedRevision:record?.revision||0,requestId:'exam_'+crypto.randomUUID().replaceAll('-','')});
   }
  }
  const changes=[...pending].map(([studentKey,draft])=>({studentKey,...draft}));
  const credentials=principal||winter?{}:await askPIN(actor);
  if(!credentials)throw Error('Cancelled. Your choices are kept.');
  if(!parent.isConnected)return;
  const result=await save({...scope,changes,reason:reason.value.trim(),...credentials});
  if(!parent.isConnected)return;
  if(result?.ok!==true)throw Error('Save not confirmed. Refresh to check.');
  data.records=result.records;data.revision=result.revision;data.serverDate=result.serverDate;
  drafts.clear();
  notice.textContent=(mock?'Mock attendance saved · ':'Attendance saved · ')+changes.length+(changes.length===1?' student.':' students.');
 }catch(e){
  if(!parent.isConnected)return;
  notice.textContent=e.message;
 }finally{
  saving=false;
  if(parent.isConnected){actor.disabled=section.disabled=search.disabled=refresh.disabled=reason.disabled=false;draw();}
 }}
 let refreshTimer,checking=false;async function checkUpdates(){if(!parent.isConnected){clearTimeout(refreshTimer);document.removeEventListener('visibilitychange',visible);return;}try{if(!document.hidden&&!saving&&(gate||!drafts.size)&&data&&!checking){checking=true;const result=await read({...scope,attendanceOnly:true,revision:data.revision});if(parent.isConnected&&!saving&&(gate||!drafts.size)&&!result.unchanged&&result.records&&(!(gate||winter)||result.revision>=data.revision)){data.records=result.records;data.revision=result.revision;data.serverDate=result.serverDate;if(gate)for(const [key,draft] of drafts)if(data.records[key]?.status===draft.status)drafts.delete(key);if(result.vems){data.vems=result.vems;vemsNotice.textContent=data.vems.note;}if(gate)refreshGateView();else draw();}}}catch{if(parent.isConnected){notice.textContent='Live status could not refresh.';if(gate)notice.append(' ',button('Retry refresh',()=>load()));else notice.textContent+=winter?' Reload the page to try again.':' Use Refresh attendance.';};}finally{checking=false;clearTimeout(refreshTimer);if(parent.isConnected)refreshTimer=setTimeout(checkUpdates,8000);}}function visible(){if(!document.hidden)checkUpdates();}if(!mock){document.addEventListener('visibilitychange',visible);refreshTimer=setTimeout(checkUpdates,8000);}section.onchange=draw;search.oninput=draw;load();
}
