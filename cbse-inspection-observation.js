import {el,options} from './cbse-ui.js';
import {pdfLibrary} from './cbse-task-report-pdf.js';

const observerLabel=name=>'Sh. '+name;
const dateLabel='Wednesday, 16 December 2026';
const button=(text,handler)=>{
 const node=el('button',text);
 node.type='button';
 node.onclick=handler;
 return node;
};

async function downloadReport(observer,rows){
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',unit:'mm'});
 doc.setProperties({title:'Classroom Observation — '+observer});
 doc.setFillColor('#174c58').rect(0,0,210,43,'F');
 doc.setTextColor('#ffffff').setFont('helvetica','bold').setFontSize(12);
 doc.text('PM SHRI Kendriya Vidyalaya No. 1, Itanagar',12,12);
 doc.setFontSize(19).text('Classroom Observation Schedule',12,23);
 doc.setFont('helvetica','normal').setFontSize(10).text('Annual Panel Inspection 2026–27  |  '+dateLabel,12,33);
 doc.setTextColor('#173646').setFont('helvetica','bold').setFontSize(12);
 doc.text('Observer: '+observerLabel(observer)+', Principal',12,53);
 doc.autoTable({
  startY:59,margin:{left:12,right:12,top:15,bottom:15},
  head:[['Period / time','Teacher / wing','Class / subject','Observation notes']],
  body:rows,headStyles:{fillColor:'#174c58'},styles:{fontSize:10,cellPadding:3,minCellHeight:12},
  alternateRowStyles:{fillColor:'#eef5f6'},columnStyles:{0:{cellWidth:30},1:{cellWidth:46},2:{cellWidth:47}},
  rowPageBreak:'avoid'
 });
 const y=doc.lastAutoTable.finalY+12;
 if(y>269)doc.addPage();
 doc.setFont('helvetica','normal').setFontSize(10).text('Observer’s signature: __________________________',12,y>269?24:y);
 for(let i=1;i<=doc.getNumberOfPages();i++){
  doc.setPage(i).setFontSize(8).setTextColor('#405566');
  doc.text('For inspection use | '+i+' / '+doc.getNumberOfPages(),12,286);
 }
 doc.save('Classroom-Observation-2026-12-16-'+observer.replaceAll(' ','-')+'.pdf');
}

