import {el} from './cbse-ui.js';

export function inspectionPhotoStrip(name,photo){
 const strip=el('div',undefined,'inspection-photo-strip');
 if(/^data:image\/(?:jpeg|png|webp);base64,/.test(photo||'')){
  const image=el('img');image.src=photo;image.alt='';image.loading='lazy';strip.append(image);
 }else{
  const initials=name.replace(/^(?:(?:Mr|Mrs|Ms|Dr|Sh|Smt)\.?\s+)+/i,'').split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
  const placeholder=el('span',initials,'inspection-photo-placeholder');placeholder.setAttribute('aria-hidden','true');strip.append(placeholder);
 }
 const text=el('div');text.append(el('strong',name));strip.append(text);
 return {strip,text};
}

export function renderInspectionChart(data,{portraits={},meet,form}){
 const visits=data.panel.flatMap(member=>(data.slots[member.name]||[])
  .flatMap((slot,index)=>slot?[{...slot,index,member}]:[]))
  .sort((a,b)=>a.index-b.index||a.teacher.localeCompare(b.teacher));
 if(!visits.length)return el('p','No classroom observations assigned yet.');
 const scroll=el('div',undefined,'inspection-chart-scroll');scroll.tabIndex=0;
 scroll.setAttribute('aria-label','Teacher inspection chart');
 const table=el('table',undefined,'inspection-panel-overview inspection-teacher-chart');
 table.createCaption().textContent='Teacher inspection chart';
 const headers=table.createTHead().insertRow();
 for(const title of ['No.','Teacher being observed','Observer','Mode','Google Meet','Observation form']){
  const cell=el('th',title);cell.scope='col';headers.append(cell);
 }
 const body=table.createTBody();
 for(const [i,slot] of visits.entries()){
  const {index,teacher,designation,lesson,member}=slot,row=body.insertRow(),teacherCell=el('th'),virtual=member.mode==='Virtual';
  row.insertCell().textContent=String(i+1);
  teacherCell.scope='row';
  const teacherStrip=inspectionPhotoStrip(teacher,portraits.teachers?.[teacher]);
  if(designation)teacherStrip.text.append(el('small',designation));
  teacherStrip.text.append(el('small','P'+(index+1)+' · '+data.periods[index]+' · '+lesson));
  teacherCell.append(teacherStrip.strip);row.append(teacherCell);
  const observerStrip=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name]);
  observerStrip.text.append(el('small',member.role+' · '+member.school));row.insertCell().append(observerStrip.strip);
  row.insertCell().textContent=virtual?'Virtual':'In person';
  const meetCell=row.insertCell();
  if(virtual)meet(meetCell,slot);else meetCell.textContent='—';
  form(row.insertCell(),slot);
 }
 scroll.append(table);
 return scroll;
}
