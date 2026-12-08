import {boardDateLabel} from './cbse-board-datesheet-model.js';

export function printStudyMaterialRegister({classId,subject,students,records}){
 const frame=document.createElement('iframe');
 frame.title='Study material distribution signature sheet';
 frame.style.cssText='position:fixed;left:-10000px;width:794px;height:1123px';
 document.body.append(frame);
 try{
  const doc=frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Study Material Distribution – Student Signatures</title><style>
  @page{size:A4;margin:12mm}
  body{font:11pt Arial,sans-serif;color:#111}
  h1{font-size:16pt}h2{font-size:13pt}
  table{border-collapse:collapse;width:100%}
  th,td{border:1px solid #555;padding:6px;text-align:left}
  tbody td{height:22px}td:last-child{width:27%}
  thead{display:table-header-group}tr{break-inside:avoid}
  section+section{break-before:page}.signoff{break-inside:avoid;margin-top:18px}
  </style></head><body></body></html>`);
  doc.close();
  const append=(parent,tag,text)=>{
   const node=doc.createElement(tag);
   node.textContent=text;
   parent.append(node);
   return node;
  };
  const sections=new Map();
  for(const student of students){
   if(!sections.has(student.section))sections.set(student.section,[]);
   sections.get(student.section).push(student);
  }
  for(const [section,roster] of sections){
   const sheet=append(doc.body,'section','');
   append(sheet,'h1','PM SHRI Kendriya Vidyalaya No. 1, Itanagar');
   append(sheet,'h2','Study Material Distribution · Student Signature Sheet');
   append(sheet,'p','Class '+classId+' · Section '+section+' · '+subject);
   append(sheet,'p','Students should sign when they receive the study material.');
   const table=append(sheet,'table',''),header=append(append(table,'thead',''),'tr','');
   for(const title of ['No.','Roll no.','Student name','Distributed','Handover date','Student signature'])append(header,'th',title);
   const body=append(table,'tbody','');
   roster.forEach((student,index)=>{
    const record=records[student.key],row=append(body,'tr','');
    const status=record?.status==='yes'?'Yes':record?.status==='no'?'No':'Not recorded';
    for(const value of [index+1,student.roll,student.name,status,record?.date?boardDateLabel(record.date):'',''])append(row,'td',value);
   });
   append(sheet,'p','Teacher’s name and signature: __________________________    Date: ______________').className='signoff';
  }
  const win=frame.contentWindow;
  win.addEventListener('afterprint',()=>frame.remove(),{once:true});
  win.focus();
  win.print();
  setTimeout(()=>frame.remove(),60000);
 }catch(error){
  frame.remove();
  throw error;
 }
}
