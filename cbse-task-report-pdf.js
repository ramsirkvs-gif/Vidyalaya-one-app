import {novemberAttendanceText} from './cbse-task-attendance-model.js';
import {RETEST_TITLE,RETEST_HEADERS,RETEST_FIELDS} from './cbse-task-retest-model.js';
import {rollDateText} from './cbse-roll-call-time.js';

let library;
export function pdfLibrary(){
 const load=path=>new Promise((resolve,reject)=>{
  const url=new URL(path,import.meta.url);
  url.search=new URL(import.meta.url).search;
  const script=document.createElement('script');
  script.src=url.href;script.onload=resolve;
  script.onerror=()=>{script.remove();reject(Error('The PDF download could not load. Try again.'));};
  document.head.append(script);
 });
 library||=(async()=>{
  if(!globalThis.jspdf?.jsPDF)await load('./vendor/retest-pdf/jspdf.umd.min.js');
  const {jsPDF}=globalThis.jspdf;
  if(!jsPDF.API.autoTable)await load('./vendor/retest-pdf/jspdf.plugin.autotable.min.js');
  if(!jsPDF.API.autoTable)throw Error('The PDF table exporter could not load.');
  return jsPDF;
 })().catch(error=>{library=null;throw error;});
 return library;
}

export async function downloadRetestPDF(rows,summary,instructions){
 const PDF=await pdfLibrary(),doc=new PDF({orientation:'landscape',unit:'mm',format:'a4'});
 const margin=10,width=doc.internal.pageSize.getWidth()-2*margin;
 doc.setProperties({title:'Task 4 — '+RETEST_TITLE});
 doc.setFont('helvetica','bold').setFontSize(15).setTextColor('#175849');
 doc.text('Task 4 — '+RETEST_TITLE,margin,14);
 doc.setFont('helvetica','normal').setFontSize(9).setTextColor('#173738');
 doc.text(summary,margin,20);
 const lines=instructions.flatMap(text=>doc.splitTextToSize(text,width-8));
 const alertHeight=10+lines.length*4;
 doc.setFillColor('#fff1ef').roundedRect(margin,24,width,alertHeight,2,2,'F');
 doc.setTextColor('#7c2628').setFont('helvetica','bold');
 doc.text('High alert',margin+4,29);
 doc.setFont('helvetica','normal');
 doc.text(lines,margin+4,34,{lineHeightFactor:1.26});
 const body=rows.map(({name,classLabel,roll,subject,examDate,...record})=>[
  name,classLabel,roll,subject,rollDateText(examDate),
  ...RETEST_FIELDS.map(([key,,type])=>{
   const value=record[key],text=type==='date'&&value?rollDateText(value):value||'—';
   return record[key+'Comment']?text+'\n'+record[key+'Comment']:text;
  }),
 ]);
 const weights=[12,6,6,9,8,10,10,9,8,6,6,10];
 doc.autoTable({
  startY:24+alertHeight+4,margin:{top:10,right:margin,bottom:12,left:margin},tableWidth:width,
  head:[[...RETEST_HEADERS,...RETEST_FIELDS.map(([,label])=>label)]],body,
  styles:{fontSize:8,cellPadding:1.8,valign:'top',overflow:'linebreak',textColor:'#173738'},
  headStyles:{fillColor:'#175849',textColor:'#ffffff'},
  alternateRowStyles:{fillColor:'#f1f7f4'},
  columnStyles:Object.fromEntries(weights.map((weight,index)=>[index,{cellWidth:width*weight/100}])),
  rowPageBreak:'avoid',
 });
 const pageCount=doc.getNumberOfPages();
 doc.setTextColor('#536a70').setFontSize(8);
 for(let page=1;page<=pageCount;page++){
  doc.setPage(page);
  doc.text(page+' / '+pageCount,width+margin,doc.internal.pageSize.getHeight()-6,{align:'right'});
 }
 doc.save('Task-4-Retest-Tracker.pdf');
}

