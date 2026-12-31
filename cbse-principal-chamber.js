import {createPrincipalNotificationPanel} from './cbse-principal-notifications-view.js';
const chamber=document.getElementById('principal-chamber'),applications=document.querySelector('section[aria-labelledby="apps-title"]'),hero=document.querySelector('.hero');
let pendingNeristUpdate='';
function captureNeristUpdate(){
 const match=location.hash.match(/^#principal-chamber\?nerist-update=([A-Za-z0-9_-]{43})$/);
 if(!match)return;
 pendingNeristUpdate=match[1];
 history.replaceState(history.state,'',location.pathname+location.search+'#principal-chamber');
}
captureNeristUpdate();
window.addEventListener('hashchange',captureNeristUpdate);
function renderChamber(){
 const open=location.hash==='#principal-chamber';chamber.hidden=!open;applications.hidden=open;hero.hidden=open;
 document.title=open?'ONLINE -Principal Chamber | Vidyalaya One':'Vidyalaya One | Integrated School Management Portal';
 if(open){loadPublishedCatalogue();loadPpcPublication();window.scrollTo({top:0,behavior:'instant'});document.getElementById('chamber-title').focus({preventScroll:true});}
}
window.addEventListener('hashchange',renderChamber);renderChamber();

const chamberTiles=chamber.querySelector('.chamber-mini-tiles'),chamberWorkspace=document.getElementById('roll-call-workspace');
const syncChamberTiles=()=>{chamberTiles.hidden=!chamberWorkspace.hidden;};
new MutationObserver(syncChamberTiles).observe(chamberWorkspace,{attributes:true,attributeFilter:['hidden']});syncChamberTiles();
let rollController,rollLoading,principalSignedIn=false;
async function openRollWorkspace(){const host=document.getElementById('roll-call-workspace');host.hidden=false;if(!rollController){rollLoading||=import('./cbse-roll-call-view.js').then(({renderRollCall})=>{rollController=renderRollCall(host,{deferOpen:true});return rollController;}).catch(error=>{rollLoading=null;host.replaceChildren(document.createTextNode('Could not open this section. Please try again.'));const back=document.createElement('button');back.type='button';back.textContent='← Back to Chamber';back.onclick=()=>{host.hidden=true;};host.append(back);throw error;});await rollLoading;}return rollController;}
document.getElementById('open-roll-call').addEventListener('click',async event=>{event.preventDefault();const controller=await openRollWorkspace();await controller.openReporting(principalSignedIn);document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});});
document.getElementById('chamber-principal-login').addEventListener('click',async()=>{const controller=await openRollWorkspace();await controller.openPrincipal();document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});});

