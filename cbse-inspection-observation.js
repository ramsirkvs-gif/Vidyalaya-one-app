import {el,options} from './cbse-ui.js';
import {pdfLibrary} from './cbse-task-report-pdf.js';
import {inspectionFormAdmin} from './cbse-inspection-form-admin.js';
import {inspectionChartAdmin} from './cbse-inspection-chart-admin.js';

const labelFor=(name,panel=[]) => (panel.find(member=>member.name===name)?.title||'Sh.')+' '+name;
const isObservationRosterEntry=(name,designation='')=>
 !/\bvacant\b/i.test(name)&&!/^(principal|vice[ -]principal|vp|nurse)$/i.test(designation.trim());
const button=(text,handler)=>{
 const node=el('button',text);
 node.type='button';
 node.onclick=handler;
 return node;
};

async function downloadReport(observer,periods,assignments,{date,dateLabel,school,headmaster,panel}){
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',orientation:'landscape',unit:'mm'});
 const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight();
 doc.setProperties({title:'Classroom Observation — '+observer});
 doc.setFillColor('#174c58').rect(0,0,width,43,'F');
 doc.setTextColor('#ffffff').setFont('helvetica','bold').setFontSize(12);
 doc.text(school,12,12);
 doc.setFontSize(19).text('Classroom Observation Schedule',12,23);
 doc.setFont('helvetica','normal').setFontSize(10).text('Annual Panel Inspection 2026–27  |  '+dateLabel,12,33);
 doc.setTextColor('#173646').setFont('helvetica','bold').setFontSize(12);
 doc.text('Observer: '+labelFor(observer,panel)+(observer===headmaster?', Headmaster':', Principal'),12,53);
 doc.autoTable({
  startY:59,margin:{left:12,right:12,top:15,bottom:15},
  head:[periods.map((time,index)=>'P'+(index+1)+'\n'+time)],
  body:[assignments.map(assignment=>assignment||'—')],
  headStyles:{fillColor:'#174c58'},bodyStyles:{fillColor:'#eef5f6'},
  styles:{fontSize:9,cellPadding:2.5,minCellHeight:24,overflow:'linebreak'},
  columnStyles:Object.fromEntries(periods.map((_,index)=>[index,{cellWidth:(width-24)/periods.length}])),
  rowPageBreak:'avoid'
 });
 const y=doc.lastAutoTable.finalY+12;
 if(y>height-20)doc.addPage();
 doc.setFont('helvetica','normal').setFontSize(10).text('Observer’s signature: __________________________',12,y>height-20?24:y);
 for(let i=1;i<=doc.getNumberOfPages();i++){
  doc.setPage(i).setFontSize(8).setTextColor('#405566');
  doc.text('For inspection use | '+i+' / '+doc.getNumberOfPages(),12,height-11);
 }
 doc.save('Classroom-Observation-'+date+'-'+observer.replaceAll(' ','-')+'.pdf');
}

