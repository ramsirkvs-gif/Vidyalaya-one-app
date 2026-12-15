import {el,options} from './cbse-ui.js';
import {inspectionSessions} from './cbse-inspection-meet-links.js';

const specialProformaLabels={art:'Art',music:'Music',phe:'P&HE',we:'Work Experience',library:'Library'};

export function inspectionPhotoStrip(name,photo,observer){
 const strip=el('div',undefined,'inspection-photo-strip');
 if(observer)strip.dataset.observerPortrait=observer;
 if(/^data:image\/(?:jpeg|png|webp);base64,/.test(photo||'')){
  const image=el('img');image.src=photo;image.alt='';image.loading='lazy';strip.append(image);
 }else{
  const initials=name.replace(/^(?:(?:Mr|Mrs|Ms|Dr|Sh|Smt)\.?\s+)+/i,'').split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
  const placeholder=el('span',initials,'inspection-photo-placeholder');placeholder.setAttribute('aria-hidden','true');strip.append(placeholder);
 }
 const text=el('div');text.append(el('strong',name));strip.append(text);
 return {strip,text};
}

const observationStatus=row=>row.onLeave?'On leave':row.member?'Assigned':'Unassigned';

async function downloadInspectionSchedule(data,rows,observer){
 const {pdfLibrary}=await import('./cbse-task-report-pdf.js');
 const PDF=await pdfLibrary(),doc=new PDF({format:'a4',orientation:'landscape',unit:'mm'});
 const title=observer?'Observer schedule · '+observer.title+' '+observer.name:'Teacher inspection chart · Full roster';
 doc.setProperties({title});
 doc.autoTable({
  margin:{left:12,right:12,top:34,bottom:15},
  head:[['No.','Teacher / designation','Status','Period / time','Class / venue','Observer','Mode']],
  body:rows.map((row,i)=>[
   String(i+1),[row.teacher,[row.designation,row.wing].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
   observationStatus(row),row.member?'P'+(row.index+1)+' · '+data.periods[row.index]:'—',
   row.lesson?.replaceAll('📍','Room / note: ')||'—',
   row.member?row.member.title+' '+row.member.name:'—',
   row.member?(row.member.mode==='Virtual'?'Virtual':'In person'):'—'
  ]),
  headStyles:{fillColor:'#174c58'},alternateRowStyles:{fillColor:'#eef5f6'},
  columnStyles:{0:{cellWidth:12},1:{cellWidth:63},2:{cellWidth:24},3:{cellWidth:34},4:{cellWidth:69},5:{cellWidth:45},6:{cellWidth:26}},
  styles:{fontSize:9,cellPadding:2.4,overflow:'linebreak'},rowPageBreak:'avoid',
  willDrawPage(){
   doc.setFillColor('#174c58').rect(0,0,297,28,'F');
   doc.setTextColor('#ffffff').setFont('helvetica','bold').setFontSize(15)
    .text('PM SHRI KV No. 1 Itanagar',12,10);
   doc.setFontSize(11).text(title+'  |  '+data.dateLabel,12,19);
  },
  didDrawPage({pageNumber}){
   doc.setTextColor('#405566').setFont('helvetica','normal').setFontSize(8).text('Page '+pageNumber,12,203);
  }
 });
 const suffix=observer?observer.name.replace(/[^a-z0-9]+/gi,'-'):'Full-roster';
 doc.save('KV-1-Itanagar-Inspection-2026-12-16-'+suffix+'.pdf');
}

export function renderInspectionChart(data,{portraits={},meet,form,filters,fullChartDownload=false}){
 const visits=data.panel.flatMap(member=>(data.slots[member.name]||[])
  .flatMap((slot,index)=>slot?[{...slot,index,member}]:[]))
  .sort((a,b)=>a.index-b.index||a.teacher.localeCompare(b.teacher));
 const consolidated=Array.isArray(data.unassigned);
 const rows=[...visits,...(data.unassigned||[])];
 if(consolidated)rows.sort((a,b)=>(a.rosterPosition??Number.MAX_SAFE_INTEGER)-(b.rosterPosition??Number.MAX_SAFE_INTEGER));
 if(!rows.length)return el('p','No classroom observations assigned yet.');
 const chart=el('div',undefined,'inspection-chart');
 const scroll=el('div',undefined,'inspection-chart-scroll');scroll.tabIndex=0;
 scroll.setAttribute('role','region');
 scroll.setAttribute('aria-label','Teacher inspection chart');
 chart.append(el('h2','Teacher inspection chart','inspection-chart-heading'),scroll);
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
   else cell.textContent=observationStatus(slot);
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
  const observerStrip=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name],member.name);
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
 function sizeTableWindow(){
  const rows=Array.from(body.rows).filter(row=>!row.hidden).slice(0,3);
  const contentHeight=headers.getBoundingClientRect().height+
   rows.reduce((height,row)=>height+row.getBoundingClientRect().height,0);
  if(contentHeight)scroll.style.maxHeight=Math.ceil(contentHeight+Math.max(2,scroll.offsetHeight-scroll.clientHeight))+'px';
 }
 if(fullChartDownload){
  const controls=el('div',undefined,'inspection-chart-filters');
  const fullPDF=el('button','Download full chart PDF'),error=el('p');
  fullPDF.type='button';error.setAttribute('role','alert');error.hidden=true;
  fullPDF.onclick=async()=>{
   fullPDF.disabled=true;error.hidden=true;
   try{await downloadInspectionSchedule(data,rows);}
   catch(failure){error.textContent=failure.message;error.hidden=false;}
   finally{fullPDF.disabled=false;}
  };
  controls.append(fullPDF,error);
  chart.insertBefore(controls,scroll);
 }
 if(filters){
  const search=el('input'),searchLabel=el('label','Find a teacher');
  search.type='search';search.name='inspectionTeacherSearch';search.placeholder='Search by teacher name';search.value=filters.query||'';
  searchLabel.append(search);
  const picker=el('select'),pickerLabel=el('label','Select observer’s name');
  picker.name='inspectionObserverFilter';
  options(picker,[['','All observers'],...data.panel.map(member=>[member.name,member.title+' '+member.name])],filters.observer||'');
  pickerLabel.append(picker);
  const observerPDF=el('button','Download observer PDF');
  observerPDF.type='button';
  const note=el('p',undefined,'inspection-chart-count');note.setAttribute('role','status');
  const error=el('p',undefined,'inspection-chart-count');error.setAttribute('role','alert');error.hidden=true;
  const controls=el('div',undefined,'inspection-chart-filters');
  controls.append(searchLabel,pickerLabel,observerPDF);
  chart.insertBefore(controls,scroll);chart.insertBefore(note,scroll);chart.insertBefore(error,scroll);
  const normalise=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const prepared=rows.map((slot,i)=>({slot,row:body.rows[i],name:normalise(slot.teacher)}));
  let downloading=false;
  const selectedRows=()=>rows.filter(row=>row.member?.name===picker.value);
  function update(){
   filters.query=search.value;filters.observer=picker.value;
   const terms=normalise(search.value).split(/\s+/).filter(Boolean);
   let count=0;
   for(const {slot,row,name} of prepared){
    const visible=(!picker.value||slot.member?.name===picker.value)&&terms.every(term=>name.includes(term));
    row.hidden=!visible;
    if(visible)count++;
   }
   note.textContent=count?count+' of '+rows.length+' teachers':picker.value&&!selectedRows().length?'No observations assigned to this observer.':'No matching teachers.';
   observerPDF.hidden=!picker.value||!selectedRows().length;
   observerPDF.disabled=downloading||observerPDF.hidden;
   sizeTableWindow();
  }
  async function download(observer){
   downloading=true;error.hidden=true;update();
   try{await downloadInspectionSchedule(data,selectedRows(),observer);}
   catch(failure){error.textContent=failure.message;error.hidden=false;}
   finally{downloading=false;update();}
  }
  search.oninput=picker.onchange=update;
  observerPDF.onclick=()=>download(data.panel.find(member=>member.name===picker.value));
  update();
 }
 const scrollbar=el('input',undefined,'inspection-chart-scrollbar');
 scrollbar.type='range';scrollbar.min='0';scrollbar.hidden=true;
 scrollbar.setAttribute('aria-label','Scroll the teacher table horizontally');
 const sideBar=el('input',undefined,'inspection-chart-scrollbar inspection-chart-scrollbar-side');
 sideBar.type='range';sideBar.min='0';sideBar.hidden=true;
 sideBar.setAttribute('aria-label','Scroll the teacher table vertically');
 const window=el('div',undefined,'inspection-chart-window');
 scroll.replaceWith(window);
 window.append(scroll,sideBar);
 chart.append(scrollbar);
 function syncScrollbar(){
  const max=Math.max(0,scroll.scrollWidth-scroll.clientWidth);
  const nativeBarVisible=scroll.offsetHeight-scroll.clientHeight>2;
  scrollbar.hidden=!max||nativeBarVisible;
  scrollbar.max=String(max);
  scrollbar.value=String(Math.round(scroll.scrollLeft));
  const verticalMax=Math.max(0,scroll.scrollHeight-scroll.clientHeight);
  const nativeSideBarVisible=scroll.offsetWidth-scroll.clientWidth>2;
  sideBar.hidden=!verticalMax||nativeSideBarVisible;
  sideBar.max=String(verticalMax);
  sideBar.value=String(Math.round(scroll.scrollTop));
 }
 scrollbar.oninput=()=>{scroll.scrollLeft=Number(scrollbar.value);};
 sideBar.oninput=()=>{scroll.scrollTop=Number(sideBar.value);};
 scroll.addEventListener('scroll',syncScrollbar,{passive:true});
 const resize=new ResizeObserver(()=>{sizeTableWindow();syncScrollbar();});
 resize.observe(scroll);
 resize.observe(table);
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
 const project=el('aside',undefined,'inspection-project');
 project.append(el('h3','CCLE-TPE Monitoring and Support'),
  el('p','Creative, conducive learning environment with teamwork, promptness & enthusiasm.'));
 intro.append(ac,copy,project);
 welcome.append(intro,el('h3','Respected Members of the Team'),
  el('p','We warmly welcome the Annual Panel Inspection team to PM SHRI Kendriya Vidyalaya No. 1, Itanagar. Thank you for joining us and sharing your guidance.'));
 const list=el('ol',undefined,'inspection-panel-members');
 for(const member of panel){
  const row=el('li'),{strip,text}=inspectionPhotoStrip(member.title+' '+member.name,portraits.observers?.[member.name],member.name);
  text.append(el('small',member.role+' · '+member.school),el('small',member.mode==='Virtual'?'Virtual · '+member.participation:'Physical presence'));
  row.append(strip);list.append(row);
 }
 welcome.append(list);
 const times=el('dl',undefined,'inspection-event-times');
 for(const {label,time} of inspectionSessions)times.append(el('dt',label),el('dd',time));
 welcome.append(times);
 return welcome;
}
