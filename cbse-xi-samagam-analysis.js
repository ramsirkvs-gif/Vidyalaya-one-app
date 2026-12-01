import {sectionStream,XII_STREAMS} from './cbse-stream-model.js';
import {pb1PassPercentage} from './cbse-academic-exam-kind.js';

export const XI_ANALYSIS_STREAMS=['',...XII_STREAMS];
const bands=['<33%','33-45%','45-60%','60-75%','75-90%','>=90%'];
const failBands=['0-10%','10-20%','20-33%'];
const overallHeaders=['Section','Number of Subjects Assigned by School for Overall Analysis','Enrolled','Appeared',
 'Absent in 1 or more subjects','Awaiting marks entry','Pass','Pass %',...bands,
 ...Array.from({length:6},(_,index)=>'Fail in '+(index+1)),'Remarks'];
const subjectHeaders=['Section','Subject Teacher','Enrolled','Appeared','Pass','Pass %','Lowest','Single Digit',...bands,...failBands];
const zeros=size=>Array(size).fill(0);
const percentage=(passed,appeared)=>appeared?(100*passed/appeared).toFixed(2)+'%':'0.00%';
const appeared=mark=>!mark?.absent&&Number.isFinite(mark?.score)&&Number.isFinite(mark?.maximum)&&mark.maximum>0;
const markPercent=mark=>100*mark.score/mark.maximum;
const failed=mark=>markPercent(mark)<pb1PassPercentage(mark.maximum,mark.importSource);
const band=value=>value>=90?5:value>=75?4:value>=60?3:value>=45?2:1;
const isAI=paper=>/^(?:AI|ARTIFICIAL INTELLIGENCE)\b/i.test(paper.subject);
const sectionLabel=section=>'11'+section;

function overallRow(label,students,subjects){
 let attended=0,absent=0,pending=0,passed=0,unmapped=0;
 const percentages=zeros(bands.length),failures=zeros(6);
 for(const marks of students){
  if(marks.length!==5){pending++;unmapped++;continue;}
  if(marks.some(mark=>mark?.absent)){absent++;continue;}
  if(!marks.every(appeared)){pending++;continue;}
  attended++;
  const failCount=marks.filter(failed).length;
  if(failCount){percentages[0]++;failures[failCount-1]++;continue;}
  passed++;
  percentages[band(100*marks.reduce((sum,mark)=>sum+mark.score,0)/marks.reduce((sum,mark)=>sum+mark.maximum,0))]++;
 }
 return [label,subjects,students.length,attended,absent,pending,passed,percentage(passed,attended),
  ...percentages,...failures,unmapped?unmapped+' student(s) need five main subject mappings':''];
}

function subjectRow(label,teachers,marks){
 const recorded=marks.filter(appeared);
 const percentages=zeros(bands.length),underPass=zeros(failBands.length);
 let lowest=null,singleDigit=0;
 for(const mark of recorded){
  const pct=markPercent(mark);
  lowest=lowest===null?mark.score:Math.min(lowest,mark.score);
  if(mark.score<10)singleDigit++;
  if(failed(mark)){percentages[0]++;underPass[pct<10?0:pct<20?1:2]++;}
  else percentages[band(pct)]++;
 }
 const passed=recorded.length-percentages[0];
 return [label,teachers,marks.length,recorded.length,passed,percentage(passed,recorded.length),
  lowest,singleDigit,...percentages,...underPass];
}

export function xiSamagamAnalysis(report,stream=''){
 const matches=section=>!stream||sectionStream('XI',section)===stream;
 const papers=new Map(report.scopes.flatMap((paper,index)=>paper.classId==='XI'&&matches(paper.section)?[[index,paper]]:[]));
 const roster=(report.roster||[]).filter(student=>student.classId==='XI'&&matches(student.section));
 const sections=new Map([...roster.map(s=>s.section),...Array.from(papers.values(),p=>p.section)].sort().map(s=>[s,new Map()]));
 const subjects=new Map(),mainSubjects=new Set();
 for(const student of roster)sections.get(student.section).set(student.key,[]);
 for(const paper of papers.values()){
  if(!subjects.has(paper.subject))subjects.set(paper.subject,{ai:isAI(paper),sections:new Map()});
  const group=subjects.get(paper.subject).sections;
  if(!group.has(paper.section))group.set(paper.section,{teachers:new Set(),marks:[]});
  const teacher=group.get(paper.section).teachers;
  for(const person of paper.teachers||[])if(person.name)teacher.add(person.name);
  if(!teacher.size&&paper.teacher)teacher.add(paper.teacher);
  if(!paper.additional&&!isAI(paper))mainSubjects.add(paper.subject);
 }
 for(const row of report.rows){
  const paper=papers.get(row.scope);
  if(!paper)continue;
  subjects.get(paper.subject).sections.get(paper.section).marks.push(row.current);
  const students=sections.get(paper.section);
  if(!students.has(row.key))students.set(row.key,[]);
  if(!paper.additional&&!isAI(paper))students.get(row.key).push(row.current);
 }
 const overall={title:'Overall Consolidated Analysis',headers:overallHeaders,rows:[
  ...[...sections].map(([section,students])=>overallRow(sectionLabel(section),[...students.values()],mainSubjects.size)),
  overallRow('TOTAL',[...sections.values()].flatMap(students=>[...students.values()]),mainSubjects.size)
 ]};
 const subjectBlocks=[...subjects].sort((a,b)=>Number(a[1].ai)-Number(b[1].ai)||a[0].localeCompare(b[0])).map(([title,{sections:groups}])=>({
  title,headers:subjectHeaders,rows:[
   ...[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([section,{teachers,marks}])=>subjectRow(sectionLabel(section),[...teachers].join(' / '),marks)),
   subjectRow('TOTAL','',[...groups.values()].flatMap(group=>group.marks))
  ]
 }));
 return {overall,subjects:subjectBlocks};
}

export function buildXISamagamWorkbook(ExcelJS,report,timestamp){
 const workbook=new ExcelJS.Workbook();
 workbook.creator='Vidyalaya One';
 for(const stream of XI_ANALYSIS_STREAMS){
  const sheet=workbook.addWorksheet(stream||'Overall Class XI');
  sheet.columns=[{width:15},{width:40},...Array.from({length:19},()=>({width:14}))];
  sheet.addRow(['Result Analysis — Class XI Half-Yearly · '+(stream||'All streams')]).font={bold:true,size:15};
  sheet.addRow(['PM SHRI Kendriya Vidyalaya No. 1 Itanagar']);
  sheet.addRow(['Figures fetched (IST)',timestamp]);
  sheet.addRow(['Written marks only. AI appears in subject analysis. Overall results use five main subjects.']);
  const {overall,subjects}=xiSamagamAnalysis(report,stream);
  for(const {title,headers,rows} of [overall,...subjects]){
   sheet.addRow([]);
   sheet.addRow([title]).font={bold:true};
   const header=sheet.addRow(headers);
   header.font={bold:true,color:{argb:'FFFFFFFF'}};
   header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176554'}};
   header.alignment={vertical:'middle',wrapText:true};
   header.height=44;
   for(const row of rows){
    const added=sheet.addRow(row);
    if(row[0]==='TOTAL')added.font={bold:true};
   }
  }
 }
 return workbook;
}
