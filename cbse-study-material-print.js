import {pdfLibrary} from './cbse-task-report-pdf.js';

export async function downloadStudyMaterialRegister({classId,subject,students}){
 const PDF=await pdfLibrary();
 const doc=new PDF({format:'a4',unit:'mm'});
 const title='Study Material Distribution - Student Signature Sheet';
 doc.setProperties({title:'Class '+classId+' - '+subject+' - '+title});
 doc.setFontSize(14).text('PM SHRI Kendriya Vidyalaya No. 1, Itanagar',12,14);
 doc.setFontSize(12).text(title,12,21);
 doc.setFontSize(10).text('Class '+classId+' | '+subject,12,28);
 doc.autoTable({
  startY:32,
  margin:{left:12,right:12},
  body:[['Date: _______________','Total printed copies received: _______________']],
  theme:'grid',
  styles:{fontSize:10,cellPadding:2},
  columnStyles:{0:{cellWidth:76}}
 });
 doc.autoTable({
  startY:doc.lastAutoTable.finalY+4,
  margin:{left:12,right:12},
  head:[['No.','Section','Roll no.','Student name','Signature on receipt']],
  body:students.map(({section,roll,name},index)=>[index+1,section,roll||'',name,'']),
  styles:{fontSize:10,cellPadding:2,minCellHeight:8},
  headStyles:{fillColor:'#174c58'},
  columnStyles:{0:{cellWidth:12},1:{cellWidth:18},2:{cellWidth:20},4:{cellWidth:54}},
  rowPageBreak:'avoid'
 });
 const filenameSubject=subject.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'');
 doc.save('Class-'+classId+'-'+filenameSubject+'-Study-Material-Signatures.pdf');
}
