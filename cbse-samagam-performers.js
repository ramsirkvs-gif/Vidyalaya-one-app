import {el} from './cbse-ui.js';
import {renderPrincipalLogin} from './cbse-principal-login.js';
import {readStaffResponse} from './cbse-service-response.js';
import {parseSamagamPerformersWorkbook,samagamDuration} from './cbse-samagam-performers-model.js';

const access=document.getElementById('access'),report=document.getElementById('report');
const results=document.getElementById('results'),status=document.getElementById('status');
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
 report.hidden=false;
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
  const {snapshot}=await request('samagam-performers-read');
  access.replaceChildren();
  draw(snapshot);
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
  const {snapshot}=await request('samagam-performers-read',{},user);
  const form=el('form'),label=el('label','Samagam portal-time workbook'),file=el('input');
  file.type='file';file.accept='.xlsx';file.required=true;
  label.append(file);form.append(label,el('button','Import workbook'));
  formAction(form,async()=>{
   const source=file.files[0];
   if(!source||source.size>1_000_000)throw Error('Choose a Samagam workbook under 1 MB.');
   const [[ExcelJS,JSZip],{loadTaskWorkbook}]=await Promise.all([loadExcel(),import('./cbse-task-manager-import.js')]);
   const book=await loadTaskWorkbook(await source.arrayBuffer(),ExcelJS,JSZip);
   if(!book.worksheets.length)throw Error('The workbook has no worksheet.');
   const input=parseSamagamPerformersWorkbook(book.worksheets[0]);
   const saved=await request('samagam-performers-import',input,user);
   file.value='';
   draw(saved.snapshot);
   status.textContent='Samagam performers report saved.';
  });
  access.replaceChildren(form);
  draw(snapshot);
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
