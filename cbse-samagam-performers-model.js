const clean=value=>String(value??'').trim();

export function samagamSeconds(value){
 const text=clean(value);
 const match=/^(?:(\d+)\s*h\s*)?(?:(\d+)\s*m\s*)?(?:(\d+)\s*s)?$/i.exec(text);
 if(!text||!match||Number(match[2]||0)>59||Number(match[3]||0)>59)
  throw Error('The workbook contains an invalid portal duration.');
 const seconds=Number(match[1]||0)*3600+Number(match[2]||0)*60+Number(match[3]||0);
 if(!Number.isSafeInteger(seconds)||seconds>365*86400)throw Error('The workbook contains an invalid portal duration.');
 return seconds;
}

export function samagamDuration(seconds){
 const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),remaining=seconds%60;
 return [hours&&hours+' h',minutes&&minutes+' m',remaining&&remaining+' s'].filter(Boolean).join(' ')||'0 m';
}

export function samagamPerformersSnapshot(input){
 const validDate=date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&
  Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date);
 const {from,to,rows,total}=input;
 if(!validDate(from)||!validDate(to)||from>to||!Array.isArray(rows)||!rows.length||rows.length>500)
  throw Error('Choose a Samagam portal-time report with a valid reporting period.');
 const entries=rows.map(row=>{
  const name=clean(row?.name);
  if(!name||name.length>150)throw Error('The workbook contains an invalid account name.');
  return {name,seconds:samagamSeconds(row.duration),school:/^PM SHRI KENDRIYA VIDYALAYA NO\.?\s*1 ITANAGAR$/i.test(name)};
 }).sort((a,b)=>b.seconds-a.seconds);
 return {from,to,entries,totalSeconds:samagamSeconds(total)};
}

export function parseSamagamPerformersWorkbook(sheet){
 const text=(row,column)=>sheet.getCell(row,column).text.trim();
 const period=/Period:\s*(\d{2})-(\d{2})-(\d{4})\s+to\s+(\d{2})-(\d{2})-(\d{4})/i.exec(text(2,1));
 if(!period||!/^name$/i.test(text(4,2))||!/^total time spent on portal$/i.test(text(4,3)))
  throw Error('Choose the Samagam Portal Time Spent workbook.');
 const rows=[];
 let total='';
 for(let row=5;row<=sheet.rowCount;row++){
  const name=text(row,2),duration=text(row,3);
  if(/^TOTAL$/i.test(name)){total=duration;break;}
  if(name||duration)rows.push({name,duration});
 }
 const input={from:`${period[3]}-${period[2]}-${period[1]}`,to:`${period[6]}-${period[5]}-${period[4]}`,rows,total};
 samagamPerformersSnapshot(input);
 return input;
}

export function perfectAttendanceSnapshot(input){
 const {employees}=input;
 if(!Array.isArray(employees)||!employees.length||employees.length>150)
  throw Error('Choose the prepared November 2026 attendance file.');
 const seen=new Set();
 const roster=employees.map(employee=>{
  const name=clean(employee?.name),designation=clean(employee?.designation),days=employee?.days;
  const key=name.toUpperCase();
  if(!name||name.length>120||!designation||designation.length>120||!Number.isInteger(days)||days<1||days>30||seen.has(key))
   throw Error('The attendance file contains an invalid or duplicate employee.');
  seen.add(key);
  return {name,designation,days};
 });
 const order=({designation})=>/^principal$/i.test(designation)?0:/^head ?master\b|^hm$/i.test(designation)?1:2;
 return roster.sort((a,b)=>order(a)-order(b));
}

export function parsePerfectAttendanceWorkbook(sheet){
 const text=(row,column)=>sheet.getCell(row,column).text.trim();
 if(!/EMPLOYEES WITH 100% ATTENDANCE \(NOVEMBER 2026\)/i.test(text(1,1))||
    !['Name','Designation','Marked days','Present','%'].every((title,index)=>text(3,[2,3,5,6,10][index])===title))
  throw Error('Choose the November 2026 employees with 100% attendance workbook.');
 const employees=[];
 for(let row=4;row<=sheet.rowCount;row++){
  const name=text(row,2),designation=text(row,3),days=Number(text(row,5));
  if(!name&&!designation&&!days)continue;
  const percentage=sheet.getCell(row,10).value;
  if(days!==Number(text(row,6))||(percentage!==1&&!/^100(?:\.0+)?%$/.test(text(row,10))))
   throw Error('Row '+row+' does not show 100% attendance.');
  employees.push({name:/^ROTHASH$/i.test(name)?'Rohtas':name,designation,days});
 }
 return perfectAttendanceSnapshot({employees});
}

export function redZoneAttendanceSnapshot(input){
 const {employees}=input;
 if(!Array.isArray(employees)||!employees.length||employees.length>150)
  throw Error('Choose the November employee red-zone attendance workbook.');
 const seen=new Set();
 return employees.map(employee=>{
  const name=clean(employee?.name),designation=clean(employee?.designation),key=name.toUpperCase();
  const {days,present,percentage}=employee||{};
  if(!name||name.length>120||!designation||designation.length>120||seen.has(key)||
     !Number.isInteger(days)||days<1||days>30||!Number.isFinite(present)||present<0||present>=days||
     !Number.isFinite(percentage)||percentage<0||percentage>=100||Math.abs(percentage-present/days*100)>.011)
   throw Error('The red-zone list contains a duplicate employee or an invalid attendance figure.');
  seen.add(key);
  return {name,designation,days,present,percentage:Number(percentage.toFixed(2))};
 }).sort((a,b)=>a.percentage-b.percentage);
}

export function parseRedZoneAttendanceWorkbook(sheet){
 const text=(row,column)=>sheet.getCell(row,column).text.trim();
 if(!/EMPLOYEES IN RED ZONE/i.test(text(1,1))||
    !['Name','Designation','Marked days','Present','%'].every((title,index)=>text(3,[2,3,5,6,10][index])===title))
  throw Error('Choose the November 2026 Employee Red Zone workbook.');
 const employees=[];
 for(let row=4;row<=sheet.rowCount;row++){
  const name=text(row,2),designation=text(row,3),days=Number(text(row,5));
  if(!name&&!designation&&!days)continue;
  const percentage=sheet.getCell(row,10).value;
  employees.push({name,designation,days,present:sheet.getCell(row,6).value,
   percentage:typeof percentage==='number'?percentage*100:NaN});
 }
 return redZoneAttendanceSnapshot({employees});
}