export async function downloadPB1FreezePDF({groups,columns,updated,filter,title='PB-1 Marks and Freeze Report',filename='PB-1-Marks-and-Freeze-Report.pdf'}){
 const PDF=await pdfLibrary(),doc=new PDF({orientation:'landscape',unit:'mm',format:'a4'});
 const margin=12;
 doc.setProperties({title});
 for(const [index,group] of groups.entries()){
  if(index)doc.addPage();
  doc.setFont('helvetica','bold').setFontSize(16).setTextColor('#175849');
  doc.text(title,margin,16);
  doc.setFontSize(12);
  doc.text('Class '+group.classId,margin,24);
  doc.setFont('helvetica','normal').setFontSize(9).setTextColor('#173738');
  doc.text(updated+'  |  '+filter,margin,30);
  doc.text(group.summary,margin,35);
  if(!group.rows.length){doc.text('No papers match this selection.',margin,44);continue;}
  doc.autoTable({
   startY:40,margin:{top:12,right:margin,bottom:12,left:margin},head:[columns],body:group.rows,
   styles:{fontSize:9,cellPadding:2,valign:'top',overflow:'linebreak',textColor:'#173738'},
   headStyles:{fillColor:'#175849',textColor:'#ffffff'},
   alternateRowStyles:{fillColor:'#f1f7f4'},rowPageBreak:'avoid',
  });
 }
 const pageCount=doc.getNumberOfPages();
 doc.setFontSize(8).setTextColor('#536a70');
 for(let page=1;page<=pageCount;page++){
  doc.setPage(page);
  doc.text(page+' / '+pageCount,doc.internal.pageSize.getWidth()-margin,doc.internal.pageSize.getHeight()-6,{align:'right'});
 }
 doc.save(filename);
}

export async function downloadPB1HQVerificationPDF(verification,scope){
 const groups=scope?verification.groups.flatMap(group=>{
  const sections=group.sections.filter(paper=>paper.section===scope.classId+scope.section&&paper.paper===scope.paperName);
  return sections.length?[{...group,sections}]:[];
 }):verification.groups;
 if(!groups.length)throw Error('This paper is outside the HQ verification snapshot.');
 const PDF=await pdfLibrary(),doc=new PDF({orientation:'landscape',unit:'mm',format:'a4'});
 const margin=12,title='HQ/RO Analysis Verification',width=doc.internal.pageSize.getWidth()-2*margin;
 doc.setProperties({title});
 function heading(){
  doc.setFont('helvetica','bold').setFontSize(15).setTextColor('#175849');
  doc.text(title,margin,13);
  doc.setFont('helvetica','normal').setFontSize(9).setTextColor('#173738');
  doc.text('PB-1 written marks | PM SHRI Kendriya Vidyalaya No. 1 Itanagar | '+verification.updated,margin,19);
 }
 const columns=['Section / paper','App roster','Appeared','Absent','Passed','Failed','Pass %',
  '33-44.9%','45-59.9%','60-74.9%','75-89.9%','90-100%','Pending','Subject teacher signature'];
 const format=counts=>counts.map((value,index)=>index===5?(value===null?'--':(value*100).toFixed(1)+'%'):value);
 const pageBottom=doc.internal.pageSize.getHeight()-14;
 const signatureRowHeight=9;
 let y=27;
 heading();
 for(const group of groups){
  const blockHeight=26+group.sections.length*signatureRowHeight;
  if(y+blockHeight>pageBottom){
   doc.addPage();
   heading();
   y=27;
  }
  doc.setFont('helvetica','bold').setFontSize(10).setTextColor('#175849');
  doc.text(['Class '+group.classId,group.stream,group.subject].filter(Boolean).join(' / '),margin,y);
  const body=group.sections.map(paper=>[paper.section+' / '+paper.paper+'\n'+(paper.samagamFinal?'Samagam final':paper.frozen?'Frozen':'Awaiting freeze'),...format(paper.counts),'']);
  body.push(['HQ '+(group.stream||'Class '+group.classId)+' subject total',...format(group.total),'']);
  doc.autoTable({startY:y+3,margin:{left:margin,right:margin,bottom:14},head:[columns],body,
   rowPageBreak:'avoid',
   styles:{fontSize:8,cellPadding:1.2,textColor:'#173738'},
   headStyles:{fillColor:'#175849',textColor:'#ffffff'},
   alternateRowStyles:{fillColor:'#f1f7f4'},
   columnStyles:{0:{cellWidth:52},[columns.length-1]:{cellWidth:39}},
   didParseCell(data){
    if(data.section!=='body')return;
    if(data.row.index===body.length-1)data.cell.styles.fontStyle='bold';
    else data.cell.styles.minCellHeight=signatureRowHeight;
   },
   didDrawCell({section,row,column,cell}){
    if(section!=='body'||row.index===body.length-1||column.index!==columns.length-1)return;
    const y=cell.y+cell.height-3;
    doc.setDrawColor('#728982').setLineWidth(.2);
    doc.line(cell.x+3,y,cell.x+cell.width-3,y);
   },
  });
  y=doc.lastAutoTable.finalY+8;
 }
 const classes=[...new Set(groups.map(group=>group.classId))];
 const consolidated=classes.filter(classId=>verification.consolidated?.[classId]);
 if(y+(consolidated.length?39:5)>pageBottom){
  doc.addPage();
  heading();
  y=27;
 }
 doc.setFont('helvetica','bold').setFontSize(10).setTextColor('#175849');
 doc.text('Consolidated result',margin,y);
 if(consolidated.length){
  doc.autoTable({startY:y+3,margin:{left:margin,right:margin},head:[['Class','App roster','Appeared','Absent','Passed','Failed','Pass %',
   '33-44.9%','45-59.9%','60-74.9%','75-89.9%','90-100%']],
   body:consolidated.map(classId=>{
    const c=verification.consolidated[classId];
    return [classId,c.roster,c.appeared,c.absent,c.passed,c.failed,(100*c.passRate).toFixed(1)+'%',...c.bands];
   }),styles:{fontSize:8,cellPadding:1.2},headStyles:{fillColor:'#175849',textColor:'#ffffff'}});
  doc.setFont('helvetica','normal').setFontSize(8).setTextColor('#536a70');
  doc.text('Provisional. Written marks in five main papers. Appeared requires all five. Official LOC and reporting rules await confirmation.',
   margin,doc.lastAutoTable.finalY+5);
 }else{
  doc.setFont('helvetica','normal').setFontSize(8).setTextColor('#536a70');
  doc.text('Pending LOC reconciliation and final marks.',margin,y+5);
 }
 const pages=doc.getNumberOfPages();
 for(let page=1;page<=pages;page++){
  doc.setPage(page);
  doc.setFontSize(8).setTextColor('#536a70');
  doc.text(page+' / '+pages,margin+width,doc.internal.pageSize.getHeight()-7,{align:'right'});
 }
 const suffix=scope?'-'+[scope.classId+scope.section,scope.paperName].join('-').replace(/[^a-z0-9-]+/gi,'-'):'-X-XII';
 doc.save('HQ-RO-Analysis-Verification'+suffix+'.pdf');
}