export function renderInspectionObservation(host,{data,save}){
 const {teachers,observers,periods,designations=[]}=data;
 let revision=data.plan.revision,saving=false;
 const assignments={...data.plan.assignments},absent=new Set(data.plan.absent||[]);
 const form=el('form',undefined,'inspection-planner');
 const toolbar=el('div',undefined,'inspection-toolbar'),reports=el('div',undefined,'inspection-report-actions'),status=el('p');
 status.setAttribute('role','status');
 const search=el('input');search.type='search';search.placeholder='Find a teacher';search.setAttribute('aria-label','Find a teacher');
 const saveButton=button('Save private plan',savePlan);
 const tableSave=button('Save assignments',savePlan),tableSaveStatus=el('span','All changes saved');
 tableSaveStatus.setAttribute('role','status');
 const tableActions=el('div',undefined,'inspection-table-actions');
 tableActions.append(tableSave,tableSaveStatus);
 const targets=el('fieldset',undefined,'inspection-targets');
 targets.append(el('legend','Select a target teacher for an observer'));
 function targetField(text){
  const label=el('label',text),select=el('select');
  label.append(select);
  targets.append(label);
  return select;
 }
 const observerPick=targetField('Observer Principal'),teacherPick=targetField('Target teacher'),periodPick=targetField('Observation period');
 options(observerPick,[['','Choose observer'],...observers.map(name=>[name,observerLabel(name)])]);
 const addTarget=button('Assign observation',()=>{
  if(addTarget.disabled)return;
  const teacher=Number(teacherPick.value),period=Number(periodPick.value);
  const select=rowControls[teacher].selects.get(period);
  select.value=observerPick.value;
  select.onchange();
 });
 targets.append(addTarget);
 observerPick.onchange=teacherPick.onchange=periodPick.onchange=refreshTargetPicker;
 const table=el('table'),head=table.createTHead().insertRow();
 for(const caption of ['No.','Teacher','Absent',...periods.map((time,i)=>'P'+(i+1)+' · '+time)])head.append(el('th',caption));
 const rows=table.createTBody(),scroll=el('div',undefined,'inspection-table-scroll');
 scroll.append(table);
 const printButtons=observers.map(observer=>button('A4 PDF · '+observerLabel(observer),async()=>{
  try{
   const report=periods.flatMap((time,period)=>teachers.flatMap(([name,wing,slots],i)=>
    !absent.has(i)&&assignments[i+'-'+period]===observer?[[String(period+1)+'\n'+time,[name,designations[i],wing].filter(Boolean).join('\n'),slots[period].replaceAll('📍','Room / note: '),'']]:[]));
   if(!report.length){status.textContent='Assign at least one classroom to '+observer+' before downloading.';return;}
   await downloadReport(observer,report);
  }catch(error){if(host.isConnected)status.textContent=error.message;}
 }));
 reports.append(...printButtons);
 toolbar.append(search,saveButton);
 form.append(el('h3','Classroom Observation'),el('p',dateLabel+' · Annual Panel Inspection'),targets,toolbar,status,reports,scroll,tableActions);
 form.onsubmit=event=>event.preventDefault();
 host.append(form);
 const rowControls=teachers.map(([name,wing,slots],i)=>{
  const row=rows.insertRow();
  row.insertCell().textContent=String(i+1);
  const teacher=row.insertCell();
  teacher.append(el('strong',name),el('small',[designations[i],wing].filter(Boolean).join(' · ')));
  const check=el('input');check.type='checkbox';check.checked=absent.has(i);check.setAttribute('aria-label','Absent: '+name);
  row.insertCell().append(check);
  const selects=new Map();
  for(const [period,lesson] of slots.entries()){
   const cell=row.insertCell();
   if(!lesson){cell.textContent='—';continue;}
   const key=i+'-'+period,select=el('select');
   options(select,[['','Unassigned'],...observers.map(observer=>[observer,observerLabel(observer)])],assignments[key]||'');
   select.setAttribute('aria-label',name+' · Period '+(period+1)+' observer');
   select.onchange=()=>{
    if(select.value&&hasConflict(i,period,select.value)){
     const message=observerLabel(select.value)+' already has an observation in Period '+(period+1)+' ('+periods[period]+'). Choose a different observer or period.';
     select.value=assignments[key]||'';
     status.textContent=message;
     window.alert(message);
     return;
    }
    if(select.value)assignments[key]=select.value;
    else delete assignments[key];
    markDirty();
   };
   cell.append(el('span',lesson),select);
   selects.set(period,select);
  }
  check.onchange=()=>{
   if(check.checked)absent.add(i);
   else{
    absent.delete(i);
    for(let period=0;period<periods.length;period++){
     const key=i+'-'+period;
     if(assignments[key]&&hasConflict(i,period,assignments[key])){
      delete assignments[key];
      selects.get(period).value='';
     }
    }
   }
   markDirty();
  };
  return {row,check,selects,name};
 });
 function hasConflict(teacher,period,observer){
  return teachers.some((_,i)=>i!==teacher&&!absent.has(i)&&assignments[i+'-'+period]===observer);
 }
 function refreshTargetPicker(){
  const observer=observerPick.value;
  const teacherRows=teachers.flatMap(([name,wing,slots],i)=>
   !absent.has(i)&&slots.some(Boolean)?[[String(i),[String(i+1)+'. '+name,designations[i],wing].filter(Boolean).join(' · ')]]:[]);
  options(teacherPick,[['','Choose teacher'],...teacherRows],teacherPick.value);
  const index=teacherPick.value;
  const available=observer&&index!==''?teachers[Number(index)][2].flatMap((lesson,period)=>
   lesson&&!assignments[index+'-'+period]?
    [[String(period),'P'+(period+1)+' · '+periods[period]+' · '+lesson]]:[]):[];
  options(periodPick,[['',observer&&index!==''&&!available.length?'No unassigned period available':'Choose period'],...available],periodPick.value);
  teacherPick.disabled=!observer||saving;
  periodPick.disabled=!available.length||saving;
  addTarget.disabled=saving||!observer||index===''||periodPick.value==='';
 }
 function refresh(){
  const dirty=form.dataset.portalDirty==='true';
  saveButton.disabled=tableSave.disabled=!dirty||saving;
  tableSaveStatus.textContent=saving?'Saving assignments…':dirty?'Unsaved assignments':'All changes saved';
  printButtons.forEach(button=>button.disabled=dirty||saving);
  refreshTargetPicker();
  for(const [i,{row,check,selects}] of rowControls.entries()){
   row.classList.toggle('inspection-absent',absent.has(i));
   check.disabled=saving;
   for(const select of selects.values())select.disabled=saving||absent.has(i);
  }
 }
 function markDirty(){
  form.dataset.portalDirty='true';
  status.textContent='Save the private plan before downloading the observer PDFs.';
  refresh();
 }
 async function savePlan(){
  if(saving||form.dataset.portalDirty!=='true')return;
  saving=true;
  form.setAttribute('inert','');
  status.textContent='Saving private plan…';
  refresh();
  try{
   const result=await save({operation:'save',expectedRevision:revision,assignments,absent:[...absent].sort((a,b)=>a-b)});
   revision=result.plan.revision;
   form.dataset.portalDirty='false';
   status.textContent='Private plan saved.';
  }catch(error){status.textContent=error.message;}
  finally{saving=false;form.removeAttribute('inert');refresh();if(form.dataset.portalDirty==='true')tableSaveStatus.textContent=status.textContent;}
 }
 search.oninput=()=>{
  const query=search.value.trim().toLowerCase();
  for(const {row,name} of rowControls)row.hidden=!name.toLowerCase().includes(query);
 };
 refresh();
}