function applyPublishedCatalogue(value){const tile=document.getElementById('open-roll-call');tile.hidden=!value.enabled;tile.querySelector('[data-roll-title]').textContent=value.title;tile.querySelector('b').textContent='Open '+value.title+' →';}
async function loadPublishedCatalogue(){try{const response=await fetch('/api/staff-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'chamber-read'})});if(response.ok){const value=await response.json();if(value.reporting)applyPublishedCatalogue(value.reporting);}}catch{}}
window.addEventListener('chamber-reporting-published',event=>applyPublishedCatalogue(event.detail));
document.getElementById('open-principal-podcasts').addEventListener('click',async event=>{event.preventDefault();const controller=await openRollWorkspace();await controller.openPodcasts();document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});});

const sessionStatus=document.getElementById('chamber-session-status'),signoutButton=document.getElementById('chamber-principal-signout');
window.addEventListener('chamber-principal-session',event=>{principalSignedIn=event.detail.signedIn;signoutButton.hidden=!event.detail.signedIn;document.getElementById('open-chamber-settings').hidden=!event.detail.signedIn;document.getElementById('chamber-principal-login').textContent=event.detail.signedIn?'Principal Dashboard':'Principal Sign-in / Dashboard';sessionStatus.textContent=event.detail.signedIn?(event.detail.message||''):'';const podcastTile=document.getElementById('open-principal-podcasts');podcastTile.querySelector('span').textContent=event.detail.signedIn?'Play published videos, review teacher viewing reports and publish pending lists.':'See published videos and permitted teachers. Use your Mission 100 PIN or given PIN to watch and acknowledge.';podcastTile.querySelector('b').textContent=event.detail.signedIn?'Open podcast management →':'See published videos →';const rollTile=document.getElementById('open-roll-call');rollTile.querySelector(':scope > span').textContent=event.detail.signedIn?'Review staff submissions, pending reports and approvals. Edit and publish reporting questions.':'Morning and afternoon reporting to the Principal · Primary and Secondary wings. Check pending names inside.';});
signoutButton.addEventListener('click',async()=>{const controller=await openRollWorkspace();await controller.signout();});

const manageStaffMeetings=document.getElementById('open-principal-staff-meetings');
window.addEventListener('chamber-principal-session',event=>{
 const signedIn=event.detail.signedIn,tile=document.getElementById('open-staff-meetings');
 manageStaffMeetings.hidden=!signedIn;
 tile.href=signedIn?'cbse-staff-meetings.html#principal':'cbse-staff-meetings.html';
 tile.querySelector('b').textContent=signedIn?'Manage staff meetings →':'Open meeting register →';
});
manageStaffMeetings.addEventListener('click',()=>{location.href='cbse-staff-meetings.html#principal';});

let sessionWatching=false;
async function watchPrincipalSession(){if(sessionWatching)return;sessionWatching=true;try{const [{auth},{onAuthStateChanged}]=await Promise.all([import('./firebase-client.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js')]);await auth.authStateReady();onAuthStateChanged(auth,async user=>{if(!user){window.dispatchEvent(new CustomEvent('chamber-principal-session',{detail:{signedIn:false}}));return;}try{const token=await user.getIdToken(),response=await fetch('/api/staff-access',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'chamber-read'})});if(auth.currentUser?.uid!==user.uid)return;window.dispatchEvent(new CustomEvent('chamber-principal-session',{detail:{signedIn:response.ok}}));}catch{}});}catch{sessionWatching=false;}}
window.addEventListener('hashchange',()=>{if(location.hash==='#principal-chamber')watchPrincipalSession();});
if(location.hash==='#principal-chamber')watchPrincipalSession();

document.getElementById('open-chamber-settings').addEventListener('click',async event=>{event.preventDefault();const controller=await openRollWorkspace();await controller.openSettings();document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});});

let principalNotificationsPanel;
window.addEventListener('chamber-principal-session',event=>{if(!event.detail.signedIn){principalNotificationsPanel?.destroy();principalNotificationsPanel=null;document.getElementById('chamber-notifications')?.remove();return;}if(principalNotificationsPanel)return;const host=document.createElement('section');host.id='chamber-notifications';chamber.querySelector('.chamber-back').after(host);const notifications=async values=>{const {auth}=await import('./firebase-client.js');if(!auth.currentUser)throw Error('Sign in as Principal.');const response=await fetch('/api/staff-access',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify({action:'principal-notifications',...values,scope:'chamber'})});const data=await response.json();if(!response.ok){const error=Error(data.error||'Notifications unavailable.');error.status=response.status;throw error;}return data;};principalNotificationsPanel=createPrincipalNotificationPanel(host,{title:'Online Principal Chamber notifications',openItem:async item=>{const controller=await openRollWorkspace();await controller.openNotification(item);document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});setTimeout(()=>principalNotificationsPanel?.refresh(),0);},read:notifications,markSeen:values=>notifications({operation:'seen',...values})});});

document.getElementById('open-short-movement').addEventListener('click',async event=>{event.preventDefault();const controller=await openRollWorkspace();await controller.openMovement();document.getElementById('roll-call-workspace').scrollIntoView({block:'start',behavior:'smooth'});});