async function drawSchoolLetterhead(doc,title,margin){
 const width=doc.internal.pageSize.getWidth()-2*margin;
 const logos=await Promise.all(['portal-original-kvs-logo.png','portal-original-pm-shri-logo.png'].map(async file=>{
  const response=await fetch(new URL('./'+file,import.meta.url));
  if(!response.ok)throw Error('The school letterhead could not load. Try downloading again.');
  return new Uint8Array(await response.arrayBuffer());
 }));
 doc.setProperties({title});
 const center=margin+width/2;
 for(const [i,image] of logos.entries()){
  const {width:w,height:h}=doc.getImageProperties(image),scale=24/Math.max(w,h);
  doc.addImage(image,'PNG',(i?margin+width-12:margin+12)-w*scale/2,23-h*scale/2,w*scale,h*scale);
 }
 // Draw the Hindi line with the browser's shaping engine, as on the Staff Meetings letterhead.
 const canvas=document.createElement('canvas');
 canvas.width=1100;canvas.height=70;
 const ctx=canvas.getContext('2d');
 ctx.font='bold 44px "Noto Sans Devanagari", Mangal, sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#182f37';
 ctx.fillText('पीएमश्री केन्द्रीय विद्यालय क्रमांक–1, ईटानगर',550,36,1060);
 doc.addImage(canvas.toDataURL('image/png'),'PNG',center-61,12,122,7.76);
 doc.setFont('helvetica','bold').setFontSize(11).setTextColor('#182f37');
 doc.text('PM SHRI Kendriya Vidyalaya No. 1 Itanagar',center,24,{align:'center'});
 doc.setFontSize(17);
 doc.text(title,center,33,{align:'center'});
 doc.setDrawColor('#a9bdb2').line(margin,39,margin+width,39);
 return canvas;
}

