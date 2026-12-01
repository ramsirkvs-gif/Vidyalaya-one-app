const subjectName=paper=>(paper.paperName||paper.subject||'').trim();
const subjectKey=paper=>subjectName(paper).normalize('NFKC').replace(/\s+/g,' ').toUpperCase();

export function examMarksSubjects(report,classId){
 const names=new Map();
 for(const paper of report.scopes)if(paper.classId===classId&&subjectName(paper))
  names.set(subjectKey(paper),subjectName(paper));
 return [...names].sort((a,b)=>a[1].localeCompare(b[1]));
}

export function examMarksSections(report,classId,key){
 return [...new Set(report.scopes.filter(paper=>paper.classId===classId&&subjectKey(paper)===key)
  .map(paper=>paper.section))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}

export function buildSubjectMarksWorkbook(ExcelJS,report,{classId,exam,key,section,timestamp}){
 const scopes=new Map(report.scopes.flatMap((paper,index)=>paper.classId===classId&&subjectKey(paper)===key&&paper.section===section?[[index,paper]]:[]));
 const subject=subjectName([...scopes.values()][0]||{});
 if(!subject)throw Error('This subject and section are no longer available. Reopen the download selector.');
 const workbook=new ExcelJS.Workbook();
 workbook.creator='Vidyalaya One';
 const info=workbook.addWorksheet('Export details');
 info.columns=[{width:24},{width:95}];
 info.addRows([
  ['Class / exam','Class '+classId+' '+exam],
  ['Subject',subject],
  ['Section',section],
  ['Fetched (IST)',timestamp],
  ['Report revision',report.revision||0],
  ['Status','AB indicates a saved absence. A blank mark with Pending indicates no saved result.']
 ]);
 if(exam==='PB-1')info.addRow(['Source','Current marks in the Wisdom Analyser, including Samagam final figures where available.']);
 info.getColumn(1).font={bold:true};
 const name=(classId+' '+section+' '+subject).replace(/[\\\/*?:\[\]]/g,' ').slice(0,31).trim().replace(/'+$/,'');
 const sheet=workbook.addWorksheet(name,{views:[{state:'frozen',xSplit:3,ySplit:1}]});
 const columns=[
  ['Section',12],['Roll number',14],['Student',32],['Subject',26],['Assigned teacher / evaluator',38],
  ['Exam date',14],['Saved mark',14],['Recorded maximum',20],['Paper maximum',17],['Mark status',18],['Paper status',20]
 ];
 sheet.columns=columns.map(([,width])=>({width}));
 const header=sheet.addRow(columns.map(([label])=>label));
 header.font={bold:true,color:{argb:'FFFFFFFF'}};
 header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176554'}};
 const rows=report.rows.filter(row=>scopes.has(row.scope));
 rows.sort((a,b)=>String(a.roll??'').localeCompare(String(b.roll??''),undefined,{numeric:true})||a.name.localeCompare(b.name));
 for(const row of rows){
  const paper=scopes.get(row.scope),mark=row.current;
  const teacher=(paper.teachers||[]).map(person=>person.name).filter(Boolean).join(' / ')||paper.teacher||'';
  sheet.addRow([paper.section,String(row.roll??''),row.name,paper.subject,teacher,mark?.date||paper.date||'',
   mark?.absent?'AB':mark?.score??null,mark?.maximum??null,paper.maximum??null,
   mark?.absent?'Absent':mark?.score!=null?'Recorded':'Pending',
   paper.samagamFinal?'Samagam final':paper.approvedAt?'Frozen':'Open']);
 }
 sheet.autoFilter={from:'A1',to:{row:sheet.rowCount,column:columns.length}};
 return workbook;
}
