import {el,options,head,cell} from './cbse-ui.js';
import {PPC_TITLE,PPC_LINK,PPC_TARGET,PPC_DAYS,PPC_STATUS} from './cbse-ppc-2027.js';

const dateLabel=day=>new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(day));
const dateTime=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const percent=(count,enrolled)=>enrolled?new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:1}).format(count/enrolled):'—';
const input=(type,label)=>{
 const node=el('input');node.type=type;node.setAttribute('aria-label',label);return node;
};
const pinInput=()=>{
 const pin=input('password','Personal three-digit PIN');
 Object.assign(pin,{required:true,inputMode:'numeric',pattern:'[0-9]{3}',maxLength:3,autocomplete:'off'});
 return pin;
};
const labelled=(text,node)=>{const label=el('label',text);label.append(node);return label;};

export async function openPpcTracker(host,{principal,request,button,message,withStaffViewing,loadExcel,downloadWorkbook,back}){
 const link=el('a','Open PPC registration and quiz','button');
 Object.assign(link,{href:PPC_LINK,target:'_blank',rel:'noopener noreferrer'});
 link.classList.add('ppc-registration-link');
 const campaignImage=el('img');
 Object.assign(campaignImage,{src:'ppc-2027-share.png',alt:'',width:60,height:60});
 link.prepend(campaignImage);
 const banner=el('section',undefined,'ppc-banner');
 const intro=el('div'),teacherSummary=el('p');
 teacherSummary.setAttribute('role','status');
 intro.append(el('h2',PPC_TITLE),el('p','VI–XII · 28 Dec–5 Jan · 100% registration target on 4 Jan'),teacherSummary);
 banner.append(intro,link);
 const content=el('div',undefined,'ppc-content');
 host.replaceChildren(button('← Back to tasks',back),banner,content);
 const send=(operation,values={},identity={})=>request(principal?
  {action:'task-principal',operation,...values}:
  {action:'pin-submit',operation:'task-manager',taskOperation:operation,...values,...identity},principal);
 const readBoard=()=>principal?send('ppc-read'):request({action:'task-read',operation:'ppc-board'});
 let classFilter='',activePanel='teachers';
 const classDrafts=new Map();
 const callNumbers=new Map();
 let board;
 draw(await readBoard());

 function showStudentReminder(staffId){
  const assigned=board.sections.filter(section=>section.classTeachers?.some(person=>person.id===staffId));
  if(!assigned.length)return;
  const dialog=el('dialog'),form=el('form');
  const choice=el('select');
  options(choice,assigned.map(section=>[section.className,'Class '+section.className]),assigned[0].className);
  const ok=el('button','OK');
  form.append(el('h3','Update your class’s student registrations'),
   el('p','Choose your section to view its figures and enter any new student registrations.'),labelled('Your section',choice),ok);
  form.onsubmit=event=>{
   event.preventDefault();
   classFilter=choice.value;
   activePanel='students';
   dialog.close();
   draw(board);
   document.getElementById('ppc-students-panel')?.scrollIntoView({block:'start'});
  };
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.append(form);
  content.append(dialog);
  dialog.showModal();
 }

 function draw(data){
  const previousScroll=content.querySelector('.ppc-student-scroll');
  const previousTop=previousScroll?.scrollTop||0,previousLeft=previousScroll?.scrollLeft||0;
  board=data;
  const totalTeachers=data.teachers.length;
  const teachersRegistered=data.teachers.filter(teacher=>teacher.registration==='yes').length;
  const teacherHeadline=teachersRegistered+' of '+totalTeachers+' staff registered · '+percent(teachersRegistered,totalTeachers);
  const status=el('p',data.published?'Published':'Awaiting publication');
  content.replaceChildren(status);
  if(principal){
   const report=el('div');
   report.setAttribute('aria-live','polite');
   const check=button('Check staff PIN links',async()=>{
    check.disabled=true;
    report.textContent='Checking staff PIN links…';
    try{
     const {issues}=await send('ppc-pin-check');
     report.replaceChildren();
     if(!issues.length)report.textContent='All staff PPC rows have a linked, enabled PIN with no detected conflict.';
     else{
      const list=el('ul');
      for(const issue of issues)list.append(el('li',issue.name+' · '+issue.status));
      report.append(list);
     }
    }catch(error){report.textContent=error.message;}
    finally{check.disabled=false;}
   });
   content.append(check,report);
   if(data.januaryReconciliation){
    const {applied=[],review=[]}=data.januaryReconciliation;
    content.append(el('p','1 January Drive comparison · '+applied.length+' sections updated.'+
     (review.length?' Review required for '+review.join(', ')+'.':'')));
   }else{
    const reconcile=button('Apply 5 higher Drive sheet totals',async()=>{
     if(!window.confirm('Apply missing registrations for VI C, VIII B, IX C, XI E and XII D? This adds up to 46 registrations. Sections with changed figures will be skipped.'))return;
     reconcile.disabled=true;
     try{
      draw(await send('ppc-reconcile-january'));
      message('Drive sheet comparison applied. Check the section results.');
     }catch(error){message(error.message,true);}
     finally{reconcile.disabled=false;}
    });
    content.append(reconcile);
   }
   if(data.decemberSnapshot){
    const {skippedTeachers,skippedSections}=data.decemberSnapshot;
    content.append(el('p','31 December PPC figures imported.'+
     (skippedTeachers?.length?' Teacher registration to review · '+skippedTeachers.join(', ')+'.':'')+
     (skippedSections?.length?' Section figures to review · '+skippedSections.join(', ')+'.':'')));
   }else{
    const apply=button('Import 31 December PPC figures',async()=>{
     if(!window.confirm('Import the supplied PPC registrations and class figures through 31 December?'))return;
     apply.disabled=true;
     try{
      const result=await send('ppc-import-december-snapshot');
      draw(result);message('PPC figures imported.');
     }finally{apply.disabled=false;}
    });
    content.append(apply);
   }
  }
  if(principal&&!data.published)content.append(button('Publish urgent PPC task',async()=>{
   draw(await send('ppc-publish'));message('The urgent PPC task is published.');
  }));
  const staffPanel=el('section',undefined,'task-card');
  const studentPanel=el('section',undefined,'task-card');
  const shortcuts=el('div',undefined,'ppc-section-strips');
  shortcuts.setAttribute('role','group');
  shortcuts.setAttribute('aria-label','PPC tracker sections');
  const panels=[
   ['teachers','Teacher registration',staffPanel],
   ['students','Student registration by class',studentPanel]
  ].map(([key,label,panel])=>{
   panel.id='ppc-'+key+'-panel';
   const choice=el('button',label);
   choice.type='button';
   choice.setAttribute('aria-controls',panel.id);
   choice.onclick=()=>{activePanel=key;showPanel();};
   shortcuts.append(choice);
   return {key,panel,choice};
  });
  function showPanel(){
   for(const {key,panel,choice} of panels){
    const selected=key===activePanel;
    panel.hidden=!selected;
    choice.setAttribute('aria-expanded',String(selected));
    choice.textContent=(key==='teachers'?'Teacher registration · '+teacherHeadline:'Student registration · '+studentHeadline);
   }
   teacherSummary.textContent=activePanel==='teachers'?'Teachers · '+teacherHeadline:'Students · '+studentHeadline;
  }
  const steps=el('div',undefined,'ppc-section-strips ppc-registration-steps');
  for(const instruction of [
   'Please complete your own PPC registration and mark Yes below.',
   'Then, if you are a CT or Co-CT, update your assigned class’s student registrations.'
  ]){
   const note=el('p',instruction),arrow=el('span','↓');
   arrow.setAttribute('aria-hidden','true');
   note.append(arrow);
   steps.append(note);
  }
  content.prepend(steps,shortcuts);
  const teachersNotRegistered=data.teachers.filter(teacher=>teacher.registration==='no').length;
  const teacherAnalysis=el('div',undefined,'ppc-class-analysis');
  teacherAnalysis.append(el('h4','Teacher registration analysis'));
  const teacherFigures=el('table',undefined,'ppc-analysis-table');
  head(teacherFigures.createTHead(),['Measure','All staff']);
  const teacherTotals=teacherFigures.createTBody();
  for(const [label,value,highlight] of [
   ['Total staff',totalTeachers],
   ['Registered',teachersRegistered,true],
   ['Registration %',percent(teachersRegistered,totalTeachers),true],
   ['Not registered',teachersNotRegistered],
   ['No information',totalTeachers-teachersRegistered-teachersNotRegistered]
  ]){
   const row=teacherTotals.insertRow(),heading=el('th',label);
   heading.scope='row';
   if(highlight)row.className='ppc-grand-total';
   row.append(heading);
   cell(row,value);
  }
  teacherAnalysis.append(teacherFigures);
  const downloadTeachers=button('Download latest teacher status (Excel)',async()=>{
   downloadTeachers.disabled=true;
   try{
    const [latest,{ExcelJS}]=await Promise.all([readBoard(),loadExcel()]);
    if(!downloadTeachers.isConnected)return;
    const workbook=new ExcelJS.Workbook();
    const sheet=workbook.addWorksheet('Teacher registration',{views:[{state:'frozen',ySplit:1}]});
    sheet.columns=[{header:'S.N.',width:9},{header:'Staff name',width:36},
     {header:'Designation',width:28},{header:'PPC registration',width:22}];
    sheet.getRow(1).font={bold:true};
    const labels=new Map(PPC_STATUS);
    for(const teacher of latest.teachers)
     sheet.addRow([teacher.serial,teacher.name,teacher.designation,labels.get(teacher.registration)||'No information']);
    sheet.autoFilter={from:'A1',to:'D'+sheet.rowCount};
    await downloadWorkbook(workbook,'PPC-Teacher-Registration-'+latest.today+'.xlsx');
   }catch(error){message(error.message,true);}
   finally{downloadTeachers.disabled=false;}
  });
  staffPanel.append(teacherAnalysis,downloadTeachers,el('h3','Teacher registration status'));
  const staffTable=el('table'),staffHead=staffTable.createTHead(),staffBody=staffTable.createTBody();
  head(staffHead,['S.N.','Teacher','PPC registration']);
  for(const teacher of data.teachers){
   const row=staffBody.insertRow();
   cell(row,teacher.serial);
   const identity=cell(row,teacher.name);
   identity.append(el('small',teacher.designation+' · '+teacher.employment,'ppc-saved-state'));
   if(!teacher.id)identity.append(el('small','No linked staff PIN','ppc-saved-state'));
   if(teacher.updatedAt)identity.append(el('small','✓ Saved successfully','ppc-saved-state'));
   const registration=el('select');
   registration.setAttribute('aria-label','Registration status for '+teacher.name);
   options(registration,PPC_STATUS,teacher.registration);
   registration.disabled=!teacher.id;
   cell(row,'').append(registration);
   const restore=()=>{registration.value=teacher.registration;};
   const update=async()=>{
    registration.disabled=true;
    try{
     if(!await save('ppc-staff-save',{
      targetId:teacher.id,revision:teacher.revision,registration:registration.value
     },teacher.id,teacher.name))restore();
     else if(registration.value==='yes')showStudentReminder(teacher.id);
    }catch(error){restore();message(error.message,true);}
    finally{registration.disabled=false;}
   };
   registration.onchange=update;
  }
  const staffScroll=el('div',undefined,'task-scroll');staffScroll.append(staffTable);staffPanel.append(staffScroll);
  content.append(staffPanel);

  studentPanel.append(el('h3','Student registration by class'),
   el('p','Enter new registrations for each day. Totals and percentages use the section’s recorded enrolment. Existing figures were imported from the workbook’s participation columns.'));
  const download=button('Download latest student figures (Excel)',async()=>{
   download.disabled=true;
   try{
    const [latest,{ExcelJS}]=await Promise.all([readBoard(),loadExcel()]);
    if(!download.isConnected)return;
    const days=PPC_DAYS.filter(day=>day<=latest.today);
    const workbook=new ExcelJS.Workbook();
    const sheet=workbook.addWorksheet('Student registrations',{views:[{state:'frozen',xSplit:2,ySplit:1}]});
    sheet.columns=[
     {header:'Class',width:12},{header:'Section',width:12},{header:'Enrolled',width:12},
     ...days.map(day=>({header:day,width:14})),
     {header:'Registered to date',width:23},{header:'Registered %',width:18,style:{numFmt:'0.0%'}}
    ];
    sheet.getRow(1).font={bold:true};
    sheet.autoFilter={from:{row:1,column:1},to:{row:latest.sections.length+1,column:sheet.columnCount}};
    for(const section of latest.sections){
     const [grade,letter]=section.className.split(' ');
     const counts=days.map(day=>section.daily[day]??null);
     const total=counts.some(count=>count!==null)?counts.reduce((sum,count)=>sum+(count??0),0):null;
     sheet.addRow([grade,letter,section.enrolled,...counts,total,total!==null&&section.enrolled?total/section.enrolled:null]);
    }
    const totals=latest.sections.flatMap(section=>days.map(day=>section.daily[day]).filter(count=>count!=null));
    const enrolled=latest.sections.reduce((sum,section)=>sum+(section.enrolled??0),0);
    const comparable=latest.sections.filter(section=>section.enrolled!=null);
    const registeredWithEnrolment=comparable.reduce((sum,section)=>sum+days.reduce((subtotal,day)=>subtotal+(section.daily[day]??0),0),0);
    const hasComparable=comparable.some(section=>days.some(day=>section.daily[day]!=null));
    const dailyTotals=days.map(day=>{
     const counts=latest.sections.map(section=>section.daily[day]).filter(count=>count!=null);
     return counts.length?counts.reduce((sum,count)=>sum+count,0):null;
    });
    const grand=sheet.addRow(['Grand total',null,enrolled||null,...dailyTotals,
     totals.length?totals.reduce((sum,count)=>sum+count,0):null,hasComparable&&enrolled?registeredWithEnrolment/enrolled:null]);
    grand.font={bold:true};
    await downloadWorkbook(workbook,'PPC-Student-Registrations-'+latest.today+'.xlsx');
   }catch(error){message(error.message,true);}
   finally{download.disabled=false;}
  });
  const contactStatus=el('p');
  contactStatus.setAttribute('role','status');
  const revealContacts=button('Show all CT and Co-CT call numbers',async()=>{
   revealContacts.disabled=true;
   try{
    const operation='ppc-class-contacts';
    const result=principal?await send(operation):await withStaffViewing(
     ()=>request({action:'task-read',operation}),'View CT and Co-CT mobile numbers','Show numbers');
    if(!result)return;
    callNumbers.clear();
    for(const [id,phone] of Object.entries(result.contacts))callNumbers.set(id,phone);
    drawRows();
    const available=[...callNumbers.values()].filter(Boolean).length;
    contactStatus.textContent=available+' teachers with a call number · '+(callNumbers.size-available)+' without a saved number.';
   }catch(error){contactStatus.textContent=error.message;}
   finally{revealContacts.disabled=false;}
  });
  studentPanel.append(download,revealContacts,contactStatus);
  const filter=el('select');
  options(filter,[['','All classes'],...[...new Set(data.sections.map(row=>row.className.split(' ')[0]))].map(value=>[value,'Class '+value]),
   ...data.sections.map(row=>[row.className,'Section '+row.className])],classFilter);
  filter.setAttribute('aria-label','Choose class or section');
  const analysis=el('div',undefined,'ppc-class-analysis');
  const focusSummary=el('p',undefined,'ppc-class-analysis');
  focusSummary.setAttribute('role','status');
  studentPanel.append(labelled('Class or section',filter),focusSummary,analysis);
  const table=el('table',undefined,'ppc-student-table'),thead=table.createTHead(),body=table.createTBody();
  head(thead,['Class','CT / Co-CT','Enrolled',...PPC_DAYS.map(day=>dateLabel(day)+(day===PPC_TARGET?' · Target':'')),
   'Registered to date','Registered %']);
  const scroll=el('div',undefined,'task-scroll ppc-student-scroll');
  scroll.tabIndex=0;
  scroll.setAttribute('role','region');
  scroll.setAttribute('aria-label','Student registration table');
  scroll.append(table);studentPanel.append(scroll);
  const recorded=section=>Object.entries(section.daily).filter(([day])=>!data.today||day<=data.today);
  const registered=section=>recorded(section).reduce((sum,[,count])=>sum+count,0);
  const todayLabel=data.today?'Today ('+dateLabel(data.today)+')':'Today';
  function registrationStats(sections){
   const known=sections.filter(section=>section.enrolled!=null);
   const enrolledTotal=known.reduce((sum,section)=>sum+section.enrolled,0);
   const withReports=sections.filter(section=>recorded(section).length);
   const comparable=known.filter(section=>recorded(section).length);
   const registeredTotal=withReports.reduce((sum,section)=>sum+registered(section),0);
   const countedTotal=comparable.reduce((sum,section)=>sum+registered(section),0);
   const todayReports=sections.filter(section=>section.daily[data.today]!=null);
   const todayTotal=todayReports.reduce((sum,section)=>sum+section.daily[data.today],0);
   const todayComparable=todayReports.filter(section=>section.enrolled!=null);
   const todayCounted=todayComparable.reduce((sum,section)=>sum+section.daily[data.today],0);
   return {known,enrolledTotal,withReports,registeredTotal,countedTotal,
    cumulativePercent:comparable.length?percent(countedTotal,enrolledTotal):'—',
    todayCount:todayReports.length?todayTotal:'—',
    todayPercent:todayComparable.length?percent(todayCounted,enrolledTotal):'—'};
  }
  function summaryLine(stats){
   return todayLabel+' · '+stats.todayCount+' new · '+stats.todayPercent+
    ' | To date · '+(stats.withReports.length?stats.registeredTotal:'—')+' registered of '+
    (stats.known.length?stats.enrolledTotal:'—')+' enrolled · '+stats.cumulativePercent;
  }
  function drawRows(){
   body.replaceChildren();
   const sections=data.sections.filter(row=>!filter.value||row.className===filter.value||row.className.startsWith(filter.value+' '));
   focusSummary.hidden=!filter.value;
   focusSummary.textContent=filter.value?'Class '+filter.value+' · '+summaryLine(registrationStats(sections)):'';
   const {known,enrolledTotal,withReports,registeredTotal,countedTotal}=grand;
   analysis.replaceChildren(el('h4','Student registration analysis'),el('p',
    'Classes VI–XII · '+data.sections.length+' sections · '+withReports.length+' reporting'));
   const figures=el('table',undefined,'ppc-analysis-table');
   head(figures.createTHead(),['Measure','All classes']);
   const totals=figures.createTBody();
   for(const [label,value,highlight] of [
    ['Enrolled students',known.length?enrolledTotal:'—'],
    [todayLabel+' new registrations',grand.todayCount],
    [todayLabel+' registration %',grand.todayPercent],
    ['Grand total registered to date',withReports.length?registeredTotal:'—',true],
    ['Grand registration % to date',grand.cumulativePercent,true]
   ]){
    const row=totals.insertRow(),heading=el('th',label);
    heading.scope='row';
    if(highlight)row.className='ppc-grand-total';
    row.append(heading);
    cell(row,value);
   }
   analysis.append(figures);
   if(known.length<data.sections.length)analysis.append(el('small',
    'Enrolment is available for '+known.length+' of '+data.sections.length+' sections. The grand percentage uses '+
    countedTotal+' registrations out of '+enrolledTotal+' recorded enrolments. The grand count includes every reporting section.'));
   const grades=new Map();
   for(const section of sections){
    const grade=section.className.split(' ')[0];
    if(!grades.has(grade))grades.set(grade,[]);
    grades.get(grade).push(section);
   }
   for(const [grade,gradeSections] of grades){
    const row=body.insertRow(),heading=el('th','Class '+grade);
    heading.colSpan=PPC_DAYS.length+5;
    heading.append(el('div',summaryLine(registrationStats(gradeSections))));
    row.append(heading);
    for(const section of gradeSections)drawRow(section);
   }
  }

  function drawRow(section){
   const row=body.insertRow(),entries=recorded(section),countToDate=registered(section);
   const classCell=cell(row,section.className);
   const stats=registrationStats([section]);
   classCell.append(el('small',todayLabel+' · '+stats.todayPercent+' · To date · '+stats.cumulativePercent,'ppc-saved-state'));
   if(section.updatedAt)classCell.append(el('small','Updated '+dateTime.format(section.updatedAt)+' IST','ppc-saved-state'));
   const classTeachers=section.classTeachers||[];
   const additionalEditors=section.additionalEditors||[];
   const assigned=[...classTeachers,...additionalEditors];
   const teacherCell=cell(row,'');
   for(const role of ['CT','Co-CT']){
    const teachers=classTeachers.filter(person=>person.role===role);
    if(!teachers.length)teacherCell.append(el('div',role+' · '+(role==='CT'&&section.teacher||'Unassigned')));
    for(const person of teachers){
     const contact=el('div',role+' · '+person.name);
     const call=button('Call '+role,async()=>{
      call.disabled=true;
      try{
       const params={className:section.className,staffId:person.id};
       const result=principal?await send('ppc-class-contact',params):await withStaffViewing(
        ()=>request({action:'task-read',operation:'ppc-class-contact',...params}),
        'View mobile number for '+person.name,'Show number');
       if(!result)return;
       callNumbers.set(person.id,result.phone);
       const link=callControl(result.phone);
       call.replaceWith(link);
       if(result.phone)link.focus();
      }catch(error){message(error.message,true);}
      finally{call.disabled=false;}
     });
     call.setAttribute('aria-label','Call '+role+' '+person.name);
     function callControl(phone){
      if(!phone)return el('small','No mobile number on file');
      const link=el('a','Call '+role+' · '+phone,'button');
      link.href='tel:'+phone;
      link.setAttribute('aria-label','Call '+person.name+' at '+phone);
      return link;
     }
     contact.append(el('br'),callNumbers.has(person.id)?callControl(callNumbers.get(person.id)):call);
     teacherCell.append(contact);
    }
   }
   for(const person of additionalEditors)teacherCell.append(el('div',person.role+' · '+person.name));
   if(!principal&&!assigned.length){
    classCell.append(el('small','CT assignment needed','ppc-saved-state'));
    cell(row,section.enrolled??'—');
    for(const day of PPC_DAYS)cell(row,section.daily[day]??'—');
    cell(row,entries.length?countToDate:'—');cell(row,entries.length?percent(countToDate,section.enrolled):'—');
    return;
   }
   const initial={enrolled:String(section.enrolled??''),staffId:section.staffId||'',coStaffId:assigned.find(person=>person.role==='Co-CT')?.id||'',
    daily:Object.fromEntries(PPC_DAYS.map(day=>[day,String(section.daily[day]??'')])),revision:section.revision};
   const draft=classDrafts.get(section.className)||initial;
   const teacher=el('select'),coTeacher=el('select');
   if(principal){
    teacher.setAttribute('aria-label','Class teacher for '+section.className);
    const choices=data.teachers.filter(person=>person.id).map(person=>[person.id,person.name]);
    if(section.staffId&&!choices.some(([id])=>id===section.staffId))choices.push([section.staffId,section.teacher]);
    options(teacher,[['','Unassigned'],...choices],draft.staffId);
    coTeacher.setAttribute('aria-label','Co-class teacher for '+section.className);
    for(const person of assigned)if(!choices.some(([id])=>id===person.id))choices.push([person.id,person.name]);
    options(coTeacher,[['','Unassigned'],...choices],draft.coStaffId);
    teacherCell.append(labelled('CT',teacher),labelled('Co-CT',coTeacher));
   }
   const enrolled=input('number','Enrolled students for '+section.className);
   Object.assign(enrolled,{min:1,max:999,value:draft.enrolled,inputMode:'numeric'});
   if(section.enrolmentLocked)cell(row,section.enrolled).append(el('small','Locked'));
   else cell(row,'').append(enrolled);
   if(section.enrolled!=null&&countToDate>section.enrolled)
    classCell.append(el('small','Saved registrations exceed enrolment','ppc-saved-state'));
   const dayButtons={};
   let savingSection=false;
   const inputs=Object.fromEntries(PPC_DAYS.map(day=>{
    const node=input('number','New registrations for '+section.className+' on '+dateLabel(day));
    Object.assign(node,{min:0,max:999,value:draft.daily[day],inputMode:'numeric'});
    const dayCell=cell(row,'');
    const saveDay=button('Save',async()=>{
     if(!node.reportValidity())return;
     const daily={...section.daily};
     if(node.value==='')delete daily[day];
     else daily[day]=Number(node.value);
     await saveSection({daily,enrolled:section.enrolled},day);
    });
    saveDay.classList.add('ppc-day-save');
    saveDay.setAttribute('aria-label','Save '+section.className+' for '+dateLabel(day));
    dayButtons[day]=saveDay;
    dayCell.append(node,saveDay);
    if(section.daily[day]!=null&&section.enrolled)dayCell.append(el('small',percent(section.daily[day],section.enrolled)));
    return [day,node];
   }));
   cell(row,entries.length?countToDate:'—');cell(row,entries.length?percent(countToDate,section.enrolled):'—');
   const saveRow=button('Save '+section.className,async()=>{
    if([enrolled,...Object.values(inputs)].some(node=>!node.reportValidity()))return;
    const changes=takeDraft();
    await saveSection({enrolled:changes.enrolled===''?null:Number(changes.enrolled),
     daily:Object.fromEntries(Object.entries(changes.daily).filter(([,value])=>value!=='').map(([day,value])=>[day,Number(value)])),
     ...(principal?{staffId:changes.staffId,...(changes.coStaffId!==initial.coStaffId?{coStaffId:changes.coStaffId}:{})}:{})});
   });
   classCell.append(saveRow);
   async function saveSection(values,day){
    if(savingSection)return;
    savingSection=true;
    track();
    try{
     await save('ppc-class-save',{...values,className:section.className,revision:draft.revision},
      section.staffId,section.teacher,assigned,day);
    }catch(error){message(error.message,true);}
    finally{savingSection=false;if(row.isConnected)track();}
   }
   function takeDraft(){
    return {enrolled:enrolled.value,staffId:principal?teacher.value:initial.staffId,coStaffId:principal?coTeacher.value:initial.coStaffId,
     daily:Object.fromEntries(Object.entries(inputs).map(([day,node])=>[day,node.value])),revision:draft.revision};
   }
   function track(){
    const values=takeDraft();
    const changed=JSON.stringify(values)!==JSON.stringify(initial);
    if(changed)classDrafts.set(section.className,values);
    else classDrafts.delete(section.className);
    saveRow.disabled=savingSection||!changed;
    for(const day of PPC_DAYS)dayButtons[day].disabled=savingSection||values.daily[day]===initial.daily[day];
   }
   for(const node of [enrolled,teacher,coTeacher,...Object.values(inputs)])node.oninput=track;
   track();
  }
  filter.onchange=()=>{classFilter=filter.value;drawRows();scroll.scrollTop=0;};
  const grand=registrationStats(data.sections);
  const studentHeadline=(grand.withReports.length?grand.registeredTotal:'—')+' registered to date · '+grand.cumulativePercent;
  drawRows();
  content.append(studentPanel);
  showPanel();
  if(previousScroll&&activePanel==='students'){
   scroll.scrollTop=previousTop;
   scroll.scrollLeft=previousLeft;
  }

  function updateSavedDraft(className,result,day){
   if(!className)return;
   const pending=classDrafts.get(className);
   const section=result.sections.find(item=>item.className===className);
   if(day&&pending&&section){
    pending.daily[day]=String(section.daily[day]??'');
    pending.revision=section.revision;
   }else classDrafts.delete(className);
  }

  async function save(operation,values,staffId,staffName,assigned,day){
   if(principal){
    const result=await send(operation,values);
    updateSavedDraft(values.className,result,day);
    draw(result);message('PPC update saved.');return true;
   }
   const dialog=el('dialog'),form=el('form'),pin=pinInput(),submit=el('button','Confirm and save'),cancel=el('button','Cancel'),errorText=el('p',undefined,'task-error');
   errorText.setAttribute('role','alert');
   cancel.type='button';cancel.onclick=()=>dialog.close();
   const staffChoice=assigned?.length?el('select'):null;
   if(staffChoice){
    staffChoice.required=true;
    options(staffChoice,[['','Select your name'],...assigned.map(person=>[person.id,person.name+' · '+person.role])],'');
    staffChoice.onchange=()=>{pin.value='';};
   }
   form.append(el('h3','Confirm PPC update'),staffChoice?labelled('Select your staff name',staffChoice):el('p',staffName),
    labelled('Personal PIN',pin),submit,cancel,errorText);
   let saved=false;
   form.onsubmit=async event=>{
    event.preventDefault();
    if(!form.reportValidity()||submit.disabled)return;
    submit.disabled=cancel.disabled=true;
    errorText.textContent='';
    try{
     const result=await send(operation,values,{staffId:staffChoice?.value||staffId,pin:pin.value});
     saved=true;
     updateSavedDraft(values.className,result,day);
     // Merge only the rows this PIN is allowed to see. The full board stays open.
     const teacherUpdates=new Map(result.teachers.map(teacher=>[teacher.id,teacher]));
     const sectionUpdates=new Map(result.sections.map(section=>[section.className,section]));
     const updated={...data,today:result.today,
      teachers:data.teachers.map(teacher=>teacherUpdates.get(teacher.id)||teacher),
      sections:data.sections.map(section=>sectionUpdates.get(section.className)||section)};
     dialog.close();draw(updated);message('PPC update saved.');
    }catch(error){errorText.textContent=error.message;}
    finally{pin.value='';submit.disabled=cancel.disabled=false;}
   };
   dialog.append(form);
   content.append(dialog);
   return new Promise(resolve=>{
    dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
    dialog.addEventListener('close',()=>{dialog.remove();resolve(saved);},{once:true});
    dialog.showModal();pin.focus();
   });
  }
 }
}