function letterBody(doc,canvas,margin,bottom){
 const width=doc.internal.pageSize.getWidth()-2*margin;
 const ctx=canvas.getContext('2d');
 let y=48;
 function ensure(height){
  if(y+height<=bottom)return;
  doc.addPage();
  y=19;
 }
 function write(text,{bold=false,size=10,gap=2,align='left'}={}){
  doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size).setTextColor('#182f37');
  const lineHeight=size*.43;
  for(const paragraph of String(text).split(/\r?\n/)){
   if(!paragraph.trim())continue;
   if(/[^\u0000-\u024f\u2000-\u206f]/.test(paragraph)){
    // Keep multilingual student notes readable without relying on PDF fonts for shaping.
    ctx.font=(bold?'bold ':'')+Math.round(size*4)+'px "Noto Sans Devanagari", Mangal, sans-serif';
    const rows=[];
    let line='';
    for(const word of paragraph.trim().split(/\s+/)){
     if(line&&ctx.measureText(line+' '+word).width>1060){rows.push(line);line='';}
     line+=(line?' ':'')+word;
    }
    if(line)rows.push(line);
    for(const row of rows){
     ensure(lineHeight);
     ctx.clearRect(0,0,canvas.width,canvas.height);ctx.textAlign='left';
     ctx.fillText(row,0,36,1060);
     doc.addImage(canvas.toDataURL('image/png'),'PNG',margin,y-3,width,lineHeight+1);
     y+=lineHeight;
    }
   }else if(align==='justify'){
    const lines=doc.splitTextToSize(paragraph,width);
    while(lines.length){
     ensure(lineHeight);
     const fits=Math.floor((bottom-y)/lineHeight);
     const pageLines=lines.splice(0,Math.max(1,fits));
     doc.text(pageLines,margin,y,{align,maxWidth:width,lineHeightFactor:lineHeight*doc.internal.scaleFactor/size});
     y+=pageLines.length*lineHeight;
    }
   }else{
    for(const line of doc.splitTextToSize(paragraph,width)){
     ensure(lineHeight);
     doc.text(line,align==='right'?margin+width:margin,y,{align});
     y+=lineHeight;
    }
   }
   y+=gap;
  }
 }
 return {write,ensure,space:height=>{y+=height;},position:()=>y};
}

export async function createAttendanceAdvisoryPDF({classSection,classTeachers,coClassTeachers,students,trend,threshold}){
 const PDF=await pdfLibrary(),doc=new PDF({unit:'mm',format:'a4'});
 const margin=16,width=doc.internal.pageSize.getWidth()-2*margin;
 const bottom=doc.internal.pageSize.getHeight()-18;
 const canvas=await drawSchoolLetterhead(doc,'Low Attendance Advisory',margin);
 const {write,ensure,space,position}=letterBody(doc,canvas,margin,bottom);
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'long'}).format(new Date());
 write('Date: '+date,{align:'right',gap:1});
 write('To',{bold:true,gap:0});
 write((classTeachers.join(' / ')||'Assignment pending')+' | Class Teacher',{gap:0});
 write((coClassTeachers.join(' / ')||'Assignment pending')+' | Co-Class Teacher',{gap:0});
 write('Class '+classSection,{gap:4});
 write('Subject: Low attendance in Class '+classSection+' and action required',{bold:true,size:11,gap:4});
 write('Dear Class Teacher and Co-Class Teacher,');
 write('As you are aware, as Prime Mentors of your class, you are jointly accountable for the holistic development, academic performance and regular attendance of your students. The role of the CT and Co-CT is central to our Prime Mentorship initiative and reflects the emphasis placed by KVS and the Regional Office on class-level mentoring and follow-up.',{gap:3,align:'justify'});
 write('Please review the attendance statement below together. Speak with the students concerned to understand the barriers to regular attendance and agree on practical steps with each family.',{gap:3,align:'justify'});
 write('Action required',{bold:true,gap:1});
 write([
  '1. Verify the attendance figures and record the reasons for each student’s absences.',
  '2. Contact parents or guardians, agree on steps to improve attendance and issue a written notice where required.',
  '3. Monitor attendance daily and follow up on continued absences. Arrange a parent meeting or home visit where needed, and note any meeting or visit already completed.',
  '4. Record the action taken and follow-up in Task 6 using your personal PIN. Attach any parent notice, meeting record or other evidence, including home-visit evidence where available.'
 ].join('\n'),{gap:1.5,align:'justify'});
 ensure(22);
 space(3);
 write('Yours sincerely,',{align:'right',gap:5});
 write('Principal',{bold:true,align:'right',gap:4});
 ensure(38);
 doc.setDrawColor('#a9bdb2').line(margin,position()-2,margin+width,position()-2);
 space(4);
 write('Annexure | Class '+classSection+' cumulative low-attendance statement',{bold:true,size:11});
 write(students.length+' students below '+threshold+'% in either report.',{gap:1});
 write('Cumulative change, November vs October: '+trend.improved+' improved, '+trend.decreased+' decreased, '+trend.unchanged+
  ' unchanged, '+trend.missing+' with one figure missing.',{gap:1});
 write('A dash indicates that the student was not listed in that month’s low-attendance report.',{size:9});
 doc.autoTable({
  startY:position(),margin:{top:16,left:margin,right:margin,bottom:16},
  head:[['Roll','Student','Through 31 Oct','Through 29 Nov','Cumulative change','November only']],
  body:students.map(({roll,name,months:[october,november],novemberOnly})=>[
   roll,name,october===null?'—':october+'%',november===null?'—':november+'%',
   october===null||november===null?'One figure missing':
    november>october?'Improved':november<october?'Decreased':'Unchanged',novemberAttendanceText(novemberOnly)
  ]),
  styles:{fontSize:9,cellPadding:2},headStyles:{fillColor:'#175849'},rowPageBreak:'avoid'
 });
 const pages=doc.getNumberOfPages();
 for(let page=1;page<=pages;page++){
  doc.setPage(page).setFont('helvetica','normal').setFontSize(8).setTextColor('#536a70');
  doc.text('Class '+classSection+' | '+page+' / '+pages,margin+width,bottom+10,{align:'right'});
 }
 return {name:'Task-6-Low-Attendance-Advisory-'+classSection+'.pdf',blob:doc.output('blob')};
}