window.addEventListener('chamber-activity-changed',()=>principalNotificationsPanel?.refresh());

window.addEventListener('chamber-principal-session',event=>{const tile=document.getElementById('open-task-manager');tile.href='cbse-task-manager.html'+(event.detail.signedIn?'#principal':'#staff');tile.querySelector('b').textContent=event.detail.signedIn?'Manage tasks and submissions →':'Open task manager →';});

const inspectionButtons={
 itanagar:document.getElementById('open-inspection-observation'),
 nerist:document.getElementById('open-inspection-nerist')
};
const inspectionHost=document.getElementById('inspection-observation-workspace');
let inspectionGeneration=0;
function closeInspection(){
 inspectionGeneration++;
 inspectionHost.hidden=true;
 inspectionHost.replaceChildren();
}
window.addEventListener('chamber-principal-session',event=>{
 for(const button of Object.values(inspectionButtons))button.hidden=!event.detail.signedIn;
 if(!event.detail.signedIn)closeInspection();
 else if(inspectionHost.hidden&&location.hash==='#principal-chamber'&&new URLSearchParams(location.search).get('open')==='inspection-kv1')inspectionButtons.itanagar.click();
});
for(const [inspection,button] of Object.entries(inspectionButtons))button.onclick=()=>openInspection(inspection,button);
function applyPendingNeristUpdate(){
 if(!principalSignedIn||!pendingNeristUpdate)return;
 const setupCode=pendingNeristUpdate;
 pendingNeristUpdate='';
 void openInspection('nerist',inspectionButtons.nerist,setupCode);
}
window.addEventListener('chamber-principal-session',applyPendingNeristUpdate);
window.addEventListener('hashchange',applyPendingNeristUpdate);
async function openInspection(inspection,inspectionButton,setupCodeFromLink=''){
 if(!principalSignedIn||inspectionHost.querySelector('form[inert]'))return;
 if(inspectionHost.querySelector('[data-portal-dirty="true"]')&&!confirm('Discard your unsaved inspection changes?'))return;
 const generation=++inspectionGeneration;
 const close=document.createElement('button'),status=document.createElement('p');
 close.type='button';close.textContent='← Back to Chamber';
 close.onclick=()=>{
  if(inspectionHost.querySelector('form[inert]'))return;
  if(inspectionHost.querySelector('[data-portal-dirty="true"]')&&!confirm('Discard your unsaved inspection changes?'))return;
  closeInspection();
  inspectionButton.focus();
 };
 status.setAttribute('role','status');status.textContent='Loading private inspection plan…';
 inspectionHost.replaceChildren(close,status);
 inspectionHost.hidden=false;
 inspectionHost.scrollIntoView({block:'start'});
 try{
  const [{auth},{renderInspectionObservation}]=await Promise.all([import('./firebase-client.js'),import('./cbse-inspection-observation.js')]);
  const uid=auth.currentUser?.uid;
  const request=async values=>{
   const user=auth.currentUser;
   if(!uid||user?.uid!==uid||generation!==inspectionGeneration)throw Error('Open the planner from your Principal session.');
   const isMeetSave=['save-meet','save-central-meet'].includes(values.operation);
   const isPlanSave=['save','save-availability','set-publication'].includes(values.operation);
   let response,data;
   try{
    const timeout=isMeetSave||isPlanSave?AbortSignal.timeout(13000):undefined;
    const tokenRequest=user.getIdToken();
    const token=timeout?await Promise.race([tokenRequest,new Promise((_,reject)=>{
     timeout.addEventListener('abort',()=>reject(timeout.reason),{once:true});
    })]):await tokenRequest;
    response=await fetch('/api/staff-access',{method:'POST',signal:timeout,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'inspection-observation',inspection,...values})});
    data=await response.json();
   }catch(error){
    if(isMeetSave)throw Error('Could not confirm the Meet link save. Your URL is still in the field. Select Save Meet link to retry.');
    if(isPlanSave)throw Error('Could not confirm the save. Your changes are still on this page. Retry the same save.');
    throw error;
   }
   if(!response.ok)throw Error(data.error||'The inspection plan could not be opened.');
   if(isMeetSave&&typeof BroadcastChannel==='function'){
    const updates=new BroadcastChannel('kv1-inspection-meet-updates');
    updates.postMessage('refresh');
    updates.close();
   }
   return data;
  };
  const isCurrent=()=>generation===inspectionGeneration&&principalSignedIn&&auth.currentUser?.uid===uid;
  const digestPDF=async file=>{
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
   return btoa(String.fromCharCode(...digest)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  };
  const showPlan=data=>{
   if(!isCurrent())return;
   status.remove();
   inspectionHost.querySelector('.inspection-import')?.remove();
   inspectionHost.querySelector('.inspection-planner')?.remove();
   if(data.rosterUpdateAvailable){
    const form=document.createElement('form'),label=document.createElement('label'),file=document.createElement('input'),submit=document.createElement('button'),message=document.createElement('p');
    form.className='inspection-import';
    label.textContent='Original Time table Thursday.pdf';
    file.type='file';file.accept='.pdf,application/pdf';file.required=true;
    submit.textContent='Apply NERIST roster update';
    message.setAttribute('role','status');
    label.append(file);form.append(label,submit,message);inspectionHost.append(form);
    form.onsubmit=async event=>{
     event.preventDefault();
     const planner=inspectionHost.querySelector('.inspection-planner');
     if(submit.disabled||planner?.hasAttribute('inert'))return;
     if(planner?.dataset.portalDirty==='true'){message.textContent='Save your assignments before applying the roster update.';return;}
     submit.disabled=true;planner?.setAttribute('inert','');message.textContent='Updating the private roster…';
     try{
      await request({operation:'update-roster',setupCode:await digestPDF(file.files[0])});
      showPlan(await request({operation:'read'}));
     }catch(error){if(isCurrent())message.textContent=error.message;}
     finally{submit.disabled=false;planner?.removeAttribute('inert');}
    };
   }
   renderInspectionObservation(inspectionHost,{data,save:request});
  };
  let data=await request({operation:'read'});
  if(!isCurrent())return;
  if(setupCodeFromLink&&(!data.teachers.length||data.rosterUpdateAvailable)){
   status.textContent='Applying the NERIST roster update…';
   await request({operation:data.teachers.length?'update-roster':'import',setupCode:setupCodeFromLink});
   data=await request({operation:'read'});
  }
  if(!isCurrent())return;
  if(data.teachers.length){showPlan(data);return;}
  status.textContent=inspection==='nerist'?
   'Choose the original Time table Thursday.pdf to load the private KV NERIST plan.':
   'Choose the original Wednesday timetable PDF or enter the private setup code.';
  const form=document.createElement('form'),label=document.createElement('label'),file=document.createElement('input'),submit=document.createElement('button');
  form.className='inspection-import';
  label.textContent='Inspection timetable PDF or JSON ';
  file.type='file';file.accept='.pdf,application/pdf,.json,application/json';
  const codeLabel=document.createElement('label'),code=document.createElement('input');
  codeLabel.textContent='Private setup code';
  code.type='password';code.autocomplete='off';code.maxLength=43;
  codeLabel.append(code);
  const pasteLabel=document.createElement('label'),paste=document.createElement('textarea');
  pasteLabel.textContent='Or paste timetable JSON ';
  paste.rows=5;paste.spellcheck=false;
  pasteLabel.append(paste);
  submit.textContent='Import timetable';
  label.append(file);form.append(label,codeLabel,pasteLabel,submit);inspectionHost.append(form);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(submit.disabled)return;
   submit.disabled=true;status.textContent='Importing timetable…';
   try{
    const selected=file.files[0];
    let setupCode=code.value.trim();
    if(!setupCode&&selected?.name.toLowerCase().endsWith('.pdf')){
     setupCode=await digestPDF(selected);
    }
    if(setupCode)await request({operation:'import',setupCode});
    else{
     const source=paste.value.trim()||(selected?await selected.text():'');
     if(!source)throw Error('Choose the timetable PDF, enter the private setup code, or paste the timetable JSON.');
     let timetable;
     try{timetable=JSON.parse(source);}catch{throw Error('Copy the complete timetable JSON and paste it again.');}
     const {teachers,observers,designations}=timetable;
     await request({operation:'import',teachers,observers,designations});
    }
    showPlan(await request({operation:'read'}));
   }catch(error){if(isCurrent())status.textContent=error.message;}
   finally{submit.disabled=false;}
  };
 }catch(error){
  if(generation===inspectionGeneration)status.textContent=error.message;
 }
}


