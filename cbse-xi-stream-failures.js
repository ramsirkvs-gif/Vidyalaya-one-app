import {pb1ClassAnalysis} from './cbse-pb1-class-analysis.js';
import {sectionStream,XII_STREAMS} from './cbse-stream-model.js';

const additionalAI=subject=>/^(?:AI|ARTIFICIAL INTELLIGENCE)\b/i.test(subject);
const statusOf=mark=>!mark?'Pending':mark.absent?'AB':mark.band==='critical'?'Critical Fail':mark.failed?'Fail':
 mark.band==='yellow'?'Borderline Pass':'Pass';
export const xiFailureCellText=cell=>!cell?'—':cell.score==null?cell.status:cell.score+'/'+cell.maximum+' · '+cell.status;

export function xiStreamFailures(report){
 const stream=section=>sectionStream('XI',section)||'Other sections';
 const papers=report.scopes.filter(paper=>paper.classId==='XI');
 const {failures}=pb1ClassAnalysis(report,{classId:'XI',includeAdditional:true});
 const names=[...XII_STREAMS,...new Set(papers.map(paper=>stream(paper.section)).filter(name=>!XII_STREAMS.includes(name)))];
 return names.map(name=>{
  const streamPapers=papers.filter(paper=>stream(paper.section)===name);
  const sections=[...new Set(streamPapers.map(paper=>paper.section))].sort();
  const subjects=[...new Set(streamPapers.map(paper=>paper.subject))].sort((a,b)=>
   Number(additionalAI(a))-Number(additionalAI(b))||a.localeCompare(b));
  const students=failures.filter(student=>stream(student.section)===name).sort((a,b)=>b.failed.length-a.failed.length)
   .map(({name,section,roll,papers,failed})=>{
    const marks=new Map(papers.map(({subject,mark})=>[subject,{status:statusOf(mark),score:mark?.score,maximum:mark?.maximum}]));
    return {name,section,roll,failed:failed.length,cells:subjects.map(subject=>marks.get(subject))};
   });
  return {name,sections,subjects,students};
 });
}

export function buildXIStreamFailureWorkbook(ExcelJS,report,timestamp){
 const workbook=new ExcelJS.Workbook();
 workbook.creator='Vidyalaya One';
 const fills={'Critical Fail':['FF7F1D35','FFFFFFFF'],Fail:['FFF8D6E2','FF65132C'],'Borderline Pass':['FFFFEAB3','FF5B4000']};
 for(const {name,sections,subjects,students} of xiStreamFailures(report)){
  const sheet=workbook.addWorksheet(name,{views:[{state:'frozen',xSplit:4,ySplit:3}]});
  const headers=['Student','Section','Roll','Failed subjects',...subjects];
  sheet.columns=[30,10,13,17,...subjects.map(()=>24)].map(width=>({width}));
  sheet.addRow(['Class XI Half-Yearly · '+name,sections.join(', ')]);
  sheet.addRow(['Fetched (IST)',timestamp]);
  const header=sheet.addRow(headers);
  header.font={bold:true,color:{argb:'FFFFFFFF'}};
  header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176554'}};
  for(const student of students){
   const row=sheet.addRow([student.name,student.section,String(student.roll??''),student.failed,...student.cells.map(xiFailureCellText)]);
   for(const [index,mark] of student.cells.entries()){
    const fill=fills[mark?.status];
    if(!fill)continue;
    const cell=row.getCell(5+index);
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:fill[0]}};
    cell.font={color:{argb:fill[1]},bold:true};
   }
  }
  if(!students.length)sheet.addRow(['No student with a recorded failing mark.']);
  sheet.autoFilter={from:'A3',to:{row:Math.max(3,3+students.length),column:headers.length}};
 }
 return workbook;
}