export async function createParentAttendanceNoticePDF(student,signature){
 const PDF=await pdfLibrary(),doc=new PDF({unit:'mm',format:'a4'});
 const margin=16,right=doc.internal.pageSize.getWidth()-margin;
 const canvas=await drawSchoolLetterhead(doc,'Parent Notice on Attendance',margin);
 const {write,ensure,space,position}=letterBody(doc,canvas,margin,doc.internal.pageSize.getHeight()-18);
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'long'}).format(new Date());
 const classSection=student.classId+'-'+student.section;
 write('Date: '+date,{align:'right'});
 write('To the Parent / Guardian of '+student.name,{bold:true,gap:0});
 write('Class '+classSection+' | Roll No. '+student.roll,{gap:4});
 write('Subject: Low attendance notice and request for prompt improvement',{bold:true,size:11,gap:3});
 write('Dear Parent / Guardian,');
 const december=Number.isFinite(student.decemberPercentage);
 write('We are writing to share your child’s cumulative attendance as recorded in '+(december?'the 7 December 2026 low-attendance report':'the October and November 2026 low-attendance reports')+'. Regular attendance helps your child stay engaged in lessons and make steady progress.',{align:'justify',gap:3});
 doc.autoTable({
  startY:position(),margin:{left:margin,right:margin},
  head:[['Attendance period','Attendance recorded']],
  body:december?[['Cumulative through 7 December 2026',student.decemberPercentage+'%']]:[
   ...student.months.map((value,index)=>['Cumulative through '+(index===0?'31 October 2026':'29 November 2026'),value===null?'—':value+'%']),
   ['November only (1–29 November 2026)',novemberAttendanceText(student.novemberOnly)]
  ],
  styles:{fontSize:10,cellPadding:2},headStyles:{fillColor:'#175849'}
 });
 space(doc.lastAutoTable.finalY-position()+5);
 if(!december&&student.months.includes(null))write('A dash means your child was not listed in that month’s low-attendance report.',{size:9});
 write('Under the CBSE attendance norms followed by KVS, students in Classes X and XII are required to maintain at least 75% cumulative attendance to be eligible for the Board examinations. If attendance remains below 75%, your child may be ineligible to appear for the applicable Board examination, subject to CBSE rules. Please help your child attend school regularly and inform the Class Teacher promptly about any unavoidable absence.',{align:'justify',gap:3});
 write('If illness or any other difficulty is affecting attendance, please contact the Class Teacher so we can understand the circumstances and agree on practical steps together. Thank you for your support.',{align:'justify',gap:3});
 ensure(55);
 space(13);
 if(signature){
  const image=doc.getImageProperties(signature),scale=Math.min(42/image.width,12/image.height);
  doc.addImage(signature,image.fileType,right-image.width*scale,position()-image.height*scale-1,image.width*scale,image.height*scale);
 }
 doc.setDrawColor('#87999b').line(margin,position(),margin+57,position()).line(right-52,position(),right,position());
 space(5);
 const y=position();
 write('Class Teacher',{bold:true,gap:0});
 doc.text('Principal',right,y,{align:'right'});
 if(student.classTeachers?.length)write(student.classTeachers.join(' / '),{size:9,gap:0});
 space(7);
 write('Parent / Guardian acknowledgement',{bold:true});
 write('I acknowledge receipt of this attendance notice for my child.');
 write('Name: ______________________   Signature: ______________________   Date: __________');
 return {name:'Task-6-Parent-Attendance-Notice-'+classSection+'-Roll-'+student.roll+'.pdf',blob:doc.output('blob')};
}

