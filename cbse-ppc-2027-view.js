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

export async function openPpcTracker(host,{principal,request,button,message,back}){
 const link=el('a','Open PPC registration and quiz','button');
 Object.assign(link,{href:PPC_LINK,target:'_blank',rel:'noopener noreferrer'});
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
 let classFilter='',activePanel='';
 draw(await readBoard());

 function draw(data){
  const totalTeachers=data.teachers.length;
  const teachersRegistered=data.teachers.filter(teacher=>teacher.registration==='yes').length;
  teacherSummary.textContent='Teachers · '+totalTeachers+' total · '+teachersRegistered+' registered · '+percent(teachersRegistered,totalTeachers)+' registered';
  const status=el('p',data.published?'Published':'Awaiting publication');
  content.replaceChildren(status);
  if(principal&&!data.published)content.append(button('Publish urgent PPC task',async()=>{
   draw(await send('ppc-publish'));message('The urgent PPC task is published.');
  }));
  const staffPanel=el('section',undefined,'task-card');
  const studentPanel=el('section',undefined,'task-card');
  const shortcuts=el('div',undefined,'ppc-section-strips');
  shortcuts.setAttribute('role','group');
  shortcuts.setAttribute('aria-label','PPC tracker sections');
  const panels=[
   ['teachers','Teacher status',staffPanel],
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
   }
  }
  showPanel();
  content.prepend(shortcuts);
  staffPanel.append(el('h3','Teacher registration and quiz status'));
  const staffTable=el('table'),staffHead=staffTable.createTHead(),staffBody=staffTable.createTBody();
  head(staffHead,['S.N.','Teacher','PPC registration','Quiz participation']);
  for(const [index,teacher] of data.teachers.entries()){
   const row=staffBody.insertRow();
   cell(row,index+1);
   const identity=cell(row,teacher.name);
   if(!teacher.seniorityListed)identity.append(el('small','Seniority unconfirmed','ppc-saved-state'));
   if(teacher.updatedAt)identity.append(el('small','✓ Saved successfully','ppc-saved-state'));
   const registration=el('select'),quiz=el('select');
   registration.setAttribute('aria-label','Registration status for '+teacher.name);
   quiz.setAttribute('aria-label','Quiz status for '+teacher.name);
   options(registration,PPC_STATUS,teacher.registration);
   options(quiz,PPC_STATUS,teacher.quiz);
   cell(row,'').append(registration);cell(row,'').append(quiz);
   const restore=()=>{registration.value=teacher.registration;quiz.value=teacher.quiz;};
   const update=async()=>{
    registration.disabled=quiz.disabled=true;
    try{
     if(!await save('ppc-staff-save',{
      targetId:teacher.id,revision:teacher.revision,registration:registration.value,quiz:quiz.value
     },teacher.id,teacher.name))restore();
    }catch(error){restore();message(error.message,true);}
    finally{registration.disabled=quiz.disabled=false;}
   };
   registration.onchange=quiz.onchange=update;
  }
  const staffScroll=el('div',undefined,'task-scroll');staffScroll.append(staffTable);staffPanel.append(staffScroll);
  content.append(staffPanel);

  studentPanel.append(el('h3','Student registration by class'),
   el('p','Enter new registrations for each day. Totals and percentages use the section’s recorded enrolment. Existing figures were imported from the workbook’s participation columns.'));
  const filter=el('select');
  options(filter,[['','All classes'],...[...new Set(data.sections.map(row=>row.className.split(' ')[0]))].map(value=>[value,'Class '+value])],classFilter);
  filter.setAttribute('aria-label','Filter by class');
  studentPanel.append(labelled('Class',filter));
  const table=el('table',undefined,'ppc-student-table'),thead=table.createTHead(),body=table.createTBody();
  head(thead,['Class','Class teacher','Enrolled',...PPC_DAYS.map(day=>dateLabel(day)+(day===PPC_TARGET?' · Target':'')),
   'Registered to date','Registered %']);
  const scroll=el('div',undefined,'task-scroll');scroll.append(table);studentPanel.append(scroll);
  function drawRows(){
   body.replaceChildren();
   for(const section of data.sections.filter(row=>!filter.value||row.className.startsWith(filter.value+' '))){
    const row=body.insertRow();
    const recorded=Object.entries(section.daily).filter(([day])=>!data.today||day<=data.today);
    const registered=recorded.reduce((sum,[,count])=>sum+count,0);
    const classCell=cell(row,section.className);
    if(section.updatedAt)classCell.append(el('small','Updated '+dateTime.format(section.updatedAt)+' IST','ppc-saved-state'));
    if(principal||section.staffId)classCell.append(button('Edit '+section.className,()=>editSection(section,row)));
    else classCell.append(el('small','CT assignment needed','ppc-saved-state'));
    cell(row,section.teacher||'Unassigned');cell(row,section.enrolled??'—');
    for(const day of PPC_DAYS){
     const count=section.daily[day];
     cell(row,count==null?'—':count+' · '+percent(count,section.enrolled));
    }
    cell(row,recorded.length?registered:'—');cell(row,recorded.length?percent(registered,section.enrolled):'—');
   }
  }
  filter.onchange=()=>{classFilter=filter.value;drawRows();};
  drawRows();
  content.append(studentPanel);

  function editSection(section,row){
   body.querySelector('.ppc-editor-row')?.remove();
   const editorRow=el('tr',undefined,'ppc-editor-row'),editorCell=editorRow.insertCell();
   editorCell.colSpan=PPC_DAYS.length+5;
   const editor=el('section',undefined,'ppc-editor task-card');
   editor.append(el('h3','Update '+section.className));
   const enrolled=input('number','Enrolled students');
   Object.assign(enrolled,{min:1,max:999,value:section.enrolled??''});
   editor.append(labelled('Enrolled students',enrolled));
   const teacher=el('select');
   if(principal){
    options(teacher,[['','Unassigned'],...data.teachers.map(person=>[person.id,person.name])],section.staffId);
    editor.append(labelled('Class teacher',teacher));
   }
   const inputs=Object.fromEntries(PPC_DAYS.map(day=>{
    const node=input('number','New registrations on '+dateLabel(day));
    Object.assign(node,{min:0,max:999,value:section.daily[day]??''});
    editor.append(labelled(dateLabel(day),node));
    return [day,node];
   }));
   editor.append(button('Save '+section.className,async()=>{
    if([enrolled,...Object.values(inputs)].some(node=>!node.reportValidity()))return;
    await save('ppc-class-save',{className:section.className,revision:section.revision,
     enrolled:enrolled.value===''?null:Number(enrolled.value),
     daily:Object.fromEntries(Object.entries(inputs).filter(([,node])=>node.value!=='').map(([day,node])=>[day,Number(node.value)])),
     ...(principal?{staffId:teacher.value}:{})},section.staffId,section.teacher);
   }),button('Cancel',()=>editorRow.remove()));
   editorCell.append(editor);
   row.after(editorRow);
   enrolled.focus();
  }

  async function save(operation,values,staffId,staffName){
   if(principal){draw(await send(operation,values));message('PPC update saved.');return true;}
   const dialog=el('dialog'),form=el('form'),pin=pinInput(),submit=el('button','Confirm and save'),cancel=el('button','Cancel'),errorText=el('p',undefined,'task-error');
   errorText.setAttribute('role','alert');
   cancel.type='button';cancel.onclick=()=>dialog.close();
   form.append(el('h3','Confirm PPC update'),el('p',staffName),labelled('Personal PIN',pin),submit,cancel,errorText);
   let saved=false;
   form.onsubmit=async event=>{
    event.preventDefault();
    if(!form.reportValidity()||submit.disabled)return;
    submit.disabled=cancel.disabled=true;
    errorText.textContent='';
    try{
     const result=await send(operation,values,{staffId,pin:pin.value});
     saved=true;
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
