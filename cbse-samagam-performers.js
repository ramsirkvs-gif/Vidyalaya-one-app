import {el} from './cbse-ui.js';
import {renderPrincipalLogin} from './cbse-principal-login.js';
import {readStaffResponse} from './cbse-service-response.js';
import {parseSamagamPerformersWorkbook,samagamDuration,perfectAttendanceSnapshot,parsePerfectAttendanceWorkbook,parseRedZoneAttendanceWorkbook} from './cbse-samagam-performers-model.js';

const access=document.getElementById('access');
const results=document.getElementById('results'),status=document.getElementById('status');
const slides=document.getElementById('slides');
const slidePanels=document.querySelectorAll('[data-slide-panel]');
function selectSlide(slide){
 for(const panel of slidePanels)panel.hidden=panel.dataset.slidePanel!==slide;
 for(const button of slides.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.slide===slide));
}
for(const button of slides.querySelectorAll('button'))button.onclick=()=>selectSlide(button.dataset.slide);
function drawAttendance(attendance=[]){
 const target=document.getElementById('attendance-results');
 target.replaceChildren();
 if(!attendance.length){target.append(el('p','The November attendance list is awaiting Principal import.'));return;}
 target.append(el('p','Congratulations to all '+attendance.length+' employees on full attendance! 😊','encouragement'));
 const list=el('ol',undefined,'attendance-honorees');
 for(const {name,designation,days} of attendance){
  const row=el('li'),person=el('div');
  person.append(el('strong',name),el('small',designation));
  row.append(person,el('span',days+'/'+days+' days','attendance-days'),el('strong','100%','attendance-percent'));
  list.append(row);
 }
 target.append(list);
}
function drawRedZone(employees=[]){
 const target=document.getElementById('red-zone-results');
 target.replaceChildren();
 if(!employees.length){target.append(el('p','The verified November red-zone list is awaiting Principal import.'));return;}
 target.append(el('p',employees.length+' employees listed in the November red-zone report.'));
 const list=el('ol',undefined,'attendance-honorees');
 for(const {name,designation,days,present,percentage} of employees){
  const row=el('li'),person=el('div');
  person.append(el('strong',name),el('small',designation));
  row.append(person,el('span',present+'/'+days+' days','attendance-days'),
   el('strong',percentage.toFixed(2)+'%','attendance-percent'));
  list.append(row);
 }
 target.append(list);
}
function showSlides({snapshot,attendance,redZone}){
 draw(snapshot);
 drawAttendance(attendance);
 drawRedZone(redZone);
 slides.hidden=false;
 selectSlide('time');
}
let excel;
function loadExcel(){
 return excel||=Promise.all([['ExcelJS','vendor/exceljs/exceljs.min.js'],['JSZip','vendor/mcq/jszip.min.js']]
  .map(([name,src])=>globalThis[name]||new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=src;
   script.onload=()=>resolve(globalThis[name]);
   script.onerror=()=>reject(Error('The Excel reader could not load. Try again.'));
   document.head.append(script);
  }))).catch(error=>{excel=null;throw error;});
}
async function workbookSheet(source){
 const [[ExcelJS,JSZip],{loadTaskWorkbook}]=await Promise.all([loadExcel(),import('./cbse-task-manager-import.js')]);
 const book=await loadTaskWorkbook(await source.arrayBuffer(),ExcelJS,JSZip);
 if(!book.worksheets.length)throw Error('The workbook has no worksheet.');
 return book.worksheets[0];
}
async function request(action,values={},user){
 const token=user?await user.getIdToken():'';
 const response=await fetch('/api/staff-access',{method:'POST',credentials:'same-origin',
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify({action,...values})});
 try{return await readStaffResponse(response);}
 catch(error){error.status=response.status;throw error;}
}
function formAction(form,action){
 form.onsubmit=async event=>{
  event.preventDefault();
  const submit=form.querySelector('button');
  if(submit.disabled)return;
  submit.disabled=true;
  status.textContent='';
  try{await action();}
  catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;}
 };
}
function draw(snapshot){
 results.replaceChildren();
 if(!snapshot){results.append(el('p','The Samagam report is awaiting Principal import.'));return;}
 const date=value=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));
 const performers=snapshot.entries.filter(row=>!row.school),school=snapshot.entries.filter(row=>row.school);
 const top=el('ol',undefined,'performer-highlights');
 performers.slice(0,3).forEach(({name,seconds},index)=>{
  const card=el('li');
  card.append(el('span',['🥇','🥈','🥉'][index],'medal'),el('strong',name),el('span',samagamDuration(seconds),'time'));
  top.append(card);
 });
 results.append(el('p',date(snapshot.from)+' – '+date(snapshot.to),'period'),top,
  el('p','Thank you for making regular use of Samagam. 😊','encouragement'));
 const list=el('ol',undefined,'performer-list');
 for(const {name,seconds} of performers){
  const row=el('li');
  row.append(el('span',name),el('strong',samagamDuration(seconds)));
  list.append(row);
 }
 results.append(el('h3','Individual portal time'),list);
 if(school.length){
  const section=el('section',undefined,'school-totals');
  section.append(el('h3','School account entries'));
  for(const {name,seconds} of school)section.append(el('p',name+' · '+samagamDuration(seconds)));
  results.append(section);
 }
 results.append(el('p','Workbook total · '+samagamDuration(snapshot.totalSeconds),'period'));
}
async function openStaff(){
 try{
  const data=await request('samagam-performers-read');
  access.replaceChildren();
  showSlides(data);
 }catch(error){
  if(![401,403].includes(error.status))throw error;
  const form=el('form'),label=el('label','Staff viewing password'),password=el('input');
  password.type='password';password.required=true;password.autocomplete='current-password';
  label.append(password);form.append(label,el('button','Open Samagam performers'));
  formAction(form,async()=>{
   const secret=password.value;password.value='';
   await request('view-login',{password:secret});
   await openStaff();
  });
  access.replaceChildren(form);
 }
}
async function openPrincipal(){
 const [{auth},{signInWithEmailAndPassword}]=await Promise.all([
  import('./firebase-client.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js')
 ]);
 await auth.authStateReady();
 const manage=async user=>{
  const data=await request('samagam-performers-read',{},user);
  const form=el('form'),label=el('label','Samagam portal-time workbook'),file=el('input');
  file.type='file';file.accept='.xlsx';file.required=true;
  label.append(file);form.append(label,el('button','Import workbook'));
  formAction(form,async()=>{
   const source=file.files[0];
   if(!source||source.size>1_000_000)throw Error('Choose a Samagam workbook under 1 MB.');
   const input=parseSamagamPerformersWorkbook(await workbookSheet(source));
   const saved=await request('samagam-performers-import',input,user);
   file.value='';
   draw(saved.snapshot);
   selectSlide('time');
   status.textContent='Samagam performers report saved.';
  });
  const attendanceForm=el('form'),attendanceLabel=el('label','November 100% attendance list (Excel or JSON)'),attendanceFile=el('input');
  attendanceFile.type='file';attendanceFile.accept='.xlsx,.json';attendanceFile.required=true;
  attendanceLabel.append(attendanceFile);
  attendanceForm.append(attendanceLabel,el('button','Import November attendance list'));
  formAction(attendanceForm,async()=>{
   const source=attendanceFile.files[0];
   if(!source||source.size>1_000_000)throw Error('Choose a November attendance file under 1 MB.');
   const employees=/\.xlsx$/i.test(source.name)?parsePerfectAttendanceWorkbook(await workbookSheet(source)):
    perfectAttendanceSnapshot(JSON.parse(await source.text()));
   const saved=await request('samagam-performers-import',{attendance:true,employees},user);
   attendanceFile.value='';
   drawAttendance(saved.attendance);
   selectSlide('attendance');
   status.textContent='November 100% attendance list saved.';
  });
  const redZoneForm=el('form'),redZoneLabel=el('label','November Red Zone attendance workbook'),redZoneFile=el('input');
  redZoneFile.type='file';redZoneFile.accept='.xlsx';redZoneFile.required=true;
  redZoneLabel.append(redZoneFile);
  redZoneForm.append(redZoneLabel,el('button','Import November Red Zone list'));
  formAction(redZoneForm,async()=>{
   const source=redZoneFile.files[0];
   if(!source||source.size>1_000_000)throw Error('Choose the November Red Zone workbook under 1 MB.');
   const employees=parseRedZoneAttendanceWorkbook(await workbookSheet(source));
   const saved=await request('samagam-performers-import',{redZone:true,employees},user);
   redZoneFile.value='';
   drawRedZone(saved.redZone);
   selectSlide('red-zone');
   status.textContent='November red-zone attendance list saved.';
  });
  access.replaceChildren(form,attendanceForm,redZoneForm);
  showSlides(data);
 };
 if(auth.currentUser){await manage(auth.currentUser);return;}
 access.replaceChildren(el('h2','Principal sign-in'));
 renderPrincipalLogin(access,async password=>{
  const {user}=await signInWithEmailAndPassword(auth,'ramsirkvs@gmail.com',password);
  await manage(user);
 });
}
document.getElementById('principal').onclick=()=>openPrincipal().catch(error=>{status.textContent=error.message;});
openStaff().catch(error=>{status.textContent=error.message;});