export async function downloadTeacherAdvisoryPDF({date,instructions,cases}){
 const PDF=await pdfLibrary(),doc=new PDF({unit:'mm',format:'a4'});
 const margin=16,width=doc.internal.pageSize.getWidth()-2*margin;
 const bottom=doc.internal.pageSize.getHeight()-18;
 const canvas=await drawSchoolLetterhead(doc,'Preventive Advisory Letter',margin);
 const {write,ensure,space,position}=letterBody(doc,canvas,margin,bottom);
 write('Date '+date);
 write('To the Subject Teacher',{bold:true});
 write('PB-1 student-wise support and follow-up',{bold:true,size:11});
 write(instructions);
 const sharedLines=new Set(instructions.split(/\r?\n/).map(line=>line.trim()).filter(Boolean));
 for(const [i,{student,subjects}] of cases.entries()){
  ensure(22);
  space(3);
  write((i+1)+'. '+[student.name,student.section,student.roll?'Roll '+student.roll:''].filter(Boolean).join(' | '),{bold:true,size:12});
  write('Mission Perfect 100 | '+(student.remedialCount??0)+' verified remedial classes attended | '+(student.mcq?.length??0)+' evaluated MCQ papers');
  for(const {item,assessmentLines,advisory} of subjects){
   ensure(13);
   write(item.subject+' | PB-1 written marks '+item.score+'/'+item.maximum,{bold:true});
   write('In this subject | '+(item.remedialCount??0)+' verified remedial classes attended | '+(item.mcqCount??0)+' evaluated MCQ papers');
   if(assessmentLines.length)write('Assessment history | '+assessmentLines.join(' | '));
   const specific=[advisory?.instructions,advisory?.additional].filter(Boolean).flatMap(text=>text.split(/\r?\n/))
    .map(line=>line.trim()).filter(line=>line&&!sharedLines.has(line));
   if(specific.length){
    ensure(10);
    write('Student-specific instructions',{bold:true});
    write([...new Set(specific)].join('\n'));
   }
  }
 }
 ensure(14);
 space(5);
 write('Principal',{bold:true});
 ensure(28);
 space(5);
 write('Student-wise teacher response',{bold:true,size:13});
 const response=(label,value)=>{
  ensure(11);
  write(label,{bold:true,gap:1});
  if(value)write(value);
  else{
   doc.setDrawColor('#87999b').line(margin,position()+3,margin+width,position()+3);
   space(8);
  }
 };
 for(const [i,{student,subjects}] of cases.entries()){
  ensure(20);
  space(3);
  write((i+1)+'. '+[student.name,student.section,student.roll?'Roll '+student.roll:''].filter(Boolean).join(' | '),{bold:true,size:11});
  response('1. Brief issues about the student (CT / Co-CT)',student.issues?.find(entry=>entry.issues)?.issues);
  const attendance=student.issues?.find(entry=>entry.attendanceMonitoring)?.attendanceMonitoring;
  const mentorship=student.issues?.find(entry=>entry.primeMentorship)?.primeMentorship;
  if(attendance)write('Attendance monitoring | '+attendance);
  if(mentorship)write('Prime Mentorship | '+mentorship);
  for(const {item} of subjects){
   ensure(16);
   write(item.subject,{bold:true});
   const actions=item.actions||[];
   const causes=actions.find(entry=>entry.causes)?.causes;
   if(causes)write('Causes of current PB-1 performance | '+causes);
   response('2. Action taken',actions.find(entry=>entry.taken)?.taken);
   response('3. Mission Perfect 100 action plan till PB-2',actions.find(entry=>entry.plan)?.plan);
   const remedial=actions.find(entry=>entry.remedialReport)?.remedialReport,mcq=actions.find(entry=>entry.mcqReport)?.mcqReport;
   if(remedial)write('Remedial classes taken | '+remedial);
   if(mcq)write('MCQ tests taken | '+mcq);
   const progress=actions.find(entry=>entry.progress)?.progress,review=actions.find(entry=>entry.review)?.review;
   if(progress)write('Progress | '+progress);
   if(review)write('Review date | '+rollDateText(review));
  }
 }
 ensure(20);
 space(9);
 write('Subject teacher signature ______________________________    Date ______________',{bold:true});
 const pages=doc.getNumberOfPages();
 doc.setFont('helvetica','normal').setFontSize(8);
 for(let page=1;page<=pages;page++){
  doc.setPage(page);
  doc.text('Page '+page+' of '+pages,margin+width/2,bottom+8,{align:'center'});
 }
 doc.save('Preventive-Advisory-Letter.pdf');
}

