export function buildExamMarksWorkbook(ExcelJS,pb1,halfYearly,timestamp){
 const workbook=new ExcelJS.Workbook();
 workbook.creator='Vidyalaya One';
 const info=workbook.addWorksheet('Export details');
 info.columns=[{width:24},{width:95}];
 info.addRows([
  ['Fetched (IST)',timestamp],
  ['PB-1 revision',pb1.revision||0],
  ['XI Half-Yearly revision',halfYearly.revision||0],
  ['Coverage','One row per enrolled student and paper. Includes saved marks, absences and pending entries.'],
  ['PB-1 source','Current marks in the Wisdom Analyser, including Samagam final figures where the official import is available.'],
  ['Status','AB indicates a saved absence. A blank mark with Pending indicates no saved result.']
 ]);
 info.getRow(1).font={bold:true};
 const columns=[
  ['Section',12],['Roll number',14],['Student',32],['Subject',26],['Assigned teacher / evaluator',38],
  ['Exam date',14],['Saved mark',14],['Recorded maximum',20],['Paper maximum',17],['Mark status',18],['Paper status',20]
 ];
 for(const [classId,exam,report] of [['X','PB-1',pb1],['XI','Half-Yearly',halfYearly],['XII','PB-1',pb1]]){
  const sheet=workbook.addWorksheet('Class '+classId+' '+exam,{views:[{state:'frozen',xSplit:3,ySplit:1}]});
  sheet.columns=columns.map(([,width])=>({width}));
  const header=sheet.addRow(columns.map(([label])=>label));
  header.font={bold:true,color:{argb:'FFFFFFFF'}};
  header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176554'}};
  const rows=report.rows.flatMap(row=>{
   const paper=report.scopes[row.scope];
   return paper?.classId===classId?[{row,paper}]:[];
  }).sort((a,b)=>a.paper.section.localeCompare(b.paper.section)||
   String(a.row.roll??'').localeCompare(String(b.row.roll??''),undefined,{numeric:true})||
   a.row.name.localeCompare(b.row.name)||a.paper.subject.localeCompare(b.paper.subject));
  for(const {row,paper} of rows){
   const mark=row.current;
   const teacher=(paper.teachers||[]).map(person=>person.name).filter(Boolean).join(' / ')||paper.teacher||'';
   sheet.addRow([paper.section,String(row.roll??''),row.name,paper.subject,teacher,mark?.date||paper.date||'',
    mark?.absent?'AB':mark?.score??null,mark?.maximum??null,paper.maximum??null,
    mark?.absent?'Absent':mark?.score!=null?'Recorded':'Pending',
    paper.samagamFinal?'Samagam final':paper.approvedAt?'Frozen':'Open']);
  }
  sheet.autoFilter={from:'A1',to:{row:sheet.rowCount,column:columns.length}};
 }
 return workbook;
}