async function downloadTeacherReport({teachers,rosterOrder,designations,periods,assignments,absent,scheduledLeave=[],date,dateLabel,school,panel},fullTimetable=false){
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',orientation:'landscape',unit:'mm'});
 const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight();
 const title=fullTimetable?'Day timetable and inspection assignments':'Classroom Observation · All Teachers';
 const leave=new Set(scheduledLeave);
 doc.setProperties({title});
 const rows=[];
 for(const i of rosterOrder){
  const [name,wing,slots]=teachers[i];
  const designation=designations[i]?.trim()||'';
  if(!isObservationRosterEntry(name,designation))continue;
  const isAbsent=absent.has(i)||leave.has(i);
  if(fullTimetable){
   const availability=leave.has(i)?'On leave':isAbsent?'Absent':'';
   const lessons=periods.map((_,period)=>{
    const lesson=slots[period]?.replaceAll('📍','Venue: ');
    const observer=isAbsent?'':assignments[i+'-'+period];
    return [lesson,observer&&'Observer: '+labelFor(observer,panel)].filter(Boolean).join('\n')||
     (isAbsent?'—':'Free in timetable');
   });
   rows.push([[String(rows.length+1)+'. '+name,designation,wing,availability].filter(Boolean).join('\n'),...lessons]);
   continue;
  }
  const visits=isAbsent?[]:periods.flatMap((time,period)=>{
   const observer=assignments[i+'-'+period];
   return observer?[[labelFor(observer,panel),'P'+(period+1)+' · '+time,slots[period].replaceAll('📍','Venue: ')]]:[];
  });
  const details=visits.length?[0,1,2].map(column=>visits.map(visit=>visit[column]).join('\n')):['—','—','—'];
  const remark=isAbsent?(leave.has(i)?'On leave · no observation':'Absent · no observation'):visits.length?'Assigned':'No observation assigned';
  rows.push([String(rows.length+1),name,[designation,wing].filter(Boolean).join(' · '),...details,remark]);
 }
 doc.autoTable({
  margin:{left:12,right:12,top:39,bottom:16},
  head:[fullTimetable?['Teacher',...periods.map((time,index)=>'P'+(index+1)+'\n'+time)]:
   ['No.','Teacher','Designation / wing','Observer','Period / time','Class / venue','Remark']],
  body:rows,headStyles:{fillColor:'#174c58'},alternateRowStyles:{fillColor:'#eef5f6'},
  styles:{fontSize:fullTimetable?8:9,cellPadding:fullTimetable?1.5:2.5,overflow:'linebreak'},
  columnStyles:fullTimetable?{0:{cellWidth:42}}:
   {0:{cellWidth:12},1:{cellWidth:49},2:{cellWidth:42},3:{cellWidth:36},4:{cellWidth:38},5:{cellWidth:59}},
  rowPageBreak:'avoid',
  willDrawPage(){
   doc.setFillColor('#174c58').rect(0,0,width,32,'F');
   doc.setTextColor('#ffffff').setFont('helvetica','bold').setFontSize(11);
   doc.text(school,12,10);
   doc.setFontSize(16).text(title,12,19);
   doc.setFont('helvetica','normal').setFontSize(9).text('Annual Panel Inspection 2026–27  |  '+dateLabel,12,27);
  }
 });
 for(let page=1;page<=doc.getNumberOfPages();page++){
  doc.setPage(page).setFont('helvetica','normal').setFontSize(8).setTextColor('#405566');
  const footer=fullTimetable?'Free periods are based on the timetable and recorded availability.':'For inspection use';
  doc.text(footer+' | '+page+' / '+doc.getNumberOfPages(),12,height-8);
 }
 doc.save((fullTimetable?'Timetable-and-Inspection-Assignments-':'Classroom-Observation-')+date+'-All-Teachers.pdf');
}