export async function downloadTeacherSessionPDF({title,sessionLabel,sessionText,classGroups,scope,generatedAt}){
 const PDF=await pdfLibrary();
 const doc=new PDF({unit:'mm',format:'a4',orientation:'landscape'});
 doc.setProperties({title});
 doc.setFontSize(16);
 doc.text(title,12,15);
 doc.setFontSize(10);
 doc.text('Mission 100 | Generated '+generatedAt,12,22);
 const scopeLines=doc.splitTextToSize(scope,270);
 doc.text(scopeLines,12,28);
 let y=30+scopeLines.length*5;
 for(const {classId,teachers} of classGroups){
  doc.autoTable({
   startY:y,margin:{left:12,right:12},
   styles:{fontSize:9,cellPadding:2,valign:'top',overflow:'linebreak'},
   headStyles:{fillColor:[23,101,84]},rowPageBreak:'avoid',
   columnStyles:{0:{cellWidth:48},1:{cellWidth:31},2:{cellWidth:35}},
   head:[[{content:'Class '+classId,colSpan:4}],['Teacher',sessionLabel,'Different students','Class, date, student count and subject']],
   body:teachers.length?teachers.map(group=>[group.name,group.sessions.length,group.students.size,
    group.sessions.map(row=>[sessionText(row),row.subject].filter(Boolean).join(' · ')).join('\n')]):[[{content:'No saved '+sessionLabel+' match these filters.',colSpan:4}]]
  });
  y=doc.lastAutoTable.finalY+7;
 }
 doc.save(title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.pdf');
}

export async function downloadPB1Under15PDF(classes){
 const PDF=await pdfLibrary();
 const doc=new PDF({unit:'mm',format:'a4',orientation:'landscape'});
 doc.setProperties({title:'PB-1 Students Below 15 Marks'});
 const layout={margin:{left:12,right:12},styles:{fontSize:9,cellPadding:2},
  headStyles:{fillColor:[23,101,84]},rowPageBreak:'avoid'};
 classes.forEach(({classId,subjects,common},index)=>{
  if(index)doc.addPage();
  doc.setFontSize(16).text('PB-1 Students Below 15 Marks - Class '+classId,12,15);
  doc.setFontSize(10).text(common.length+' students scored below 15 in two or more subjects.',12,23);
  doc.autoTable({...layout,startY:29,head:[['Subject','Total under 15','Names','Teacher']],
   body:subjects.length?subjects.flatMap(({subject,total,teachers})=>teachers.map(([teacher,names],row)=>
    [row?'':subject,row?'':total,names,teacher])):[[{content:'No recorded marks below 15.',colSpan:4}]]});
  if(common.length)doc.autoTable({...layout,startY:doc.lastAutoTable.finalY+7,
   head:[['Common student','Subjects below 15']],
   body:common.map(({name,subjects})=>[name,[...subjects].sort().join(', ')])});
 });
 doc.save('PB-1-Below-15-Class-X-and-XII.pdf');
}
