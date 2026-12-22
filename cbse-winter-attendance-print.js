import {boardDateLabel} from './cbse-board-datesheet-model.js';
import {isWinterAttendanceTarget} from './cbse-winter-timetable.js';

export function winterSignatureSheet(doc,{paper,students,records,academicBand}){
 const roster=students.filter(student=>!student.transfer&&records[student.key]?.status==='reported')
  .sort((a,b)=>a.section.localeCompare(b.section,undefined,{numeric:true})||
   String(a.roll).localeCompare(String(b.roll),undefined,{numeric:true})||a.name.localeCompare(b.name));
 doc.open();
 doc.write('<!doctype html><html><head><title>Winter break daily attendance and snacks signatures</title><style>@page{size:A4;margin:10mm}body{font:11pt Arial;color:#111}h1{font-size:16pt}h2{font-size:13pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:7px;text-align:left}td:last-child{width:30%;height:22px}thead{display:table-header-group}tr{break-inside:avoid}.late-heading{break-after:avoid}</style></head><body></body></html>');
 doc.close();
 const add=(host,tag,text)=>{
  const node=doc.createElement(tag);
  node.textContent=text;
  host.append(node);
  return node;
 };
 add(doc.body,'h1','PM SHRI KV-1 Itanagar · Mission Perfect 100');
 add(doc.body,'h2',(paper.mock?'MOCK PRACTICE · Winter break':'Winter break · Day '+paper.day)+' · '+boardDateLabel(paper.date));
 add(doc.body,'p','Class '+paper.classId+' · Daily attendance and snacks distribution signature register');
 add(doc.body,'p',roster.length+' Present');

 const table=add(doc.body,'table',''),head=add(table,'thead',''),heading=add(head,'tr','');
 const columns=['S.No.','Section','Roll no.','Student name','Student signature · snacks received'];
 for(const label of columns)add(heading,'th',label);
 const body=add(table,'tbody','');
 function appendRow(values){
  const row=add(body,'tr','');
  for(const value of values)add(row,'td',value);
 }

 function appendHeading(text){
  const row=add(body,'tr','');
  row.className='late-heading';
  add(row,'th',text).colSpan=columns.length;
 }
 const target=[],other=[];
 for(const student of roster){
  const group=isWinterAttendanceTarget(academicBand?.(student.key))?target:other;
  group.push(student);
 }

 let serial=0;
 for(const [label,students] of [['Part T · Targeted students present',target],['Part O · Other students present',other]]){
  appendHeading(label);
  for(const student of students)appendRow([++serial,student.section,student.roll,student.name,'']);
 }
 appendHeading('Total present · Part T: '+target.length+' · Part O: '+other.length);
 appendHeading('Late arrivals · complete by hand');

 for(let index=1;index<=10;index++)appendRow([roster.length+index,'','','','']);
 return doc;
}

export function printWinterSignatureSheet(data){const frame=document.createElement('iframe');frame.title='Winter attendance printout';frame.style.cssText='position:fixed;left:-10000px;width:794px;height:1123px';document.body.append(frame);try{winterSignatureSheet(frame.contentDocument,data);frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});frame.contentWindow.focus();frame.contentWindow.print();setTimeout(()=>frame.remove(),60000);}catch(e){frame.remove();throw e;}}
