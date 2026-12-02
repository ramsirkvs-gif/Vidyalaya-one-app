import {renderRollCallCommitments} from './cbse-roll-call-commitments.js';
import {renderRollAssignmentEditor} from './cbse-roll-assignment-editor.js';
import {principalRollHolds,appendNOCReleaseActions} from './cbse-roll-call-holds.js';
import {renderPrincipalHolds} from './cbse-roll-call-hold-controls.js';
import {renderRollReview} from './cbse-roll-call-review.js';
import {renderPINAudit} from './cbse-pin-audit-view.js';
import {openRollCorrection} from './cbse-roll-call-correction.js';
import {renderLeaveRecords} from './cbse-advance-leave-view.js';
import {renderRollPending} from './cbse-roll-call-pending.js';
import {renderReportingEditor} from './cbse-reporting-editor.js';
import {renderPodcastEditor} from './cbse-podcast-editor.js';
import {el,options} from './cbse-ui.js';
import {nocHoldDate,openPrincipalNOCs,rollNeedsApproval,rollRecorded,rollWing,ROLL_CHECKS,LEAVE_CHECKS,rollNoAnswers} from './cbse-roll-call-model.js';
import {rollSettingsRoster,rollReportingStaff,rollDisplayName,rollStaffIdentityIds,rollNameKey} from './cbse-roll-call-roster.js';
import {rollTimestamp,rollDateText} from './cbse-roll-call-time.js';
import {staffIndex} from './cbse-mission-model.js';
import {renderFacultyEditor} from './cbse-faculty-editor-view.js';
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
const field=(host,label,name,type='text')=>{const l=el('label',label),n=el(type==='select'?'select':'input');n.name=name;if(type!=='select')n.type=type;l.append(n);host.append(l);return n;};
export function renderRollPrincipalDashboard(host,{data,state,api,run,refresh,close,signout}){
 const root=el('section',undefined,'roll-principal-dashboard');root.dataset.principalPrivate='true';host.append(root);const workspaceTitle=el('h2');root.append(workspaceTitle);
 if(state.setup&&(state.setup.createdStaff||state.setup.createdPins)){const details=el('details');details.dataset.setupNotice='true';details.append(el('summary','Staff setup completed'),el('p',`${state.setup.createdStaff} staff profiles added · ${state.setup.createdPins} missing PINs generated. Existing PINs are unchanged.`));root.append(details);}
 const tools=el('div',undefined,'roll-directory-actions');tools.append(button('← Back',()=>{if(host.querySelector('form[data-portal-dirty="true"]')&&!confirm('Go back? Unsaved changes will be discarded.'))return;if(state.notification){state.notification=null;state.podcastEdit='';drawTab();}else if(state.staffEdit){state.staffEdit='';run(drawStaff);}else if(state.podcastEdit){state.podcastEdit='';drawTab();}else if(state.advanceEdit){state.advanceEdit=false;drawTab();}else close();}),button('Refresh records',()=>run(refresh)),button('Close workspace',close));root.append(tools);
 const tabs=el('div',undefined,'roll-principal-tabs'),pane=el('section');root.append(tabs,pane);const today=Object.entries(data.rollCall.reports||{}).filter(([,r])=>r.date===data.serverDate),count=kind=>today.filter(([,r])=>kind==='pending'?true:kind==='approved'?!!(r.reviewedAt||r.approvedAt):r.status==='blocked').length;
 let generation=0;const answerLabels=new Map([...ROLL_CHECKS,...LEAVE_CHECKS].map(([k,label])=>[k,label]));
 function drawTab(){
  if(state.tab==='holds')state.tab='noc';
  const ticket=++generation,scope=state.scope||'dashboard';root.dataset.workspace=scope;
  workspaceTitle.hidden=!['roll','settings'].includes(scope);workspaceTitle.textContent=scope==='roll'?(data.reporting?.title||'Roll Call'):scope==='settings'?'Settings':'';
  tools.hidden=!state.tab;const setupNotice=root.querySelector('[data-setup-notice]');if(setupNotice)setupNotice.hidden=scope!=='dashboard'||!state.tab;
  tabs.replaceChildren();const choices=scope==='podcasts'?[]:scope==='roll'?[['pending','Monitoring'],['noc','Afternoon NOC/Hold'],['assignments','Teacher assignments'],['advance-leave','Advance leave/OD outside reporting'],['records','Records / delete'],['commitments','Commitment history'],['reporting','Edit questions / title']]:scope==='settings'?[['staff','Staff / Faculty'],['pins','Shared PINs'],['advance-leave','Leave / OD outside — review / edit / delete']]:[];
  if(scope==='settings'){const office=el('a','Office members — separate PIN settings','button');office.href='cbse-office.html#settings';tabs.append(office);}
  tabs.hidden=!choices.length;
  for(const[value,label]of choices){const b=button(label,()=>{state.scope=scope==='settings'||['staff','pins'].includes(value)?'settings':value==='podcasts'?'podcasts':'roll';state.tab=value;state.staffEdit='';state.notification=null;drawTab();});b.dataset.tab=value;b.setAttribute('aria-pressed',String(value===state.tab||value==='pending'&&['approved','not-approved','missing'].includes(state.tab)));tabs.append(b);}
  pane.replaceChildren();const content=el('div');pane.append(content);if(!state.tab)return;
  if(state.tab==='staff')drawStaff(ticket).catch(e=>{if(pane.isConnected&&ticket===generation)pane.append(el('p',e.message,'roll-warning'));});
  else if(state.tab==='pins')drawPins(ticket).catch(e=>{if(pane.isConnected&&ticket===generation)pane.replaceChildren(el('h3','Shared PINs — Principal only'),el('p','Could not load the protected PIN list: '+e.message,'roll-warning'),button('Retry PIN list',()=>drawTab()));});
  else if(state.tab==='assignments')renderRollAssignmentEditor(content,{data,state,api,run,refresh});
  else if(state.tab==='advance-leave'){content.append(button(state.advanceEdit?'Back to Leave / OD outside reports':'Add / edit / delete Leave / OD outside questions',()=>{state.advanceEdit=!state.advanceEdit;drawTab();}));if(state.advanceEdit)renderReportingEditor(content,{api,run,refresh,onlyGroup:'advanceLeave'}).catch(e=>content.append(el('p',e.message,'roll-warning')));else renderLeaveRecords(content,{data,principal:true,records:Object.entries(data.rollCall.advanceLeaves||{}).filter(([id])=>!state.notification||id===state.notification.id),reviewSubmit:async(rollOperation,values)=>{await api({action:'roll-call-principal',rollOperation,...values});await refresh();},submit:(rollOperation,values)=>run(async()=>{await api({action:'roll-call-principal',rollOperation,...values});await refresh();})});}
  else if(state.tab==='reporting')renderReportingEditor(content,{api,run,refresh}).catch(e=>{if(pane.isConnected)pane.append(el('p',e.message,'roll-warning'));});
  else if(state.tab==='podcasts')renderPodcastEditor(content,{api,run,refresh,state}).catch(e=>{if(pane.isConnected)pane.append(el('p',e.message,'roll-warning'));});
  else if(state.tab==='noc')drawObjections();
  else if(state.tab==='records')drawRecordCleanup();
  else if(state.tab==='commitments')renderRollCallCommitments(content,data);
  else{const filters=el('div',undefined,'roll-directory-actions');filters.setAttribute('aria-label','Roll Call reporting lists');if(scope!=='roll')filters.append(button('Edit questions / title',()=>{state.scope='roll';state.tab='reporting';drawTab();}));for(const[value,label]of [['missing','Not submitted today'],['pending','Submitted ('+count('pending')+')'],['approved','Reviewed ('+count('approved')+')'],['not-approved','IC clearance required ('+count('not-approved')+')']]){const filter=button(label,()=>{state.tab=value;drawTab();});filter.setAttribute('aria-pressed',String(state.tab===value));filters.append(filter);}content.append(filters);if(state.tab==='missing')renderRollPending(content,data,()=>run(refresh),{principal:true,wing:state.wing||'',onWingChange:value=>{state.wing=value;}});else drawApprovals();}
 }
 function drawApprovals(){const heading=state.tab==='approved'?'Reviewed RC records':state.tab==='not-approved'?'IC objections / clearance required':'Submitted Roll Calls — review when convenient';pane.append(el('h3',heading),el('p','Reporting date: '+rollDateText(data.serverDate)+' · IST'));const wing=field(pane,'Wing','principal-approval-wing','select');options(wing,[['','Both wings'],['primary','Primary wing'],['secondary','Secondary wing']],state.wing||'');const rows=el('div',undefined,'roll-approval-list');pane.append(rows);const draw=()=>{rows.replaceChildren();const shown=today.filter(([,r])=>(!wing.value||r.wing===wing.value)&&((state.tab||'pending')==='pending'?true:state.tab==='approved'?!!(r.reviewedAt||r.approvedAt):r.status==='blocked'));if(!shown.length)rows.append(el('p','No records in this list.'));shown.forEach(([id,r],i)=>{const card=el('article',undefined,'roll-status-card');card.append(el('strong',`${i+1}. ${rollDisplayName(r.name)}`),el('p',`${r.formTitle||'Roll Call'} · ${r.wing} wing · ${r.period} RC · ${rollTimestamp(r.submittedAt||r.updatedAt)}`));if(rollRecorded(r))card.append(el('p',r.reported==='no'?'Leave / OD outside recorded · review/comment when convenient.':'Present · review/comment when convenient.'));else if(rollNeedsApproval(r))card.append(el('p',r.hasNoAnswers||r.requiresCommentReview||rollNoAnswers(r).length||r.status==='review'?'RC submitted. Some answers are No / Not applicable. Principal approval awaited (please discuss if delayed).':'RC submitted. All applicable answers are YES. Waiting for the Principal’s approval (please discuss if delayed).'));else card.append(el('b',r.status==='blocked'?(r.period==='afternoon'&&principalRollHolds(data.rollCall.objections,rollStaffIdentityIds(data.staff,r.staffId),data.serverDate).length?'Principal hold · attendance saved · departure clearance withheld':'IC objection open · NOC required'):r.status==='approved'?'Reviewed':'Please discuss with the Principal'));if(r.noReason)card.append(el('p','Reason / emergency: '+r.noReason,'roll-warning'));if(r.leaveType)card.append(el('p',r.leaveType==='long'?'Long leave: '+rollDateText(r.from)+' to '+rollDateText(r.to):r.leaveType==='half'?'Half-day leave · '+r.halfDay+' half':'Full-day leave'));if(r.answers){const d=el('details');d.append(el('summary','View submitted answers'));for(const[k,v]of Object.entries(r.answers))d.append(el('p',(r.questionSnapshot?.find(q=>q.id===k)?.label||answerLabels.get(k)||k)+': '+(v==='na'?'Not applicable':v.toUpperCase())));for(const [key,text]of Object.entries(r.answerComments||{}))d.append(el('p',(r.questionSnapshot?.find(q=>q.id===key)?.label||key)+' · Comment: '+text));card.append(d);}card.append(button('Edit Roll Call',()=>openRollCorrection({id,record:r,api,run,refresh})),button('Delete Roll Call',()=>run(async()=>{if(!confirm('Delete this '+r.period+' Roll Call for '+rollDisplayName(r.name)+'? It will be removed from the register. A private Principal audit copy is retained.'))return;await api({action:'roll-call-principal',rollOperation:'report-delete',reportId:id,expectedUpdatedAt:r.updatedAt||r.submittedAt,expectedSubmittedAt:r.submittedAt,confirmDelete:true});await refresh();})));renderRollReview(card,{id,record:r,api,run,refresh});if(rollNeedsApproval(r)){card.append(button('Approve RC',()=>run(()=>decide('approve',id))),button('Not approved — discuss',()=>run(()=>decide('reject',id))));}rows.append(card);});};wing.onchange=()=>{state.wing=wing.value;draw();};draw();}
 function drawRecordCleanup(){pane.append(el('h3','Roll Call submissions · select a record to delete'));const date=field(pane,'Filter by reporting date (optional)','principal-record-date','date'),list=el('div');pane.append(list);const draw=()=>{list.replaceChildren();const records=Object.entries(data.rollCall.reports||{}).filter(([id,r])=>(!state.notification||id===state.notification.id)&&(!date.value||r.date===date.value)).sort((a,b)=>(b[1].submittedAt||b[1].updatedAt||0)-(a[1].submittedAt||a[1].updatedAt||0));if(!records.length)list.append(el('p','No Roll Call submissions match this date.'));for(const [id,r]of records){const card=el('article',undefined,'roll-status-card');card.append(el('strong',rollDisplayName(r.name)),el('p',rollDateText(r.date)+' · '+r.period+' · '+(r.status||'submitted')),button('Edit Roll Call',()=>openRollCorrection({id,record:r,api,run,refresh})),button('Delete Roll Call',()=>run(async()=>{if(!confirm('Delete this '+r.period+' Roll Call for '+rollDisplayName(r.name)+' on '+rollDateText(r.date)+'? A private Principal audit copy is retained.'))return;await api({action:'roll-call-principal',rollOperation:'report-delete',reportId:id,expectedUpdatedAt:r.updatedAt||r.submittedAt,expectedSubmittedAt:r.submittedAt,confirmDelete:true});await refresh();})));if(state.notification&&r.answers){const details=el('details');details.open=true;details.append(el('summary','Submitted answers'));for(const[key,value]of Object.entries(r.answers))details.append(el('p',(r.questionSnapshot?.find(q=>q.id===key)?.label||answerLabels.get(key)||key)+': '+(value==='na'?'Not applicable':String(value).toUpperCase())));for(const[key,value]of Object.entries(r.answerComments||{}))details.append(el('p',(r.questionSnapshot?.find(q=>q.id===key)?.label||key)+' · '+value));if(r.noReason)details.append(el('p',r.noReason));card.append(details);}if(rollRecorded(r))card.append(el('p',r.reported==='no'?'Leave / OD outside recorded · review/comment when convenient.':'Present · review/comment when convenient.'));renderRollReview(card,{id,record:r,api,run,refresh});if(rollNeedsApproval(r))card.append(button('Approve RC',()=>run(()=>decide('approve',id))),button('Not approved — discuss',()=>run(()=>decide('reject',id))));list.append(card);}};date.onchange=draw;draw();}
 function drawObjections(){
  const objections=data.rollCall.objections||{};
  if(!state.notification)renderPrincipalHolds(pane,{data,api,run,refresh,showOpen:false});
  pane.append(el('h3','Recorded afternoon NOCs'));
  const held=openPrincipalNOCs(objections,data.serverDate);
  if(!state.notification&&held.length){
   const label='Release all '+held.length+' Principal holds';
   pane.append(button(label,()=>run(async()=>{
    if(!confirm(label+' for today across both wings?'))return;
    await api({action:'roll-call-principal',rollOperation:'clear-principal-holds',
     date:data.serverDate,holdIds:held.map(([id])=>id)});
    await refresh();
   })));
  }

  const status=field(pane,'Show NOCs','principal-ic-status','select');
  const pastNotice=state.notification&&nocHoldDate(objections[state.notification.id])!==data.serverDate;
  options(status,[['open','Today’s held NOCs'],['cleared','Today’s released NOCs'],['all','All NOCs today'],['past','Past NOC records']],state.notification?(pastNotice?'past':'all'):state.icStatus||'open');
  const search=field(pane,'Search NOCs by teacher name','principal-noc-search','search',state.nocSearch||'');
  search.value=state.notification?'':state.nocSearch||'';
  search.placeholder='Type all or part of a name';
  const rows=el('div',undefined,'roll-principal-objections');pane.append(rows);
  const nameKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const draw=()=>{
   rows.replaceChildren();
   const seen=new Set();
   const query=nameKey(search.value);
   const items=Object.entries(objections).filter(([id,o])=>(!state.notification||id===state.notification.id)&&
    (!query||nameKey(o.name||data.staff[o.staffId]?.name).includes(query))&&
    (status.value==='past'?nocHoldDate(o)!==data.serverDate:
     nocHoldDate(o)===data.serverDate&&(status.value==='all'||o.status===status.value)));
   if(status.value==='past'){
    if(!items.length){rows.append(el('p',query?'No past NOCs match this name.':'No past NOC records.'));return;}
    const table=el('table',undefined,'roll-staff-table'),head=el('thead'),heading=el('tr'),body=el('tbody');
    const columns=['Hold date','Employee','Held by','Reason','Outcome'];
    for(const label of columns)heading.append(el('th',label));
    head.append(heading);
    items.sort(([,a],[,b])=>nocHoldDate(b).localeCompare(nocHoldDate(a))||String(a.name||a.staffId).localeCompare(String(b.name||b.staffId)));
    for(const [,hold]of items){
     const row=el('tr');
     const values=[rollDateText(nocHoldDate(hold)),hold.name,hold.createdName||'IC',hold.remark,
      hold.status==='cleared'?'NOC released':'Hold ended at day close'];
     values.forEach((value,index)=>{const cell=el('td',value);cell.dataset.label=columns[index];row.append(cell);});
     body.append(row);
    }
    table.append(head,body);rows.append(table);return;
   }
   if(!items.length)rows.append(el('p',query?'No NOCs match this name in the selected list.':status.value==='open'?'No open holds.':'No records in this list.'));
   for(const [id,hold]of items){
    const card=el('article',undefined,'roll-status-card');
    card.append(el('strong',hold.name),el('p',hold.wing+' wing · held by '+(hold.createdName||'IC')),el('p',hold.remark),el('b',hold.status==='cleared'?'NOC released':'NOC held'));
    card.append(el('p','Hold date: '+rollDateText(nocHoldDate(hold))));
    if(hold.clearedAt)card.append(el('p','NOC released: '+rollTimestamp(hold.clearedAt)));
    if(hold.status==='open')appendNOCReleaseActions(card,{id,hold,objections,date:data.serverDate,seen,release:(rollOperation,values)=>run(async()=>{
     await api({action:'roll-call-principal',rollOperation,...values});await refresh();
    })});
    rows.append(card);
   }
  };
  search.oninput=()=>{state.nocSearch=search.value;draw();};
  status.onchange=()=>{state.icStatus=status.value;draw();};draw();
 }
 async function decide(operation,id){await api({action:'roll-call-principal',rollOperation:operation,reportId:id});await refresh();}
 async function drawStaff(ticket=generation){const context=await api({action:'roll-call-context'});if(!pane.isConnected||ticket!==generation)return;pane.replaceChildren();if(state.staffEdit){renderFacultyEditor(pane,{...context,staffId:state.staffEdit,save:async values=>{await api({action:'save-faculty',...values});state.staffEdit='';await refresh();},open:id=>{state.staffEdit=id;run(drawStaff);},profile:()=>{},pins:()=>{state.tab='pins';state.staffEdit='';drawTab();}});return;}
  pane.append(el('h3','Staff list — Primary + Secondary'),el('p','These are the existing Mission 100 staff records. Edit an existing person instead of adding them again.'),el('p','The Principal-approved Primary Wing list contains 29 staff. Shared PINs retains existing identities and generates unique temporary PINs only for unmatched new staff.'));const actions=el('div',undefined,'roll-directory-actions');actions.append(button('Add new Primary / support staff',()=>{state.staffEdit='new-support';run(drawStaff);}),button('Add new Secondary teacher',()=>{state.staffEdit='new';run(drawStaff);}));pane.append(actions);const wing=field(pane,'Wing','principal-staff-wing','select');options(wing,[['','Both wings'],['primary','Primary wing'],['secondary','Secondary wing']],state.wing||'');const search=field(pane,'Search staff','principal-staff-search');const rows=el('div');pane.append(rows);const all=Object.fromEntries(Object.entries(staffIndex(context.faculty,context.mission,{includeRollOnly:true})).filter(([,p])=>rollReportingStaff(p)).map(([id,p])=>[id,{...p,wing:rollWing(p)}])),roster=rollSettingsRoster(all);const used=new Set(roster.flatMap(p=>p.ids));for(const[id,p]of Object.entries(all))if(!used.has(id)&&!p.wing)roster.push({...p,id,ids:[id],wing:'Not assigned'});
  const draw=()=>{rows.replaceChildren();roster.filter(p=>!state.wing||p.wing===state.wing).forEach((p,i)=>{if(!(p.name+' '+p.designation).toLowerCase().includes(search.value.toLowerCase()))return;const card=el('article',undefined,'roll-status-card');card.append(el('strong',`${i+1}. ${p.name}`),el('p',`${p.wing?p.wing+' wing':'Wing not assigned'} · ${p.designation||'Staff'} · ${all[p.id]?.status||'Profile setup pending'}`));if(p.id)card.append(button('Edit / update staff',()=>{state.staffEdit=p.id;run(drawStaff);}));else if(p.wing==='secondary'){
    card.append(button('Set up Roll Call profile and PIN',()=>run(async()=>{
     await api({action:'roll-call-setup',rosterName:p.name});
     await drawStaff(ticket);
    })));
   }
   rows.append(card);});};search.oninput=draw;wing.onchange=()=>{state.wing=wing.value;draw();};draw();}
 async function drawPins(ticket=generation,generateMissing=true,supplied){if(!pane.querySelector('.roll-status-card')){const loading=el('p','Loading existing staff PINs…');loading.setAttribute('role','status');pane.replaceChildren(el('h3','Shared PINs — Principal only'),loading);}const result=supplied||await api({action:'list'});if(!pane.isConnected||ticket!==generation)return;pane.replaceChildren();pane.append(el('h3','PIN list — Principal only'),el('p','One shared PIN per staff member: changes here apply to Mission 100, Roll Call, Podcast and other staff PIN submissions. The old PIN stops working after you save a replacement. Missing-PIN generation never changes an existing PIN.'));renderPINAudit(pane,result.pinAudit);if(result.created?.length)pane.append(el('p',result.created.length+' missing staff PIN(s) prepared. Existing PINs were retained.'));pane.append(el('p','Existing portal PINs are kept unchanged. Only missing PINs are generated here, as unique three-digit PINs. Disabled access stays disabled. Share each employee’s PIN privately.'));pane.append(button('Generate missing staff / PINs',()=>run(async()=>{const generated=await api({action:'list',generateMissing:true});await drawPins(generation,false,generated);})));const wingFilter=field(pane,'PIN list wing','principal-pin-wing','select');options(wingFilter,[['','All staff'],['primary','Primary Wing'],['secondary','Secondary Wing']]);const search=field(pane,'Search PIN list','principal-pin-search');const rows=el('div');pane.append(button('Download PIN list (CSV)',()=>{
   const roster=rollSettingsRoster(Object.fromEntries(Object.entries(result.staff||{}).map(([id,p])=>[id,{...p,wing:rollWing(p)}]))).filter(p=>p.id&&(!wingFilter.value||rollWing(p)===wingFilter.value)&&p.name.toLowerCase().includes(search.value.toLowerCase()));
   const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
   const lines=[['Name','Wing','Designation','PIN','Status'],...roster.map(p=>{const id=p.ids.find(key=>result.staff[key]?.status==='active')||p.id,a=result.access?.[id]||{};return [p.name,rollWing(p),p.designation,a.pin||'',a.enabled?'Enabled':a.pinSet?'Disabled':'PIN not set'];})];
   const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),link=el('a');link.href=url;link.download='staff-pins-private.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }),el('p','This download contains private staff PINs. It follows the wing and name filters; keep it secure and send each person only their own PIN.'),rows);
   const activated=Object.entries(result.staff||{}).filter(([,person])=>rollNameKey(person.name)==='GOCHAMYAGOM');
   if(!activated.length||activated.some(([id])=>!result.access?.[id]?.pinSet&&result.access?.[id]?.enabled!==false)){
    pane.append(button('Set up Ms. Gocham Yagom and generate her PIN',()=>run(async()=>{
     await api({action:'roll-call-setup',rosterName:'Ms. Gocham Yagom'});
     await drawPins(ticket,false);
    })));
   }
  const draw=()=>{rows.replaceChildren();rollSettingsRoster(Object.fromEntries(Object.entries(result.staff||{}).map(([id,p])=>[id,{...p,wing:rollWing(p)}]))).filter(p=>p.id&&(!wingFilter.value||rollWing(p)===wingFilter.value)&&p.name.toLowerCase().includes(search.value.toLowerCase())).forEach((p,i)=>{const id=p.ids.find(key=>result.staff[key]?.status==='active')||p.id;const a=result.access?.[id]||{},card=el('article',undefined,'roll-status-card');card.append(el('strong',`${i+1}. ${p.name}`),el('p',`${rollWing(p)||'Unassigned'} wing · ${p.designation||'Staff'}${p.classId?' · Class '+p.classId:''} · ${a.enabled?'Enabled':a.pinSet?'Disabled':'PIN not set'}${a.temporary?' · Temporary PIN':''}`));const code=field(card,a.pinSet?'Existing PIN / replacement PIN':'Set PIN','principal-pin-'+i,'password');code.value=a.pin||'';code.inputMode='numeric';code.autocomplete='off';code.maxLength=12;if(a.pinSet&&!a.pin)card.append(el('p','Existing PIN is retained. It cannot be displayed; replace it only if required.'));const message=el('p');message.setAttribute('role','status');card.append(message);const show=button('Show PIN',()=>{code.type=code.type==='password'?'text':'password';show.textContent=code.type==='password'?'Show PIN':'Hide PIN';});card.append(show,button('Save / replace PIN',()=>run(async()=>{if(code.value===a.pin&&a.enabled){message.textContent='PIN unchanged.';return;}if(!/^(?:\d{3}|\d{6,12})$/.test(code.value))throw Error('Enter a three-digit PIN (existing 6–12 digit PINs remain supported).');await api({action:'set-pin',staffId:id,pin:code.value});await drawPins();})));if(a.enabled)card.append(button('Disable PIN access',()=>run(async()=>{await api({action:'disable',staffId:id});await drawPins();})));rows.append(card);});};search.oninput=draw;wingFilter.onchange=draw;draw();
  if(!rows.childElementCount)rows.append(el('p','No staff match this wing or name.'));
  const missing=Object.entries(result.staff||{}).some(([id,p])=>p.status==='active'&&!result.access?.[id]?.pinSet&&result.access?.[id]?.enabled!==false);
  // Keep existing credentials visible while the protected allocation runs.
  if(generateMissing&&missing){const progress=el('p','Existing PINs are ready. Generating only missing staff PINs…');progress.setAttribute('role','status');pane.append(progress);try{const generated=await api({action:'list',generateMissing:true});if(!pane.isConnected||ticket!==generation)return;await drawPins(ticket,false,generated);}catch(error){if(!pane.isConnected||ticket!==generation)return;progress.textContent='Existing PINs are shown, but missing PINs could not be generated: '+error.message;progress.className='roll-warning';pane.append(button('Retry missing PIN generation',()=>run(()=>drawPins(ticket))));}}
 }
 drawTab();
}
