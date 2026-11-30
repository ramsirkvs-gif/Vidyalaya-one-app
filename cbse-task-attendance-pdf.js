import {readAttendancePDFText} from './cbse-attendance-pdf.js';

const classes={9:'IX',10:'X',11:'XI',12:'XII'};
const school='PM SHRI KENDRIYA VIDYALAYA NO.1 ITANAGAR';

export function combineLowAttendanceReports(reports){
 const covered=new Set(),students=new Map();
 for(const {name,text} of reports){
  const heading=/Low Attendance Students\s*\(\s*<\s*75%\s*\)\s*[—–-]\s*(October|November) 2026/i.exec(text);
  const month=heading?.[1]?.toLowerCase();
  const cutoff=month==='october'?'2026-10-31':'2026-11-29';
  if(!month||!text.includes('2026-04-01 to '+cutoff))throw Error(name+': choose the KVS cumulative low-attendance report for October or November 2026.');
  const lines=text.split('\n').filter(line=>line.includes(school));
  const groups=new Set();
  for(const line of lines){
   const row=/^\s*\d+\s+TINSUKIA\s+PM SHRI KENDRIYA VIDYALAYA NO\.1 ITANAGAR\s+(9|10|11|12)\s+([A-Z])\s+(\d+)\s+(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+(?:\.\d+)?)\s*%\s*$/.exec(line);
   if(!row)throw Error(name+': an attendance row could not be read.');
   const [,grade,section,id,student,working,present,absent,percentage]=row;
   if(+working<=0||+present + +absent!==+working||+percentage>=75||Math.abs(+present/+working*100- +percentage)>.006)
    throw Error(name+': a percentage does not match the attendance totals.');
   const classId=classes[grade];
   groups.add(classId+':'+month);
   const entry=students.get(id)||{classId,section,student};
   if(entry.student!==student||entry.classId!==classId||entry.section!==section||entry[month]!==undefined)
    throw Error(name+': duplicate or conflicting attendance record.');
   entry[month]={percentage,working:+working,present:+present};
   students.set(id,entry);
  }
  if(groups.size!==1)throw Error(name+': choose one class and month per PDF.');
  for(const key of groups){
   if(covered.has(key))throw Error(name+': this class and month are already included.');
   covered.add(key);
  }
 }
 if(covered.size!==8)throw Error('Select all eight reports, one for each class in each month.');
 const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
 return ['Class,Section,Name,October,November,November Attended,November Working Days',...[...students.values()].map(entry=>{
  const {october,november}=entry;
  const working=november?.working-october?.working;
  const attended=november?.present-october?.present;
  const comparable=working>0&&working<=29&&attended>=0&&attended<=working;
  return [entry.classId,entry.section,entry.student,october?.percentage,november?.percentage,
   comparable?attended:'',comparable?working:''].map(quote).join(',');
 })].join('\n');
}

export async function readLowAttendanceReports(files){
 if(files.length!==8)throw Error('Select all eight KVS PDFs for Classes IX, X, XI and XII.');
 const reports=[];
 for(const file of files)reports.push({name:file.name,text:await readAttendancePDFText(file)});
 return combineLowAttendanceReports(reports);
}