export function renderInspectionObservation(host,{data,save}){
 const {teachers,observers,periods,designations=[],employmentTypes,rosterOrder=[...teachers.keys()],scheduledLeave=[],dateLabel,title,panel=[]}=data;
 const observerLabel=name=>labelFor(name,panel);
 const virtualObservers=new Set(panel.filter(member=>member.mode==='Virtual').map(member=>member.name));
 const observerChoices=[['','Unassigned'],...observers.map(name=>[
  name,observerLabel(name)+(virtualObservers.has(name)?' · Online':'')
 ])];
 let revision=data.plan.revision,saving=false,dirty=false,published=data.published!==false,changingPublication=false;
 const pendingAvailability=new Map(),pendingMeetSaves=new Set();
 const assignments={...data.plan.assignments},absent=new Set(data.plan.absent||[]),onLeave=new Set(scheduledLeave);
 let savedAssignments={...assignments};
 const savedMeetLinks=new Map((data.meetAssignments||[]).map(({key,observer,url})=>[key,{observer,url}]));
 const form=el('form',undefined,'inspection-planner'),status=el('p');
 status.setAttribute('role','status');
 form.onsubmit=event=>event.preventDefault();

 const periodLabels=periods.map((time,i)=>'P'+(i+1)+' · '+time);
 const freePeriod=el('select'),freePeriodLabel=el('label','Find teachers free in a period');
 options(freePeriod,[['','All teachers · Full timetable'],...periodLabels.map((label,i)=>[String(i),label])],'');
 freePeriodLabel.append(freePeriod);
 const freeCount=el('p',undefined,'inspection-free-count');
 freeCount.setAttribute('aria-live','polite');
 freePeriod.onchange=()=>{refreshDutyView();scroll.scrollLeft=0;scroll.scrollTop=0;};
 const table=el('table',undefined,'inspection-assignment-grid'),head=table.createTHead().insertRow();
 for(const caption of ['Teacher',...periodLabels]){
  const title=el('th',caption);title.scope='col';head.append(title);
 }
 const body=table.createTBody(),scroll=el('div',undefined,'inspection-table-scroll');
 scroll.append(table);
 scroll.tabIndex=0;
 scroll.setAttribute('aria-label','Teacher timetable and observer assignments by period');
 const controls=[];
 for(const teacher of rosterOrder){
  const [name,wing,slots]=teachers[teacher];
  if(!isObservationRosterEntry(name,designations[teacher]))continue;
  const row=body.insertRow(),heading=el('th',name),availability=el('small');
  heading.scope='row';
  heading.append(el('small',[designations[teacher],wing].filter(Boolean).join(' · ')));
  if(employmentTypes)heading.append(el('small',employmentTypes[teacher]||'Employment type not recorded'));
  heading.append(availability);
  row.append(heading);
  const cells=[],openPeriods=[];
  for(const [period] of periods.entries()){
   const cell=row.insertCell(),lesson=slots[period];
   if(!lesson){
    const badge=el('span',undefined,'inspection-free-badge');
    cell.append(badge);
    openPeriods.push({period,badge});
    continue;
   }
   const key=teacher+'-'+period,select=el('select'),mode=el('small','Online');
   select.setAttribute('aria-label',name+' · Period '+(period+1)+' observer');
   options(select,observerChoices,assignments[key]||'');
   select.onchange=()=>assign(teacher,period,key,select.value);
   cell.append(el('span',lesson.replaceAll('📍','Room / note: ')),select,mode);
   cells.push({key,period,select,mode,cell});
  }
  controls.push({teacher,row,availability,cells,openPeriods});
 }

 const saveButton=button('Save assignments',savePlan);
 const clearAssignments=button('Clear all assignments',()=>{
  for(const key of Object.keys(assignments))delete assignments[key];
  change();
  status.textContent='All observers cleared. Select Save assignments to apply.';
 });
 const tableActions=el('div',undefined,'inspection-table-actions');
 tableActions.append(saveButton);
 if(panel.length)tableActions.append(clearAssignments);
 tableActions.append(status);
 const assignmentLayout=el('div',undefined,'inspection-assignment-layout');
 const assignmentGrid=el('div',undefined,'inspection-assignment-grid-area');
 assignmentGrid.append(scroll,tableActions);
 const loadSidebar=el('aside',undefined,'inspection-observer-load'),loadList=el('dl');
 loadSidebar.setAttribute('aria-label','Observer assignment totals');
 const loadCounts=new Map();
 for(const observer of observers){
  const count=el('dd','0'),entry=el('div');
  entry.append(el('dt',observerLabel(observer)),count);
  loadCounts.set(observer,count);
  loadList.append(entry);
 }
 loadSidebar.append(el('h5','Observer load'),loadList);
 assignmentLayout.append(assignmentGrid,loadSidebar);
 const reports=el('div',undefined,'inspection-report-actions');
 const printButtons=observers.map(observer=>button('A4 PDF · '+observerLabel(observer),async()=>{
  const report=periods.map((_,period)=>{
   const i=teachers.findIndex((_,index)=>!absent.has(index)&&assignments[index+'-'+period]===observer);
   if(i<0)return '';
   const [name,wing,slots]=teachers[i];
   return [name,designations[i],wing,slots[period].replaceAll('📍','Room / note: ')].filter(Boolean).join('\n');
  });
  if(!report.some(Boolean)){status.textContent='Assign a classroom to '+observerLabel(observer)+' before downloading.';return;}
  try{await downloadReport(observer,periods,report,data);}
  catch(error){if(host.isConnected)status.textContent=error.message;}
 }));
 const allTeachersPDF=button('A4 PDF · All teachers',async()=>{
  try{await downloadTeacherReport({...data,rosterOrder,designations,assignments,absent,scheduledLeave:[...onLeave]});}
  catch(error){if(host.isConnected)status.textContent=error.message;}
 });
 const fullTimetablePDF=button('Download full timetable and assignments PDF',async()=>{
  try{await downloadTeacherReport({...data,rosterOrder,designations,assignments,absent,scheduledLeave:[...onLeave]},true);}
  catch(error){if(host.isConnected)status.textContent=error.message;}
 });
 printButtons.unshift(allTeachersPDF);
 reports.append(...printButtons);

 const attendance=el('details',undefined,'inspection-teacher-availability');
 attendance.append(el('summary','Teacher availability · mark leave or absence'),
  el('p','Availability saves automatically. On leave and Absent clear that teacher’s observation.'));
 const search=el('input');search.type='search';search.placeholder='Find a teacher';search.setAttribute('aria-label','Find a teacher');
 const roster=el('div',undefined,'inspection-availability-list');
 const checks=[];
 for(const i of rosterOrder){
  const [name,wing]=teachers[i];
  if(!isObservationRosterEntry(name,designations[i]))continue;
  const row=el('label'),availability=el('select');
  availability.setAttribute('aria-label','Availability: '+name);
  options(availability,[['available','Available'],['leave','On leave'],['absent','Absent']],'available');
  row.append(el('span',[name,designations[i],wing].filter(Boolean).join(' · ')),availability);
  availability.onchange=()=>{
   pendingAvailability.set(i,availability.value);
   if(availability.value!=='available'||absent.has(i)){
    for(const period of periods.keys())delete assignments[i+'-'+period];
   }
   if(availability.value==='available')absent.delete(i);
   else absent.add(i);
   if(availability.value==='leave')onLeave.add(i);
   else onLeave.delete(i);
   form.dataset.portalDirty='true';
   void saveAvailability();
  };
  roster.append(row);
  checks.push({i,row,name,availability});
 }
 search.oninput=()=>{
  const query=search.value.trim().toLowerCase();
  for(const {row,name} of checks)row.hidden=!name.toLowerCase().includes(query);
 };
 const availabilitySave=button('Save availability',saveAvailability),availabilityStatus=el('p');
 availabilityStatus.setAttribute('role','status');
 const availabilityActions=el('div',undefined,'inspection-table-actions inspection-availability-actions');
 availabilityActions.append(availabilitySave,availabilityStatus);
 attendance.append(search,roster,availabilityActions);
 const findLeave=button('Mark teacher leave or absence',()=>{
  attendance.open=true;
  search.focus();
 });

 form.append(el('h3',title),el('p',dateLabel+' · Annual Panel Inspection'));
 const publication=el('section',undefined,'inspection-publication-controls'),publicationStatus=el('p');
 publicationStatus.setAttribute('role','status');
 const publish=button('Publish',()=>setPublication(true)),pause=button('Stop Publishing',()=>setPublication(false));
 publication.append(publish,pause,publicationStatus);
 if(panel.length)form.append(publication);

 async function setPublication(next){
  if(changingPublication||saving||next&&(dirty||pendingAvailability.size||pendingMeetSaves.size))return;
  changingPublication=true;refresh();
  try{
   const result=await save({operation:'set-publication',published:next});
   published=result.published;
  }catch(error){
   changingPublication=false;refresh();
   publicationStatus.textContent=error.message;return;
  }
  changingPublication=false;refresh();
 }
 const assignmentSection=el('section',undefined,'inspection-assignment-section');
 assignmentSection.setAttribute('aria-label','Assign classroom observers');
 assignmentSection.append(el('h4','Day timetable and inspection assignments'),
  el('p','Find the teacher and choose an observer in the period cell, then select Save assignments.'),
  ...(virtualObservers.size?[el('p','After saving an online assignment, open Add Google Meet link in that period cell.')]:[]),
  findLeave,fullTimetablePDF,freePeriodLabel,freeCount,assignmentLayout);
 form.append(assignmentSection,reports,attendance);
 if(panel.length){
  const sharing=el('section',undefined,'inspection-table-actions'),message=el('p');
  message.setAttribute('role','status');
  const link=el('input');link.readOnly=true;link.hidden=true;link.setAttribute('aria-label','Shared inspection link');
  const copy=button('Copy link',async()=>{
   try{await navigator.clipboard.writeText(link.value);message.textContent='Inspection link copied.';}
   catch{link.focus();link.select();message.textContent='The link is selected. Copy it to share.';}
  });
  copy.hidden=true;
  const create=button('Create or replace inspection link',()=>changeShare('share'));
  const revoke=button('Revoke inspection link',()=>changeShare('revoke-share'));
  async function changeShare(operation){
   create.disabled=revoke.disabled=true;
   try{
    const result=await save({operation});
    if(operation==='share'){
     link.value=new URL('cbse-inspection-kv1.html#'+result.shareToken,location.href).href;
     link.hidden=copy.hidden=false;
     message.textContent='Anyone with this link can open the inspection chart and save observation comments. Revoke it when inspections are complete. It expires in seven days.';
    }else{
     link.value='';link.hidden=copy.hidden=true;message.textContent='Inspection link revoked.';
    }
   }catch(error){message.textContent=error.message;}
   finally{create.disabled=revoke.disabled=false;}
  }
  sharing.append(create,revoke,link,copy,message);form.append(sharing,inspectionChartAdmin(panel,save),inspectionFormAdmin(panel,save));
 }
 host.append(form);

 function assign(teacher,period,key,observer){
  if(saving||absent.has(teacher)){refresh();return;}
  if(observer){
   const entries=Object.entries(assignments);
   const duplicate=entries.find(([other])=>other!==key&&other.startsWith(teacher+'-'));
   const clash=entries.find(([other,name])=>other!==key&&name===observer&&
    other.endsWith('-'+period)&&!absent.has(Number(other.split('-')[0])));
   if(clash||duplicate){
    const message=clash
     ? observerLabel(observer)+' is already booked to observe '+teachers[Number(clash[0].split('-')[0])][0]+' in Period '+(period+1)+' ('+periods[period]+'). Choose another observer.'
     : teachers[teacher][0]+' already has an observation in Period '+(Number(duplicate[0].split('-')[1])+1)+'. Clear that assignment first to move it.';
    refresh();
    status.textContent=message;
    window.alert(message);
    return;
   }
   assignments[key]=observer;
  }else delete assignments[key];
  change();
 }
 function updateSavedAssignments(plan){
  savedAssignments={...plan.assignments};
  for(const [key,link] of savedMeetLinks){
   if(savedAssignments[key]!==link.observer||plan.absent?.includes(Number(key.split('-')[0])))savedMeetLinks.delete(key);
  }
 }
 function showMeetEditor(control,observer){
  const {key,period,cell}=control;
  if((control.meetEditor?.observer||'')===observer)return;
  control.meetEditor?.box.remove();
  control.meetEditor=null;
  if(!observer)return;
  const box=el('details',undefined,'inspection-cell-meet'),summary=el('summary'),label=el('label','Google Meet link or code');
  const input=el('input'),message=el('small');
  input.inputMode='url';
  input.value=savedMeetLinks.get(key)?.url||'';
  input.setAttribute('aria-label','Google Meet link for '+teachers[Number(key.split('-')[0])][0]+' · Period '+(period+1));
  label.append(input);
  summary.textContent=input.value?'Edit Google Meet link':'Add Google Meet link';
  message.setAttribute('role','status');
  message.textContent=input.value?'Saved':'';
  input.oninput=()=>{message.textContent=input.value.trim()===savedMeetLinks.get(key)?.url?'Saved':'';};
  const controlSave=button('Save Meet link',async()=>{
   if(saving||pendingMeetSaves.has(key))return;
   const meetURL=input.value.trim();
   pendingMeetSaves.add(key);
   input.disabled=controlSave.disabled=true;
   controlSave.textContent='Saving Meet link…';
   message.textContent='Saving Google Meet link…';
   refresh();
   try{
    const result=await save({operation:'save-meet',slotKey:key,observer,meetURL,previousMeetURL:savedMeetLinks.get(key)?.url||''});
    savedMeetLinks.set(key,{observer,url:result.url});
    input.value=result.url;
    summary.textContent=result.url?'Edit Google Meet link':'Add Google Meet link';
    message.textContent=result.url?'Saved':'Removed';
   }catch(error){message.textContent=error.message;}
   finally{
    pendingMeetSaves.delete(key);
    input.disabled=controlSave.disabled=false;
    controlSave.textContent='Save Meet link';refresh();
   }
  });
  box.append(summary,label,controlSave,message);cell.append(box);
  control.meetEditor={observer,box};
 }
 function refreshDutyView(){
  const period=freePeriod.value===''?null:Number(freePeriod.value);
  table.classList.toggle('inspection-single-period',period!==null);
  for(const column of periods.keys())head.cells[column+1].hidden=period!==null&&column!==period;
  let visible=0;
  for(const {teacher,row,openPeriods} of controls){
   const unavailable=absent.has(teacher)||onLeave.has(teacher);
   row.hidden=period!==null&&(unavailable||!openPeriods.some(slot=>slot.period===period&&!assignments[teacher+'-'+period]));
   if(!row.hidden)visible++;
   for(const column of periods.keys())row.cells[column+1].hidden=period!==null&&column!==period;
   for(const slot of openPeriods){
    const observer=assignments[teacher+'-'+slot.period];
    slot.badge.textContent=unavailable?'—':observer?observerLabel(observer):'Free in timetable';
    slot.badge.classList.toggle('is-free',!unavailable&&!observer);
   }
  }
  freeCount.textContent=period===null
   ?'Free periods are based on the timetable and recorded availability. Check other duties before assigning exam duty.'
   :visible+' '+(visible===1?'teacher':'teachers')+' free in the timetable for '+periodLabels[period]+'.';
 }
 function refresh(){
  refreshDutyView();
  const bookings=periods.map(()=>new Map());
  const totals=new Map(observers.map(observer=>[observer,0]));
  for(const [key,observer] of Object.entries(assignments)){
   const [teacher,period]=key.split('-').map(Number);
   if(absent.has(teacher)||!bookings[period])continue;
   bookings[period].set(observer,key);
   if(totals.has(observer))totals.set(observer,totals.get(observer)+1);
  }
  for(const [observer,count] of loadCounts)count.textContent=totals.get(observer);
  for(const {teacher,availability,cells} of controls){
   const unavailable=absent.has(teacher);
   availability.textContent=unavailable?(onLeave.has(teacher)?'On leave':'Absent'):'';
   for(const cellControl of cells){
    const {key,period,select,mode}=cellControl;
    for(const [index,[name,label]] of observerChoices.entries()){
     const booking=bookings[period].get(name);
     const text=booking&&booking!==key?'Booked · '+label:label;
     if(select.options[index].text!==text)select.options[index].text=text;
    }
    const observer=assignments[key]||'';
    select.value=observer;
    cellControl.cell.classList.toggle('inspection-assigned-period',!!observer&&!unavailable);
    select.disabled=saving||unavailable||pendingMeetSaves.has(key);
    mode.hidden=!virtualObservers.has(observer);
    showMeetEditor(cellControl,!unavailable&&savedAssignments[key]===observer&&virtualObservers.has(observer)?observer:'');
    mode.textContent=!mode.hidden&&savedAssignments[key]!==observer?'Online · save assignment to add Meet link':'Online';
   }
  }
  for(const {i,availability} of checks){
   availability.disabled=saving||pendingMeetSaves.size>0;
   availability.value=absent.has(i)?(onLeave.has(i)?'leave':'absent'):'available';
  }
  publish.disabled=published||changingPublication||saving||dirty||pendingAvailability.size>0||pendingMeetSaves.size>0;
  pause.disabled=!published||changingPublication||saving;
  publicationStatus.textContent=changingPublication?'Updating publication status…':published?
   'Published · Observers can view the shared schedule.':
   dirty||pendingAvailability.size?'Under updation · Save your changes before publishing.':'Under updation · The shared link shows an update notice.';
  const assignmentsSaved=!dirty&&!saving&&!pendingAvailability.size;
  saveButton.textContent=assignmentsSaved?'✓ Assignments saved':saving?'Saving changes…':'Save assignments';
  saveButton.classList.toggle('inspection-assignments-saved',assignmentsSaved);
  saveButton.disabled=!dirty||saving||pendingAvailability.size>0||pendingMeetSaves.size>0;
  clearAssignments.disabled=saving||pendingAvailability.size>0||pendingMeetSaves.size>0||!Object.keys(assignments).length;
  availabilitySave.disabled=!pendingAvailability.size||saving||pendingMeetSaves.size>0;
  for(const print of printButtons)print.disabled=dirty||saving||pendingAvailability.size>0;
 fullTimetablePDF.disabled=allTeachersPDF.disabled;
  status.textContent=saving?'Saving changes…':dirty?'Unsaved assignments':'All assignments saved';
  availabilityStatus.textContent=saving?'Saving changes…':pendingAvailability.size?'Availability not saved':'Availability saved';
 }
 function change(){
  form.dataset.portalDirty='true';dirty=true;
  refresh();
 }
 const planRequests=new Map();
 function savePlanRequest(values){
  const key=JSON.stringify(values);
  if(!planRequests.has(key))planRequests.set(key,crypto.randomUUID());
  return save({...values,requestId:planRequests.get(key)});
 }
 async function saveAvailability(){
  if(saving||!pendingAvailability.size)return;
  saving=true;form.setAttribute('inert','');refresh();
  let failure='';
  try{
   const result=await savePlanRequest({operation:'save-availability',expectedRevision:revision,changes:Object.fromEntries(pendingAvailability)});
   revision=result.plan.revision;
   planRequests.clear();
   updateSavedAssignments(result.plan);
   absent.clear();
   for(const index of result.plan.absent||[])absent.add(index);
   onLeave.clear();
   for(const index of result.scheduledLeave||[])onLeave.add(index);
   pendingAvailability.clear();
   form.dataset.portalDirty=String(dirty);
  }catch(error){failure=error.message;}
  finally{
   saving=false;form.removeAttribute('inert');refresh();
   if(failure)availabilityStatus.textContent='Availability not saved. '+failure;
  }
 }
 async function savePlan(){
  if(saving||!dirty||pendingAvailability.size)return;
  saving=true;form.setAttribute('inert','');refresh();
  let failure='';
  try{
   const result=await savePlanRequest({operation:'save',expectedRevision:revision,assignments});
   revision=result.plan.revision;
   planRequests.clear();
   updateSavedAssignments(result.plan);
   form.dataset.portalDirty='false';dirty=false;
  }catch(error){failure=error.message;}
  finally{
   saving=false;form.removeAttribute('inert');refresh();
   if(failure)status.textContent=availabilityStatus.textContent=failure;
  }
 }
 refresh();
}
