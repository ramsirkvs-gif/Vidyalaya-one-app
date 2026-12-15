import {el} from './cbse-ui.js';
import {inspectionSessions} from './cbse-inspection-meet-links.js';

const specialProformaLabels={art:'Art',music:'Music',phe:'P&HE',we:'Work Experience',library:'Library'};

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
 const consolidated=Array.isArray(data.unassigned);
 const unassigned=[...(data.unassigned||[])].sort((a,b)=>Number(!!b.onLeave)-Number(!!a.onLeave));
 const rows=[...visits,...unassigned];
 if(!rows.length)return el('p','No classroom observations assigned yet.');
 const chart=el('div',undefined,'inspection-chart');
 const scroll=el('div',undefined,'inspection-chart-scroll');scroll.tabIndex=0;
 scroll.setAttribute('role','region');
 scroll.setAttribute('aria-label','Teacher inspection chart');
 const toolbar=el('div',undefined,'inspection-chart-toolbar');
 toolbar.append(el('h2','Teacher inspection chart'));
 for(const [label,right] of [['Teacher columns',false],['Observation forms',true]]){
  const jump=el('button',label);jump.type='button';
  jump.onclick=()=>{scroll.scrollLeft=right?scroll.scrollWidth:0;scroll.focus({preventScroll:true});};
  toolbar.append(jump);
 }
 chart.append(toolbar,scroll);
 const table=el('table',undefined,'inspection-panel-overview inspection-teacher-chart');
 table.setAttribute('aria-label','Teacher inspection chart');
 const columns=[
  ['No.',44],['Teacher',184],...(consolidated?[['Observation status',114]]:[]),
  ['Period No.',60],['Time',108],['Room / venue',106],['Observer',196],['Mode',76],
  ['Google Meet',120],['Observation form',210]
 ];
 table.style.minWidth=columns.reduce((width,[,size])=>width+size,0)+'px';
 const widths=el('colgroup');
 table.append(widths);
 const headers=table.createTHead().insertRow();
 for(const [title,width] of columns){
  const col=el('col');col.style.width=width+'px';widths.append(col);
  const cell=el('th',title);cell.scope='col';
  if(title==='Observation form')cell.className='inspection-form-column';
  headers.append(cell);
 }
 const body=table.createTBody();
 for(const [i,slot] of rows.entries()){
  const {index,teacher,designation,wing,lesson,member}=slot,row=body.insertRow(),teacherCell=el('th');
  row.insertCell().textContent=String(i+1);
  teacherCell.scope='row';
  teacherCell.append(el('strong',teacher));
  const details=[designation,wing].filter(Boolean).join(' · ');
  if(details)teacherCell.append(el('small',details));
  row.append(teacherCell);
  if(consolidated){
   const cell=row.insertCell();
   if(slot.onLeave)cell.append(el('strong','On leave','inspection-leave-badge'));
   else cell.textContent=member?'Scheduled':'General reporting';
  }
  const periodCell=row.insertCell(),timeCell=row.insertCell(),venueCell=row.insertCell();
  timeCell.className='inspection-period-time';
  if(!member){
   periodCell.textContent=timeCell.textContent=venueCell.textContent='—';
   for(let column=0;column<4;column++)row.insertCell().textContent='—';
   continue;
  }
  periodCell.textContent='P'+(index+1);
  timeCell.textContent=data.periods[index];
  const [classAndSubject,...venueNotes]=lesson.split(/\s*·?\s*📍\s*/u);
  const [classroom,subject]=classAndSubject.split(/\s+·\s+(?=\()/u,2);
  venueCell.append(el('strong',classroom));
  if(subject)venueCell.append(el('small',subject));
  for(const note of venueNotes)if(note)venueCell.append(el('small',note));
  const virtual=member.mode==='Virtual';
  const observerStrip=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name]);
  observerStrip.text.append(el('small',member.role+' · '+member.school));row.insertCell().append(observerStrip.strip);
  row.insertCell().textContent=virtual?'Virtual':'In person';
  const meetCell=row.insertCell();
  if(virtual)meet(meetCell,slot);else meetCell.textContent='—';
  const formCell=row.insertCell();formCell.className='inspection-form-column';
  const formLabel=specialProformaLabels[slot.formKind];
  if(formLabel)formCell.append(el('small',formLabel+' proforma','inspection-special-proforma'));
  form(formCell,slot);
 }
 scroll.append(table);
 return chart;
}

export function inspectionWelcome(panel,portraits={}){
 const welcome=el('header',undefined,'inspection-welcome');
 const intro=el('div',undefined,'inspection-welcome-intro'),ac=el('span',undefined,'inspection-ac-portrait');
 ac.setAttribute('role','img');ac.setAttribute('aria-label','Shri Rajender Kumar, Assistant Commissioner');
 const copy=el('div');
 copy.append(el('h2','Headed by'),
  el('strong','Honorable Sh. Rajender Kumar'),
  el('p','Assistant Commissioner, KVS Regional Office, Tinsukia'),
  el('p','Virtual participation in the morning assembly and the post-inspection meeting, after all reflections.'));
 intro.append(ac,copy);
 welcome.append(intro,el('h3','Respected Members of the Team'),
  el('p','We warmly welcome the Annual Panel Inspection team to PM SHRI Kendriya Vidyalaya No. 1, Itanagar. Thank you for joining us and sharing your guidance.'));
 const list=el('ol',undefined,'inspection-panel-members');
 for(const member of panel){
  const row=el('li'),{strip,text}=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name]);
  text.append(el('small',member.role+' · '+member.school),el('small',member.mode==='Virtual'?'Virtual · '+member.participation:'Physical presence'));
  row.append(strip);list.append(row);
 }
 welcome.append(list);
 const times=el('dl',undefined,'inspection-event-times');
 for(const {label,time} of inspectionSessions)times.append(el('dt',label),el('dd',time));
 welcome.append(times);
 return welcome;
}