const bellButton=document.getElementById('open-school-bell');
const bellWorkspace=document.getElementById('school-bell-workspace');
let closeBell, bellOpening=0;
function hideSchoolBell(){
 bellOpening++;
 closeBell?.();
 closeBell=null;
 bellWorkspace.hidden=true;
 bellWorkspace.replaceChildren();
}
window.addEventListener('chamber-principal-session',event=>{
 bellButton.hidden=!event.detail.signedIn;
 if(!event.detail.signedIn)hideSchoolBell();
 else if(location.hash==='#principal-chamber'&&new URLSearchParams(location.search).get('open')==='school-bell')bellButton.click();
});
window.addEventListener('hashchange',()=>{
 if(location.hash!=='#principal-chamber')hideSchoolBell();
});
bellButton.onclick=async()=>{
 if(!principalSignedIn)return;
 if(!bellWorkspace.hidden){bellWorkspace.scrollIntoView({block:'start'});return;}
 const generation=++bellOpening;
 const close=document.createElement('button'),status=document.createElement('p');
 close.type='button';close.textContent='Close School Bell System';
 close.onclick=()=>{
  if(bellWorkspace.querySelector('[data-portal-dirty="true"]')&&!confirm('Discard unsaved bell ring times?'))return;
  hideSchoolBell();bellButton.focus();
 };
 status.setAttribute('role','status');status.textContent='Loading bell schedule…';
 bellWorkspace.replaceChildren(close,status);
 bellWorkspace.hidden=false;
 bellWorkspace.scrollIntoView({block:'start'});
 try{
  const [{renderSchoolBell},{bellSchedule,bellAnnouncements},{auth}]=await Promise.all([
   import('./cbse-school-bell.js'),import('./cbse-school-bell-data.js'),import('./firebase-client.js')
  ]);
  const uid=auth.currentUser?.uid;
  const scheduleRequest=async values=>{
   const user=auth.currentUser;
   if(!uid||user?.uid!==uid||generation!==bellOpening)throw Error('Open School Bell System from your Principal session.');
   const response=await fetch('/api/staff-access',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},body:JSON.stringify({action:'school-bell-principal',...values})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'The bell schedule could not be opened.');
   return data;
  };
  const savedSchedule=await scheduleRequest({operation:'read'});
  if(generation!==bellOpening||!principalSignedIn)return;
  status.remove();
  closeBell=renderSchoolBell(bellWorkspace,{schedule:bellSchedule,announcements:bellAnnouncements,savedSchedule,scheduleRequest});
 }catch(error){if(generation===bellOpening)status.textContent='Could not load the bell system. Close it and try again.';}
};

async function loadPpcPublication(){
 const tile=document.getElementById('open-ppc-tracker');
 if(!tile)return;
 try{
  const response=await fetch('/api/staff-access',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action:'task-read',operation:'ppc-meta'})});
  if(response.ok)tile.hidden=(await response.json()).published!==true;
 }catch{}
}
